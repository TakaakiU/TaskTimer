# M3: タイマー & 工数エントリ

> タスクごとのタイマーボタン、リアルタイム経過時間、停止時の AdjustDialog（分単位調整）、別タスクへの切替フロー、再起動時の自動再接続を実装。Zustand を初投入。

## 目的

要件 §7-1-2 を満たす：

- タスクカードの「▶/■」ボタンで計測の開始・停止
- 計測中は `HH:MM:SS` をリアルタイム表示（カードに緑のリング）
- 同時に走るタイマーは 1 件のみ。別タスクのボタンを押すと「停止 → 切替」のダイアログが出る
- 停止時に AdjustDialog で **分単位の +/- 調整** ができる（実測値はそのままに、加算・減算した最終時間を確定）
- アプリ再起動時、`ended_at = NULL` のエントリがあれば自動的に再接続して計測継続

## 設計判断

### 1 つの running entry を Mutex 1 接続で扱う

`time_entries` の `ended_at IS NULL` を「計測中」の唯一のフラグとして使う。`start_timer` は冒頭で `fetch_running()` を呼び：

| 状況 | 振る舞い |
|---|---|
| 同じ task で running が既にある | そのエントリを冪等に返す |
| 別の task で running がある | `Err("errors.timer.another_running")` |
| running なし | 新規 INSERT |

「別タスク running なら自動で stop しちゃう」設計も可能だが、**ユーザーに AdjustDialog を出して時間調整の機会を与えたい** ので、Rust はあくまで「衝突したら拒否」までに留め、フロント側がワークフローを駆動する。

### duration の計算

```rust
let started: DateTime<Utc> = DateTime::parse_from_rfc3339(&entry.started_at)?
    .with_timezone(&Utc);
let ended = Utc::now();
let raw_seconds = (ended - started).num_seconds();
let adjustment = adjustment_seconds.unwrap_or(0);
let duration = (raw_seconds + adjustment).max(0);
```

- **DB は UTC ISO 8601**（`Utc::now().to_rfc3339()`）
- **`time_entries.date` は local 日付**（`Local::now().format("%Y-%m-%d")`）。日別集計はユーザーから見た「今日」の概念で取りたいので、日付フィールドだけ local
- **`adjustment` がマイナスで raw を下回っても、`max(0)` で 0 秒にクランプ**。「測ってないことにする」用途より「ちょっと多めに引きたい」用途が現実的なので

### 経過時間は壁時計から再計算（`+1 ticking` ではなく）

`setInterval(1000)` で `elapsedSeconds += 1` する素朴な実装は、

- ブラウザのスリープ → 復帰でズレる
- バックグラウンドタブで間引きされて遅れる
- アプリ自体がスリープから戻ったとき過小評価する

ので採用しない。代わりに **毎 tick で `Date.now() - started_at` から再計算**：

```ts
recomputeElapsed: () => {
  const entry = get().runningEntry;
  if (!entry) return;
  set({ elapsedSeconds: elapsedFromStart(entry.started_at) });
},
```

これなら、何分タブを離してても戻ってきたら正しい時間が出る。Rust 側の `stop_timer` も同じく live `Utc::now()` で計算するので、UI 表示と最終確定値の乖離は秒オーダーに収まる。

### Zustand を採用（store も actions も同居）

「サーバ状態 = TanStack Query、ローカル状態 = useState、グローバル状態 = Zustand」の三層分離。タイマーは複数コンポーネント（TaskCard 各々、TasksPage、AppShell）から触りたいので Zustand が合う：

```ts
export const useTimerStore = create<State & Actions>((set, get) => ({
  runningEntry: null,
  elapsedSeconds: 0,
  hydrate: async () => { /* ... */ },
  start: async (taskId) => { /* invoke + setRunning */ },
  stop: async (adjustmentSeconds) => { /* invoke + reset */ },
  recomputeElapsed: () => { /* ... */ },
  reset: () => set({ runningEntry: null, elapsedSeconds: 0 }),
}));
```

