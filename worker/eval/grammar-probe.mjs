// Which parts of the briefing schema the grammar compiler will accept. Rejected requests cost nothing.
import * as ASK from './.ask.mjs';
import Anthropic from '@anthropic-ai/sdk';
const client = new Anthropic();
const { params } = ASK.buildRequest(ASK.validate({ q: 'Should we skip the pilot?', role: 'board', job: '', facts: null }), 'claude-opus-5-5', 'low');
const full = params.output_config.format.schema;
const keys = Object.keys(full.properties);
console.log('properties:', keys.join(', '));

async function tryKeys(ks, label) {
  const schema = { type: 'object', additionalProperties: false, required: ks,
    properties: Object.fromEntries(ks.map((k) => [k, full.properties[k]])) };
  const size = JSON.stringify(schema).length;
  try {
    await client.beta.messages.create({ ...params, tools: [], max_tokens: 16,
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content: 'Say ok.' }] });
    console.log(`PASS ${label} n=${ks.length} bytes=${size}`); return true;
  } catch (e) { console.log(`fail ${label} n=${ks.length} bytes=${size} :: ${(e && e.message || '').slice(0, 70)}`); return false; }
}

if (!(await tryKeys(['title'], 'title only'))) process.exit(0);
const kept = ['title'];
for (const k of keys.filter((x) => x !== 'title')) {
  const ok = await tryKeys([...kept, k], `+${k}`);
  if (ok) kept.push(k);
}
console.log('largest accepted set:', kept.join(', '));
