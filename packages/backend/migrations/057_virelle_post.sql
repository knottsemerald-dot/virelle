CREATE TABLE IF NOT EXISTS virelle_post_editions (
  id TEXT PRIMARY KEY,
  edition_date TEXT NOT NULL,
  edition_type TEXT NOT NULL CHECK (edition_type IN ('morning', 'late')),
  edition_number INTEGER NOT NULL DEFAULT 1,
  content_json TEXT NOT NULL,
  published_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (edition_date, edition_type, edition_number)
);
CREATE INDEX IF NOT EXISTS idx_virelle_post_published ON virelle_post_editions(published_at DESC);
