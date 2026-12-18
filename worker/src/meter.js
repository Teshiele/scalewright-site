// What each answer costs, recorded per account, so margin can be seen rather than guessed.
// Prices are US dollars per million tokens. Change them here when the published rates change.
const RATES = {
  'claude-opus-5-5': { in: 4, out: 20, cache_read: 0.2, cache_write: 5 },
  'claude-opus-5': { in: 5, out: 25, cache_read: 0.25, cache_write: 6.25 },
  'claude-sonnet-5-5': { in: 2, out: 10, cache_read: 0.1, cache_write: 2.5 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cache_read: 0.01, cache_write: 0.125 },
};
// Cache writes are charged above the input rate; 1.25x is the published multiplier and is used
// where a model is not listed above.
const rate = (model) => RATES[model] || { in: 4, out: 20, cache_read: 0.2, cache_write: 5 };

// Cost in millionths of a dollar, so it stays an integer.
export function costMicros(usage, model) {
  const r = rate(model), u = usage || {};
  const n = (k) => Number(u[k] || 0);
  return Math.round(
    (n('input_tokens') * r.in + n('output_tokens') * r.out +
     n('cache_read_input_tokens') * r.cache_read + n('cache_creation_input_tokens') * r.cache_write) / 1e6 * 1e6
    // Server-side web search is billed per search, not per token: USD 10 per 1,000.
    + n('web_searches') * 10000,
  );
}

export const today = (d = new Date()) => d.toISOString().slice(0, 10);
export const month = (d = new Date()) => d.toISOString().slice(0, 7);

