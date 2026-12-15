CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Owner feedback from the weekly Tune panel (owner-only writes; see src/worker.js postFeedback).
CREATE TABLE IF NOT EXISTS feedback (
  week TEXT NOT NULL,
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  meta TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (week, kind, key)
);
