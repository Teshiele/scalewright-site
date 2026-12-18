// Accounts: email sign-in (a one-time link, no passwords), saved project files with a gate tracker,
// and the monthly check-in email. Stored in D1 (binding APP). Switched on only when RESEND_API_KEY is set.
// The browser keeps a session token in localStorage and sends it as a Bearer token; only its hash is stored.
import LIB from './library.json';
import { forget as forgetMakers } from './makers.js';
import { forget as forgetJobs } from './jobs.js';

const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const rid = (n) => { const b = crypto.getRandomValues(new Uint8Array(n)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim().slice(0, n);
const EMAIL = /^[^\s@<>()",;:]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const MAX_PROJECTS = 25, SESSION_DAYS = 90, TOKEN_MIN = 20;
const GATES = ['A', 'B', 'C', 'D', 'E'], GSTAT = ['not-started', 'working', 'passed', 'n/a'];
const FORMS = ['solids', 'liquids', 'gases', 'mixed'];

export const on = (env) => !!(env.APP && env.RESEND_API_KEY);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function send(env, to, subject, html, text) {
  const r = await fetch(env.RESEND_URL || 'https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM || 'First Tonne <hello@firsttonne.com>', to: [to], subject, html, text, ...(env.MAIL_REPLY_TO ? { reply_to: env.MAIL_REPLY_TO } : {}) }),
  });
  if (!r.ok) throw new Error('mail ' + r.status);
}
const BRAND = {
  bg: '#07090D', card: '#0E1218', line: '#1E2630', text: '#F2F2EE', mute: '#9AA4B2', cyan: '#2EE9FF',
};
// One email shell in the site's own look: near-black card, cyan accent, serif headline.
const dress = (b) => String(b).replace(/<a href="([^"]*)">/g, (m, h) => `<a href="${h}" style="color:${BRAND.cyan};text-decoration:none">`).replace(/color:#777/g, `color:${BRAND.mute}`);
export const shell = (title, body, foot) => `<!doctype html><html><body style="margin:0;padding:0;background:${BRAND.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.bg};padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${BRAND.card};border:1px solid ${BRAND.line};border-radius:14px">
<tr><td style="padding:26px 28px 0 28px">
<a href="https://firsttonne.com" style="text-decoration:none"><img src="https://firsttonne.com/assets/img/email-wordmark.png" width="195" height="26" alt="First Tonne" style="display:block;border:0;width:195px;height:26px"></a>
<div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:${BRAND.mute};padding-top:10px">From the lab to the first tonne</div>
<div style="height:1px;background:${BRAND.line};margin:20px 0 0 0"></div>
</td></tr>
<tr><td style="padding:22px 28px 26px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:${BRAND.text}">
<h1 style="margin:0 0 14px 0;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;font-weight:700;color:${BRAND.text}">${esc(title)}</h1>
${dress(body)}
</td></tr>
<tr><td style="padding:0 28px 26px 28px">
<div style="height:1px;background:${BRAND.line};margin:0 0 16px 0"></div>
<div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:${BRAND.mute}">${dress(foot || 'First Tonne, the open reference for taking new technology from the lab to its first full-scale plant.')}<br><a href="https://firsttonne.com" style="color:${BRAND.cyan};text-decoration:none">firsttonne.com</a></div>
</td></tr>
</table>
</td></tr></table></body></html>`;
export const button = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td style="background:${BRAND.cyan};border-radius:10px"><a href="${href}" style="display:inline-block;padding:14px 26px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;color:#06212A;text-decoration:none">${label}</a></td></tr></table>`;

// ---------- plans ----------
// Each account has a plan, and every limit asks the plan, so moving from the free beta to paid plans is a
// settings change (PLANS and DEFAULT_PLAN in wrangler.toml), not a rebuild. Accounts made before plans existed
// have no row and get the default plan.
export const defaultPlan = (env) => env.DEFAULT_PLAN || 'beta';
const PLAN_FALLBACK = { label: 'Beta', ask_day: 10, ask_hour: 5, review_day: 3, month_usd: 8 };
export function planOf(env, u) {
  let all = {};
  try { all = JSON.parse(env.PLANS || '{}'); } catch { /* fall back below */ }
  const key = (u && u.plan && all[u.plan]) ? u.plan : defaultPlan(env);
  const p = { ...PLAN_FALLBACK, ...(all[key] || {}) };
  if (env.ACCOUNT_MONTH_CAP_USD && !(all[key] && 'month_usd' in all[key])) p.month_usd = Number(env.ACCOUNT_MONTH_CAP_USD);
  return { key, ...p };
}
async function usedToday(env, u) {
  const day = new Date().toISOString().slice(0, 10), mon = day.slice(0, 7);
  const r = await env.APP.prepare(`SELECT
      SUM(CASE WHEN day = ?2 AND kind IN ('ask', 'match') THEN 1 ELSE 0 END) AS ask,
      SUM(CASE WHEN day = ?2 AND kind = 'review' THEN 1 ELSE 0 END) AS review,
      SUM(CASE WHEN mon = ?3 THEN cost_micros ELSE 0 END) AS cost
    FROM usage_log WHERE acct = ?1 AND mon = ?3`).bind(u.id, day, mon).first().catch(() => null);
  return { ask: Number((r && r.ask) || 0), review: Number((r && r.review) || 0), month_usd: Math.round(Number((r && r.cost) || 0) / 1e4) / 100 };
}

// ---------- sign-in ----------
export async function login(env, body) {
  const email = clip(body && body.email, 254).toLowerCase();
  if (!EMAIL.test(email)) return { error: 'Please enter a valid email address.', status: 400 };
  const t = rid(24);
  await env.APP.batch([
    env.APP.prepare("DELETE FROM login_tokens WHERE expires < datetime('now')"),
    env.APP.prepare(`INSERT INTO login_tokens (hash, email, expires) VALUES (?1, ?2, datetime('now', '+${TOKEN_MIN} minutes'))`).bind(await sha(t), email),
  ]);
  const site = env.SITE_URL || 'https://firsttonne.com';
  const link = `${site}/me/#t=${t}`;
  await send(env, email, 'Your First Tonne sign-in link',
    shell('Your sign-in link',
      `<p style="margin:0 0 4px 0">Tap the button to sign in. The link works once, and only for the next ${TOKEN_MIN} minutes.</p>
${button(link, 'Sign in to First Tonne')}
<p style="margin:0;font-size:13px;color:${BRAND.mute}">If the button does not work, paste this into your browser:<br><a href="${link}" style="color:${BRAND.cyan};word-break:break-all;text-decoration:none">${link}</a></p>
<p style="margin:16px 0 0 0;font-size:13px;color:${BRAND.mute}">If you did not ask for this, ignore this email. Nobody can sign in without the link.</p>`,
      'You asked for a sign-in link at firsttonne.com. We only ever send this to the address that asked for it.'),
    `Your First Tonne sign-in link\n\nThis link works once, for ${TOKEN_MIN} minutes:\n${link}\n\nIf you did not ask for this, ignore this email. Nobody can sign in without the link.\n\nFirst Tonne — firsttonne.com\n`);
  return { ok: true };
}
export async function verify(env, body) {
  const t = clip(body && body.t, 64);
  if (!/^[\w-]{20,64}$/.test(t)) return { error: 'This sign-in link is not valid.', status: 400 };
  const h = await sha(t);
  const row = await env.APP.prepare("SELECT email FROM login_tokens WHERE hash = ?1 AND expires >= datetime('now')").bind(h).first();
  await env.APP.prepare('DELETE FROM login_tokens WHERE hash = ?1').bind(h).run();
  if (!row) return { error: 'This sign-in link has expired or was already used. Please ask for a new one.', status: 400 };
  let u = await env.APP.prepare('SELECT id FROM users WHERE email = ?1').bind(row.email).first();
  if (!u) {
    u = { id: rid(12) };
    // Every new account starts on the default plan (the free beta while it runs).
    await env.APP.batch([
      env.APP.prepare("INSERT INTO users (id, email, created, digest) VALUES (?1, ?2, datetime('now'), 1)").bind(u.id, row.email),
      env.APP.prepare("INSERT OR IGNORE INTO plans (user_id, plan, since) VALUES (?1, ?2, datetime('now'))").bind(u.id, defaultPlan(env)),
    ]);
  }
  const s = rid(32);
  await env.APP.batch([
    env.APP.prepare("DELETE FROM sessions WHERE expires < datetime('now')"),
    env.APP.prepare(`INSERT INTO sessions (hash, user_id, expires) VALUES (?1, ?2, datetime('now', '+${SESSION_DAYS} days'))`).bind(await sha(s), u.id),
  ]);
  return { session: s };
}
export async function user(env, request) {
  const m = (request.headers.get('Authorization') || '').match(/^Bearer ([\w-]{30,64})$/);
  if (!m) return null;
  return env.APP.prepare("SELECT u.id AS id, u.email AS email, u.digest AS digest, p.plan AS plan FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN plans p ON p.user_id = u.id WHERE s.hash = ?1 AND s.expires >= datetime('now')")
    .bind(await sha(m[1])).first();
}
export async function logout(env, request) {
  const m = (request.headers.get('Authorization') || '').match(/^Bearer ([\w-]{30,64})$/);
  if (m) await env.APP.prepare('DELETE FROM sessions WHERE hash = ?1').bind(await sha(m[1])).run();
  return { ok: true };
}

