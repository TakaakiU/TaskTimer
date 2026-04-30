# M4: スナップショットとクラッシュ復元

> M3 の時点で「`ended_at IS NULL` のエントリは再起動時に自動再接続される」状態は既に効いていた。M4 はその上に **明示的な復元ダイアログ** を載せ、「停め忘れたまま 8 時間放置」のような事故から救うレイヤーを追加する。

## 目的

- 計測中のタスクごとに 30 秒間隔でスナップショット（"最終生存記録"）を `snapshots` テーブルに保存する
- 再起動時、**スナップショットが古い（=異常終了の疑いがある）** 場合は復元ダイアログで明示的に問う：
  - **そのまま継続**：`started_at` から壁時計で経過時間を再計算し、計測を続行
  - **最終記録の時点で停止**：`ended_at = max(snapshot_at)` で確定し、停め忘れた時間は切り捨て
  - **このエントリを破棄**：エントリそのものを削除（誤って計測を始めていた場合）
- 通常の閉じる→開き直すフロー（数秒〜数分以内）ではダイアログを出さない（**摩擦ゼロ**）

## 設計判断

### M3 の「自動再接続」を維持しつつ、ダイアログは "stale" 時のみ

M3.5 までの動作：

```
[アプリ閉鎖]
  → time_entries に ended_at IS NULL のまま残る
[アプリ再起動]
  → useTimerLifecycle.hydrate() で全 running エントリを復元
  → setInterval で elapsed = Date.now() - started_at を毎秒再計算
```

これは **クラッシュにも電源断にも実質耐性がある**（DB の `started_at` だけが真実）。M4 で問題にするのは「**意図せず長時間動いてしまったケース**」だけ。具体的には：

- お昼休みに閉じたまま 4 時間後に再起動 → 4 時間が積算される
- 金曜夕方に閉じて月曜朝に再起動 → 64 時間が積算される

これを救うには「**最後に生きていた瞬間** の記録（=スナップショット）を残しておく」しかない。

### スナップショットは 1 エントリにつき 1 行（履歴は持たない）

最初は「30 秒ごとに INSERT し続けて、最古以外を消す」を考えたが、**過去のスナップショットを使う場面が無い** ことに気付いて単純化。ロジックは `DELETE → INSERT` のペアで「最新だけ残す」：

```rust
conn.execute(
    "DELETE FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
    params![entry.task_id, entry.started_at],
)?;
conn.execute(
    "INSERT INTO snapshots (id, task_id, started_at, snapshot_at, type)
     VALUES (?1, ?2, ?3, ?4, 'periodic')",
    params![id, entry.task_id, entry.started_at, snapshot_at],
)?;
```

スナップショットテーブルは常に **「現在計測中の各エントリの最終生存記録」** だけ。ストレージが線形に膨れない。クリーンアップ漏れも発生しない。

### スナップショットのキー戦略：`(task_id, started_at)`

要件定義書 §4 の `snapshots` テーブル定義に `entry_id` 列が無く、代わりに `task_id` と `started_at` がある。これは **エントリ ID なしでもエントリを特定できる粒度** の設計（`time_entries` の `(task_id, started_at)` は事実上ユニーク）。

実装的には Rust のコマンドに `entry_id` を渡してもらい、内部で `fetch_entry` して `(task_id, started_at)` を取り出して保存／検索する。フロントから見ると「entry_id だけ知っていれば OK」になる。

### `stop_timer` でスナップショットを掃除

正常停止フローで snapshots テーブルに行が残ると、次の起動時に「復元すべき残骸」と誤判定する。`stop_timer` の末尾でテーブルから削除：

```rust
conn.execute(
    "DELETE FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
    params![entry.task_id, entry.started_at],
)?;
```

`resolve_recovery` の "cap" / "delete" でも同様に消す。基本ルール：**`time_entries` の `ended_at` を埋めたら、対応する snapshots は必ず消す**。

### "stale" の閾値は 2× snapshot_interval

ダイアログを出すかどうかの判定：

```ts
const STALE_THRESHOLD_SEC = SNAPSHOT_INTERVAL_SEC * 2;  // = 60s

const ageSec = (Date.now() - new Date(latest_snapshot_at ?? started_at).getTime()) / 1000;
if (ageSec > STALE_THRESHOLD_SEC) {
  // show dialog
}
```

「保存間隔の 2 倍を超えていたら異常」という素朴な経験則。30 秒間隔なら 60 秒。アプリが普通に動いている間は 30 秒ごとに更新されるので、`ageSec` は常に 0〜30 秒の範囲。**60 秒以上経過しているなら、その間アプリは死んでいた** と判断できる。

