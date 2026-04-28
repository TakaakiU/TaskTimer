# M2: タスク CRUD（並び替え含む）

> Rust 側に 6 本の Tauri コマンド、フロント側に TanStack Query フックと dnd-kit のソート可能リスト UI を入れて、**ようやくアプリらしい操作ができる** ところまで。

## 目的

要件定義書 §7-1-1 の機能要件を満たす：

- タスクを名前・メモで登録
- 編集・削除
- 完了ボタンで「アクティブ」から外す（一覧から消える）
- ドラッグ&ドロップで並び替え（順序を永続化）
- 削除時は確認ダイアログ

そのために必要なバックエンド（Tauri コマンド）とフロントエンド（TanStack Query + UI コンポーネント）を一気に揃える。

## 設計判断

### Rust 側 1 接続を Mutex でシリアライズ → そのまま継続

M1 で決めた `Mutex<Connection>` の構成をそのまま全コマンドに適用。各コマンドの先頭で：

```rust
let conn = db.0.lock().map_err(|e| e.to_string())?;
```

をやる。Mutex ロックが取れない（poisoned）ケースは現実的にはほぼ起きないが、`.map_err` で文字列に潰してフロントに返す。

### バリデーションは Rust 側に集約

タスク名のチェック（必須・最大 200 文字）は **Rust 側で必ずやる**。フロント側でも `required` と `maxLength` を付けるが、それはあくまで UI フィードバック用で、信頼境界としてのバリデーションは Rust に置く：

```rust
pub fn create_task(...) -> Result<Task, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("タスク名は必須です".to_string());
    }
    if name.chars().count() > 200 {
        return Err("タスク名は200文字以内で入力してください".to_string());
    }
    // ...
}
```

エラーメッセージはユーザー向け日本語をそのまま返し、フロントの `TaskForm` がそのまま画面表示する。

### `update_task` は COALESCE で部分更新

複数フィールドの一部だけ更新したい時、SQL を動的に組むより **`COALESCE` で「`?` が NULL なら現在値を維持」** が一番素直：

```sql
UPDATE tasks SET
    name        = COALESCE(?1, name),
    description = COALESCE(?2, description),
    sort_order  = COALESCE(?3, sort_order)
 WHERE id = ?4
```

引数を `Option<String>` / `Option<i64>` で受ければ、None → NULL → 現在値維持に綺麗に流れる（`rusqlite::params!` が Option を NULL にバインドしてくれる）。

### 並び替えは `reorder_tasks(ordered_ids)` の一括更新

dnd-kit でドロップした瞬間に **新しい順序の id 配列をまるごと送り、Rust 側はトランザクション内で全件 `sort_order` を再採番**：

```rust
#[tauri::command]
pub fn reorder_tasks(db: State<'_, AppDb>, ordered_ids: Vec<String>) -> Result<(), String> {
    let mut conn = db.0.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    for (idx, id) in ordered_ids.iter().enumerate() {
        tx.execute(
            "UPDATE tasks SET sort_order = ?1 WHERE id = ?2",
            params![idx as i64, id],
        ).map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}
```

部分的な「a と b を入れ替える」ような細かい API は作らない。**全件の正しい順を毎回送る** 方がフロント側もシンプル（dnd-kit の `arrayMove` 結果をそのまま渡せる）。

### サーバー状態は TanStack Query、ローカル UI 状態は useState

複数の TanStack Query フックを 1 ファイルにまとめた `useTasks.ts`：

```tsx
export function useTasks(status: TaskStatus = "active") {
  return useQuery<Task[]>({
    queryKey: [...TASKS_KEY, status],
    queryFn: () => taskCommands.list(status),
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TaskInput) => taskCommands.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });
}
// ... 他のミューテーションも同形
```

`onSuccess` で `['tasks']` キーを invalidate して再取得。**並び替えは楽観的更新を `TaskList` 内のローカル state でやり、サーバー反映後の refetch で確定** させる。

```tsx
function TaskList({ tasks, onReorder, ... }) {
  const [items, setItems] = useState<Task[]>(tasks);
  useEffect(() => setItems(tasks), [tasks]);

  const handleDragEnd = (event: DragEndEvent) => {
    const next = arrayMove(items, oldIdx, newIdx);
    setItems(next);                    // 即座に画面反映
    onReorder(next.map(t => t.id));    // バックエンドへ送信
  };
  // ...
}
```

### Tauri 引数の snake_case ↔ camelCase

Tauri 2 は **Rust 側 snake_case ↔ JS 側 camelCase の自動変換** をする。Rust の `reorder_tasks(ordered_ids: ...)` を JS から呼ぶときは：

```ts
invoke<void>("reorder_tasks", { orderedIds })  // camelCase
```

`update_task` の `sort_order` も同様に JS 側では `sortOrder` で渡す必要がある。テストせずに `sort_order` のままにしてしまうと **黙って NULL が渡って何も更新されない** 罠なので注意（`COALESCE` 経由だと尚更気付きにくい）。

## 実装内容

### Rust：6 つのコマンド

`src-tauri/src/commands/tasks.rs` に以下を実装。

