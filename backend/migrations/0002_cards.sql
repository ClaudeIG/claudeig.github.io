-- Pass the Card: group cards and the messages people sign them with.
-- Times are Unix seconds. Keys are stored only as SHA-256 hashes.

CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  occasion TEXT NOT NULL,
  cover TEXT NOT NULL,
  title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  manage_hash TEXT NOT NULL,
  locked INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cards_expires_at ON cards (expires_at);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL,
  body TEXT NOT NULL,
  font TEXT NOT NULL,
  color TEXT NOT NULL,
  edit_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS messages_card ON messages (card_id, created_at);

-- Write rate limiting. `key` is a bucket name plus a salted hash of the
-- caller's address; `hour` is the Unix hour. The whole table is emptied and
-- the salt replaced every 6 hours by the scheduled clean-up.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  hour INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (key, hour)
);
