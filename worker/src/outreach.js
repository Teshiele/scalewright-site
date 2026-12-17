// First contact with listed manufacturers: "you're listed, claim your verified profile".
// Rules (Tesh, 17 Dec 2026, strict):
// - Never email a firm in Germany, Austria, Czech Republic, Poland, Spain, Italy, the Netherlands or Belgium,
//   or at an email address on those countries' domains. Those firms are reached through their website contact form.
//   The only exception is a firm that has claimed its profile, because claiming is an opt-in.
// - Signed "First Tonne team"; the footer carries the UK postal address and a one-click opt-out.
// - Content is built only from the firm's own profile (nothing invented); buyers never see the name.
import { shell, button } from './account.js';

export const NO_EMAIL_COUNTRIES = ['Germany', 'Austria', 'Czech Republic', 'Czechia', 'Poland', 'Spain', 'Italy', 'Netherlands', 'The Netherlands', 'Belgium'];
const NO_EMAIL_TLDS = ['de', 'at', 'cz', 'pl', 'es', 'it', 'nl', 'be'];
export const POSTAL = 'Lytchett House, 13 Freeland Park, Wareham Road, Poole, Dorset, BH16 6FA, United Kingdom';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const J = (s, d) => { if (s && typeof s === 'object') return s; try { return s ? JSON.parse(s) : d; } catch { return d; } };
const SITE = (env) => (env && env.SITE_URL) || 'https://firsttonne.com';
const SCALE = { lab: 'Lab and kilo', pilot: 'Pilot and demo', commercial: 'Commercial' };

// How a firm may be contacted first. claimed = it has an active account on its profile (opt-in).
export function channel(firm, claimed) {
  const c = J(firm.contact, {});
  const tld = String(c.email || '').toLowerCase().split('.').pop();
  const blocked = NO_EMAIL_COUNTRIES.includes(firm.country) || (c.email && NO_EMAIL_TLDS.includes(tld));
  if (claimed) return c.email ? 'email' : 'none';
  if (blocked) return c.form || firm.website ? 'form' : 'none';
  if (c.email) return 'email';
  return c.form ? 'form' : 'none';
}

// The profile as a buyer sees it, in words, from the firm's own record only.
function summary(firm, tax) {
  const caps = J(firm.capabilities, []).map((k) => ((tax && tax.capabilities) || {})[k] || k).slice(0, 6);
  const scale = J(firm.scale, []).map((s) => SCALE[s]).filter(Boolean);
  return { caps, scale, loc: firm.loc || firm.region || '', ref: firm.ref };
}

