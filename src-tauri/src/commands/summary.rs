use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Utc};
use rusqlite::params;
use serde::Serialize;
use tauri::State;

use crate::commands::entries::{row_to_entry, TimeEntry, SELECT_ENTRY_FIELDS};
use crate::db::AppDb;

#[derive(Debug, Serialize, Clone)]
pub struct TaskTotals {
    pub task_id: String,
    pub task_name: String,
    pub total_seconds: i64,
    pub wall_clock_seconds: i64,
    pub equal_split_seconds: i64,
    pub entry_count: i64,
}

#[derive(Debug, Serialize, Clone)]
pub struct DailyTotals {
    pub date: String,
    pub total_seconds: i64,
    pub wall_clock_seconds: i64,
    pub equal_split_seconds: i64,
    pub entries: Vec<TimeEntry>,
}

#[derive(Debug, Serialize, Clone)]
pub struct Summary {
    pub date_from: String,
    pub date_to: String,
    pub total_seconds: i64,
    pub wall_clock_seconds: i64,
    pub equal_split_seconds: i64,
    pub by_task: Vec<TaskTotals>,
    pub by_date: Vec<DailyTotals>,
}

fn parse_iso(ts: &str) -> Result<DateTime<Utc>, String> {
    DateTime::parse_from_rfc3339(ts)
        .map_err(|e| e.to_string())
        .map(|d| d.with_timezone(&Utc))
}

fn effective_end_ms(entry: &TimeEntry, now_ms: i64) -> Result<i64, String> {
    match &entry.ended_at {
        Some(ts) => Ok(parse_iso(ts)?.timestamp_millis()),
        None => Ok(now_ms),
    }
}

fn effective_duration_seconds(entry: &TimeEntry, now_ms: i64) -> Result<i64, String> {
    if let Some(d) = entry.duration_seconds {
        return Ok(d);
    }
    let start_ms = parse_iso(&entry.started_at)?.timestamp_millis();
    let end_ms = effective_end_ms(entry, now_ms)?;
    Ok(((end_ms - start_ms) / 1000).max(0))
}

#[derive(Clone, Copy)]
enum EventKind {
    Start,
    End,
}

struct SweepResult {
    wall_clock_seconds: i64,
    equal_split_seconds: HashMap<String, f64>,
}

/// Sweep-line over (start, end) pairs to compute:
/// - total wall-clock unique seconds (any task active)
/// - per-task equal-split share (1/N for each second of overlap)
fn sweep(intervals: &[(String, i64, i64)]) -> SweepResult {
    let mut events: Vec<(i64, &str, EventKind)> =
        Vec::with_capacity(intervals.len() * 2);
    for (task_id, start, end) in intervals {
        if end > start {
            events.push((*start, task_id, EventKind::Start));
            events.push((*end, task_id, EventKind::End));
        }
    }
    events.sort_by_key(|e| e.0);

    let mut active: HashSet<String> = HashSet::new();
    let mut wall_clock_ms: i64 = 0;
    let mut equal_split_ms: HashMap<String, f64> = HashMap::new();
    let mut prev_ts: Option<i64> = None;

    for (ts, task_id, kind) in events {
        if let Some(prev) = prev_ts {
            let gap_ms = ts - prev;
            if gap_ms > 0 && !active.is_empty() {
                wall_clock_ms += gap_ms;
                let share = gap_ms as f64 / active.len() as f64;
                for tid in &active {
                    *equal_split_ms.entry(tid.clone()).or_insert(0.0) += share;
                }
            }
        }
        match kind {
            EventKind::Start => {
                active.insert(task_id.to_string());
            }
            EventKind::End => {
                active.remove(task_id);
            }
        }
        prev_ts = Some(ts);
    }

    SweepResult {
        wall_clock_seconds: wall_clock_ms / 1000,
        equal_split_seconds: equal_split_ms
            .into_iter()
            .map(|(k, v)| (k, v / 1000.0))
            .collect(),
    }
}

