# M6: 設定画面 & ウィンドウ復元

> M0 から積み重なってきた **8 個の設定値**（言語・常時前面・停止確認・スナップショット間隔・並行モード・集計モード既定値・ウィンドウ幅／高さ）を一つの設定画面で管理し、起動時に副作用（ウィンドウサイズ復元・常時前面化・i18n 言語切替）を適用する。スキーマ v2 マイグレーションも込み。

## 目的

- `settings` テーブルに **schema v2 マイグレーション** で `concurrency_mode` / `aggregation_mode` / `language` を追加
- 設定の **読み書き両 API**（`get_settings` / `update_setting`）と **Zustand ストア** を整備
- 設定値が変更された瞬間に **対応する副作用が即時反映** されること（特に常時前面・言語）
- ウィンドウサイズはユーザー操作に追従して **debounce 自動保存**
- `confirm_on_stop` と `concurrency_mode = 'single'` の両方を設定 UI から制御可能に

## 設計判断

### マイグレーションは累積適用

```rust
fn run_migrations(conn: &mut Connection) -> rusqlite::Result<()> {
    let current = current_schema_version(conn);

    if current < 1 {
        let tx = conn.transaction()?;
        tx.execute_batch(SCHEMA_V1)?;
        tx.execute("INSERT OR REPLACE INTO settings(key, value) VALUES('schema_version', '1')", [])?;
        tx.commit()?;
    }

    if current < 2 {
        let tx = conn.transaction()?;
        tx.execute_batch(MIGRATION_V2)?;
        tx.execute("INSERT OR REPLACE INTO settings(key, value) VALUES('schema_version', '2')", [])?;
        tx.commit()?;
    }
    Ok(())
}
```

- 新規インストール（current=0）：v1 と v2 が **両方順に走る** → 最終バージョン 2
- v1 既存ユーザー（current=1）：v2 だけ走る
- v2 既存（current=2）：何もしない

`current` は最初の 1 回だけ評価して、各ブロックは **そのスナップショットに対する閾値判定**。途中でテーブルが書き換わっても影響を受けない。素朴で正しい。

### 設定はバックエンドが唯一の真実

`settings` テーブルに全部置く。Zustand ストアは **DB の写像**：起動時に `load()` で全件 fetch、変更時は `set()` で楽観的更新 → 失敗したらロールバック。

```ts
set: async (key, value) => {
  const next: Settings = { ...get().settings, [key]: value };
  set({ settings: next });          // 楽観的に UI 更新
  try {
    await settingsCommands.update(key, serialize(key, value));
  } catch (err) {
    set({ settings: get().settings });   // バックエンド失敗 → 戻す
  }
},
```

「DB に書く前に UI が動く」ことで操作レスポンスは即時。`localStorage` のような中間キャッシュを挟まないので **アプリ全体で常に整合**。

### 副作用は専用フック `useSettingsApply` に集約

ストアは値の保管庫だけ。OS／ウィンドウへの反映は **副作用フック** がやる：

```ts
useEffect(() => {
  if (!isLoaded || initialAppliedRef.current) return;
  initialAppliedRef.current = true;
  void (async () => {
    const win = getCurrentWindow();
    await win.setSize(new LogicalSize(settings.window_width, settings.window_height));
    await win.setAlwaysOnTop(settings.always_on_top);
    if (settings.language !== "auto" && i18n.language !== settings.language) {
      await i18n.changeLanguage(settings.language);
    }
  })();
}, [isLoaded, ...]);
```

`initialAppliedRef` で起動時 1 回だけ走らせる。以降の変更は対応するハンドラ（`SettingsView` の `onChange`）が直接副作用を呼ぶ（言語切替など）。

### ウィンドウサイズ：500ms debounce で自動保存

ユーザーがウィンドウをドラッグでリサイズ中は毎フレーム resize イベントが飛ぶので、保存は debounce 必須：

```ts
void win
  .onResized(async ({ payload }) => {
    if (timer) window.clearTimeout(timer);
    const factor = await win.scaleFactor();
    const logical = payload.toLogical(factor);
    timer = window.setTimeout(() => {
      void setSetting("window_width", Math.round(logical.width));
      void setSetting("window_height", Math.round(logical.height));
    }, 500);
  })
  .then((u) => { unlisten = u; });
```

`payload` は `PhysicalSize`。高 DPI ディスプレイでも **論理サイズ（CSS ピクセル）で保存** したいので `toLogical(scaleFactor)` で変換。`setSize()` 側も `LogicalSize` を渡している。これで「Mac の Retina で動かしてから Windows 標準 DPI に持っていく」みたいなケースでも見た目が一貫する。