// ---------- project files ----------
function cleanProject(p) {
  p = p && typeof p === 'object' ? p : {};
  const L = LIB.labels, f = p.facts && typeof p.facts === 'object' ? p.facts : {};
  const num = (x, lo, hi) => (typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : null);
  const gates = {};
  GATES.forEach((g) => { const r = (p.gates && p.gates[g]) || {}; gates[g] = { status: GSTAT.includes(r.status) ? r.status : 'not-started', note: clip(r.note, 600), date: /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') ? r.date : '' }; });
  return {
    name: clip(p.name, 120) || 'My project',
    summary: clip(p.summary, 2000),
    facts: {
      stage: L.stage[f.stage] ? f.stage : null, sector: L.sector[f.sector] ? f.sector : null, form: FORMS.includes(f.form) ? f.form : null,
      unproven_steps: num(f.unproven_steps, 0, 20), balances_pct: num(f.balances_pct, 0, 100), capex_usd_m: num(f.capex_usd_m, 0.1, 100000),
    },
    gates,
    briefings: (Array.isArray(p.briefings) ? p.briefings : []).slice(0, 40).map((b) => ({
      title: clip(b.title, 160), headline: clip(b.headline, 90), kind: b.kind === 'review' ? 'review' : 'briefing',
      date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : '', link: /^\/b\/[\w-]{6,20}$/.test(b.link || '') ? b.link : '', q: clip(b.q, 400),
    })).filter((b) => b.title),
  };
}
export async function me(env, u) {
  const { results } = await env.APP.prepare('SELECT id, created, updated, body FROM projects WHERE user_id = ?1 ORDER BY updated DESC').bind(u.id).all();
  const w = await env.APP.prepare('SELECT body, weekly FROM watch_prefs WHERE user_id = ?1').bind(u.id).first();
  const p = planOf(env, u), used = await usedToday(env, u);
  return { email: u.email, digest: !!u.digest,
    plan: { key: p.key, label: p.label, ask_day: p.ask_day, review_day: p.review_day, month_usd: p.month_usd, used },
    projects: results.map((r) => ({ id: r.id, created: r.created, updated: r.updated, ...JSON.parse(r.body) })),
    watch: { ...(w ? JSON.parse(w.body) : { plants: [], sectors: [] }), weekly: !!(w && w.weekly) } };
}

// ---------- Plant watch: follows and the weekly email ----------
const SLUG = /^[a-z0-9][a-z0-9-]{1,60}$/;
function cleanWatch(b) {
  const list = (x) => [...new Set((Array.isArray(x) ? x : []).filter((s) => typeof s === 'string' && SLUG.test(s)))].slice(0, 100);
  return { plants: list(b && b.plants), sectors: list(b && b.sectors).slice(0, 20) };
}
export async function saveWatch(env, u, body) {
  const w = cleanWatch(body);
  const weekly = body && typeof body.weekly === 'boolean' ? (body.weekly ? 1 : 0) : null;
  await env.APP.prepare('INSERT INTO watch_prefs (user_id, body, weekly) VALUES (?1, ?2, COALESCE(?3, 0)) ' +
    'ON CONFLICT(user_id) DO UPDATE SET body = excluded.body, weekly = COALESCE(?3, watch_prefs.weekly)').bind(u.id, JSON.stringify(w), weekly).run();
  return { ok: true, ...w };
}
export async function save(env, u, body) {
  const p = cleanProject(body && body.project), text = JSON.stringify(p);
  if (text.length > 60000) return { error: 'This project file is too large.', status: 400 };
  const id = body && /^[\w-]{8,20}$/.test(body.id || '') ? body.id : null;
  if (id) {
    const r = await env.APP.prepare("UPDATE projects SET body = ?1, updated = datetime('now') WHERE id = ?2 AND user_id = ?3").bind(text, id, u.id).run();
    if (!(r.meta && r.meta.changes)) return { error: 'Project not found.', status: 404 };
    return { id };
  }
  const n = await env.APP.prepare('SELECT COUNT(*) AS n FROM projects WHERE user_id = ?1').bind(u.id).first();
  if (n.n >= MAX_PROJECTS) return { error: `You can keep up to ${MAX_PROJECTS} projects. Delete one to add another.`, status: 400 };
  const nid = rid(9);
  await env.APP.prepare("INSERT INTO projects (id, user_id, created, updated, body) VALUES (?1, ?2, datetime('now'), datetime('now'), ?3)").bind(nid, u.id, text).run();
  return { id: nid };
}
export async function removeProject(env, u, body) {
  await env.APP.prepare('DELETE FROM projects WHERE id = ?1 AND user_id = ?2').bind(clip(body && body.id, 20), u.id).run();
  return { ok: true };
}
export async function setDigest(env, u, body) {
  await env.APP.prepare('UPDATE users SET digest = ?1 WHERE id = ?2').bind(body && body.on ? 1 : 0, u.id).run();
  return { ok: true };
}
export async function deleteAccount(env, u) {
  // The jobs board first: its CV files live in the R2 store, outside the database batch below.
  await forgetJobs(env, u.id);
  await env.APP.batch([
    env.APP.prepare('DELETE FROM projects WHERE user_id = ?1').bind(u.id),
    env.APP.prepare('DELETE FROM watch_prefs WHERE user_id = ?1').bind(u.id),
    env.APP.prepare('DELETE FROM plans WHERE user_id = ?1').bind(u.id),
    // What they asked and which pages they used go with the account (the privacy page promises this).
    env.APP.prepare('DELETE FROM signals WHERE id IN (SELECT sig_id FROM signal_acct WHERE acct = ?1)').bind(u.id),
    env.APP.prepare('DELETE FROM signal_acct WHERE acct = ?1').bind(u.id),
    env.APP.prepare('DELETE FROM events WHERE acct = ?1').bind(u.id),
    env.APP.prepare("UPDATE usage_log SET acct = '' WHERE acct = ?1").bind(u.id),
    ...forgetMakers(env, u.id),
    env.APP.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(u.id),
    env.APP.prepare('DELETE FROM users WHERE id = ?1').bind(u.id),
  ]);
  return { ok: true };
}

// ---------- unsubscribe (one click from the email, no sign-in) ----------
async function unsubSig(env, id) { return (await sha('first-tonne-unsub|' + id + '|' + (env.ANTHROPIC_API_KEY || 'dev'))).slice(0, 32); }
export async function unsubscribe(env, body) {
  const [id, s] = String((body && body.stop) || '').split('.');
  if (!/^[\w-]{8,20}$/.test(id) || s !== (await unsubSig(env, id))) return false;
  // One click stops every email: the monthly check-in and the weekly Plant watch.
  await env.APP.batch([env.APP.prepare('UPDATE users SET digest = 0 WHERE id = ?1').bind(id), env.APP.prepare('UPDATE watch_prefs SET weekly = 0 WHERE user_id = ?1').bind(id)]);
  return true;
}

// ---------- the monthly check-in (cron, runs daily) ----------
// Each day the cron records cases new to the library, then writes to up to 10 readers whose last check-in
// was 28 or more days ago (Workers limit the calls one run can make). A reader gets the cases added since
// their last check-in in their projects' sectors, and the next open gate of each project. A reader with
// nothing new and no open gate gets nothing.
export async function monthly(env) {
  if (!on(env)) return;
  const today = new Date().toISOString().slice(0, 10);
  const seen = new Map(((await env.APP.prepare('SELECT slug, first_seen FROM case_seen').all()).results || []).map((r) => [r.slug, r.first_seen]));
  const first = seen.size === 0;
  const fresh = LIB.cases.filter((c) => !seen.has(c.slug));
  // The very first run records today's library as the starting point (dated far back, so it never counts as new).
  const stamp = first ? '2000-01-01' : today;
  for (let i = 0; i < fresh.length; i += 50) {
    await env.APP.batch(fresh.slice(i, i + 50).map((c) => env.APP.prepare('INSERT OR IGNORE INTO case_seen (slug, first_seen) VALUES (?1, ?2)').bind(c.slug, stamp)));
  }
  fresh.forEach((c) => seen.set(c.slug, stamp));
  const site = env.SITE_URL || 'https://firsttonne.com';
  const { results: users } = await env.APP.prepare(
    "SELECT id, email, COALESCE(last_digest, created) AS since FROM users WHERE digest = 1 AND COALESCE(last_digest, created) <= date('now', '-28 days') " +
    'AND id IN (SELECT user_id FROM projects) ORDER BY COALESCE(last_digest, created) LIMIT 10').all();
  if (!users.length) return;
  const { results: rows } = await env.APP.prepare(`SELECT user_id, body FROM projects WHERE user_id IN (${users.map(() => '?').join(',')})`).bind(...users.map((u) => u.id)).all();
  for (const u of users) {
    const projects = rows.filter((r) => r.user_id === u.id).map((r) => JSON.parse(r.body));
    const sectors = new Set(projects.map((p) => p.facts && p.facts.sector).filter(Boolean));
    const since = String(u.since).slice(0, 10);
    const mine = LIB.cases.filter((c) => (seen.get(c.slug) || '') > since && (!sectors.size || sectors.has(c.sector))).slice(0, 6);
    const gates = projects.map((p) => {
      const g = GATES.find((k) => p.gates && p.gates[k] && !['passed', 'n/a'].includes(p.gates[k].status));
      return g ? { name: p.name, gate: g, text: LIB.labels.gate[g] } : null;
    }).filter(Boolean).slice(0, 5);
    // Mark the run first, so a failed email is not retried every day.
    await env.APP.prepare('UPDATE users SET last_digest = ?1 WHERE id = ?2').bind(today, u.id).run();
    if (!mine.length && !gates.length) continue;
    const ulink = `${site}/me/?stop=${u.id}.${await unsubSig(env, u.id)}`;
    const html = shell('Your monthly check-in',
      (gates.length ? `<p>Where your projects stand:</p><ul>${gates.map((g) => `<li><b>${esc(g.name)}</b>: next is Gate ${g.gate}, ${esc(g.text)}</li>`).join('')}</ul><p><a href="${site}/me/">Update your gate tracker</a> · <a href="${site}/ask/">Ask about your next gate</a></p>` : '') +
      (mine.length ? `<p>New in the case library${sectors.size ? ' for your sectors' : ''}:</p><ul>${mine.map((c) => `<li><a href="${site}/cases/${c.slug}/">${esc(c.title)}</a></li>`).join('')}</ul>` : '') +
      `<p style="color:#777;font-size:12px">You get this because you keep a project file on First Tonne. <a href="${esc(ulink)}">Stop these emails</a> · <a href="${site}/me/">Manage your account</a></p>`);
    const text = 'Your monthly First Tonne check-in\n\n' + gates.map((g) => `${g.name}: next is Gate ${g.gate}, ${g.text}`).join('\n') +
      (mine.length ? '\n\nNew cases:\n' + mine.map((c) => `${c.title} ${site}/cases/${c.slug}/`).join('\n') : '') + `\n\nStop these emails: ${ulink}\n`;
    try { await send(env, u.email, 'Your monthly First Tonne check-in', html, text); } catch (e) { console.log('check-in email failed', e && e.message); }
  }
}

// ---------- the weekly Plant watch email (cron, runs daily) ----------
// Readers who ticked "email me every week" get, at most once in seven days: what moved at the plants they follow
// (or at every plant, if they follow none), funding deadlines in the next 45 days for their sectors, and new cases.
// The site publishes the facts as JSON (/watch/changes.json, /funding/calls.json), so the email can never say
// anything the site does not. Nothing new means no email.
const fmt = (d) => { const [y, m, dd] = String(d).split('-'); const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return dd ? `${+dd} ${M[+m - 1]} ${y}` : d; };
export async function weekly(env) {
  if (!on(env)) return;
  const { results: users } = await env.APP.prepare(
    "SELECT u.id AS id, u.email AS email, w.body AS body, COALESCE(w.last_weekly, date('now', '-7 days')) AS since FROM users u JOIN watch_prefs w ON w.user_id = u.id " +
    "WHERE w.weekly = 1 AND (w.last_weekly IS NULL OR w.last_weekly <= date('now', '-7 days')) ORDER BY COALESCE(w.last_weekly, '2000') LIMIT 20").all();
  if (!users.length) return;
  const site = env.SITE_URL || 'https://firsttonne.com';
  let ch = [], calls = [];
  try {
    const [a, b] = await Promise.all([fetch(site + '/watch/changes.json').then((r) => r.json()), fetch(site + '/funding/calls.json').then((r) => r.json())]);
    ch = a.changes || []; calls = b.calls || [];
  } catch (e) { console.log('weekly: feeds unavailable', e && e.message); return; }
  const today = new Date().toISOString().slice(0, 10), horizon = new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10);
  const seen = new Map(((await env.APP.prepare('SELECT slug, first_seen FROM case_seen').all()).results || []).map((r) => [r.slug, r.first_seen]));
  for (const u of users) {
    const w = JSON.parse(u.body || '{}'), plants = new Set(w.plants || []), sectors = new Set(w.sectors || []);
    const since = String(u.since).slice(0, 10);
    const fresh = ch.filter((c) => (c.added || c.date) > since);
    const mine = plants.size || sectors.size ? fresh.filter((c) => plants.has(c.plant) || sectors.has(c.sector)) : fresh;
    const other = plants.size || sectors.size ? fresh.filter((c) => !mine.includes(c)).slice(0, 3) : [];
    const dl = calls.map((c) => ({ c, d: (c.deadlines || []).filter((x) => x >= today).sort()[0] }))
      .filter((x) => x.d && x.d <= horizon && (!sectors.size || (x.c.sectors || []).some((s) => s === 'all' || s === 'all-energy' || sectors.has(s))))
      .sort((a, b) => (a.d < b.d ? -1 : 1)).slice(0, 5);
    const cases = LIB.cases.filter((c) => (seen.get(c.slug) || '') > since && (!sectors.size || sectors.has(c.sector))).slice(0, 4);
    await env.APP.prepare('UPDATE watch_prefs SET last_weekly = ?1 WHERE user_id = ?2').bind(today, u.id).run();
    if (!mine.length && !dl.length && !cases.length) continue;
    const li = (c) => `<li><a href="${site}/watch/${c.plant}/"><b>${esc(c.name)}</b></a> (${esc(c.org)}), ${esc(fmt(c.date))}: ${esc(c.text)} <span style="color:#777">Source: ${c.sources.map((s) => `<a href="${esc(s.url)}" style="color:#777">${esc(s.publisher)}</a>`).join(', ')}</span></li>`;
    const ulink = `${site}/me/?stop=${u.id}.${await unsubSig(env, u.id)}`;
    const html = shell('This week on Plant watch',
      (mine.length ? `<p>What moved${plants.size || sectors.size ? ' at the plants you follow' : ''}:</p><ul>${mine.slice(0, 8).map(li).join('')}</ul>` : '') +
      (other.length ? `<p>Elsewhere on the watch list:</p><ul>${other.map(li).join('')}</ul>` : '') +
      (dl.length ? `<p>Funding deadlines in the next six weeks:</p><ul>${dl.map((x) => `<li><a href="${site}/funding/#${esc(x.c.id)}">${esc(x.c.title)}</a>: ${esc(fmt(x.d))}. ${esc(x.c.amount)}</li>`).join('')}</ul>` : '') +
      (cases.length ? `<p>New in the case library:</p><ul>${cases.map((c) => `<li><a href="${site}/cases/${c.slug}/">${esc(c.title)}</a></li>`).join('')}</ul>` : '') +
      `<p><a href="${site}/watch/">Open Plant watch</a> · <a href="${site}/funding/">All funding calls</a></p>` +
      `<p style="color:#777;font-size:12px">You get this because you asked for the weekly Plant watch email. <a href="${esc(ulink)}">Stop all emails</a> · <a href="${site}/me/">Change what you follow</a></p>`);
    const text = 'This week on First Tonne Plant watch\n\n' + mine.slice(0, 8).map((c) => `${c.name} (${c.org}), ${fmt(c.date)}: ${c.text}\n${site}/watch/${c.plant}/`).join('\n\n') +
      (dl.length ? '\n\nFunding deadlines:\n' + dl.map((x) => `${x.c.title}: ${fmt(x.d)} ${site}/funding/#${x.c.id}`).join('\n') : '') +
      (cases.length ? '\n\nNew cases:\n' + cases.map((c) => `${c.title} ${site}/cases/${c.slug}/`).join('\n') : '') + `\n\nStop all emails: ${ulink}\n`;
    try { await send(env, u.email, 'This week on Plant watch', html, text); } catch (e) { console.log('weekly email failed', e && e.message); }
  }
}

// ---------- Google sign-in ----------
// The site Worker forwards /auth/google/start and /auth/google/callback on firsttonne.com (or the preview copy) here,
// so the redirect URI Google sees is always on the site's own address. The state lives in a short-lived cookie on
// this Worker's address; on success we issue the same one-time token an emailed link carries and send the reader to
// <site>/me/#t=<token>, where the page signs them in exactly as for an email link. We ask Google only for the email.
export const googleOn = (env) => on(env) && !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const siteOrigins = (env) => String(env.SITE_ORIGINS || env.SITE_URL || 'https://firsttonne.com').split(',').map((s) => s.trim()).filter(Boolean);
const b64u = (s) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
const COOKIE = 'ft_gs';
const go = (to, cookie) => new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store', ...(cookie ? { 'Set-Cookie': cookie } : {}) } });

export function googleStart(env, url) {
  const list = siteOrigins(env);
  const from = list.includes(url.searchParams.get('from')) ? url.searchParams.get('from') : list[0];
  if (!googleOn(env)) return go(from + '/me/#e=off');
  const state = rid(24);
  const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: from + '/auth/google/callback', response_type: 'code',
    scope: 'openid email', state, prompt: 'select_account' });
  return go('https://accounts.google.com/o/oauth2/v2/auth?' + q,
    `${COOKIE}=${state}.${b64u(from)}; Path=/auth/google; Max-Age=600; HttpOnly; Secure; SameSite=Lax`);
}