export function claimEmail(env, firm, tax, unsubUrl) {
  const s = summary(firm, tax), site = SITE(env), dom = firm.domain || '';
  const claim = `${site}/makers/?claim=${encodeURIComponent(firm.ref)}#firm`, how = `${site}/makers/for-manufacturers/`;
  const subject = `${firm.name} is listed on First Tonne: claim your verified profile`.slice(0, 120);
  const rows = [
    ['Reference', s.ref],
    s.caps.length ? ['Process steps', s.caps] : null,
    s.scale.length ? ['Scale', s.scale.join(', ').replace(/, (\w)/g, (m, c) => ', ' + c.toLowerCase())] : null,
    s.loc ? ['Shown as located in', s.loc] : null,
  ].filter(Boolean);
  const table = `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:16px 0 6px 0;border:1px solid #1E2630;border-radius:12px">${rows.map(([k, v], i) =>
    `<tr><td style="padding:10px 14px;${i ? 'border-top:1px solid #1E2630;' : ''}font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#9AA4B2;width:38%;vertical-align:top">${esc(k)}</td><td style="padding:10px 14px;${i ? 'border-top:1px solid #1E2630;' : ''}font-size:14px;color:#F2F2EE">${Array.isArray(v) ? v.map(esc).join('<br>') : esc(v)}</td></tr>`).join('')}</table>`;
  const body = `<p>Hello ${esc(firm.name)} team,</p>
<p>First Tonne helps start-ups and scale-ups in deep tech, life sciences and consumer goods find the right manufacturer for each step from the lab to their first full-scale production. Buyers describe what they need in a short brief, and we send it to the manufacturers whose capabilities fit.</p>
<p>We have listed ${esc(firm.name)} from the information on your public website. Buyers see your profile under a reference code, never your name:</p>
${table}
<p style="font-size:13px;color:#9AA4B2;margin-top:4px">Your name is shared with a buyer only if you choose to respond to their brief.</p>
<p><b>Claim your verified profile</b> to:</p>
<ul style="padding-left:18px;margin:8px 0">
<li style="margin:4px 0">check and correct what we have listed,</li>
<li style="margin:4px 0">receive briefs that match your capabilities, and</li>
<li style="margin:4px 0">decide which buyers you want to meet.</li>
</ul>
<p>Claiming is free, and so are introductions during our beta.${dom ? ` Sign in with any email address at <b>${esc(dom)}</b> and the profile is yours straight away.` : ''}</p>
${button(claim, 'Claim your verified profile')}
<p style="font-size:14px"><a href="${how}">How First Tonne works for manufacturers, and what it costs</a></p>
<p>If anything on your profile is wrong, or you would rather not be listed, just reply to this email and we will put it right.</p>
<p>Best regards,<br>The First Tonne team</p>`;
  const foot = `You are receiving this one-off email because ${esc(firm.name)} publishes this address as a business contact on its website. We will not email again unless you claim your profile. <a href="${esc(unsubUrl)}">Do not contact us again</a>.<br>First Tonne, ${esc(POSTAL)}`;
  const html = shell('Your company is listed on First Tonne', body, foot);
  const text = `Hello ${firm.name} team,

First Tonne helps start-ups and scale-ups in deep tech, life sciences and consumer goods find the right manufacturer for each step from the lab to their first full-scale production. Buyers describe what they need in a short brief, and we send it to the manufacturers whose capabilities fit.

We have listed ${firm.name} from the information on your public website. Buyers see your profile under a reference code, never your name:
${rows.map(([k, v]) => `- ${k}: ${Array.isArray(v) ? v.join('; ') : v}`).join('\n')}

Your name is shared with a buyer only if you choose to respond to their brief.

Claim your verified profile to check and correct what we have listed, receive briefs that match your capabilities, and decide which buyers you want to meet. Claiming is free, and so are introductions during our beta.${dom ? ` Sign in with any email address at ${dom} and the profile is yours straight away.` : ''}

Claim your verified profile: ${claim}
How First Tonne works for manufacturers, and what it costs: ${how}

If anything on your profile is wrong, or you would rather not be listed, just reply to this email and we will put it right.

Best regards,
The First Tonne team

--
You are receiving this one-off email because ${firm.name} publishes this address as a business contact on its website. We will not email again unless you claim your profile. Do not contact us again: ${unsubUrl}
First Tonne, ${POSTAL}`;
  return { subject, html, text };
}

// The same message for a website contact form (plain text, shorter, no tracking links beyond the claim page).
export function claimFormText(env, firm, tax) {
  const s = summary(firm, tax), site = SITE(env);
  return `Hello ${firm.name} team,

First Tonne helps start-ups and scale-ups find the right manufacturer for each step from the lab to full-scale production. We have listed ${firm.name} from your public website. Buyers see your profile only as ${s.ref}${s.caps.length ? ` (${s.caps.slice(0, 4).join('; ')})` : ''}, never your name.

You can claim your verified profile free to correct it, receive matching briefs and choose which buyers to meet: ${site}/makers/?claim=${encodeURIComponent(firm.ref)}#firm
How it works for manufacturers: ${site}/makers/for-manufacturers/

If anything is wrong, or you would rather not be listed, email hello@firsttonne.com and we will put it right.

The First Tonne team
${POSTAL}`;
}