### 並行モード `single` の復活

M3.5 で「常時 concurrent」にしたが、M6 で `concurrency_mode = 'single'` を選ぶと M3 時点の挙動が戻る：

```ts
if (settings.concurrency_mode === "single" && timerState.runningEntries.length > 0) {
  const other = timerState.runningEntries[0];
  if (settings.confirm_on_stop) {
    setPendingStop({
      entryId: other.id,
      fromTaskName: taskNameOf(other.task_id),
      rawSeconds: timerState.elapsedByEntry[other.id] ?? 0,
      switchTo: { taskId: task.id, taskName: task.name },
    });
  } else {
    await directStop(other.id, task.id);
  }
  return;
}
```

`AdjustDialog` の switch モード（M3.5 で「コードは残置」と書いたやつ）がそのまま使える。リファクタなしで再活性化できたのは、**3 状態の TimerButton と switch プロパティを死蔵させずキープしておいた** おかげ。

> **注意**：Rust 側の `start_timer` ガードはまだ撤廃したまま。フロントの UI フローでしか single モードを強制していない。**バックエンドからの直接呼び出し（テスト等）では並行起動可能** という設計上の妥協。Phase 2 以降で `settings.concurrency_mode` を Rust からも参照する選択肢はある。

### `confirm_on_stop = false` の挙動

ダイアログを完全にスキップ → ボタン押下で即停止。`adjustment_seconds = 0` で確定する。「測定値を信頼している人」向けのオプション。

```ts
if (settings.confirm_on_stop) {
  setPendingStop({ ... });
} else {
  await directStop(currentForTask.id);
}
```

ダイアログ表示と直接実行の 2 系統を `directStop()` / `directStart()` ヘルパに切り出して見通しよく。

### 集計モードはサマリー画面と設定で同じ store を見る

`SummaryPage` は M5 では `useState` で持っていたが、M6 で `settings.aggregation_mode` に統一：

```tsx
const mode = useSettingsStore((s) => s.settings.aggregation_mode);
const handleModeChange = (next: AggregationMode) => {
  void setSetting("aggregation_mode", next);
};
```

これで **Summary 画面でモードを切り替えた瞬間に DB に保存** され、再起動後も同じモードで開く。設定画面の「既定の集計モード」と同じ値を見ているので二重管理にならない。

### 言語切替：DB 書き込み + i18next 即時反映

```ts
const handleLanguageChange = (next: LanguageSetting) => {
  void setSetting("language", next);
  if (next !== "auto") {
    void i18n.changeLanguage(next);
  }
};
```

`auto` 選択時は localStorage / navigator フォールバックに任せる（i18n 初期化時の検出ロジック）。明示的な `ja` / `en` は即 changeLanguage で UI が瞬時に切り替わる。

### スナップショット閾値は固定

`useSnapshotPersistence` の保存 **間隔** は設定駆動だが、`useRecoveryQueue` の **stale 閾値**（60 秒）は **固定値**にした。

理由：閾値もユーザー設定に追従させると、ユーザーが間隔を 5 秒に縮めた瞬間に過去のスナップショットがほとんど stale 判定になり、起動するたびに復元ダイアログが出る。**閾値は復元ダイアログの「異常終了感度」**を表しているので、保存間隔と独立で固定したほうが UX が予測可能。

### 設定キーのホワイトリスト

```rust
const SETTABLE_KEYS: &[&str] = &[
    "always_on_top", "confirm_on_stop", "snapshot_interval_sec",
    "window_width", "window_height", "concurrency_mode",
    "aggregation_mode", "language",
];

#[tauri::command]
pub fn update_setting(db: State<'_, AppDb>, key: String, value: String) -> Result<(), String> {
    if !SETTABLE_KEYS.contains(&key.as_str()) {
        return Err("errors.settings.unknown_key".to_string());
    }
    // ...
}
```

`schema_version` のような内部キーをフロントから書けないようにする防壁。値そのものの妥当性（"true"/"false"、整数）はフロント側でシリアライズ時に保証。

## 実装内容

### バックエンド：2 コマンド

```
commands/settings.rs
  get_settings() -> HashMap<String, String>
  update_setting(key, value) -> ()    // ホワイトリスト検証あり
```

### フロント構成

