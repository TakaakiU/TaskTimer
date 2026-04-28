# M0: プロジェクト雛形を作る

> Tauri 2.0 + React 18 + TypeScript + Tailwind の最小構成で、「タスク／サマリー／設定」の 3 ページを切り替えられるところまで。

## 目的

要件定義書 §3 のディレクトリ構造に沿って、後続のマイルストーン（DB 層・タスク CRUD・タイマー…）が乗る土台だけを先に整える。アプリとしての機能は何もないが、`npm run tauri dev` でウィンドウが開き、サイドバーから 3 ページを行き来できる状態になる。

## 設計判断

### 1. プロジェクトを `c:/TaskTimer/` 直下に置く

`npm create tauri-app@latest .` で **カレントディレクトリに直接展開**。要件定義書では `time-tracker/` というワーキング名が使われていたが、すでに用意してあった `c:/TaskTimer/` をそのままプロジェクトルートにした。`productName` は `TaskTimer`、`identifier` は `com.tasktimer.app` に統一。

### 2. React 19 → 18 にダウングレード

`create-tauri-app` の最新版は React 19.x を吐き出すが、要件定義書 §2 では React 18.x 指定。エコシステム（TanStack Query / dnd-kit など）の動作実績も React 18 が安定なため、`package.json` を書き換えてダウングレード：

```json
"react": "^18.3.1",
"react-dom": "^18.3.1",
"@types/react": "^18.3.11",
"@types/react-dom": "^18.3.0"
```

### 3. Tailwind v3 を採用

要件定義書には「Tailwind 3.x」と「`@tailwindcss/vite`（v4 系のプラグイン名）」が混在していたが、Tauri 2.0 + React 18 構成での実例が多い v3 系で揃えた。`npx tailwindcss init -p` で `tailwind.config.js` と `postcss.config.js` を生成、`src/index.css` 先頭に標準のディレクティブを置く：

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

### 4. ルーティングは react-router-dom 6

要件定義書の依存リストには明記されていなかったが、3 ページ構成（`/`, `/summary`, `/settings`）を実現するため追加。SPA ルーティングの定番。

### 5. Git は main 単一ブランチで運用

要件定義書 §9 では `develop` + `feature/*` の複数ブランチ運用が示されていたが、個人開発スピード優先で **main 単一・マイルストーン単位コミット** に簡略化（ユーザー判断）。

## 実装内容

### ディレクトリ構造

要件定義書 §3 のレイアウトに従って空ディレクトリを切り、各所に `.gitkeep` を置いて Git でも追跡：

```
src/
├── components/{layout,task,timer,summary,settings,common}/
├── hooks/
├── stores/
├── types/
├── lib/
└── pages/
src-tauri/src/
├── commands/
└── db/
```

### `tauri.conf.json`

ウィンドウサイズは要件定義書 §6 の「常駐前提・縦長デスクトップアプリ」の方針に合わせて 380×600。

```json
"app": {
  "windows": [{
    "title": "TaskTimer",
    "width": 380,
    "height": 600,
    "minWidth": 360,
    "minHeight": 480,
    "resizable": true
  }]
}
```

### `App.tsx`：ルーティング

```tsx
import { Routes, Route, Navigate } from "react-router-dom";
import AppShell from "./components/layout/AppShell";
import TasksPage from "./pages/TasksPage";
import SummaryPage from "./pages/SummaryPage";
import SettingsPage from "./pages/SettingsPage";

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<TasksPage />} />
        <Route path="/summary" element={<SummaryPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
```

### `main.tsx`：Provider 構成

`QueryClientProvider`（M2 で使う）と `BrowserRouter` を最上位で包む。

```tsx
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 30,
      refetchOnWindowFocus: false,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
```

### `AppShell` + `Sidebar`

ヘッダー + 縦型サイドバー + メイン領域のシンプルな枠。サイドバーは lucide-react の `ListChecks` / `BarChart3` / `Settings` アイコンを使い、`NavLink` で現在ページをハイライト。

```tsx
const items = [
  { to: "/", label: "タスク", Icon: ListChecks },
  { to: "/summary", label: "サマリー", Icon: BarChart3 },
  { to: "/settings", label: "設定", Icon: Settings },
] as const;
```

### `lib/formatters.ts`

`HH:MM:SS` 形式に変換する `formatDuration(seconds)` などを先に作っておく。M3 のタイマー表示で使う。

## つまずいた点

### Tauri テンプレートが React 19 を入れてくる

`create-tauri-app` の `react-ts` テンプレートが最新の React 19 を入れてきた。要件定義書の React 18 に揃えるためには **手動で `package.json` を書き換えて `npm install` し直す** だけでよかった。Tauri 側のコードに 19 依存はないので問題なし。

### `tauri-plugin-opener` を入れてしまったが使わない

テンプレートのデフォルトで入る `tauri-plugin-opener` は外部リンクを OS のブラウザで開くプラグイン。TaskTimer は完全オフラインなので不要。**Cargo.toml と lib.rs から外し、フロント依存からも削除**（M1 の作業に組み込み）。

## 検証

開発環境では Rust ツールチェインの問題があった（M1 記事に詳述）ため、フロントエンド側の検証を先にやって OK としつつ、Tauri 起動の最終確認はユーザー実機で実施：

```bash
npx tsc --noEmit          # 型エラー 0 件
npx vite build             # 199 KB / gzip 64 KB
```

そのうえで実機で `npm run tauri dev` を実行 → 380×600 のウィンドウが起動 → サイドバーから 3 ページを遷移できることを確認。

## コミット

```
chore: initialize Tauri 2.0 + React 18 + TypeScript scaffolding (M0)
```

## 次へ

[M1: SQLite スキーマとマイグレーション](./M1-sqlite-layer.md) では、`%APPDATA%/com.tasktimer.app/data.db` に 4 テーブル（`tasks` / `time_entries` / `snapshots` / `settings`）を初期化し、`schema_version` キーでバージョン管理する仕組みを入れる。**ここで Windows 環境の Rust ビルド事情にぶつかった話** も書く。