スナップショットがまだ 1 件も保存されていないエントリ（起動直後に閉じたケース）は `started_at` を fallback に使う。これも 60 秒経っていたら stale とみなされ、誤判定にはならない。

### 3 つのアクション：`continue` / `cap` / `delete`

要件定義書 §6 の元仕様は「復元する／破棄する」の 2 択だったが、実用上 3 択が自然：

| アクション | 用途 |
|---|---|
| **continue** | 「クラッシュ後すぐ再起動した。続けたい」 |
| **cap** | 「停め忘れて長時間経った。最終記録の時点まではカウントしたい」 |
| **delete** | 「そもそも誤って計測始めてた。エントリごと破棄したい」 |

`cap` がいちばん実用頻度が高そう（停め忘れ救済）。`delete` は事故対応。

### 1 エントリずつ順次処理

並行計測（M3.5）で複数エントリが running になり得るので、復元対象も複数になり得る。UI は **キューの先頭 1 件だけを表示** し、ユーザーが選択するたびに次へ進む：

```tsx
{pending.length > 0 && (
  <RestoreDialog
    recoveries={pending}
    pendingEntryId={resolvingId}
    onResolve={handleResolve}
  />
)}
```

`recoveries` を渡し、ダイアログ内で `recoveries[0]` を表示。`recoveries.length - 1` を「ほかに N 件あります」として表示するだけ。`onResolve` が呼ばれると Rust API → `refresh()` でリスト更新 → `hydrate()` で timer store 更新。**`cap` / `delete` でエントリ自体が変化するのでストア再 hydrate は必須**。

### 依存配列に配列を入れない（M3.5 で踏んだ罠の再現を避ける）

`useSnapshotPersistence` で setInterval を `runningEntries` 直接依存にすると、ストアが更新されるたびにインターバルが再生成される。M3.5 と同じ理屈で **id だけを join した文字列** を依存にする：

```ts
const ids = runningEntries.map((e) => e.id).join(",");
useEffect(() => {
  // setInterval ...
}, [ids]);
```

「running の本数や顔ぶれが変わったとき **だけ** 再起動」を表現する。

## 実装内容

### Rust API

```
commands/snapshot.rs
  save_snapshot(entry_id) -> ()                     # 1 entry につき最新 1 件を保持
  get_recoveries() -> Vec<Recovery>                 # 全 running + 各最終 snapshot_at
  resolve_recovery(entry_id, action) -> Option<Entry>
                                                    # action ∈ {continue, cap, delete}
```

`Recovery` 構造体は `{ entry: TimeEntry, latest_snapshot_at: Option<String> }`。

### フロントの依存グラフ

```
AppShell (mount once)
  ├── useTimerLifecycle()           ─ 既存（M3）。running を hydrate + 毎秒 elapsed 更新
  ├── useSnapshotPersistence()      ─ 新規（M4）。30秒ごとに save_snapshot
  └── useRecoveryCheck()            ─ 新規（M4）。マウント時 1 回だけ get_recoveries
       └─ pending: Recovery[]       ─ stale フィルタ済み
            └─ <RestoreDialog>      ─ pending[0] を表示

[ダイアログでアクション選択]
  → snapshotCommands.resolve(entryId, action)
  → refresh()                      ─ 残りの recoveries を再フェッチ
  → useTimerStore.hydrate()        ─ cap / delete によるストア乖離を解消
```

### スナップショット保存とクリーンアップ

| イベント | snapshots テーブル |
|---|---|
| `start_timer` | （変化なし。次の 30 秒で自動的に追加される） |
| 30 秒ごとの定期 tick | 該当エントリの行を `DELETE → INSERT`（最新化） |
| `stop_timer` | 該当エントリの行を `DELETE` |
| `resolve_recovery(continue)` | 該当エントリの行を `DELETE` |
| `resolve_recovery(cap)` | 該当エントリの行を `DELETE`（さらに entry を ended_at で確定） |
| `resolve_recovery(delete)` | 該当エントリの行を `DELETE`（さらに entry も DELETE） |

正常系では `time_entries.ended_at` が NULL から非 NULL に変わる遷移と同時に snapshots も消える、という不変条件が保たれる。

## つまずいた点

### `MAX(snapshot_at)` の `Option<String>` 取り扱い

```rust
let latest: Option<String> = conn
    .query_row(
        "SELECT MAX(snapshot_at) FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
        params![entry.task_id, entry.started_at],
        |r| r.get::<_, Option<String>>(0),
    )
    .optional()
    .map_err(|e| e.to_string())?
    .flatten();
```

