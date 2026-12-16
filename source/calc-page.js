// /calc/: the same calculators the scale-up assistant runs, as plain forms. Nothing is sent anywhere.
import { TOOLS, runTool } from '/assets/js/calc.js?v=__V__';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LAB = (k) => k.replace(/_/g, ' ').replace(/\busd\b/g, 'USD').replace(/\bpct\b/g, '%').replace(/^./, (c) => c.toUpperCase());
const VAL = (v) => typeof v === 'number' ? v.toLocaleString('en-GB') : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v);
const root = document.getElementById('calcs');
const NAMES = { pioneer_cost_growth: 'Pioneer plant cost growth', pioneer_performance: 'Pioneer plant output after start-up', learning_curve: 'Cost of the nth plant',
  unit_economics: 'Unit economics (levelised cost)', scale_ratios: 'Vessel scale-up ratios', reaction_heat: 'Reaction heat screen',
  agitation_scaleup: 'Agitation scale-up', heat_removal: 'Heat removal versus heat release', kla_scaleup: 'Gas-liquid mass transfer (kLa)' };
const BLURB = { pioneer_cost_growth: 'How far a first-of-a-kind plant estimate may grow, from how much of it is new and how well the project is defined.',
  pioneer_performance: 'What share of design output a first-of-a-kind plant typically makes in the months after start-up.',
  learning_curve: 'What the second, fifth or tenth plant might cost once you have built and run the first.',
  unit_economics: 'Cost per tonne from capex, running costs and utilisation, with margin, payback and two stress tests.',
  scale_ratios: 'What changes for heat removal and mixing when a stirred vessel gets bigger.',
  reaction_heat: 'How hot an exothermic reaction could get if cooling fails, and the Stoessel criticality class.',
  agitation_scaleup: 'Impeller speed, tip speed, power and Reynolds number at the big scale under each common scale-up rule.',
  heat_removal: 'Whether the jacket can keep up with the reaction, the largest vessel it can cool and the shortest safe dosing time.',
  kla_scaleup: 'How gas transfer (oxygen, hydrogen) changes from the small vessel to the big one.' };
// estimate_score has its own page at /estimate/, because its answer is a scorecard, not a table.
root.innerHTML = TOOLS.filter((t) => t.name !== 'estimate_score').map((t) => {
  const P = t.input_schema.properties, req0 = new Set(t.input_schema.required);
  const fields = Object.entries(P).map(([k, s]) => {
    const ty = Array.isArray(s.type) ? s.type[0] : s.type, optional = Array.isArray(s.type);
    const lab = `<span>${esc(s.description)}${optional ? ' <i class="mute">(optional)</i>' : ''}</span>`;
    if (s.enum) return `<label class="cf">${lab}<select name="${k}">${s.enum.filter((x) => x !== null).map((e) => `<option>${esc(e)}</option>`).join('')}</select></label>`;
    if (ty === 'boolean') return `<label class="cf cb"><input type="checkbox" name="${k}"> ${lab}</label>`;
    return `<label class="cf">${lab}<input type="number" step="any" inputmode="decimal" name="${k}"${optional ? '' : ' required'}></label>`;
  }).join('');
  return `<details class="card calcbox" id="${t.name}"><summary><h2>${esc(NAMES[t.name] || t.name)}</h2><p class="small mute">${esc(BLURB[t.name] || '')}</p></summary>
<form data-tool="${t.name}">${fields}<button class="btn sm" type="submit">Calculate</button></form><div class="cout" aria-live="polite"></div></details>`;
}).join('');
root.querySelectorAll('form').forEach((f) => f.addEventListener('submit', (e) => {
  e.preventDefault();
  const t = TOOLS.find((x) => x.name === f.dataset.tool), inp = {};
  for (const [k, s] of Object.entries(t.input_schema.properties)) {
    const el = f.elements[k], ty = Array.isArray(s.type) ? s.type[0] : s.type;
    if (ty === 'boolean') inp[k] = el.checked; else if (s.enum) inp[k] = el.value; else if (el.value !== '') inp[k] = Number(el.value);
  }
  const box = f.nextElementSibling;
  try {
    const w = runTool(t.name, inp);
    box.innerHTML = `<table>${Object.entries(w.results).map(([k, v]) => `<tr><th>${esc(LAB(k))}</th><td>${esc(VAL(v))}</td></tr>`).join('')}</table>` +
      w.notes.map((n) => `<p class="small">${esc(n)}</p>`).join('') +
      `<p class="small mute">Method: ${/^https?:|^\//.test(w.source.url) ? `<a href="${esc(w.source.url)}">${esc(w.source.label)}</a>` : esc(w.source.label)}</p>`;
  } catch (err) { box.innerHTML = `<p class="small">${esc(err.message)}</p>`; }
}));
const h = location.hash.slice(1); if (h && document.getElementById(h)) document.getElementById(h).open = true;
