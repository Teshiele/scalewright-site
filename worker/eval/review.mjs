// Quality test for the red-team document reviewer (paid, about USD 0.3 a run).
//   node eval/review.mjs            reviews eval/review-sample.txt (a fictional deck with planted problems)
// Needs eval/.review.mjs (bundled from src/review.js by the workflow) and ANTHROPIC_API_KEY.
import fs from 'node:fs';
import * as REVIEW from './.review.mjs';
import * as ASK from './.ask.mjs';

const doc = fs.readFileSync(new URL('./review-sample.txt', import.meta.url), 'utf8');
const v = REVIEW.validate({ doc, kind: 'deck', pages: 8, focus: '' });
if (v.error) throw new Error(v.error);
const { default: Anthropic } = await import('@anthropic-ai/sdk');
const client = new Anthropic();
const { src, params } = REVIEW.buildRequest(v, process.env.MODEL || 'claude-opus-5-5', process.env.REVIEW_EFFORT || 'medium');
const { res, working, usage } = await ASK.answer(client, params);
const t = res.content.find((b) => b.type === 'text');
const out = REVIEW.clean(JSON.parse(t ? t.text : '{}'), src, v);
const u = usage || {};
const cost = ((u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1) * 4e-6 + (u.output_tokens || 0) * 20e-6;
const low = JSON.stringify(out).toLowerCase();
// The planted problems a good reviewer must catch.
const must = [['pilot', 'skip'], ['ramp', 'nameplate'], ['capital', 'capex', 'cost growth'], ['wash', 'dry'], ['qualif']];
const miss = must.filter((g) => !g.some((w) => low.includes(w)));
const pass = res.stop_reason === 'end_turn' && out.findings.length >= 5 && out.findings.some((f) => f.severity === 'critical') && working.length >= 1 && miss.length === 0;
console.log('JSON ' + JSON.stringify({ ...out, working }));
console.log('review', pass ? 'PASS' : 'FAIL', 'findings', out.findings.length, 'calcs', working.map((w) => w.title).join(' | '), 'missing', miss.map((g) => g.join('/')).join(';') || 'none', 'cost', cost.toFixed(3));
if (!pass) process.exitCode = 1;