// Pop-up sign-in (Google Identity Services): the page gets an ID token from Google in a pop-up or One Tap and posts it
// here. It did not come from Google's token endpoint, so Google's tokeninfo endpoint checks its signature and expiry;
// we then check who it was issued to and that the email is verified, and hand back the same one-time token as an email link.
export async function googleToken(env, body) {
  if (!googleOn(env)) return { error: 'Google sign-in is not switched on yet.', status: 503 };
  const cred = String((body && body.credential) || '');
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(cred) || cred.length > 4096) return { error: 'Google sign-in did not complete. Please try again.', status: 400 };
  const r = await fetch((env.GOOGLE_TOKENINFO_URL || 'https://oauth2.googleapis.com/tokeninfo') + '?id_token=' + encodeURIComponent(cred));
  if (!r.ok) return { error: 'Google sign-in did not complete. Please try again.', status: 401 };
  const c = await r.json();
  if (c.aud !== env.GOOGLE_CLIENT_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(c.iss) || !(Number(c.exp) * 1000 > Date.now())) return { error: 'Google sign-in did not complete. Please try again.', status: 401 };
  const email = String(c.email || '').toLowerCase();
  if (!(c.email_verified === true || c.email_verified === 'true') || !EMAIL.test(email)) return { error: 'That Google account has no verified email.', status: 401 };
  const t = rid(24);
  await env.APP.prepare("INSERT INTO login_tokens (hash, email, expires) VALUES (?1, ?2, datetime('now', '+5 minutes'))").bind(await sha(t), email).run();
  return { t };
}

