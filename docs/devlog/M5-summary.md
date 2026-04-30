# M5: サマリー（3 集計モード + Recharts）

> 期間別・タスク別の工数を `raw_sum` / `wall_clock_unique` / `equal_split` の **3 つの異なる解釈** で同時に計算して見せる。Sweep-line アルゴリズムで並走の重なりも等分も一発で出すのが今回の山。`priority` モードは [仕様書 §3.2](../requirements/concurrent-timer.md) で「将来の検討候補」として保留中。

## 目的

- 期間（今日 / 今週 / 今月）でフィルタした集計を表示
- **3 モードの値を同時に算出** し、ユーザーがトグルで切り替えても再フェッチ不要
- タスク別ランキング（Recharts の水平バー）と日別内訳（折りたたみリスト）
- 各エントリは行内編集（duration / note 変更）と削除が可能
- 並走による重複（raw_sum と wall_clock_unique の差）を明示

## 設計判断

### 1 回のクエリで 3 モード分の値を返す

モード切替のたびに `get_summary` を再実行する設計も考えたが、**3 モード全てを 1 回で計算** して返したほうが：

- ネットワーク（IPC）往復が減る
- ユーザーが他モードへ切り替える瞬間にちらつかない
- 「他モードでは何分？」を併記表示できる（TotalsCard の 3-stat strip）

計算量も sweep-line 1 回で全モードまかなえるので、ペナルティはほぼゼロ。

### Sweep-line で wall_clock と equal_split を同時算出

```
events = [(start_ms, task_id, Start), (end_ms, task_id, End), ...]
events.sort_by_key(|e| e.0)

active = HashSet
prev_ts = None
for (ts, task_id, kind) in events:
    if prev_ts:
        gap = ts - prev_ts
        if gap > 0 && !active.is_empty():
            wall_clock_ms += gap
            share = gap / active.len()
            for tid in active: equal_split[tid] += share
    if kind == Start: active.insert(task_id)
    else: active.remove(task_id)
    prev_ts = ts
```

並走 N 件の重複部分は、**N 件を含む `active` 集合で 1 つの gap として処理される** ので、その gap 分だけ wall_clock_ms に 1 度加算され、各タスクには `gap/N` ずつ分配される。

| シナリオ | raw_sum | wall_clock | equal_split |
|---|---|---|---|
| A 単独 10 分 | A=10 | 10 | A=10 |
| A,B 並走 10 分 | A=10, B=10, total=20 | 10 | A=5, B=5, total=10 |
| A 単独 5 分 → A,B 並走 5 分 → B 単独 5 分 | A=10, B=10, total=20 | 15 | A=7.5, B=7.5, total=15 |

**`raw_sum >= wall_clock_unique == equal_split_total`** が成り立つ。

### 進行中エントリは「now() で終わったとみなす」

`ended_at IS NULL` のエントリ（M3.5 で並走可能になったため複数あり得る）は、サマリー計算時に `Utc::now()` を仮の終端として扱う：

```rust
fn effective_end_ms(entry: &TimeEntry, now_ms: i64) -> Result<i64, String> {
    match &entry.ended_at {
        Some(ts) => Ok(parse_iso(ts)?.timestamp_millis()),
        None => Ok(now_ms),
    }
}
```

「今日のサマリー」を計測中に開いたら、計測中タスクの **進行中の時間も即座に反映** されるのが利点。`EntryEditRow` 側では `runningEntryIds` を見て、計測中エントリは編集不可（バッジ「計測中」表示）にする。

### `wall_clock` と adjustment の関係（妥協点）

`duration_seconds = (ended - started) + adjustment_seconds`。Sweep-line は `[started_at, ended_at]` 区間しか見ないので、**adjustment は wall_clock や equal_split に反映されない**。一方 raw_sum は duration_seconds（adjustment 込み）を素直に合計する。

意味的には：
- raw_sum = ユーザー視点の真実（「私はこのタスクに X 分使った」と最終確定した値）
- wall_clock / equal_split = 物理時計の真実（「カチカチ進む時計上で何秒だった」）

