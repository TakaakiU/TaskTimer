use std::path::PathBuf;
use std::sync::Mutex;

use rusqlite::Connection;
use tauri::{AppHandle, Manager};
use thiserror::Error;

pub struct AppDb(pub Mutex<Connection>);

const SCHEMA_V1: &str = include_str!("schema.sql");
const MIGRATION_V2: &str = "
INSERT OR IGNORE INTO settings(key, value) VALUES
    ('concurrency_mode', 'concurrent'),
    ('aggregation_mode', 'raw_sum'),
    ('language',         'auto');
";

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

fn run_migrations(conn: &mut Connection) -> rusqlite::Result<()> {
    let current = current_schema_version(conn);

    if current < 1 {
        let tx = conn.transaction()?;
        tx.execute_batch(SCHEMA_V1)?;
        tx.execute(
            "INSERT OR REPLACE INTO settings(key, value) VALUES('schema_version', '1')",
            [],
        )?;
        tx.commit()?;
    }

    if current < 2 {
        let tx = conn.transaction()?;
        tx.execute_batch(MIGRATION_V2)?;
        tx.execute(
            "INSERT OR REPLACE INTO settings(key, value) VALUES('schema_version', '2')",
            [],
        )?;
        tx.commit()?;
    }

    Ok(())
}

fn current_schema_version(conn: &Connection) -> u32 {
    let table_exists: rusqlite::Result<i64> = conn.query_row(
        "SELECT count(*) FROM sqlite_master WHERE type='table' AND name='settings'",
        [],
        |r| r.get(0),
    );
    if !matches!(table_exists, Ok(n) if n > 0) {
        return 0;
    }
    conn.query_row(
        "SELECT value FROM settings WHERE key='schema_version'",
        [],
        |r| r.get::<_, String>(0),
    )
    .ok()
    .and_then(|s| s.parse().ok())
    .unwrap_or(0)
}
