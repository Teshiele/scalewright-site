// Accounts: email sign-in (a one-time link, no passwords), saved project files with a gate tracker,
// and the monthly check-in email. Stored in D1 (binding APP). Switched on only when RESEND_API_KEY is set.
// The browser keeps a session token in localStorage and sends it as a Bearer token; only its hash is stored.
import LIB from './library.json';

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

async function send(env, to, subject, html, text) {
  const r = await fetch(env.RESEND_URL || 'https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM || 'First Tonne <hello@firsttonne.com>', to: [to], subject, html, text, ...(env.MAIL_REPLY_TO ? { reply_to: env.MAIL_REPLY_TO } : {}) }),
  });
  if (!r.ok) throw new Error('mail ' + r.status);
}
const shell = (body) => `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111;max-width:560px">${body}<p style="color:#777;font-size:12px;margin-top:28px">First Tonne, the free open reference for scaling deep tech from lab to plant.</p></div>`;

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
    shell(`<p>Here is your sign-in link for First Tonne. It works once, for ${TOKEN_MIN} minutes.</p><p><a href="${link}" style="display:inline-block;background:#0A7E8C;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Sign in to First Tonne</a></p><p style="color:#555;font-size:13px">If you did not ask for this, ignore this email: nobody can sign in without the link.</p>`),
    `Sign in to First Tonne (works once, for ${TOKEN_MIN} minutes):\n${link}\n\nIf you did not ask for this, ignore this email.`);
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
  if (!u) { u = { id: rid(12) }; await env.APP.prepare("INSERT INTO users (id, email, created, digest) VALUES (?1, ?2, datetime('now'), 1)").bind(u.id, row.email).run(); }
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
  return env.APP.prepare("SELECT u.id AS id, u.email AS email, u.digest AS digest FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ?1 AND s.expires >= datetime('now')")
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
  return { email: u.email, digest: !!u.digest, projects: results.map((r) => ({ id: r.id, created: r.created, updated: r.updated, ...JSON.parse(r.body) })) };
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
  await env.APP.batch([
    env.APP.prepare('DELETE FROM projects WHERE user_id = ?1').bind(u.id),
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
  await env.APP.prepare('UPDATE users SET digest = 0 WHERE id = ?1').bind(id).run();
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
    const html = shell(
      '<p><b>Your monthly First Tonne check-in</b></p>' +
      (gates.length ? `<p>Where your projects stand:</p><ul>${gates.map((g) => `<li><b>${esc(g.name)}</b>: next is Gate ${g.gate}, ${esc(g.text)}</li>`).join('')}</ul><p><a href="${site}/me/">Update your gate tracker</a> · <a href="${site}/ask/">Ask about your next gate</a></p>` : '') +
      (mine.length ? `<p>New in the case library${sectors.size ? ' for your sectors' : ''}:</p><ul>${mine.map((c) => `<li><a href="${site}/cases/${c.slug}/">${esc(c.title)}</a></li>`).join('')}</ul>` : '') +
      `<p style="color:#777;font-size:12px">You get this because you keep a project file on First Tonne. <a href="${esc(ulink)}">Stop these emails</a> · <a href="${site}/me/">Manage your account</a></p>`);
    const text = 'Your monthly First Tonne check-in\n\n' + gates.map((g) => `${g.name}: next is Gate ${g.gate}, ${g.text}`).join('\n') +
      (mine.length ? '\n\nNew cases:\n' + mine.map((c) => `${c.title} ${site}/cases/${c.slug}/`).join('\n') : '') + `\n\nStop these emails: ${ulink}\n`;
    try { await send(env, u.email, 'Your monthly First Tonne check-in', html, text); } catch (e) { console.log('check-in email failed', e && e.message); }
  }
}