**ユーザーが大きく adjustment を入れた場合、3 モードがズレる**。この差分を「上振れヒント（overlap_hint）」として TotalsCard に表示。Phase 1 では adjustment は誤差の範囲（±数分）のはずなので実害は少ない。完全に整合させたければ adjustment を `time_entries.note` の補足扱いにして duration から分離するという選択肢があるが、要件定義書からの逸脱になるので保留。

### 期間フィルタは `time_entries.date` 列を使う

`date` 列は entry 開始時の **ローカル日付** が入っている（M3 で chrono::Local を使って `'YYYY-MM-DD'` として保存済）。`WHERE date BETWEEN ?1 AND ?2` だけで済むので SQL がシンプル。

> **エッジケース**：23:55 に開始して翌日 01:30 に停止するエントリは、`date` 列上は前日扱い。期間が「今日」だと出てこない。実用上は許容（多くの場合「今日働いた時間」は朝起きてから始める時間で、深夜跨ぎは少ない）。完全対応するなら entry を日跨ぎでスプリットして 2 行にする必要があり、それは Phase 1 のスコープ外。

### `tasks` テーブルとの結合は Rust 側でやる

タスク名は frontend が持っているので JOIN しなくても結合できるが、**サーバ（Rust）が `task_name` を返すほうが UX で確実**：

- 完了タスク（`status = 'completed'`）も期間内のエントリには出す必要がある
- フロントは `useTasks('active')` だけ取りに行くと、完了タスクの名前が解決できない

Rust 側で `SELECT id, name FROM tasks` を 1 回だけ HashMap に入れて結合する。フロント側でも fallback として両ステータスのタスクを引いて足す（`useTasks('active')` + `useTasks('completed')`）。冗長だが、状態によらず確実に名前が出る。

### Recharts の縦長レイアウト最適化

380px 幅のウィンドウで読みやすい順位グラフは **水平バー（layout="vertical"）が圧倒的に有利**。タスク名を Y 軸（左側）、長さを横方向に：

```tsx
<BarChart data={ranked} layout="vertical">
  <YAxis type="category" dataKey="task_name" width={100} />
  <Bar dataKey="value" radius={[0, 4, 4, 0]}>
    {ranked.map((task) => <Cell fill={task.color} />)}
  </Bar>
</BarChart>
```

X 軸は `hide` し、ツールチップで時間表示。色は順位ベースで決定的（タスク id ではなく rank で割り当てる）にして、モード切替で色が入れ替わる気持ち悪さを回避。

## 実装内容

### Rust API

```
commands/summary.rs
  get_summary(date_from, date_to) -> Summary
```

`Summary { date_from, date_to, total_seconds, wall_clock_seconds, equal_split_seconds, by_task: TaskTotals[], by_date: DailyTotals[] }`

各 `TaskTotals` / `DailyTotals` も 3 モード分の値を持つ。

### フロント構成

```
SummaryPage
├── PeriodSelector (今日 / 今週 / 今月)
├── range_label "2026-04-25 〜 2026-04-30"
├── ModeSelector (合計 / 実働 / 等分)
├── TotalsCard
│   ├── 大文字の primary 値（選択モード）
│   ├── 3-stat strip（全モードの値を併記）
│   └── overlap_hint（重複あり時のみ）
├── TaskBreakdown
│   ├── Recharts BarChart（top 10、水平）
│   └── 凡例リスト
└── DailyBreakdown
    └── 日別折りたたみ → 各日 EntryEditRow * N
```

### EntryEditRow の状態遷移

```
[読み取りモード] ─クリック→ [編集モード]
   ↓                            ↓
時刻 + タスク名 + duration       DurationInput + note + 保存/取消/削除
   ↑                            ↓
   ←──────保存 / 取消──────────
```

`runningEntryIds.has(entry.id)` で計測中なら編集不可（バッジ表示）。`pendingEntryId === entry.id` で API 呼び出し中はボタン全部 disable。

### ペンディング検出

