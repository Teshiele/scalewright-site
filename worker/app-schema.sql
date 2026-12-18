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
-- Contract manufacturer map. firms is loaded from the private list by POST /admin/firms (ADMIN_TOKEN); names,
-- websites and contacts never leave the service except in an accepted introduction or the owner's queue.
CREATE TABLE IF NOT EXISTS firms (ref TEXT PRIMARY KEY, slug TEXT, name TEXT, website TEXT, domain TEXT, country TEXT, region TEXT, loc TEXT,
  site_regions TEXT, types TEXT, sectors TEXT, scale TEXT, capabilities TEXT, certifications TEXT, volume TEXT, about TEXT, contact TEXT,
  updated TEXT, run TEXT);
CREATE INDEX IF NOT EXISTS firms_domain ON firms (domain);
-- What a firm changed on its own profile (verified profile). Kept apart so a reload of the list never overwrites it.
CREATE TABLE IF NOT EXISTS firm_edits (ref TEXT PRIMARY KEY, body TEXT NOT NULL, updated TEXT NOT NULL, by_user TEXT);
-- Accounts that manage a firm's profile. status 'pending' holds a claim the owner checks (ref = 'pending:<site>').
CREATE TABLE IF NOT EXISTS firm_users (user_id TEXT NOT NULL, ref TEXT NOT NULL, status TEXT NOT NULL, since TEXT NOT NULL, website TEXT,
  PRIMARY KEY (user_id, ref));
CREATE INDEX IF NOT EXISTS firm_users_ref ON firm_users (ref);
CREATE TABLE IF NOT EXISTS briefs (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL, status TEXT NOT NULL,
  body TEXT NOT NULL, screen TEXT, deadline TEXT, widened INTEGER);
CREATE INDEX IF NOT EXISTS briefs_user ON briefs (user_id);
CREATE TABLE IF NOT EXISTS brief_firms (brief_id TEXT NOT NULL, ref TEXT NOT NULL, matched TEXT, score INTEGER, caps TEXT, sent TEXT, opened TEXT,
  reminded TEXT, status TEXT NOT NULL, reason TEXT, note TEXT, capacity_date TEXT, responded TEXT, introduced TEXT, reply14 TEXT, outcome60 TEXT,
  asked14 TEXT, asked60 TEXT, PRIMARY KEY (brief_id, ref));
CREATE INDEX IF NOT EXISTS brief_firms_ref ON brief_firms (ref);
-- Anonymous questions on a brief: a manufacturer that received it asks, the buyer answers. Neither side's identity is
-- shown, and contact details are stripped from the text. shared = 1 shows the answer to every manufacturer on the brief.
CREATE TABLE IF NOT EXISTS brief_qs (id INTEGER PRIMARY KEY AUTOINCREMENT, brief_id TEXT NOT NULL, ref TEXT NOT NULL, created TEXT NOT NULL,
  q TEXT NOT NULL, a TEXT, answered TEXT, shared INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS brief_qs_b ON brief_qs (brief_id);
-- The structured part of a manufacturer's "interested" reply (equipment fit, proposed next step, earliest start).
CREATE TABLE IF NOT EXISTS brief_replies (brief_id TEXT NOT NULL, ref TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (brief_id, ref));
-- Open capacity: a claimed firm posts a slot it can fill. A slot ends at its end date or 60 days after it was
-- posted or renewed, whichever comes first, so the board never shows stale capacity.
CREATE TABLE IF NOT EXISTS capacity (id TEXT PRIMARY KEY, ref TEXT NOT NULL, user_id TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL,
  from_date TEXT NOT NULL, to_date TEXT, expires TEXT NOT NULL, scale TEXT, capabilities TEXT NOT NULL, equipment TEXT, note TEXT,
  status TEXT NOT NULL DEFAULT 'open', reminded TEXT);
CREATE INDEX IF NOT EXISTS capacity_ref ON capacity (ref);
CREATE INDEX IF NOT EXISTS capacity_open ON capacity (status, expires);
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT);
-- First contact with listed firms (claim-your-profile outreach) and the opt-out list. suppress.k is a domain or a ref.
CREATE TABLE IF NOT EXISTS outreach (ref TEXT PRIMARY KEY, channel TEXT, status TEXT NOT NULL, updated TEXT NOT NULL, note TEXT);
CREATE TABLE IF NOT EXISTS suppress (k TEXT PRIMARY KEY, since TEXT NOT NULL, reason TEXT);

-- Saved briefings: the same question, facts, seat and page answered again from here for 30 days, at no AI cost.
CREATE TABLE IF NOT EXISTS answer_cache (k TEXT PRIMARY KEY, ts INTEGER NOT NULL, hits INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL);

