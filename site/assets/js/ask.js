/* The scale-up assistant on /ask/. Sends the question to the AI service, which searches the library and answers
   with numbered sources. Nothing is stored here except the last question in this tab (sessionStorage). */
(function () {
  function authH() { var h = { 'Content-Type': 'application/json' }, s = ''; try { s = localStorage.getItem('ft-sess') || ''; } catch (e) {} if (s) h.Authorization = 'Bearer ' + s; return h; }
  var SIGNIN = function () { return 'Please sign in to use this. It is free during the beta. <a href="/me/?next=' + encodeURIComponent(location.pathname + location.search) + '">Sign in free</a>'; };
  var F = document.getElementById('aform'); if (!F) return;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var ta = $('#aq'), count = $('#acount'), res = $('#ares'), out = $('#aout');
  var API = F.dataset.api, KEY = F.dataset.sitekey, BASE = (API || '').replace(/\/ask$/, '');
  var state = { role: '', job: '', context: null, prev: null, last: null }, DATA = null;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lib() { return DATA ? Promise.resolve(DATA) : fetch('/cases/data.json').then(function (r) { return r.json(); }).then(function (d) { DATA = d; return d; }); }

  /* seats and jobs */
  function setRole(r) {
    state.role = state.role === r ? '' : r;
    $$('.arole').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.role === state.role ? 'true' : 'false'); });
    $$('.ajob').forEach(function (b) { b.hidden = b.dataset.role !== state.role; b.setAttribute('aria-pressed', 'false'); });
    state.job = ''; ta.placeholder = ta.dataset.ph0;
  }
  ta.dataset.ph0 = ta.placeholder;
  $$('.arole').forEach(function (b) { b.addEventListener('click', function () { setRole(b.dataset.role); }); });
  $$('.ajob').forEach(function (b) {
    b.addEventListener('click', function () {
      var on = state.job !== b.dataset.job; state.job = on ? b.dataset.job : '';
      $$('.ajob').forEach(function (x) { x.setAttribute('aria-pressed', x === b && on ? 'true' : 'false'); });
      ta.placeholder = on ? b.dataset.ph : ta.dataset.ph0; ta.focus();
    });
  });
  ta.addEventListener('input', function () { count.textContent = ta.value.length.toLocaleString() + ' / 2,000'; });

  /* arriving from the home page box, a case page or a chapter */
  var p = new URLSearchParams(location.search);
  /* in the docked panel the page itself is the context, set as a data attribute by dock.js */
  if (F.dataset.ctxCase) state.context = { kind: 'case', slug: F.dataset.ctxCase };
  else if (F.dataset.ctxPage) state.context = { kind: 'page', url: F.dataset.ctxPage };
  else if (p.get('case')) state.context = { kind: 'case', slug: p.get('case') };
  else if (p.get('page')) state.context = { kind: 'page', url: p.get('page') };
  if (p.get('role')) setRole(p.get('role'));
  if (p.get('job')) { var jb = $('.ajob[data-job="' + p.get('job') + '"]'); if (jb) jb.click(); }
  var pre = p.get('q') || sessionStorage.getItem('ft-ask'); sessionStorage.removeItem('ft-ask');
  if (state.context) {
    var note = document.createElement('p'); note.className = 'small mute actx';
    note.textContent = F.dataset.dock ? 'It reads this page first, then searches the whole library.' : state.context.kind === 'case' ? 'Asking about this case: the assistant will read it first.' : 'Asking about the page you came from: the assistant will read it first.';
    if (!document.getElementById('ah1')) F.insertBefore(note, ta);
  }
  if (pre) { ta.value = pre; ta.dispatchEvent(new Event('input')); }

  /* bot check */
  var tsId = null, tsBlocked = false;
  function token() {
    // The check renders in the page and calls back when it passes. If it renders and never
    // calls back, which happens on some networks and in some browsers, nothing below ever
    // runs and no request is ever sent, so the page waits for ever. Hence the clock.
    return new Promise(function (resolve, reject) {
      if (!KEY) return resolve('');
      if (!window.turnstile) return reject(new Error('blocked'));
      var late = setTimeout(function () { reject(new Error('check')); }, 25000);
      var pass = function (t) { clearTimeout(late); resolve(t); var w = $('#atsw'); if (w) setTimeout(function () { w.classList.add('tsw-done'); }, 900); };
      var stop = function (e) { clearTimeout(late); reject(e); };
      try {
        if (tsId !== null) { window.turnstile.remove(tsId); tsId = null; } var tw = $('#atsw'); if (tw) tw.classList.remove('tsw-done');
        tsId = window.turnstile.render($('#atsw'), { sitekey: KEY, size: 'flexible', callback: pass, 'error-callback': function () { stop(new Error('check')); }, 'timeout-callback': function () { stop(new Error('check')); }, 'expired-callback': function () { stop(new Error('check')); } });
      } catch (e) { stop(e); }
    });
  }
  /* Some office, campus and government networks block challenges.cloudflare.com, so the bot-check script never
     arrives. Without this the visitor presses Ask, waits, and is told to try again at something that cannot
     succeed. Say what happened, and point at the parts of the site that need no check at all. */
  var BLOCKED = '<b>The bot check cannot load on this network.</b> The assistant uses Cloudflare Turnstile to keep '
    + 'automated traffic out, and some office, campus and government networks block it. Asking a question will not work '
    + 'from here, however many times you try. Everything else on the site does, with no check: the '
    + '<a href="/cases/">case library</a>, the <a href="/routes/">process routes</a>, the '
    + '<a href="/answers/">sourced answers</a>, the <a href="/calc/">calculators</a> and '
    + '<a href="/estimate/">scoring your own estimate</a>. On a phone off the office network, the assistant works normally.';
  function sayBlocked() {
    if (tsBlocked) return; tsBlocked = true;
    var btn = $('button[type=submit]', F); if (btn) btn.disabled = true;
    var w = $('#atsw');
    if (w) { w.className = 'tsw tsw-off'; w.innerHTML = '<p class="small mb0">' + BLOCKED + '</p>'; }
  }
  if (KEY) {
    var tsN = 0, tsT = setInterval(function () {
      if (window.turnstile) return clearInterval(tsT);
      if (++tsN < 16) return;  /* give the script 8 seconds on a slow connection */
      clearInterval(tsT); sayBlocked();
    }, 500);
  }

  /* rendering */
  function inline(t, srcs) {
    var by = {}; (srcs || []).forEach(function (s) { by[s.n] = s; });
    return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\(calc: ([^)]+)\)/g, '<span class="calctag" title="Calculated with a published equation">$1</span>').replace(/\(calc\)/g, '<span class="calctag" title="Calculated with a published equation">calc</span>').replace(/\[(\d+)\]/g, function (m, n) {
      var s = by[n]; return s ? '<a class="cite" href="' + esc(s.url) + '" title="' + esc(s.label) + '"' + (/^https?:/.test(s.url) ? ' rel="noopener"' : '') + '>' + n + '</a>' : '';
    });
  }
  function blocks(j) {
    var h = '', list = null;
    j.blocks.forEach(function (b) {
      var tag = b.kind === 'bullet' ? 'ul' : b.kind === 'step' ? 'ol' : null;
      if (list && list !== tag) { h += '</' + list + '>'; list = null; }
      if (tag && !list) { h += '<' + tag + '>'; list = tag; }
      if (tag) h += '<li>' + inline(b.text, j.sources) + '</li>';
      else if (b.kind === 'heading') h += '<h3>' + inline(b.text, j.sources) + '</h3>';
      else h += '<p>' + inline(b.text, j.sources) + '</p>';
    });
    if (list) h += '</' + list + '>';
    return h;
  }
  function next(j, d) {
    var L = d.labels, chs = (L.chapters || []), by = {}; d.cases.forEach(function (c) { by[c.slug] = c; });
    var items = [];
    j.cases.forEach(function (s) { if (by[s]) items.push('<li><span class="k">Case</span><a href="/cases/' + s + '/">' + esc(by[s].title) + '</a></li>'); });
    j.chapters.forEach(function (id) { var c = chs.filter(function (x) { return x.id === id; })[0]; if (c) items.push('<li><span class="k">' + esc(c.book) + '</span><a href="' + c.url + '">Ch ' + c.n + '. ' + esc(c.title) + '</a></li>'); });
    j.tools.forEach(function (t) { if (L.tool[t]) items.push('<li><span class="k">Tool</span><a href="' + L.tool[t][1] + '">' + esc(L.tool[t][0]) + '</a></li>'); });
    var co = j.course && (d.courses || []).filter(function (c) { return c.key === j.course.key; })[0];
    var h = items.length ? '<div class="card anext"><h2 class="side-h">Read and use next</h2><ul>' + items.join('') + '</ul></div>' : '';
    if (co) h += '<div class="card mcourse"><p class="kick">Go deeper</p><h3><a href="' + esc(co.url) + '">' + esc(co.name) + '</a></h3><p>' + esc(j.course.why || co.blurb) + '</p><a class="btn sm" href="' + esc(co.url) + '">See the course</a></div>';
    return h;
  }
  var NICE = { new_steps: 'Unproven steps', balances_pct: 'Balances from commercial plants', waste_rating: 'Waste difficulty (0-5)', solids: 'Handles solids',
    pct_new_equipment: 'New equipment, % of cost', impurities_rating: 'Impurity build-up (0-5)', linked_steps: 'Linked process steps', inclusiveness_pct: 'Estimate completeness, %',
    project_definition: 'Project definition (2 best, 8 worst)', design_stage: 'Design basis', estimate_usd_m: 'Estimate, USD m', stage: 'Stage', sector: 'Sector' };
  var NV = { rd: 'R&D design', commercial: 'commercial design' };
  var LAB = function (k) { if (NICE[k]) return NICE[k]; return LAB0(k); };
  var LAB0 = function (k) { return k.replace(/_/g, ' ').replace(/\busd\b/g, 'USD').replace(/\bpct\b/g, '%').replace(/ per t$/, ' per tonne').replace(/^./, function (c) { return c.toUpperCase(); }); };
  var VAL = function (v) { if (NV[v]) return NV[v]; return typeof v === 'number' ? v.toLocaleString('en-GB') : typeof v === 'boolean' ? (v ? 'yes' : 'no') : Array.isArray(v) ? v.join(', ') : v && typeof v === 'object' ? Object.keys(v).map(function (k) { return k + ' ' + v[k]; }).join(', ') : String(v); };
  var TAGS = [['saved-time', 'Saved me time'], ['needed-numbers', 'Needed more numbers'], ['missing-case', 'Missed a case or source'],
    ['too-general', 'Too general'], ['too-long', 'Too long'], ['something-wrong', 'Something looks wrong']];
  function fbBox() {
    return '<div class="afb" id="afb"><span class="small">Was this useful?</span> <button type="button" class="btn sm ghost" data-v="up" aria-label="Yes, useful">Yes</button> ' +
      '<button type="button" class="btn sm ghost" data-v="down" aria-label="No, not useful">No</button><div class="afbt" hidden><p class="small mute">Anything to add? Tap any that apply.</p>' +
      TAGS.map(function (t) { return '<button type="button" class="afbtag" aria-pressed="false" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
      '<label class="afbl" for="afbnote">What was missing, in your own words? Optional.</label>' +
      '<textarea id="afbnote" class="afbnote" rows="3" maxlength="1000" placeholder="The part it got wrong, or the thing you came for and did not get."></textarea>' +
      '<button type="button" class="btn sm" id="afbsend">Send</button></div><p class="small mute afbok" hidden>Thank you. This shapes what we add next.</p></div>';
  }
  function fbWire(j) {
    var box = document.getElementById('afb'); if (!box) return; var vote = '';
    var all = function (sel) { return Array.prototype.slice.call(box.querySelectorAll(sel)); };
    all('[data-v]').forEach(function (b) { b.addEventListener('click', function () {
      vote = b.dataset.v; all('[data-v]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); box.querySelector('.afbt').hidden = false; }); });
    all('.afbtag').forEach(function (b) { b.addEventListener('click', function () { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); }); });
    box.querySelector('#afbsend').addEventListener('click', function () {
      var tags = all('.afbtag[aria-pressed=true]').map(function (b) { return b.dataset.t; });
      fetch(API.replace(/\/ask$/, '/feedback'), { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vote: vote, rid: j.rid || null, note: (box.querySelector('#afbnote') || {}).value || '', page: location.pathname, job: state.job, role: state.role, tags: tags, calcs: (j.working || []).map(function (w) { return w.name; }).filter(Boolean) }) }).catch(function () {});
      box.querySelector('.afbt').hidden = true; all('[data-v]').forEach(function (x) { x.disabled = true; }); box.querySelector('.afbok').hidden = false;
    });
  }
  /* the briefing: verdict, numbers, cases, questions, red flags, then the full reasoning */
  var fmt = function (x, d) { return typeof x === 'number' ? x.toLocaleString('en-GB', { maximumFractionDigits: d == null ? 0 : d }) : String(x); };
  var money = function (m) { return m >= 1000 ? '$' + fmt(m / 1000, 1) + 'bn' : '$' + fmt(m, m < 10 ? 1 : 0) + 'm'; };
  // The headline figure for each calculator: value, what it means, a second line, and a 0-100 bar where it fits.
  function headline(w) {
    var r = w.results || {}, i = w.inputs || {};
    switch (w.name) {
      case 'pioneer_performance': return { v: fmt(r.expected_pct_of_design_capacity) + '%', what: 'of nameplate in months 7 to 12', bar: r.expected_pct_of_design_capacity };
      case 'pioneer_cost_growth': return r.implied_final_cost_usd_m != null
        ? { v: money(r.implied_final_cost_usd_m), what: 'likely cost of the plant', sub: '+' + fmt(r.implied_cost_growth_pct) + '% on the ' + money(i.estimate_usd_m) + ' estimate' }
        : { v: '+' + fmt(r.implied_cost_growth_pct) + '%', what: 'likely growth on the estimate', sub: 'estimate is ' + fmt(Math.round(r.estimate_to_actual_ratio * 100)) + '% of the likely final cost' };
      case 'learning_curve': return { v: money(r.nth_plant_cost_usd_m), what: 'cost of plant ' + fmt(i.plant_number), sub: fmt(r.saving_vs_first_pct) + '% below the first; progress ratio ' + fmt(r.progress_ratio_pct, 1) + '%' };
      case 'unit_economics': return { v: '$' + fmt(r.levelised_cost_usd_per_t) + '/t', what: 'levelised cost', sub: r.simple_payback_years != null ? 'payback ' + (typeof r.simple_payback_years === 'number' ? fmt(r.simple_payback_years, 1) + ' years' : r.simple_payback_years) : 'at 60% utilisation: $' + fmt(r.if_utilisation_60pct_usd_per_t) + '/t' };
      case 'scale_ratios': return { v: '×' + fmt(r.linear_factor, 1), what: 'linear scale-up factor', sub: 'jacket area per volume falls to ' + fmt(Math.round(r.area_per_volume_ratio_vs_small * 100)) + '% of the small vessel' };
      case 'reaction_heat': return r.criticality_class ? { v: 'Class ' + r.criticality_class, what: 'thermal criticality (Stoessel)', sub: 'MTSR ' + fmt(r.mtsr_c) + ' °C; adiabatic rise ' + fmt(r.adiabatic_temp_rise_k) + ' K' }
        : { v: fmt(r.adiabatic_temp_rise_k) + ' K', what: 'adiabatic temperature rise', sub: 'MTSR ' + fmt(r.mtsr_c) + ' °C' };
      case 'agitation_scaleup': return { v: fmt(r.large_speed_rpm) + ' rpm', what: 'impeller speed at the large scale', sub: 'tip speed ' + fmt(r.tip_speed_small_m_s, 1) + ' → ' + fmt(r.tip_speed_large_m_s, 1) + ' m/s; blend time ×' + fmt(r.mixing_time_factor, 1) };
      case 'heat_removal': return { v: (r.cooling_margin_pct >= 0 ? '+' : '') + fmt(r.cooling_margin_pct) + '%', what: 'cooling margin', sub: 'jacket ' + fmt(r.cooling_capacity_kw) + ' kW vs reaction ' + fmt(r.heat_release_kw) + ' kW' + (r.largest_volume_jacket_can_cool_m3 != null ? '; jacket can cool up to ' + fmt(r.largest_volume_jacket_can_cool_m3, 1) + ' m³' : '') };
      case 'kla_scaleup': return { v: fmt(r.kla_large_per_h) + ' /h', what: 'kLa at the large scale', sub: fmt(r.kla_small_per_h) + ' /h in the small vessel (×' + fmt(r.kla_ratio_large_to_small, 2) + ')' };
      case 'library_benchmark': return { v: fmt(r.reached_design_rate) + ' of ' + fmt(r.nameplate_known), what: 'similar cases reached design rate', sub: fmt(r.never) + ' never did; ' + fmt(r.cases) + ' cases in all' };
    }
    var k = Object.keys(r)[0]; return { v: VAL(r[k]), what: LAB(k) };
  }
  // Which calculator inputs came from the reader's own facts, and which the AI assumed.
  var FROM = { new_steps: 'unproven_steps', balances_pct: 'balances_pct', estimate_usd_m: 'capex_usd_m', solids: 'form' };
  function given(w, k, f) {
    if (w.name === 'library_benchmark') return true;
    var fk = FROM[k]; if (!f || !fk || f[fk] == null) return false;
    if (k === 'solids') return w.inputs[k] === (f.form === 'solids' || f.form === 'mixed');
    return +w.inputs[k] === +f[fk];
  }
  function splitInputs(w, f) {
    var g = [], a = [];
    Object.keys(w.inputs || {}).filter(function (k) { return w.inputs[k] !== null && w.inputs[k] !== '' && typeof w.inputs[k] !== 'object'; })
      .forEach(function (k) { (given(w, k, f) ? g : a).push(k); });
    return { g: g, a: a };
  }
  function numCard(w, others, idx, f) {
    var h = headline(w), src = w.source || {}, sp = splitInputs(w, f);
    var li = function (k) { return LAB(k) + ' <b>' + esc(VAL(w.inputs[k])) + '</b>'; };
    var inputs = (sp.g.length ? '<span class="ang">From you: ' + sp.g.map(li).join(' · ') + '.</span> ' : '') +
      (sp.a.length ? '<span class="ana">Assumed: ' + sp.a.map(li).join(' · ') + '.</span>' : '');
    var cmp = others.map(function (o) { var x = headline(o); return '<span>' + esc(o.label || 'Other run') + ': <b>' + esc(x.v) + '</b></span>'; }).join('');
    return '<div class="anum" data-i="' + idx + '"><p class="anl">' + esc(w.title) + (w.label ? ' · ' + esc(w.label) : '') + '</p>' +
      '<p class="anv">' + esc(h.v) + ' <small>' + esc(h.what) + '</small></p>' +
      (h.bar != null ? '<div class="anbar"><i style="width:' + Math.max(0, Math.min(100, h.bar)) + '%"></i></div>' : '') +
      (h.sub ? '<p class="ans">' + esc(h.sub) + '</p>' : '') + (cmp ? '<p class="ancmp">' + cmp + '</p>' : '') +
      '<p class="anin">' + inputs + ' ' + (w.name !== 'library_benchmark' ? '<button type="button" class="anedit" data-i="' + idx + '">Change them</button>' : '') +
      ' <span class="mute">Method: ' + (src.url ? '<a href="' + esc(src.url) + '"' + (/^https?:/.test(src.url) ? ' rel="noopener"' : '') + '>' + esc(src.label) + '</a>' : esc(src.label || '')) + '. A base rate, not a forecast.</span></p>' +
      '<p class="answ" hidden></p><div class="anform" hidden></div></div>';
  }
  function numbers(j) {
    var W = j.working || []; if (!W.length) return '';
    var seen = {}, cards = [], gates = [];
    W.forEach(function (w, i) {
      var key = w.name + '|' + (w.name === 'library_benchmark' ? JSON.stringify(w.inputs) : '');
      if (seen[key]) return; seen[key] = 1;
      if (w.name === 'library_benchmark' && !((w.results || {}).nameplate_known >= 3)) return; // too few cases to show as a figure
      var others = W.filter(function (o, k) { return k !== i && o.name === w.name && w.name !== 'library_benchmark'; });
      if (w.name === 'gate_readiness') { gates.push(gateCard(w)); return; }
      cards.push(numCard(w, others, i, j.facts || state.facts));
    });
    if (!cards.length && !gates.length) return '';
    var anyA = cards.length && W.some(function (w) { return w.name !== 'gate_readiness' && splitInputs(w, j.facts || state.facts).a.length; });
    return '<div class="ablk"><p class="kk">The numbers · calculated, not guessed</p>' + (cards.length ? '<div class="anums">' + cards.join('') + '</div>' : '') +
      (anyA ? '<div class="aassume"><p><b>Inputs marked <span class="ana">assumed</span> were filled in by the AI.</b> Check them first: they move the result more than anything else. To use your own numbers:</p>' +
        '<ul><li>Press <b>Change them</b> on a card to rerun that calculation with your inputs.</li>' +
        '<li>Add your <b>project facts</b> (stage, scale, unproven steps, cost estimate, solids or liquids) before you ask, and every calculation starts from them.</li>' +
        '<li>Or put the numbers in your question, such as &ldquo;3 of our 7 steps are new&rdquo; or &ldquo;our estimate is USD 120 m&rdquo;, and ask again.</li></ul></div>' : '') +
      gates.join('') + '</div>';
  }
  // Gate readiness: how many of the gate's deliverables the reader said are in place, and which open ones to close first.
  function gateCard(w) {
    var r = w.results || {}, i = w.inputs || {}, src = w.source || {}, gaps = (r.gaps_ranked || []).slice(0, 3);
    var tot = +r.deliverables_total || 0, inp = +r.in_place || 0, pct = tot ? Math.round(100 * inp / tot) : 0;
    var seat = SEATN[i.seat] || '';
    return '<div class="agate"><div class="agate-l"><p class="anl">Gate ' + esc(r.gate || i.gate || '') + (r.gate_title ? ' &middot; ' + esc(r.gate_title) : '') + '</p>' +
      '<p class="anv">' + inp + ' of ' + tot + ' <small>deliverables in place</small></p><div class="anbar"><i style="width:' + pct + '%"></i></div>' +
      '<p class="ans">What this gate asks of you' + (seat ? ' in the ' + esc(seat) + ' seat' : '') + '. Only what you told us counts as in place; nothing is assumed.</p>' +
      (src.url ? '<p class="ans"><a href="' + esc(src.url) + '">The full Gate ' + esc(r.gate || '') + ' scope for this seat</a></p>' : '') + '</div>' +
      (gaps.length ? '<div class="agate-r"><p class="anl">Close these first</p><ol>' + gaps.map(function (g) {
        var n = +g.cases_failed_this_way_at_this_gate || 0;
        return '<li><b>' + esc(g.deliverable) + '</b>' + (g.if_missing ? '<span>' + esc(g.if_missing) + '</span>' : '') +
          (n ? '<i>' + n + ' case' + (n > 1 ? 's' : '') + ' at this gate failed this way' + ((g.example_cases || []).length ? ': ' + g.example_cases.map(function (c) { return '<a href="/cases/' + esc(c.slug) + '/">' + esc(c.name) + '</a>'; }).join(', ') + (n > g.example_cases.length ? ' and ' + (n - g.example_cases.length) + ' more' : '') : '') + '</i>' : '') + '</li>';
      }).join('') + '</ol></div>' : '') + '</div>';
  }
  // For each card, find the assumed input that moves the result most across a plausible range, and say so.
  var RANGE = { pct_new_equipment: [10, 60], impurities_rating: [0, 4], linked_steps: [3, 10], inclusiveness_pct: [0, 100], project_definition: [3, 8],
    new_steps: [0, 4], balances_pct: [10, 80], waste_rating: [0, 4] };
  var KEYV = { pioneer_performance: 'expected_pct_of_design_capacity', pioneer_cost_growth: 'implied_final_cost_usd_m' };
  function swingWire(j) {
    var W = j.working || [], f = j.facts || state.facts;
    var cards = $$('.anum').filter(function (c) { var w = W[+c.dataset.i]; return w && KEYV[w.name]; }); if (!cards.length) return;
    (CALC ? Promise.resolve(CALC) : import('/assets/js/calc.js').then(function (m) { CALC = m; return m; })).then(function (C) {
      cards.forEach(function (card) {
        var w = W[+card.dataset.i], kv = KEYV[w.name], best = null;
        var val = function (r) { var x = r.results[kv]; return x == null && w.name === 'pioneer_cost_growth' ? r.results.implied_cost_growth_pct : x; };
        splitInputs(w, f).a.forEach(function (k) {
          if (!RANGE[k] || typeof w.inputs[k] !== 'number') return;
          try {
            var lo = {}, hi = {}; Object.keys(w.inputs).forEach(function (x) { lo[x] = hi[x] = w.inputs[x]; }); lo[k] = RANGE[k][0]; hi[k] = RANGE[k][1];
            var a = val(C.runTool(w.name, lo)), b = val(C.runTool(w.name, hi));
            if (typeof a === 'number' && typeof b === 'number' && (!best || Math.abs(b - a) > best.d)) best = { k: k, a: a, b: b, d: Math.abs(b - a) };
          } catch (e) { /* skip */ }
        });
        if (!best || best.d < 1) return;
        var show = function (x) { return w.name === 'pioneer_performance' ? fmt(x) + '%' : (w.inputs.estimate_usd_m != null ? money(x) : '+' + fmt(x) + '%'); };
        var lo2 = Math.min(best.a, best.b), hi2 = Math.max(best.a, best.b), el = $('.answ', card);
        el.innerHTML = '<b>Biggest swing:</b> ' + esc(LAB(best.k)) + ' (assumed ' + esc(VAL(w.inputs[best.k])) + '). Between ' + RANGE[best.k][0] + ' and ' + RANGE[best.k][1] +
          ' the result runs from <b>' + show(lo2) + '</b> to <b>' + show(hi2) + '</b>.';
        el.hidden = false;
      });
    }).catch(function () {});
  }
  // "Change them": the same calculator runs in the browser, so the reader can try their own inputs.
  var CALC = null;
  function editWire(j) {
    $$('.anedit').forEach(function (b) { b.addEventListener('click', function () {
      var w = j.working[+b.dataset.i], card = b.closest('.anum'), box = $('.anform', card);
      if (!box.hidden) { box.hidden = true; return; }
      (CALC ? Promise.resolve(CALC) : import('/assets/js/calc.js').then(function (m) { CALC = m; return m; })).then(function (C) {
        var t = C.TOOLS.filter(function (x) { return x.name === w.name; })[0]; if (!t) return;
        var P = t.input_schema.properties;
        box.innerHTML = Object.keys(P).map(function (k) {
          var p = P[k], ty = [].concat(p.type)[0], v = w.inputs[k];
          if (ty === 'boolean') return '<label class="cf cb"><input type="checkbox" name="' + k + '"' + (v ? ' checked' : '') + '> ' + esc(p.description || LAB(k)) + '</label>';
          if (p.enum) return '<label class="cf">' + esc(p.description || LAB(k)) + '<select name="' + k + '">' + p.enum.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></label>';
          return '<label class="cf">' + esc(p.description || LAB(k)) + '<input type="number" step="any" name="' + k + '" value="' + (v == null ? '' : esc(v)) + '"></label>';
        }).join('') + '<p class="small mute mb0">Figures update as you type. Nothing leaves your browser.</p>';
        box.hidden = false;
        var run = function () {
          var inp = {}; $$('input,select', box).forEach(function (el) {
            if (el.type === 'checkbox') inp[el.name] = el.checked; else if (el.tagName === 'SELECT') inp[el.name] = el.value; else if (el.value !== '') inp[el.name] = +el.value; });
          try { var r = C.runTool(w.name, inp), h = headline({ name: w.name, inputs: r.inputs, results: r.results });
            $('.anv', card).innerHTML = esc(h.v) + ' <small>' + esc(h.what) + '</small>'; var s = $('.ans', card); if (s && h.sub) s.textContent = h.sub;
            var bar = $('.anbar i', card); if (bar && h.bar != null) bar.style.width = Math.max(0, Math.min(100, h.bar)) + '%';
            card.classList.add('edited'); } catch (e) { /* incomplete input: keep the last result */ }
        };
        $$('input,select', box).forEach(function (el) { el.addEventListener('input', run); el.addEventListener('change', run); });
      });
    }); });
  }
  var NP = { reached: 'Reached', partly: 'Partly', never: 'Never', 'not-built': 'Not built' };
  var DOT = { scaled: 'g', setbacks: 'g', pivoted: 'a', absorbed: 'a', 'too-early': 'a', 'shut-down': 'r' };
  function caseTable(j, d) {
    var by = {}; d.cases.forEach(function (c) { by[c.slug] = c; });
    var rows = j.cases.filter(function (s) { return by[s]; }).map(function (s) {
      var c = by[s], m = c.metrics || {};
      var raised = m.capital_raised_usd_m != null ? money(m.capital_raised_usd_m) + ((m.min || []).indexOf('capital_raised_usd_m') > -1 ? '+' : '') : m.cost_final_usd_m != null ? money(m.cost_final_usd_m) + ' plant' : m.public_money === 'yes' ? 'Public money' : '–';
      return '<tr><td><span class="dot ' + (DOT[c.outcome] || 'a') + '"></span><a href="/cases/' + s + '/">' + esc(c.org || c.title) + '</a></td><td>' + esc(raised) + '</td><td>' + esc((NP[m.nameplate] ? NP[m.nameplate] + ' · ' : '') + (d.labels.outcome[c.outcome] || '')) + '</td></tr>';
    });
    if (!rows.length) return '';
    return '<div class="card acases"><p class="kk">Closest real cases</p><table><thead><tr><th>Case</th><th>Money</th><th>Design rate · outcome</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>' +
      (j.cases_pattern ? '<p class="small">' + inline(j.cases_pattern, j.sources) + '</p>' : '') + '</div>';
  }
  /* where the reader's project sits among the coded cases: a constellation, nearest cases closest to the centre */
  var GROUP = { batteries: 'e', 'solar-wind': 'e', hydrogen: 'e', nuclear: 'e', chemicals: 'c', fuels: 'c', materials: 'c', carbon: 'c', 'water-minerals': 'c',
    'heavy-industry': 'c', 'food-ag': 'c', synbio: 'l', pharma: 'l', medtech: 'l', semis: 't', mobility: 't' };
  var SORD = { lab: 0, 'pilot-decision': 1, pilot: 2, 'first-plant': 3, 'plant-two': 4 };
  function mode(a) { var c = {}, b = null; a.forEach(function (x) { if (x) { c[x] = (c[x] || 0) + 1; if (!b || c[x] > c[b]) b = x; } }); return b; }
  function profile(j, d) {
    var f = j.facts || state.facts || {}, by = {}; d.cases.forEach(function (c) { by[c.slug] = c; });
    var picked = (j.cases || []).map(function (s) { return by[s]; }).filter(Boolean);
    var fails = {}; picked.forEach(function (c) { c.failures.forEach(function (x) { if (x !== 'what-went-right') fails[x] = 1; }); });
    return { sector: f.sector || mode(picked.map(function (c) { return c.sector; })), stage: f.stage || mode(picked.map(function (c) { return c.stage; })), picked: j.cases || [], fails: fails };
  }
  function near(j, d) {
    var P = profile(j, d); if (!P.sector && !P.stage) return null;
    var list = d.cases.map(function (c) {
      var s = 0;
      if (P.sector) s += c.sector === P.sector ? 3 : (GROUP[c.sector] && GROUP[c.sector] === GROUP[P.sector] ? 1.2 : 0);
      if (P.stage) { var g = Math.abs((SORD[c.stage] == null ? 9 : SORD[c.stage]) - SORD[P.stage]); s += g === 0 ? 2 : g === 1 ? 1 : 0; }
      if (P.picked.indexOf(c.slug) >= 0) s += 1.5;
      c.failures.forEach(function (f) { if (P.fails[f]) s += 0.5; });
      return { c: c, s: s };
    }).sort(function (a, b) { return b.s - a.s; });
    return { P: P, list: list, top: list.slice(0, 12) };
  }
  var OUTK = { g: 'scaled or recovered', a: 'pivoted, absorbed or too early', r: 'shut down' };
  function nearSummary(N, d) {
    var n = { g: 0, a: 0, r: 0 }, fails = {};
    N.top.forEach(function (x) { n[DOT[x.c.outcome] || 'a']++; x.c.failures.forEach(function (f) { if (f !== 'what-went-right') fails[f] = (fails[f] || 0) + 1; }); });
    var fl = Object.keys(fails).sort(function (a, b) { return fails[b] - fails[a]; }).slice(0, 3).map(function (f) { return (d.labels.fail[f] || f).toLowerCase() + ' (' + fails[f] + ')'; });
    return { n: n, text: 'Of the 12 projects most like yours, ' + n.g + ' ' + OUTK.g + ', ' + n.a + ' ' + OUTK.a + ' and ' + n.r + ' ' + OUTK.r + '. What broke most often: ' + fl.join(', ') + '.' };
  }
  function constellation(j, d) {
    var N = near(j, d); if (!N) return '';
    var W = 560, C = W / 2, R = 250, smax = N.list[0].s || 1, sectors = Object.keys(d.labels.sector);
    var home = sectors.indexOf(N.P.sector); if (home < 0) home = 0;
    var bySec = {}; N.list.forEach(function (x, i) { (bySec[x.c.sector] = bySec[x.c.sector] || []).push(i); });
    var topSet = {}; N.top.forEach(function (x) { topSet[x.c.slug] = 1; });
    var dots = N.list.map(function (x, i) {
      var k = sectors.indexOf(x.c.sector), wedge = 2 * Math.PI / sectors.length, members = bySec[x.c.sector], m = members.indexOf(i);
      var a = -Math.PI / 2 + ((k - home + sectors.length) % sectors.length) * wedge + wedge * (0.2 + 0.6 * (m + 0.5) / members.length);
      var h = 0; for (var q = 0; q < x.c.slug.length; q++) h = (h * 31 + x.c.slug.charCodeAt(q)) % 997;
      var r = 40 + (R - 70) * Math.pow(1 - x.s / smax, 0.9) + (h % 40) - 12;
      var cx = C + r * Math.cos(a), cy = C + r * Math.sin(a), big = topSet[x.c.slug], col = DOT[x.c.outcome] || 'a';
      return '<a href="/cases/' + x.c.slug + '/"><circle class="cd ' + col + (big ? ' big' : '') + '" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (big ? 6.5 : 3.6) + '"><title>' +
        esc(x.c.title) + ' (' + esc(d.labels.outcome[x.c.outcome] || x.c.outcome) + ')</title></circle></a>';
    }).join('');
    var rings = [0.33, 0.66, 1].map(function (f, i) { return '<circle class="cr" cx="' + C + '" cy="' + C + '" r="' + (34 + (R - 34) * f) + '"/><text class="crt" x="' + (C + (34 + (R - 34) * f) * 0.72 + 4).toFixed(0) + '" y="' + (C + (34 + (R - 34) * f) * 0.70 + 4).toFixed(0) + '">' + ['Closest', 'Similar', 'Further'][i] + '</text>'; }).join('');
    var S = nearSummary(N, d), L = d.labels;
    var who = [N.P.sector ? L.sector[N.P.sector] : '', N.P.stage ? L.stage[N.P.stage] : ''].filter(Boolean).join(' · ');
    var names = N.top.slice(0, 6).map(function (x) { return '<li><span class="dot ' + (DOT[x.c.outcome] || 'a') + '"></span><a href="/cases/' + x.c.slug + '/">' + esc(x.c.title) + '</a></li>'; }).join('');
    return '<div class="ablk astars"><p class="kk">Where your project sits · among ' + d.cases.length + ' real cases</p><div class="astarg">' +
      '<svg viewBox="0 0 ' + W + ' ' + W + '" role="img" aria-label="Your project among the coded cases">' + rings + dots +
      '<circle class="you-glow" cx="' + C + '" cy="' + C + '" r="22"/><circle class="you" cx="' + C + '" cy="' + C + '" r="9"/><text class="yout" x="' + C + '" y="' + (C + 30) + '" text-anchor="middle">You</text></svg>' +
      '<div class="astart"><p class="astarw">' + esc(who) + '</p><p class="astars-n"><b class="r">' + S.n.r + '</b> of the 12 closest shut down</p><p>' + esc(S.text) + '</p>' +
      '<ul class="astarl">' + names + '</ul><p class="small mute mb0">Big dots are the 12 closest, matched on sector and stage. Green scaled, amber pivoted or absorbed, red shut down. Public records lean towards large and failed projects, so read this as a warning, not odds.</p></div></div></div>';
  }
  function premortemCard(j, d) {
    var P = j.premortem || []; if (!P.length) return '';
    var by = {}; d.cases.forEach(function (c) { by[c.slug] = c; });
    return '<div class="ablk apm"><p class="kk">Pre-mortem · ' + esc(j.premortem_title || 'How this most likely fails') + '</p>' +
      '<p class="small mute">Imagine it has gone wrong. This is the most likely story, built from the closest real cases, so you can stop it early.</p><ol class="apml">' +
      P.map(function (p) {
        return '<li><p class="apmw">' + esc(p.when) + (p.gate ? ' <span class="apmg">Gate ' + p.gate + '</span>' : '') + '</p><p class="apmt">' + inline(p.what, j.sources) +
          (p.case && by[p.case] ? ' <a class="apmc" href="/cases/' + p.case + '/">Like ' + esc(by[p.case].org || by[p.case].title) + '</a>' : '') + '</p>' +
          (p.check ? '<p class="apmk"><b>Caught by:</b> ' + inline(p.check, j.sources) + '</p>' : '') + '</li>';
      }).join('') + '</ol></div>';
  }
  var SEATN = { investor: 'Investor', board: 'Board or executive', 'cto-founder': 'Founder, CEO or CTO', engineer: 'Engineer', scientist: 'Scientist', policy: 'Policy or public funder' };
  var TECH = { engineer: 1, scientist: 1 };
  function scaleTable(j) {
    var T = j.scale_table || []; if (!T.length) return '';
    return '<div class="ablk ascale"><p class="kk">What changes at scale</p><div class="ascw"><table class="asct"><thead><tr><th>Variable</th><th>In the lab</th><th>At plant scale</th><th>The test that proves it</th></tr></thead><tbody>' +
      T.map(function (r) { return '<tr><td><b>' + esc(r.variable) + '</b></td><td>' + inline(r.lab, j.sources) + '</td><td>' + inline(r.at_scale, j.sources) + '</td><td>' + inline(r.test, j.sources) + '</td></tr>'; }).join('') +
      '</tbody></table></div></div>';
  }
  function routeTable(j) {
    var T = j.route_table || []; if (!T.length) return '';
    return '<div class="ablk ascale"><p class="kk">Routes compared</p><div class="ascw"><table class="asct"><thead><tr><th>Route</th><th>Maturity</th><th>Start-up screen</th><th>Strength</th><th>Watch-out</th><th>First test</th></tr></thead><tbody>' +
      T.map(function (r) { return '<tr><td><b>' + esc(r.route) + '</b></td><td>' + esc(r.maturity) + '</td><td>' + inline(r.screen, j.sources) + '</td><td>' + inline(r.strength, j.sources) + '</td><td>' + inline(r.watch_out, j.sources) + '</td><td>' + inline(r.first_test, j.sources) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="small mute">The start-up screen is RAND&rsquo;s average output in the second six months for pioneer plants like those it studied, not a chance of success. <a href="/routes/">Compare the process routes</a>.</p></div>';
  }
  var MAT = {established:'Well-established process',emerging:'Emerging process',novel:'New to the world'};
  function verdictCard(j) {
    var v = j.verdict || {}; if (!v.headline) return '';
    var opts = v.options && v.options.length > 1 ? '<div class="avopts">' + v.options.map(function (o) { return '<span' + (o === v.chosen ? ' class="on"' : '') + '>' + esc(o) + '</span>'; }).join('') + '</div>' : '';
    return '<div class="averd"><p class="kk">Bottom line</p><div class="avh"><h3>' + esc(v.headline) + '</h3><span class="avcs">' + (MAT[v.maturity] ? '<span class="avm ' + esc(v.maturity) + '">' + MAT[v.maturity] + '</span>' : '') + '<span class="avc ' + esc(v.confidence) + '" title="How sure the engine is of this call, judged on all the evidence">Confidence in this call: ' + esc(v.confidence) + '</span></span></div>' + opts +
      (v.summary ? '<p class="avs">' + inline(v.summary, j.sources) + '</p>' : '') +
      (v.reasons.length ? '<ol class="avr">' + v.reasons.map(function (r) { return '<li>' + inline(r, j.sources) + '</li>'; }).join('') + '</ol>' : '') + '</div>';
  }
  function listCard(cls, title, items, j, tag) {
    if (!items || !items.length) return '';
    return '<div class="ablk ' + cls + '"><p class="kk">' + esc(title) + '</p><' + tag + '>' + items.map(function (t) { return '<li>' + inline(t, j.sources) + '</li>'; }).join('') + '</' + tag + '></div>';
  }
  function factsLine(j) {
    var f = j.facts || state.facts, d = DATA; if (!f || !d) return '';
    var L = d.labels, bits = [];
    if (f.sector) bits.push(L.sector[f.sector]); if (f.stage) bits.push(L.stage[f.stage]); if (f.form) bits.push(FORM[f.form]);
    if (f.unproven_steps != null) bits.push(f.unproven_steps + ' unproven step' + (f.unproven_steps === 1 ? '' : 's'));
    if (f.balances_pct != null) bits.push('~' + f.balances_pct + '% balances from commercial plants'); if (f.capex_usd_m != null) bits.push(money(f.capex_usd_m) + ' estimate');
    return '<p class="afacts">' + (j.shared ? 'Project facts: ' : 'Using your facts: ') + bits.map(function (b) { return '<span>' + esc(b) + '</span>'; }).join('') + '</p>';
  }
  var KINDS = [['book', 'book section', 'book sections'], ['report', 'government report page', 'government report pages'], ['evidence', 'outside study', 'outside studies'],
    ['case', 'case', 'cases'], ['gate', 'gate checklist', 'gate checklists'], ['bench', 'case benchmark', 'case benchmarks'], ['web', 'page read on the web', 'pages read on the web']];
  function footprint(j) {
    var c = {}; j.sources.forEach(function (s) { c[s.kind] = (c[s.kind] || 0) + 1; });
    var calcs = shown(j).length, bits = KINDS.filter(function (k) { return c[k[0]]; }).map(function (k) { return c[k[0]] + ' ' + (c[k[0]] === 1 ? k[1] : k[2]); });
    if (calcs) bits.push(calcs + ' calculation' + (calcs === 1 ? '' : 's'));
    return bits.length ? '<p class="afoot"><b>Drawn from ' + j.sources.length + (j.sources.length === 1 ? ' source' : ' sources') + '</b>' + bits.map(function (b) { return '<span>' + esc(b) + '</span>'; }).join('') + '</p>' : '';
  }
  // The model chooses which cards to show and in what order; anything it leaves out, or cannot fill, is dropped.
  function cards(j, d) {
    var make = {
      verdict: function () { return verdictCard(j); },
      routes: function () { return routeTable(j); },
      scale: function () { return scaleTable(j); },
      numbers: function () { return numbers(j); },
      charts: function () { return charts(j); },
      premortem: function () { return premortemCard(j, d); },
      constellation: function () { return constellation(j, d); },
      questions: function () { return listCard('aq5', j.questions_title || 'Questions to ask', j.questions, j, 'ol'); },
      flags: function () { return listCard('aflags', 'Red flags to watch for', j.red_flags, j, 'ul'); }
    };
    var order = (j.layout || []).filter(function (k) { return make[k]; });
    if (!order.length) order = TECH[j.seat] ? ['verdict', 'routes', 'scale', 'charts', 'numbers', 'premortem', 'constellation', 'questions', 'flags']
      : ['verdict', 'routes', 'charts', 'numbers', 'constellation', 'premortem', 'questions', 'flags'];
    var html = '', pair = [];
    order.forEach(function (k) {
      var h = make[k]();
      if (!h) return;
      if (k === 'questions' || k === 'flags') { pair.push(h); return; }
      html += h;
    });
    return html + (pair.length > 1 ? '<div class="apair">' + pair.join('') + '</div>' : pair.join(''));
  }

  // Charts are drawn from values the model took from a calculator, gate_readiness or the coded cases.
  function charts(j) {
    var C = (j.charts || []).filter(function (c) { return c && c.title && (c.series || []).length > 1; });
    if (!C.length) return '';
    return C.map(function (c) {
      var vals = c.series.map(function (r) { return Math.max(r.value || 0, r.high || 0); });
      var max = Math.max.apply(null, vals) || 1;
      var rows = c.series.map(function (r) {
        var w = Math.max((r.value / max) * 100, 0.5);
        var band = c.kind === 'range' && r.low !== null && r.high !== null && r.high > r.low
          ? '<span class="acb" style="left:' + ((r.low / max) * 100) + '%;width:' + (((r.high - r.low) / max) * 100) + '%"></span>' : '';
        return '<div class="acr' + (r.mine ? ' mine' : '') + '"><span class="acl">' + esc(r.label) + '</span>' +
          '<span class="act">' + band + '<span class="acf" style="width:' + w + '%"></span></span>' +
          '<span class="acv">' + esc(String(r.value)) + (c.unit ? '<span class="acu">' + esc(c.unit) + '</span>' : '') + '</span></div>';
      }).join('');
      return '<div class="ablk achart"><p class="kk">' + esc(c.title) + '</p><div class="acw">' + rows + '</div>' +
        (c.note ? '<p class="small mute">' + esc(String(c.note).replace(/\b([a-z]+(?:_[a-z]+)+)\b/g, function (m) { return m === 'pioneer_performance' ? 'RAND pioneer plant screen' : m.replace(/_/g, ' '); })) + '</p>' : '') + '</div>';
    }).join('');
  }

  function show(j, d) {
    state.last = j; state.share = null;
    var sh = !!j.shared;
    if (!sh && !j._hist) saveHist(j);
    // Web sources are marked: they were read on the day, not coded and checked into the library.
    var anyWeb = j.sources.some(function (s) { return s.kind === 'web'; });
    var srcs = j.sources.length ? '<div class="asrc"><h2 class="side-h">Sources</h2><ol>' + j.sources.map(function (s) {
      var tag = s.kind === 'web' ? '<span class="asw">' + esc(s.host || 'web') + (s.date ? ' \u00b7 ' + esc(s.date) : '') + '</span>' : '';
      return '<li value="' + s.n + '"><a href="' + esc(s.url) + '"' + (/^https?:/.test(s.url) ? ' rel="noopener"' : '') + '>' + esc(s.label) + '</a>' + tag + '</li>'; }).join('') + '</ol>' +
      (anyWeb ? '<p class="note">Sources marked with a site name were read on the web while answering, not coded into the library. Check them yourself.</p>' : '') + '</div>' : '';
    var FU = (j.follow_ups || []).map(function (f) { return typeof f === 'string' ? { question: f, why: '' } : f; }).filter(function (f) { return f && f.question; });
    var fu = FU.length ? '<div class="afu"><h2 class="side-h">Ask next</h2>' + FU.map(function (f) {
      return '<button type="button" class="afq" data-q="' + esc(f.question) + '">' + esc(f.question) + (f.why ? '<span class="afw">' + esc(f.why) + '</span>' : '') + '</button>'; }).join('') + '</div>' : '';
    var detail = j.blocks.length ? '<details class="adetail"><summary>Read the full reasoning</summary>' + blocks(j) + '</details>' : '';
    var top = sh ? '<p class="ashared">A briefing shared from First Tonne, the free scale-up decision engine. <a href="#aform" class="aown">Ask your own question</a></p>' : '';
    var asked = sh && j.q ? '<p class="aasked"><span class="k">Question</span>' + esc(j.q) + '</p>' : '';
    out.innerHTML = top + '<div class="agrid"><article class="aans" id="aans"><p class="kick">' + (sh ? 'Shared briefing' : 'Briefing') + '</p><h2>' + esc(j.title) + '</h2>' + asked + footprint(j) + (j.saved ? '<p class="small mute asaved">Saved briefing: the same question, facts and seat were answered on ' + esc(j.saved) + ', so it is shown again at no cost and does not use your allowance. Add a fact or change the wording for a fresh one.</p>' : '') + factsLine(j) +
      (j.seat && SEATN[j.seat] ? '<p class="aseat">Written for: <b>' + SEATN[j.seat] + '</b>' + (state.role || sh ? '' : ' <span class="mute">(from your question; pick a seat above to change it)</span>') + '</p>' : '') +
      cards(j, d) + nextCard(j) +
      detail +
      '<div class="aact"><button type="button" class="btn sm" id="aword">Download board paper</button>' + (j.sig && BASE ? '<button type="button" class="btn sm ghost" id="ashare">Share link</button>' : '') + '<button type="button" class="btn sm ghost" id="acopy">Copy</button></div>' +
      (sh ? '' : '<div id="amk"></div>') + (j.sig && BASE ? shareBox() : '') + (sh ? '<p class="ashared">Want one for your own project? <a href="#aform" class="aown">Ask your own question</a>. It is free.</p>' : fbBox()) + srcs + '<p class="note">Written by an AI model from the sources listed, with published calculators. It can be wrong: check the sources before relying on it. This is not advice.</p></article>' +
      '<aside class="aside">' + caseTable(j, d) + next(j, d) + fu + '</aside></div>';
    if (!sh && window.FTACC) { var sv = document.createElement('div'); $('.aact').parentNode.insertBefore(sv, $('.aact').nextSibling);
      window.FTACC.offer(sv, function () { return { title: j.title, headline: (j.verdict || {}).headline || '', kind: 'briefing', q: state.q || '', link: state.share ? '/b/' + state.share.id : '', facts: j.facts || state.facts || null }; }); }
    if (!sh) { mkWire(j); nextWire(j); }
    if (!sh) fbWire(j); editWire(j); swingWire(j); $('#acopy').addEventListener('click', copy); $('#aword').addEventListener('click', word);
    if ($('#ashare')) shareWire(j);
    $$('.aown').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); F.scrollIntoView({ behavior: 'smooth' }); ta.focus(); }); });
    $$('.afq').forEach(function (b) { b.addEventListener('click', function () { state.prev = { q: state.q, title: j.title }; ta.value = b.getAttribute('data-q') || b.textContent; ta.dispatchEvent(new Event('input')); F.scrollIntoView({ behavior: 'smooth' }); ta.focus(); }); });
    res.hidden = false; if (!sh) res.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }


  /* Your briefings: the last six are kept in this browser (localStorage) so they can be reopened on /ask/
     without asking again. Nothing here leaves the device. */
  var HK = 'ft-hist';
  function hist() { try { return JSON.parse(localStorage.getItem(HK) || '[]'); } catch (e) { return []; } }
  function saveHist(j) {
    var h = hist().filter(function (x) { return x.title !== j.title; });
    h.unshift({ t: Date.now(), q: state.q || '', title: j.title, head: (j.verdict || {}).headline || '', j: j });
    h = h.slice(0, 6);
    while (h.length) { try { localStorage.setItem(HK, JSON.stringify(h)); break; } catch (e) { h.pop(); } }
    drawHist();
  }
  function drawHist() {
    var box = $('#ahist'), ol = $('#ahl'); if (!box || !ol) return;
    var h = hist(); box.hidden = !h.length; var how = $('#ahow'); if (how) how.hidden = !!h.length && !!$('#ahist');
    ol.innerHTML = h.map(function (x, i) {
      var d = new Date(x.t), when = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
      return '<li><button type="button" class="ahi" data-i="' + i + '"><b>' + esc(x.title) + '</b>' + (x.head ? '<span>' + esc(x.head) + '</span>' : '') + '<i>' + esc(when) + '</i></button></li>';
    }).join('');
    $$('.ahi', ol).forEach(function (b) { b.addEventListener('click', function () {
      var x = hist()[+b.dataset.i]; if (!x) return; x.j._hist = true; state.q = x.q;
      if (x.q) { ta.value = x.q; ta.dispatchEvent(new Event('input')); }
      lib().then(function (d) { show(x.j, d); });
    }); });
  }
  var clr = $('#ahclr'); if (clr) clr.addEventListener('click', function () { localStorage.removeItem(HK); drawHist(); var how = $('#ahow'); if (how) how.hidden = false; });
  drawHist();
  /* a question about a case or a page: say so in the heading */
  if (state.context && $('#ah1')) {
    if (state.context.kind === 'case') lib().then(function (d) { var c = d.cases.filter(function (x) { return x.slug === state.context.slug; })[0];
      if (c) { $('#ah1').innerHTML = 'Ask about <em>' + esc(c.title.split(':')[0]) + '</em>'; $('#alede').textContent = 'The assistant reads this case first, then the rest of the library.'; } }).catch(function () {});
    else { $('#ah1').innerHTML = 'Ask about <em>this page</em>'; $('#alede').textContent = 'The assistant reads the page you came from first, then the rest of the library.'; }
  }
  /* opt-in share links: the briefing is stored by the service; the question only if the reader ticks the box */
  function shareBox() {
    return '<div class="ashare" id="asharebox" hidden><p class="mb0"><b>Share this briefing with a link.</b> Anyone with the link can read it. It shows no name. ' +
      'You can stop sharing at any time, and links end after a year.</p>' +
      '<label class="small"><input type="checkbox" id="ashq"> Include my question</label>' +
      '<div class="aact" style="margin:4px 0 0"><button type="button" class="btn sm" id="ashgo">Create link</button></div><div id="ashout"></div></div>';
  }
  var MINE = function () { try { return JSON.parse(localStorage.getItem('ft-shares') || '{}'); } catch (e) { return {}; } };
  function shareWire(j) {
    var box = $('#asharebox'), o = $('#ashout');
    $('#ashare').addEventListener('click', function () {
      box.hidden = false; box.scrollIntoView({ behavior: 'smooth', block: 'center' }); box.classList.add('flash');
      setTimeout(function () { box.classList.remove('flash'); }, 1200); var g = $('#ashgo'); if (g && g.style.display !== 'none') g.focus({ preventScroll: true }); });
    $('#ashgo').addEventListener('click', function () {
      var go = $('#ashgo'); go.disabled = true; o.innerHTML = '<p class="small mute mb0">Creating the link…</p>';
      var a = {}; Object.keys(j).forEach(function (k) { if (k !== 'sig' && k !== 'qsig') a[k] = j[k]; });
      var body = { answer: a, sig: j.sig }; if ($('#ashq').checked) { body.q = state.q; body.qsig = j.qsig; }
      fetch(BASE + '/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (x) { return { ok: r.ok, x: x }; }); })
        .then(function (r) {
          if (!r.ok) throw new Error(r.x && r.x.message || 'The link could not be made.');
          var url = location.origin + '/b/' + r.x.id; state.share = { id: r.x.id, url: url };
          var m = MINE(); m[r.x.id] = r.x.key; localStorage.setItem('ft-shares', JSON.stringify(m));
          $('#ashq').disabled = true; go.style.display = 'none';
          o.innerHTML = '<div class="ashl"><input type="text" readonly value="' + esc(url) + '" aria-label="Share link"><button type="button" class="btn sm" id="ashcp">Copy link</button></div>' +
            '<p class="small mb0"><a href="https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url) + '" rel="noopener" target="_blank">Share on LinkedIn</a> · <a href="mailto:?subject=' + encodeURIComponent(j.title) + '&body=' + encodeURIComponent(url) + '">Email it</a> · <button type="button" class="linkbtn" id="ashstop">Stop sharing</button></p>';
          $('#ashcp').addEventListener('click', function () { var b = $('#ashcp'); navigator.clipboard.writeText(url).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 1500); }); });
          $('#ashstop').addEventListener('click', function () { stopShare(r.x.id, function () { state.share = null; o.innerHTML = '<p class="small mb0">Sharing stopped. The link no longer works.</p>'; }); });
        }).catch(function (e) { go.disabled = false; o.innerHTML = '<p class="small mb0">' + esc(e.message) + '</p>'; });
    });
  }
  function stopShare(id, done) {
    var m = MINE(); if (!m[id]) return done();
    fetch(BASE + '/unshare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, key: m[id] }) })
      .then(function () { delete m[id]; localStorage.setItem('ft-shares', JSON.stringify(m)); done(); }).catch(function () {});
  }
  function shown(j) { return (j.working || []).filter(function (w) { return w.name !== 'library_benchmark' || (w.results || {}).nameplate_known >= 3; }); }
  function plain(j) {
    var v = j.verdict || {}, t = j.title + '\n\nBOTTOM LINE: ' + v.headline + ' (' + (MAT[v.maturity] ? MAT[v.maturity] + '; ' : '') + 'confidence in this call: ' + v.confidence + ')\n' + (v.summary || '') + '\n';
    (v.reasons || []).forEach(function (r, i) { t += (i + 1) + '. ' + r.replace(/\*\*/g, '') + '\n'; });
    if (shown(j).length) t += '\nTHE NUMBERS\n' + shown(j).map(function (w) { var h = headline(w); return '- ' + w.title + (w.label ? ' (' + w.label + ')' : '') + ': ' + h.v + ' ' + h.what + (h.sub ? '; ' + h.sub : '') + ' [method: ' + (w.source || {}).label + ']'; }).join('\n') + '\n';
    var NS = near(j, DATA); if (NS) t += '\nWHERE YOUR PROJECT SITS\n' + nearSummary(NS, DATA).text + '\n';
    if ((j.premortem || []).length) t += '\nPRE-MORTEM: ' + (j.premortem_title || '').toUpperCase() + '\n' + j.premortem.map(function (p, i) { return (i + 1) + '. ' + p.when + ': ' + p.what + (p.check ? ' Caught by: ' + p.check : '') + (p.gate ? ' (Gate ' + p.gate + ')' : ''); }).join('\n') + '\n';
    if (j.questions.length) t += '\n' + j.questions_title.toUpperCase() + '\n' + j.questions.map(function (q, i) { return (i + 1) + '. ' + q; }).join('\n') + '\n';
    if ((j.next_steps || []).length) t += '\nDE-RISK AND ACCELERATE: NEXT STEPS\n' + j.next_steps.map(function (x) { return '- ' + ((NXK[x.partner] || {}).n || '') + ': ' + x.action + (x.derisks ? ' De-risks: ' + x.derisks : ''); }).join('\n') + '\n';
    if (j.red_flags.length) t += '\nRED FLAGS\n' + j.red_flags.map(function (q) { return '- ' + q; }).join('\n') + '\n';
    t += '\nTHE FULL REASONING\n';
    j.blocks.forEach(function (b) { t += (b.kind === 'heading' ? '\n' + b.text.toUpperCase() : b.kind === 'para' ? b.text : '- ' + b.text) + '\n'; });
    t += '\nSources\n' + j.sources.map(function (s) { return '[' + s.n + '] ' + s.label + ' ' + (/^https?:/.test(s.url) ? s.url : location.origin + s.url); }).join('\n');
    if (state.share) t += '\n\nRead it online: ' + state.share.url;
    return t + '\n\nFrom the First Tonne scale-up decision engine at ' + location.origin + '/ask/ (AI-written; check the sources).';
  }
  function copy() {
    var b = $('#acopy'); navigator.clipboard.writeText(plain(state.last)).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); });
  }
  // "Draft a brief for this step": when the briefing is about making something, offer to turn it into a
  // manufacturing brief, with the count of contract manufacturer profiles that can do the work.
  // "De-risk and accelerate your scale-up": the engine's partner moves, each tied to a risk in the briefing,
  // each with a brief prefilled for that kind of partner. Advice first; the brief is the means, not the pitch.
  var NXK = { 'contract-manufacturer': { n: 'Contract manufacturer', w: 'trial runs on real equipment', scope: ['production'], trial: true, b: 'Brief contract manufacturers to run this trial' },
    'process-development': { n: 'Process development house', w: 'develop and prove the step', scope: ['process-development'], caps: ['process-development'], b: 'Brief process development houses on this step' },
    'analytical-lab': { n: 'Analytical lab', w: 'methods, impurities, characterisation', scope: ['analytical-testing'], caps: ['analytical-qc'], b: 'Brief analytical labs to test this' },
    'pilot-plant': { n: 'Pilot or scale-up facility', w: 'run the unit operation at scale', scope: ['process-development'], trial: true, b: 'Brief pilot facilities to run this step' } };
  function nextCard(j) {
    var N = (j.next_steps || []).filter(function (x) { return NXK[x.partner]; }); if (!N.length) return '';
    return '<div class="ablk anext"><p class="kk">Recommended next steps</p><h3 class="anext-h">De-risk and <em>accelerate</em> your scale-up</h3>' +
      '<p class="small mute">Outside partners who can take on the risks above. Brief them from here in a few clicks, without your name, and choose who to talk to.</p><ol class="anxl">' +
      N.map(function (x, i) { var k = NXK[x.partner];
        return '<li><p class="anx-p"><span class="anx-t">' + k.n + '</span><span class="anx-c" data-i="' + i + '"></span></p>' +
          '<p class="anx-a">' + inline(x.action, j.sources) + '</p>' +
          (x.derisks ? '<p class="anx-r"><b>De-risks:</b> ' + inline(x.derisks, j.sources) + '</p>' : '') +
          (x.speeds ? '<p class="anx-r"><b>Speeds up:</b> ' + inline(x.speeds, j.sources) + '</p>' : '') +
          (j.shared ? '' : '<button type="button" class="btn sm ghost anx-go" data-i="' + i + '">' + k.b + '</button>' +
            '<p class="anx-n">Becomes a short outsourcing brief, filled in from this briefing. About two minutes, free. Partners see it without your name; you choose who to talk to.</p>') + '</li>';
      }).join('') + '</ol></div>';
  }
  function nextWire(j) {
    var B = window.FTBRIEF, N = (j.next_steps || []).filter(function (x) { return NXK[x.partner]; }); if (!B || !N.length) return;
    var f = j.facts || state.facts || {}, sector = B.sector(f.sector || ''), scale = B.scale(f.stage || ''), base = B.caps((state.q || '') + ' ' + j.title);
    var capsOf = function (x) { var k = NXK[x.partner], c = (k.caps || []).slice(); B.caps(x.action + ' ' + (state.q || '') + ' ' + j.title).concat(base).forEach(function (y) { if (c.length < 3 && c.indexOf(y) < 0) c.push(y); }); return c; };
    $$('.anx-go').forEach(function (b) { b.addEventListener('click', function () { var x = N[+b.dataset.i], k = NXK[x.partner];
      B.go({ product: state.q || j.title, notes: 'From a First Tonne briefing (' + (j.verdict || {}).headline + '). Next step: ' + plainText(x.action) + (x.derisks ? ' This de-risks: ' + plainText(x.derisks) : ''),
        steps: capsOf(x), sector: sector, scale: scale, title: j.title, from: 'briefing', scope: k.scope, trial: !!k.trial, partner: x.partner === 'contract-manufacturer' ? 'manufacturer' : x.partner }); }); });
    B.counts(function (v) { if (!v) return; $$('.anx-c').forEach(function (el) { var n = B.best(v, capsOf(N[+el.dataset.i]));
      if (n >= 3) el.textContent = n + ' profiles on First Tonne'; }); });
  }
  function plainText(t) { return String(t || '').replace(/\s*\[\d+\]/g, '').replace(/\*\*/g, ''); }
  function mkWire(j) {
    var box = $('#amk'), B = window.FTBRIEF; if (!box || !B || (j.next_steps || []).length) return;
    var f = j.facts || state.facts || {}, text = (state.q || '') + ' ' + j.title, caps = B.caps(text);
    var sector = B.sector(f.sector || ''), scale = B.scale(f.stage || '');
    if (!caps.length) return;
    B.counts(function (v) {
      var n = v ? B.best(v, caps) : 0, lab = v && v.labels ? (v.labels.capabilities[caps[0]] || '') : '';
      box.innerHTML = '<div class="amk"><p class="kick">Need a partner to make it?</p><p>' + (n ? '<b>' + n + ' contract manufacturer profiles</b> on First Tonne list ' + esc(lab.split(' (')[0].split(':')[0].toLowerCase()) + '. ' : '') +
        'Turn this briefing into a manufacturing brief in two minutes. Manufacturers see it without your name; you choose whom to meet.</p>' +
        '<button type="button" class="btn sm btn-brief" id="amkgo">Draft a brief for this step</button></div>';
      $('#amkgo').addEventListener('click', function () { B.go({ product: state.q || j.title, notes: (j.verdict || {}).headline ? 'From a First Tonne briefing: ' + j.verdict.headline : '', steps: caps, sector: sector, scale: scale, title: j.title, from: 'briefing' }); });
    });
  }

  // A one-page board paper (Word opens it): decision, numbers, cases, questions, red flags and sources.
  function word() {
    var j = state.last, v = j.verdict || {}, d = DATA, by = {}; d.cases.forEach(function (c) { by[c.slug] = c; });
    var abs = function (u) { return /^https?:/.test(u) ? u : location.origin + u; };
    var cite = function (t) { var by2 = {}; j.sources.forEach(function (s) { by2[s.n] = s; });
      return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\(calc: ([^)]+)\)/g, '<i>($1)</i>').replace(/\[(\d+)\]/g, function (m, n) { return by2[n] ? '<sup>[' + n + ']</sup>' : ''; }); };
    var today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    var nums = shown(j).map(function (w) { var h = headline(w); return '<tr><td>' + esc(w.title) + (w.label ? '<br><i>' + esc(w.label) + '</i>' : '') + '</td><td><b>' + esc(h.v) + '</b> ' + esc(h.what) + (h.sub ? '<br>' + esc(h.sub) : '') + '</td><td>' +
      (function () { var sp = splitInputs(w, j.facts || state.facts), li = function (k) { return esc(LAB(k) + ' ' + VAL(w.inputs[k])); };
        return (sp.g.length ? 'From you: ' + sp.g.map(li).join('; ') + '. ' : '') + (sp.a.length ? '<i>Assumed: ' + sp.a.map(li).join('; ') + '.</i>' : ''); })() + '</td></tr>'; }).join('');
    var cases = j.cases.filter(function (s) { return by[s]; }).map(function (s) { var c = by[s], m = c.metrics || {}; return '<tr><td><a href="' + location.origin + '/cases/' + s + '/">' + esc(c.title) + '</a></td><td>' + esc((NP[m.nameplate] ? NP[m.nameplate] + '; ' : '') + (d.labels.outcome[c.outcome] || '')) + '</td></tr>'; }).join('');
    var doc = '<html><head><meta charset="utf-8"><title>' + esc(j.title) + '</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:10.5pt;line-height:1.35}h1{font-size:17pt;margin:0 0 2pt}h2{font-size:12pt;margin:12pt 0 4pt;color:#0A6F80;text-transform:uppercase;letter-spacing:.5pt}' +
      'table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:4pt;vertical-align:top;font-size:9.5pt}th{background:#EEF6F8;text-align:left}.v{font-size:15pt;font-weight:bold;color:#0A6F80}.m{color:#666;font-size:9pt}sup{font-size:7pt}</style></head><body>' +
      '<p class="m">Decision note · ' + today + '</p><h1>' + esc(j.title) + '</h1>' +
      ((j.shared ? j.q : state.q) ? '<p class="m">Question: ' + esc(j.shared ? j.q : state.q) + '</p>' : '') + (state.share ? '<p class="m">Online: <a href="' + esc(state.share.url) + '">' + esc(state.share.url) + '</a></p>' : '') +
      '<h2>Recommendation</h2><p class="v">' + esc(v.headline) + '</p><p>' + (MAT[v.maturity] ? esc(MAT[v.maturity]) + '. ' : '') + 'Confidence in this call: ' + esc(v.confidence) + (v.options && v.options.length > 1 ? '. Options considered: ' + esc(v.options.join('; ')) + '.' : '.') + '</p><p>' + cite(v.summary || '') + '</p>' +
      (v.reasons.length ? '<ol>' + v.reasons.map(function (r) { return '<li>' + cite(r) + '</li>'; }).join('') + '</ol>' : '') +
      (nums ? '<h2>The numbers</h2><table><tr><th>Calculation</th><th>Result</th><th>Assumptions</th></tr>' + nums + '</table><p class="m">Published base-rate equations (RAND and others), not forecasts. Inputs in italics were assumed by the AI; check them first. Change the inputs at ' + location.origin + '/calc/.</p>' : '') +
      (cases ? '<h2>Closest real cases</h2><table><tr><th>Case</th><th>Design rate; outcome</th></tr>' + cases + '</table>' + (j.cases_pattern ? '<p>' + cite(j.cases_pattern) + '</p>' : '') : '') +
      (function () { var NS = near(j, d); return NS ? '<h2>Where the project sits</h2><p>' + esc(nearSummary(NS, d).text) + ' <span class="m">Matched on sector and stage among ' + d.cases.length + ' coded public cases; public records lean towards large and failed projects.</span></p>' : ''; })() +
      ((j.premortem || []).length ? '<h2>Pre-mortem: ' + esc(j.premortem_title) + '</h2><table><tr><th>When</th><th>What happens</th><th>Caught by</th></tr>' + j.premortem.map(function (p) {
        return '<tr><td>' + esc(p.when) + (p.gate ? '<br><i>Gate ' + p.gate + '</i>' : '') + '</td><td>' + cite(p.what) + (p.case && by[p.case] ? ' <i>(like ' + esc(by[p.case].title) + ')</i>' : '') + '</td><td>' + cite(p.check) + '</td></tr>'; }).join('') + '</table>' : '') +
      (j.questions.length ? '<h2>' + esc(j.questions_title) + '</h2><ol>' + j.questions.map(function (q) { return '<li>' + cite(q) + '</li>'; }).join('') + '</ol>' : '') +
      (j.red_flags.length ? '<h2>Red flags</h2><ul>' + j.red_flags.map(function (q) { return '<li>' + cite(q) + '</li>'; }).join('') + '</ul>' : '') +
      '<h2>Sources</h2><ol class="m">' + j.sources.map(function (s) { return '<li><a href="' + esc(abs(s.url)) + '">' + esc(s.label) + '</a></li>'; }).join('') + '</ol>' +
      '<p class="m"><b>Prepared with First Tonne</b>, the free scale-up decision engine at ' + location.origin + '/ask/. Written by an AI model from the sources listed; check them before relying on it. Not investment, legal or engineering advice.</p></body></html>';
    var url = URL.createObjectURL(new Blob(['﻿', doc], { type: 'application/msword' }));
    var l = document.createElement('a'); l.href = url; l.download = 'Board-paper-' + j.title.replace(/[^\w\- ]+/g, '').slice(0, 50).trim().replace(/\s+/g, '-') + '.doc';
    document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* the 20-second intake: optional facts that let the calculators use the reader's own numbers */
  var FORM = { solids: 'Solids or powders', liquids: 'Liquids only', gases: 'Gases', mixed: 'Mixed phases' };
  state.facts = null;
  var IN = $('#aintake'), nudged = false;
  function chips(name, opts, hint) {
    return '<div class="aig" role="group" aria-label="' + esc(name) + '"><span class="ail">' + esc(name) + '</span>' + (hint ? '<span class="aih">' + esc(hint) + '</span>' : '') + opts.map(function (o) {
      return '<button type="button" class="aic" aria-pressed="false" data-k="' + o[0] + '" data-v="' + esc(o[1]) + '">' + esc(o[2]) + '</button>'; }).join('') + '</div>';
  }
  function buildIntake(d) {
    if (!IN) return;
    var FB = $('#aif');
    var L = d.labels;
    $('#aif').innerHTML =
      '<label class="aig"><span class="ail">Sector</span><select id="aisec"><option value="">Choose</option>' + Object.keys(L.sector).map(function (k) { return '<option value="' + k + '">' + esc(L.sector[k]) + '</option>'; }).join('') + '</select></label>' +
      chips('Stage', Object.keys(L.stage).map(function (k) { return ['stage', k, L.stage[k]]; }), 'Where the project is today.') +
      chips('Process', Object.keys(FORM).map(function (k) { return ['form', k, FORM[k]]; }), 'Powders, slurries, crystals or pellets count as solids. They are the hardest part of most ramp-ups.') +
      chips('Steps not yet proven at full scale', [['unproven_steps', '0', 'None'], ['unproven_steps', '1', '1'], ['unproven_steps', '2', '2'], ['unproven_steps', '3', '3'], ['unproven_steps', '5', '4 or more'], ['unproven_steps', '', 'Not sure']],
        'Count the process steps (a reactor, a dryer, a coating line, a separation) that have never run continuously at commercial size anywhere. A step that only ran in your lab or pilot counts.') +
      chips('Design data from commercial plants', [['balances_pct', '15', 'Under 25%'], ['balances_pct', '40', '25 to 50%'], ['balances_pct', '60', '50 to 75%'], ['balances_pct', '85', 'Over 75%'], ['balances_pct', '', 'Not sure']],
        'Roughly how much of your design (the heat and mass balances) rests on data from plants already running at scale, rather than lab or pilot data or estimates.') +
      '<label class="aig"><span class="ail">Plant cost estimate, USD million</span><span class="aih">Your current estimate for the first full-scale plant, if you have one.</span><input id="aicap" type="number" min="0" step="any" inputmode="decimal" placeholder="e.g. 250"></label>';
    var f = {};
    var sync = function () {
      var o = {}; Object.keys(f).forEach(function (k) { o[k] = f[k]; });
      var sec = $('#aisec').value, cap = parseFloat($('#aicap').value);
      if (sec) o.sector = sec; if (cap > 0) o.capex_usd_m = cap;
      state.facts = Object.keys(o).length ? o : null;
      $('#aicount').textContent = state.facts ? Object.keys(o).length + ' added' : 'optional, 20 seconds';
      if (DLG) dlgSync();
    };
    $$('.aic', FB).forEach(function (b) { b.addEventListener('click', function () {
      var k = b.dataset.k, on = b.getAttribute('aria-pressed') !== 'true';
      $$('.aic[data-k="' + k + '"]', FB).forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
      if (on) b.setAttribute('aria-pressed', 'true');
      if (on && b.dataset.v !== '') f[k] = /^\d+$/.test(b.dataset.v) ? +b.dataset.v : b.dataset.v; else delete f[k];
      sync(); }); });
    $('#aisec').addEventListener('change', sync); $('#aicap').addEventListener('input', sync);
    // Arriving from a project file: its facts fill the intake.
    var pf = null; try { pf = JSON.parse(sessionStorage.getItem('ft-pfacts') || 'null'); } catch (e) {} sessionStorage.removeItem('ft-pfacts');
    if (pf) {
      var near = function (k, v) { var best = null; $$('.aic[data-k="' + k + '"]', FB).forEach(function (b) { if (b.dataset.v === '') return; if (!best || Math.abs(+b.dataset.v - v) < Math.abs(+best.dataset.v - v)) best = b; }); return best; };
      if (pf.sector) $('#aisec').value = pf.sector; if (pf.capex_usd_m) $('#aicap').value = pf.capex_usd_m;
      ['stage', 'form'].forEach(function (k) { var b = pf[k] && $('.aic[data-k="' + k + '"][data-v="' + pf[k] + '"]', FB); if (b) b.click(); });
      ['unproven_steps', 'balances_pct'].forEach(function (k) { var b = pf[k] != null && near(k, pf[k]); if (b) b.click(); });
      sync();
    }
  }

  /* The facts open in a dialog over the page, not inside the form. Opening them in place pushed the button
     and everything under it down the screen at the moment the reader expected the briefing to start. */
  var DLG = null, dlgMode = '';
  function dlgSync() {
    var n = state.facts ? Object.keys(state.facts).length : 0;
    $('#afdn').textContent = n ? n + ' fact' + (n > 1 ? 's' : '') + ' added' : 'Nothing added yet';
    $('#afdskip').hidden = dlgMode !== 'nudge' || n > 0;
    $('#afdgo').textContent = dlgMode === 'nudge' ? $('button[type=submit]', F).textContent : 'Done';
  }
  function factsDialog(mode) {
    warm(); dlgMode = mode;
    if (!DLG) {
      DLG = document.createElement('dialog'); DLG.className = 'afd'; DLG.setAttribute('aria-labelledby', 'afdh');
      DLG.innerHTML = '<div class="afd-h"><p class="afd-k">Optional &middot; about 20 seconds</p><h2 id="afdh">Run the numbers on <em>your</em> project</h2>'
        + '<p class="afd-l">Tap what you know and skip the rest. The briefing then runs its calculators on your figures, not on typical ones.</p>'
        + '<button type="button" class="afd-x" aria-label="Close">&times;</button></div><div class="afd-b"></div>'
        + '<div class="afd-f"><span id="afdn"></span><button type="button" class="btn ghost" id="afdskip">' + (F.dataset.dock ? 'Skip, just ask' : 'Skip, brief me now') + '</button><button type="button" class="btn" id="afdgo">Get my briefing</button></div>';
      document.body.appendChild(DLG);
      var fb = $('#aif'); if (!fb.children.length) fb.innerHTML = '<p class="small mute">Loading the questions…</p>';
      $('.afd-b', DLG).appendChild(fb);
      $('.afd-x', DLG).addEventListener('click', function () { DLG.close(); });
      DLG.addEventListener('click', function (e) { if (e.target === DLG) DLG.close(); });
      $('#afdskip').addEventListener('click', function () { DLG.close(); go(); });
      $('#afdgo').addEventListener('click', function () { DLG.close(); if (dlgMode === 'nudge') go(); });
    }
    dlgSync();
    if (DLG.showModal) DLG.showModal(); else DLG.setAttribute('open', '');
  }
  if (IN) $('summary', IN).addEventListener('click', function (e) { e.preventDefault(); factsDialog('edit'); });
  /* The library file is 297KB. Loading it on page load spends that on every visitor who never asks anything,
     so it waits for the first sign of intent: a keystroke, a seat, or opening the facts panel. */
  var libStarted = false;
  function warm() {
    if (libStarted) return; libStarted = true;
    lib().then(buildIntake).catch(function () {});
  }
  ['focus', 'input'].forEach(function (ev) { ta.addEventListener(ev, warm, { once: true }); });
  $$('.arole').forEach(function (b) { b.addEventListener('click', warm, { once: true }); });
  if (pre || p.get('role') || p.get('case') || p.get('page') || state.context) warm();

  var SM = location.pathname.match(/^\/b\/([\w-]{6,20})\/?$/);
  if (SM && BASE) {
    res.parentNode.insertBefore(res, F.closest('section')); res.hidden = false;
    out.innerHTML = '<div class="ai"><p class="mb0"><span class="spin"></span>Opening the shared briefing…</p></div>';
    Promise.all([fetch(BASE + '/s/' + SM[1]).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }), lib()]).then(function (r) {
      if (!r[0].ok) throw new Error(r[0].j && r[0].j.message || 'This shared briefing could not be opened.');
      var j = r[0].j.answer; j.shared = true; j.q = r[0].j.q || '';
      document.title = j.title + ' | Shared briefing | First Tonne';
      var hero = F.closest('section'), kk = $('.kick', hero), h1 = $('h1', hero), le = $('#alede');
      if (kk) kk.innerHTML = 'Your turn'; if (h1) h1.innerHTML = 'Get a briefing on <em>your</em> project';
      if (le) le.textContent = 'Ask in your own words. You get a verdict, the numbers and the closest real cases in about a minute, with every point linked to its source.';
      show(j, DATA); var mine = MINE()[SM[1]];
      if (mine) { var p2 = document.createElement('p'); p2.className = 'small'; p2.innerHTML = 'You shared this briefing. <button type="button" class="linkbtn" id="ashstop2">Stop sharing</button>'; $('#aans').insertBefore(p2, $('#aans .aact'));
        $('#ashstop2').addEventListener('click', function () { stopShare(SM[1], function () { p2.textContent = 'Sharing stopped. The link no longer works.'; }); }); }
    }).catch(function (e) { out.innerHTML = '<div class="ai"><p class="mb0">' + esc(e.message) + ' <a href="/ask/">Ask your own question</a>.</p></div>'; });
  }

  var STEPS = ['Searching the library: coded cases, field guides and outside studies', 'Reading the full text of the government reports', 'Running the calculators on your numbers', 'Weighing the evidence and writing the verdict', 'Checking every source and number'];
  /* While the engine works, the form gives way to a working panel in the same place and at the same height,
     so nothing on the page moves. It shows the question being answered, honest progress, and one sourced
     finding at a time from the outside evidence, so the wait is worth something on its own. */
  var WK = null, wkT = [];
  function firstSentence(t) { var m = String(t).match(/^.{40,260}?[.!?](?=\s+[A-Z(]|$)/); return m ? m[0] : String(t).slice(0, 220) + '…'; }
  function startWork(q) {
    stopWork();
    var seatB = state.role && $('.arole[data-role="' + state.role + '"]', F), nf = state.facts ? Object.keys(state.facts).length : 0;
    var meta = [seatB ? 'Asking as ' + esc(seatB.textContent.trim()) : '', nf ? nf + ' project fact' + (nf > 1 ? 's' : '') : '', state.context ? 'Reading the page you came from first' : ''].filter(Boolean).join(' &middot; ');
    WK = document.createElement('div'); WK.className = 'awk'; WK.style.minHeight = F.offsetHeight + 'px';
    WK.innerHTML = '<div class="awk-top"><p class="awk-k"><span class="awk-dot"></span>Preparing your briefing</p><span class="awk-t" aria-hidden="true">0:00</span></div>'
      + '<blockquote class="awk-q">' + esc(q) + '</blockquote>' + (meta ? '<p class="awk-m">' + meta + '</p>' : '')
      + '<div class="awk-bar" aria-hidden="true"><i></i></div>'
      + '<ol class="awk-s" role="status" aria-live="polite">' + STEPS.map(function (s, i) { return '<li' + (i ? '' : ' class="on"') + '>' + esc(s) + '</li>'; }).join('') + '</ol>'
      + '<div class="awk-w" aria-hidden="true"></div>'
      + '<p class="awk-f">' + (F.dataset.dock ? 'Usually 30 to 60 seconds. The answer opens here.' : 'Usually 30 to 60 seconds. Your briefing opens just below when it is ready.') + ' <button type="button" class="linkbtn awk-x">Cancel</button></p>';
    F.parentNode.insertBefore(WK, F); F.hidden = true;
    var t0 = Date.now(), li = $$('.awk-s li', WK), bar = $('.awk-bar i', WK), clk = $('.awk-t', WK), w = $('.awk-w', WK);
    var fo = !F.dataset.dock && window.innerWidth >= 1000 && document.querySelector('.fh-out');
    if (fo) { w.classList.add('awk-side'); fo.appendChild(w); }
    wkT.push(setInterval(function () {
      var s = (Date.now() - t0) / 1000, k = Math.min(Math.floor(s / 8), STEPS.length - 1);
      clk.textContent = Math.floor(s / 60) + ':' + ('0' + Math.floor(s % 60)).slice(-2);
      bar.style.width = (95 * (1 - Math.exp(-s / 28))).toFixed(1) + '%';
      li.forEach(function (x, i) { x.className = i < k ? 'done' : i === k ? 'on' : ''; });
    }, 250));
    $('.awk-x', WK).addEventListener('click', function () { if (state.ctl) { state.cancelled = true; state.ctl.abort(); } });
    lib().then(function (d) {
      if (!WK || !w.isConnected) return;
      var st = state.facts && state.facts.stage, ev = (d.evidence || []).filter(function (e) { return e.finding && (!st || !e.stages || e.stages.indexOf(st) >= 0); });
      if (ev.length < 3) ev = (d.evidence || []).filter(function (e) { return e.finding; });
      var i = Math.floor(Math.random() * ev.length);
      var paint = function () {
        var e = ev[i++ % ev.length]; w.classList.add('fade');
        setTimeout(function () { w.innerHTML = '<p class="awk-wk">While you wait &middot; from the evidence</p><p class="awk-wf">' + esc(firstSentence(e.finding)) + '</p><p class="awk-ws">' + esc((e.publisher || '') + (e.year ? ', ' + e.year : '')) + '</p>'; w.classList.remove('fade'); }, 250);
      };
      if (ev.length) { paint(); wkT.push(setInterval(paint, 10000)); }
    }).catch(function () {});
  }
  function stopWork() {
    wkT.forEach(clearInterval); wkT = [];
    $$('.awk-side').forEach(function (x) { x.parentNode.removeChild(x); });
    if (WK) { WK.parentNode.removeChild(WK); WK = null; } F.hidden = false;
  }
  function fail(html) {
    var e = $('#aerr', F);
    if (!e) { e = document.createElement('div'); e.id = 'aerr'; e.className = 'aerr'; e.setAttribute('role', 'alert'); F.insertBefore(e, $('.mrow', F)); }
    e.innerHTML = '<p class="mb0">' + html + '</p>'; e.hidden = false;
  }
  /* ask */
  F.addEventListener('submit', function (e) {
    e.preventDefault();
    warm();
    var q = ta.value.trim();
    if (q.length < 15) { count.textContent = 'Please write a sentence or two.'; ta.focus(); return; }
    // A question carried over from before sign-in runs straight away: they already pressed the button once.
    if (IN && !state.facts && !nudged && !F.dataset.auto && q.length < 260) { nudged = true; factsDialog('nudge'); return; }
    delete F.dataset.auto;
    go();
  });
  function go() {
    var q = ta.value.trim(); if (q.length < 15) return;
    var er = $('#aerr', F); if (er) er.hidden = true;
    if (!API) { out.innerHTML = '<div class="ai"><p class="mb0">The assistant is switching on shortly. Meanwhile, <a href="/cases/match/">find similar cases</a> or <a href="/library/">read the books</a>.</p></div>'; res.hidden = false; return; }
    var btn = $('button[type=submit]', F); btn.disabled = true; state.q = q;
    startWork(q);
    // The engine answers inside 95 seconds or says why not, so the page never waits for ever.
    var ctl = new AbortController(), late = false; state.ctl = ctl; state.cancelled = false;
    var lateT = setTimeout(function () { late = true; ctl.abort(); }, 150000);
    Promise.all([token(), lib()]).then(function (r) {
      if (state.cancelled) throw new Error('cancelled');
      return fetch(API, { method: 'POST', headers: authH(), signal: ctl.signal,
        body: JSON.stringify({ q: q, role: state.role, job: state.job, context: state.context, prev: state.prev, facts: state.facts, token: r[0] }) });
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
      .then(function (x) {
        if (state.cancelled) return;
        if (x.status === 401) throw new Error('signin');
        if (x.j && x.j.code === 'allowance' && window.FTBRIEF) { stopWork(); res.hidden = false; out.innerHTML = window.FTBRIEF.allowance('ask', { product: q.slice(0, 300), notes: q, from: 'ask' }); res.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
        if (!x.ok) throw new Error(x.j && x.j.message ? x.j.message : 'The assistant is not available right now.');
        stopWork(); show(x.j, DATA); state.prev = null;
      }).catch(function (err) {
        stopWork();
        if (state.cancelled) return;
        if (late || (err && (err.name === 'TimeoutError' || err.name === 'AbortError'))) { fail('The engine did not come back in time on this one. Please ask it again, or narrow the question. <a href="/cases/match/">Find similar cases instead</a>.'); return; }
        if (err && err.message === 'blocked') { sayBlocked(); fail(BLOCKED); return; }
        if (err && err.message === 'signin') { fail(SIGNIN()); return; }
        fail(esc(err.message && err.message !== 'check' ? err.message : 'The bot check did not complete. Please try again.') + ' <a href="/cases/match/">Find similar cases instead</a>.');
      }).then(function () { clearTimeout(lateT); btn.disabled = false; state.ctl = null; if (state.cancelled) ta.focus(); });
  }
  /* Sent here from the home page to sign in first: carry on with the question they already asked. */
  try {
    if (sessionStorage.getItem('ft-ask-go')) {
      sessionStorage.removeItem('ft-ask-go');
      var goT = $('#aq', F);
      if (goT && goT.value.trim() && localStorage.getItem('ft-sess')) setTimeout(function () { F.dataset.auto = '1'; F.requestSubmit(); }, 300);
    }
  } catch (e) {}
})();
