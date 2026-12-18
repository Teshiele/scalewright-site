// First contact with listed manufacturers: "you're listed, claim your verified profile".
// Rules (Tesh, 17 Dec 2026, strict):
// - Never email a firm in Germany, Austria, Czech Republic, Poland, Spain, Italy, the Netherlands or Belgium,
//   or at an email address on those countries' domains. Those firms are reached through their website contact form.
//   The only exception is a firm that has claimed its profile, because claiming is an opt-in.
// - Signed "First Tonne team"; the footer carries the UK postal address and a one-click opt-out.
// - One first contact, then at most ONE follow-up, sent only when a buyer's brief matches the firm (Tesh, 18 Dec 2026).
// - Content is built only from the firm's own profile (nothing invented); buyers never see the name.
import { shell, button } from './account.js';
import { kindOf, words, PARTNER_WORK } from './firmkind.js';
import { waitingFor } from './makers.js';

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
  // No published email: the contact form, or failing that the website's own contact page, worked through by hand.
  return c.form || firm.website ? 'form' : 'none';
}

// The profile as a buyer sees it, in words, from the firm's own record only.
function summary(firm, tax) {
  const caps = J(firm.capabilities, []).map((k) => ((tax && tax.capabilities) || {})[k] || k).map((t) => String(t).split(/[:(]/)[0].trim().replace(/^In-house /, '').replace(/^./, (c) => c.toUpperCase())).slice(0, 6);
  const scale = J(firm.scale, []).map((s) => SCALE[s]).filter(Boolean);
  return { caps, scale, loc: firm.loc || firm.region || '', ref: firm.ref };
}
const TIMING = { now: 'as soon as possible', '3m': 'within 3 months', '6m': 'within 6 months', '12m': 'within a year', later: 'later' };
// A brief that picked this firm while it was unclaimed, told without the buyer, the product or anything confidential:
// the kind of work, the steps, scale, region and timing only. The firm reads the rest once it has claimed.
function teaser(w, tax) {
  if (!w || !w.length) return null;
  const b = w[0], caps = (tax && tax.capabilities) || {};
  const steps = (b.steps || []).map((k) => String(caps[k] || k).split(/[:(]/)[0].trim().replace(/^In-house /, '')).slice(0, 4);
  const bits = [steps.length ? steps.join(', ').toLowerCase() : '', b.scale ? (SCALE[b.scale] || b.scale).toLowerCase() + ' scale' : '',
    (b.regions || []).length ? (b.partner && b.partner !== 'manufacturer' ? 'in ' : 'made in ') + b.regions.join(' or ') : '', TIMING[b.timing] ? 'starting ' + TIMING[b.timing] : ''].filter(Boolean);
  return { what: PARTNER_WORK[b.partner] || PARTNER_WORK.manufacturer, bits, more: w.length - 1 };
}
const upper = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);

// The first-contact email, in the firm's own terms (Tesh, 18 Dec 2026): contract manufacturer, R&D house, lab,
// pilot facility or supplier. waiting = open briefs that picked this firm (from makers.waitingFor); when there is one,
// the email leads with it: "a buyer's brief matches you, claim your verified profile to read it".
export function claimEmail(env, firm, tax, unsubUrl, waiting) {
  const s = summary(firm, tax), site = SITE(env), dom = firm.domain || '', W = words(kindOf(firm.types)), tz = teaser(waiting, tax);
  const claim = `${site}/makers/?claim=${encodeURIComponent(firm.ref)}#firm`, how = `${site}/makers/for-manufacturers/`;
  const subject = (tz ? `A buyer’s brief matches ${firm.name}: claim your verified profile to read it` : `${firm.name} is listed on First Tonne: claim your verified profile`).slice(0, 120);
  const rows = [
    ['Reference', s.ref],
    ['Listed as', upper(W.label)],
    s.caps.length ? [W.rows, s.caps] : null,
    s.scale.length ? ['Scale', s.scale.join(', ').replace(/, (\w)/g, (m, c) => ', ' + c.toLowerCase())] : null,
    s.loc ? ['Shown as located in', s.loc] : null,
  ].filter(Boolean);
  const table = `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:16px 0 6px 0;border:1px solid #1E2630;border-radius:12px">${rows.map(([k, v], i) =>
    `<tr><td style="padding:10px 14px;${i ? 'border-top:1px solid #1E2630;' : ''}font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#9AA4B2;width:38%;vertical-align:top">${esc(k)}</td><td style="padding:10px 14px;${i ? 'border-top:1px solid #1E2630;' : ''}font-size:14px;color:#F2F2EE">${Array.isArray(v) ? v.map(esc).join('<br>') : esc(v)}</td></tr>`).join('')}</table>`;
  const hook = tz ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:6px 0 18px 0;border-left:3px solid #3DDC97;background:#0F1A16;border-radius:0 10px 10px 0"><tr><td style="padding:14px 16px;font-size:15px;color:#F2F2EE">
A buyer has sent <b>${esc(tz.what)}</b> that fits your profile${tz.bits.length ? ': ' + esc(tz.bits.join(', ')) : ''}.${tz.more > 0 ? ` ${tz.more} more ${tz.more === 1 ? 'brief matches' : 'briefs match'} you too.` : ''}<br><span style="font-size:13px;color:#9AA4B2">Claim your verified profile to read the whole brief and decide whether to reply. The buyer does not see your name unless you say you are interested.</span></td></tr></table>` : '';
  const perks = [`check and correct your ${W.fix}`, `receive ${W.work}`, 'decide which buyers you want to meet', 'share your own brief link: briefs sent through it come to you first, and are always free to you', W.perk,
    'post process engineering, scale-up and manufacturing roles on the scale-up jobs board, free during the beta and with no commission'].filter(Boolean);
  const body = `<p>Hello ${esc(firm.name)} team,</p>
${hook}<p>First Tonne helps start-ups and scale-ups in deep tech, life sciences and consumer goods de-risk and accelerate their scale-up, from the lab to their first full-scale production. ${esc(W.pitch)}</p>
<p>We have listed ${esc(firm.name)} as ${esc(W.a)}, from the information on your public website. Buyers see your profile under a reference code, never your name:</p>
${table}
<p style="font-size:13px;color:#9AA4B2;margin-top:4px">Your name is shared with a buyer only if you choose to respond to their brief.</p>
<p><b>${esc(W.cta)}</b> to:</p>
<ul style="padding-left:18px;margin:8px 0">
${perks.map((x, i) => `<li style="margin:4px 0">${esc(x)}${i < perks.length - 1 ? ',' : '.'}</li>`).join('\n')}
</ul>
<p>Claiming is free, and so are introductions during our beta.${dom ? ` Sign in with any email address at <b>${esc(dom)}</b> and the profile is yours straight away.` : ''}</p>
${button(claim, tz ? 'Claim your profile and read the brief' : esc(W.cta))}
<p style="font-size:14px"><a href="${how}">How First Tonne works for ${esc(W.pl)}, and what it costs</a></p>
<p>If anything on your profile is wrong, or you would rather not be listed, just reply to this email and we will put it right.</p>
<p>Best regards,<br>The First Tonne team</p>`;
  const foot = `You are receiving this email because ${esc(firm.name)} publishes this address as a business contact on its website. We will write once more at most, and only if a buyer’s brief matches your profile. <a href="${esc(unsubUrl)}">Do not contact us again</a>.<br>First Tonne, ${esc(POSTAL)}`;
  const html = shell(tz ? 'A buyer’s brief matches your profile' : 'Your company is listed on First Tonne', body, foot);
  const text = `Hello ${firm.name} team,
${tz ? `
A buyer has sent ${tz.what} that fits your profile${tz.bits.length ? ': ' + tz.bits.join(', ') : ''}.${tz.more > 0 ? ` ${tz.more} more ${tz.more === 1 ? 'brief matches' : 'briefs match'} you too.` : ''} Claim your verified profile to read the whole brief and decide whether to reply. The buyer does not see your name unless you say you are interested.
` : ''}
First Tonne helps start-ups and scale-ups in deep tech, life sciences and consumer goods de-risk and accelerate their scale-up, from the lab to their first full-scale production. ${W.pitch}

We have listed ${firm.name} as ${W.a}, from the information on your public website. Buyers see your profile under a reference code, never your name:
${rows.map(([k, v]) => `- ${k}: ${Array.isArray(v) ? v.join('; ') : v}`).join('\n')}

Your name is shared with a buyer only if you choose to respond to their brief.

${W.cta} to:
${perks.map((x) => `- ${x}`).join('\n')}

Claiming is free, and so are introductions during our beta.${dom ? ` Sign in with any email address at ${dom} and the profile is yours straight away.` : ''}

${tz ? 'Claim your profile and read the brief' : W.cta}: ${claim}
How First Tonne works for ${W.pl}, and what it costs: ${how}

If anything on your profile is wrong, or you would rather not be listed, just reply to this email and we will put it right.

Best regards,
The First Tonne team

--
You are receiving this email because ${firm.name} publishes this address as a business contact on its website. We will write once more at most, and only if a buyer’s brief matches your profile. Do not contact us again: ${unsubUrl}
First Tonne, ${POSTAL}`;
  return { subject, html, text };
}

// The one follow-up (Tesh, 18 Dec 2026): after the first contact, First Tonne may write ONCE more, and only when a
// buyer's brief matches the firm. Never a plain reminder. fresh = the matching briefs that arrived after the first contact.
export function followUpEmail(env, firm, tax, unsubUrl, fresh, firstDate) {
  const site = SITE(env), dom = firm.domain || '', W = words(kindOf(firm.types)), tz = teaser(fresh, tax);
  const claim = `${site}/makers/?claim=${encodeURIComponent(firm.ref)}#firm`, how = `${site}/makers/for-manufacturers/`;
  const when = firstDate ? new Date(firstDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : '';
  const subject = `A buyer’s brief now matches ${firm.name} on First Tonne`.slice(0, 120);
  const line = `A buyer has sent ${tz.what} that fits your profile ${firm.ref}${tz.bits.length ? ': ' + tz.bits.join(', ') : ''}.${tz.more > 0 ? ` ${tz.more} more ${tz.more === 1 ? 'brief matches' : 'briefs match'} you too.` : ''}`;
  const body = `<p>Hello ${esc(firm.name)} team,</p>
<p>We wrote${when ? ` on ${esc(when)}` : ' recently'} to say that ${esc(firm.name)} is listed on First Tonne as ${esc(W.a)}. We said we would write once more only if a buyer’s brief matched you, and one has.</p>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:6px 0 18px 0;border-left:3px solid #3DDC97;background:#0F1A16;border-radius:0 10px 10px 0"><tr><td style="padding:14px 16px;font-size:15px;color:#F2F2EE">${esc(line)}<br><span style="font-size:13px;color:#9AA4B2">The buyer does not see your name unless you say you are interested.</span></td></tr></table>
<p>Claim your verified profile, free, to read the whole brief and decide whether to reply.${dom ? ` Sign in with any email address at <b>${esc(dom)}</b> and the profile is yours straight away.` : ''}</p>
${button(claim, 'Claim your profile and read the brief')}
<p style="font-size:14px"><a href="${how}">How First Tonne works for ${esc(W.pl)}, and what it costs</a></p>
<p>Best regards,<br>The First Tonne team</p>`;
  const foot = `This is the last email we will send unless you claim your profile. <a href="${esc(unsubUrl)}">Do not contact us again</a>.<br>First Tonne, ${esc(POSTAL)}`;
  const html = shell('A buyer’s brief matches your profile', body, foot);
  const text = `Hello ${firm.name} team,

We wrote${when ? ` on ${when}` : ' recently'} to say that ${firm.name} is listed on First Tonne as ${W.a}. We said we would write once more only if a buyer's brief matched you, and one has.

${line} The buyer does not see your name unless you say you are interested.

Claim your verified profile, free, to read the whole brief and decide whether to reply.${dom ? ` Sign in with any email address at ${dom} and the profile is yours straight away.` : ''}

Claim your profile and read the brief: ${claim}
How First Tonne works for ${W.pl}, and what it costs: ${how}

Best regards,
The First Tonne team

--
This is the last email we will send unless you claim your profile. Do not contact us again: ${unsubUrl}
First Tonne, ${POSTAL}`;
  return { subject, html, text };
}
export function followUpFormText(env, firm, tax, fresh) {
  const site = SITE(env), W = words(kindOf(firm.types)), tz = teaser(fresh, tax);
  return `Hello ${firm.name} team,

We wrote recently to say that ${firm.name} is listed on First Tonne as ${W.a}, and that we would write once more only if a buyer's brief matched you. One has: ${tz.what}${tz.bits.length ? ' (' + tz.bits.join(', ') + ')' : ''}. The buyer does not see your name unless you say you are interested.

Claim your verified profile, free, to read it and decide whether to reply: ${site}/makers/?claim=${encodeURIComponent(firm.ref)}#firm

This is the last time we will write unless you claim your profile.

The First Tonne team
${POSTAL}`;
}

// The same message for a website contact form (plain text, shorter: forms often cap length, and no tracking links).
export function claimFormText(env, firm, tax, waiting) {
  const s = summary(firm, tax), site = SITE(env), W = words(kindOf(firm.types)), tz = teaser(waiting, tax);
  return `Hello ${firm.name} team,
${tz ? `
A buyer's brief on First Tonne matches your profile: ${tz.what}${tz.bits.length ? ' (' + tz.bits.join(', ') + ')' : ''}. Claim your verified profile, free, to read it and decide whether to reply.
` : ''}
First Tonne helps start-ups and scale-ups de-risk and accelerate their scale-up. ${W.pitch} We have listed ${firm.name} as ${W.a}, from your public website. Buyers see your profile only as ${s.ref}${s.caps.length ? ` (${s.caps.slice(0, 4).join('; ')})` : ''}, never your name.

You can claim your verified profile free to correct it, receive matching briefs, choose which buyers to meet, get your own brief link (briefs through it come to you first, always free), and post roles on the scale-up jobs board (free in the beta, no commission): ${site}/makers/?claim=${encodeURIComponent(firm.ref)}#firm
How it works for ${W.pl}: ${site}/makers/for-manufacturers/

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
  const orows = ((await env.APP.prepare('SELECT ref, status, updated FROM outreach').all()).results) || [];
  const st = Object.fromEntries(orows.map((r) => [r.ref, r.status])), at = Object.fromEntries(orows.map((r) => [r.ref, r.updated]));
  const waiting = await waitingFor(env, firms.map((f) => f.ref));
  const out = [];
  for (const f of firms) {
    if (claimed.has(f.ref) || sup.has(f.domain) || sup.has(f.ref) || st[f.ref] === 'opted-out') continue;
    const ch = channel(f, false);
    if (want && ch !== want) continue;
    const c = J(f.contact, {}), w = waiting[f.ref] || null, s0 = st[f.ref] || 'new';
    // Stage: first contact, or the one follow-up allowed once a brief that arrived after the first contact matches.
    let stage = 'first', fresh = null;
    if (FIRST_DONE.includes(s0)) {
      fresh = (w || []).filter((b) => !at[f.ref] || String(b.created || '') > String(at[f.ref]));
      stage = fresh.length ? 'followup' : 'done';
    } else if (s0 !== 'new' && !RETRY.includes(s0)) stage = 'done';
    const row = { ref: f.ref, name: f.name, website: f.website, domain: f.domain, country: f.country, kind: kindOf(f.types), channel: ch, status: s0, stage, briefs_waiting: w ? w.length : 0 };
    if (stage === 'done') { out.push(row); continue; }
    if (ch === 'email') {
      const u = await unsubUrl(env, f.ref, base), m = stage === 'followup' ? followUpEmail(env, f, tax, u, fresh, at[f.ref]) : claimEmail(env, f, tax, u, w);
      Object.assign(row, { email: c.email, subject: m.subject, unsub_url: u, text: m.text });
    } else if (ch === 'form') {
      Object.assign(row, { form: c.form || '', contact_page: c.source || f.website, text: stage === 'followup' ? followUpFormText(env, f, tax, fresh) : claimFormText(env, f, tax, w) });
    }
    out.push(row);
  }
  // Firms a buyer is waiting on come first: their email carries the brief hook.
  // stage 'done' rows carry no message: they are there for the counts only. The sending tool skips them.
  const ORDER = { first: 0, followup: 1, done: 2 };
  out.sort((a, b) => ORDER[a.stage] - ORDER[b.stage] || b.briefs_waiting - a.briefs_waiting);
  const by = out.reduce((a, r) => ((a[r.channel] = (a[r.channel] || 0) + 1), a), {});
  const kinds = out.reduce((a, r) => ((a[r.kind] = (a[r.kind] || 0) + 1), a), {});
  return { counts: by, kinds, waiting: out.filter((r) => r.briefs_waiting).length, followups: out.filter((r) => r.stage === 'followup').length, rows: out };
}
// After 'sent' or 'form-sent' a firm gets at most one more message (the follow-up), then nothing until it claims.
const FIRST_DONE = ['sent', 'form-sent'], RETRY = ['form-captcha', 'skipped'];
const STATUSES = ['new', 'sent', 'form-sent', 'form-captcha', 'skipped', 'bounced', 'opted-out', 'followup-sent', 'followup-form-sent'];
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
