# M7: Phase 1 仕上げ（既知バグ修正・拡張枠・ビルド最適化・README）

> Phase 1 の最後の総仕上げ。実機で発見された小さなバグを片付け、Phase 2/3 へ向けた **インターフェース枠** を先に置き、ビルドの **chunk 警告** を解消し、ルート README を **公開可能な形** に書き直す。テスト本格整備は Phase 2 着手前にまとめてやる方針で送る。

## なぜ今 M7 を「ミニマム」で切るか

当初 M7 計画には Rust の `cargo test` 一式（commands 全モジュール、約 40 ケース）と Vitest による hooks/stores/lib のユニットテストを含めていた。が、**実機検証で何度もバグを発見** → **直すたびに API が変わる** という流れが続いたので、**コードベースが動く状態でいったん区切り** をつけ、テストは「Phase 2 着手前」のまとまった時間で書く方針に変更した。

その代わり M7 では以下の 4 点だけを確実に拾う：

1. M6 ポストモーテムに記録していた **`settingsStore` ロールバックバグ** を修正
2. Phase 2 / Phase 3 の **アダプタ IF 型** を先に置く（実装は Phase 2/3 で書く）
3. Vite の `manualChunks` で **メインバンドル 757 KB → 81 KB** に縮小、警告を解消
4. ルート README をテンプレ状態から **実プロジェクト用** に書き直す

## 1. settingsStore のロールバックバグ

[M6 記事](./M6-settings.md) のポストフィット節で「実装ミス」と記録していたやつ：

```ts
// 修正前
set: async (key, value) => {
  const next = { ...get().settings, [key]: value };
  set({ settings: next });            // 楽観的に更新
  try {
    await settingsCommands.update(...);
  } catch (err) {
    set({ settings: get().settings }); // ← BUG: get() は更新後の値
  }
}
```

`get().settings` は **既に楽観更新後の状態** を返すので、ロールバックしても何も戻らない。実害は「バックエンド失敗時に UI と DB が乖離したまま放置される」というケースで現れる（実用頻度は低いが、書いてあるロジックが嘘になっている）。

修正：

```ts
set: async (key, value) => {
  const previous = get().settings;       // ← 先にスナップショット
  set({ settings: { ...previous, [key]: value } });
  try {
    await settingsCommands.update(...);
  } catch (err) {
    set({ settings: previous });          // ← 真の旧値に戻す
  }
}
```

3 行差分。M6 で気付いたとき直せばよかったが、検証で他の問題と紛れて流れていた。

## 2. Phase 2/3 のアダプタ IF 型

`src/types/calendar.ts` に **`CalendarAdapter`**、`src/types/sidecar.ts` に **`SidecarAdapter`** を型のみ先行定義。実装は Phase 2 / 3 で書くが、**Phase 1 のコードからは `CalendarAdapter` 型として扱える** ようにしておく。

### `CalendarAdapter`

```ts
export type CalendarSource = "google" | "microsoft";

export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  source: CalendarSource;
  raw?: unknown;
};

export interface CalendarAdapter {
  readonly source: CalendarSource;
  authenticate(): Promise<void>;
  isAuthenticated(): boolean;
  getEvents(dateFrom: string, dateTo: string): Promise<CalendarEvent[]>;
  signOut(): Promise<void>;
}

export type CalendarMappingRule = {
  id: string;
  match: string;
  taskId: string;
  enabled: boolean;
};
```

`source` を `readonly` プロパティにして、**1 つの `CalendarAdapter` インスタンスは固定のプロバイダ** であることを型で表現。複数プロバイダの並列認証も、それぞれ別インスタンスで自然に扱える。

`CalendarMappingRule` は「予定の件名に X が含まれていたらタスク Y に自動計上」というマッピング設定の枠。Phase 2 で UI と保存先を作る。

### `SidecarAdapter`

```ts
export type ScreenCapture = {
  id: string;
  capturedAt: string;
  pngPath: string;
};

export type Inference = {
  captureId: string;
  inferredTaskId: string | null;
  confidence: number;
  reasoning?: string;
};

export interface SidecarAdapter {
  isAvailable(): Promise<boolean>;
  start(intervalSec: number): Promise<void>;
  stop(): Promise<void>;
  subscribeInferences(callback: (inference: Inference) => void): () => void;
}
```

要件 §2 の「Tauri Sidecar（Python）」を Phase 3 で同梱する想定だが、**未対応 OS や同梱省略ビルド** では `isAvailable()` が `false` を返して機能ごと無効化できるよう、可用性チェックを必須にした。`subscribeInferences` は **AI が推論結果をプッシュ通知** するチャンネル。フロントが受け取って「このタスクで合ってますか？」確認 UI に流す前提。

doc コメントに **「実装は deferred」** と明記してあるので、未来の自分（または他の開発者）が型ファイルを開いた瞬間に「ここはまだ枠だけ」と分かる。

## 3. Vite chunk 分割

M5 で Recharts を入れた後、ずっと vite build で警告が出ていた：

```
(!) Some chunks are larger than 500 kB after minification.
dist/assets/index-*.js  757.10 kB │ gzip: 225.17 kB
```

