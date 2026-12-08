-- 058: The Adventure page. One world row (where the party is, its backdrop and
-- the three quest seeds drawn for that place), the party's sheets, and quests.
CREATE TABLE IF NOT EXISTS adventure_world (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  realm_json TEXT,
  realm_source TEXT NOT NULL DEFAULT 'auto',
  realm_set_at TEXT,
  backdrop_url TEXT,
  backdrop_state TEXT NOT NULL DEFAULT 'none',
  seeds_json TEXT,
  seeds_realm TEXT,
  seeds_at TEXT
);
CREATE TABLE IF NOT EXISTS adventure_party (
  slug TEXT PRIMARY KEY,
  sheet_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS adventure_quests (
  id TEXT PRIMARY KEY,
  realm TEXT NOT NULL,
  seed_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  started_at TEXT NOT NULL,
  ended_at TEXT
);
