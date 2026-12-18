/* Deep tech case library: filters on /cases/ and the case matcher on /cases/match/. No tracking, no storage. */
(function () {
  function authH() { var h = { 'Content-Type': 'application/json' }, s = ''; try { s = localStorage.getItem('ft-sess') || ''; } catch (e) {} if (s) h.Authorization = 'Bearer ' + s; return h; }
  var SIGNIN = function () { return 'Please sign in to use this. It is free during the beta. <a href="/me/?next=' + encodeURIComponent(location.pathname + location.search) + '">Sign in free</a>'; };
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- library filters ---------- */
  var F = $('#filters');
  if (F) {
    var cards = $$('#cgrid .cc'), sels = $$('select[data-f]', F), q = $('#q'), shown = $('#shown'), clear = $('#clear'), empty = $('#empty');
    var FIRST = 24, all = false, more = $('#cmore');
    if (more) $('button', more).addEventListener('click', function () { all = true; apply(); });
    var params = new URLSearchParams(location.search);
    sels.forEach(function (s) { var v = params.get(s.dataset.f); if (v && $('option[value="' + v + '"]', s)) s.value = v; });
    if (params.get('q')) q.value = params.get('q');
    function apply() {
      var want = {}, n = 0, terms = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      sels.forEach(function (s) { if (s.value) want[s.dataset.f] = s.value; s.classList.toggle('on', !!s.value); });
      cards.forEach(function (c) {
        var ok = Object.keys(want).every(function (k) { return (' ' + c.getAttribute('data-' + k) + ' ').indexOf(' ' + want[k] + ' ') > -1; }) &&
          terms.every(function (t) { return c.dataset.text.indexOf(t) > -1; });
        c.hidden = !ok; if (ok) n++;
      });
      shown.textContent = n; empty.hidden = n > 0;
      var active = Object.keys(want).length || terms.length; clear.hidden = !active;
      /* With no filter set, show the first FIRST cards and a button for the rest, so the library is
         not a 17,000px wall. Any filter or search shows every match. Without JavaScript, all show. */
      var lim = (!active && !all) ? FIRST : Infinity, k = 0;
      cards.forEach(function (c) { if (!c.hidden) { k++; if (k > lim) c.hidden = true; } });
      if (more) more.hidden = !(lim !== Infinity && n > lim);
      shown.textContent = Math.min(n, lim);   /* the bar says what is on screen */
      var p = new URLSearchParams(); Object.keys(want).forEach(function (k) { p.set(k, want[k]); }); if (terms.length) p.set('q', q.value.trim());
      history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash);
    }
    // A link from a reading path may ask for a stage and role with no tagged cases yet: keep the stage, drop the role.
    var roleSel = $('select[data-f="role"]', F);
    if (roleSel && roleSel.value && params.get('stage')) {
      apply();
      if (shown.textContent === '0') { var rn = roleSel.options[roleSel.selectedIndex].text.replace(/\s*\(\d+\)$/, ''); roleSel.value = '';
        var note = document.createElement('p'); note.className = 'small mute'; note.textContent = 'No cases at this stage are tagged for ' + rn.toLowerCase() + ' yet, so all cases at this stage are shown.';
        /* the count now lives in a sticky bar, so the note goes above the grid instead of inside it */
        var g = document.getElementById('cgrid'); if (g) g.parentNode.insertBefore(note, g); }
    }
    function reset() { sels.forEach(function (s) { s.value = ''; }); q.value = ''; apply(); }
    sels.forEach(function (s) { s.addEventListener('change', apply); });
    q.addEventListener('input', apply); clear.addEventListener('click', reset);
    $$('[data-clear]').forEach(function (b) { b.addEventListener('click', reset); });
    apply();
  }

  /* ---------- matcher ---------- */
  var M = $('#mform');
  if (!M) return;
  var ta = $('#mq'), count = $('#mcount'), res = $('#mres'), out = $('#mout'), aiout = $('#aiout'), DATA = null, last = null;
  // text typed into the home page box arrives via sessionStorage (never in the URL), then runs the instant match
  var fromHome = null; try { fromHome = sessionStorage.getItem('ft-mq'); sessionStorage.removeItem('ft-mq'); } catch (e) {}
  if (ta && fromHome) { ta.value = fromHome; setTimeout(function () { var f = $('#mform'); if (f) { if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { cancelable: true })); } }, 60); }
  ta.addEventListener('input', function () { count.textContent = ta.value.length.toLocaleString() + ' / 1,500'; });
  var STOP = 'a an and are as at be been but by can could do does for from has have how i if in into is it its my no not of on or our so than that the their them then there these they this to too up us was we were what when where which while who will with would you your about after also any been before being both each just more most much need other over some such very want make made using use used new based able per via'.split(' ');
  var STOPS = {}; STOP.forEach(function (w) { STOPS[w] = 1; });
  function stem(w) {
    if (w.length > 5 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function toks(s) { return (s || '').toLowerCase().replace(/[^a-z0-9+\- ]+/g, ' ').split(/[\s\-]+/).filter(function (w) { return w.length > 1 && !STOPS[w]; }).map(stem); }
  var SECTOR_WORDS = {
    batteries: 'battery batteries cell cells cathode anode lithium li-ion lion sodium electrolyte solid-state gigafactory storage flow-battery',
    'solar-wind': 'solar photovoltaic pv perovskite wafer module turbine wind thin-film panel',
    hydrogen: 'hydrogen electrolyser electrolyzer electrolysis fuel-cell pem alkaline soec ammonia',
    nuclear: 'nuclear reactor fission fusion smr uranium tokamak plasma fuel-rod',
    carbon: 'carbon capture ccs ccus dac direct-air co2 sequestration removal storage-well',
    fuels: 'biofuel ethanol diesel saf aviation-fuel jet biomass cellulosic gasification pyrolysis renewable-fuel waste-to-fuel methanol',
    'heavy-industry': 'steel cement iron clinker concrete industrial-heat furnace kiln aluminium',
    chemicals: 'chemical chemicals polymer plastic catalyst reactor monomer solvent recycling bio-based',
    synbio: 'synthetic biology microbe strain fermentation yeast enzyme biomanufacturing precision bioreactor organism',
    'food-ag': 'food protein meat dairy cultivated plant-based farm vertical agriculture crop fertiliser fertilizer',
    semis: 'semiconductor chip wafer fab lithography laser photonic optical display led microled silicon',
    materials: 'material materials graphene carbon-fibre carbon-fiber nanotube composite glass coating aerogel ceramic',
    medtech: 'device medical diagnostic diagnostics test assay implant clinical blood imaging',
    pharma: 'drug pharma pharmaceutical biologic vaccine api tablet formulation antibody gmp',
    mobility: 'vehicle car ev truck aircraft aviation rocket launch satellite space evtol drone',
    'water-minerals': 'water desalination membrane lithium-brine mining mineral minerals rare-earth extraction refining ore'
  };
  var STAGE_RE = [
    ['plant-two', /(second plant|plant two|plant 2\b|scale[- ]?out|replicat|roll[- ]?out|next plants?|expan)/],
    ['first-plant', /(first (commercial |full[- ]scale )?(plant|factory|facility)|foak|first[- ]of[- ]a[- ]kind|commercial (plant|scale|facility|production)|gigafactory|\bfid\b|final investment|commission|ramp[- ]?up|construction)/],
    ['pilot-decision', /(skip (the )?pilot|need a pilot|whether .{0,20}pilot|before (the|a|building a) pilot|(design|build|plan)(ing)? (a|the|our) pilot|about to build a pilot)/],
    ['pilot', /(pilot|demo plant|demonstration|\btrl ?[5-7]\b|pre-?commercial)/],
    ['lab', /(\blab\b|laboratory|bench|coin cell|flask|grams?\b|proof of concept|prototype|\btrl ?[1-4]\b)/]
  ];
  var STAGE_GATES = { lab: ['A'], 'pilot-decision': ['A', 'B'], pilot: ['B', 'C'], 'first-plant': ['C', 'D'], 'plant-two': ['E'] };
  var FAIL_RE = {
    'scale-physics': /(yield|impurit|mixing|heat|mass transfer|solids|scale[- ]?up|selectivity|catalyst life|fouling|contamina)/,
    feedstock: /(feedstock|supply|supplier|raw material|precursor|biomass|single source)/,
    'unit-economics': /(cost|capex|opex|price|margin|economics|cheaper|levelised|levelized|per tonne|per kg)/,
    'ramp-up': /(ramp|uptime|throughput|operat|downtime|availability|start-?up)/,
    quality: /(qualif|sample|specification|\bspec\b|quality|consisten|certif|defect)/,
    safety: /(safety|hazard|explos|runaway|toxic|fire|permit)/,
    financing: /(fund|raise|raising|debt|financ|grant|loan|investor|capital|series [a-d])/,
    market: /(offtake|customer|demand|market|buyer|contract|carmaker|oem)/,
    policy: /(regulat|approval|fda|ema|subsid|policy|tax credit|licen[cs]e|permit)/,
    partner: /(partner|joint venture|\bjv\b|licens|corporate|toll manufactur|cmo|contract manufactur)/
  };
  var idx = null;
  function build(D) {
    var docs = D.cases.map(function (c) {
      var t = [].concat(toks(c.title), toks(c.org), toks(c.tech), toks(c.tech), toks(D.labels.sector[c.sector]),
        toks(c.keywords.join(' ')), toks(c.keywords.join(' ')), toks(c.keywords.join(' ')), toks(c.summary), toks(c.lesson), toks(c.lessons.join(' ')));
      var tf = {}; t.forEach(function (w) { tf[w] = (tf[w] || 0) + 1; });
      return { c: c, tf: tf, len: t.length };
    });
    var df = {}, avg = 0;
    docs.forEach(function (d) { avg += d.len; Object.keys(d.tf).forEach(function (w) { df[w] = (df[w] || 0) + 1; }); });
    avg /= docs.length;
    var sw = {}; Object.keys(SECTOR_WORDS).forEach(function (k) { SECTOR_WORDS[k].split(' ').forEach(function (w) { toks(w.replace(/-/g, ' ')).forEach(function (x) { (sw[x] = sw[x] || {})[k] = 1; }); sw[stem(w)] = sw[stem(w)] || {}; sw[stem(w)][k] = 1; }); });
    return { docs: docs, df: df, avg: avg, N: docs.length, sw: sw };
  }
  function match(text) {
    var D = DATA, q = toks(text), low = text.toLowerCase(), uq = {};
    q.forEach(function (w) { uq[w] = 1; });
    var sectors = {}; Object.keys(uq).forEach(function (w) { if (idx.sw[w]) Object.keys(idx.sw[w]).forEach(function (k) { sectors[k] = (sectors[k] || 0) + 1; }); });
    var stage = null; for (var i = 0; i < STAGE_RE.length; i++) if (STAGE_RE[i][1].test(low)) { stage = STAGE_RE[i][0]; break; }
    var fails = Object.keys(FAIL_RE).filter(function (k) { return FAIL_RE[k].test(low); });
    var k1 = 1.4, b = 0.7;
    var scored = idx.docs.map(function (d) {
      var s = 0, hits = [];
      Object.keys(uq).forEach(function (w) {
        var f = d.tf[w]; if (!f) return;
        var idf = Math.log(1 + (idx.N - idx.df[w] + 0.5) / (idx.df[w] + 0.5));
        s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / idx.avg)); hits.push(w);
      });
      var sec = sectors[d.c.sector] || 0; if (sec) s += 2.5 + Math.min(sec, 3);
      if (stage && d.c.stage === stage) s += 1.2;
      var fo = fails.filter(function (f) { return d.c.failures.indexOf(f) > -1; }); s += fo.length * 0.8;
      return { c: d.c, s: s, hits: hits, sec: !!sec, stage: stage && d.c.stage === stage, fails: fo };
    }).sort(function (a, b) { return b.s - a.s; });
    return { top: scored.slice(0, 5), stage: stage, fails: fails, sectors: sectors, best: scored[0] ? scored[0].s : 0 };
  }
  function why(r) {
    var L = DATA.labels, bits = [];
    if (r.sec) bits.push('same sector (' + esc(L.sector[r.c.sector].toLowerCase()) + ')');
    if (r.stage) bits.push('same stage (' + esc(L.stage[r.c.stage].toLowerCase()) + ')');
    var words = r.hits.filter(function (w) { return w.length > 3; }).slice(0, 4);
    if (words.length) bits.push('shared terms: ' + words.map(esc).join(', '));
    if (r.fails.length) bits.push('similar risks: ' + r.fails.map(function (f) { return esc(L.fail[f].toLowerCase()); }).join(', '));
    return bits.length ? '<p class="why"><b>Why it matched:</b> ' + bits.join('; ') + '.</p>' : '';
  }
  function ccard(c, extra) {
    var L = DATA.labels;
    return '<a class="cc" href="/cases/' + c.slug + '/"><div class="cc-top"><span class="oc oc-' + c.outcome + '">' + esc(L.outcome[c.outcome]) + '</span><span class="gchip">Gate ' + c.gate + '</span></div>' +
      '<h3>' + esc(c.title) + '</h3><p class="cc-m">' + esc(L.sector[c.sector]) + ' &middot; ' + esc(c.country) + ' &middot; ' + esc(c.years) + '</p><p class="cc-l">' + esc(c.lesson) + '</p>' + (extra || '') + '</a>';
  }
  function tally(arr) { var t = {}; arr.forEach(function (x) { t[x] = (t[x] || 0) + 1; }); return Object.keys(t).sort(function (a, b) { return t[b] - t[a]; }); }
  function pc(a, b) { return b ? Math.round(100 * a / b) + '%' : ''; }
  function benchLines(b, what) {
    var o = b.outcomes, n = b.n, L = [];
    if (!n) return L;
    L.push('Of ' + n + ' ' + what + ', ' + pc((o.scaled || 0) + (o.setbacks || 0), n) + ' scaled (some after setbacks) and ' + pc(o['shut-down'] || 0, n) + ' shut down.');
    if (b.nameplate_n >= 3) L.push('Where it is public (' + b.nameplate_n + ' plants), ' + pc(b.nameplate.reached || 0, b.nameplate_n) + ' reached their design rate.');
    if (b.cost_growth_n >= 2) L.push('Median cost growth: +' + Math.round(b.cost_growth_median) + '% (' + b.cost_growth_n + ' cases with both estimates public).');
    if (b.delay_n >= 2) L.push('Median schedule slip: ' + b.delay_median + ' years (' + b.delay_n + ' cases).');
    if (b.top_fails.length) L.push('Most common breaks: ' + b.top_fails.map(function (f) { return DATA.labels.fail[f].toLowerCase(); }).join(', ') + '.');
    return L;
  }
  function benchBox(stage, sector) {
    var B = DATA.bench, L = DATA.labels, items = [];
    if (stage && B.stage[stage] && B.stage[stage].n >= 3) items.push('<li><b>At the ' + esc(L.stage[stage].toLowerCase()) + ' stage.</b> ' + esc(benchLines(B.stage[stage], 'cases in the library').join(' ')) + '</li>');
    if (sector && B.sector[sector] && B.sector[sector].n >= 3) items.push('<li><b>In ' + esc(L.sector[sector].toLowerCase()) + '.</b> ' + esc(benchLines(B.sector[sector], 'cases').slice(0, 2).join(' ')) + '</li>');
    var ev = (DATA.evidence || []).filter(function (e) { return (!e.stages.length || e.stages.indexOf(stage) > -1) && (!e.sectors.length || e.sectors.indexOf(sector) > -1); })
      .sort(function (a, b) { return (b.sectors.length ? 2 : 0) + (b.stages.length ? 1 : 0) - (a.sectors.length ? 2 : 0) - (a.stages.length ? 1 : 0); }).slice(0, 2);
    ev.forEach(function (e) { items.push('<li><b>Outside evidence.</b> ' + esc(e.finding) + ' <span class="mute">(<a href="' + esc(e.url) + '" rel="noopener">' + esc(e.publisher) + ', ' + esc(e.year) + '</a>)</span></li>'); });
    if (!items.length) return '';
    return '<div class="card mbench"><h2 class="side-h">Projects like yours, by the numbers</h2><ul>' + items.join('') + '</ul><p class="small mute mb0">Library figures come from the coded fields of every case. The cases are chosen to teach, so treat them as patterns, not odds; the outside evidence gives the wider picture. <a href="/cases/method/#sources">Data sources and method</a>.</p></div>';
  }
  // Chapters from the other books that fit the stage and the topics of the closest cases.
  var PREF = { lab: 'lab', 'pilot-decision': 'pilot', pilot: 'pilot', 'first-plant': 'digest', 'plant-two': 'digest' };
  var CUES = [[/\b(skip|without a pilot|no pilot|straight to|bypass)\w*/i, 'pilot'], [/\b(lab|bench|gram|beaker|flask|university|spin.?out|phd)\w*/i, 'lab'],
    [/\b(board|executive|ceo|director)s?\b/i, 'digest']];
  var STOP = { the: 1, and: 1, for: 1, our: 1, with: 1, that: 1, this: 1, are: 1, have: 1, want: 1, will: 1, from: 1, into: 1, not: 1, what: 1, your: 1 };
  function words(t) { return (t.toLowerCase().match(/[a-z]{4,}/g) || []).filter(function (w) { return !STOP[w]; }); }
  function moreChapters(stage, top, text) {
    var topics = tally([].concat.apply([], top.slice(0, 5).map(function (x) { return x.c.topics || []; })));
    var cue = {}; CUES.forEach(function (c) { if (c[0].test(text)) cue[c[1]] = 1; });
    var tw = words(text);
    return (DATA.labels.chapters || []).filter(function (c) { return c.bookkey !== 'foak' && (c.stages.indexOf(stage) > -1 || cue[c.bookkey]); })
      .map(function (c) {
        var cw = words(c.title + ' ' + c.line), hit = tw.filter(function (w) { return cw.some(function (x) { return x.slice(0, 5) === w.slice(0, 5); }); }).length;
        var sc = (cue[c.bookkey] ? 5 : 0) + (c.bookkey === PREF[stage] ? 3 : 0) + (c.stages.indexOf(stage) > -1 ? 1 : 0) +
          c.topics.filter(function (t) { return topics.indexOf(t) > -1; }).length * 2 + hit * 2 + (c.stages.length < 3 ? 1 : 0);
        return { c: c, s: sc };
      })
      .sort(function (a, b) { return b.s - a.s || a.c.n - b.c.n; }).slice(0, 2).map(function (x) { return x.c; });
  }
  function chapterById(id) {
    if (typeof id === 'number' || /^\d+$/.test(id)) id = 'foak-' + id;
    return (DATA.labels.chapters || []).filter(function (c) { return c.id === id; })[0];
  }
  function courseCard(c, why) {
    return '<div class="card mcourse"><p class="kick">Go deeper</p><h3><a href="' + esc(c.url) + '">' + esc(c.name) + '</a></h3><p>' + esc(why || c.blurb) + '</p><a class="btn sm" href="' + esc(c.url) + '">See the course</a></div>';
  }
  function render(text) {
    var r = match(text), L = DATA.labels; last = { text: text, r: r };
    res.hidden = false; aiout.innerHTML = '';
    if (r.best < 2.5) {
      out.innerHTML = '<h2 class="mres-h">No close match yet</h2><p class="mute">Try naming the technology, the stage it is at (lab, pilot, first plant) and the problem on your mind, for example &ldquo;cellulosic ethanol, pilot running, worried about yield at scale&rdquo;. Or <a href="/cases/">browse all the cases</a>.</p>';
      res.scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
    }
    var top = r.top.filter(function (x) { return x.s >= r.best * 0.35; });
    var gates = (r.stage ? STAGE_GATES[r.stage] : []).concat(tally(top.slice(0, 3).map(function (x) { return x.c.gate; })));
    gates = gates.filter(function (g, i) { return gates.indexOf(g) === i; }).slice(0, 3);
    var chs = tally([].concat.apply([], top.map(function (x) { return x.c.chapters; }))).slice(0, 3);
    var more = moreChapters(r.stage || top[0].c.stage, top, text);
    var tools = tally([].concat.apply([], top.map(function (x) { return x.c.tools; }))).slice(0, 3);
    var qs = top.slice(0, 3).map(function (x) { return x.c.questions[0]; });
    var h = '<p class="kick">Instant match' + (r.stage ? ' &middot; Your stage: ' + esc(L.stage[r.stage]) : '') + '</p><h2 class="mres-h">The closest cases</h2>' +
      '<p class="mute">Matched on your words, sector and stage. Each case has its full story and sources.</p><div class="mgrid"><div class="mlist">' +
      top.map(function (x) { return ccard(x.c, why(x)); }).join('') + '</div><aside class="mside">' +
      '<div class="card"><h2 class="side-h">Gates most at risk</h2><ul>' + gates.map(function (g) { return '<li class="gr"><b>' + g + '</b><span><a href="/cases/gate/' + g.toLowerCase() + '/">' + esc(L.gate[g]) + '</a></span></li>'; }).join('') + '</ul></div>' +
      '<div class="card"><h2 class="side-h">Ask of your project</h2><ul>' + qs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="card"><h2 class="side-h">Read first</h2><ul>' + chs.map(function (n) { return '<li><a href="' + L.chapter_url[n] + '">First of a Kind, ch ' + n + '. ' + esc(L.chapter[n]) + '</a></li>'; }).join('') +
      more.map(function (c) { return '<li><a href="' + c.url + '">' + esc(c.book) + ', ch ' + c.n + '. ' + esc(c.title) + '</a></li>'; }).join('') + '</ul>' +
      (tools.length ? '<h2 class="side-h" style="margin-top:18px">Tools</h2><ul>' + tools.map(function (t) { return '<li><a href="' + L.tool[t][1] + '">' + esc(L.tool[t][0]) + '</a></li>'; }).join('') + '</ul>' : '') + '</div></aside></div>';
    h += benchBox(r.stage || top[0].c.stage, top[0].c.sector);
    var st = r.stage || top[0].c.stage, co = (DATA.courses || []).filter(function (c) { return !c.stages.length || c.stages.indexOf(st) > -1; })[0];
    if (co) h += courseCard(co, '');
    if (M.dataset.api) h += '<div class="ai-go"><button type="button" class="btn" id="aigo">Get the full readout</button><span class="small mute">An AI model compares your project with these cases and explains the gates at risk. Takes about 20 seconds.</span><div id="tsw" class="tsw"></div></div>';
    out.innerHTML = h;
    var go = $('#aigo'); if (go) go.addEventListener('click', ai);
    res.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  M.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = ta.value.trim();
    if (text.length < 30) { count.textContent = 'Please write at least a sentence (30 characters).'; ta.focus(); return; }
    if (DATA) return render(text);
    count.textContent = 'Loading the library...';
    fetch('/cases/data.json').then(function (r) { return r.json(); }).then(function (d) { DATA = d; idx = build(d); count.textContent = ta.value.length.toLocaleString() + ' / 1,500'; render(text); })
      .catch(function () { count.textContent = 'Could not load the library. Please refresh and try again.'; });
  });

  /* ---------- AI readout (only when the site is configured with a matcher API) ---------- */
  var tsId = null, tsBlocked = false;
  function token() {
    return new Promise(function (resolve, reject) {
      if (!M.dataset.sitekey) return resolve('');
      if (!window.turnstile) return reject(new Error('blocked'));
      var box = $('#tsw');
      // A check that renders and never calls back would leave the page waiting for ever.
      var late = setTimeout(function () { reject(new Error('check')); }, 25000);
      var pass = function (t) { clearTimeout(late); resolve(t); };
      var stop = function (e) { clearTimeout(late); reject(e); };
      try {
        if (tsId !== null) { window.turnstile.remove(tsId); tsId = null; }
        tsId = window.turnstile.render(box, { sitekey: M.dataset.sitekey, size: 'flexible', callback: pass, 'error-callback': function () { stop(new Error('check')); }, 'timeout-callback': function () { stop(new Error('check')); }, 'expired-callback': function () { stop(new Error('check')); } });
      } catch (e) { stop(e); }
    });
  }
  /* The bot-check script is blocked on some networks. The instant match above needs no check and still works,
     so hide the AI button rather than leave it there to fail. */
  var BLOCKED = '<b>The bot check cannot load on this network.</b> Some office, campus and government networks block '
    + 'Cloudflare Turnstile, which guards the AI readout. The instant match above does not use it and is unaffected.';
  function sayBlocked() {
    if (tsBlocked) return; tsBlocked = true;
    var go = $('#aigo'); if (go) go.disabled = true;
    var w = $('#tsw'); if (w) { w.className = 'tsw tsw-off'; w.innerHTML = '<p class="small mb0">' + BLOCKED + '</p>'; }
  }
  if (M.dataset.sitekey) {
    var tsN = 0, tsT = setInterval(function () {
      if (window.turnstile) return clearInterval(tsT);
      if (++tsN < 16) return;
      clearInterval(tsT); sayBlocked();
    }, 500);
  }
  function ai() {
    var go = $('#aigo'); go.disabled = true;
    aiout.innerHTML = '<div class="ai"><p class="mb0"><span class="spin"></span>Reading your description against the closest cases&hellip;</p></div>';
    token().then(function (t) {
      return fetch(M.dataset.api, { method: 'POST', headers: authH(), body: JSON.stringify({ text: last.text, token: t, shortlist: last.r.top.map(function (x) { return x.c.slug; }) }) });
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
      .then(function (x) {
        if (x.status === 401) throw new Error('signin');
        if (x.j && x.j.code === 'allowance') { aiout.innerHTML = '<div class="ai"><p class="mb0">' + esc(x.j.message) + ' <a href="/makers/#new">Draft a brief (free)</a>.</p></div>'; go.disabled = false; return; }
        if (!x.ok) throw new Error(x.j && x.j.message ? x.j.message : 'The full readout is not available right now. The instant match above still stands.');
        aiout.innerHTML = readout(x.j); go.remove();
      }).catch(function (e) {
        if (e && e.message === 'blocked') { sayBlocked(); aiout.innerHTML = '<div class="ai"><p class="mb0">' + BLOCKED + '</p></div>'; return; }
        if (e && e.message === 'signin') { aiout.innerHTML = '<div class="ai"><p class="mb0">' + SIGNIN() + '</p></div>'; go.disabled = false; return; }
        aiout.innerHTML = '<div class="ai"><p class="mb0">' + esc(e.message && e.message !== 'check' ? e.message : 'The bot check did not complete. Please try again.') + '</p></div>';
        go.disabled = false;
      });
  }
  function readout(j) {
    var L = DATA.labels, by = {}; DATA.cases.forEach(function (c) { by[c.slug] = c; });
    var h = '<div class="ai"><p class="kick">Full readout</p><h2>What the closest cases say</h2>';
    if (j.summary) h += '<p>' + esc(j.summary) + '</p>';
    if (j.matches && j.matches.length) h += '<h3>Most similar cases</h3><div class="mlist">' + j.matches.filter(function (m) { return by[m.slug]; }).map(function (m) { return ccard(by[m.slug], '<p class="why"><b>Why it is similar:</b> ' + esc(m.why) + '</p>'); }).join('') + '</div>';
    if (j.gates && j.gates.length) h += '<h3>Gates at risk</h3>' + j.gates.filter(function (g) { return L.gate[g.gate]; }).map(function (g) {
      return '<p><b><a href="/cases/gate/' + g.gate.toLowerCase() + '/">Gate ' + g.gate + ', ' + esc(L.gate[g.gate].toLowerCase()) + '.</a></b> ' + esc(g.why) + '</p>' +
        (g.questions && g.questions.length ? '<ul class="ticks">' + g.questions.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>' : '');
    }).join('');
    if (j.lessons && j.lessons.length) h += '<h3>Key lessons</h3><ol class="lessons">' + j.lessons.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>';
    var chs = (j.chapters || []).map(chapterById).filter(Boolean), tools = (j.tools || []).filter(function (t) { return L.tool[t]; });
    if (chs.length || tools.length) h += '<h3>Read and use</h3><ul class="ticks">' + chs.map(function (c) { return '<li><a href="' + c.url + '">' + esc(c.book) + ', chapter ' + c.n + '. ' + esc(c.title) + '</a></li>'; }).join('') +
      tools.map(function (t) { return '<li><a href="' + L.tool[t][1] + '">' + esc(L.tool[t][0]) + '</a></li>'; }).join('') + '</ul>';
    var co = j.course && (DATA.courses || []).filter(function (c) { return c.key === j.course.key; })[0];
    if (co) h += courseCard(co, j.course.why);
    h += '<p class="note">Written by an AI model from the cases in this library only. It can be wrong: read the cases and their sources before relying on it. This is not advice.</p></div>';
    return h;
  }
})();