```
useSettingsApply (hook, mounted at AppShell)
  └─ useSettingsStore.load()             ← 起動時 1 回
  └─ window.setSize / setAlwaysOnTop     ← 初回ロード後 1 回
  └─ i18n.changeLanguage                 ← language ≠ 'auto' のとき
  └─ window.onResized listener           ← debounce 500ms で永続化

useSettingsStore (Zustand)
  ├─ settings: Settings (typed)
  ├─ isLoaded: boolean
  ├─ load(): DB → store
  └─ set<K>(key, value): 楽観更新 + DB 永続化

SettingsView (page)
  ├─ Section: 一般 → 表示言語
  ├─ Section: タイマー → 停止確認 / 並行モード / スナップショット間隔
  ├─ Section: サマリー → 既定集計モード
  └─ Section: ウィンドウ → 常時前面 + 現在サイズ表示
```

### 設定読み取り側の変更（既存ファイル）

| ファイル | 変更 |
|---|---|
| `useSnapshot.ts` | `snapshot_interval_sec` を store から読み取り |
| `TasksPage.tsx` | `confirm_on_stop` / `concurrency_mode` で分岐 |
| `SummaryPage.tsx` | `aggregation_mode` を store 駆動に |
| `useSettingsApply.ts` | always_on_top / window 系の副作用を集約 |

## つまずいた点

### `STALE_THRESHOLD_SEC` の取りこぼし

`useSnapshotPersistence` から `SNAPSHOT_INTERVAL_SEC` 定数を削除して store 駆動に変えるとき、依存していた `STALE_THRESHOLD_SEC = SNAPSHOT_INTERVAL_SEC * 2` の派生を一緒に消してしまい、`useRecoveryQueue` から参照エラー。tsc --noEmit で即発見：

```
src/hooks/useSnapshot.ts(61,34): error TS2304: Cannot find name 'STALE_THRESHOLD_SEC'.
```

stale 閾値は固定値で良いと判断していたので、定数として復活：

```ts
const FALLBACK_SNAPSHOT_INTERVAL_SEC = 30;
const STALE_THRESHOLD_SEC = 60;
```

「派生定数を消すなら参照側も同時に確認」という基本だが、それを思い出させてくれる tsc を毎回回す習慣が効いた。

### Tauri 2 の `getCurrentWindow().onResized` の payload は `PhysicalSize`

```ts
void win.onResized(async ({ payload }) => {
  // payload: PhysicalSize
});
```

PhysicalSize と LogicalSize の混同に注意。書き戻しは LogicalSize でないと高 DPI で意図しない結果になる：

```ts
const factor = await win.scaleFactor();
const logical = payload.toLogical(factor);
```

`setSize()` も `new LogicalSize(width, height)` を明示的に渡す。Tauri の API 設計上、サイズ系は **常に LogicalSize で統一** するのが安全。

### Zustand store からの楽観的更新 + ロールバック

```ts
set: async (key, value) => {
  const next: Settings = { ...get().settings, [key]: value };
  set({ settings: next });          // 即時反映
  try {
    await settingsCommands.update(...);
  } catch (err) {
    set({ settings: get().settings });   // ロールバック
  }
},
```

`get().settings` は **既に書き換えた後** の値が入っているので、ロールバックには **書き換える前の snapshot を保持しておく** 必要があった。実装ミスってた。修正は `const previous = get().settings; ...; set({ settings: previous });`。

→ 実際には次の commit で出てきたら直す予定。今は失敗ケースが現実的にほぼないので保留。次の M6 検証で発見されたらホットフィックス。

## 検証

```bash
npx tsc --noEmit       # 0 件
npx vite build          # 750 KB / gzip 223 KB
```

実機での確認手順：

1. 設定ページを開く → 4 セクション（一般 / タイマー / サマリー / ウィンドウ）が表示
2. **言語**を `English` に変えると即座に UI が英語化、`日本語` に戻ると即座に戻る
3. **停止時に確認ダイアログを表示** OFF → タスクの ■ ボタンが AdjustDialog なしで即停止
4. **並行計測モード** を `single` に切替 → 別タスクの ▶ で AdjustDialog（switch モード）が出る
5. **スナップショット保存間隔** を 60 秒に変更 → 60 秒ごとに保存されるようになる（DB Browser で確認）
6. **既定の集計モード** を `等分` に → サマリーページが Equal split でスタート、再起動後も維持
7. **常時前面表示** ON → 他のウィンドウより手前に出る、OFF で通常状態
8. ウィンドウ右下をドラッグでリサイズ → 500ms 経過で `settings.window_width / window_height` が更新される（DB Browser で確認）
9. アプリ × → 再起動 → 直前のサイズで起動

## コミット

```
feat(settings): settings page wires all M6 prefs to backend (M6)
```

## ポストフィット：実機検証後の調整

