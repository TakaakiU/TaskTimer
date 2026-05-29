# TaskTimer 開発記録（DevLog）

工数管理デスクトップアプリ **TaskTimer** を **Tauri 2.0 + React 18 + TypeScript + SQLite** で 0 から構築する過程の記録です。各マイルストーン（M0, M1, ...）の完了時に追記し、技術ブログ記事として転載できる粒度でまとめています。

## 全体プラン

| フェーズ | 内容 | 状態 |
|---|---|---|
| Phase 1 | 基本機能（タスク管理・工数計測・復元・サマリー） | **完了**（v0.1.0） |
| 実利用フィードバック | 工数入力 UX・集計整合・完了タスク復活など | **完了**（v0.2.0） |
| Phase 2 | カレンダー連携（Microsoft 365 / Google Calendar） | 未着手 |
| Phase 3 | AI 自動計測（スクリーンキャプチャ + LLM 解析） | 未着手 |

> **Phase 1 後の積み残し・将来検討項目**は [docs/backlog.md](../backlog.md) にまとめてあります。実利用で痛点が見えたら都度更新。

Phase 1 は更に 7 マイルストーンに分割：

| マイルストーン | 内容 | 記事 |
|---|---|---|
| M0 | プロジェクト雛形・ルーティング・Tailwind | [M0-scaffolding.md](./M0-scaffolding.md) |
| M1 | SQLite スキーマとマイグレーション | [M1-sqlite-layer.md](./M1-sqlite-layer.md) |
| M2 | タスク CRUD（並び替え含む） | [M2-task-crud.md](./M2-task-crud.md) |
| M2.5 | 多言語対応（i18n）導入 | [M2.5-i18n.md](./M2.5-i18n.md) |
| M3 | タイマー & 工数エントリ | [M3-timer.md](./M3-timer.md) |
| M3.5 | 並行計測（Concurrent Timer）への方針転換 | [M3.5-concurrent-timer.md](./M3.5-concurrent-timer.md) |
| M4 | スナップショットとクラッシュ復元 | [M4-snapshot-restore.md](./M4-snapshot-restore.md) |
| M5 | サマリー（3 集計モード + Recharts） | [M5-summary.md](./M5-summary.md) |
| M6 | 設定 & ウィンドウ復元 | [M6-settings.md](./M6-settings.md) |
| M7 | Phase 1 仕上げ（既知バグ修正・Phase 2/3 IF 枠・ビルド最適化・README） | [M7-finalize.md](./M7-finalize.md) |
| M7 | テスト + Phase 2/3 IF 枠 | 予定 |
| v0.2.0 | 実利用フィードバック反映（工数入力 UX・集計整合・完了タスク復活・最小サイズ） | [v0.2.0-usage-feedback.md](./v0.2.0-usage-feedback.md) |

## 技術スタック

| レイヤー | 採用技術 |
|---|---|
| デスクトップ | Tauri 2.x |
| バックエンド | Rust（rusqlite, uuid, chrono, thiserror） |
| フロントエンド | React 18 + TypeScript 5 |
| ビルド | Vite 5 |
| スタイル | Tailwind CSS 3 |
| 状態管理 | Zustand 4（M3 以降で導入予定）|
| サーバー状態 | TanStack Query 5 |
| ルーティング | react-router-dom 6 |
| グラフ | Recharts 2（M5 で導入予定） |
| ドラッグ&ドロップ | dnd-kit |
| アイコン | lucide-react |
| 多言語対応 | i18next + react-i18next（ja / en） |

## 読み方

各マイルストーン記事は次の構成で書かれています。

- **目的** — このマイルストーンで達成したいこと
- **設計判断** — 選択肢があった場合の比較と決定理由（要件定義書からの逸脱はここで明示）
- **実装内容** — 主要ファイル、データフロー、コード抜粋
- **つまずいた点** — 実際に詰まったところと解決方法
- **検証** — 動作確認手順
- **次へ** — 次のマイルストーンの予告
