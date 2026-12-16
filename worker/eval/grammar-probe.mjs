// Checks each path that asks the model for a shaped answer. A rejected request costs nothing.
import * as ASK from './.ask.mjs';
import * as REVIEW from './.review.mjs';
import Anthropic from '@anthropic-ai/sdk';
const client = new Anthropic();
async function go(label, req) {
  try { await client.beta.messages.create({ ...req, max_tokens: 16, messages: [{ role: 'user', content: 'Say ok.' }] }); console.log(`PASS ${label}`); }
  catch (e) { console.log(`FAIL ${label} :: ${(e && e.message || '').slice(0, 90)}`); }
}
await go('ask (the assistant)', ASK.buildRequest(ASK.validate({ q: 'Should we skip the pilot?', role: 'board', job: '', facts: null }), 'claude-opus-5-5', 'low').params);
await go('review (the document reviewer)', REVIEW.buildRequest({ q: '', doc: 'A short test deck.', kind: 'deck', role: 'investor', focus: '', pages: 2 }, 'claude-opus-5-5', 'low').params);
