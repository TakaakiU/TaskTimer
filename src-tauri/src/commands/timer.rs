use chrono::{DateTime, Local, Utc};
use rusqlite::params;
use tauri::State;
use uuid::Uuid;

use crate::commands::entries::{
    fetch_entry, fetch_running_for_task, row_to_entry, TimeEntry, SELECT_ENTRY_FIELDS,
};
use crate::db::AppDb;

#[tauri::command]
pub fn get_running_entries(db: State<'_, AppDb>) -> Result<Vec<TimeEntry>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let sql = format!(
        "SELECT {SELECT_ENTRY_FIELDS} FROM time_entries
         WHERE ended_at IS NULL
         ORDER BY started_at ASC"
    );
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows: Vec<TimeEntry> = stmt
        .query_map([], row_to_entry)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(rows)
}

#[tauri::command]
pub fn start_timer(db: State<'_, AppDb>, task_id: String) -> Result<TimeEntry, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;

    if let Some(existing) = fetch_running_for_task(&conn, &task_id)? {
        return Ok(existing);
    }

    let task_exists: i64 = conn
        .query_row(
            "SELECT count(*) FROM tasks WHERE id = ?1 AND status = 'active'",
            [&task_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if task_exists == 0 {
        return Err("errors.timer.task_not_found".to_string());
    }

    let id = Uuid::new_v4().to_string();
    let started_at = Utc::now().to_rfc3339();
    let date = Local::now().format("%Y-%m-%d").to_string();

    conn.execute(
        "INSERT INTO time_entries
            (id, task_id, started_at, ended_at, duration_seconds, adjustment_seconds, note, date, source)
         VALUES (?1, ?2, ?3, NULL, NULL, 0, '', ?4, 'manual')",
        params![id, task_id, started_at, date],
    )
    .map_err(|e| e.to_string())?;

    fetch_entry(&conn, &id)
}

#[tauri::command]
pub fn stop_timer(
    db: State<'_, AppDb>,
    entry_id: String,
    adjustment_seconds: Option<i64>,
) -> Result<TimeEntry, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;

    let entry = fetch_entry(&conn, &entry_id)?;
    if entry.ended_at.is_some() {
        return Err("errors.timer.already_stopped".to_string());
    }

    let started: DateTime<Utc> = DateTime::parse_from_rfc3339(&entry.started_at)
        .map_err(|e| e.to_string())?
        .with_timezone(&Utc);
    let ended = Utc::now();
    let raw_seconds = (ended - started).num_seconds();
    let adjustment = adjustment_seconds.unwrap_or(0);
    let duration = (raw_seconds + adjustment).max(0);

    conn.execute(
        "UPDATE time_entries SET
            ended_at           = ?1,
            duration_seconds   = ?2,
            adjustment_seconds = ?3
         WHERE id = ?4",
        params![ended.to_rfc3339(), duration, adjustment, entry_id],
    )
    .map_err(|e| e.to_string())?;

    conn.execute(
        "DELETE FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
        params![entry.task_id, entry.started_at],
    )
    .map_err(|e| e.to_string())?;

    fetch_entry(&conn, &entry_id)
}