`updateMut.variables` / `deleteMut.variables` に最後の引数が乗っているので、`isPending && variables?.id` で「今この id を編集中」を判定：

```tsx
const pendingEntryId =
  (updateMut.isPending && (updateMut.variables?.id ?? null)) ||
  (deleteMut.isPending && (deleteMut.variables ?? null)) ||
  null;
```

`useMutation` 1 つに集約してもいいが、update と delete で型が違う（前者は object、後者は string）ので 2 つに分けた。

## つまずいた点

### `Recharts` の bundle サイズ

vite build でバンドル JS が **343 KB → 726 KB**（gzip 110 → 216 KB）に倍増。Recharts は内部で d3 の各種パッケージ（d3-shape, d3-scale, ...）を引いてくる。

> (!) Some chunks are larger than 500 kB after minification.

警告は出るが、**Tauri は OS 提供の WebView を使うのでバイナリサイズへの影響は数百 KB 増にとどまる**。Phase 1 NFR の「30MB 以下」目標は守れる（バックエンド + アセット込みで `.msi` が 6〜8 MB の見込み）。chunk 分割は M7 のテスト整備時に dynamic import で対応する余地あり。

### sweep-line 中の HashSet を `&str` で持てない

最初は `active: HashSet<&str>` と書いて `events` のスライスから借用しようとしたが、`events.sort_by_key` が events を mut 借用するので、その後の iteration で active が events の要素を借用していると lifetime が破綻する。

`HashSet<String>` で素直にクローンする方針に変更。1 イベントあたり 1 文字列クローンなので O(N) で済む。今回のデータ規模では誤差。

### `wall_clock_seconds` が `total_seconds` と一致するケース

並走しないシナリオ（M3.5 でいう `single` モード相当の使い方）では 3 モードが完全一致する。これは「機能してない」のではなく **正しい挙動**。「並走したときだけ差が出る」ということがユーザーに伝わるよう、TotalsCard の 3-stat strip と overlap_hint で常に 3 値を見せる UX にした。

### TanStack Query の cache invalidation

`useUpdateEntry` / `useDeleteEntry` の onSuccess で `['summary']` と `['entries']` の両方を invalidate。サマリーは編集を受けて再計算が必要、`['entries']` は将来 M5 以降で TaskCard などから直接エントリを引きたくなった場合の保険。

## 検証

```bash
npx tsc --noEmit       # 0 件
npx vite build          # 726 KB / gzip 216 KB
```

実機での確認手順：

1. タスク A を作って ▶ → 5 分待って ■ で停止
2. タスク B を作って ▶ → A,B 並走で 5 分 → A の ■ で停止
3. B も停止
4. サマリーへ移動 → 期間「今日」
5. 「合計」モード：A=10:00, B=10:00, total=20:00 と表示
6. 「実働」モードに切替：A=10:00, B=10:00, total=15:00（並走 5 分は 1 回だけ）
7. 「等分」モードに切替：A=07:30, B=07:30, total=15:00（並走 5 分が 2.5 分ずつ）
8. TotalsCard 下部の 3-stat strip に上記 3 値が常時併記される
9. TaskBreakdown のバーグラフが top 10 で表示される
10. DailyBreakdown を開いて任意のエントリをクリック → DurationInput で 5m → 保存 → サマリー再計算

## コミット

```
feat(summary): aggregation summary with 3 modes + Recharts breakdown (M5)
```

## ポストフィット：M6 後の UX 改善

M5 + M6 を一通り実機で触ってもらった後、以下 3 件の改善を入れた（コミット `feat(summary): user-friendly mode hints, click-to-copy, period navigator`）。

### 1. 集計モードのツールチップ刷新

旧文言は「全エントリの単純総和。並走時は壁時計を超えうる」のように **開発者ノート** っぽかった。**「何が起きるか」を主役にし、ユースケース例も添えた** 文に書き直し：

