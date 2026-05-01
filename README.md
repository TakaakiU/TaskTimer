# TaskTimer

タスクごとの作業時間を手動計測し、日別／タスク別／並走集計まで切替できる軽量デスクトップアプリです。完全オフライン、ローカル SQLite に全データを保存します。

- **デスクトップネイティブ**：Tauri 2.0 で OS の WebView を使うため、配布バイナリが小さい
- **並行計測対応**：複数タスクを同時に走らせて、3 種の集計モード（合計／実働／等分）で見方を切り替え
- **多言語対応**：日本語・英語をネイティブサポート（言語追加は JSON ファイル追加だけ）
- **クラッシュ復元**：30 秒間隔のスナップショットで、停め忘れも未確定セッションも安全に扱う

## 技術スタック

| レイヤー | 採用技術 |
|---|---|
| デスクトップ | Tauri 2.x |
| バックエンド | Rust（rusqlite + bundled SQLite, uuid, chrono, thiserror） |
| フロントエンド | React 18 + TypeScript 5 |
| ビルド | Vite 5 |
| スタイル | Tailwind CSS 3 |
| 状態管理 | Zustand 4（タイマー・設定）/ TanStack Query 5（サーバー状態） |
| ルーティング | react-router-dom 6 |
| グラフ | Recharts 2 |
| ドラッグ&ドロップ | dnd-kit |
| 多言語化 | i18next + react-i18next |

## 前提条件

- **Node.js** 20 LTS 以上
- **Rust** stable（rustup から）
- **Visual Studio Build Tools 2022** の C++ ワークロード（Windows 開発者向け、MSVC リンカが必要）
  - VS Installer から「C++ によるデスクトップ開発」を追加するか
  - `winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"`
- macOS / Linux は Tauri 公式の[前提条件](https://tauri.app/start/prerequisites/)に従ってください

## セットアップ

```bash
git clone <this-repo> TaskTimer
cd TaskTimer
npm install
```

Windows では「Visual Studio 2022 用 Developer PowerShell」を使うと、Cargo の PATH と MSVC ツール（`link.exe`）が両方揃った状態で起動するので最も摩擦が少ないです。

## 開発

```bash
npm run tauri dev
```

ホットリロード付きでウィンドウが起動します。フロント変更は即時反映、Rust 変更時はバイナリが再ビルドされます。

## ビルド（インストーラー生成）

```bash
npm run tauri build
```

Windows なら `src-tauri/target/release/bundle/msi/` 配下に `.msi` インストーラーが生成されます。

## テスト

```bash
npm run test         # Vitest（フロントエンドユニットテスト）
cargo test           # Rust（src-tauri/ で実行）
```

> 現状はテスト整備が最小限です。Phase 2 着手前に拡充予定（[docs/devlog/](docs/devlog/) 参照）。

## 主な操作

- **▶**：タスクの計測開始（並行計測モード OFF の場合は別タスクから自動切替）
- **■**：計測停止（停止確認 ON なら時間調整ダイアログ）
- **+ 新規**：タスク追加
- **ドラッグ ⋮⋮**：タスク並び替え
- **サマリー画面**：期間（日／週／月）と集計モード（合計／実働／等分）の組み合わせで参照、タスク行クリックで時間をクリップボードへコピー
- **設定画面**：言語・並行計測モード・停止確認・スナップショット間隔・常時前面・既定集計モードを切替、最下部の「規定値に戻す」で初期化

データは下記に保存されます：

- Windows: `%APPDATA%\com.tasktimer.app\data.db`
- macOS: `~/Library/Application Support/com.tasktimer.app/data.db`
- Linux: `~/.local/share/com.tasktimer.app/data.db`

## ディレクトリ構成

```
TaskTimer/
├── src/                       # React フロントエンド
│   ├── components/            # 機能別 UI コンポーネント
│   │   ├── layout/            # AppShell, Sidebar
│   │   ├── task/              # タスク関連
│   │   ├── timer/             # タイマー UI と AdjustDialog
│   │   ├── summary/           # サマリーページ部品
│   │   ├── settings/          # 設定ページ部品
│   │   └── common/            # ConfirmDialog, RestoreDialog 等
│   ├── hooks/                 # TanStack Query フック、useTimer 等
│   ├── stores/                # Zustand: timerStore, settingsStore
│   ├── pages/                 # 各ページのトップ
│   ├── lib/                   # tauriCommands, formatters, dateRange
│   ├── i18n/                  # i18next setup + locales/{ja,en}/*.json
│   └── types/                 # 型定義（task, timeEntry, summary, settings,
│                              #         snapshot, calendar, sidecar）
├── src-tauri/                 # Rust バックエンド
│   ├── src/
│   │   ├── commands/          # tasks, timer, entries, snapshot, summary, settings
│   │   ├── db/                # mod.rs (migrations) + schema.sql
│   │   ├── lib.rs             # invoke_handler 登録
│   │   └── main.rs            # エントリポイント
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── capabilities/default.json
└── docs/
    ├── requirements/          # 機能要件・仕様書
    └── devlog/                # マイルストーンごとの開発記録（技術ブログ用）
```

## ロードマップ

| フェーズ | 内容 | 状態 |
|---|---|---|
| Phase 1 | 基本機能（タスク管理・工数計測・復元・サマリー・設定・i18n） | **完了** |
| Phase 2 | カレンダー連携（Microsoft 365 / Google Calendar） | 未着手 |
| Phase 3 | AI スクリーン解析による自動計測 | 未着手 |

Phase 1 内のマイルストーン詳細は [docs/devlog/](docs/devlog/) を参照してください。

## ドキュメント

- 仕様書：[docs/requirements/](docs/requirements/)
- 開発記録（マイルストーン記事）：[docs/devlog/](docs/devlog/)
- Phase 1 後の積み残し／将来検討項目：[docs/backlog.md](docs/backlog.md)

## ライセンス

未定（個人利用）。OSS として公開する場合は MIT を予定。