#[tauri::command]
pub fn get_summary(
    db: State<'_, AppDb>,
    date_from: String,
    date_to: String,
) -> Result<Summary, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;

    let sql = format!(
        "SELECT {SELECT_ENTRY_FIELDS} FROM time_entries
         WHERE date BETWEEN ?1 AND ?2
         ORDER BY started_at ASC"
    );
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let entries: Vec<TimeEntry> = stmt
        .query_map(params![date_from, date_to], row_to_entry)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    drop(stmt);

    let now_ms = Utc::now().timestamp_millis();

    // Per-task name lookup
    let mut task_names: HashMap<String, String> = HashMap::new();
    {
        let mut name_stmt = conn
            .prepare("SELECT id, name FROM tasks")
            .map_err(|e| e.to_string())?;
        let rows = name_stmt
            .query_map([], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            })
            .map_err(|e| e.to_string())?;
        for row in rows {
            let (id, name) = row.map_err(|e| e.to_string())?;
            task_names.insert(id, name);
        }
    }

    // Build intervals for sweep. Anchor each interval at its start and extend it
    // by the *effective* duration (the stored/edited duration_seconds when
    // present) rather than ended_at. Otherwise an edited or stop-time-adjusted
    // duration would change raw_sum while wall-clock / equal-split kept using the
    // original ended_at, leaving the per-entry values and the aggregate out of
    // sync.
    let mut intervals: Vec<(String, i64, i64)> = Vec::with_capacity(entries.len());
    for entry in &entries {
        let start_ms = parse_iso(&entry.started_at)?.timestamp_millis();
        let dur_ms = effective_duration_seconds(entry, now_ms)? * 1000;
        intervals.push((entry.task_id.clone(), start_ms, start_ms + dur_ms));
    }

    let overall = sweep(&intervals);

    // raw_sum and entry_count per task
    let mut by_task_map: HashMap<String, TaskTotals> = HashMap::new();
    let mut total_raw: i64 = 0;
    for entry in &entries {
        let dur = effective_duration_seconds(entry, now_ms)?;
        total_raw += dur;
        let totals = by_task_map
            .entry(entry.task_id.clone())
            .or_insert_with(|| TaskTotals {
                task_id: entry.task_id.clone(),
                task_name: task_names
                    .get(&entry.task_id)
                    .cloned()
                    .unwrap_or_else(|| "—".to_string()),
                total_seconds: 0,
                wall_clock_seconds: 0,
                equal_split_seconds: 0,
                entry_count: 0,
            });
        totals.total_seconds += dur;
        totals.entry_count += 1;
    }

    // Per-task wall_clock: M3.5 invariant says one task has at most one running
    // entry at a time, so per-task entries never overlap themselves and the unique
    // wall-clock per task equals the raw per-task sum (effective durations).
    for entry in &entries {
        if let Some(totals) = by_task_map.get_mut(&entry.task_id) {
            totals.wall_clock_seconds += effective_duration_seconds(entry, now_ms)?;
        }
    }

    for (task_id, share_sec) in &overall.equal_split_seconds {
        if let Some(totals) = by_task_map.get_mut(task_id) {
            totals.equal_split_seconds = share_sec.round() as i64;
        }
    }

    let mut by_task: Vec<TaskTotals> = by_task_map.into_values().collect();
    by_task.sort_by(|a, b| b.total_seconds.cmp(&a.total_seconds));

    // Per-date breakdown
    let mut entries_by_date: HashMap<String, Vec<TimeEntry>> = HashMap::new();
    for entry in &entries {
        entries_by_date
            .entry(entry.date.clone())
            .or_default()
            .push(entry.clone());
    }

    let mut by_date: Vec<DailyTotals> = entries_by_date
        .into_iter()
        .map(|(date, day_entries)| {
            let mut day_intervals: Vec<(String, i64, i64)> =
                Vec::with_capacity(day_entries.len());
            let mut total = 0i64;
            for entry in &day_entries {
                let dur = effective_duration_seconds(entry, now_ms).unwrap_or(0);
                total += dur;
                let start_ms = parse_iso(&entry.started_at)
                    .map(|d| d.timestamp_millis())
                    .unwrap_or(0);
                day_intervals.push((
                    entry.task_id.clone(),
                    start_ms,
                    start_ms + dur * 1000,
                ));
            }
            let day_sweep = sweep(&day_intervals);
            let equal_split_total: f64 =
                day_sweep.equal_split_seconds.values().sum();
            DailyTotals {
                date,
                total_seconds: total,
                wall_clock_seconds: day_sweep.wall_clock_seconds,
                equal_split_seconds: equal_split_total.round() as i64,
                entries: day_entries,
            }
        })
        .collect();
    by_date.sort_by(|a, b| b.date.cmp(&a.date));

    let equal_split_overall_total: f64 =
        overall.equal_split_seconds.values().sum();

    Ok(Summary {
        date_from,
        date_to,
        total_seconds: total_raw,
        wall_clock_seconds: overall.wall_clock_seconds,
        equal_split_seconds: equal_split_overall_total.round() as i64,
        by_task,
        by_date,
    })
}
