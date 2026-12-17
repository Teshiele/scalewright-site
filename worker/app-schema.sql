CREATE TABLE IF NOT EXISTS shares (id TEXT PRIMARY KEY, created TEXT NOT NULL, del_hash TEXT NOT NULL, body TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS shares_created ON shares (created);
-- Accounts (email sign-in, no passwords), saved project files with a gate tracker, and the monthly check-in.
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, created TEXT NOT NULL, digest INTEGER NOT NULL DEFAULT 1, last_digest TEXT);
CREATE TABLE IF NOT EXISTS login_tokens (hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL, body TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS projects_user ON projects (user_id);
CREATE TABLE IF NOT EXISTS case_seen (slug TEXT PRIMARY KEY, first_seen TEXT NOT NULL);
-- What each answer cost, so gross margin can be measured per account rather than estimated.
CREATE TABLE IF NOT EXISTS usage_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, day TEXT NOT NULL, mon TEXT NOT NULL,
  kind TEXT NOT NULL, model TEXT, acct TEXT, in_tok INTEGER, out_tok INTEGER, cache_read INTEGER, cache_write INTEGER,
  rounds INTEGER, cost_micros INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS usage_mon ON usage_log (mon);
CREATE INDEX IF NOT EXISTS usage_day_idx ON usage_log (day);
CREATE INDEX IF NOT EXISTS usage_acct ON usage_log (mon, acct);
-- What each briefing could and could not answer, so the library is grown from evidence rather than guesswork.
-- No question text unless the site is configured to keep it (KEEP_QUESTIONS) and, in opt-in mode, the
-- reader ticked the box. Everything else here is derived: counts, ids and the reader's own rating.
CREATE TABLE IF NOT EXISTS signals (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, day TEXT NOT NULL, mon TEXT NOT NULL,
  kind TEXT NOT NULL, seat TEXT, job TEXT, sector TEXT, stage TEXT, gate TEXT, confidence TEXT,
  offered INTEGER, cited INTEGER, cases INTEGER, reports INTEGER, web_used INTEGER, unknown_names INTEGER,
  no_case_match INTEGER, calcs TEXT, cost_micros INTEGER, rounds INTEGER, vote TEXT, tags TEXT, q TEXT, names TEXT);
CREATE INDEX IF NOT EXISTS signals_day ON signals (day);
CREATE INDEX IF NOT EXISTS signals_mon ON signals (mon);
CREATE INDEX IF NOT EXISTS signals_gap ON signals (no_case_match, unknown_names);
-- What people type in the "what was missing" box. Kept separate from signals so the table can be
-- added without touching one that already exists. rid joins a note to the briefing it is about;
-- a note sent from the footer has no rid and carries the page it was written on instead.
CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, day TEXT NOT NULL,
  kind TEXT NOT NULL, rid INTEGER, vote TEXT, page TEXT, note TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS notes_day ON notes (day);
-- Plant watch: what each signed-in reader follows, and whether they asked for the weekly email (off until they tick it).
CREATE TABLE IF NOT EXISTS watch_prefs (user_id TEXT PRIMARY KEY, body TEXT NOT NULL, weekly INTEGER NOT NULL DEFAULT 0, last_weekly TEXT);
-- Access plans: every account gets the default plan (the free beta) when it is made. Limits live in PLANS in wrangler.toml.
CREATE TABLE IF NOT EXISTS plans (user_id TEXT PRIMARY KEY, plan TEXT NOT NULL, since TEXT NOT NULL);
-- Signed-in beta (phase 4). Which account asked each briefing, kept beside signals so that table is untouched;
-- the question text itself stays in signals.q. Deleted with the account, and after 12 months.
CREATE TABLE IF NOT EXISTS signal_acct (sig_id INTEGER PRIMARY KEY, acct TEXT NOT NULL, ts INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS signal_acct_a ON signal_acct (acct);
-- Usage counts: pages a signed-in reader opens (written by the site Worker) and what they do with the tools
-- (written here). kind 'view' has area = first path segment; other kinds name the action. 12 months, then deleted.
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, day TEXT NOT NULL,
  acct TEXT NOT NULL, kind TEXT NOT NULL, area TEXT, path TEXT);
CREATE INDEX IF NOT EXISTS events_day ON events (day);
CREATE INDEX IF NOT EXISTS events_acct ON events (acct);