ここで `Option<Option<String>>` のネストが起きる：

- 外側：`query_row` を `optional()` で包むので「行があるか／無いか」を `Option` で表現
- 内側：`MAX()` の結果が NULL になり得るので `Option<String>` で受ける

`MAX()` は集約関数で、**該当行が 0 件でも `MAX = NULL` の単一行を返す**ので外側の `Option` は実質常に `Some` になる。が、念のため `.optional().flatten()` で平坦化。**「行はあるが値が NULL」と「行がない」を同じ扱いにする** のが意図。

### スナップショット ID と type 列はあまり使わない

要件定義書では `snapshots.type ∈ {'periodic', 'on_stop'}` とあったが、実装してみると **`on_stop` は `time_entries.ended_at` で表現できるので二重情報** だった。`type = 'periodic'` だけ使い、`on_stop` は未使用。`id` 列も外部から参照されないので実質付与だけ（`Uuid::new_v4`）。

将来的に「過去の経過を時系列で見せる」みたいな機能が要るならこの 2 列が活きる余地はある。今は使わない。

### `useEffect` のクリーンアップで `hydrate()` を呼ばない

最初は `useRecoveryCheck` が「pending が 0 になったタイミングで hydrate」みたいなロジックを持たせていたが、ややこしくなりすぎた。**resolve のたびに明示的に refresh + hydrate を呼ぶ** 単純な API にしたら見通しが格段に良くなった。**「副作用は起こす場所で起こす」原則** を曲げないほうが楽。

## 検証

```bash
npx tsc --noEmit       # 0 件
npx vite build          # 347 KB / gzip 111 KB
```

実機での確認手順：

1. タスク A の ▶ → 計測開始
2. **30 秒以上待つ**（最低 1 件のスナップショットが入る）
3. DB Browser で `snapshots` テーブルを開いて 1 行入っていることを確認
4. アプリ × → 即座に再起動 → ダイアログは出ない（snapshot がフレッシュ）
5. タスク A の ▶ → 計測開始 → アプリ × → **2 分以上待ってから再起動**
6. 「計測中だったタスクの復元」ダイアログが出る → 「最終記録の時点で停止」で確定
7. `time_entries` を見ると `ended_at` が snapshot_at と一致している
8. `snapshots` テーブルが空になっている

並行版：

9. タスク A・B・C の ▶ → 3 件並走 → アプリ × → 2 分待って再起動
10. ダイアログが順次 3 回出る（A → B → C）
11. それぞれ `continue` / `cap` / `delete` を選んで状態が反映される

## コミット

```
feat(snapshot): periodic snapshots and recovery dialog (M4)
```

## ポストモーテム：「continue」アクションで同じタスクが再表示される

実機で 3 件並走の復元シナリオを試したユーザーから報告されたバグ。1 件目で「そのまま計測を継続」を押しても次のエントリに進まず、同じタスクのダイアログが繰り返し表示される。

### 原因

`resolve_recovery` の `continue` ブランチが **既存スナップショットを `DELETE` するだけで新規 `INSERT` をしていなかった**：

```rust
// Before（バグ版）
"continue" => {
    conn.execute(
        "DELETE FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
        params![entry.task_id, entry.started_at],
    )?;
    Ok(Some(entry))
}
```

直後にフロントが `refresh()` → `get_recoveries()` を呼ぶと：

1. エントリは `ended_at IS NULL` のまま（continue は entry を変更しない）
2. snapshots テーブルは空（直前に削除した）
3. `latest_snapshot_at = None` で返る
4. フロントの `ageSeconds()` は `latest_snapshot_at ?? entry.started_at` で fallback
5. `started_at` は元々の計測開始時刻 → 60 秒以上前 → **stale 判定再発動**
6. 同じエントリがダイアログに再出現

`cap` と `delete` は entry の `ended_at` を埋める／行ごと消すので `get_recoveries` の `WHERE ended_at IS NULL` から外れて再表示されない。`continue` だけが落とし穴だった。

### 修正

`continue` でも **`snapshot_at = now()` の行を 1 つ INSERT** することで、以降の `get_recoveries` で `latest_snapshot_at` が「今」になる → ageSeconds ≈ 0 → stale 判定から外れる。`save_snapshot` の DELETE + INSERT パターンと同じなので `refresh_snapshot()` ヘルパに抽出して共通化：

