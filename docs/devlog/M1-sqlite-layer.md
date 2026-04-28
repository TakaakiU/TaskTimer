# M1: SQLite スキーマとマイグレーション

> 起動時に `%APPDATA%/com.tasktimer.app/data.db` を作成し、4 テーブルとデフォルト設定を投入する DB 層。**`tauri-plugin-sql` を採用予定だったが rusqlite に切り替えた**話と、Windows での Rust ビルド環境ハマりどころが本記事の主役。

## 目的

- アプリ起動時に SQLite ファイルが作られる
- 4 テーブル（`tasks` / `time_entries` / `snapshots` / `settings`）が存在する
- `settings` テーブルに 5 つの初期値 + `schema_version=1` が入る
- 接続を `Tauri::State` で共有し、後続マイルストーンの Tauri コマンドから使えるようにする

## 設計判断

### `tauri-plugin-sql` ではなく rusqlite を使う

要件定義書の依存リストには `tauri-plugin-sql` が挙げられていた。最初はそれに従って M0 で `tauri-plugin-sql` をインストール済み。しかし M1 で実装に入る段階で、**「SQL 実行は Rust 側で完結（フロントから直接 DB を触らない）」という設計判断**と相性が悪いことが分かった。

`tauri-plugin-sql` は本来 **JS から `Database.load("sqlite:data.db")` してクエリを書く** 使い方を想定したプラグイン。マイグレーションも JS 側の `Database.load()` 呼び出しタイミングで動く。Rust 側のコマンドからしかアクセスしないなら：

- **メリットがほぼない**（プラグインの主機能は JS バインディング）
- **バイナリサイズが膨らむ**（Phase 1 NFR の 30MB 目標に響く）
- マイグレーションを setup() で完結させたいのに、JS 側の `load()` 呼び出しを待つ必要がある

そこで `rusqlite`（`bundled` features で SQLite を C ソースから同梱）に切り替え。プラグイン依存を完全に外し、`Cargo.toml` から `tauri-plugin-sql`、`package.json` から `@tauri-apps/plugin-sql`、`capabilities/default.json` から `sql:*` 許可を全て除去した。

### DB ファイルの保存先

Tauri 2.0 の `app.path().app_data_dir()` は **identifier をベースにしたパス** を返す：

- Windows: `%APPDATA%\com.tasktimer.app\`
- macOS: `~/Library/Application Support/com.tasktimer.app/`
- Linux: `~/.local/share/com.tasktimer.app/`

要件定義書には `%APPDATA%\time-tracker\data.db` と書かれていたが、これはプロジェクトのワーキング名 `time-tracker` を引きずった表記。Tauri 標準の `app_data_dir()` をそのまま使ったほうが将来 `productName` を変えても追従しやすいので、`com.tasktimer.app` の方式を採用。

### マイグレーション戦略：`schema_version` キー方式

`tauri-plugin-sql` のマイグレーションヘルパは捨てたので、自前で実装。`settings` テーブルに `schema_version` キーを置き、起動時に「現バージョン → 必要なら次の SQL を順次適用」する素朴な方式：

```rust
fn run_migrations(conn: &mut Connection) -> rusqlite::Result<()> {
    let current = current_schema_version(conn);
    if current < 1 {
        let tx = conn.transaction()?;
        tx.execute_batch(SCHEMA_V1)?;
        tx.execute(
            "INSERT OR REPLACE INTO settings(key, value) VALUES('schema_version', ?1)",
            [CURRENT_SCHEMA_VERSION.to_string()],
        )?;
        tx.commit()?;
    }
    // 将来 v2 を追加する時は: if current < 2 { ... }
    Ok(())
}
```

`schema.sql` は `include_str!` で同梱しているため、バイナリ単体でマイグレーション可能。

### 接続管理：`Mutex<Connection>`

rusqlite の `Connection` は `Send` だが `!Sync`。マルチスレッドで動く Tauri コマンドから共有するために `Mutex<Connection>` で包んで `app.manage()`：

```rust
pub struct AppDb(pub Mutex<Connection>);

// setup() 内で
let conn = db::init(app.handle())?;
app.manage(AppDb(Mutex::new(conn)));