-- A brief sent through a firm's own link (/makers/?to=<ref>): first dibs for that firm until `until` (about one
-- working day; one extension). status open | kept (the firm said yes) | released (declined, or the buyer widened) |
-- lapsed (no answer in time). widen = 1: the buyer agreed it may then go to other firms that fit.
CREATE TABLE IF NOT EXISTS brief_dibs (brief_id TEXT PRIMARY KEY, ref TEXT NOT NULL, until TEXT NOT NULL, extended INTEGER NOT NULL DEFAULT 0,
  widen INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS brief_dibs_ref ON brief_dibs (ref);
-- Firm plans and introduction fees (firmplan.js). Switched off until FIRM_PRICING_ON = "1"; nothing is charged
-- until a payment provider is set up. status: reserved (asked before payments exist), active, cancelled.
CREATE TABLE IF NOT EXISTS firm_subs (ref TEXT PRIMARY KEY, status TEXT NOT NULL, founding INTEGER NOT NULL DEFAULT 0, period TEXT NOT NULL,
  price_usd INTEGER NOT NULL, since TEXT NOT NULL, updated TEXT NOT NULL, provider_id TEXT);
-- One row per introduction: why = own-link | plan | first-free | fee; status = free | waived (pricing or payments off) | due | paid.
CREATE TABLE IF NOT EXISTS firm_charges (ref TEXT NOT NULL, brief_id TEXT NOT NULL, created TEXT NOT NULL, why TEXT NOT NULL, usd INTEGER NOT NULL,
  status TEXT NOT NULL, PRIMARY KEY (ref, brief_id));

-- Scale-up jobs board (worker/src/jobs.js). Posts by claimed firms; pub is the public copy the site renders.
-- status pending | live | rejected | closed. A post is live for 30 days (expires), then closed; deleted 12 months after closing.
CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, ref TEXT NOT NULL, user_id TEXT, created TEXT NOT NULL, updated TEXT NOT NULL, status TEXT NOT NULL,
  posted TEXT, expires TEXT, closed TEXT, body TEXT NOT NULL, pub TEXT NOT NULL, hide INTEGER NOT NULL DEFAULT 0, chk TEXT,
  views INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0, note TEXT, fb TEXT, fb_asked TEXT);
CREATE INDEX IF NOT EXISTS jobs_ref ON jobs (ref);
CREATE INDEX IF NOT EXISTS jobs_status ON jobs (status, expires);
-- A candidate's job profile: the fields they checked (body), alerts and the separate "employers may ask" tick.
-- Deleted 24 months after they were last active, or at once on request.
CREATE TABLE IF NOT EXISTS job_profiles (user_id TEXT PRIMARY KEY, created TEXT NOT NULL, updated TEXT NOT NULL, active TEXT NOT NULL, body TEXT NOT NULL,
  alerts INTEGER NOT NULL DEFAULT 0, share INTEGER NOT NULL DEFAULT 0, cv_key TEXT, last_alert TEXT, warned TEXT);
-- CV files in the private R2 bucket. An old version stays only while an application still points at it.
CREATE TABLE IF NOT EXISTS job_files (key TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT, size INTEGER NOT NULL, created TEXT NOT NULL, current INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS job_files_user ON job_files (user_id);
CREATE TABLE IF NOT EXISTS job_apps (id TEXT PRIMARY KEY, job_id TEXT NOT NULL, user_id TEXT NOT NULL, created TEXT NOT NULL, file_key TEXT, note TEXT,
  name TEXT, email TEXT, status TEXT NOT NULL DEFAULT 'new', opened TEXT, gone TEXT);
CREATE INDEX IF NOT EXISTS job_apps_job ON job_apps (job_id);
CREATE INDEX IF NOT EXISTS job_apps_user ON job_apps (user_id);
-- Who opened a candidate's CV, and when: shown to the candidate.
CREATE TABLE IF NOT EXISTS job_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, user_id TEXT NOT NULL, job_id TEXT, ref TEXT, what TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS job_log_user ON job_log (user_id);
-- An employer's request to see an opted-in candidate's profile; the candidate says yes or no.
CREATE TABLE IF NOT EXISTS job_intros (job_id TEXT NOT NULL, user_id TEXT NOT NULL, created TEXT NOT NULL, status TEXT NOT NULL, answered TEXT, PRIMARY KEY (job_id, user_id));
-- Job page views by day and where they came from (google, linkedin, direct, site, other). Counts only.
CREATE TABLE IF NOT EXISTS job_stats (day TEXT NOT NULL, kind TEXT NOT NULL, src TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, src));
