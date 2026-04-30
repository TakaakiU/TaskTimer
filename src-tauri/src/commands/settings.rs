use std::collections::HashMap;

use rusqlite::params;
use tauri::State;

use crate::db::AppDb;

const SETTABLE_KEYS: &[&str] = &[
    "always_on_top",
    "confirm_on_stop",
    "snapshot_interval_sec",
    "window_width",
    "window_height",
    "concurrency_mode",
    "aggregation_mode",
    "language",
];

#[tauri::command]
pub fn get_settings(db: State<'_, AppDb>) -> Result<HashMap<String, String>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT key, value FROM settings")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
        })
        .map_err(|e| e.to_string())?;
    let mut result = HashMap::new();
    for row in rows {
        let (k, v) = row.map_err(|e| e.to_string())?;
        result.insert(k, v);
    }
    Ok(result)
}

#[tauri::command]
pub fn update_setting(
    db: State<'_, AppDb>,
    key: String,
    value: String,
) -> Result<(), String> {
    if !SETTABLE_KEYS.contains(&key.as_str()) {
        return Err("errors.settings.unknown_key".to_string());
    }
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT OR REPLACE INTO settings(key, value) VALUES (?1, ?2)",
        params![key, value],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}