| モード | 改訂後（ja 抜粋） |
|---|---|
| 合計 | タスクごとの作業時間を素直に積み上げます。並行計測中は重複してカウントされるので、実際の経過時間より長くなることがあります。タスク別の貢献量や請求対象の時間を見るのに向いています。 |
| 実働 | 実際にタイマーを動かしていた時間（あなたの拘束時間）です。複数のタスクが重なっていても 1 回しか数えないので、合計が壁時計を超えることはありません。「自分は今日どれくらい働いたか」を見るのに向いています。 |
| 等分 | 複数タスクが同時に走っている時間帯を、それぞれのタスクに均等に分配します。例えば A と B が 10 分並行 → A=5 分、B=5 分。並行作業を公平にタスクへ按分したい時に向いています。 |

「**用途を 1 文添える**」のがポイント。技術的に正しいだけの説明だと、目的に対して正しい選択肢を選べない。

### 2. タスク別表でクリック → 時間をクリップボードにコピー

`TaskBreakdown` の `<li>` を `<button>` に変えて、`onClick` で `navigator.clipboard.writeText(formatDuration(task.value))` を実行：

```tsx
const copy = async (taskId: string, value: number) => {
  await navigator.clipboard.writeText(formatDuration(value));
  setCopiedId(taskId);
  window.setTimeout(() => setCopiedId(null), 1500);
};
```

ホバー時は薄い `Copy` アイコン、クリック直後は `Check` アイコン + 「コピーしました / Copied」バッジが 1.5 秒だけ出てフェード。スプレッドシートや Slack に貼るとき `01:23:45` がそのまま落ちてくるのが便利。

### 3. 期間セレクタの再設計

旧 `[今日][今週][今月]` の 3 ボタンプリセットでは **過去の任意の日**を見れなかった。要望：「特定の月／週／日を選んで見たい、`今日` ボタンは別枠で左に置きたい」。

新 `PeriodSelection` 型：

```ts
type PeriodSelection = {
  granularity: "day" | "week" | "month";
  anchor: string;   // YYYY-MM-DD
};
```

UI 構成：

```
┌────────────────────────────────────┐
│ [Today]            [日|週|月]      │
│ [<] 2026-04-30 [>]                 │
│ 4月30日 (今日)                     │
└────────────────────────────────────┘
```

- 上段左に「Today」ボタン（既に当該期間にいる時は disabled）、上段右に粒度トグル
- 下段は `< / 日付ピッカー / >`。ピッカーは native `<input type="date">` で **任意の日に直接ジャンプ**、左右矢印は粒度に応じて 1 日 / 7 日 / 1 月のステップ
- ヒント行で `formatPeriodLabel` がロケール対応の表記（日本語：4月30日 / 英語：Apr 30）と「今日／今週／今月」サフィックスを表示

`shiftAnchor` の実装：

```ts
export function shiftAnchor(selection, direction) {
  const anchor = parseLocalDate(selection.anchor);
  if (selection.granularity === "day") anchor.setDate(anchor.getDate() + direction);
  else if (selection.granularity === "week") anchor.setDate(anchor.getDate() + direction * 7);
  else anchor.setMonth(anchor.getMonth() + direction);
  return { ...selection, anchor: formatLocalDate(anchor) };
}
```

「`anchor` は粒度を表すラベルではなく **その期間に含まれる任意の 1 日**」という設計を貫くと、week ↔ month の切替が自然になる（同じアンカーのまま `granularity` だけ変えれば「その日を含む週／月」になる）。

## 次へ

**M7**：テスト整備（cargo test の commands 全本、Vitest の hooks / stores / lib/formatters）+ Phase 2/3 用 IF 枠（CalendarAdapter / SidecarAdapter）+ Phase 1 完了タグ付け。

> **`priority` モード（4 つ目）について**：本記事執筆時点では M5.5 として実装予定だったが、その後ユーザーと議論した結果、**「タスクに優先度を持たせるとアプリ全体が複雑化しすぎる」** という判断で **保留** に変更。仕様書 [docs/requirements/concurrent-timer.md §3.2](../requirements/concurrent-timer.md) に「将来の検討候補」として記載してある。本記事中の「M5.5 で priority 実装」相当の言及はその文脈で読んでください。
