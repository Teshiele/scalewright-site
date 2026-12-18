/* The red-team reviewer on /review/. Reads a PDF or text file IN THE BROWSER (pdf.js), shows the reader the exact
   text that will be sent so they can delete anything confidential, then sends that text once to the AI service.
   Nothing is stored: not here, not on the service. */
(function () {
  function authH() { var h = { 'Content-Type': 'application/json' }, s = ''; try { s = localStorage.getItem('ft-sess') || ''; } catch (e) {} if (s) h.Authorization = 'Bearer ' + s; return h; }
  var SIGNIN = function () { return 'Please sign in to use this. It is free during the beta. <a href="/me/?next=' + encodeURIComponent(location.pathname + location.search) + '">Sign in free</a>'; };
  var F = document.getElementById('rform'); if (!F) return;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var API = F.dataset.api, KEY = F.dataset.sitekey, V = F.dataset.v;
  var ta = $('#rdoc'), cnt = $('#rcount'), res = $('#rres'), out = $('#rout'), info = $('#rinfo'), file = $('#rfile');
  var MAX = 60000, MIN = 400, st = { kind: 'deck', role: '', pages: null, name: '', last: null }, DATA = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lib() { return DATA ? Promise.resolve(DATA) : fetch('/cases/data.json').then(function (r) { return r.json(); }).then(function (d) { DATA = d; return d; }); }
  function fmtN(n) { return n.toLocaleString('en-GB'); }
  function upd() {
    var n = ta.value.length; cnt.textContent = fmtN(n) + ' / ' + fmtN(MAX) + ' characters';
    cnt.classList.toggle('over', n > MAX);
  }
  ta.addEventListener('input', upd);

  /* chips */
  function chipWire(sel, key, toggle) {
    $$(sel).forEach(function (b) { b.addEventListener('click', function () {
      var v = b.dataset.v; st[key] = toggle && st[key] === v ? '' : v;
      $$(sel).forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.v === st[key] ? 'true' : 'false'); });
    }); });
  }
  chipWire('.rkind', 'kind', false); chipWire('.rrole', 'role', true);

  /* reading the file, in the browser */
  var PDFJS = null;
  function pdfjs() {
    if (PDFJS) return Promise.resolve(PDFJS);
    return import('/assets/vendor/pdfjs/pdf.min.mjs').then(function (m) {
      m.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdfjs/pdf.worker.min.mjs'; PDFJS = m; return m;
    });
  }
  function readPdf(buf) {
    return pdfjs().then(function (m) { return m.getDocument({ data: buf, isEvalSupported: false }).promise; }).then(function (pdf) {
      var n = Math.min(pdf.numPages, 80), parts = [], i = 1;
      function next() {
        if (i > n) return Promise.resolve({ text: parts.join('\n\n'), pages: pdf.numPages });
        var k = i++;
        return pdf.getPage(k).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
          var line = '', lines = [], lastY = null;
          tc.items.forEach(function (it) {
            var y = it.transform ? Math.round(it.transform[5]) : null;
            if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ''; }
            line += (line && !/\s$/.test(line) && it.str && !/^\s/.test(it.str) ? ' ' : '') + it.str; lastY = y;
            if (it.hasEOL) { lines.push(line); line = ''; lastY = null; }
          });
          lines.push(line);
          var t = lines.map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean).join('\n');
          parts.push('[page ' + k + ']\n' + t);
          info.textContent = 'Reading page ' + k + ' of ' + n + '…';
          return next();
        });
      }
      return next();
    });
  }
  function load(f) {
    if (!f) return;
    st.name = f.name; st.pages = null;
    if (f.size > 25 * 1024 * 1024) { info.textContent = 'That file is over 25 MB. Please send a smaller PDF, or paste the main text.'; return; }
    var isPdf = /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
    if (!isPdf && !/\.(txt|md|csv|tsv)$/i.test(f.name) && !/^text\//.test(f.type)) {
      info.textContent = 'Please choose a PDF or a text file (.txt, .md, .csv). For Word, PowerPoint or Excel, save as PDF first.'; return;
    }
    info.textContent = 'Reading ' + f.name + ' in your browser…';
    var rd = isPdf ? f.arrayBuffer().then(function (b) { return readPdf(new Uint8Array(b)); }) : f.text().then(function (t) { return { text: t, pages: null }; });
    rd.then(function (r) {
      st.pages = r.pages; ta.value = r.text.trim(); upd();
      var n = ta.value.length;
      var bits = [r.pages ? r.pages + ' pages' : '', fmtN(n) + ' characters of text'].filter(Boolean).join(', ');
      info.innerHTML = '<b>' + esc(f.name) + '</b>: ' + esc(bits) + '. ' +
        (n < MIN ? 'Very little text came out. If it is a scanned PDF or mostly pictures, paste the main points below instead.' :
         n > MAX ? 'That is longer than a free review can take: trim it below to the parts that matter most (the plan, the numbers, the technology).' :
         'Check the text below: it is exactly what will be sent. Delete anything confidential first.');
      $('#rtextbox').open = true;
    }).catch(function () { info.textContent = 'We could not read that file. If it is password-protected or scanned, paste the main text instead.'; });
  }
  file.addEventListener('change', function () { load(file.files[0]); });
  var dz = $('#rdrop');
  ['dragenter', 'dragover'].forEach(function (e) { dz.addEventListener(e, function (ev) { ev.preventDefault(); dz.classList.add('on'); }); });
  ['dragleave', 'drop'].forEach(function (e) { dz.addEventListener(e, function (ev) { ev.preventDefault(); dz.classList.remove('on'); }); });
  dz.addEventListener('drop', function (ev) { var f = ev.dataTransfer && ev.dataTransfer.files[0]; if (f) load(f); });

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
      var pass = function (t) { clearTimeout(late); resolve(t); };
      var stop = function (e) { clearTimeout(late); reject(e); };
      try {
        if (tsId !== null) { window.turnstile.remove(tsId); tsId = null; }
        tsId = window.turnstile.render($('#rtsw'), { sitekey: KEY, size: 'flexible', callback: pass, 'error-callback': function () { stop(new Error('check')); }, 'timeout-callback': function () { stop(new Error('check')); }, 'expired-callback': function () { stop(new Error('check')); } });
      } catch (e) { stop(e); }
    });
  }
  /* The bot-check script is blocked on some networks; say so rather than inviting a retry that cannot work. */
  var BLOCKED = '<b>The bot check cannot load on this network.</b> This page uses Cloudflare Turnstile to keep '
    + 'automated traffic out, and some office, campus and government networks block it. The AI part will not work '
    + 'from here, however many times you try. Everything else on the site does, with no check: the '
    + '<a href="/cases/">case library</a>, the <a href="/routes/">process routes</a>, the '
    + '<a href="/answers/">sourced answers</a>, the <a href="/calc/">calculators</a> and '
    + '<a href="/estimate/">scoring your own estimate</a>. On a phone off the office network, it works normally.';
  function sayBlocked() {
    if (tsBlocked) return; tsBlocked = true;
    var btn = $('button[type=submit]', F); if (btn) btn.disabled = true;
    var w = $('#rtsw');
    if (w) { w.className = 'tsw tsw-off'; w.innerHTML = '<p class="small mb0">' + BLOCKED + '</p>'; }
  }
  if (KEY) {
    var tsN = 0, tsT = setInterval(function () {
      if (window.turnstile) return clearInterval(tsT);
      if (++tsN < 16) return;
      clearInterval(tsT); sayBlocked();
    }, 500);
  }

  /* rendering */
  function inline(t, srcs) {
    var by = {}; (srcs || []).forEach(function (s) { by[s.n] = s; });
    return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\(calc: ([^)]+)\)/g, '<span class="calctag" title="Calculated with a published equation">$1</span>')
      .replace(/\(calc\)/g, '<span class="calctag">calc</span>').replace(/\[(\d+)\]/g, function (m, n) {
        var s = by[n]; return s ? '<a class="cite" href="' + esc(s.url) + '" title="' + esc(s.label) + '"' + (/^https?:/.test(s.url) ? ' rel="noopener"' : '') + '>' + n + '</a>' : '';
      });
  }
  var RATE = { ready: ['Ready for its gate', 'ok'], nearly: ['Nearly: fix the named points', 'mid'], 'not-yet': ['Not yet', 'bad'], unclear: ['Not enough shown to judge', 'mid'] };
  var GS = { shown: ['Shown', 'ok'], partly: ['Partly', 'mid'], 'not-shown': ['Missing', 'bad'], 'not-yet': ['Not yet due', 'na'] };
  var NV = { plausible: 'ok', optimistic: 'mid', unsupported: 'bad', inconsistent: 'bad' };
  var SEATN = { investor: 'Investor', board: 'Board or executive', 'cto-founder': 'Founder, CEO or CTO', engineer: 'Engineer', scientist: 'Scientist', policy: 'Policy or public funder' };
  function gateStrip(j) {
    return '<div class="rgates" role="list">' + j.gates.map(function (g) {
      var s = GS[g.status] || GS['not-shown'];
      return '<div class="rg ' + s[1] + (g.gate === j.gate ? ' at' : '') + '" role="listitem"><span class="rgl">Gate ' + g.gate + (g.gate === j.gate ? ' · here' : '') + '</span><b>' + s[0] + '</b><span class="small">' + inline(g.note, j.sources) + '</span></div>';
    }).join('') + '</div>';
  }
  function findings(j, by) {
    return '<ol class="rfind">' + j.findings.map(function (f) {
      var c = f.case && by[f.case];
      return '<li class="' + f.severity + '"><p class="rfh"><span class="rsev ' + f.severity + '">' + f.severity + '</span>' + (f.claim ? '<span class="rq">' + esc(f.claim) + '</span>' : '') + '</p>' +
        '<p>' + inline(f.issue, j.sources) + '</p>' + (f.evidence ? '<p class="small"><span class="k">Evidence</span>' + inline(f.evidence, j.sources) + (c ? ' <a href="/cases/' + f.case + '/">Case: ' + esc(c.name || c.title) + '</a>' : '') + '</p>' : '') +
        (f.ask ? '<p class="small rask"><span class="k">Ask</span>' + inline(f.ask, j.sources) + '</p>' : '') + '</li>';
    }).join('') + '</ol>';
  }
  function numbers(j) {
    if (!j.numbers.length) return '';
    return '<div class="ablk"><p class="kk">The numbers, checked</p><div class="tablewrap"><table class="rnum"><thead><tr><th>Item</th><th>The document says</th><th>Our check</th><th></th></tr></thead><tbody>' +
      j.numbers.map(function (x) { return '<tr><td><b>' + esc(x.item) + '</b></td><td>' + esc(x.stated) + '</td><td>' + inline(x.check, j.sources) + '</td><td><span class="rpill ' + (NV[x.verdict] || 'mid') + '">' + esc(x.verdict) + '</span></td></tr>'; }).join('') +
      '</tbody></table></div></div>';
  }
  function working(j) {
    var W = (j.working || []).filter(function (w) { return w.name !== 'library_benchmark'; });
    if (!W.length) return '';
    return '<details class="adetail"><summary>Calculator working (' + W.length + ')</summary><ul class="rwk">' + W.map(function (w) {
      var r = w.results || {}, keys = Object.keys(r).filter(function (k) { return typeof r[k] === 'number' || typeof r[k] === 'string'; }).slice(0, 4);
      return '<li><b>' + esc(w.title) + '</b>' + (w.label ? ' <span class="mute">(' + esc(w.label) + ')</span>' : '') + '<br><span class="small">' +
        keys.map(function (k) { return esc(k.replace(/_/g, ' ')) + ': ' + esc(typeof r[k] === 'number' ? r[k].toLocaleString('en-GB', { maximumFractionDigits: 2 }) : r[k]); }).join(' · ') +
        (w.source ? ' · <a href="' + esc(w.source.url) + '" rel="noopener">' + esc(w.source.label) + '</a>' : '') + '</span></li>';
    }).join('') + '</ul></details>';
  }
  function show(j, d) {
    st.last = j;
    var by = {}; d.cases.forEach(function (c) { by[c.slug] = c; });
    var v = j.verdict, r = RATE[v.rating] || RATE.unclear;
    var crit = j.findings.filter(function (f) { return f.severity === 'critical'; }).length, maj = j.findings.filter(function (f) { return f.severity === 'major'; }).length;
    var cases = j.cases.filter(function (s) { return by[s]; }).map(function (s) { var c = by[s]; return '<li><a href="/cases/' + s + '/">' + esc(c.title) + '</a></li>'; }).join('');
    out.innerHTML = '<div class="agrid"><article class="aans"><p class="kick">Red-team review</p><h2>' + esc(j.title) + '</h2>' +
      '<p class="afoot"><b>' + j.findings.length + ' findings</b><span>' + crit + ' critical</span><span>' + maj + ' major</span><span>' + j.sources.length + ' sources</span>' + ((j.working || []).length ? '<span>' + j.working.length + ' calculator runs</span>' : '') + '</p>' +
      (j.seat && SEATN[j.seat] ? '<p class="aseat">Written for: <b>' + SEATN[j.seat] + '</b>' + (j.doc_type ? ' · Read as: ' + esc(j.doc_type) : '') + (j.stage ? ' · Stage: ' + esc(j.stage) : '') + '</p>' : '') +
      '<div class="averd rverd ' + r[1] + '"><p class="kk">' + esc(r[0]) + '</p><p class="avh">' + esc(v.headline) + '</p><p>' + inline(v.summary, j.sources) + '</p>' +
      (j.strengths.length ? '<p class="small mb0"><b>What holds up:</b> ' + j.strengths.map(function (s) { return inline(s, j.sources); }).join(' ') + '</p>' : '') + '</div>' +
      '<div class="ablk"><p class="kk">Against Tesh’s Five Gates</p>' + gateStrip(j) + '</div>' +
      '<div class="ablk"><p class="kk">Findings, most serious first</p>' + findings(j, by) + '</div>' +
      numbers(j) +
      '<div class="apair">' + (j.questions.length ? '<div class="ablk aq5"><p class="kk">Ask these first</p><ol>' + j.questions.map(function (q) { return '<li>' + inline(q, j.sources) + '</li>'; }).join('') + '</ol></div>' : '') +
      (j.missing.length ? '<div class="ablk aflags"><p class="kk">Missing for this stage</p><ul>' + j.missing.map(function (m) { return '<li>' + (m.gate ? '<span class="rpill na">Gate ' + m.gate + '</span> ' : '') + inline(m.item, j.sources) + '</li>'; }).join('') + '</ul></div>' : '') + '</div>' +
      working(j) +
      '<div class="aact"><button type="button" class="btn sm" id="rword">Download the review</button><button type="button" class="btn sm ghost" id="rcopy">Copy</button></div><div id="amk"></div>' +
      (j.sources.length ? '<div class="asrc"><h2 class="side-h">Sources</h2><ol>' + j.sources.map(function (s) { return '<li value="' + s.n + '"><a href="' + esc(s.url) + '"' + (/^https?:/.test(s.url) ? ' rel="noopener"' : '') + '>' + esc(s.label) + '</a></li>'; }).join('') + '</ol></div>' : '') +
      '<p class="note">Written by an AI model from the text of your document, the sources listed and published calculators. It did not see charts or pictures. It can be wrong: check the sources, and treat it as a first, sceptical read, not advice. Your document was not stored.</p></article>' +
      '<aside class="aside">' + (cases ? '<div class="ablk"><h2 class="side-h">Closest cases</h2><ul class="rcases">' + cases + '</ul></div>' : '') +
      '<div class="ablk"><h2 class="side-h">Next</h2><ul class="rcases"><li><a href="/ask/">Ask a follow-up question</a></li><li><a href="/calc/">Rerun the numbers yourself</a></li><li><a href="/read/gates/">Read the gate checklists</a></li></ul></div></aside></div>';
    if (window.FTACC) { var sv = document.createElement('div'); $('.aact', out).parentNode.insertBefore(sv, $('.aact', out).nextSibling);
      window.FTACC.offer(sv, function () { return { title: j.title, headline: (RATE[v.rating] || RATE.unclear)[0] + ': ' + v.headline, kind: 'review', q: '', link: '', facts: null }; }); }
    $('#rcopy').addEventListener('click', function () { var b = $('#rcopy'); navigator.clipboard.writeText(plain(j)).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); }); });
    $('#rword').addEventListener('click', function () { word(j, by); });
    mkWire(j, v);
  }
  // "Draft a brief for this step": offer a manufacturing brief when the document is about making something.
  // Only the review's title goes into the brief; the document's own text never leaves this page.
  function mkWire(j, v) {
    var box = $('#amk'), B = window.FTBRIEF; if (!box || !B) return;
    var text = [j.title, v.headline, v.summary].concat(j.findings.map(function (f) { return f.title || ''; })).join(' '), caps = B.caps(text);
    if (!caps.length) return;
    B.counts(function (c) {
      var n = c ? B.best(c, caps) : 0;
      box.innerHTML = '<div class="amk"><p class="kick">Need a partner to run the next step?</p><p>' + (n ? '<b>' + n + ' contract manufacturer profiles</b> on First Tonne match this work. ' : '') +
        'Turn it into a manufacturing brief in two minutes. Manufacturers see it without your name; you choose whom to meet.</p><button type="button" class="btn sm btn-brief" id="amkgo">Draft a brief for this step</button></div>';
      $('#amkgo').addEventListener('click', function () { B.go({ product: j.title, steps: caps, scale: B.scale(j.stage || ''), title: j.title, from: 'review' }); });
    });
  }
  function strip(t) { return String(t || '').replace(/\*\*/g, '').replace(/\(calc: ([^)]+)\)/g, '($1)'); }
  function plain(j) {
    var v = j.verdict, r = RATE[v.rating] || RATE.unclear;
    var t = j.title.toUpperCase() + '\nRed-team review from First Tonne\n\n' + r[0] + ': ' + v.headline + '\n' + strip(v.summary) + '\n';
    if (j.strengths.length) t += '\nWHAT HOLDS UP\n' + j.strengths.map(function (s) { return '- ' + strip(s); }).join('\n') + '\n';
    t += '\nGATES\n' + j.gates.map(function (g) { return 'Gate ' + g.gate + ': ' + (GS[g.status] || GS['not-shown'])[0] + '. ' + strip(g.note); }).join('\n') + '\n';
    t += '\nFINDINGS\n' + j.findings.map(function (f, i) { return (i + 1) + '. [' + f.severity.toUpperCase() + '] ' + (f.claim ? '"' + f.claim + '" ' : '') + strip(f.issue) + (f.evidence ? '\n   Evidence: ' + strip(f.evidence) : '') + (f.ask ? '\n   Ask: ' + strip(f.ask) : ''); }).join('\n') + '\n';
    if (j.numbers.length) t += '\nTHE NUMBERS\n' + j.numbers.map(function (x) { return '- ' + x.item + ': ' + x.stated + ' -> ' + x.verdict + '. ' + strip(x.check); }).join('\n') + '\n';
    if (j.questions.length) t += '\nASK THESE FIRST\n' + j.questions.map(function (q, i) { return (i + 1) + '. ' + strip(q); }).join('\n') + '\n';
    if (j.missing.length) t += '\nMISSING FOR THIS STAGE\n' + j.missing.map(function (m) { return '- ' + (m.gate ? '(Gate ' + m.gate + ') ' : '') + strip(m.item); }).join('\n') + '\n';
    t += '\nSources\n' + j.sources.map(function (s) { return '[' + s.n + '] ' + s.label + ' ' + (/^https?:/.test(s.url) ? s.url : location.origin + s.url); }).join('\n');
    return t + '\n\nWritten by an AI model from the document text, the sources above and published calculators. It can be wrong; check the sources.\n';
  }
  function word(j, by) {
    var abs = function (u) { return /^https?:/.test(u) ? u : location.origin + u; };
    var srcBy = {}; j.sources.forEach(function (s) { srcBy[s.n] = s; });
    var cite = function (t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\(calc: ([^)]+)\)/g, '<i>($1)</i>').replace(/\[(\d+)\]/g, function (m, n) { return srcBy[n] ? '<sup>[' + n + ']</sup>' : ''; }); };
    var v = j.verdict, r = RATE[v.rating] || RATE.unclear;
    var h = '<html><head><meta charset="utf-8"><title>' + esc(j.title) + '</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#111}h1{font-size:18pt;margin:0}h2{font-size:13pt;color:#0A7E8C;border-bottom:1px solid #0A7E8C;margin-top:18pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:4pt;vertical-align:top;font-size:10pt}th{background:#E8FBFD;text-align:left}.v{background:#E8FBFD;padding:8pt;border-left:4pt solid #0A7E8C}.m{font-size:9pt;color:#555}</style></head><body>' +
      '<p class="m">FIRST TONNE · RED-TEAM REVIEW</p><h1>' + esc(j.title) + '</h1>' +
      '<div class="v"><p><b>' + esc(r[0]) + ': ' + esc(v.headline) + '</b></p><p>' + cite(v.summary) + '</p></div>' +
      (j.strengths.length ? '<h2>What holds up</h2><ul>' + j.strengths.map(function (s) { return '<li>' + cite(s) + '</li>'; }).join('') + '</ul>' : '') +
      '<h2>Against the Five Gates</h2><table><tr><th>Gate</th><th>Status</th><th>Note</th></tr>' + j.gates.map(function (g) { return '<tr><td>' + g.gate + (g.gate === j.gate ? ' (here)' : '') + '</td><td>' + (GS[g.status] || GS['not-shown'])[0] + '</td><td>' + cite(g.note) + '</td></tr>'; }).join('') + '</table>' +
      '<h2>Findings</h2><table><tr><th>Severity</th><th>Claim</th><th>Issue and evidence</th><th>Ask</th></tr>' + j.findings.map(function (f) { return '<tr><td>' + f.severity + '</td><td>' + esc(f.claim) + '</td><td>' + cite(f.issue) + (f.evidence ? '<br><i>' + cite(f.evidence) + '</i>' : '') + (f.case && by[f.case] ? '<br>Case: ' + esc(by[f.case].title) : '') + '</td><td>' + cite(f.ask) + '</td></tr>'; }).join('') + '</table>' +
      (j.numbers.length ? '<h2>The numbers, checked</h2><table><tr><th>Item</th><th>Stated</th><th>Check</th><th>Verdict</th></tr>' + j.numbers.map(function (x) { return '<tr><td>' + esc(x.item) + '</td><td>' + esc(x.stated) + '</td><td>' + cite(x.check) + '</td><td>' + esc(x.verdict) + '</td></tr>'; }).join('') + '</table>' : '') +
      (j.questions.length ? '<h2>Ask these first</h2><ol>' + j.questions.map(function (q) { return '<li>' + cite(q) + '</li>'; }).join('') + '</ol>' : '') +
      (j.missing.length ? '<h2>Missing for this stage</h2><ul>' + j.missing.map(function (m) { return '<li>' + (m.gate ? '(Gate ' + m.gate + ') ' : '') + cite(m.item) + '</li>'; }).join('') + '</ul>' : '') +
      '<h2>Sources</h2><ol class="m">' + j.sources.map(function (s) { return '<li><a href="' + esc(abs(s.url)) + '">' + esc(s.label) + '</a></li>'; }).join('') + '</ol>' +
      '<p class="m">Written by an AI model on ' + location.host + ' from the document text, the sources above and published calculators. It did not see charts or pictures. It can be wrong; check the sources. Not investment, legal or safety advice.</p></body></html>';
    var url = URL.createObjectURL(new Blob(['﻿' + h], { type: 'application/msword' })), l = document.createElement('a');
    l.href = url; l.download = (j.title || 'review').replace(/[^\w\- ]+/g, '').slice(0, 60).trim().replace(/\s+/g, '-') + '-review.doc';
    document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* send */
  var STEPS = ['Reading your document', 'Finding the closest cases and reports', 'Running the numbers', 'Checking each gate', 'Writing the review'];
  F.addEventListener('submit', function (e) {
    e.preventDefault();
    var doc = ta.value.trim();
    if (doc.length < MIN) { info.textContent = 'Please add a document or paste at least a few paragraphs (400 characters or more).'; $('#rtextbox').open = true; return; }
    if (doc.length > MAX) { info.textContent = 'Please trim the text to ' + fmtN(MAX) + ' characters: keep the plan, the numbers and the technology.'; $('#rtextbox').open = true; return; }
    res.hidden = false;
    if (!API) { out.innerHTML = '<div class="ai"><p class="mb0">The reviewer is switching on shortly. Meanwhile, <a href="/ask/">ask the assistant</a> about your project.</p></div>'; return; }
    var btn = $('button[type=submit]', F); btn.disabled = true;
    out.innerHTML = '<div class="ai athink"><p class="mb0"><span class="spin"></span> <span id="rstep">' + STEPS[0] + '</span>… <span class="mute small">about a minute</span></p></div>';
    res.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var si = 0, tick = setInterval(function () { var el = document.getElementById('rstep'); if (!el) return clearInterval(tick); si = Math.min(si + 1, STEPS.length - 1); el.textContent = STEPS[si]; }, 9000);
    Promise.all([token(), lib()]).then(function (r) {
      return fetch(API, { method: 'POST', headers: authH(),
        body: JSON.stringify({ doc: doc, kind: st.kind, role: st.role, focus: $('#rfocus').value.trim(), pages: st.pages, token: r[0] }) });
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
      .then(function (x) {
        if (x.status === 401) throw new Error('signin');
        if (x.j && x.j.code === 'allowance' && window.FTBRIEF) { out.innerHTML = window.FTBRIEF.allowance('review', { notes: $('#rfocus').value.trim(), from: 'review' }); return; }
        if (!x.ok) throw new Error(x.j && x.j.message || 'The reviewer is not available right now.');
        return lib().then(function (d) { show(x.j, d); });
      }).catch(function (err) {
        if (err && err.message === 'blocked') { sayBlocked(); out.innerHTML = '<div class="ai"><p class="mb0">' + BLOCKED + '</p></div>'; return; }
        if (err && err.message === 'signin') { out.innerHTML = '<div class="ai"><p class="mb0">' + SIGNIN() + '</p></div>'; return; }
        out.innerHTML = '<div class="ai"><p class="mb0">' + esc(err && err.message === 'check' ? 'The bot check did not complete. Please try again.' : (err && err.message) || 'Something went wrong. Please try again.') + '</p></div>';
      }).then(function () { clearInterval(tick); btn.disabled = false; });
  });
  upd();
})();
