-- 059: Adventure play. The story log of a quest, and per-quest table state:
-- the roll the narrator is waiting on, abilities spent, and whether the owner
-- has seen the ending.
CREATE TABLE IF NOT EXISTS adventure_log (
  id TEXT PRIMARY KEY,
  quest_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  who TEXT NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  data_json TEXT,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS adventure_log_quest ON adventure_log (quest_id, seq);
CREATE TABLE IF NOT EXISTS adventure_table (
  quest_id TEXT PRIMARY KEY,
  call_json TEXT,
  spent_json TEXT NOT NULL DEFAULT '[]',
  turns INTEGER NOT NULL DEFAULT 0,
  last_picture_turn INTEGER NOT NULL DEFAULT -99,
  seen_end INTEGER NOT NULL DEFAULT 0
);
