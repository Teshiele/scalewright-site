// What each briefing could and could not answer. This is the testing phase's whole point: the spend
// only pays back if it tells us what to code next. Nothing here can break an answer, so every failure
// is swallowed and logged.
//
// KEEP_QUESTIONS decides whether the wording is kept at all:
//   "no"    (default) nothing but derived signals: counts, ids, and the reader's rating.
//   "optin" the wording is kept only when the reader ticked the box on the form.
//   "yes"   the wording is kept for every question. Only with the privacy notice changed to say so.
const clip = (t, n) => (t == null ? null : String(t).slice(0, n));

export async function record(env, { kind, v, out, plan, src, usage, rounds, cost, keep }) {
  try {
    if (!env.APP) return null;
    const policy = env.KEEP_QUESTIONS || 'no';
    const keepText = policy === 'yes' || (policy === 'optin' && keep === true);
    const f = (v && v.facts) || {};
    const cited = (out.sources || []);
    const now = new Date();
    const r = await env.APP.prepare(
      `INSERT INTO signals (ts, day, mon, kind, seat, job, sector, stage, gate, confidence, offered, cited, cases,
        reports, web_used, unknown_names, no_case_match, calcs, cost_micros, rounds, q, names)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).bind(
      Date.now(), now.toISOString().slice(0, 10), now.toISOString().slice(0, 7), kind,
      clip(out.seat || (v && v.role), 20), clip(v && v.job, 30), clip(f.sector, 30), clip(f.stage, 20),
      clip((out.verdict && out.verdict.gate) || (out.premortem && out.premortem[0] && out.premortem[0].gate), 2),
      clip(out.verdict && out.verdict.confidence, 10),
      (src || []).length, cited.length, (out.cases || []).length,
      cited.filter((s) => s.kind === 'report').length, out.web_used || 0,
      plan && plan.names ? plan.names.length : 0,
      (out.cases || []).length === 0 ? 1 : 0,
      JSON.stringify((out.working || []).map((w) => w.name)),
      cost || 0, rounds || 0,
      keepText ? clip(v && v.q, 600) : null,
      // The names the library had never heard of are the clearest "code this next" list there is,
      // but they are words the reader typed, so they follow the same rule as the question itself.
      keepText && plan && plan.names && plan.names.length ? clip(JSON.stringify(plan.names.slice(0, 5)), 300) : null,
    ).run();
    const id = r && r.meta ? r.meta.last_row_id : null;
    console.log('signal', JSON.stringify({ kind, seat: out.seat, cases: (out.cases || []).length, web: out.web_used || 0,
      unknown: plan && plan.names ? plan.names.length : 0, kept: keepText ? 'text' : 'derived' }));
    return id || null;
  } catch (e) { console.log('signal failed:', e && e.message); return null; }
}

// The reader's rating, joined back onto the briefing it was about.
export async function rate(env, rid, vote, tags) {
  try {
    const id = Number(rid);
    if (!env.APP || !Number.isInteger(id) || id <= 0) return;
    await env.APP.prepare('UPDATE signals SET vote = ?, tags = ? WHERE id = ?')
      .bind(vote === 'up' || vote === 'down' ? vote : null, JSON.stringify((tags || []).slice(0, 8)), id).run();
  } catch (e) { console.log('rate failed:', e && e.message); }
}

// A sentence someone typed about an answer, or about the site from the footer. This is the most
// useful thing the testing phase collects, so it is stored whole, up to 1,000 characters.
export async function note(env, { kind, rid, vote, page, note: text }) {
  try {
    const t = String(text || '').trim().slice(0, 1000);
    if (!env.APP || t.length < 2) return false;
    await env.APP.prepare('INSERT INTO notes (ts, day, kind, rid, vote, page, note) VALUES (?,?,?,?,?,?,?)')
      .bind(Date.now(), new Date().toISOString().slice(0, 10), String(kind || 'answer').slice(0, 20),
        Number.isInteger(Number(rid)) && Number(rid) > 0 ? Number(rid) : null,
        vote === 'up' || vote === 'down' ? vote : null, String(page || '').slice(0, 200), t).run();
    console.log('note', JSON.stringify({ kind, chars: t.length, with_answer: !!rid }));
    return true;
  } catch (e) { console.log('note failed:', e && e.message); return false; }
}
