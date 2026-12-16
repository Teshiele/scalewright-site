// Finds how much tool schema the API's grammar compiler accepts alongside the briefing schema.
// Each rejected request costs nothing; the accepted one stops after a few tokens.
import * as ASK from './.ask.mjs';
import Anthropic from '@anthropic-ai/sdk';
const client = new Anthropic();
const { params } = ASK.buildRequest(ASK.validate({ q: 'Should we skip the pilot?', role: 'board', job: '', facts: null }), 'claude-opus-5-5', 'low');
const all = params.tools || [];
const bytes = (t) => JSON.stringify(t).length;
console.log('tools:', all.map((t) => `${t.name} ${bytes(t)}`).join(', '));
for (const k of [12, 10, 8, 6, 5, 4, 3, 2, 1, 0]) {
  const tools = all.slice(0, k);
  const size = JSON.stringify([params.output_config.format.schema, tools]).length;
  try {
    await client.beta.messages.create({ ...params, tools, max_tokens: 16, messages: [{ role: 'user', content: 'Say ok.' }] });
    console.log(`PASS k=${k} total=${size}`); break;
  } catch (e) {
    console.log(`fail k=${k} total=${size} :: ${(e && e.message || '').slice(0, 90)}`);
  }
}