stores はサービスレイヤを直接 import している（`tauriCommands` を呼ぶ）。「store はピュアにして actions は別モジュール」という分け方もあるが、**1 ストア 1 関心** を貫くならこの粒度で十分。テストは tauriCommands をモックすれば済む。

### AdjustDialog のフローを TasksPage に集約

ダイアログは「stop」「stop & switch」の 2 系統。状態は TasksPage に置き、TimerButton はクリックを通知するだけ：

```ts
const handleTimerToggle = async (task: Task) => {
  const current = useTimerStore.getState().runningEntry;
  if (current) {
    setPendingStop({
      entryId: current.id,
      fromTaskName: taskNameOf(current.task_id),
      rawSeconds: useTimerStore.getState().elapsedSeconds,
      switchTo: current.task_id === task.id ? null : { taskId: task.id, taskName: task.name },
    });
    return;
  }
  await startTimer(task.id);   // idle → 直接 start、ダイアログなし
};
```

`useTimerStore.getState()` は **イベントハンドラ内で同期的にスナップショットを取る** ための Zustand 標準の脱出ハッチ。Hook の reactive subscription とは別系統で、コンポーネント再レンダーを引き起こさない。

### 再起動時の自動再接続

`useTimerLifecycle` を AppShell でマウントし：

1. 初回レンダー時に `hydrate()` を呼ぶ → `get_running_entry` で「終わってない」エントリを取得 → store にロード
2. `runningEntry` がある間は 1 秒間隔で `recomputeElapsed()`

これだけで「アプリを×で閉じても、再起動したらタイマーが自動継続」する。M4 で正式な「クラッシュ復元」フロー（snapshots テーブル + RestoreDialog）を載せるが、**ended_at がないエントリは事実上の永続セッション** なので、クラッシュ後の継続は M3 段階で既に効いている。

### `confirm_on_stop` の扱い

要件 §7-1-2 では `confirm_on_stop = true` なら AdjustDialog を出す、という設定トグルがある。M3 段階ではこの設定はまだ書ける UI がない（M6 で実装）ので、**常に AdjustDialog を出す** に固定。M6 で settings.confirm_on_stop を読んで分岐させる。

## 実装内容

### Rust API（追加 6 本）

```
commands/timer.rs
  start_timer(task_id) -> TimeEntry
  stop_timer(entry_id, adjustment_seconds?) -> TimeEntry
  get_running_entry() -> TimeEntry | null

commands/entries.rs
  get_entries(date_from, date_to, task_id?) -> TimeEntry[]
  update_entry(id, duration_seconds?, note?) -> TimeEntry
  delete_entry(id)
```

`TimeEntry` は entries.rs に定義し、timer.rs から `use crate::commands::entries::{TimeEntry, fetch_entry, fetch_running};` で取り回す。

### フロント：状態フローの三層

```
┌──────────────────────────────────────────────────────────────┐
│ TasksPage                                                     │
│   - useTasks (TanStack Query): tasks 一覧                     │
│   - useTimerStore: runningEntry / elapsedSeconds              │
│   - useState: pendingStop / formError / pendingDelete         │
│                                                               │
│   ┌──────────────────────┐    ┌──────────────────────────┐   │
│   │ TaskList             │    │ AdjustDialog (modal)     │   │
│   │   ┌────────────────┐ │    └──────────────────────────┘   │
│   │   │ TaskCard       │ │                                    │
│   │   │ + TimerButton  │ │                                    │
│   │   │ + TimerDisplay │ │                                    │
│   │   └────────────────┘ │                                    │
│   └──────────────────────┘                                    │
└──────────────────────────────────────────────────────────────┘
```

### TaskCard の内部レイアウト

```
┌──┬─────────────────────────┬──────────┐
│⋮⋮│ Task Name               │   ▶/■   │
│  │ description (任意)       │ ✏ ✓ 🗑  │
│  │ ⏱ 00:01:23 (running 時)  │          │
└──┴─────────────────────────┴──────────┘
```

380×600 の縦長ウィンドウに収めるため、右側を **「タイマーボタン（上）/ 小さなアクションアイコン（下）」の縦 2 段** にした。タイマーボタンはこの画面の主役なので少し大きめ・色付き、編集/完了/削除は控えめな小サイズアイコン。

