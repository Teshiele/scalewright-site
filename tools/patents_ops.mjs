// Patent watch, monthly: filing counts by year, the most active filers and new filers for each family in
// source/patents/*.json, from the European Patent Office's Open Patent Services (OPS), written to
// source/patents/<family>.trend.json. New filers' documents are coded to the family's routes by Claude.
//
// Needs EPO_OPS_KEY and EPO_OPS_SECRET (free OPS registration at developer.epo.org); ANTHROPIC_API_KEY is optional
// (without it new filers are listed without a route). Run from the repo root: node tools/patents_ops.mjs
// Stays inside OPS fair use: one family at a time, a pause between calls, at most about 60 calls per family.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIR = path.join(ROOT, 'source', 'patents');
const OPS = 'https://ops.epo.org/3.2';
const KEY = process.env.EPO_OPS_KEY, SECRET = process.env.EPO_OPS_SECRET;
if (!KEY || !SECRET) { console.log('EPO_OPS_KEY / EPO_OPS_SECRET not set: nothing to do.'); process.exit(0); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A run has to end on its own: OPS refuses far more often than it answers, and four retries with a
// growing back-off per call once left a run stuck for two and a half hours until GitHub killed it.
// Everything below is bounded - a wall-clock budget, fewer retries, a shorter back-off, fewer counts
// and a smaller document sample - so a run either writes its files or says why it stopped.
const MINUTES = +process.env.PATENT_WATCH_MINUTES || 18;
const DEADLINE = Date.now() + MINUTES * 60 * 1000;
const left = () => DEADLINE - Date.now();
class OutOfTime extends Error {}

let token = null, tokenAt = 0;
async function auth() {
  if (token && Date.now() - tokenAt < 15 * 60 * 1000) return token;
  const r = await fetch(`${OPS}/auth/accesstoken`, { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${KEY}:${SECRET}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials' });
  if (!r.ok) throw new Error(`OPS sign-in failed: ${r.status} ${await r.text()}`);
  token = (await r.json()).access_token; tokenAt = Date.now(); return token;
}
async function search(cql, from = 1, to = 100) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (left() <= 0) throw new OutOfTime(`out of time after ${MINUTES} minutes`);
    await sleep(to - from > 1 ? 6000 : 1500);  // a 100-document page costs far more than a count
    const r = await fetch(`${OPS}/rest-services/published-data/search/biblio?q=${encodeURIComponent(cql)}&Range=${from}-${to}`,
      { headers: { Authorization: 'Bearer ' + (await auth()), Accept: 'application/json', 'X-OPS-Range': `${from}-${to}` } });
    if (r.status === 404) return { total: 0, docs: [] };        // OPS answers 404 when nothing matches
    if (r.status === 403 || r.status === 429 || r.status >= 500) {
      // OPS states why it refused in X-Rejection-Reason (IndividualQuotaPerHour, RegisteredQuotaPerWeek,
      // AnonymousQuotaPerDay) and how long to wait in X-Throttling-Control or Retry-After. Without printing
      // them a quota refusal looks like an outage, so say which one it was before backing off.
      const why = r.headers.get('x-rejection-reason') || '';
      const thr = r.headers.get('x-throttling-control') || '';
      const ra = +(r.headers.get('retry-after') || 0);
      console.log(`OPS refused: ${r.status}${why ? ' ' + why : ''}${thr ? ' | throttling: ' + thr : ''}${ra ? ' | retry-after ' + ra + 's' : ''}`);
      // "black" in X-Throttling-Control means the service is blocked for this account, not merely busy, and the
      // first live run came back with search=black:0 and a retry-after of 820,169 seconds - nine and a half days.
      // Retrying into that wastes the whole run, so stop and say when it resets.
      const blocked = /(search|retrieval)=black/i.test(thr);
      if (/QuotaPer(Week|Day)/i.test(why) || /ThrottlingControlQuota/i.test(why) || blocked) {
        const days = ra ? ` (resets in about ${Math.round(ra / 86400)} days)` : '';
        throw new Error(`OPS quota exhausted (${why || 'throttling'}${thr ? '; ' + thr : ''})${days}: try again after it resets`);
      }
      const wait = Math.min(Math.max(ra * 1000, 20000 * (attempt + 1)), 60000);
      if (wait >= left()) throw new OutOfTime(`out of time: ${Math.round(wait / 1000)}s back-off left to wait`);
      await sleep(wait);
      continue;
    }
    if (!r.ok) throw new Error(`OPS search failed: ${r.status} ${(await r.text()).slice(0, 300)}`);
    const j = await r.json();
    const bs = j['ops:world-patent-data']['ops:biblio-search'];
    let docs = bs['ops:search-result'] && bs['ops:search-result']['exchange-documents'];
    docs = docs ? (Array.isArray(docs) ? docs : [docs]).map((d) => d['exchange-document']).flat() : [];
    return { total: +bs['@total-result-count'], docs };
  }
  throw new Error('OPS kept refusing: try again later');
}
const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const txt = (x) => (x == null ? '' : typeof x === 'string' ? x : x.$ || '');
function parse(d) {
  const b = d['bibliographic-data'] || {};
  const apps = arr(b.parties && b.parties.applicants && b.parties.applicants.applicant);
  const names = apps.filter((a) => a['@data-format'] === 'epodoc').map((a) => txt(a['applicant-name'] && a['applicant-name'].name));
  const titles = arr(b['invention-title']);
  const t = titles.find((x) => x['@lang'] === 'en') || titles[0];
  const pub = arr(b['publication-reference'] && b['publication-reference']['document-id']).find((x) => x['@document-id-type'] === 'docdb') || {};
  const dt = txt(pub.date);
  return { number: `${txt(pub.country)}${txt(pub['doc-number'])}${txt(pub.kind)}`, date: dt.length === 8 ? `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6)}` : dt, applicants: [...new Set(names.map(norm).filter(Boolean))], title: txt(t) };
}
// "SIEMENS ENERGY GLOBAL GMBH & CO KG [DE]" -> "SIEMENS ENERGY GLOBAL"
function norm(n) {
  return String(n).replace(/\[[A-Z]{2}\]/g, '').toUpperCase().replace(/[.,]/g, ' ')
    .replace(/\b(GMBH|AG|SA|SAS|SPA|S P A|LTD|LIMITED|INC|INCORPORATED|CORP|CORPORATION|CO|KG|LLC|PLC|BV|NV|AB|AS|OY|KK|PTY|SE|& CO|CO LTD)\b/g, ' ')
    .replace(/&/g, ' ').replace(/\s+/g, ' ').trim();
}
const academic = (n) => /UNIV|INSTITUT|INST |ACAD|COLLEGE|SCHOOL|CNRS|FRAUNHOFER|CSIC|NATIONAL LAB|RES COUNCIL|CENTRE NAT|COMMISSARIAT/.test(n);
const cpcQ = (cpc) => '(' + cpc.map((c) => `cpc=${c}`).join(' or ') + ')';
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');

async function harvest(base, from, to, cap = 200) {
  const out = []; let total = 0;
  for (let i = 1; i <= cap; i += 100) {
    const { total: t, docs } = await search(`${base} and pd within "${from} ${to}"`, i, i + 99);
    total = t; out.push(...docs.map(parse));
    if (i + 99 >= Math.min(t, cap)) break;
  }
  return { total, docs: out };
}

async function code(fam, routes, docs) {
  if (!process.env.ANTHROPIC_API_KEY || !docs.length) return {};
  const req = createRequire(path.join(ROOT, 'worker', 'package.json'));
  const mod = await import(pathToFileURL(req.resolve('@anthropic-ai/sdk')).href);
  const Anthropic = mod.default.default || mod.default || mod.Anthropic;
  const client = new Anthropic();
  const schema = { type: 'object', additionalProperties: false, required: ['items'], properties: { items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['number', 'route', 'covers'],
    properties: { number: { type: 'string' }, route: { type: 'string', enum: [...routes.map((r) => r.id), 'other'] }, covers: { type: 'string' } } } } } };
  const list = docs.map((d) => `${d.number} | ${d.applicants.join('; ')} | ${d.title}`).join('\n');
  const res = await client.beta.messages.create({
    model: 'claude-opus-5-5', max_tokens: 6000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    system: 'You code patent documents to process routes. Use only the title and applicant given; if the title does not show which route it is, answer "other". "covers" is one plain sentence, at most 20 words, saying what the title says the document is about, without adding claims the title does not make.',
    messages: [{ role: 'user', content: `Family: ${fam.title}\nRoutes:\n${routes.map((r) => `${r.id}: ${r.name}`).join('\n')}\n\nDocuments (number | applicants | title):\n${list}` }],
  });
  if (res.stop_reason !== 'end_turn') { console.log('coding skipped:', res.stop_reason); return {}; }
  const t = res.content.find((b) => b.type === 'text');
  return Object.fromEntries(JSON.parse(t.text).items.map((x) => [x.number, x]));
}

