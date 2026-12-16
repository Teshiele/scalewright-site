// Do tools share the grammar budget with the output schema? Rejected requests cost nothing.
import * as ASK from './.ask.mjs';
import Anthropic from '@anthropic-ai/sdk';
const client = new Anthropic();
const { params } = ASK.buildRequest(ASK.validate({ q: 'Should we skip the pilot?', role: 'board', job: '', facts: null }), 'claude-opus-5-5', 'low');
const full = params.output_config.format.schema;
const all = params.tools || [];
const tiny = { type: 'object', additionalProperties: false, required: ['title'], properties: { title: full.properties.title } };
const most = { type: 'object', additionalProperties: false,
  required: Object.keys(full.properties).filter((k) => k !== 'premortem'),
  properties: Object.fromEntries(Object.entries(full.properties).filter(([k]) => k !== 'premortem')) };

async function go(label, schema, tools) {
  const req = { ...params, tools, max_tokens: 16, messages: [{ role: 'user', content: 'Say ok.' }] };
  if (schema) req.output_config = { effort: 'low', format: { type: 'json_schema', schema } };
  else req.output_config = { effort: 'low' };
  const size = JSON.stringify([schema || {}, tools]).length;
  try { await client.beta.messages.create(req); console.log(`PASS ${label} bytes=${size}`); }
  catch (e) { console.log(`fail ${label} bytes=${size} :: ${(e && e.message || '').slice(0, 70)}`); }
}
await go('no schema + 12 tools', null, all);
await go('tiny schema + 12 tools', tiny, all);
await go('tiny schema + 6 tools', tiny, all.slice(0, 6));
await go('tiny schema + 3 tools', tiny, all.slice(0, 3));
await go('most schema + 0 tools', most, []);
await go('most schema + 3 tools', most, all.slice(0, 3));
