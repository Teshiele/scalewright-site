/* Contract manufacturers: find who can make it, send one brief, and track it; and the portal where a firm keeps
   its profile and answers briefs. Loaded on /makers/ only, after me.js (which owns sign-in).
   Views by hash: '' (briefs + browse), #new (write a brief), #b=ID (track a brief), #firm (firm portal), #f=ID&r=REF (a brief, firm side).
   Buyers never see a firm's name here until that firm says yes; firms never see the buyer until the buyer accepts. */
(function () {
  var cfg = document.getElementById('ftacc'), M = document.getElementById('mk'); if (!cfg || !M) return;
  var BASE = cfg.dataset.api;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var sess = function () { try { return localStorage.getItem('ft-sess') || ''; } catch (e) { return ''; } };
  function call(path, body) {
    return fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sess() }, body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) { var e = new Error(j && j.message || 'That did not work. Please try again.'); e.status = r.status; throw e; } return j; });
    });
  }
  var REGIONS = ['North America', 'Latin America', 'Europe', 'Africa', 'Asia', 'Oceania'];
  var TIMING = { now: 'As soon as possible', '3m': 'Within 3 months', '6m': 'Within 6 months', '12m': 'Within a year', later: 'Later than a year' };
  var DECLINE = { 'no-capacity': 'No capacity then', 'not-our-process': 'Not our process', 'scale-mismatch': 'Wrong scale for us', region: 'Too far away', 'too-early': 'Too early to quote', 'not-a-real-project': 'Not a real project', other: 'Other' };
  var OUT14 = { yes: 'Yes, they replied', no: 'No reply yet' };
  var OUT60 = { quote: 'A quote', 'site-visit': 'A site visit', trial: 'A trial order', contract: 'A contract', 'no-fit': 'No fit', 'too-early': 'Too early to say' };
  var short = function (s) { return String(s || '').split(/[:(]/)[0].trim(); };
  var T = null;
  function meta() { return T ? Promise.resolve(T) : call('/makers/meta').then(function (m) { T = m; return m; }); }
  var lab = function (grp, k) { return T && T.taxonomy[grp] && T.taxonomy[grp][k] ? short(T.taxonomy[grp][k]) : k; };
  var opts = function (grp, v, all) { var o = (T && T.taxonomy[grp]) || {}; return (all ? '<option value="">' + all + '</option>' : '') + Object.keys(o).map(function (k) { return '<option value="' + k + '"' + (v === k ? ' selected' : '') + '>' + esc(grp === 'scale' ? k.charAt(0).toUpperCase() + k.slice(1) + ', ' + short(o[k]).split(',')[0] : short(o[k])) + '</option>'; }).join(''); };
  var chips = function (list, grp) { return (list || []).map(function (c) { return '<span class="mkc">' + esc(grp ? lab(grp, c) : c) + '</span>'; }).join(''); };
  var wait = function () { M.innerHTML = '<p class="small mute">Loading&hellip;</p>'; };
  var oops = function (e) {
    if (e && e.status === 401) { M.innerHTML = '<p>Please <a href="/me/?next=' + encodeURIComponent(location.pathname + location.hash) + '">sign in</a> to use this page.</p>'; return; }
    M.innerHTML = '<p>' + esc(e && e.message || 'That did not work.') + '</p><p class="small"><a href="#">&larr; Back</a></p>';
  };
  var back = function (h, t) { return '<p class="small mkback"><a href="' + h + '">&larr; ' + t + '</a></p>'; };

  /* ---------- buyer: home ---------- */
  function home() {
    wait();
    Promise.all([meta(), call('/brief/list')]).then(function (r) {
      var m = r[0], L = r[1], lim = L.limits;
      M.innerHTML =
        '<div class="mkhead"><p class="mkn"><b>' + m.profiles.toLocaleString() + '</b> capability profiles from <b>' + m.listed.toLocaleString() + '</b> firms checked so far, and growing every day.</p>' +
        '<a class="btn" href="#new">Write a brief</a></div>' +
        '<h2 class="side-h">Your briefs</h2>' + (L.briefs.length ? '<ul class="mkl">' + L.briefs.map(function (b) {
          return '<li><a href="#b=' + esc(b.id) + '"><b>' + esc(b.title) + '</b></a><span class="small mute"> ' + esc(b.id) + ' &middot; ' + esc(b.created) + '</span><br><span class="small">' + stageLine(b) + '</span></li>';
        }).join('') + '</ul>' : '<p class="small mute">None yet. One short brief reaches the firms whose profile fits; you see who they are once they say yes.</p>') +
        '<p class="small mute">Beta limits: ' + lim.open + ' briefs open at once, ' + lim.month + ' a month. They rise as your briefs lead to replies.</p>' +
        '<h2 class="side-h">Browse the profiles</h2><form class="mkf" id="mks"><select id="mks-s" aria-label="Sector">' + opts('sectors', '', 'Any sector') + '</select>' +
        '<select id="mks-c" aria-label="Process step">' + opts('capabilities', '', 'Any process step') + '</select>' +
        '<select id="mks-z" aria-label="Scale">' + opts('scale', '', 'Any scale') + '</select>' +
        '<select id="mks-r" aria-label="Region"><option value="">Anywhere</option>' + REGIONS.map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select></form>' +
        '<div id="mkr" aria-live="polite"></div>' +
        '<p class="small mute mkwhy">Why codes, not names? Names are released with each firm&rsquo;s consent, once it confirms interest and capacity for your brief. It keeps every firm&rsquo;s pipeline private, and it is how we stay free for you.</p>' +
        '<p class="small mkfirm">Run a contract manufacturer, toller or pilot plant? <a href="#firm">Manage your firm&rsquo;s profile</a>.</p>';
      var go = function () {
        $('#mkr').innerHTML = '<p class="small mute">Searching&hellip;</p>';
        call('/makers/search', { sector: $('#mks-s').value, capability: $('#mks-c').value, scale: $('#mks-z').value, region: $('#mks-r').value }).then(function (s) {
          $('#mkr').innerHTML = '<p class="small"><b>' + s.count + '</b> profile' + (s.count === 1 ? '' : 's') + ' match' + (s.count > s.profiles.length ? '; the first ' + s.profiles.length + ' are shown' : '') + '.</p>' + s.profiles.map(card).join('');
        }).catch(function (e) { $('#mkr').textContent = e.message; });
      };
      $$('#mks select').forEach(function (x) { x.addEventListener('change', go); }); go();
    }).catch(oops);
  }
  function stageLine(b) {
    if (b.status === 'held') return 'Being checked before it goes out';
    if (b.status === 'closed' || b.status === 'withdrawn') return 'Closed';
    if (b.introduced) return b.introduced + ' introduced';
    if (b.interested) return b.interested + ' interested: see who';
    if (b.sent) return 'With ' + b.sent + ' firm' + (b.sent === 1 ? '' : 's') + ', replies by ' + b.deadline;
    return b.matched + ' profiles match; waiting for firms to join';
  }
  function card(p) {
    return '<div class="mkcard"><p class="mkref"><b>' + esc(p.ref) + '</b>' + (p.verified ? ' <span class="mkv">Updated by the firm</span>' : '') + '<span class="small mute"> ' + esc(p.loc) + '</span></p>' +
      '<p class="small mb0">' + (p.types || []).map(function (t) { return esc(lab('types', t)); }).join(', ') + (p.scale && p.scale.length ? ' &middot; ' + p.scale.map(function (s) { return esc(s); }).join(', ') + ' scale' : '') + '</p>' +
      '<div class="mkcs">' + chips((p.capabilities || []).slice(0, 8), 'capabilities') + ((p.capabilities || []).length > 8 ? '<span class="mkc mute">+' + (p.capabilities.length - 8) + '</span>' : '') + '</div>' +
      ((p.certifications || []).length ? '<p class="small mute mb0">' + p.certifications.map(esc).join(' &middot; ') + '</p>' : '') + '</div>';
  }

  /* ---------- buyer: write a brief ---------- */
  function form() {
    wait();
    meta().then(function () {
      var draft = {}; try { draft = JSON.parse(sessionStorage.getItem('ft-brief') || '{}'); } catch (e) {}
      M.innerHTML = back('#', 'Your briefs') + '<form class="aform mkform" id="mkb">' +
        '<label class="ail" for="b-title">A short title</label><input id="b-title" maxlength="100" placeholder="e.g. First 500 L pilot batch">' +
        '<label class="ail" for="b-prod">What needs making or processing? *</label><textarea id="b-prod" rows="2" maxlength="300" placeholder="The product or step, in a line or two. Leave out anything confidential."></textarea>' +
        '<div class="mfacts"><label class="aig"><span class="ail">Sector *</span><select id="b-sec">' + opts('sectors', '', 'Choose') + '</select></label>' +
        '<label class="aig"><span class="ail">Scale *</span><select id="b-scale">' + opts('scale', '', 'Choose') + '</select></label>' +
        '<label class="aig"><span class="ail">How much, how often *</span><input id="b-vol" maxlength="120" placeholder="e.g. 3 batches of 500 L"></label>' +
        '<label class="aig"><span class="ail">When *</span><select id="b-time"><option value="">Choose</option>' + Object.keys(TIMING).map(function (k) { return '<option value="' + k + '">' + TIMING[k] + '</option>'; }).join('') + '</select></label></div>' +
        '<p class="ail">Process steps you need *</p><div class="aroles mksteps">' + Object.keys(T.taxonomy.capabilities).map(function (k) { return '<button type="button" class="arole" data-k="' + k + '" aria-pressed="false">' + esc(lab('capabilities', k)) + '</button>'; }).join('') + '</div>' +
        '<p class="ail">Where it can be made *</p><div class="aroles mkreg">' + REGIONS.map(function (r) { return '<button type="button" class="arole" data-k="' + r + '" aria-pressed="false">' + r + '</button>'; }).join('') + '</div>' +
        '<label class="small mcheck"><input type="checkbox" id="b-must"> Only in these regions</label>' +
        '<label class="ail" for="b-q">Quality standard</label><input id="b-q" maxlength="120" placeholder="e.g. GMP (EU), ISO 9001, food grade">' +
        '<label class="ail" for="b-notes">Anything else a firm needs to judge fit</label><textarea id="b-notes" rows="4" maxlength="1500" placeholder="Materials, hazards, equipment, what you have already proven. Firms reply faster when they can judge fit from the brief."></textarea>' +
        '<label class="small mcheck"><input type="checkbox" id="b-conf"> Keep these notes back until I accept a firm</label>' +
        '<div class="mkmeter"><span id="b-bar"></span></div><p class="small mute" id="b-pct"></p>' +
        '<button class="btn" type="submit">Send to matching firms</button><p class="small mute">Your name and email stay hidden. Firms see the brief, and you see who they are only once they say yes.</p>' +
        '<p class="small" id="b-out" aria-live="polite"></p></form>';
      $$('.mksteps .arole, .mkreg .arole').forEach(function (b) { b.addEventListener('click', function () { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); meter(); }); });
      var picked = function (s) { return $$(s + ' .arole[aria-pressed="true"]').map(function (b) { return b.dataset.k; }); };
      var read = function () {
        return { title: $('#b-title').value, product: $('#b-prod').value, sector: $('#b-sec').value, scale: $('#b-scale').value, volume: $('#b-vol').value, timing: $('#b-time').value,
          steps: picked('.mksteps'), regions: picked('.mkreg'), region_must: $('#b-must').checked, quality: $('#b-q').value, notes: $('#b-notes').value, confidential: $('#b-conf').checked };
      };
      var fill = function (d) {
        ['title', 'prod:product', 'sec:sector', 'scale', 'vol:volume', 'time:timing', 'q:quality', 'notes'].forEach(function (x) { var a = x.split(':'), el = $('#b-' + a[0]); if (el && d[a[1] || a[0]]) el.value = d[a[1] || a[0]]; });
        $$('.mksteps .arole').forEach(function (b) { if ((d.steps || []).indexOf(b.dataset.k) >= 0) b.setAttribute('aria-pressed', 'true'); });
        $$('.mkreg .arole').forEach(function (b) { if ((d.regions || []).indexOf(b.dataset.k) >= 0) b.setAttribute('aria-pressed', 'true'); });
        $('#b-must').checked = !!d.region_must; $('#b-conf').checked = !!d.confidential;
      };
      var meter = function () {
        var d = read(), need = [d.product.length >= 3, !!d.sector, d.steps.length > 0, !!d.scale, d.volume.length >= 2, !!d.timing, d.regions.length > 0], extra = (d.quality ? 1 : 0) + (d.notes.length >= 40 ? 1 : 0);
        var pct = Math.round(100 * (need.filter(Boolean).length + extra) / 9);
        $('#b-bar').style.width = pct + '%'; $('#b-pct').textContent = pct + '% complete' + (pct < 100 ? (need.every(Boolean) ? '. Notes and a quality standard help firms say yes.' : '. Fill the starred fields to send.') : '. Good to go.');
        try { sessionStorage.setItem('ft-brief', JSON.stringify(d)); } catch (e) {}
      };
      fill(draft); $('#mkb').addEventListener('input', meter); meter();
      $('#mkb').addEventListener('submit', function (e) {
        e.preventDefault(); var out = $('#b-out'), btn = $('#mkb button[type=submit]'); btn.disabled = true; out.textContent = 'Sending…';
        call('/brief/save', read()).then(function (r) {
          try { sessionStorage.removeItem('ft-brief'); } catch (e2) {}
          location.hash = 'b=' + r.id + (r.held ? '&held=1' : '');
        }).catch(function (err) { out.textContent = err.message; btn.disabled = false; });
      });
    }).catch(oops);
  }

  /* ---------- buyer: track a brief ---------- */
  var STAGES = [['submitted', 'Submitted'], ['matched', 'Matched'], ['sent', 'Sent to firms'], ['opened', 'Opened'], ['interested', 'Interested'], ['introduced', 'Introduced']];
  function track(id) {
    wait();
    Promise.all([meta(), call('/brief/get', { id: id })]).then(function (r) {
      var g = r[1], b = g.brief, on = { submitted: 1, matched: g.matched > 0, sent: g.sent > 0, opened: g.opened > 0, interested: g.interested > 0, introduced: g.introduced > 0 };
      var cur = 0; STAGES.forEach(function (s, i) { if (on[s[0]]) cur = i; });
      var next = g.status === 'held' ? 'We are checking this brief before it goes out, usually within a day. ' + ((g.screen && g.screen.ai && g.screen.ai.reason) ? esc(g.screen.ai.reason) : '')
        : g.status !== 'open' ? 'This brief is closed.'
        : g.introduced ? 'You have been introduced by email. In two weeks we will ask whether they replied.'
        : g.interested ? 'A firm said yes. See who it is below, and accept to be introduced.'
        : g.sent ? 'Firms reply by ' + esc(g.deadline) + '. A firm that has not opened it in 3 days gets a reminder; after 7 days the next best profile gets it.'
        : g.matched ? g.matched + ' profiles fit, but none of these firms has joined First Tonne yet. We are inviting them now; you will get an email when one answers.'
        : 'No profiles fit yet. Widen the brief below, or wait: new firms are added every day.';
      var cards = g.cards.slice().sort(function (a, c) { var w = { accepted: 0, interested: 1 }; return (w[a.status] == null ? 2 : w[a.status]) - (w[c.status] == null ? 2 : w[c.status]); });
      var live = cards.filter(function (c) { return c.status !== 'matched'; }), wait = cards.filter(function (c) { return c.status === 'matched'; });
      M.innerHTML = back('#', 'Your briefs') + '<p class="kick mb0">' + esc(g.id) + ' &middot; ' + esc(g.created.slice(0, 10)) + '</p><h2 class="mkt">' + esc(b.title || b.product) + '</h2>' +
        '<ol class="mkst">' + STAGES.map(function (s, i) { return '<li class="' + (i < cur ? 'done' : i === cur ? 'now' : '') + '"><span></span>' + s[1] + '</li>'; }).join('') + '</ol>' +
        '<p class="mknext"><b>Next:</b> ' + next + '</p>' +
        '<p class="small mute">' + g.matched + ' matched &middot; ' + g.sent + ' sent &middot; ' + g.opened + ' opened' + (g.declined ? ' &middot; ' + g.declined + ' declined' : '') + (g.lapsed ? ' &middot; ' + g.lapsed + ' did not reply' : '') + '</p>' +
        (g.status === 'open' && !g.interested && (g.sent || !g.matched) ? '<div class="mkwid"><p class="small"><b>Widen the brief</b> to reach more firms:</p><div class="aroles">' +
          (b.scale ? '<button type="button" class="arole" data-w="scale">Any scale</button>' : '') + ((b.regions || []).length ? '<button type="button" class="arole" data-w="region">Anywhere</button>' : '') +
          (b.timing !== 'later' ? '<button type="button" class="arole" data-w="timing">Later start</button>' : '') + '</div></div>' : '') +
        '<h2 class="side-h">Matching profiles</h2>' + (live.length ? live.map(tcard).join('') : '') + (wait.length ? '<p class="small mute">' + (live.length ? wait.length + ' more profile' + (wait.length === 1 ? ' fits' : 's fit') : wait.length + ' profile' + (wait.length === 1 ? ' fits' : 's fit')) + ' but ' + (wait.length === 1 ? 'is' : 'are') + ' not on First Tonne yet. We invite them, and the brief goes out as they join.</p><div class="mkcs">' + wait.map(function (c) { return '<span class="mkc">' + esc(c.ref) + ' &middot; ' + esc(c.fit) + '</span>'; }).join('') + '</div>' : '') + (!cards.length ? '<p class="small mute">None yet.</p>' : '') +
        '<details class="mkbody"><summary class="small">Your brief</summary><p class="small">' + esc(b.product) + '</p><p class="small mute">' + esc(lab('sectors', b.sector)) + ' &middot; ' + esc(b.scale || 'any') + ' scale &middot; ' + esc(b.volume) + ' &middot; ' + esc(TIMING[b.timing] || '') + ' &middot; ' + esc((b.regions || []).join(', ') || 'anywhere') + '</p>' +
          '<div class="mkcs">' + chips(b.steps, 'capabilities') + '</div>' + (b.notes ? '<p class="small">' + esc(b.notes) + '</p>' : '') + '</details>' +
        (g.status === 'open' || g.status === 'held' ? '<p class="small mute"><button type="button" class="linkbtn small" id="mkclose">Close this brief</button> when you have what you need.</p>' : '');
      $$('[data-w]').forEach(function (x) { x.addEventListener('click', function () { var o = {}; o[x.dataset.w] = x.dataset.w === 'timing' ? 'later' : 'any'; x.disabled = true; call('/brief/widen', Object.assign({ id: id }, o)).then(function () { track(id); }).catch(oops); }); });
      $$('[data-acc]').forEach(function (x) { x.addEventListener('click', function () { x.disabled = true; call('/brief/decide', { id: id, ref: x.dataset.ref, accept: x.dataset.acc === '1' }).then(function () { track(id); }).catch(oops); }); });
      $$('[data-fq]').forEach(function (x) { x.addEventListener('click', function () { call('/brief/follow', { id: id, ref: x.dataset.ref, q: x.dataset.fq, answer: x.dataset.a }).then(function () { track(id); }).catch(oops); }); });
      var c = $('#mkclose'); if (c) c.addEventListener('click', function () { if (c.dataset.sure !== '1') { c.dataset.sure = '1'; c.textContent = 'Tap again to close it'; return; } call('/brief/close', { id: id }).then(function () { location.hash = ''; }); });
    }).catch(oops);
  }
  function tcard(c) {
    var st = { matched: 'Not yet on First Tonne', sent: 'Sent', opened: 'Opened', interested: 'Interested', accepted: 'Introduced', rejected: 'You passed' }[c.status] || c.status;
    var h = '<div class="mkcard' + (c.status === 'interested' || c.status === 'accepted' ? ' mkyes' : '') + '"><p class="mkref"><b>' + esc(c.name || c.ref) + '</b>' + (c.name ? '<span class="small mute"> ' + esc(c.ref) + '</span>' : '') +
      '<span class="mkst-t small">' + esc(st) + '</span></p><p class="small mb0">' + esc(c.fit) + ' &middot; ' + esc(c.loc || '') + (c.verified ? ' &middot; <span class="mkv">Updated by the firm</span>' : '') + '</p>' +
      '<div class="mkcs">' + chips(c.caps, 'capabilities') + '</div>';
    if (c.status === 'interested') h += (c.note ? '<blockquote class="small">' + esc(c.note) + '</blockquote>' : '') + (c.capacity_date ? '<p class="small">Capacity from ' + esc(c.capacity_date) + '</p>' : '') + (c.website ? '<p class="small"><a href="' + esc(c.website) + '" target="_blank" rel="noopener">' + esc(c.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) + '</a></p>' : '') +
      '<div class="mrow"><button type="button" class="btn sm" data-acc="1" data-ref="' + esc(c.ref) + '">Introduce us</button><button type="button" class="btn sm ghost" data-acc="0" data-ref="' + esc(c.ref) + '">No thanks</button></div><p class="small mute mb0">Introducing shares your email with this firm, and theirs with you.</p>';
    if (c.status === 'accepted') {
      var k = c.contact || {};
      h += '<p class="small">Introduced ' + esc((c.introduced || '').slice(0, 10)) + '. ' + (k.email ? '<a href="mailto:' + esc(k.email) + '">' + esc(k.email) + '</a> ' : '') + (k.form ? '<a href="' + esc(k.form) + '" target="_blank" rel="noopener">Contact form</a>' : '') + '</p>';
      if (c.ask14) h += '<p class="small"><b>Did they reply?</b></p><div class="aroles">' + Object.keys(OUT14).map(function (a) { return '<button type="button" class="arole" data-fq="14" data-a="' + a + '" data-ref="' + esc(c.ref) + '">' + OUT14[a] + '</button>'; }).join('') + '</div>';
      else if (c.ask60) h += '<p class="small"><b>Where did it lead?</b></p><div class="aroles">' + Object.keys(OUT60).map(function (a) { return '<button type="button" class="arole" data-fq="60" data-a="' + a + '" data-ref="' + esc(c.ref) + '">' + OUT60[a] + '</button>'; }).join('') + '</div>';
    }
    return h + '</div>';
  }

  /* ---------- firm portal ---------- */
  function firm() {
    wait();
    Promise.all([meta(), call('/firm/me')]).then(function (r) {
      var f = r[1];
      if (!f.firms.length) {
        M.innerHTML = back('#', 'Contract manufacturers') + '<h2 class="mkt">Your firm on First Tonne</h2>' +
          '<p>Buyers on First Tonne send short briefs for things they need made. If your firm is on our list, briefs that fit your profile reach you here and by email, without the buyer&rsquo;s name until you say yes and they accept. It is free during the beta.</p>' +
          (f.pending.length ? '<p class="mknext">We are checking your claim for <b>' + esc(f.pending[0].website) + '</b>. You will get an email when it is done.</p>'
            : (f.free_mail ? '<p class="small">Signed in as ' + esc(f.email) + '. If you sign in with an email on your company&rsquo;s own domain, your profile opens at once.</p>' : '<p class="small">We did not find a profile for ' + esc(f.email.split('@')[1]) + '. Your firm may not be listed yet.</p>') +
              '<form class="aform" id="mkcl"><label class="ail" for="mkw">Your company website</label><input id="mkw" maxlength="200" placeholder="example.com" required><button class="btn sm" type="submit">Claim our profile</button><p class="small" id="mkclo" aria-live="polite"></p></form>');
        var cl = $('#mkcl'); if (cl) cl.addEventListener('submit', function (e) { e.preventDefault(); call('/firm/claim', { website: $('#mkw').value }).then(function () { firm(); }).catch(function (err) { $('#mkclo').textContent = err.message; }); });
        return;
      }
      var s = f.stats || {}, open = f.inbox.filter(function (x) { return x.open && (x.status === 'sent' || x.status === 'opened'); });
      M.innerHTML = back('#', 'Contract manufacturers') + '<h2 class="mkt">' + f.firms.map(function (x) { return esc(x.name); }).join(', ') + '</h2>' +
        '<p class="small mute">' + (s.matched || 0) + ' brief' + (s.matched === 1 ? '' : 's') + ' matched your profile &middot; ' + (s.sent || 0) + ' sent to you &middot; ' + (s.introduced || 0) + ' introductions</p>' +
        '<h2 class="side-h">Briefs for you' + (open.length ? ' <span class="mkbadge">' + open.length + ' to answer</span>' : '') + '</h2>' +
        (f.inbox.length ? f.inbox.map(function (x) {
          var st = { sent: 'New', opened: 'To answer', interested: 'You said yes', accepted: 'Introduced', declined: 'Declined', lapsed: 'Expired', rejected: 'Buyer passed' }[x.status] || x.status;
          return '<div class="mkcard"><p class="mkref"><a href="#f=' + esc(x.id) + '&r=' + esc(x.ref) + '"><b>' + esc(x.brief.title || x.brief.product) + '</b></a><span class="mkst-t small">' + esc(st) + '</span></p>' +
            '<p class="small mute mb0">' + esc(x.id) + ' &middot; ' + esc(x.brief.scale || 'any') + ' scale &middot; ' + esc(x.brief.volume) + (x.open && (x.status === 'sent' || x.status === 'opened') ? ' &middot; reply by ' + esc(x.deadline) : '') + '</p></div>';
        }).join('') : '<p class="small mute">No briefs yet. They arrive here and by email when a buyer&rsquo;s brief fits your profile.</p>') +
        '<h2 class="side-h">Your profile, as buyers see it</h2>' + f.firms.map(function (p) {
          return card(p) + '<details class="mkedit" data-ref="' + esc(p.ref) + '"><summary class="small">Update this profile</summary><form class="aform">' +
            '<p class="ail">Scale</p><div class="aroles mkz">' + ['lab', 'pilot', 'commercial'].map(function (z) { return '<button type="button" class="arole" data-k="' + z + '" aria-pressed="' + ((p.scale || []).indexOf(z) >= 0) + '">' + z + '</button>'; }).join('') + '</div>' +
            '<p class="ail">Process steps</p><div class="aroles mkcap">' + Object.keys(T.taxonomy.capabilities).map(function (k) { return '<button type="button" class="arole" data-k="' + k + '" aria-pressed="' + ((p.capabilities || []).indexOf(k) >= 0) + '">' + esc(lab('capabilities', k)) + '</button>'; }).join('') + '</div>' +
            '<label class="ail">Certifications, comma separated</label><input class="mkcert" maxlength="400" value="' + esc((p.certifications || []).join(', ')) + '">' +
            '<label class="ail">Volumes and equipment</label><input class="mkvol" maxlength="200" value="' + esc(p.volume || '') + '" placeholder="e.g. 50 L to 15,000 L fermenters">' +
            '<button class="btn sm" type="submit">Save</button><p class="small mkso" aria-live="polite"></p></form></details>';
        }).join('') + '<p class="small mute">Buyers see your reference code, region and capabilities, never your name, until you say yes to their brief and they accept.</p>';
      $$('.mkedit').forEach(function (d) {
        $$('.arole', d).forEach(function (b) { b.addEventListener('click', function () { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); }); });
        $('form', d).addEventListener('submit', function (e) {
          e.preventDefault();
          var on = function (s) { return $$(s + ' .arole[aria-pressed="true"]', d).map(function (b) { return b.dataset.k; }); };
          call('/firm/save', { ref: d.dataset.ref, edits: { scale: on('.mkz'), capabilities: on('.mkcap'), certifications: $('.mkcert', d).value.split(',').map(function (x) { return x.trim(); }).filter(Boolean), volume: $('.mkvol', d).value } })
            .then(function () { $('.mkso', d).textContent = 'Saved. Buyers see it now.'; setTimeout(firm, 900); }).catch(function (err) { $('.mkso', d).textContent = err.message; });
        });
      });
    }).catch(oops);
  }
  function fbrief(id, ref) {
    wait();
    Promise.all([meta(), call('/firm/me')]).then(function (r) {
      var x = r[1].inbox.filter(function (i) { return i.id === id && i.ref === ref; })[0];
      if (!x) { M.innerHTML = back('#firm', 'Your briefs') + '<p>That brief was not found.</p>'; return; }
      if (x.status === 'sent') call('/firm/open', { id: id, ref: ref }).catch(function () {});
      var b = x.brief, can = x.open && (x.status === 'sent' || x.status === 'opened');
      M.innerHTML = back('#firm', 'Your briefs') + '<p class="kick mb0">' + esc(id) + ' &middot; for ' + esc(ref) + '</p><h2 class="mkt">' + esc(b.title || b.product) + '</h2>' +
        '<p>' + esc(b.product) + '</p><p class="small mute">' + esc(lab('sectors', b.sector)) + ' &middot; ' + esc(b.scale || 'any') + ' scale &middot; ' + esc(b.volume) + ' &middot; ' + esc(TIMING[b.timing] || '') + ' &middot; ' + esc((b.regions || []).join(', ') || 'anywhere') + (b.quality ? ' &middot; ' + esc(b.quality) : '') + '</p>' +
        '<div class="mkcs">' + chips(b.steps, 'capabilities') + '</div>' + (b.notes ? '<p class="small">' + esc(b.notes) + '</p>' : b.confidential ? '<p class="small mute">The buyer shares more detail once introduced.</p>' : '') +
        '<p class="small mute">Matched on your ' + (x.caps || []).map(function (c) { return esc(lab('capabilities', c)); }).join(', ') + '.</p>' +
        (can ? '<form class="aform" id="mkyes"><h2 class="side-h">Can you take it on?</h2><label class="ail" for="mkn">A note for the buyer</label><textarea id="mkn" rows="3" maxlength="600" placeholder="Your fit, a free slot, what you would need from them"></textarea>' +
          '<label class="ail" for="mkd">Capacity from</label><input id="mkd" type="date"><div class="mrow"><button class="btn sm" type="submit">Yes, we are interested</button></div>' +
          '<p class="small mute">The buyer then sees your name, website and note, and chooses whether to be introduced.</p></form>' +
          '<p class="small"><b>Or decline</b> (the buyer only sees a count):</p><div class="aroles">' + Object.keys(DECLINE).map(function (k) { return '<button type="button" class="arole" data-d="' + k + '">' + DECLINE[k] + '</button>'; }).join('') + '</div>'
          : '<p class="mknext">' + ({ interested: 'You said yes. The buyer is deciding.', accepted: 'You have been introduced by email.', declined: 'You declined this brief.', lapsed: 'This brief expired.', rejected: 'The buyer went another way.' }[x.status] || 'This brief is closed.') + '</p>');
      var y = $('#mkyes'); if (y) y.addEventListener('submit', function (e) { e.preventDefault(); call('/firm/respond', { id: id, ref: ref, action: 'interest', note: $('#mkn').value, capacity_date: $('#mkd').value }).then(function () { fbrief(id, ref); }).catch(oops); });
      $$('[data-d]').forEach(function (d) { d.addEventListener('click', function () { call('/firm/respond', { id: id, ref: ref, action: 'decline', reason: d.dataset.d }).then(function () { fbrief(id, ref); }).catch(oops); }); });
    }).catch(oops);
  }

  function route() {
    if (!sess()) { M.innerHTML = '<p>Please <a href="/me/?next=' + encodeURIComponent('/makers/' + location.hash) + '">sign in</a> to use this page.</p>'; return; }
    var h = location.hash.replace(/^#/, ''), q = {}; h.split('&').forEach(function (kv) { var a = kv.split('='); if (a[0]) q[a[0]] = decodeURIComponent(a[1] || ''); });
    window.scrollTo(0, 0);
    if (h === 'new') return form();
    if (h === 'firm') return firm();
    if (q.b) return track(q.b);
    if (q.f) return fbrief(q.f, q.r);
    home();
  }
  window.addEventListener('hashchange', route); route();
})();
