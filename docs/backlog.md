# 残タスク（Phase 1 後）

Phase 1（v0.1.0）出荷後の **積み残し・将来検討項目** をカテゴリ別に列挙したインボックスです。優先度は **「実利用での痛み」が見えてから** 確定する想定で、現時点では仮置き。

> **方針**：当面はアプリを実利用しながら気付きを溜め、痛点が明確になったものから順次着手する。テストや細かい品質整備は、いじって壊れて困った場所が見えてから書いた方が無駄が少ない。

---

## A. Phase 1 後の小さな積み残し

| 項目 | 重要度 | 労力 | メモ |
|---|---|---|---|
| **ウィンドウアイコンの差し替え** | 中 | 小 | 現状は Tauri デフォルト（オレンジの T マーク）。`npm run tauri icon path/to/source.png` でソース 1 枚から全サイズ展開可能 |
| **アプリ内ヘッダーロゴの整備** | 低 | 小 | 現状は `<h1>TaskTimer</h1>` のテキストのみ。Lucide アイコン併記 → 自前 SVG ロゴ、と段階的に置き換え予定 |
| `language=auto` 切替時の即時 OS 再検出 | 低 | 小 | 現状は次回起動で再検出。実害ほぼ無し |
| 年跨ぎ週の日別ラベルに年を入れる | 低 | 小 | `12/31〜1/2` のような週で年が抜ける（曜日のみ）。実害低 |
| Recharts の `React.lazy` 化 | 低 | 中 | サマリー画面まで Recharts のロードを遅延、初期表示の体感速度向上 |
| AdjustDialog の switch モード実機再検証 | 中 | 小 | M3.5 で休眠 → M6 で復活、本格的な実機検証はまだ |

## B. 品質整備（M7 で deferred したもの）

| 項目 | 重要度 | 労力 |
|---|---|---|
| **cargo test**：commands 全モジュール（約 40 ケース、インメモリ SQLite） | 中 | 大 |
| **Vitest**：lib / stores / hooks（約 30 ケース） | 中 | 大 |
| **i18n キー網羅性チェック**（ja / en の構造一致） | 低 | 小 |
| **ESLint Flat config 整備** | 中 | 中 |
| **`cargo clippy --all-targets -- -D warnings` クリーン化** | 中 | 中 |

## C. Phase 2（カレンダー連携）

IF 枠は M7 で先行配置済み（[src/types/calendar.ts](../src/types/calendar.ts)）。

- `MicrosoftGraphAdapter` 実装（OAuth + イベント取得）
- `GoogleCalendarAdapter` 実装
- 認証トークンの安全な永続化（OS Keychain / `tauri-plugin-stronghold` 等）
- カレンダーイベント表示 UI（サマリーへの統合）
- マッピングルール（条件 → タスク自動計上）の設定 UI
- `time_entries.source = 'calendar'` の編集可否ポリシー

## D. Phase 3（AI 自動計測）

IF 枠は M7 で先行配置済み（[src/types/sidecar.ts](../src/types/sidecar.ts)）。

- Python Sidecar 同梱（PyInstaller）
- スクリーンキャプチャ（pyautogui / mss）
- LLM 連携（OpenAI / Azure OpenAI 等）
- 推論結果の確認 UI
- `time_entries.source = 'ai'` の集計挙動
- **配布サイズへの影響評価**（+100MB 級になる懸念）
- Windows Defender 誤検知対策・コード署名

> 要件 §2 で「Phase 2 完了後に再評価」と明記されているため、判断は後回し。

## E. 配布・運用

| 項目 | 重要度 | 備考 |
|---|---|---|
| **Windows コード署名** | 中 | 未署名は SmartScreen 警告。OSS 公開時は必須級 |
| **自動アップデート**（`tauri-plugin-updater`） | 低 | 個人利用範囲なら手動配布で十分 |
| GitHub Releases などへの配布 | 低 | OSS 公開する場合 |

## F. ドキュメント／DevLog

- [README.md](../README.md) にスクリーンショット追加
- DevLog 記事の技術ブログ転載（はてなブログ・Zenn・Qiita 向け）
- 仕様書（`docs/requirements/`）の体裁統一

## G. 将来の検討候補（仕様書に保留中として記載済）

- **`priority` 集計モード**：[concurrent-timer.md §3.2](requirements/concurrent-timer.md) 参照。並走利用が常態化して `equal_split` だけでは不足、と判明したら再評価

---

## 実利用フェーズの動き方

1. **当面は使ってみる**（〜数週間）
2. 痛点・違和感・小バグが出たら本ファイルに追記、または都度ホットフィックス
3. ある程度溜まったら「品質整備マイルストーン（仮 M8）」として B カテゴリの一部 + A カテゴリのうち気になっているものをまとめて対処
4. その後 Phase 2 のキックオフを検討

優先度の数字は仮置きなので、実利用で順位が変わった時に随時更新する。
