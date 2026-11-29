CREATE TABLE IF NOT EXISTS allowance_jobs (
 reservation_id TEXT PRIMARY KEY REFERENCES companion_allowance_ledger(id),
 phase TEXT NOT NULL CHECK(phase IN ('queued','checking','preparing','paying','reconciling','confirmed','review','failed')),
 approved_total_cents INTEGER NOT NULL CHECK(approved_total_cents>0),
 decision TEXT NOT NULL DEFAULT '',
 payment_accepted INTEGER NOT NULL DEFAULT 0,
 merchant_confirmed INTEGER NOT NULL DEFAULT 0,
 message TEXT NOT NULL,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS allowance_job_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 reservation_id TEXT NOT NULL REFERENCES allowance_jobs(reservation_id),
 phase TEXT NOT NULL,
 message TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS allowance_quotes (
 reservation_id TEXT PRIMARY KEY REFERENCES companion_allowance_ledger(id),
 item_cents INTEGER NOT NULL,
 total_cents INTEGER NOT NULL,
 quoted_at TEXT NOT NULL,
 expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS allowance_ideas (
 id TEXT PRIMARY KEY,
 companion_id TEXT NOT NULL REFERENCES companions(id),
 title TEXT NOT NULL,
 item_url TEXT,
 target_cents INTEGER NOT NULL CHECK(target_cents>0),
 gift_hidden INTEGER NOT NULL DEFAULT 1,
 status TEXT NOT NULL DEFAULT 'saving' CHECK(status IN ('saving','saved','archived')),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS allowance_gift_reveals (
 reservation_id TEXT PRIMARY KEY REFERENCES companion_allowance_ledger(id),
 revealed_at TEXT NOT NULL
);
