-- Tama Atlas accounts (Cloudflare D1 database "tama-atlas-accounts", binding DB).
-- Apply once to a new database. Safe to run again: every statement is "IF NOT EXISTS".
--
-- What is kept for an account: the email address, a scrambled form of the password (never the
-- password itself), the box the visitor ticked about age, whether and when the address was confirmed,
-- and their saved guide progress.
-- Deleting an account removes its rows from every table.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,           -- random
  email TEXT NOT NULL UNIQUE,    -- lower case
  salt TEXT NOT NULL,            -- random, per account
  hash TEXT NOT NULL,            -- HMAC-SHA-256(salt, key); the key is the password already stretched in the browser
  kdf INTEGER NOT NULL DEFAULT 1,-- which browser stretching the key was made with (see account.js)
  age_ok INTEGER NOT NULL,       -- when the "13 or older, or a parent is doing this" box was ticked (ms)
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,           -- SHA-256 of the token in the visitor's cookie
  user_id TEXT NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS saves (
  user_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,            -- JSON: { "paradise-…": { "v": text or null, "t": when it last changed (ms) } }
  rev INTEGER NOT NULL,          -- goes up by one with every change
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS resets (
  id TEXT PRIMARY KEY,           -- SHA-256 of the token in the emailed link
  user_id TEXT NOT NULL,
  expires INTEGER NOT NULL
);

-- Confirming an email address (added Dec 6): a link sent to the address, and a note once it was used.
CREATE TABLE IF NOT EXISTS confirms (
  id TEXT PRIMARY KEY,           -- SHA-256 of the token in the emailed link
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,           -- the address the link confirms (a link stops working once the address changes)
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS confirmed (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,           -- the address that was confirmed; the account counts as confirmed while it still uses it
  at INTEGER NOT NULL            -- when (ms)
);

CREATE TABLE IF NOT EXISTS limits (
  id TEXT PRIMARY KEY,           -- what is being counted, for example "login:203.0.113.7"
  count INTEGER NOT NULL,
  until INTEGER NOT NULL         -- the count starts again after this moment
);
