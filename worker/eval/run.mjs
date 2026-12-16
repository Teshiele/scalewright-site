// Quality test for the scale-up assistant.
//   node eval/run.mjs --search          free: checks that search puts the expected sources in front of the model
//   node eval/run.mjs [--only id,id]    paid (about USD 0.09 a question): asks the real model, checks the answers
// Needs eval/.ask.mjs (bundled from src/ask.js by the workflow) and, for paid runs, ANTHROPIC_API_KEY.
import fs from 'node:fs';
import * as ASK from './.ask.mjs';

const args = process.argv.slice(2);
const searchOnly = args.includes('--search');
const only = (args[args.indexOf('--only') + 1] || '').split(',').filter((x) => args.includes('--only') && x);
const Q = JSON.parse(fs.readFileSync(new URL('./questions.json', import.meta.url))).items
  .filter((q) => !only.length || only.includes(q.id));
const id = (c) => c.slug || c.id || c.url || c.label;

// Guard: the compiled grammar has a size limit, and a schema enum that grows with the library
// (case slugs, chapter ids) silently walks the whole assistant into a 400. Ids are checked in clean()
// instead, so no enum here should be library-sized.
function bigEnums(node, path = 'schema', out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node.enum) && node.enum.length > 20) out.push(`${path} (${node.enum.length} values)`);
  for (const [k, v] of Object.entries(node)) if (v && typeof v === 'object') bigEnums(v, `${path}.${k}`, out);
  return out;
}

const rows = [];
let client = null, cost = 0;
if (!searchOnly) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  client = new Anthropic();
}
for (const it of Q) {
  const v = ASK.validate({ q: it.q, role: it.role || '', job: it.job || '', facts: it.facts || null });
  const { src, params } = ASK.buildRequest(v, process.env.MODEL || 'claude-opus-5-5', process.env.ASK_EFFORT || 'medium');
  const have = new Set(src.flatMap((c) => [c.slug, c.ref, c.url].filter(Boolean)));
  const hay = src.map((c) => `${c.slug || ''} ${c.ref || ''} ${c.url || ''}`).join(' ');
  const missing = (it.expect || []).filter((e) => !have.has(e) && !hay.includes(e));
  const row = { id: it.id, search_ok: missing.length === 0, missing, n_src: src.length };
  if (client) {
    try {
      const { res, working, usage } = await ASK.answer(client, params);
      const t = res.content.find((b) => b.type === 'text');
      const raw = JSON.parse(t ? t.text : '{}');
      const out = ASK.clean(raw, src, v);
      const vd = out.verdict || {};
      const text = [out.title, vd.headline, vd.summary, ...(vd.reasons || []), ...out.questions, ...out.red_flags, out.cases_pattern, ...out.blocks.map((b) => b.text)].join('\n');
      // [w1] markers for web pages are renumbered into plain numbers by clean(), so they count here too.
      const rawCites = (JSON.stringify([raw.title, raw.verdict, raw.questions, raw.red_flags, raw.cases_pattern, raw.blocks]).match(/\[w?(\d+)\]/gi) || []).length;
      const okCites = (text.match(/\[(\d+)\]/g) || []).length;
      const words = text.split(/\s+/).filter(Boolean).length;
      const low = (text + '\n' + JSON.stringify([out.scale_table, out.premortem])).toLowerCase();
      const mustMiss = (it.must || []).filter((g) => !g.some((w) => low.includes(w.toLowerCase())));
      const calcMiss = (it.calc || []).filter((c) => !working.some((w) => w.name === c));
      const u = usage || {};
      const c = ((u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1) * 4e-6 + (u.output_tokens || 0) * 20e-6;
      cost += c;
      Object.assign(row, { stop: res.stop_reason, calcs: working.map((w) => w.title), words, sources_cited: out.sources.length, bad_cites: rawCites - okCites, web_used: out.web_used || 0,
        must_missing: mustMiss.map((g) => g.join('/')).concat(calcMiss.map((c) => 'calculator ' + c)), cost: +c.toFixed(3),
        pass: res.stop_reason === 'end_turn' && mustMiss.length === 0 && calcMiss.length === 0 && rawCites === okCites && (!it.web || (out.web_used || 0) > 0) && (it.id === 'gen-2' || (out.sources.length >= 3 && words >= 150 && words <= 1400)),
        answer: out, working });
    } catch (e) { Object.assign(row, { pass: false, error: String(e && e.message) }); }
  }
  rows.push(row);
  if (only.length && row.answer) console.log('JSON ' + JSON.stringify({ ...row.answer, working: row.working || [] }));
  console.log(it.id, row.search_ok ? 'search ok' : 'search MISSING ' + missing.join(','), client ? (row.pass ? 'PASS' : 'FAIL') : '', row.words || '', row.cost || '', row.error ? 'error: ' + row.error : '');
}
const probe = ASK.buildRequest(ASK.validate({ q: 'A grammar size check.', role: '', job: '', facts: null }), 'claude-opus-5-5', 'low');
const fmt = (probe.params.output_config || {}).format;
const tools = JSON.stringify(probe.params.tools || []).length;
const schema = JSON.stringify(ASK.SCHEMA).length;
const big = bigEnums(ASK.SCHEMA);
console.log(`grammar: answer shape ${(schema / 1024).toFixed(1)} KB (in the prompt${fmt ? ', AND in the grammar' : ''}), tools ${(tools / 1024).toFixed(1)} KB`);
if (big.length) { console.log('GRAMMAR FAIL: library-sized enums in the answer shape: ' + big.join(', ')); process.exitCode = 1; }
if (fmt) { console.log('GRAMMAR FAIL: the answer shape is sent as output_config.format. The API compiles that with the tool schemas into one grammar and rejects this one as too large. Ask for the shape in the prompt instead.'); process.exitCode = 1; }
if (tools > 20000) { console.log('GRAMMAR FAIL: the tool schemas are ' + tools + ' bytes, close to what the grammar compiler rejects.'); process.exitCode = 1; }

const sOk = rows.filter((r) => r.search_ok).length, pOk = rows.filter((r) => r.pass).length;
let md = `# Assistant quality test\n\nSearch: ${sOk}/${rows.length} found the expected sources.\n`;
if (client) md += `Answers: ${pOk}/${rows.length} passed. Cost about USD ${cost.toFixed(2)}.\n`;
for (const r of rows) {
  md += `\n## ${r.id}: ${client ? (r.pass ? 'pass' : 'FAIL') : ''}\n\n${Q.find((q) => q.id === r.id).q}\n\n`;
  if (r.missing.length) md += `- Search missed: ${r.missing.join(', ')}\n`;
  if (r.error) md += `- Error: ${r.error}\n`;
  if (r.answer) {
    md += `- ${r.words} words, ${r.sources_cited} sources cited, calculators: ${(r.calcs || []).join(', ') || 'none'}, ${r.bad_cites} invalid citations, missing: ${r.must_missing.join('; ') || 'none'}\n\n### ${r.answer.title}\n\n`;
    md += r.answer.blocks.map((b) => (b.kind === 'heading' ? `**${b.text}**` : b.kind === 'para' ? b.text : `- ${b.text}`)).join('\n\n') + '\n\n';
    md += 'Sources: ' + r.answer.sources.map((s) => `[${s.n}] ${s.label}`).join('; ') + '\n';
  }
}
fs.mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('./out/report.md', import.meta.url), md);
fs.writeFileSync(new URL('./out/report.json', import.meta.url), JSON.stringify(rows, null, 1));
if (searchOnly ? sOk < 0.9 * rows.length : pOk < 0.8 * rows.length) process.exitCode = 1;