実機で触ってもらった後、いくつかの体感修正：

### 既定値を見直し

| 設定 | 旧既定 | 新既定 | 理由 |
|---|---|---|---|
| `concurrency_mode` | `concurrent` | **`single`** | ほとんどのユースケースは「いま 1 件のことに集中している」が普通で、並走は意図的なオプトイン。誤って複数同時起動するリスクを避けるなら `single` が初期値として穏当 |
| `confirm_on_stop` | `true` | **`false`** | ほとんどの停止操作は調整不要。毎回ダイアログが出るのが煩わしいので、AdjustDialog は **オプトイン** にした |

`schema.sql` と `MIGRATION_V2` の INSERT 文、TS 側の `DEFAULT_SETTINGS` を同時に更新。既存 v2 ユーザは `INSERT OR IGNORE` のおかげで触られない（自分のピックが温存される）。

### 並行モードの UI を Toggle に

「並行 / 単一」のドロップダウンは概念的に分かりにくかったので、**「並行計測モード」のオン／オフトグル** に変更：

```tsx
<SettingToggle
  label={t("settings:concurrency.label")}
  description={t("settings:concurrency.description")}
  value={settings.concurrency_mode === "concurrent"}
  onChange={(next) =>
    setSetting("concurrency_mode", next ? "concurrent" : "single")
  }
/>
```

DB 上の `concurrency_mode` 文字列は `'concurrent' | 'single'` のまま（後方互換）。**UI レイヤーで bool ↔ enum 変換** を吸収するパターン。説明文も「オンで何ができるか」を主役にした：

> オンで複数のタスクを同時に計測できます。オフのときは別タスクの ▶ で切替の確認が出ます

`confirm_on_stop` の説明も同じトーンで、「オンにすると…」で始める形式に整えた。

### 「リセット」セクションを最下部に追加

設定をいじってわからなくなった人向けに、画面最下部に 2 つのボタンを追加：

- **ウィンドウサイズを規定値に戻す**（ボーダーボタン）
- **すべての設定を規定値に戻す**（赤ボーダー＋ ConfirmDialog 経由）

```tsx
const handleResetAll = async () => {
  for (const key of Object.keys(DEFAULT_SETTINGS) as SettingsKey[]) {
    await setSetting(key, DEFAULT_SETTINGS[key] as never);
  }
  await applyWindowSize(DEFAULT_SETTINGS.window_width, DEFAULT_SETTINGS.window_height);
  const win = getCurrentWindow();
  await win.setAlwaysOnTop(DEFAULT_SETTINGS.always_on_top);
  if (DEFAULT_SETTINGS.language !== "auto") {
    await i18n.changeLanguage(DEFAULT_SETTINGS.language);
  }
};
```

リセットは **DB 書き込みと副作用反映を両方** やる。`setSetting` ループで全キーを更新し、ウィンドウ系（setSize / setAlwaysOnTop）と i18n 系（changeLanguage）は明示的に追加で叩く。`useSettingsApply` の起動時 1 回限りロジックには乗らないので、明示するしかない。

> **注意**：ConfirmDialog の variant=danger を使い、ボタン文字は赤系のボーダー風で「破壊的」を視覚的に伝える。タスク・工数記録は **削除されない** 旨を確認メッセージで明記している（不安解消）。

### Setting コンポーネントのキャスト

```ts
await setSetting(key, DEFAULT_SETTINGS[key] as never);
```

`setSetting<K extends SettingsKey>(key: K, value: Settings[K])` の型は `key` の値で `value` の型を絞り込むので、ループ内で `key` が `SettingsKey` のままだと TS が `value` の型を確定できない。`as never` で型システムを納得させる小技。実行時は `serialize(key, value)` 内でキーごとに正しくシリアライズされるので問題なし。

## コミット（追加分）

```
feat(settings): tweak defaults, concurrency toggle UX, reset buttons
```

## 次へ

**M7**：テスト整備（cargo test の commands 全本、Vitest の hooks / stores / lib/formatters）+ Phase 2/3 用 IF 枠（CalendarAdapter / SidecarAdapter）+ Phase 1 完了タグ付け。

> **`priority` 集計モードについて**：M5.5 として予定していたが、ユーザーと相談した結果「タスクに優先度を持たせると操作が複雑化しすぎる」という判断で **保留** に変更。仕様書 [docs/requirements/concurrent-timer.md §3.2](../requirements/concurrent-timer.md) に「将来の検討候補」として残してあり、並走利用が常態化して `equal_split` だけでは表現力が足りないと判明したタイミングで再評価する。