// Metering must never break an answer, so every failure here is swallowed and logged.
export async function record(env, { kind, model, usage, acct, rounds }) {
  const cost = costMicros(usage, model);
  const u = usage || {};
  console.log('meter', JSON.stringify({ kind, model, acct: acct ? 'yes' : 'anon', cost_micros: cost, rounds: rounds || 0, ...u }));
  if (!env.APP) return cost;
  try {
    await env.APP.prepare(
      `INSERT INTO usage_log (ts, day, mon, kind, model, acct, in_tok, out_tok, cache_read, cache_write, rounds, cost_micros)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(Date.now(), today(), month(), String(kind || 'ask'), String(model || ''), acct || '',
      Number(u.input_tokens || 0), Number(u.output_tokens || 0), Number(u.cache_read_input_tokens || 0),
      Number(u.cache_creation_input_tokens || 0), Number(rounds || 0), cost).run();
  } catch (e) { console.log('meter write failed:', e && e.message); }
  return cost;
}

const sum = async (env, sql, ...args) => {
  if (!env.APP) return 0;
  try { const r = await env.APP.prepare(sql).bind(...args).first(); return Number((r && r.c) || 0); }
  catch (e) { console.log('meter read failed:', e && e.message); return 0; }
};

export const spentThisMonth = (env) => sum(env, 'SELECT SUM(cost_micros) AS c FROM usage_log WHERE mon = ?', month());
export const spentToday = (env) => sum(env, 'SELECT SUM(cost_micros) AS c FROM usage_log WHERE day = ?', today());
// Brief drafting and brief routing are always free and never count toward a reader's allowance,
// and nor does a run that failed. Everything else (briefings, reviews, shortlists, matches) does.
// The funding kit has its own monthly count on the plan, so it stays out of the allowance too.
export const FREE_KINDS = ['ask_failed', 'brief', 'brief-route', 'kit'];
export const accountSpentThisMonth = (env, acct) =>
  (acct ? sum(env, "SELECT SUM(cost_micros) AS c FROM usage_log WHERE mon = ? AND acct = ? AND kind NOT IN ('ask_failed', 'brief', 'brief-route', 'kit')", month(), acct) : Promise.resolve(0));
// How many runs of one kind, for an account this month or across the site today.
export const countKind = (env, kind, { acct, mon, day } = {}) => (acct
  ? sum(env, 'SELECT COUNT(*) AS c FROM usage_log WHERE kind = ? AND acct = ? AND mon = ?', kind, acct, mon || month())
  : sum(env, 'SELECT COUNT(*) AS c FROM usage_log WHERE kind = ? AND day = ?', kind, day || today()));

// The reply a reader gets at their allowance: a code the page turns into the two-option panel.
export const ALLOWANCE_MSG = 'You have used this month’s free AI allowance. Sending a brief to manufacturers stays free. Your allowance resets on the 1st.';

// Who reached the allowance and when, once per account a month, for the beta's own measure.
export async function allowanceHit(env, acct, where) {
  if (!env.APP || !acct) return;
  try {
    const mon = month();
    const seen = await env.APP.prepare("SELECT 1 FROM events WHERE acct = ?1 AND kind = 'cap-hit' AND day LIKE ?2 LIMIT 1").bind(acct, mon + '%').first();
    if (seen) return;
    await env.APP.prepare("INSERT INTO events (ts, day, acct, kind, area) VALUES (?1, ?2, ?3, 'cap-hit', ?4)")
      .bind(Date.now(), new Date().toISOString().slice(0, 10), acct, String(where || '').slice(0, 30)).run();
  } catch (e) { console.log('allowance log failed:', e && e.message); }
}

// A heavy single account should not be able to eat the month's budget on its own.
export async function overAccountCap(env, acct, planCap) {
  const cap = Number(planCap ?? env.ACCOUNT_MONTH_CAP_USD ?? 0);
  if (!cap || !acct) return false;
  return (await accountSpentThisMonth(env, acct)) > cap * 1e6;
}

// The whole service has a ceiling too, independent of how many questions were asked.
export async function overMonthCap(env) {
  const cap = Number(env.MONTH_CAP_USD || 0);
  if (!cap) return false;
  return (await spentThisMonth(env)) > cap * 1e6;
}

// Budget alerts: one email at each of 50%, 80% and 100% of the month cap, once per threshold a month.
// Run from the daily cron and after each paid answer, so a fast month is caught the same day.
export async function budgetAlert(env) {
  const cap = Number(env.MONTH_CAP_USD || 0), to = env.ALERT_TO;
  if (!cap || !to || !env.APP || !env.RESEND_API_KEY) return;
  try {
    const spent = (await spentThisMonth(env)) / 1e6, pct = 100 * spent / cap, mon = month();
    const hit = [100, 80, 50].find((t) => pct >= t);
    if (!hit) return;
    const key = 'budget-alert:' + mon, prev = await env.APP.prepare('SELECT v FROM kv WHERE k = ?1').bind(key).first();
    if (prev && Number(prev.v) >= hit) return;
    await env.APP.prepare('INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(key, String(hit)).run();
    const today = (await spentToday(env)) / 1e6;
    const subject = `First Tonne AI spend at ${hit}% of this month's cap`;
    const line = `AI spend this month is $${spent.toFixed(2)} of the $${cap} cap (${Math.round(pct)}%). Today so far: $${today.toFixed(2)}.` +
      (hit >= 100 ? ' The assistant, reviews and shortlists are now paused until the 1st or until the cap is raised (MONTH_CAP_USD in worker/wrangler.toml). Briefs still go out.' : ' Nothing is paused yet.');
    const site = env.SITE_URL || 'https://firsttonne.com';
    const { send } = await import('./account.js');
    await send(env, to, subject, `<p>${line}</p><p><a href="${site}/me/#admin">Open the admin spend panel</a></p>`, line + `\n\n${site}/me/#admin\n`);
  } catch (e) { console.log('budget alert failed:', e && e.message); }
}

// What Anthropic actually billed, by day and API key, from the Usage and Cost Analytics API (beta).
// Runs in the daily cron only when ANTHROPIC_ADMIN_KEY is saved. Data lands 4 to 24 hours late, so the
// last 31 days are fetched each time and the newest day may still grow. Amounts come back in cents.
export async function billed(env) {
  if (!env.ANTHROPIC_ADMIN_KEY || !env.APP) return null;
  const end = new Date(); end.setUTCHours(0, 0, 0, 0); end.setUTCDate(end.getUTCDate() + 1);
  const start = new Date(end.getTime() - 31 * 864e5);
  const days = {}; let page = '', refreshed = null;
  for (let i = 0; i < 10; i++) {
    const q = new URLSearchParams({ starting_at: start.toISOString().slice(0, 19) + 'Z', ending_at: end.toISOString().slice(0, 19) + 'Z',
      time_bucket_width: '1d', order_by: 'time', limit: '1000' });
    q.append('group_by[]', 'api_key_id');
    if (page) q.set('page', page);
    const r = await fetch('https://api.anthropic.com/v1/organizations/analytics/cost?' + q.toString(), { headers: {
      'x-api-key': env.ANTHROPIC_ADMIN_KEY, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'analytics-usage-cost-2026-08-24' } });
    if (!r.ok) {
      const msg = (await r.text()).slice(0, 300); console.log('billed: HTTP', r.status, msg);
      await env.APP.prepare('INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v')
        .bind('billed_err', JSON.stringify({ at: new Date().toISOString(), status: r.status, msg })).run().catch(() => null);
      return null;
    }
    const j = await r.json();
    refreshed = j.data_refreshed_at || refreshed;
    for (const row of j.data || []) {
      const d = String(row.starting_at).slice(0, 10), k = (row.group && row.group.api_key_id) || 'other';
      const usd = Number((row.cost || {}).amount || 0) / 100;
      days[d] = days[d] || {}; days[d][k] = Math.round(((days[d][k] || 0) + usd) * 1e4) / 1e4;
    }
    if (!j.has_more || !j.next_page) break;
    page = j.next_page;
  }
  // Which key is the site's: list the organisation's API keys and match the site key against each
  // key's redacted hint (start...end), so no key ID has to be looked up by hand. Names label the table.
  let site_key_id = env.ANTHROPIC_KEY_ID || '';
  const names = {};
  try {
    let after = '';
    for (let i = 0; i < 5; i++) {
      const q = new URLSearchParams({ limit: '1000' }); if (after) q.set('after_id', after);
      const r = await fetch('https://api.anthropic.com/v1/organizations/api_keys?' + q.toString(), { headers: {
        'x-api-key': env.ANTHROPIC_ADMIN_KEY, 'anthropic-version': '2026-10-21' } });
      if (!r.ok) { console.log('api_keys: HTTP', r.status, (await r.text()).slice(0, 200)); break; }
      const j = await r.json();
      for (const k of j.data || []) {
        names[k.id] = k.name || '';
        const [a, b] = String(k.partial_key_hint || '').split('...');
        if (!site_key_id && env.ANTHROPIC_API_KEY && a && b && env.ANTHROPIC_API_KEY.startsWith(a) && env.ANTHROPIC_API_KEY.endsWith(b)) site_key_id = k.id;
      }
      if (!j.has_more || !j.last_id) break;
      after = j.last_id;
    }
  } catch (e) { console.log('api_keys:', e.message); }
  const v = { fetched: new Date().toISOString(), refreshed, days, site_key_id, names };
  await env.APP.prepare('INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind('billed', JSON.stringify(v)).run();
  await env.APP.prepare("DELETE FROM kv WHERE k = 'billed_err'").run().catch(() => null);
  return v;
}
