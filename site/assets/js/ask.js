/* The scale-up assistant on /ask/. Sends the question to the AI service, which searches the library and answers
   with numbered sources. Nothing is stored here except the last question in this tab (sessionStorage). */
(function () {
  var F = document.getElementById('aform'); if (!F) return;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var ta = $('#aq'), count = $('#acount'), res = $('#ares'), out = $('#aout');
  var API = F.dataset.api, KEY = F.dataset.sitekey;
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
  if (p.get('case')) state.context = { kind: 'case', slug: p.get('case') };
  else if (p.get('page')) state.context = { kind: 'page', url: p.get('page') };
  if (p.get('role')) setRole(p.get('role'));
  if (p.get('job')) { var jb = $('.ajob[data-job="' + p.get('job') + '"]'); if (jb) jb.click(); }
  var pre = p.get('q') || sessionStorage.getItem('ft-ask'); sessionStorage.removeItem('ft-ask');
  if (state.context) {
    var note = document.createElement('p'); note.className = 'small mute actx';
    note.textContent = state.context.kind === 'case' ? 'Asking about this case: the assistant will read it first.' : 'Asking about the page you came from: the assistant will read it first.';
    F.insertBefore(note, ta);
  }
  if (pre) { ta.value = pre; ta.dispatchEvent(new Event('input')); }

  /* bot check */
  var tsId = null;
  function token() {
    return new Promise(function (resolve, reject) {
      if (!KEY || !window.turnstile) return resolve('');
      try {
        if (tsId !== null) { window.turnstile.remove(tsId); tsId = null; }
        tsId = window.turnstile.render($('#atsw'), { sitekey: KEY, size: 'flexible', callback: resolve, 'error-callback': function () { reject(new Error('check')); } });
      } catch (e) { reject(e); }
    });
  }

  /* rendering */
  function inline(t, srcs) {
    var by = {}; (srcs || []).forEach(function (s) { by[s.n] = s; });
    return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[(\d+)\]/g, function (m, n) {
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
  var LAB = function (k) { return k.replace(/_/g, ' ').replace(/\busd\b/g, 'USD').replace(/\bpct\b/g, '%').replace(/ per t$/, ' per tonne').replace(/^./, function (c) { return c.toUpperCase(); }); };
  var VAL = function (v) { return typeof v === 'number' ? v.toLocaleString('en-GB') : typeof v === 'boolean' ? (v ? 'yes' : 'no') : Array.isArray(v) ? v.join(', ') : v && typeof v === 'object' ? Object.keys(v).map(function (k) { return k + ' ' + v[k]; }).join(', ') : String(v); };
  function working(j) {
    if (!j.working || !j.working.length) return '';
    return '<div class="awork"><h2 class="side-h">The working</h2>' + j.working.map(function (w) {
      var rows = function (o) { return Object.keys(o).filter(function (k) { return o[k] !== null && o[k] !== ''; }).map(function (k) { return '<tr><th>' + esc(LAB(k)) + '</th><td>' + esc(VAL(o[k])) + '</td></tr>'; }).join(''); };
      var src = w.source || {};
      return '<details class="calc"><summary><b>' + esc(w.title) + '</b> · ' + esc(Object.keys(w.results).slice(0, 2).map(function (k) { return LAB(k) + ': ' + VAL(w.results[k]); }).join(' · ')) + '</summary>' +
        '<table><tbody><tr><td colspan="2" class="mute">Inputs</td></tr>' + rows(w.inputs) + '<tr><td colspan="2" class="mute">Results</td></tr>' + rows(w.results) + '</tbody></table>' +
        (w.notes || []).map(function (n) { return '<p class="small">' + esc(n) + '</p>'; }).join('') +
        '<p class="small mute">Method: ' + (src.url ? '<a href="' + esc(src.url) + '"' + (/^https?:/.test(src.url) ? ' rel="noopener"' : '') + '>' + esc(src.label) + '</a>' : esc(src.label || '')) + '. Try it yourself on the <a href="/calc/">calculators page</a>.</p></details>';
    }).join('') + '</div>';
  }
  var TAGS = [['saved-time', 'Saved me time'], ['needed-numbers', 'Needed more numbers'], ['missing-case', 'Missed a case or source'],
    ['too-general', 'Too general'], ['too-long', 'Too long'], ['something-wrong', 'Something looks wrong']];
  function fbBox() {
    return '<div class="afb" id="afb"><span class="small">Was this useful?</span> <button type="button" class="btn sm ghost" data-v="up" aria-label="Yes, useful">Yes</button> ' +
      '<button type="button" class="btn sm ghost" data-v="down" aria-label="No, not useful">No</button><div class="afbt" hidden><p class="small mute">Anything to add? Tap any that apply. We keep only these taps, never your question.</p>' +
      TAGS.map(function (t) { return '<button type="button" class="afbtag" aria-pressed="false" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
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
        body: JSON.stringify({ vote: vote, job: state.job, role: state.role, tags: tags, calcs: (j.working || []).map(function (w) { return w.name; }).filter(Boolean) }) }).catch(function () {});
      box.querySelector('.afbt').hidden = true; all('[data-v]').forEach(function (x) { x.disabled = true; }); box.querySelector('.afbok').hidden = false;
    });
  }
  function show(j, d) {
    state.last = j;
    var srcs = j.sources.length ? '<div class="asrc"><h2 class="side-h">Sources</h2><ol>' + j.sources.map(function (s) {
      return '<li value="' + s.n + '"><a href="' + esc(s.url) + '"' + (/^https?:/.test(s.url) ? ' rel="noopener"' : '') + '>' + esc(s.label) + '</a></li>'; }).join('') + '</ol></div>' : '';
    var fu = j.follow_ups.length ? '<div class="afu"><h2 class="side-h">Ask next</h2>' + j.follow_ups.map(function (f) { return '<button type="button" class="afq">' + esc(f) + '</button>'; }).join('') + '</div>' : '';
    out.innerHTML = '<div class="agrid"><article class="aans" id="aans"><p class="kick">Answer</p><h2>' + esc(j.title) + '</h2>' + blocks(j) +
      fbBox() + '<div class="aact"><button type="button" class="btn sm ghost" id="acopy">Copy</button><button type="button" class="btn sm ghost" id="aword">Download as Word</button></div>' +
      working(j) + srcs + '<p class="note">Written by an AI model from the sources listed. It can be wrong: check the sources before relying on it. This is not advice.</p></article>' +
      '<aside class="aside">' + next(j, d) + fu + '</aside></div>';
    fbWire(j); $('#acopy').addEventListener('click', copy); $('#aword').addEventListener('click', word);
    $$('.afq').forEach(function (b) { b.addEventListener('click', function () { state.prev = { q: state.q, title: j.title }; ta.value = b.textContent; ta.dispatchEvent(new Event('input')); F.scrollIntoView({ behavior: 'smooth' }); ta.focus(); }); });
    res.hidden = false; res.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function plain(j) {
    var t = j.title + '\n\n', srcs = {}; j.sources.forEach(function (s) { srcs[s.n] = s; });
    j.blocks.forEach(function (b) { t += (b.kind === 'heading' ? '\n' + b.text.toUpperCase() : b.kind === 'para' ? b.text : '- ' + b.text) + '\n'; });
    (j.working || []).forEach(function (w) { t += '\n' + w.title + ': ' + Object.keys(w.results).map(function (k) { return LAB(k) + ' ' + VAL(w.results[k]); }).join('; ') + ' (method: ' + (w.source || {}).label + ')'; });
    t += '\n\nSources\n' + j.sources.map(function (s) { return '[' + s.n + '] ' + s.label + ' ' + (/^https?:/.test(s.url) ? s.url : location.origin + s.url); }).join('\n');
    return t + '\n\nFrom the scale-up assistant at ' + location.origin + '/ask/ (AI-written; check the sources).';
  }
  function copy() {
    var b = $('#acopy'); navigator.clipboard.writeText(plain(state.last)).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); });
  }
  function word() {
    var j = state.last, a = $('#aans').cloneNode(true); $$('.aact,.note,.afb', a).forEach(function (x) { x.remove(); });
    $$('a', a).forEach(function (x) { if (!/^https?:/.test(x.getAttribute('href'))) x.setAttribute('href', location.origin + x.getAttribute('href')); });
    var doc = '<html><head><meta charset="utf-8"><title>' + esc(j.title) + '</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}h2{font-size:16pt}h3{font-size:13pt}a.cite{vertical-align:super;font-size:8pt}</style></head><body>' +
      a.innerHTML + '<p style="color:#666;font-size:9pt">From the scale-up assistant at ' + location.origin + '/ask/. Written by an AI model from the sources listed; check them before relying on it.</p></body></html>';
    var url = URL.createObjectURL(new Blob(['﻿', doc], { type: 'application/msword' }));
    var l = document.createElement('a'); l.href = url; l.download = j.title.replace(/[^\w\- ]+/g, '').slice(0, 60).trim().replace(/\s+/g, '-') + '.doc';
    document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* ask */
  F.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = ta.value.trim();
    if (q.length < 15) { count.textContent = 'Please write a sentence or two.'; ta.focus(); return; }
    if (!API) { out.innerHTML = '<div class="ai"><p class="mb0">The assistant is switching on shortly. Meanwhile, <a href="/cases/match/">find similar cases</a> or <a href="/library/">read the books</a>.</p></div>'; res.hidden = false; return; }
    var btn = $('button[type=submit]', F); btn.disabled = true; state.q = q;
    out.innerHTML = '<div class="ai"><p class="mb0"><span class="spin"></span>Searching the books, cases and audits, then writing your answer. This takes about 20 to 40 seconds&hellip;</p></div>'; res.hidden = false;
    res.scrollIntoView({ behavior: 'smooth', block: 'start' });
    Promise.all([token(), lib()]).then(function (r) {
      return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: q, role: state.role, job: state.job, context: state.context, prev: state.prev, token: r[0] }) });
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (!x.ok) throw new Error(x.j && x.j.message ? x.j.message : 'The assistant is not available right now.');
        show(x.j, DATA); state.prev = null;
      }).catch(function (err) {
        out.innerHTML = '<div class="ai"><p class="mb0">' + esc(err.message && err.message !== 'check' ? err.message : 'The bot check did not complete. Please try again.') + ' <a href="/cases/match/">Find similar cases instead</a>.</p></div>';
      }).then(function () { btn.disabled = false; });
  });
})();