// ---------- opt-out, export and progress (owner only, except the opt-out link) ----------
// outreach: one row per firm reference, the first-contact state. suppress: domains that asked not to be contacted.
const now = () => new Date().toISOString();
async function key(env) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode('ft-outreach|' + (env.ADMIN_TOKEN || 'dev')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
async function sig(env, ref) {
  const s = await crypto.subtle.sign('HMAC', await key(env), new TextEncoder().encode(ref));
  return btoa(String.fromCharCode(...new Uint8Array(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 22);
}
export async function unsubUrl(env, ref, base) { return `${base}/o/unsub?t=${encodeURIComponent(ref)}.${await sig(env, ref)}`; }

// GET shows a confirmation page; POST (one-click List-Unsubscribe) records it straight away. Both record it.
export async function unsub(env, t) {
  const [ref, s] = String(t || '').split('.');
  if (!ref || !s || s !== (await sig(env, ref))) return { ok: false };
  const f = await env.APP.prepare('SELECT ref, domain FROM firms WHERE ref = ?1').bind(ref).first();
  if (!f) return { ok: false };
  await env.APP.batch([
    env.APP.prepare("INSERT OR IGNORE INTO suppress (k, since, reason) VALUES (?1, ?2, 'opt-out')").bind(f.domain || ref, now()),
    env.APP.prepare("INSERT INTO outreach (ref, channel, status, updated) VALUES (?1, '', 'opted-out', ?2) ON CONFLICT(ref) DO UPDATE SET status = 'opted-out', updated = excluded.updated").bind(ref, now()),
  ]);
  return { ok: true };
}
export const unsubPage = (ok) => shell(ok ? 'You will not hear from us again' : 'That link did not work',
  ok ? '<p>We have recorded that your company does not want to be contacted by First Tonne. Nothing more is needed from you.</p><p>If you would also like your profile removed from the directory, email <a href="mailto:hello@firsttonne.com">hello@firsttonne.com</a>.</p>'
     : '<p>Please email <a href="mailto:hello@firsttonne.com">hello@firsttonne.com</a> and we will stop contacting your company.</p>');

// Every unclaimed, not suppressed firm with its first-contact channel and the ready message, for the sending tool
// (channel=email) or for working through contact forms (channel=form). Claimed firms are left out: they are in.
export async function exportList(env, want, base) {
  const tax = JSON.parse(((await env.APP.prepare("SELECT v FROM kv WHERE k = 'taxonomy'").first()) || {}).v || '{}');
  const firms = (await env.APP.prepare('SELECT * FROM firms').all()).results || [];
  const claimed = new Set(((await env.APP.prepare("SELECT DISTINCT ref FROM firm_users WHERE status = 'active'").all()).results || []).map((r) => r.ref));
  const sup = new Set(((await env.APP.prepare('SELECT k FROM suppress').all()).results || []).map((r) => r.k));
  const st = Object.fromEntries((((await env.APP.prepare('SELECT ref, status FROM outreach').all()).results) || []).map((r) => [r.ref, r.status]));
  const out = [];
  for (const f of firms) {
    if (claimed.has(f.ref) || sup.has(f.domain) || sup.has(f.ref) || st[f.ref] === 'opted-out') continue;
    const ch = channel(f, false);
    if (want && ch !== want) continue;
    const c = J(f.contact, {}), row = { ref: f.ref, name: f.name, website: f.website, domain: f.domain, country: f.country, channel: ch, status: st[f.ref] || 'new' };
    if (ch === 'email') {
      const u = await unsubUrl(env, f.ref, base), m = claimEmail(env, f, tax, u);
      Object.assign(row, { email: c.email, subject: m.subject, unsub_url: u, text: m.text });
    } else if (ch === 'form') {
      Object.assign(row, { form: c.form || '', contact_page: c.source || f.website, text: claimFormText(env, f, tax) });
    }
    out.push(row);
  }
  const by = out.reduce((a, r) => ((a[r.channel] = (a[r.channel] || 0) + 1), a), {});
  return { counts: by, rows: out };
}
const STATUSES = ['new', 'sent', 'form-sent', 'form-captcha', 'skipped', 'bounced', 'opted-out'];
export async function mark(env, body) {
  const items = Array.isArray(body.items) ? body.items.slice(0, 500) : [];
  const ok = items.filter((x) => x && typeof x.ref === 'string' && STATUSES.includes(x.status));
  if (!ok.length) return { error: 'Nothing to record.', status: 400 };
  await env.APP.batch(ok.map((x) => env.APP.prepare('INSERT INTO outreach (ref, channel, status, updated, note) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(ref) DO UPDATE SET status = excluded.status, updated = excluded.updated, note = excluded.note')
    .bind(x.ref.slice(0, 12), String(x.channel || '').slice(0, 10), x.status, now(), String(x.note || '').slice(0, 300))));
  if (ok.some((x) => x.status === 'opted-out')) {
    const refs = ok.filter((x) => x.status === 'opted-out').map((x) => x.ref);
    const ds = (await env.APP.prepare(`SELECT domain FROM firms WHERE ref IN (${refs.map((_, i) => '?' + (i + 1)).join(',')})`).bind(...refs).all()).results || [];
    await env.APP.batch(ds.filter((d) => d.domain).map((d) => env.APP.prepare("INSERT OR IGNORE INTO suppress (k, since, reason) VALUES (?1, ?2, 'opt-out')").bind(d.domain, now())));
  }
  return { ok: true, recorded: ok.length };
}
