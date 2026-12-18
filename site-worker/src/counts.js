// Live counts for the capability directory (/makers/capabilities/). The pages carry <!--mkc:...--> markers; this
// fills them from the firms table when the page is served, so the numbers are always current and nothing about any
// firm is stored in the public repo. Counts only, never a name. A count under 3 is shown as "fewer than 3", so a
// number can never point at one firm.
let CACHE = null;
const SCALE = { lab: 'Lab and kilo', pilot: 'Pilot and demo', commercial: 'Commercial' };
const J = (s, d) => { try { return JSON.parse(s); } catch (e) { return d; } };
const shown = (n) => (n >= 3 ? String(n) : n > 0 ? 'under 3' : '0');

async function load(env) {
  if (CACHE && Date.now() - CACHE.t < 600000) return CACHE.v;
  const rows = (await env.APP.prepare('SELECT region, scale, capabilities FROM firms').all()).results || [];
  const cap = {}, cs = {}, cr = {}, regions = new Set();
  const inc = (o, k) => { o[k] = (o[k] || 0) + 1; };
  rows.forEach((r) => {
    const caps = J(r.capabilities, []), sc = J(r.scale, []);
    if (r.region) regions.add(r.region);
    caps.forEach((c) => { inc(cap, c); sc.forEach((s) => inc(cs, c + '|' + s)); if (r.region) inc(cr, c + '|' + r.region); });
  });
  const v = { total: rows.length, cap, cs, cr, regions: [...regions].sort() };
  CACHE = { t: Date.now(), v }; return v;
}

function table(v, k) {
  const n = v.cap[k] || 0;
  if (!n) return '<p>No profile lists this yet. Send a brief anyway: we look for firms by hand when a brief has no match.</p>';
  const sc = Object.keys(SCALE).map((s) => `<tr><td>${SCALE[s]}</td><td>${shown(v.cs[k + '|' + s] || 0)}</td></tr>`).join('');
  const rg = v.regions.filter((r) => v.cr[k + '|' + r]).map((r) => `<tr><td>${r}</td><td>${shown(v.cr[k + '|' + r])}</td></tr>`).join('');
  return `<p class="mkc-big"><b>${shown(n)}</b> capability profiles list this step, out of ${v.total} on First Tonne.</p>` +
    `<div class="mkc-tabs"><div class="tablewrap"><table class="rtab"><thead><tr><th>Scale</th><th>Profiles</th></tr></thead><tbody>${sc}</tbody></table></div>` +
    (rg ? `<div class="tablewrap"><table class="rtab"><thead><tr><th>Where</th><th>Profiles</th></tr></thead><tbody>${rg}</tbody></table></div>` : '') + '</div>';
}

export async function fillCounts(body, env) {
  if (!env.APP || !body.includes('<!--mkc:')) return body;
  let v; try { v = await load(env); } catch (e) { return body; }
  return body
    .replace(/<!--mkc:num-->/g, () => String(v.total))
    .replace(/<!--mkc:total-->/g, () => `<b>${v.total}</b> capability profiles worldwide, and growing every week.`)
    .replace(/<!--mkc:n:([a-z0-9-]+)-->/g, (m, k) => (v.cap[k] ? `${shown(v.cap[k])} profiles` : ''))
    .replace(/<!--mkc:cap:([a-z0-9-]+)-->/g, (m, k) => table(v, k));
}