// コマンドから使う
fn get_tasks(db: State<'_, AppDb>) -> Result<Vec<Task>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    // ...
}
```

シングルユーザーのデスクトップアプリ・短時間クエリのみなので、コネクションプール（`r2d2` 等）は overkill と判断。**1 接続を Mutex でシリアライズ**で十分。

### PRAGMA：foreign_keys と WAL

```rust
conn.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")?;
```

- **`foreign_keys = ON`**：要件 §4 の `time_entries.task_id ... ON DELETE CASCADE` を効かせる（SQLite はデフォルトで OFF）
- **`journal_mode = WAL`**：書き込み中の読み取りパフォーマンスと整合性のため。Phase 1 ではほぼ必須ではないが、後の `snapshots` 周りで効きそうな先行投資

`pragma_update(None, "journal_mode", "WAL")` という API は **journal_mode のように行を返すプラグマでは失敗する** 罠があるので、`execute_batch` で投げるのが無難。

## 実装内容

### スキーマ：`src-tauri/src/db/schema.sql`

要件 §4 のテーブル定義をそのまま SQL 化。`CREATE TABLE IF NOT EXISTS` にしているのは、何度実行しても冪等にするため：

```sql
CREATE TABLE IF NOT EXISTS tasks (
    id           TEXT PRIMARY KEY,
    name         TEXT NOT NULL,
    description  TEXT NOT NULL DEFAULT '',
    status       TEXT NOT NULL DEFAULT 'active',
    sort_order   INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL,
    completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

CREATE TABLE IF NOT EXISTS time_entries (
    id                 TEXT PRIMARY KEY,
    task_id            TEXT NOT NULL,
    started_at         TEXT NOT NULL,
    ended_at           TEXT,
    duration_seconds   INTEGER,
    adjustment_seconds INTEGER NOT NULL DEFAULT 0,
    note               TEXT NOT NULL DEFAULT '',
    date               TEXT NOT NULL,
    source             TEXT NOT NULL DEFAULT 'manual',
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_entries_task_id ON time_entries(task_id);
CREATE INDEX IF NOT EXISTS idx_entries_date    ON time_entries(date);

CREATE TABLE IF NOT EXISTS snapshots (
    id          TEXT PRIMARY KEY,
    task_id     TEXT NOT NULL,
    started_at  TEXT NOT NULL,
    snapshot_at TEXT NOT NULL,
    type        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

INSERT OR IGNORE INTO settings(key, value) VALUES
    ('always_on_top',         'false'),
    ('confirm_on_stop',       'true'),
    ('snapshot_interval_sec', '30'),
    ('window_width',          '380'),
    ('window_height',         '600');
```

### `src-tauri/src/db/mod.rs`

```rust
use std::path::PathBuf;
use std::sync::Mutex;

use rusqlite::Connection;
use tauri::{AppHandle, Manager};
use thiserror::Error;

pub struct AppDb(pub Mutex<Connection>);

const SCHEMA_V1: &str = include_str!("schema.sql");
const CURRENT_SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Error)]
pub enum DbError {
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("sqlite error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("path resolution failed: {0}")]
    Path(String),
}

pub fn init(app: &AppHandle) -> Result<Connection, DbError> {
    let app_data: PathBuf = app
        .path()
        .app_data_dir()
        .map_err(|e| DbError::Path(e.to_string()))?;
    std::fs::create_dir_all(&app_data)?;
    let db_path = app_data.join("data.db");

    let mut conn = Connection::open(&db_path)?;
    conn.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")?;

    run_migrations(&mut conn)?;
    println!("[db] initialized at {}", db_path.display());
    Ok(conn)
}
```

### `src-tauri/src/lib.rs`

```rust
mod db;

use std::sync::Mutex;
use db::AppDb;
use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let conn = db::init(app.handle())?;
            app.manage(AppDb(Mutex::new(conn)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

## つまずいた点

### MSVC リンカ `link.exe` が見つからない

`npm run tauri dev` で初めて Rust ビルドが走った瞬間、こうなった：

```
error: linker `link.exe` not found
  |
  = note: program not found

note: the msvc targets depend on the msvc linker but `link.exe` was not found
note: please ensure that Visual Studio 2017 or later, or Build Tools for
      Visual Studio were installed with the Visual C++ option
```

rustup 自体は `stable-x86_64-pc-windows-msvc` でセットアップ済み。だが MSVC ターゲットを使う以上、**Visual Studio もしくは Build Tools の C++ ワークロード（vcvars が提供する `link.exe` / `cl.exe`）が別途必要**。Visual Studio Installer に行って「C++ によるデスクトップ開発」ワークロードを追加するか、winget で：

```powershell
winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

を入れて解決。Tauri を Windows で始める人がほぼ必ず引っかかる第一関門。

### VS Code のターミナルで cargo が見えない

C++ ツールを入れた後も VS Code の統合ターミナルで `cargo` not found のままだった。原因は **VS Code がプロセス起動時の PATH をキャッシュしていて、rustup インストール時のユーザー PATH 更新を取り込んでいなかった** こと。VS Code を完全に再起動しても駄目で、Windows のサインアウト → サインインで初めて全プロセスに伝播。

緊急の暫定回避：

```powershell
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
```

恒久対応：**「Visual Studio 2022 用 Developer PowerShell」** をスタートメニューから開く。これなら `cargo` の PATH と MSVC ツールチェインが両方同時に通るので、`npm run tauri dev` がそのまま動く。Tauri を Windows でやるならこの Developer PowerShell を常用するのが最も摩擦が少ない。

### `pragma_update` が `journal_mode` で失敗する

最初のコードで `conn.pragma_update(None, "journal_mode", "WAL")?;` と書いたが、rusqlite の `pragma_update` は **値を返さないプラグマ専用**。`journal_mode` のように設定後に新しいモードを返すプラグマでは `Execute returned results - did you mean to call query?` 系のエラーになる。`execute_batch` でまとめて投げるのが正解：

```rust
conn.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")?;
```

## 検証

`npm run tauri dev` で起動 → コンソールに `[db] initialized at C:\Users\...\AppData\Roaming\com.tasktimer.app\data.db` の行が出る。エクスプローラで該当パスを開くと：

| ファイル | サイズ | 役割 |
|---|---|---|
| `data.db` | 4 KB | メインの SQLite ファイル |
| `data.db-wal` | 49 KB | WAL モードのジャーナル |
| `data.db-shm` | 32 KB | WAL の共有メモリ |

DB Browser for SQLite で `data.db` を開き、`settings` テーブルに **6 行**（初期値 5 行 + `schema_version=1`）が入っていることを確認できれば完成。

```
always_on_top         | false
confirm_on_stop       | true
snapshot_interval_sec | 30
window_width          | 380
window_height         | 600
schema_version        | 1
```

## コミット

```
feat(db): add SQLite schema and migration layer (M1)
```

## 次へ

[M2: タスク CRUD（並び替え含む）](./M2-task-crud.md) では、Tauri コマンド 6 本（CRUD + reorder）と TanStack Query フック、そして dnd-kit を使った並び替え可能なリスト UI を実装する。
