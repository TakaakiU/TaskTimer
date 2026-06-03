# オフライン同期ワークフロー（ローカル ⇄ GitHub）

開発用の Windows ローカル環境が GitHub に直接接続できないため、**`git bundle`** を「履歴を保ったまま運べる1ファイル」として使い、ブラウザ経由（Codespaces）で GitHub と双方向に同期する。

## トポロジー

```
[Windows ローカル]                [Codespaces (Linux)]            [GitHub]
   作業・コミット      --bundle-->    git で取り込み    --push/pull-->  origin
        ^                              ↑   ↓                            ^
        +-------------- bundle を持ち帰り --+                            |
                                       +--- ここはネイティブに同期 -----+
```

- **Codespaces ↔ GitHub**：通常の `git push` / `git pull`。摩擦なし。
- **ローカル ↔ GitHub**：直接つながらないので、`*.bundle` ファイルをブラウザでアップロード／ダウンロードして橋渡しする。
- `git bundle` は Git 公式のオフライン転送形式。**全コミット・タグ・ブランチを保持**し、双方向に使える。

---

## コミット対象の構造

GitHub に載るのは「ソースと設定とドキュメント」だけ。生成物・依存・ローカル設定は `.gitignore` で除外する。

### 追跡する（コミット対象）

| パス | 内容 |
|---|---|
| `src/` | React フロントエンド（components / hooks / stores / pages / lib / i18n / types） |
| `src-tauri/src/` | Rust バックエンド（commands / db / lib.rs / main.rs） |
| `src-tauri/Cargo.toml` `Cargo.lock` | Rust 依存定義とロック |
| `src-tauri/tauri.conf.json` `capabilities/` | Tauri 設定と権限 |
| `src-tauri/icons/` | アプリアイコン（バイナリ） |
| `package.json` `package-lock.json` | npm 依存定義とロック |
| `index.html` `vite.config` `postcss.config.js` 等 | ビルド設定 |
| `public/` | 静的アセット |
| `docs/` | 要件定義・開発記録（DevLog）・本書 |
| `README.md` `.gitignore` `.gitattributes` | リポジトリ説明・除外・属性 |

### 追跡しない（`.gitignore`）

| パス | 理由 |
|---|---|
| `node_modules/` | `npm install` で再生成 |
| `dist/` `dist-ssr/` | ビルド生成物 |
| `src-tauri/target/` | Cargo ビルド生成物（巨大） |
| `src-tauri/gen/schemas/` | Tauri が自動生成 |
| `*.log` `.DS_Store` `Thumbs.db` | ログ・OS の残骸 |
| `.vscode/*`（`extensions.json` を除く） | エディタ個人設定 |
| `.claude/` | Claude Code のローカル設定 |
| `*.bundle` | 本ワークフローの同期ファイル（コミットしない） |

> **改行コード**：`.gitattributes` でリポジトリ内を LF に統一している。Windows ↔ Linux を往復しても「全行 diff」にならない。

---

## 初回ブートストラップ（ローカル → GitHub）

### 1. ローカルで全履歴を bundle 化

```powershell
git bundle create tasktimer-full.bundle --all
git bundle verify tasktimer-full.bundle   # refs と完全性を確認
```

`--all` で全ブランチ＋全タグを含む。生成された `tasktimer-full.bundle` をブラウザのダウンロードフォルダ等へ置く。

### 2. GitHub に空リポジトリを作成（ブラウザ）

`github.com/new` で新規リポジトリを作る。**README/.gitignore/LICENSE は付けない**（空のまま。後で履歴を載せるため衝突を避ける）。

### 3. そのリポジトリで Codespace を起動（ブラウザ）

リポジトリの **Code → Codespaces → Create codespace on main**。Linux のフル端末が VS Code Web で開く。

### 4. bundle を Codespace へアップロードして取り込む

- VS Code Web のエクスプローラに `tasktimer-full.bundle` をドラッグ＆ドロップ（または右クリック → Upload）。
- Codespace のターミナルで：

```bash
# 空リポジトリの上に bundle の履歴を載せる
git pull tasktimer-full.bundle main      # main を取り込む
git fetch tasktimer-full.bundle "refs/tags/*:refs/tags/*"   # タグも取り込む
rm tasktimer-full.bundle                 # 同期ファイルは残さない
git push origin main --tags              # GitHub へ反映
```

これで GitHub に**履歴・タグ込み**で載る。以降 Codespaces は origin と直結。

---

## 日常の双方向同期（差分 bundle）

毎回 `--all` だと無駄が多いので、前回同期した位置からの**差分 bundle**を使う。同期済みの位置は `sync/last-synced` のようなタグで印を付けておくと管理が楽。

### A. ローカル → GitHub（手元の変更を上げる）

ローカル（PowerShell）：

```powershell
# 前回同期タグ（無ければ初回は --all）からの差分を bundle 化
git bundle create out.bundle sync/last-synced..main
# 同期位置を更新
git tag -f sync/last-synced main
```

`out.bundle` を Codespace にアップロードして：

```bash
git pull out.bundle main    # 差分を取り込む（fast-forward）
rm out.bundle
git push origin main
```

### B. GitHub → ローカル（Codespaces 側の変更を持ち帰る）

Codespace：

```bash
git pull origin main
git bundle create in.bundle sync/last-synced..main   # 初回は origin/main を範囲指定
git tag -f sync/last-synced main
```

`in.bundle` をダウンロードしてローカルへ。PowerShell：

```powershell
git pull in.bundle main
Remove-Item in.bundle
git tag -f sync/last-synced main
```

> **コツ**：常に「片方で commit → bundle → もう片方で pull」の一方向ずつにすると、衝突が起きにくい。両側で同時に同じ箇所を編集した場合は通常の merge/rebase で解決する（bundle は単なる転送手段なので、衝突解決は普段の Git と同じ）。

---

## トラブルシューティング

| 症状 | 対処 |
|---|---|
| `git pull bundle` が `not a valid object` | bundle が前提とする親コミットが手元に無い。`git bundle verify` で必要な prerequisite を確認し、範囲を広げて作り直す（`--all` で全量）。 |
| 取り込み後に全ファイルが変更扱い | 改行コード差。`.gitattributes` をコミットした上で `git add --renormalize .` を一度実行。 |
| タグが GitHub に出ない | `git push origin --tags` を忘れている。 |
| Codespace のディスクが膨らむ | `node_modules` / `target` は同期対象外。Codespace 側で `npm install` / `cargo build` し直す。 |