| コマンド | 役割 |
|---|---|
| `get_tasks(status?)` | 既定 `active`、`sort_order ASC` 順で返す |
| `create_task(name, description?)` | UUID v4 で id 生成、`sort_order` は `MAX+1` |
| `update_task(id, name?, description?, sort_order?)` | COALESCE 部分更新 |
| `complete_task(id)` | `status='completed'` + `completed_at=now()` |
| `delete_task(id)` | DELETE（`time_entries` は CASCADE で連鎖削除） |
| `reorder_tasks(ordered_ids)` | トランザクション内で `sort_order` 一括再採番 |

### `lib.rs` に登録

```rust
mod commands;
mod db;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let conn = db::init(app.handle())?;
            app.manage(AppDb(Mutex::new(conn)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::tasks::get_tasks,
            commands::tasks::create_task,
            commands::tasks::update_task,
            commands::tasks::complete_task,
            commands::tasks::delete_task,
            commands::tasks::reorder_tasks,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### フロント：型 → invoke ラッパー → フック → UI の階層

```
src/types/task.ts          # Task / TaskInput / TaskUpdate / TaskStatus
src/lib/tauriCommands.ts   # invoke を 1 つの object にまとめた taskCommands
src/hooks/useTasks.ts      # TanStack Query のクエリ/ミューテーション
src/components/task/       # TaskCard / TaskList / TaskForm / TaskBadge
src/components/common/     # ConfirmDialog
src/pages/TasksPage.tsx    # 全部結線
```

### dnd-kit のドラッグハンドル分離

カード全体でドラッグできるようにすると、編集・完了・削除のアイコンボタンに当たり判定がぶつかる。**`useSortable` の `listeners` と `setActivatorNodeRef` をグリップアイコンだけに付け、`attributes` を外側のラッパーに付ける** のが定石：

```tsx
function SortableRow({ task, onEdit, onComplete, onDelete }: RowProps) {
  const {
    attributes, listeners,
    setNodeRef, setActivatorNodeRef,
    transform, transition, isDragging,
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li ref={setNodeRef} style={style} {...attributes}>
      <TaskCard
        task={task}
        isDragging={isDragging}
        dragHandleProps={{ ref: setActivatorNodeRef, ...listeners }}
        onEdit={onEdit} onComplete={onComplete} onDelete={onDelete}
      />
    </li>
  );
}
```

`PointerSensor` の `activationConstraint: { distance: 4 }` を入れると **クリックとドラッグが明確に区別** される（ボタンを押しただけでドラッグ開始してしまう挙動を防げる）。

### モーダル系コンポーネント

`TaskForm`（作成・編集兼用モーダル）と `ConfirmDialog`（削除確認）。どちらも `position: fixed inset-0` + 半透明オーバーレイの素朴な実装。Phase 1 では Radix や HeadlessUI を入れない方針。Tailwind だけで十分書ける：

```tsx
<div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
  <div className="w-full max-w-xs rounded-lg bg-white p-4 shadow-xl">
    {/* ... */}
  </div>
</div>
```

## つまずいた点

### `params!` への Option<String>

`update_task` で `name: Option<String>` をそのまま `params![name, description, sort_order, id]` に渡せる。最初これが効くか確信が持てなかったが、**rusqlite は `Option<T>: ToSql where T: ToSql` を実装**しており、None は SQLite NULL に、Some は通常通りバインドされる。シンプル。

### TypeScript 5 strict モードでの dnd-kit 型

`dragHandleProps` の型を `HTMLAttributes<HTMLButtonElement> & { ref?: ... }` のようにして渡すと、`useSortable` が返す `listeners` の型と整合させやすい：

```tsx
type DragHandleProps = HTMLAttributes<HTMLButtonElement> & {
  ref?: React.Ref<HTMLButtonElement>;
};
```

これで `<button {...dragHandleProps}>` がそのまま通る。

### バンドルサイズの増加

dnd-kit の 3 パッケージ（`@dnd-kit/core` / `@dnd-kit/sortable` / `@dnd-kit/utilities`）と TanStack Query が乗ったので、本番ビルドの JS サイズが **199 KB → 266 KB（gzip 64 → 86 KB）** に。Phase 1 NFR の 30MB バイナリ目標との関係で気になるが、Tauri は WebView を OS 側に任せる（Chromium 同梱しない）ので、**JS 増加分はそのまま `.msi` の数百 KB 増にしかならない**。気にしないことにした。

## 検証

```bash
npx tsc --noEmit          # 型エラー 0 件
npx vite build             # 266 KB / gzip 85.7 KB
```

そして実機 `npm run tauri dev`：

1. 「+ 新規」でタスク 3 件作成
2. 1 件編集 → 名前・メモ更新
3. グリップでドラッグ → 順序が入れ替わり、再起動しても保持される
4. チェックマーク → 完了 → 一覧から消える（`status='completed'` で除外）
5. ゴミ箱 → 確認ダイアログ → 削除 → 一覧から消える
6. アプリ再起動 → 全状態が復元される（DB 永続化が効いている）

## コミット

```
feat(tasks): add task CRUD with create/edit/complete/delete/reorder (M2)
```

## 次へ

M3 は **タイマー & 工数エントリ**。タスク 1 件にひとつのタイマーボタンを置き、押すと `time_entries` レコードが作られて経過秒数を `setInterval` で表示。停止時に `AdjustDialog` で分単位の補正を入れて確定する。Zustand を初投入してグローバルに「いま走っているタイマーは何か」を保持する予定。
