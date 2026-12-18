/* The funding application kit on /funding/kit/. The reader picks a call and describes the project; the AI service
   drafts the scale-up sections. Nothing typed here is stored: not on this page, not on the service. */
(function () {
  var F = document.getElementById('kform'); if (!F) return;
  function authH() { var h = { 'Content-Type': 'application/json' }, s = ''; try { s = localStorage.getItem('ft-sess') || ''; } catch (e) {} if (s) h.Authorization = 'Bearer ' + s; return h; }
  var SIGNIN = function () { return 'The funding kit needs a free account. <a href="/me/?next=' + encodeURIComponent(location.pathname + location.search) + '">Sign in free</a>, then come back: what you typed stays on this page.'; };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var API = F.dataset.api, KEY = F.dataset.sitekey, BASE = API.replace(/\/kit$/, '');
  var res = $('#kres'), out = $('#kout'), sel = $('#kcall'), DATA = null, PROJ = [];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lib() { return DATA ? Promise.resolve(DATA) : fetch('/cases/data.json').then(function (r) { return r.json(); }).then(function (d) { DATA = d; return d; }).catch(function () { return { cases: [] }; }); }
  var val = function (id) { var el = $('#' + id); return el ? el.value.trim() : ''; };

  /* The call: from the link (?call=), else the list; "another call" asks for the funder by name. */
  var q = new URLSearchParams(location.search).get('call');
  if (q && sel.querySelector('option[value="' + q.replace(/[^\w-]/g, '') + '"]')) sel.value = q;
  function other() { $('#kother').hidden = !!sel.value; }
  sel.addEventListener('change', other); other();

  /* Keep what the reader typed if they leave to sign in. Kept in this tab only, and cleared after a draft. */
  var KEEP = ['kcall', 'kfunder', 'kcrit', 'kname', 'kstage', 'ksector', 'ktech', 'kwork', 'knum', 'kteam', 'kpart', 'kbud', 'ktime'];
  function keep() { var o = {}; KEEP.forEach(function (k) { o[k] = val(k); }); try { sessionStorage.setItem('ft-kit', JSON.stringify(o)); } catch (e) {} }
  try { var kept = JSON.parse(sessionStorage.getItem('ft-kit') || 'null'); if (kept) { KEEP.forEach(function (k) { if (kept[k] && $('#' + k) && !(k === 'kcall' && q)) $('#' + k).value = kept[k]; }); other(); } } catch (e) {}
  F.addEventListener('input', keep); F.addEventListener('change', keep);

  /* Start from a saved project file, when the reader has one. */
  function projects() {
    if (!window.FTACC || !window.FTACC.projects) return;
    window.FTACC.projects().then(function (ps) {
      PROJ = ps || []; if (!PROJ.length) return;
      var p = $('#kpick');
      p.innerHTML = '<option value="">Choose a project file</option>' + PROJ.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>'; }).join('');
      $('#kproj').hidden = false;
      p.addEventListener('change', function () {
        var x = PROJ.filter(function (y) { return y.id === p.value; })[0]; if (!x) return;
        $('#kname').value = x.name || '';
        if (x.facts && x.facts.stage) $('#kstage').value = x.facts.stage;
        if (x.facts && x.facts.sector) $('#ksector').value = x.facts.sector;
        if (x.summary && !val('ktech')) $('#ktech').value = x.summary;
        keep();
      });
    });
  }
  if (window.FTACC) projects(); else window.addEventListener('load', projects);

  /* The bot check, as on the reviewer. */
  var tsId = null;
  function token() {
    return new Promise(function (resolve, reject) {
      if (!KEY) return resolve('');
      if (!window.turnstile) return reject(new Error('blocked'));
      var late = setTimeout(function () { reject(new Error('check')); }, 25000);
      var pass = function (t) { clearTimeout(late); resolve(t); }, stop = function (e) { clearTimeout(late); reject(e); };
      try {
        if (tsId !== null) { window.turnstile.remove(tsId); tsId = null; }
        tsId = window.turnstile.render($('#ktsw'), { sitekey: KEY, size: 'flexible', callback: pass, 'error-callback': function () { stop(new Error('check')); }, 'timeout-callback': function () { stop(new Error('check')); }, 'expired-callback': function () { stop(new Error('check')); } });
      } catch (e) { stop(e); }
    });
  }
  var BLOCKED = '<b>The bot check cannot load on this network.</b> Some office and campus networks block Cloudflare Turnstile, so the kit cannot run from here. On a phone off the office network it works normally.';

  /* rendering */
  function inline(t, srcs) {
    var by = {}; (srcs || []).forEach(function (s) { by[s.n] = s; });
    return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\[(ADD|add|Add):?\s*([^\]]+)\]/g, '<mark class="kadd">[ADD: $2]</mark>')
      .replace(/\[(\d+)\]/g, function (m, n) { var s = by[n]; return s ? '<a class="cite" href="' + esc(s.url) + '" title="' + esc(s.label) + '"' + (/^https?:/.test(s.url) ? ' rel="noopener"' : '') + '>' + n + '</a>' : ''; });
  }
  var FIT = { strong: ['Strong fit', 'ok'], possible: ['Possible fit: check the named points', 'mid'], weak: ['Weak fit', 'bad'], unclear: ['Fit unclear from what we have', 'mid'] };
  var CK = { ok: ['Fits', 'ok'], check: ['Check', 'mid'], gap: ['Gap', 'bad'] };
  var PARTNER = { 'contract-manufacturer': 'Contract manufacturer', 'process-development': 'Process development house', 'analytical-lab': 'Analytical lab', 'pilot-plant': 'Pilot plant' };
  var LV = { low: 'Low', medium: 'Medium', high: 'High' };
  function sec(k, title, body) { return body ? '<div class="ablk ksec" id="k-' + k + '"><p class="kk">' + title + '</p>' + body + '</div>' : ''; }
  function show(j, d) {
    var S = j.sources, by = {}; (d.cases || []).forEach(function (c) { by[c.slug] = c; });
    var f = FIT[j.fit.rating] || FIT.unclear, r = j.readiness, adds = j.to_add.length;
    var html = '<div class="agrid"><article class="aans kans"><p class="kick">Funding application kit</p><h2>' + esc(j.title) + '</h2>' +
      '<p class="afoot"><b>' + esc(j.call.title) + '</b>' + (j.call.funder && j.call.funder !== j.call.title ? '<span>' + esc(j.call.funder) + '</span>' : '') + '<span>' + adds + ' gaps to fill</span><span>' + S.length + ' sources</span></p>' +
      '<div class="averd rverd ' + f[1] + '"><p class="kk">' + esc(f[0]) + '</p><p>' + inline(j.fit.summary, S) + '</p>' +
      (j.fit.checks.length ? '<ul class="kchecks">' + j.fit.checks.map(function (c) { var x = CK[c.status] || CK.check; return '<li><span class="rpill ' + x[1] + '">' + x[0] + '</span> <b>' + esc(c.item) + '</b>: ' + inline(c.note, S) + '</li>'; }).join('') + '</ul>' : '') + '</div>' +
      sec('summary', 'Project summary', j.summary ? '<p>' + inline(j.summary, S) + '</p>' : '') +
      sec('objectives', 'Objectives', j.objectives.length ? '<ol>' + j.objectives.map(function (o) { return '<li><b>' + inline(o.objective, S) + '</b><br><span class="small">Target: ' + inline(o.target, S) + '</span></li>'; }).join('') + '</ol>' : '') +
      sec('work', 'Work plan', j.work_packages.length ? '<div class="kwps">' + j.work_packages.map(function (w, i) {
        return '<div class="kwp"><p class="kwph"><span class="kwpn">WP' + (i + 1) + '</span> <b>' + esc(w.name) + '</b> <span class="mute small">' + esc(w.months) + '</span></p><p class="small">' + inline(w.goal, S) + '</p>' +
          (w.tasks.length ? '<ul class="small">' + w.tasks.map(function (t) { return '<li>' + inline(t, S) + '</li>'; }).join('') + '</ul>' : '') +
          '<p class="small"><span class="k">Deliverable</span> ' + inline(w.deliverable, S) + '</p></div>'; }).join('') + '</div>' : '') +
      sec('milestones', 'Milestones tied to the risks they retire', j.milestones.length ? '<div class="tablewrap"><table class="rnum"><thead><tr><th>When</th><th>Milestone</th><th>Go or no-go test</th><th>Risk retired</th></tr></thead><tbody>' +
        j.milestones.map(function (m) { return '<tr><td>' + esc(m.when) + '</td><td><b>' + esc(m.name) + '</b></td><td>' + inline(m.criterion, S) + '</td><td>' + inline(m.retires, S) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') +
      sec('risks', 'Risk register', j.risks.length ? '<div class="tablewrap"><table class="rnum"><thead><tr><th>Risk</th><th>Likelihood</th><th>Impact</th><th>Mitigation</th></tr></thead><tbody>' +
        j.risks.map(function (x) { var c = x.case && by[x.case]; return '<tr><td><span class="rpill na">' + esc(x.area) + '</span> ' + inline(x.risk, S) + (c ? '<br><a class="small" href="/cases/' + x.case + '/">Case: ' + esc(c.title) + '</a>' : '') + '</td><td>' + LV[x.likelihood] + '</td><td>' + LV[x.impact] + '</td><td>' + inline(x.mitigation, S) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') +
      sec('readiness', 'Readiness', (r.now || r.have.length) ? '<p>' + (r.gate_now ? '<span class="rpill mid">Gate ' + r.gate_now + ' now</span> ' : '') + (r.gate_target ? '<span class="rpill ok">Gate ' + r.gate_target + ' at the end</span> ' : '') + inline(r.now, S) + '</p>' +
        '<div class="apair">' + (r.have.length ? '<div><p class="small"><b>Evidence you have</b></p><ul class="small">' + r.have.map(function (x) { return '<li>' + inline(x, S) + '</li>'; }).join('') + '</ul></div>' : '') +
        (r.gaps.length ? '<div><p class="small"><b>Gaps a reviewer will notice</b></p><ul class="small">' + r.gaps.map(function (x) { return '<li>' + inline(x, S) + '</li>'; }).join('') + '</ul></div>' : '') + '</div>' : '') +
      sec('market', 'Path to market', j.path_to_market.text ? '<p>' + inline(j.path_to_market.text, S) + '</p>' + (j.path_to_market.partners.length ? '<ul class="small">' + j.path_to_market.partners.map(function (p) { return '<li><b>' + PARTNER[p.partner] + '</b>: ' + inline(p.role, S) + '</li>'; }).join('') + '</ul>' : '') : '') +
      sec('budget', 'Budget categories', j.budget.length ? '<div class="tablewrap"><table class="rnum"><thead><tr><th>Category</th><th>What it covers</th><th>How to justify it</th></tr></thead><tbody>' +
        j.budget.map(function (b) { return '<tr><td><b>' + esc(b.category) + '</b></td><td>' + inline(b.covers, S) + '</td><td>' + inline(b.justify, S) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') +
      sec('questions', 'What reviewers will ask', j.reviewer_questions.length ? '<ol>' + j.reviewer_questions.map(function (x) { return '<li><b>' + inline(x.question, S) + '</b><br><span class="small">' + inline(x.hint, S) + '</span></li>'; }).join('') + '</ol>' : '') +
      '<div class="aact"><button type="button" class="btn sm" id="kword">Download as Word</button><button type="button" class="btn sm ghost" id="kcopy">Copy all</button></div>' +
      '<div class="kpay" id="kpay"><p class="small mb0"><b>After the beta, a kit costs USD 99.</b> Would you pay that for this draft?</p><div class="mrow"><button type="button" class="btn sm ghost" data-w="kit-yes">Yes, it is worth it</button><button type="button" class="btn sm ghost" data-w="kit-no">Not at that price</button></div></div>' +
      '<div id="ksave"></div><div id="amk"></div>' +
      (S.length ? '<div class="asrc"><h2 class="side-h">Sources</h2><ol>' + S.map(function (s) { return '<li value="' + s.n + '"><a href="' + esc(s.url) + '"' + (/^https?:/.test(s.url) ? ' rel="noopener"' : '') + '>' + esc(s.label) + '</a></li>'; }).join('') + '</ol></div>' : '') +
      '<p class="note">A first draft by an AI model from what you typed, the call and the sources listed. It does not know your funder&rsquo;s template or scoring weights beyond what you gave it, and it can be wrong: check every claim, fill every placeholder, and follow the funder&rsquo;s own rules. What you typed was not stored.</p></article>' +
      '<aside class="aside">' + (adds ? '<div class="ablk kadds"><h2 class="side-h">Fill these before you submit</h2><ol class="small">' + j.to_add.map(function (x) { return '<li>' + esc(x.replace(/^\[?ADD:?\s*/i, '').replace(/\]$/, '')) + '</li>'; }).join('') + '</ol></div>' : '') +
      (j.cases.length ? '<div class="ablk"><h2 class="side-h">Closest cases</h2><ul class="rcases">' + j.cases.filter(function (s) { return by[s]; }).map(function (s) { return '<li><a href="/cases/' + s + '/">' + esc(by[s].title) + '</a></li>'; }).join('') + '</ul></div>' : '') +
      '<div class="ablk"><h2 class="side-h">Next</h2><ul class="rcases">' + (j.call.url ? '<li><a href="' + esc(j.call.url) + '" rel="noopener">Open the call on the funder&rsquo;s site</a></li>' : '') + '<li><a href="/review/">Red-team your finished application</a></li><li><a href="/funding/">Other open calls</a></li></ul>' +
      (typeof j.left === 'number' ? '<p class="small mute">' + j.left + ' of ' + j.per_month + ' free kits left this month.</p>' : '') + '</div></aside></div>';
    out.innerHTML = html;
    $('#kword').addEventListener('click', function () { word(j, by); });
    $('#kcopy').addEventListener('click', function () { var b = $('#kcopy'); navigator.clipboard.writeText(plain(j)).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy all'; }, 1500); }); });
    [].forEach.call(out.querySelectorAll('#kpay button'), function (b) { b.addEventListener('click', function () {
      fetch(BASE + '/makers/interest', { method: 'POST', headers: authH(), body: JSON.stringify({ what: b.dataset.w, where: 'kit' }) }).catch(function () {});
      $('#kpay').innerHTML = '<p class="small mb0">Thank you. That helps us set the price fairly.</p>';
    }); });
    if (window.FTACC) window.FTACC.offer($('#ksave'), function () { return { title: j.title, headline: 'Funding kit: ' + j.call.title, kind: 'kit', q: '', link: '', facts: null }; });
    brief(j);
  }
  // The draft names outside partners: offer to turn the next step into a brief. Only the title goes into it.
  function brief(j) {
    var box = $('#amk'), B = window.FTBRIEF; if (!box || !B || !j.path_to_market.partners.length) return;
    box.innerHTML = '<div class="amk"><p class="kick">De-risk and accelerate the funded work</p><p>Your plan names outside partners. Send a free brief to the contract manufacturers, labs, pilot plants and R&amp;D houses that fit; they see it without your name and you choose whom to meet. A named partner also strengthens the application.</p><button type="button" class="btn sm btn-brief" id="amkgo">Draft a brief</button></div>';
    $('#amkgo').addEventListener('click', function () { B.go({ product: val('kname') || j.title, steps: B.caps([val('ktech'), val('kwork')].join(' ')), scale: B.scale(val('kstage')), title: j.title, from: 'kit' }); });
  }
  function strip(t) { return String(t || '').replace(/\*\*/g, ''); }
  function plain(j) {
    var t = j.title.toUpperCase() + '\nFunding application draft, First Tonne\nCall: ' + j.call.title + '\n\n';
    t += 'FIT TO THE CALL: ' + (FIT[j.fit.rating] || FIT.unclear)[0] + '\n' + strip(j.fit.summary) + '\n' + j.fit.checks.map(function (c) { return '- ' + (CK[c.status] || CK.check)[0] + ': ' + c.item + '. ' + strip(c.note); }).join('\n') + '\n';
    t += '\nPROJECT SUMMARY\n' + strip(j.summary) + '\n';
    t += '\nOBJECTIVES\n' + j.objectives.map(function (o, i) { return (i + 1) + '. ' + strip(o.objective) + ' Target: ' + strip(o.target); }).join('\n') + '\n';
    t += '\nWORK PLAN\n' + j.work_packages.map(function (w, i) { return 'WP' + (i + 1) + ' ' + w.name + ' (' + w.months + ')\n   Goal: ' + strip(w.goal) + '\n' + w.tasks.map(function (x) { return '   - ' + strip(x); }).join('\n') + '\n   Deliverable: ' + strip(w.deliverable); }).join('\n') + '\n';
    t += '\nMILESTONES\n' + j.milestones.map(function (m) { return '- ' + m.when + ' ' + m.name + ': ' + strip(m.criterion) + ' (retires: ' + strip(m.retires) + ')'; }).join('\n') + '\n';
    t += '\nRISK REGISTER\n' + j.risks.map(function (x) { return '- [' + x.area + ', likelihood ' + x.likelihood + ', impact ' + x.impact + '] ' + strip(x.risk) + '\n   Mitigation: ' + strip(x.mitigation); }).join('\n') + '\n';
    var r = j.readiness; t += '\nREADINESS\n' + (r.gate_now ? 'Gate ' + r.gate_now + ' now' + (r.gate_target ? ', Gate ' + r.gate_target + ' at the end. ' : '. ') : '') + strip(r.now) + '\n' + r.have.map(function (x) { return '+ ' + strip(x); }).join('\n') + '\n' + r.gaps.map(function (x) { return '- Gap: ' + strip(x); }).join('\n') + '\n';
    t += '\nPATH TO MARKET\n' + strip(j.path_to_market.text) + '\n' + j.path_to_market.partners.map(function (p) { return '- ' + PARTNER[p.partner] + ': ' + strip(p.role); }).join('\n') + '\n';
    t += '\nBUDGET CATEGORIES\n' + j.budget.map(function (b) { return '- ' + b.category + ': ' + strip(b.covers) + ' Justify: ' + strip(b.justify); }).join('\n') + '\n';
    t += '\nWHAT REVIEWERS WILL ASK\n' + j.reviewer_questions.map(function (x, i) { return (i + 1) + '. ' + strip(x.question) + '\n   ' + strip(x.hint); }).join('\n') + '\n';
    if (j.to_add.length) t += '\nFILL BEFORE YOU SUBMIT\n' + j.to_add.map(function (x) { return '[ ] ' + x; }).join('\n') + '\n';
    t += '\nSources\n' + j.sources.map(function (s) { return '[' + s.n + '] ' + s.label + ' ' + (/^https?:/.test(s.url) ? s.url : location.origin + s.url); }).join('\n');
    return t + '\n\nA first draft by an AI model. Check every claim and follow the funder\'s own template and rules.\n';
  }
  function word(j, by) {
    var abs = function (u) { return /^https?:/.test(u) ? u : location.origin + u; }, sb = {}; j.sources.forEach(function (s) { sb[s.n] = s; });
    var c = function (t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[(ADD|add|Add):?\s*([^\]]+)\]/g, '<span style="background:#FFF3B0">[ADD: $2]</span>').replace(/\[(\d+)\]/g, function (m, n) { return sb[n] ? '<sup>[' + n + ']</sup>' : ''; }); };
    var row = function (cells, th) { return '<tr>' + cells.map(function (x) { return th ? '<th>' + x + '</th>' : '<td>' + x + '</td>'; }).join('') + '</tr>'; };
    var r = j.readiness;
    var h = '<html><head><meta charset="utf-8"><title>' + esc(j.title) + '</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#111}h1{font-size:18pt;margin:0}h2{font-size:13pt;color:#0A7E8C;border-bottom:1px solid #0A7E8C;margin-top:18pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:4pt;vertical-align:top;font-size:10pt}th{background:#E8FBFD;text-align:left}.v{background:#E8FBFD;padding:8pt;border-left:4pt solid #0A7E8C}.m{font-size:9pt;color:#555}</style></head><body>' +
      '<p class="m">FIRST TONNE · FUNDING APPLICATION DRAFT</p><h1>' + esc(j.title) + '</h1><p>Call: ' + esc(j.call.title) + (j.call.url ? ' (' + esc(j.call.url) + ')' : '') + '</p>' +
      '<div class="v"><p><b>' + esc((FIT[j.fit.rating] || FIT.unclear)[0]) + '</b></p><p>' + c(j.fit.summary) + '</p><ul>' + j.fit.checks.map(function (x) { return '<li><b>' + (CK[x.status] || CK.check)[0] + ': ' + esc(x.item) + '</b>. ' + c(x.note) + '</li>'; }).join('') + '</ul></div>' +
      '<h2>Project summary</h2><p>' + c(j.summary) + '</p>' +
      '<h2>Objectives</h2><ol>' + j.objectives.map(function (o) { return '<li><b>' + c(o.objective) + '</b> Target: ' + c(o.target) + '</li>'; }).join('') + '</ol>' +
      '<h2>Work plan</h2>' + j.work_packages.map(function (w, i) { return '<p><b>WP' + (i + 1) + ' ' + esc(w.name) + '</b> (' + esc(w.months) + ')<br>' + c(w.goal) + '</p><ul>' + w.tasks.map(function (x) { return '<li>' + c(x) + '</li>'; }).join('') + '</ul><p><i>Deliverable:</i> ' + c(w.deliverable) + '</p>'; }).join('') +
      '<h2>Milestones</h2><table>' + row(['When', 'Milestone', 'Go or no-go test', 'Risk retired'], true) + j.milestones.map(function (m) { return row([esc(m.when), esc(m.name), c(m.criterion), c(m.retires)]); }).join('') + '</table>' +
      '<h2>Risk register</h2><table>' + row(['Risk', 'Area', 'Likelihood', 'Impact', 'Mitigation'], true) + j.risks.map(function (x) { return row([c(x.risk) + (x.case && by[x.case] ? '<br><i>Case: ' + esc(by[x.case].title) + '</i>' : ''), esc(x.area), LV[x.likelihood], LV[x.impact], c(x.mitigation)]); }).join('') + '</table>' +
      '<h2>Readiness</h2><p>' + (r.gate_now ? 'Gate ' + r.gate_now + ' now' + (r.gate_target ? '; Gate ' + r.gate_target + ' at the end of the work. ' : '. ') : '') + c(r.now) + '</p>' +
      (r.have.length ? '<p><b>Evidence held</b></p><ul>' + r.have.map(function (x) { return '<li>' + c(x) + '</li>'; }).join('') + '</ul>' : '') + (r.gaps.length ? '<p><b>Gaps a reviewer will notice</b></p><ul>' + r.gaps.map(function (x) { return '<li>' + c(x) + '</li>'; }).join('') + '</ul>' : '') +
      '<h2>Path to market</h2><p>' + c(j.path_to_market.text) + '</p><ul>' + j.path_to_market.partners.map(function (p) { return '<li><b>' + PARTNER[p.partner] + '</b>: ' + c(p.role) + '</li>'; }).join('') + '</ul>' +
      '<h2>Budget categories</h2><table>' + row(['Category', 'What it covers', 'How to justify it'], true) + j.budget.map(function (b) { return row([esc(b.category), c(b.covers), c(b.justify)]); }).join('') + '</table>' +
      '<h2>What reviewers will ask</h2><ol>' + j.reviewer_questions.map(function (x) { return '<li><b>' + c(x.question) + '</b><br>' + c(x.hint) + '</li>'; }).join('') + '</ol>' +
      (j.to_add.length ? '<h2>Fill before you submit</h2><ul>' + j.to_add.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
      '<h2>Sources</h2><ol class="m">' + j.sources.map(function (s) { return '<li><a href="' + esc(abs(s.url)) + '">' + esc(s.label) + '</a></li>'; }).join('') + '</ol>' +
      '<p class="m">A first draft by an AI model on ' + location.host + ' from the applicant&rsquo;s own facts, the call and the sources above. Check every claim, fill every placeholder, and follow the funder&rsquo;s own template and rules. Not legal or investment advice.</p></body></html>';
    var url = URL.createObjectURL(new Blob(['\ufeff' + h], { type: 'application/msword' })), l = document.createElement('a');
    l.href = url; l.download = (j.title || 'funding-draft').replace(/[^\w\- ]+/g, '').slice(0, 60).trim().replace(/\s+/g, '-') + '-funding-draft.doc';
    document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* send */
  var STEPS = ['Reading the call', 'Finding the closest cases and audits', 'Planning the work packages', 'Tying milestones to the risks', 'Building the risk register', 'Writing the draft'];
  F.addEventListener('submit', function (e) {
    e.preventDefault();
    var body = { call: sel.value, funder: val('kfunder'), criteria: val('kcrit'), name: val('kname'), tech: val('ktech'), work: val('kwork'), numbers: val('knum'),
      team: val('kteam'), partners: val('kpart'), budget: val('kbud'), timeline: val('ktime'), facts: { stage: val('kstage') || null, sector: val('ksector') || null } };
    res.hidden = false;
    var say = function (m) { out.innerHTML = '<div class="ai"><p class="mb0">' + m + '</p></div>'; };
    if (body.tech.length < 80) { say('Please describe the technology and what it makes in a few sentences (at least 80 characters).'); $('#ktech').focus(); return; }
    if (body.work.length < 60) { say('Please say what the money would pay for: the work, the scale and the result you expect.'); $('#kwork').focus(); return; }
    if (!body.call && body.funder.length < 3 && body.criteria.length < 200) { say('Please pick a call from the list, or name the funder and programme.'); $('#kfunder').focus(); return; }
    if (!API) { say('The funding kit is switching on shortly.'); return; }
    if (!(window.FTACC && window.FTACC.signedIn && window.FTACC.signedIn())) { keep(); say(SIGNIN()); return; }
    var btn = $('button[type=submit]', F); btn.disabled = true;
    out.innerHTML = '<div class="ai athink"><p class="mb0"><span class="spin"></span> <span id="kstep">' + STEPS[0] + '</span>… <span class="mute small">one to two minutes</span></p></div>';
    res.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var si = 0, tick = setInterval(function () { var el = document.getElementById('kstep'); if (!el) return clearInterval(tick); si = Math.min(si + 1, STEPS.length - 1); el.textContent = STEPS[si]; }, 14000);
    Promise.all([token(), lib()]).then(function (r) {
      body.token = r[0];
      return fetch(API, { method: 'POST', headers: authH(), body: JSON.stringify(body) });
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
      .then(function (x) {
        if (x.status === 401) throw new Error('signin');
        if (!x.ok) throw new Error(x.j && x.j.message || 'The funding kit is not available right now.');
        try { sessionStorage.removeItem('ft-kit'); } catch (e) {}
        return lib().then(function (d) { show(x.j, d); });
      }).catch(function (err) {
        if (err && err.message === 'blocked') return say(BLOCKED);
        if (err && err.message === 'signin') { keep(); return say(SIGNIN()); }
        say(esc(err && err.message === 'check' ? 'The bot check did not complete. Please try again.' : (err && err.message) || 'Something went wrong. Please try again.'));
      }).then(function () { clearInterval(tick); btn.disabled = false; });
  });
})();
