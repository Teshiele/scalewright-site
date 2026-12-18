// Firm pricing (Tesh, 18 Dec 2026). Built ready, switched OFF: nothing about paid fees reaches firms until
// FIRM_PRICING_ON = "1" in wrangler.toml, and no money moves until a payment provider is set up (see
// worker/FIRM-PAYMENTS.md). While it is off, every introduction is still free and is only logged, with the fee it
// would have carried, so the owner's admin can see what the model would have earned.
//
// The model: a firm subscription (USD 49 a month or 490 a year; the first 100 firms keep a USD 29 founding price,
// 290 a year, for as long as they stay subscribed) covers every introduction. Without one, a firm pays per brief it
// is introduced on through a brief we matched: USD 800 for making, development or pilot work, USD 200 for a lab test.
// Its first introduction is free. Briefs that come through the firm's own brief link are always free to it.
// Claiming, receiving and reading briefs, asking questions and saying yes stay free. Payment never changes matching.

const DEF = { month: 49, year: 490, founding: 29, founding_year: 290, founding_slots: 100, accept: 800, accept_lab: 200, slots_free: 5, slots_plan: 15 };
const now = () => new Date().toISOString();

export const on = (env) => String(env.FIRM_PRICING_ON || '0') === '1';
export function prices(env) {
  let p = {};
  try { p = JSON.parse(env.FIRM_PRICING || '{}'); } catch { /* defaults */ }
  return { ...DEF, ...p };
}
// Card payments exist only once the provider's keys are saved (see FIRM-PAYMENTS.md). Until then a plan is
// reserved, not paid, and fees are logged, not charged.
export const payments = (env) => on(env) && !!env.STRIPE_SECRET_KEY;

// A firm's plan: 'none', 'reserved' (asked for it before payments exist), 'active' or 'cancelled'.
export async function subOf(env, ref) {
  const r = await env.APP.prepare('SELECT * FROM firm_subs WHERE ref = ?1').bind(ref).first();
  return r ? { status: r.status, founding: !!r.founding, period: r.period, price: r.price_usd, since: r.since } : { status: 'none' };
}
const covered = (s) => s && (s.status === 'active' || s.status === 'reserved');

export async function foundingLeft(env) {
  const n = await env.APP.prepare("SELECT COUNT(*) AS n FROM firm_subs WHERE founding = 1 AND status IN ('active','reserved')").first();
  return Math.max(0, prices(env).founding_slots - ((n && n.n) || 0));
}

const isLab = (b) => (b && (b.partner === 'analytical-lab' || b.partner === 'lab'));

// What an introduction on this brief would cost this firm, and why. direct = the brief came through the firm's own link.
export async function feeFor(env, ref, b, direct) {
  const P = prices(env);
  if (direct) return { usd: 0, why: 'own-link' };
  if (covered(await subOf(env, ref))) return { usd: 0, why: 'plan' };
  const n = await env.APP.prepare("SELECT COUNT(*) AS n FROM firm_charges WHERE ref = ?1 AND why IN ('first-free','fee')").bind(ref).first();
  if (!n || !n.n) return { usd: 0, why: 'first-free' };
  return { usd: isLab(b) ? P.accept_lab : P.accept, why: 'fee' };
}

