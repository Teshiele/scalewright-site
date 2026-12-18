// Learning from the signed-in beta (phase 4): which account asked what, which parts of the site and which
// tools each account uses, and a private readout of it all for the owner. Every write is best effort: a
// failure here must never break an answer. What is kept, and for how long, is set out on /privacy/.
import * as FP from './firmplan.js';
const DAY = 86400000;
const keepDays = (env) => Math.max(30, Number(env.KEEP_DAYS || 365));

// One action by a signed-in reader: 'ask', 'review', 'match', 'project', 'watch', 'share'.
export async function event(env, acct, kind, area) {
  try {
    if (!env.APP || !acct) return;
    await env.APP.prepare('INSERT INTO events (ts, day, acct, kind, area) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(Date.now(), new Date().toISOString().slice(0, 10), acct, String(kind).slice(0, 20), area ? String(area).slice(0, 30) : null).run();
  } catch (e) { console.log('event failed:', e && e.message); }
}

// Ties a briefing's signal row (which holds the question) to the account that asked it.
export async function link(env, sigId, acct) {
  try {
    if (!env.APP || !acct || !sigId) return;
    await env.APP.prepare('INSERT OR IGNORE INTO signal_acct (sig_id, acct, ts) VALUES (?1, ?2, ?3)').bind(sigId, acct, Date.now()).run();
  } catch (e) { console.log('link failed:', e && e.message); }
}

// Daily: anything older than the retention period goes, questions and notes included.
export async function purge(env) {
  try {
    if (!env.APP) return;
    const cut = Date.now() - keepDays(env) * DAY;
    await env.APP.batch([
      env.APP.prepare('DELETE FROM events WHERE ts < ?1').bind(cut),
      env.APP.prepare('DELETE FROM signal_acct WHERE ts < ?1').bind(cut),
      env.APP.prepare('DELETE FROM signals WHERE ts < ?1').bind(cut),
      env.APP.prepare('DELETE FROM notes WHERE ts < ?1').bind(cut),
    ]);
  } catch (e) { console.log('purge failed:', e && e.message); }
}

// The owner's readout. Counts by part of the site and by tool, so the beta decides what gets built next,
// plus the recent questions and notes to read. No email addresses: accounts are counted, not named.
export async function report(env, days) {
  const n = Math.min(365, Math.max(1, Number(days) || 30));
  const since = Date.now() - n * DAY, d7 = Date.now() - 7 * DAY;
  const sinceDay = new Date(since).toISOString().slice(0, 10);
  const all = (q, ...b) => env.APP.prepare(q).bind(...b).all().then((r) => r.results || []).catch(() => []);
  const one = (q, ...b) => env.APP.prepare(q).bind(...b).first().catch(() => null);
  const [acc, act, act7, areas, tools, seats, sectors, votes, questions, gaps, notes, daily, caps, bmon] = await Promise.all([
    one("SELECT COUNT(*) AS total, SUM(CASE WHEN created >= ?1 THEN 1 ELSE 0 END) AS new FROM users", sinceDay),
    one('SELECT COUNT(DISTINCT acct) AS n FROM events WHERE ts >= ?1', since),
    one('SELECT COUNT(DISTINCT acct) AS n FROM events WHERE ts >= ?1', d7),
    all("SELECT area, COUNT(*) AS views, COUNT(DISTINCT acct) AS accounts FROM events WHERE kind = 'view' AND ts >= ?1 GROUP BY area ORDER BY accounts DESC, views DESC LIMIT 30", since),
    all("SELECT kind, COUNT(*) AS uses, COUNT(DISTINCT acct) AS accounts FROM events WHERE kind <> 'view' AND ts >= ?1 GROUP BY kind ORDER BY uses DESC", since),
    all("SELECT seat, COUNT(*) AS n FROM signals WHERE ts >= ?1 AND kind = 'ask' AND seat IS NOT NULL GROUP BY seat ORDER BY n DESC", since),
    all("SELECT sector, COUNT(*) AS n FROM signals WHERE ts >= ?1 AND sector IS NOT NULL GROUP BY sector ORDER BY n DESC LIMIT 15", since),
    one("SELECT SUM(CASE WHEN vote = 'up' THEN 1 ELSE 0 END) AS up, SUM(CASE WHEN vote = 'down' THEN 1 ELSE 0 END) AS down, COUNT(*) AS answers FROM signals WHERE ts >= ?1 AND kind = 'ask'", since),
    all("SELECT s.day, s.seat, s.sector, s.vote, s.q, CASE WHEN a.acct IS NULL THEN 0 ELSE 1 END AS signed_in FROM signals s LEFT JOIN signal_acct a ON a.sig_id = s.id WHERE s.ts >= ?1 AND s.kind = 'ask' AND s.q IS NOT NULL ORDER BY s.ts DESC LIMIT 40", since),
    all("SELECT day, seat, sector, q, names FROM signals WHERE ts >= ?1 AND kind = 'ask' AND q IS NOT NULL AND (no_case_match = 1 OR unknown_names > 0) ORDER BY ts DESC LIMIT 25", since),
    all('SELECT day, kind, vote, page, note FROM notes WHERE ts >= ?1 ORDER BY ts DESC LIMIT 40', since),
    all("SELECT day, COUNT(DISTINCT acct) AS accounts, SUM(CASE WHEN kind = 'view' THEN 1 ELSE 0 END) AS views FROM events WHERE ts >= ?1 GROUP BY day ORDER BY day DESC LIMIT 60", since),
    // Who reached the free AI allowance and when, with whether they then asked about Buyer Pro or a top-up.
    all("SELECT e.day, e.area, u.email, (SELECT GROUP_CONCAT(DISTINCT w.kind) FROM events w WHERE w.acct = e.acct AND w.kind IN ('want-pro', 'want-topup') AND w.ts >= e.ts) AS wants FROM events e LEFT JOIN users u ON u.id = e.acct WHERE e.kind = 'cap-hit' AND e.ts >= ?1 ORDER BY e.ts DESC LIMIT 100", since),
    // Briefs per active account, by calendar month (last 12): the beta's main revenue lever.
    all(`SELECT m.mon, m.active, COALESCE(b.briefs, 0) AS briefs, COALESCE(b.buyers, 0) AS buyers, COALESCE(i.intros, 0) AS intros FROM
      (SELECT strftime('%Y-%m', ts / 1000, 'unixepoch') AS mon, COUNT(DISTINCT acct) AS active FROM events GROUP BY mon) m
      LEFT JOIN (SELECT substr(created, 1, 7) AS mon, COUNT(*) AS briefs, COUNT(DISTINCT user_id) AS buyers FROM briefs GROUP BY mon) b ON b.mon = m.mon
      LEFT JOIN (SELECT substr(introduced, 1, 7) AS mon, COUNT(*) AS intros FROM brief_firms WHERE introduced IS NOT NULL GROUP BY mon) i ON i.mon = m.mon
      ORDER BY m.mon DESC LIMIT 12`),
  ]);
  return { days: n, accounts: { total: (acc && acc.total) || 0, new: (acc && acc.new) || 0, active: (act && act.n) || 0, active_7d: (act7 && act7.n) || 0 },
    areas, tools, seats, sectors, votes: votes || {}, daily, questions, gaps, notes, caps, bmon,
    firmplan: await FP.admin(env).catch(() => null) };
}
