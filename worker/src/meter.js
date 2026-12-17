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
export const accountSpentThisMonth = (env, acct) =>
  (acct ? sum(env, 'SELECT SUM(cost_micros) AS c FROM usage_log WHERE mon = ? AND acct = ?', month(), acct) : Promise.resolve(0));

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
