use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::db::AppDb;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TimeEntry {
    pub id: String,
    pub task_id: String,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub duration_seconds: Option<i64>,
    pub adjustment_seconds: i64,
    pub note: String,
    pub date: String,
    pub source: String,
}

pub const SELECT_ENTRY_FIELDS: &str =
    "id, task_id, started_at, ended_at, duration_seconds, adjustment_seconds, note, date, source";

pub fn row_to_entry(row: &rusqlite::Row) -> rusqlite::Result<TimeEntry> {
    Ok(TimeEntry {
        id: row.get(0)?,
        task_id: row.get(1)?,
        started_at: row.get(2)?,
        ended_at: row.get(3)?,
        duration_seconds: row.get(4)?,
        adjustment_seconds: row.get(5)?,
        note: row.get(6)?,
        date: row.get(7)?,
        source: row.get(8)?,
    })
}

pub fn fetch_entry(conn: &Connection, id: &str) -> Result<TimeEntry, String> {
    conn.query_row(
        &format!("SELECT {SELECT_ENTRY_FIELDS} FROM time_entries WHERE id = ?1"),
        [id],
        row_to_entry,
    )
    .map_err(|e| e.to_string())
}

pub fn fetch_running_for_task(
    conn: &Connection,
    task_id: &str,
) -> Result<Option<TimeEntry>, String> {
    conn.query_row(
        &format!(
            "SELECT {SELECT_ENTRY_FIELDS} FROM time_entries
             WHERE ended_at IS NULL AND task_id = ?1
             ORDER BY started_at DESC LIMIT 1"
        ),
        [task_id],
        row_to_entry,
    )
    .optional()
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_entries(
    db: State<'_, AppDb>,
    date_from: String,
    date_to: String,
    task_id: Option<String>,
) -> Result<Vec<TimeEntry>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let rows: Vec<TimeEntry> = if let Some(tid) = task_id {
        let sql = format!(
            "SELECT {SELECT_ENTRY_FIELDS} FROM time_entries
             WHERE date BETWEEN ?1 AND ?2 AND task_id = ?3
             ORDER BY started_at ASC"
        );
        let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
        let collected: Vec<TimeEntry> = stmt
            .query_map(params![date_from, date_to, tid], row_to_entry)
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        collected
    } else {
        let sql = format!(
            "SELECT {SELECT_ENTRY_FIELDS} FROM time_entries
             WHERE date BETWEEN ?1 AND ?2
             ORDER BY started_at ASC"
        );
        let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
        let collected: Vec<TimeEntry> = stmt
            .query_map(params![date_from, date_to], row_to_entry)
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        collected
    };
    Ok(rows)
}

#[tauri::command]
pub fn update_entry(
    db: State<'_, AppDb>,
    id: String,
    duration_seconds: Option<i64>,
    note: Option<String>,
) -> Result<TimeEntry, String> {
    if let Some(d) = duration_seconds {
        if d < 0 {
            return Err("errors.entry.duration_negative".to_string());
        }
    }
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE time_entries SET
            duration_seconds = COALESCE(?1, duration_seconds),
            note             = COALESCE(?2, note)
         WHERE id = ?3",
        params![duration_seconds, note, id],
    )
    .map_err(|e| e.to_string())?;
    fetch_entry(&conn, &id)
}

#[tauri::command]
pub fn delete_entry(db: State<'_, AppDb>, id: String) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM time_entries WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}
