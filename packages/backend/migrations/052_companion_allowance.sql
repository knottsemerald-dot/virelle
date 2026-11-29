CREATE TABLE IF NOT EXISTS companion_allowance_accounts (
  companion_id TEXT PRIMARY KEY,
  balance_cents INTEGER NOT NULL DEFAULT 0 CHECK(balance_cents >= 0),
  refill_cents INTEGER NOT NULL DEFAULT 0 CHECK(refill_cents >= 0),
  refill_cadence TEXT NOT NULL DEFAULT 'none' CHECK(refill_cadence IN ('none','weekly','monthly')),
  next_refill_at TEXT,
  single_purchase_limit_cents INTEGER NOT NULL DEFAULT 0 CHECK(single_purchase_limit_cents >= 0),
  frozen INTEGER NOT NULL DEFAULT 1 CHECK(frozen IN (0,1)),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS companion_allowance_ledger (
  id TEXT PRIMARY KEY,
  companion_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('fund','refill','reserve','release','spend','refund')),
  amount_cents INTEGER NOT NULL,
  title TEXT NOT NULL,
  merchant TEXT,
  item_url TEXT,
  status TEXT NOT NULL CHECK(status IN ('posted','reserved','ready','purchased','cancelled','refunded')),
  gift_hidden INTEGER NOT NULL DEFAULT 0 CHECK(gift_hidden IN (0,1)),
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(companion_id) REFERENCES companions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_allowance_ledger_companion_created ON companion_allowance_ledger(companion_id, created_at DESC);