```rust
fn refresh_snapshot(conn: &Connection, task_id: &str, started_at: &str) -> Result<(), String> {
    conn.execute(
        "DELETE FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
        params![task_id, started_at],
    )?;
    let id = Uuid::new_v4().to_string();
    let snapshot_at = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO snapshots (id, task_id, started_at, snapshot_at, type)
         VALUES (?1, ?2, ?3, ?4, 'periodic')",
        params![id, task_id, started_at, snapshot_at],
    )?;
    Ok(())
}

"continue" => {
    refresh_snapshot(&conn, &entry.task_id, &entry.started_at)?;
    Ok(Some(entry))
}
```

### 教訓 / 続編：「continue 1 回で全部消える」

Rust 側の `refresh_snapshot` 修正でループは止まったが、続けて検証すると今度は **「continue を 1 回押したら 3 件全てダイアログが消えた」**（残りエントリの確認が出ない）と報告された。

トリガーは `useSnapshotPersistence` の **起動時即時 saveAll()**：

```ts
useEffect(() => {
  if (runningEntries.length === 0) return;
  const saveAll = () => {
    runningEntries.forEach((entry) => snapshotCommands.save(entry.id));
  };
  saveAll();   // ← 起動直後にも実行される
  const id = window.setInterval(saveAll, 30 * 1000);
  return () => window.clearInterval(id);
}, [ids]);
```

実機タイムライン：

1. アプリ起動 → `useTimerLifecycle.hydrate()` で 3 件の running が復元される
2. `runningEntries` が空 → 3 件 に変わったので `useSnapshotPersistence` の effect が走り **全 3 件で `save_snapshot` が即時呼ばれる** → A/B/C すべての `snapshot_at` が「今」に更新
3. 同じく起動直後に走った `useRecoveryCheck.refresh()` は競合の合間で 3 件全 stale 判定に間に合った（タイミングの綾）→ ダイアログが正しく 3 件表示
4. ユーザーが A で「継続」をクリック → Rust が refresh_snapshot(A) → フロントの `refresh()` で getRecoveries 再呼出
5. ここで A も B も C も snapshot_at が「ほぼ今」になっている → **どれも stale 判定をパス** → pending = []
6. ダイアログ消失、B/C の確認は出ずに終わる

つまり前段の「refresh_snapshot 修正」は A 単体の整合性は直したが、`useSnapshotPersistence` が他のエントリも refresh していた事実が表面化しただけだった。

### 根本対応：ローカルキュー化

`refresh()` でバックエンドに毎回問い合わせる方式は **`useSnapshotPersistence` と本質的に競合する**ので諦める。`useRecoveryCheck` を **`useRecoveryQueue`** に書き換え、起動時に 1 度だけ stale 判定をしてキューを固定。resolve のたびにローカル state で `dequeue(entryId)` するだけにした：

```ts
export function useRecoveryQueue() {
  const [queue, setQueue] = useState<Recovery[] | null>(null);
  useEffect(() => {
    void snapshotCommands.getRecoveries().then((all) => {
      setQueue(all.filter((r) => ageSeconds(r) > STALE_THRESHOLD_SEC));
    });
  }, []);
  const dequeue = (entryId: string) => {
    setQueue((q) => q?.filter((r) => r.entry.id !== entryId) ?? []);
  };
  return { queue: queue ?? [], dequeue, isChecking: queue === null };
}
```

```tsx
const { queue, dequeue } = useRecoveryQueue();

const handleResolve = async (entryId, action) => {
  await snapshotCommands.resolve(entryId, action);
  dequeue(entryId);             // ← refresh() を呼ばない
  await hydrate();
};
```

これでバックエンドの状態がどう変わっていてもダイアログは 3 件確実に順次処理される。Rust の `refresh_snapshot` 修正もそのまま残す（resolve 直後に再起動した場合の **クラッシュ耐性** に効くため）。

### 教訓

- **「裏で動く別のフック」**を見落とすと並行系のバグが芋づる式に出る。状態の真実を 1 箇所（バックエンド）に置くか、UI 側で固定キューを持つかをはっきり分ける
- ダイアログの「処理待ちアイテム集合」のような **明確に有限なタスクキュー** は、再フェッチに依存させずローカル state にスナップショットしたほうが見通しがいい

修正コミット：

```
fix(snapshot): refresh snapshot timestamp on continue action
fix(snapshot): switch recovery dialog to fixed local queue
```

## 次へ

M5（サマリー）に進む。M3.5 で約束した「合計工数（重複あり）」と「実働時間（壁時計ユニーク）」の 2 指標を `get_summary` で計算し、Recharts でタスク別バーと日別積み上げを描く。並行計測の重なりが視覚化されるところが見せ場。
