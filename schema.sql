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

-- Owner site-adoption marks ("For site" via hold-to-mark on heart; owner-only reads & writes).
CREATE TABLE IF NOT EXISTS adoptions (
  code TEXT PRIMARY KEY,
  adopted_at TEXT NOT NULL
);

-- Owner review-deck skips ("Skipped" via swipe left or status row; owner-only reads & writes).
CREATE TABLE IF NOT EXISTS review_state (
  code TEXT PRIMARY KEY,
  skipped_at TEXT NOT NULL
);
