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
    ('confirm_on_stop',       'false'),
    ('snapshot_interval_sec', '30'),
    ('window_width',          '380'),
    ('window_height',         '600');
