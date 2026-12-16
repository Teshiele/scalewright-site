// Opt-in share links for briefings. Only answers this service wrote can be shared:
// each answer carries an HMAC signature, checked before it is stored. Stored in D1
// (binding APP, database "first-tonne-app"); kept for a year or until the owner stops sharing.
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const MAX_BYTES = 80000, KEEP_DAYS = 365;

async function key(env) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('first-tonne-share|' + (env.ANTHROPIC_API_KEY || 'dev')));
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
export async function sign(env, obj) {
  return hex(await crypto.subtle.sign('HMAC', await key(env), enc.encode(JSON.stringify(obj))));
}
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const rid = (n) => { const b = crypto.getRandomValues(new Uint8Array(n)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

// body: { answer, sig, q?, qsig? } -> { id, key } or { error, status }
export async function create(env, body) {
  if (!env.APP) return { error: 'Sharing is not switched on yet.', status: 503 };
  const a = body && body.answer;
  if (!a || typeof a !== 'object' || !same(await sign(env, a), body.sig)) return { error: 'Only briefings written here can be shared.', status: 400 };
  const rec = { answer: a };
  if (typeof body.q === 'string' && same(await sign(env, { q: body.q }), body.qsig)) rec.q = body.q;
  const text = JSON.stringify(rec);
  if (text.length > MAX_BYTES) return { error: 'This briefing is too long to share.', status: 400 };
  const id = rid(9), del = rid(18);
  await env.APP.batch([
    env.APP.prepare(`DELETE FROM shares WHERE created < datetime('now', '-${KEEP_DAYS} days')`),
    env.APP.prepare('INSERT INTO shares (id, created, del_hash, body, views) VALUES (?1, datetime(\'now\'), ?2, ?3, 0)').bind(id, await sha(del), text),
  ]);
  return { id, key: del };
}
export async function read(env, id) {
  if (!env.APP || !/^[\w-]{6,20}$/.test(id)) return null;
  const row = await env.APP.prepare(`SELECT body, created FROM shares WHERE id = ?1 AND created >= datetime('now', '-${KEEP_DAYS} days')`).bind(id).first();
  if (!row) return null;
  await env.APP.prepare('UPDATE shares SET views = views + 1 WHERE id = ?1').bind(id).run();
  return { ...JSON.parse(row.body), created: row.created };
}
export async function remove(env, body) {
  if (!env.APP || !body || !/^[\w-]{6,20}$/.test(body.id || '') || typeof body.key !== 'string') return false;
  const r = await env.APP.prepare('DELETE FROM shares WHERE id = ?1 AND del_hash = ?2').bind(body.id, await sha(body.key)).run();
  return r.meta && r.meta.changes > 0;
}
