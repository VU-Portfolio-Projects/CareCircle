import { createRequire } from "node:module";
import type { DatabaseSync } from "node:sqlite";

const { DatabaseSync: Sqlite } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
export type Db = DatabaseSync;

const SCHEMA = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS circles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  patient_name TEXT NOT NULL,
  timezone TEXT NOT NULL,
  utc_offset_min INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  name TEXT NOT NULL,
  relation TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  role TEXT NOT NULL CHECK (role IN ('patient','caregiver','family')),
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS medicines (
  id TEXT PRIMARY KEY,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  name TEXT NOT NULL,
  strength TEXT NOT NULL,
  form TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  missed_dose_note TEXT NOT NULL DEFAULT '',
  schedule TEXT NOT NULL,              -- JSON Schedule
  units_per_dose REAL NOT NULL CHECK (units_per_dose > 0),
  start_date TEXT NOT NULL,
  end_date TEXT,
  stock REAL NOT NULL DEFAULT 0 CHECK (stock >= 0),
  critical INTEGER NOT NULL DEFAULT 0,
  pill TEXT NOT NULL,                  -- JSON { shape, colors }
  stopped_at TEXT,
  replaces TEXT REFERENCES medicines(id),   -- set when a schedule change started a new version
  created_at TEXT NOT NULL
);

-- One row per dose that someone marked. The primary key is the dose itself,
-- so two people tapping "Taken" at once can't record it twice or take stock twice.
CREATE TABLE IF NOT EXISTS dose_logs (
  dose_id TEXT PRIMARY KEY,
  medicine_id TEXT NOT NULL REFERENCES medicines(id),
  status TEXT NOT NULL CHECK (status IN ('taken','skipped')),
  at_date TEXT NOT NULL,
  at_minute INTEGER NOT NULL,
  reason TEXT,
  by_user TEXT NOT NULL REFERENCES users(id),
  logged_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS dose_logs_med ON dose_logs (medicine_id);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  title TEXT NOT NULL,
  with_whom TEXT NOT NULL,
  place TEXT NOT NULL,
  starts_at_date TEXT NOT NULL,
  starts_at_minute INTEGER NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  companion_id TEXT REFERENCES users(id),
  created_by TEXT NOT NULL REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_circle ON activity (circle_id, id DESC);
`;

export function openDb(path: string): Db {
  const db = new Sqlite(path);
  db.exec(SCHEMA);
  return db;
}

export function tx<T>(db: Db, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