`manualChunks` でライブラリ単位に分割：

```ts
build: {
  rollupOptions: {
    output: {
      manualChunks: {
        recharts: ["recharts"],
        i18n: ["i18next", "react-i18next", "i18next-browser-languagedetector"],
        dnd: ["@dnd-kit/core", "@dnd-kit/sortable", "@dnd-kit/utilities"],
        "react-vendor": ["react", "react-dom", "react-router-dom"],
        "tanstack-query": ["@tanstack/react-query"],
      },
    },
  },
},
```

結果（minified）：

| chunk | サイズ | gzip |
|---|---|---|
| recharts | 364.39 KB | 101.03 KB |
| react-vendor | 163.95 KB | 53.50 KB |
| index（メイン） | **81.29 KB** | 24.09 KB |
| i18n | 59.72 KB | 18.56 KB |
| dnd | 44.16 KB | 14.76 KB |
| tanstack-query | 42.19 KB | 12.76 KB |

メインバンドルが **757 KB → 81 KB** に縮小、警告も消えた。total payload 自体は変わらないが、**個々のライブラリ更新が単独 chunk のキャッシュ無効化で済む** ようになる。

> **注意**：これは静的 import なので **初期表示時のロード対象は全 chunk** のまま（lazy ではない）。Recharts を Summary 画面に入った時だけロードするには `React.lazy()` + Suspense 境界が必要で、これは Phase 2 ハンドラ追加時の楽しみとして送った。

## 4. ルート README の書き直し

最初の `npm create tauri-app` で生成された `# Tauri + React + Typescript` のテンプレ状態のまま放置されていたので、**OSS / 公開可能な形** に書き直し：

- 4 つのヘッドライン機能（オフライン・並行計測・i18n・クラッシュ復元）
- 技術スタック表
- 前提条件（特に **Windows の MSVC C++ ワークロード** は M1 で踏み抜いた罠なので明記）
- セットアップ／開発／ビルド／テストコマンド
- 主要操作のチートシート（▶／■／ドラッグ／サマリー／設定）
- データ保存先（OS 別）
- ディレクトリ構成
- ロードマップ表（Phase 1 完了 / Phase 2-3 未着手）
- 仕様書・DevLog へのリンク

## やらなかったこと

意図的に **後回しにしたもの**：

- **テスト本格整備**：Phase 2 着手前にまとめて。M0〜M6 で API がかなり変動したので、形が定まってから書いた方が無駄が少ない
- **`cargo clippy --all-targets -- -D warnings` のクリーン化**：今は警告がいくつか出ているはず（Claude のシェルから cargo を回せない事情で未確認）。テスト整備のタイミングで一緒にやる
- **ESLint Flat config 整備**：tsc --noEmit でエラー 0 件は確認できているが、stylistic な lint ルールは未導入
- **Recharts の lazy load**：上述
- **`.msi` のサイズ実測**：ユーザーの実機に依存（Claude のシェルから tauri build できない）。チェックリストで残す（後述）

これらは「品質を底上げするには良いが、Phase 1 の機能完成度には影響しない」ものなので、Phase 2 への投資を急がずに次の節目で拾う。

## Phase 1 完了チェック

実機検証として下記を回せば Phase 1 受け入れ条件をだいたい満たす：

1. **タスク CRUD**：作成 / 編集 / 完了 / 削除 / ドラッグ並び替え
2. **計測**：単一・並行両方、AdjustDialog の停止・切替
3. **復元**：30 秒スナップショット、2 分以上空けた起動でダイアログ、3 アクション
4. **サマリー**：期間ナビゲータ、3 集計モード、タスク行クリックでコピー、エントリ編集
5. **設定**：8 項目すべて切替が反映される、リセット 2 種、ウィンドウサイズ復元、言語切替
6. **i18n**：ja/en どちらでも全画面が違和感なく表示
7. **`npm run tauri build`** で `.msi` が生成される
8. **`.msi` のサイズが 30 MB 以下**（要件 §8）

### 実測結果

ユーザー実機でビルドした結果：

| 項目 | 値 |
|---|---|
| `TaskTimer_0.1.0_x64_en-US.msi` | **3.89 MB**（4,083,712 バイト） |
| 要件 §8 NFR | ≤ 30 MB |
| 達成度 | 約 13%（マージン十分） |

Tauri が WebView を OS 任せにする設計のおかげで Electron 系の数十〜百 MB 級と比べて圧倒的に軽い。Recharts 等の大型 JS も含んだ状態で 4 MB 弱に収まっているのは bundle splitting の効果も大きい。

## コミット

```
fix(settings): capture previous state before optimistic update
feat(types): add Phase 2/3 adapter interface stubs
perf(build): split heavy deps into separate chunks
docs(readme): rewrite root README for TaskTimer
docs(devlog): add M7 finalize article and tag Phase 1
```

## Phase 1 完了

ここまで来れば **Phase 1 は機能仕様上完了**。`v0.1.0` タグを付けて区切る。

Phase 2（カレンダー連携）に向けた IF 枠は M7 で先行配置済み。実装は Phase 2 のキックオフから。
