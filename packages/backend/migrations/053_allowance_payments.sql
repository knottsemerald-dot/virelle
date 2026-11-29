CREATE TABLE IF NOT EXISTS companion_allowance_payments (
  reservation_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK(provider IN ('privacy')),
  card_token TEXT UNIQUE,
  card_last_four TEXT,
  ceiling_cents INTEGER NOT NULL CHECK(ceiling_cents > 0),
  actual_cents INTEGER,
  transaction_token TEXT,
  status TEXT NOT NULL CHECK(status IN ('creating','ready','charged','closed','failed','refunded')),
  error_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(reservation_id) REFERENCES companion_allowance_ledger(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_allowance_payments_card ON companion_allowance_payments(card_token);