const now = new Date(), yr = now.getUTCFullYear();
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.json') && !x.endsWith('.trend.json'))) {
  if (left() <= 0) { console.log('out of time: stopping before', f); break; }
  try {
  const fam = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  const routes = JSON.parse(fs.readFileSync(path.join(ROOT, 'source', 'routes', fam.family + '.json'), 'utf8')).routes;
  const base = cpcQ(fam.scope.cpc);
  console.log('family', fam.family, base);
  const years = [];
  for (let y = yr - 5; y <= yr; y++) years.push({ year: y, n: (await search(`${base} and pd within "${y}0101 ${y}1231"`, 1, 1)).total });
  const last = new Date(now); last.setUTCFullYear(yr - 1);
  const before = new Date(last); before.setUTCFullYear(yr - 4);
  const recent = await harvest(base, ymd(last), ymd(now));
  const prior = await harvest(base, ymd(before), ymd(last));
  const seen = new Set(prior.docs.flatMap((d) => d.applicants));
  const tally = new Map();
  for (const d of recent.docs) for (const a of d.applicants) tally.set(a, (tally.get(a) || 0) + 1);
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([name, n]) => ({ name, n, academic: academic(name) }));
  const fresh = new Map();
  for (const d of recent.docs) for (const a of d.applicants) if (!seen.has(a) && !fresh.has(a)) fresh.set(a, d);
  const newDocs = [...fresh.values()].slice(0, 40);
  const coded = await code(fam, routes, newDocs);
  const nw = [...fresh.entries()].slice(0, 40).map(([name, d]) => ({ name, academic: academic(name), first: d.date, number: d.number, title: d.title,
    route: (coded[d.number] || {}).route || null, covers: (coded[d.number] || {}).covers || null }));
  const out = { family: fam.family, built: now.toISOString().slice(0, 10), source: 'EPO Open Patent Services (published documents worldwide)', cpc: fam.scope.cpc,
    years, sample: { recent: recent.docs.length, recent_total: recent.total, prior: prior.docs.length, prior_total: prior.total },
    note: 'Counts are published documents, not inventions: one invention filed in several countries counts several times. New filers are those in the last 12 months not seen in the sampled three years before; samples are capped at 200 documents.',
    top, new: nw };
  fs.writeFileSync(path.join(DIR, fam.family + '.trend.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(' years', years.map((y) => `${y.year}:${y.n}`).join(' '), '| top', top.slice(0, 3).map((t) => t.name).join(', '), '| new', nw.length);
  } catch (e) {
    // One family that cannot be harvested must not cost the others their run, and a quota refusal or a
    // time-out is a result worth printing rather than a failed workflow.
    console.log(' skipped', f, '-', e.message);
    if (e instanceof OutOfTime || /quota exhausted/i.test(e.message)) break;
  }
}
console.log(`done with ${Math.round(left() / 1000)}s of the ${MINUTES}-minute budget left`);