// Called when a buyer accepts a firm's interest. Always logged; charged only once payments are switched on.
export async function recordIntro(env, ref, briefId, b, direct) {
  try {
    const f = await feeFor(env, ref, b, direct);
    const status = f.usd ? (payments(env) ? 'due' : 'waived') : 'free';
    await env.APP.prepare('INSERT OR IGNORE INTO firm_charges (ref, brief_id, created, why, usd, status) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(ref, briefId, now(), f.why, f.usd, status).run();
    return { ...f, status };
  } catch (e) { console.log('charge log failed:', e && e.message); return null; }
}

// The plan card in the portal. Returns null while pricing is off, so the portal shows nothing about it.
export async function planCard(env, refs) {
  if (!on(env) || !refs.length) return null;
  const P = prices(env), left = await foundingLeft(env), subs = {};
  for (const r of refs) subs[r] = await subOf(env, r);
  return { prices: { month: P.month, year: P.year, founding: P.founding, founding_year: P.founding_year, accept: P.accept, accept_lab: P.accept_lab, slots_free: P.slots_free, slots_plan: P.slots_plan },
    founding_left: left, payments: payments(env), subs };
}

// Subscribe (or reserve while payments are off) and cancel. Payment never changes matching or ranking.
export async function setPlan(env, ref, body) {
  if (!on(env)) return { error: 'Plans are not open yet.', status: 404 };
  const P = prices(env), cur = await subOf(env, ref);
  if (body.action === 'cancel') {
    if (cur.status === 'none') return { ok: true };
    // Cancelling gives up the founding price: it is kept only while the plan stays on.
    await env.APP.prepare("UPDATE firm_subs SET status = 'cancelled', founding = 0, updated = ?2 WHERE ref = ?1").bind(ref, now()).run();
    return { ok: true };
  }
  if (covered(cur)) return { ok: true, sub: cur };
  const period = body.period === 'year' ? 'year' : 'month';
  const founding = (await foundingLeft(env)) > 0 ? 1 : 0;
  const price = founding ? (period === 'year' ? P.founding_year : P.founding) : (period === 'year' ? P.year : P.month);
  if (payments(env)) {
    // The checkout step goes here once the provider is chosen (FIRM-PAYMENTS.md): create a hosted checkout
    // session for this ref, period and price, return its URL, and set status 'active' only from the provider's
    // signed webhook. Until that code exists, never mark a plan active without a payment.
    return { error: 'Card payment is being set up. Email hello@firsttonne.com and we will invoice you instead.', status: 503 };
  }
  await env.APP.prepare(`INSERT INTO firm_subs (ref, status, founding, period, price_usd, since, updated) VALUES (?1, 'reserved', ?2, ?3, ?4, ?5, ?5)
    ON CONFLICT(ref) DO UPDATE SET status = 'reserved', founding = excluded.founding, period = excluded.period, price_usd = excluded.price_usd, since = excluded.since, updated = excluded.updated`)
    .bind(ref, founding, period, price, now()).run();
  return { ok: true, sub: await subOf(env, ref) };
}

export async function slotsFor(env, ref) {
  const P = prices(env);
  if (!on(env)) return P.slots_free;
  return covered(await subOf(env, ref)) ? P.slots_plan : P.slots_free;
}

// Demand insights for a firm: briefs in the last 90 days that needed what it does, real counts only.
// While pricing is on, firms without a plan see the headline; subscribers see the breakdown.
export async function demand(env, profiles, full) {
  const caps = new Set(), secs = new Set();
  profiles.forEach((p) => { (p.capabilities || []).forEach((c) => caps.add(c)); (p.sectors || []).forEach((s) => secs.add(s)); });
  if (!caps.size && !secs.size) return null;
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const rows = (await env.APP.prepare("SELECT created, body FROM briefs WHERE created >= ?1 AND status IN ('open','closed') LIMIT 2000").bind(since).all()).results || [];
  const hits = [];
  rows.forEach((r) => {
    let b = {}; try { b = JSON.parse(r.body); } catch { return; }
    const steps = (b.steps || []).filter((s) => caps.has(s));
    if (steps.length || secs.has(b.sector)) hits.push({ mon: r.created.slice(0, 7), steps, scale: b.scale || 'any', regions: b.regions && b.regions.length ? b.regions : ['any'] });
  });
  const out = { days: 90, briefs: hits.length };
  if (!full) return out;
  const tally = (f) => { const m = {}; hits.forEach((h) => [].concat(f(h)).forEach((k) => { m[k] = (m[k] || 0) + 1; })); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8); };
  return { ...out, by_month: tally((h) => h.mon).sort(), by_step: tally((h) => h.steps), by_scale: tally((h) => h.scale), by_region: tally((h) => h.regions) };
}

// The owner's readout: plans and what introductions would have earned.
export async function admin(env) {
  const P = prices(env);
  const subs = (await env.APP.prepare("SELECT status, founding, period, COUNT(*) AS n, SUM(price_usd) AS usd FROM firm_subs GROUP BY status, founding, period").all()).results || [];
  const ch = (await env.APP.prepare("SELECT substr(created, 1, 7) AS mon, why, status, COUNT(*) AS n, SUM(usd) AS usd FROM firm_charges GROUP BY mon, why, status ORDER BY mon DESC LIMIT 60").all()).results || [];
  const mrr = subs.filter((s) => s.status === 'active' || s.status === 'reserved').reduce((t, s) => t + (s.period === 'year' ? (s.usd || 0) / 12 : (s.usd || 0)), 0);
  return { on: on(env), payments: payments(env), prices: P, founding_left: await foundingLeft(env), subs, charges: ch, mrr: Math.round(mrr) };
}
