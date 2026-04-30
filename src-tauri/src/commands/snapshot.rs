use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use tauri::State;
use uuid::Uuid;

use crate::commands::entries::{fetch_entry, row_to_entry, TimeEntry, SELECT_ENTRY_FIELDS};
use crate::db::AppDb;

#[derive(Debug, Serialize, Clone)]
pub struct Recovery {
    pub entry: TimeEntry,
    pub latest_snapshot_at: Option<String>,
}

fn refresh_snapshot(
    conn: &Connection,
    task_id: &str,
    started_at: &str,
) -> Result<(), String> {
    conn.execute(
        "DELETE FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
        params![task_id, started_at],
    )
    .map_err(|e| e.to_string())?;

    let id = Uuid::new_v4().to_string();
    let snapshot_at = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO snapshots (id, task_id, started_at, snapshot_at, type)
         VALUES (?1, ?2, ?3, ?4, 'periodic')",
        params![id, task_id, started_at, snapshot_at],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn save_snapshot(db: State<'_, AppDb>, entry_id: String) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let entry = fetch_entry(&conn, &entry_id)?;
    if entry.ended_at.is_some() {
        return Ok(());
    }
    refresh_snapshot(&conn, &entry.task_id, &entry.started_at)
}

#[tauri::command]
pub fn get_recoveries(db: State<'_, AppDb>) -> Result<Vec<Recovery>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let sql = format!(
        "SELECT {SELECT_ENTRY_FIELDS} FROM time_entries
         WHERE ended_at IS NULL
         ORDER BY started_at ASC"
    );
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let entries: Vec<TimeEntry> = stmt
        .query_map([], row_to_entry)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut result = Vec::with_capacity(entries.len());
    for entry in entries {
        let latest: Option<String> = conn
            .query_row(
                "SELECT MAX(snapshot_at) FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
                params![entry.task_id, entry.started_at],
                |r| r.get::<_, Option<String>>(0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .flatten();
        result.push(Recovery {
            entry,
            latest_snapshot_at: latest,
        });
    }
    Ok(result)
}

#[tauri::command]
pub fn resolve_recovery(
    db: State<'_, AppDb>,
    entry_id: String,
    action: String,
) -> Result<Option<TimeEntry>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let entry = fetch_entry(&conn, &entry_id)?;

    match action.as_str() {
        "continue" => {
            // Refresh the snapshot timestamp to "now" so the next
            // get_recoveries call sees this entry as fresh and the
            // recovery dialog does not loop on the same entry.
            refresh_snapshot(&conn, &entry.task_id, &entry.started_at)?;
            Ok(Some(entry))
        }
        "cap" => {
            let snapshot_at: Option<String> = conn
                .query_row(
                    "SELECT MAX(snapshot_at) FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
                    params![entry.task_id, entry.started_at],
                    |r| r.get::<_, Option<String>>(0),
                )
                .optional()
                .map_err(|e| e.to_string())?
                .flatten();

            let ended_at_str = snapshot_at.unwrap_or_else(|| entry.started_at.clone());
            let started: DateTime<Utc> = DateTime::parse_from_rfc3339(&entry.started_at)
                .map_err(|e| e.to_string())?
                .with_timezone(&Utc);
            let ended: DateTime<Utc> = DateTime::parse_from_rfc3339(&ended_at_str)
                .map_err(|e| e.to_string())?
                .with_timezone(&Utc);
            let duration = (ended - started).num_seconds().max(0);

            conn.execute(
                "UPDATE time_entries SET
                    ended_at           = ?1,
                    duration_seconds   = ?2,
                    adjustment_seconds = 0
                 WHERE id = ?3",
                params![ended_at_str, duration, entry_id],
            )
            .map_err(|e| e.to_string())?;

            conn.execute(
                "DELETE FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
                params![entry.task_id, entry.started_at],
            )
            .map_err(|e| e.to_string())?;

            Ok(Some(fetch_entry(&conn, &entry_id)?))
        }
        "delete" => {
            conn.execute(
                "DELETE FROM snapshots WHERE task_id = ?1 AND started_at = ?2",
                params![entry.task_id, entry.started_at],
            )
            .map_err(|e| e.to_string())?;
            conn.execute("DELETE FROM time_entries WHERE id = ?1", [&entry_id])
                .map_err(|e| e.to_string())?;
            Ok(None)
        }
        _ => Err("errors.recovery.invalid_action".to_string()),
    }
}