### AdjustDialog

クイックボタンは ±1, ±5, ±15 分。実測値（measured）と確定値（final）を併記し、現在の調整量も表示：

```
実測時間             00:01:00
─────────────────
確定する時間
[-] [ 5 ] min [+]      00:05:00
[-15m] [-5m] [-1m] [+1m] [+5m] [+15m]   実測値に戻す
─────────────────
調整値: +00:04:00
[キャンセル]   [停止して保存]
```

「Stop & switch」モードのときはタイトルとメッセージとボタン文言が切替モード用の翻訳に変わる。i18n の名前空間（`timer.adjust.*`）に分離してあるので英語版もそのまま動く。

## つまずいた点

### 経過秒の同期：「サーバの真実」は started_at のみ

最初は `elapsedSeconds += 1` で済ませようとしたが、ブラウザの requestAnimationFrame / setInterval は **タブ非アクティブ時に 1Hz どころか 1/60Hz になる** 仕様。さらに OS スリープ → 復帰では数十秒〜分の単位で間引かれる。

「経過時間 = `Date.now() - new Date(started_at).getTime()`」と毎秒再計算するシンプルな式に統一したら全部解決した。Rust 側の `(ended - started).num_seconds()` も同じ思想。**`started_at` だけが唯一の真実、それ以外は派生値** という原則。

### Zustand のストア内から非同期 action を呼ぶ

`store.start = async (taskId) => { const entry = await timerCommands.start(taskId); set({ runningEntry: entry }); }` のように、ストアの action 内で await + set する形は Zustand では普通に書ける。ただし **エラーは throw され続ける** ので、コンポーネント側で try/catch するか、`mutate({ onError })` のような Promise ラッパで握る必要がある。M3 では `TasksPage` 側で try/catch + setTimerError(translateError(...))。

### snake_case ↔ camelCase 再び

Rust の `start_timer(task_id: String)` を JS から呼ぶときは `invoke('start_timer', { taskId })`、`stop_timer(entry_id, adjustment_seconds?)` は `invoke('stop_timer', { entryId, adjustmentSeconds })`。M2 の `reorder_tasks` で覚えたはずなのに、何度かここでハマって `Cannot read properties of undefined` になった。**Rust 引数 1 つに対して JS キー 1 つ、その変換は自動の camelCase**、と毎回唱えながら書くしかない。

### Tauri の `app.path().app_data_dir()` は M1 で解決済み

タイマーが新規エントリの date を `'YYYY-MM-DD'` で保存するため、`chrono::Local::now()` を初使用。chrono の default features に `clock` が入っているのでそのまま動いた（Cargo.toml に追加機能は要らない）。

## 検証

```bash
npx tsc --noEmit       # 0 件
npx vite build          # 343 KB / gzip 109.5 KB
```

実機での確認手順：

1. タスク 2 件作成
2. タスク A の ▶ → 即時計測開始 → カードに緑リング + 経過秒のリアルタイム表示
3. 1 分ほど待つ
4. タスク A の ■ → AdjustDialog（停止モード）→ +5m → 「停止して保存」 → カードのタイマー UI が消える
5. DB Browser で `time_entries` を見ると 1 行：`duration_seconds ≈ 360`、`adjustment_seconds = 300`
6. タスク A の ▶ → 計測再開 → タスク B の ▶ → AdjustDialog（切替モード、from=A / to=B）→ 「停止 → 切替」
7. タスク A 停止、タスク B 開始が連続で起きる
8. **計測中にアプリ × ボタンで閉じる → 再起動** → タスク B の計測が引き続き表示されている

## コミット

```
feat(timer): add timer & time entries with adjust dialog (M3)
```

## 次へ

M4 では **スナップショットとクラッシュ復元** の正式実装。`snapshots` テーブルへ 30 秒ごとに保存、起動時に最新スナップショットがあれば `RestoreDialog` で「復元する／破棄する」を選ばせる。「異常終了で `ended_at` も無いまま終わったエントリ」と「再開可能なスナップショット」の関係をうまく整理する必要がある。
