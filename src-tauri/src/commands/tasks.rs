use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

use crate::db::AppDb;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Task {
    pub id: String,
    pub name: String,
    pub description: String,
    pub status: String,
    pub sort_order: i64,
    pub created_at: String,
    pub completed_at: Option<String>,
}

const SELECT_TASK_FIELDS: &str =
    "id, name, description, status, sort_order, created_at, completed_at";

fn row_to_task(row: &rusqlite::Row) -> rusqlite::Result<Task> {
    Ok(Task {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        status: row.get(3)?,
        sort_order: row.get(4)?,
        created_at: row.get(5)?,
        completed_at: row.get(6)?,
    })
}

fn fetch_task(conn: &Connection, id: &str) -> Result<Task, String> {
    conn.query_row(
        &format!("SELECT {SELECT_TASK_FIELDS} FROM tasks WHERE id = ?1"),
        [id],
        row_to_task,
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_tasks(db: State<'_, AppDb>, status: Option<String>) -> Result<Vec<Task>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let status = status.unwrap_or_else(|| "active".to_string());
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {SELECT_TASK_FIELDS} FROM tasks WHERE status = ?1 ORDER BY sort_order ASC, created_at ASC"
        ))
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([&status], row_to_task)
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_task(
    db: State<'_, AppDb>,
    name: String,
    description: Option<String>,
) -> Result<Task, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("errors.task.name_required".to_string());
    }
    if name.chars().count() > 200 {
        return Err("errors.task.name_too_long".to_string());
    }

    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let description = description.unwrap_or_default();

    let max_sort: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(sort_order), -1) FROM tasks WHERE status = 'active'",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    let sort_order = max_sort + 1;

    conn.execute(
        "INSERT INTO tasks (id, name, description, status, sort_order, created_at, completed_at)
         VALUES (?1, ?2, ?3, 'active', ?4, ?5, NULL)",
        params![id, name, description, sort_order, now],
    )
    .map_err(|e| e.to_string())?;

    Ok(Task {
        id,
        name,
        description,
        status: "active".to_string(),
        sort_order,
        created_at: now,
        completed_at: None,
    })
}

#[tauri::command]
pub fn update_task(
    db: State<'_, AppDb>,
    id: String,
    name: Option<String>,
    description: Option<String>,
    sort_order: Option<i64>,
) -> Result<Task, String> {
    let name = name.map(|s| s.trim().to_string());
    if let Some(ref n) = name {
        if n.is_empty() {
            return Err("errors.task.name_required".to_string());
        }
        if n.chars().count() > 200 {
            return Err("errors.task.name_too_long".to_string());
        }
    }

    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE tasks SET
            name        = COALESCE(?1, name),
            description = COALESCE(?2, description),
            sort_order  = COALESCE(?3, sort_order)
         WHERE id = ?4",
        params![name, description, sort_order, id],
    )
    .map_err(|e| e.to_string())?;

    fetch_task(&conn, &id)
}

#[tauri::command]
pub fn complete_task(db: State<'_, AppDb>, id: String) -> Result<Task, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE tasks SET status = 'completed', completed_at = ?1 WHERE id = ?2",
        params![now, id],
    )
    .map_err(|e| e.to_string())?;
    fetch_task(&conn, &id)
}

#[tauri::command]
pub fn reactivate_task(db: State<'_, AppDb>, id: String) -> Result<Task, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    // Send the restored task to the bottom of the active list.
    let max_sort: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(sort_order), -1) FROM tasks WHERE status = 'active'",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE tasks SET status = 'active', completed_at = NULL, sort_order = ?1 WHERE id = ?2",
        params![max_sort + 1, id],
    )
    .map_err(|e| e.to_string())?;
    fetch_task(&conn, &id)
}

#[tauri::command]
pub fn delete_task(db: State<'_, AppDb>, id: String) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM tasks WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn reorder_tasks(db: State<'_, AppDb>, ordered_ids: Vec<String>) -> Result<(), String> {
    let mut conn = db.0.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    for (idx, id) in ordered_ids.iter().enumerate() {
        tx.execute(
            "UPDATE tasks SET sort_order = ?1 WHERE id = ?2",
            params![idx as i64, id],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}