export async function googleCallback(env, request, url) {
  const list = siteOrigins(env);
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{20,64})\\.([\\w-]{4,200})`));
  let from = list[0];
  try { if (m && list.includes(unb64u(m[2]))) from = unb64u(m[2]); } catch { /* keep the default */ }
  const clear = `${COOKIE}=; Path=/auth/google; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
  const bad = (why) => { console.log('google sign-in failed:', why); return go(from + '/me/#e=google', clear); };
  if (!googleOn(env)) return go(from + '/me/#e=off', clear);
  const state = url.searchParams.get('state') || '', code = url.searchParams.get('code') || '';
  if (url.searchParams.get('error')) return go(from + '/me/', clear); // the reader cancelled at Google
  if (!m || state !== m[1] || !code) return bad('state');
  const r = await fetch(env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: from + '/auth/google/callback', grant_type: 'authorization_code' }) });
  if (!r.ok) return bad('token ' + r.status);
  const tok = await r.json();
  // The ID token comes straight from Google's token endpoint over TLS, so its claims can be read without a
  // signature check (Google's guidance); we still check who it was issued to and that the email is verified.
  let c;
  try { c = JSON.parse(unb64u(String(tok.id_token || '').split('.')[1] || '')); } catch { return bad('id_token'); }
  if (c.aud !== env.GOOGLE_CLIENT_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(c.iss) || !(c.exp * 1000 > Date.now())) return bad('claims');
  const email = String(c.email || '').toLowerCase();
  if (c.email_verified !== true || !EMAIL.test(email)) return bad('email');
  const t = rid(24);
  await env.APP.prepare("INSERT INTO login_tokens (hash, email, expires) VALUES (?1, ?2, datetime('now', '+5 minutes'))").bind(await sha(t), email).run();
  return go(`${from}/me/#t=${t}`, clear);
}
