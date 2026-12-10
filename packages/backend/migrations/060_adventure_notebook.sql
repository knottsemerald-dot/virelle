-- 060: The narrator's campaign notebook (2026-12-09). What the world
-- remembers between turns and quests: people, places, things, open threads.
-- The narrator writes it himself; she can read it and strike lines.
CREATE TABLE IF NOT EXISTS adventure_notebook (
  name TEXT PRIMARY KEY COLLATE NOCASE,
  kind TEXT NOT NULL DEFAULT 'thread',
  note TEXT NOT NULL,
  quest_id TEXT,
  updated_at TEXT NOT NULL
);
