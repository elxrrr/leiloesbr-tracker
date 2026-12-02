-- LeilõesBR Radar D1 Schema

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES
  ('refresh_interval_hours', '4', '2026-12-01T00:00:00.000Z'),
  ('auto_sync_enabled', 'true', '2026-12-01T00:00:00.000Z'),
  ('items_per_fetch', '84', '2026-12-01T00:00:00.000Z'),
  ('passcode_hash', '', '2026-12-01T00:00:00.000Z'),
  ('last_cron_at', '', '2026-12-01T00:00:00.000Z'),
  ('last_cron_summary', '', '2026-12-01T00:00:00.000Z');

CREATE TABLE IF NOT EXISTS saved_searches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_email TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT '',
  keyword TEXT NOT NULL,
  exclude_terms TEXT NOT NULL DEFAULT '',
  uf TEXT NOT NULL DEFAULT '*',
  min_price INTEGER,
  max_price INTEGER,
  source TEXT NOT NULL DEFAULT 'andamento',
  sort_mode TEXT NOT NULL DEFAULT '1',
  color TEXT NOT NULL DEFAULT '#2563eb',
  enabled INTEGER NOT NULL DEFAULT 1,
  is_initialized INTEGER NOT NULL DEFAULT 0,
  total_remote_count INTEGER NOT NULL DEFAULT 0,
  last_synced_at TEXT,
  last_new_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS items (
  piece_id TEXT PRIMARY KEY,
  auction_id TEXT NOT NULL,
  title TEXT NOT NULL,
  image_url TEXT NOT NULL,
  catalog_url TEXT NOT NULL,
  auction_house TEXT NOT NULL DEFAULT '',
  auction_house_url TEXT NOT NULL DEFAULT '',
  state_uf TEXT NOT NULL DEFAULT '',
  auction_date_raw TEXT NOT NULL DEFAULT '',
  auction_at TEXT,
  price_cents INTEGER,
  previous_price_cents INTEGER,
  price_changed_at TEXT,
  badge TEXT NOT NULL DEFAULT '',
  is_favorite INTEGER NOT NULL DEFAULT 0,
  favorited_at TEXT,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  hidden_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  max_bid_cents INTEGER,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS search_items (
  search_id INTEGER NOT NULL REFERENCES saved_searches(id) ON DELETE CASCADE,
  piece_id TEXT NOT NULL REFERENCES items(piece_id) ON DELETE CASCADE,
  is_new INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  matched_at TEXT NOT NULL,
  seen_at TEXT,
  PRIMARY KEY (search_id, piece_id)
);

CREATE TABLE IF NOT EXISTS user_items (
  account_email TEXT NOT NULL,
  piece_id TEXT NOT NULL REFERENCES items(piece_id) ON DELETE CASCADE,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  favorited_at TEXT,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  hidden_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  max_bid_cents INTEGER,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_email, piece_id)
);

CREATE TABLE IF NOT EXISTS sync_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_email TEXT NOT NULL DEFAULT '',
  trigger_type TEXT NOT NULL,
  search_id INTEGER,
  search_name TEXT,
  fetched_count INTEGER NOT NULL DEFAULT 0,
  new_count INTEGER NOT NULL DEFAULT 0,
  price_changes INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  error_message TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_saved_searches_account ON saved_searches(account_email, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_search_items_new ON search_items(search_id, is_new, is_active);
CREATE INDEX IF NOT EXISTS idx_search_items_piece ON search_items(piece_id);
CREATE INDEX IF NOT EXISTS idx_user_items_fav ON user_items(account_email, is_favorite, favorited_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_items_hidden ON user_items(account_email, is_hidden, hidden_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_favorite ON items(is_favorite, favorited_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_hidden ON items(is_hidden, hidden_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_auction_at ON items(auction_at);
CREATE INDEX IF NOT EXISTS idx_sync_logs_account ON sync_logs(account_email, id DESC);
CREATE INDEX IF NOT EXISTS idx_sync_logs_created ON sync_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS daily_quota (
  utc_day TEXT PRIMARY KEY,
  api_requests INTEGER NOT NULL DEFAULT 0,
  scrape_runs INTEGER NOT NULL DEFAULT 0,
  write_ops INTEGER NOT NULL DEFAULT 0,
  rows_written INTEGER NOT NULL DEFAULT 0,
  rows_read INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
