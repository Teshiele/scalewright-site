/* Contract manufacturers: find who can make it, send one brief, and track it; and the portal where a firm keeps
   its profile and answers briefs. Loaded on /makers/ only, after me.js (which owns sign-in).
   Views by hash: '' (briefs + browse), #new (write a brief), #b=ID (track a brief), #firm (firm portal), #f=ID&r=REF (a brief, firm side).
   Buyers never see a firm's name here until that firm says yes; firms never see the buyer until the buyer accepts. */
(function () {
  var cfg = document.getElementById('ftacc'), M = document.getElementById('mk'); if (!cfg || !M) return;
  var BASE = cfg.dataset.api, TO = null;
  function getJSON(path) { return fetch(BASE + path).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j && j.message || 'Not found'); return j; }); }); }
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var sess = function () { try { return localStorage.getItem('ft-sess') || ''; } catch (e) { return ''; } };
  function call(path, body) {
    return fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sess() }, body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) { var e = new Error(j && j.message || 'That did not work. Please try again.'); e.status = r.status; e.code = j && j.code; throw e; } return j; });
    });
  }
  var REGIONS = ['North America', 'Latin America', 'Europe', 'Africa', 'Asia', 'Oceania'];
  var TIMING = { now: 'As soon as possible', '3m': 'Within 3 months', '6m': 'Within 6 months', '12m': 'Within a year', later: 'Later than a year' };
  var DECLINE = { 'no-capacity': 'No capacity then', 'not-our-process': 'Not our process', 'scale-mismatch': 'Wrong scale for us', region: 'Too far away', 'too-early': 'Too early to quote', 'not-a-real-project': 'Not a real project', other: 'Other' };
  var OUT14 = { yes: 'Yes, they replied', no: 'No reply yet' };
  var OUT60 = { quote: 'A quote', 'site-visit': 'A site visit', trial: 'A trial order', contract: 'A contract', 'no-fit': 'No fit', 'too-early': 'Too early to say' };
  var qp = function (k) { var m = new RegExp('[?&]' + k + '=([^&#]+)').exec(location.search); return m ? decodeURIComponent(m[1]) : ''; };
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
        '<div class="mkhead"><p class="mkn"><b>' + m.profiles.toLocaleString() + '</b> manufacturer profiles listed so far, and growing every day.</p>' +
        '<a class="btn btn-brief" href="#new">Write a brief</a></div>' +
        '<section class="mksl"><h2 class="side-h">Find who can make it</h2><p class="small mute">Describe the job in your own words. You get the best-fit profiles, why each one fits, and what to ask them. Free.</p>' +
        '<form id="mksl" class="aform"><textarea id="mkslt" rows="3" maxlength="1500" aria-label="Describe the job" placeholder="e.g. About 500 kg of an enzyme powder for customer trials: microbial fermentation, then spray drying. Europe preferred, start in the spring."></textarea>' +
        '<button class="btn sm" type="submit">Get my shortlist</button></form><div id="mkslo" aria-live="polite"></div></section>' +
        '<h2 class="side-h">Your briefs</h2>' + (L.briefs.length ? '<ul class="mkl">' + L.briefs.map(function (b) {
          return '<li><a href="#b=' + esc(b.id) + '"><b>' + esc(b.title) + '</b></a><span class="small mute"> ' + esc(b.id) + ' &middot; ' + esc(b.created) + '</span><br><span class="small">' + stageLine(b) + '</span></li>';
        }).join('') + '</ul>' : '<p class="small mute">None yet. One short brief reaches the firms whose profile fits; you see who they are once they say yes.</p>') +
        '<p class="small mute">Beta limits: ' + lim.open + ' briefs open at once, ' + lim.month + ' a month. They rise as your briefs lead to replies.</p>' +
        '<h2 class="side-h">Open capacity now</h2><p class="small mute">Slots that manufacturers have free, posted by the firms themselves. Each one leaves the board at its end date or after 60 days.</p><div id="mkcap" aria-live="polite"><p class="small mute">Loading&hellip;</p></div>' +
        '<h2 class="side-h">Browse the profiles</h2><form class="mkf" id="mks"><select id="mks-s" aria-label="Sector">' + opts('sectors', '', 'Any sector') + '</select>' +
        '<select id="mks-c" aria-label="Process step">' + opts('capabilities', '', 'Any process step') + '</select>' +
        '<select id="mks-z" aria-label="Scale">' + opts('scale', '', 'Any scale') + '</select>' +
        '<select id="mks-r" aria-label="Region"><option value="">Anywhere</option>' + REGIONS.map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select></form>' +
        '<div id="mkr" aria-live="polite"></div>' +
        '<p class="small mute mkwhy">Why codes, not names? Names are released with each firm&rsquo;s consent, once it confirms interest and capacity for your brief. It keeps every firm&rsquo;s pipeline private, and it is how we stay free for you.</p>' +
        '<p class="small mkfirm">Run a contract manufacturer, R&amp;D house, lab, pilot plant or supply business? <a href="#firm">Manage your firm&rsquo;s profile</a>.</p>';
      var go = function () {
        $('#mkr').innerHTML = '<p class="small mute">Searching&hellip;</p>';
        call('/makers/search', { sector: $('#mks-s').value, capability: $('#mks-c').value, scale: $('#mks-z').value, region: $('#mks-r').value }).then(function (s) {
          $('#mkr').innerHTML = '<p class="small"><b>' + s.count + '</b> profile' + (s.count === 1 ? '' : 's') + ' match' + (s.count > s.profiles.length ? '; the first ' + s.profiles.length + ' are shown' : '') + '.</p>' + s.profiles.map(card).join('');
        }).catch(function (e) { $('#mkr').textContent = e.message; });
      };
      $$('#mks select').forEach(function (x) { x.addEventListener('change', go); }); go();
      $('#mksl').addEventListener('submit', function (e) {
        e.preventDefault(); var btn = $('button', e.target), o = $('#mkslo'); btn.disabled = true;
        o.innerHTML = '<p class="small mute">Reading your job and matching it&hellip;</p>';
        call('/makers/shortlist', { text: $('#mkslt').value }).then(function (r) { btn.disabled = false; shortHtml(r); }).catch(function (err) { btn.disabled = false; o.innerHTML = err.code === 'allowance' && window.FTBRIEF ? window.FTBRIEF.allowance('shortlist', { notes: $('#mkslt').value, product: $('#mkslt').value.slice(0, 300), from: 'shortlist' }) : '<p class="small">' + esc(err.message) + '</p>'; });
      });
      call('/makers/capacity').then(function (c) {
        var el = $('#mkcap'), more = false;
        var draw = function () { el.innerHTML = c.slots.length ? slotRows(c.slots.slice(0, more ? 40 : 5)) + (!more && c.slots.length > 5 ? '<button type="button" class="mklink" id="mkcapm">Show all ' + c.slots.length + ' slots &darr;</button>' : '')
          : '<p class="small mute">No open slots yet. Manufacturers who have claimed their profile can post free capacity here.</p>';
          var m = $('#mkcapm'); if (m) m.addEventListener('click', function () { more = true; draw(); });
          $$('.mkbr', el).forEach(function (b) { b.addEventListener('click', function () { var x = c.slots[+b.dataset.i]; toBrief({ steps: x.capabilities, scale: x.scale, notes: x.equipment ? 'Seen on the open capacity board (' + x.ref + '): ' + x.equipment : '' }); }); }); };
        draw();
      }).catch(function () { $('#mkcap').innerHTML = ''; });
    }).catch(oops);
  }
  // Starts a brief with these fields filled in (the form reads 'ft-brief-next').
  function toBrief(d) { try { localStorage.setItem('ft-brief-next', JSON.stringify(d)); } catch (e) {} location.hash = '#new'; }
  var when = function (x) { return 'Free from ' + esc(x.from) + (x.to ? ' to ' + esc(x.to) : '') + ' &middot; on the board until ' + esc(x.expires); };
  var cap1 = function (t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var dshort = function (d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? (+m[3]) + ' ' + MON[+m[2] - 1] : ''; };
  var dnum = function (d) { return Date.parse(d + 'T00:00:00Z'); };
  // Open capacity as a shared timeline: one row per slot, a bar from its start to its end (or to when it leaves the board).
  function timeline(slots, row) {
    var t0 = dnum(new Date().toISOString().slice(0, 10)), end = t0 + 91 * 864e5;
    slots.forEach(function (x) { var e = dnum(x.to || x.expires); if (e > end) end = e; });
    var span = end - t0, pct = function (t) { return Math.max(0, Math.min(100, 100 * (t - t0) / span)); };
    var ticks = '', d = new Date(t0); d.setUTCDate(1);
    for (var i = 0; i < 8; i++) { d.setUTCMonth(d.getUTCMonth() + 1); var tp = pct(d.getTime()); if (tp >= 100) break; if (tp < 16) continue; ticks += '<span style="left:' + tp + '%">' + MON[d.getUTCMonth()] + '</span>'; }
    return '<div class="mktl"><div class="mktl-ax"><span style="left:0">Today</span>' + ticks + '</div>' + slots.map(function (x, i) {
      var a = pct(dnum(x.from)), z = pct(dnum(x.to || x.expires)), open = !x.to;
      return '<div class="mktl-r' + (x.status === 'expired' ? ' off' : '') + '"><div class="mktl-h"><b>' + esc(x.ref) + '</b><span>' + [x.profile && x.profile.loc, x.scale ? cap1(x.scale) + ' scale' : ''].filter(Boolean).map(esc).join(' &middot; ') + '</span></div>' +
        '<div class="mktl-t">' + ticks.replace(/<span style="left:([\d.]+)%">[A-Za-z]+<\/span>/g, '<i style="left:$1%"></i>') + '<div class="mktl-b' + (open ? ' open' : '') + '" style="left:' + a + '%;width:' + Math.max(3, z - a) + '%"></div></div>' +
        '<p class="mktl-d">' + dshort(x.from) + ' &ndash; ' + (x.to ? dshort(x.to) : 'open') + '<span> &middot; on the board until ' + dshort(x.expires) + '</span></p>' +
        '<p class="mktl-s">' + (x.capabilities || []).map(function (k) { return esc(lab('capabilities', k)); }).join(' &middot; ') + '</p>' +
        (x.equipment ? '<p class="mktl-e">' + esc(x.equipment) + '</p>' : '') + (x.note ? '<p class="mktl-n">' + esc(x.note) + '</p>' : '') + row(x, i) + '</div>';
    }).join('') + '</div>';
  }
  function slotRows(list) { return timeline(list, function (x, i) { return '<button type="button" class="mklink mkbr" data-i="' + i + '">Brief this capacity &rarr;</button>'; }); }
  function shortHtml(r) {
    var f = r.fields, o = $('#mkslo');
    var facts = [['Sector', f.sector ? lab('sectors', f.sector) : 'Any'], ['Scale', f.scale ? f.scale.charAt(0).toUpperCase() + f.scale.slice(1) : 'Any'], ['Region', (f.regions || []).join(', ') || 'Anywhere']];
    var max = r.profiles.length ? Math.max.apply(null, r.profiles.map(function (p) { return p.score; })) : 1;
    var row = function (p, i) {
      var have = p.matched || [], miss = (f.steps || []).filter(function (k) { return have.indexOf(k) < 0; }), w = p.why || [];
      var ticks = have.map(function (k) { return '<li class="ok">' + esc(lab('capabilities', k)) + '</li>'; }).concat(miss.map(function (k) { return '<li class="no">' + esc(lab('capabilities', k)) + ' not listed</li>'; }));
      if (w.indexOf('sector') >= 0) ticks.push('<li class="y">Works in this sector</li>');
      if (f.scale) ticks.push(w.indexOf('scale') >= 0 ? '<li class="ok">' + esc(cap1(f.scale)) + ' scale</li>' : '<li class="no">' + esc(cap1(f.scale)) + ' scale not listed</li>');
      if ((f.regions || []).length) ticks.push(w.indexOf('region') >= 0 ? '<li class="y">In your region</li>' : '<li class="n">Outside your region</li>');
      if (w.indexOf('capacity') >= 0) ticks.push('<li class="cap">Has open capacity posted</li>');
      var seg = Math.max(1, Math.round(5 * p.score / max));
      return '<li class="mkrk"><span class="mkrk-n">' + (i < 9 ? '0' : '') + (i + 1) + '</span><div class="mkrk-b"><p class="mkrk-h"><b>' + esc(p.ref) + '</b><span>' + esc(p.loc) + '</span></p>' +
        '<p class="mkrk-m"><span class="mkmeter5" aria-hidden="true">' + [1, 2, 3, 4, 5].map(function (k) { return '<i' + (k <= seg ? ' class="on"' : '') + '></i>'; }).join('') + '</span>' + esc(p.fit) + '</p>' +
        '<ul class="mkrk-t">' + ticks.join('') + '</ul>' + ((p.certifications || []).length ? '<p class="mkrk-c">' + p.certifications.slice(0, 4).map(esc).join(' &middot; ') + '</p>' : '') + '</div></li>';
    };
    o.innerHTML = '<div class="mkslr"><div class="mkjob"><p class="mkjob-k">Your job, as we read it</p><p class="mkjob-p">' + esc(f.product || '') + '</p>' +
      '<div class="mkjob-steps">' + (f.steps || []).map(function (k, i) { return (i ? '<span class="mkjob-ar">&rarr;</span>' : '') + '<span class="mkjob-st">' + esc(lab('capabilities', k)) + '</span>'; }).join('') + '</div>' +
      '<dl class="mkjob-f">' + facts.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl></div>' +
      (r.profiles.length ? '<p class="mkslr-n"><b>' + r.count + '</b> profile' + (r.count === 1 ? '' : 's') + ' fit. Your best ' + r.profiles.length + ':</p><ol class="mkrank">' + r.profiles.map(row).join('') + '</ol>'
        : '<p class="small">No profile fits all of that yet. Our list grows every day; a brief still reaches new firms as they join.</p>') +
      ((r.questions || []).length ? '<div class="mkask"><p class="mkjob-k">Before you choose, ask them</p><ol>' + r.questions.map(function (q) { return '<li><p class="q">' + esc(q.q) + '</p><p class="w">' + esc(q.why) + '</p></li>'; }).join('') + '</ol></div>' : '') +
      '<div class="mkcta"><button type="button" class="btn btn-brief" id="mkslb">Send a brief to these manufacturers</button>' +
      '<p class="small">Your brief goes to the best fits that have joined First Tonne' + (r.joined ? ' (' + r.joined + ' of these so far)' : '') + '. You see who they are once they say yes.</p></div></div>';
    $('#mkslb').addEventListener('click', function () { toBrief({ product: f.product, sector: f.sector, steps: f.steps, scale: f.scale, regions: f.regions, notes: f.text }); });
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
    return '<div class="mkcard"><p class="mkref"><b>' + esc(p.ref) + '</b>' + (p.verified ? ' <span class="mkv">Verified</span>' : '') + '<span class="small mute"> ' + esc(p.loc) + '</span></p>' +
      '<p class="small mb0">' + (p.types || []).map(function (t) { return esc(lab('types', t)); }).join(', ') + (p.scale && p.scale.length ? ' &middot; ' + p.scale.map(function (s) { return esc(s); }).join(', ') + ' scale' : '') + '</p>' +
      '<div class="mkcs">' + chips((p.capabilities || []).slice(0, 8), 'capabilities') + ((p.capabilities || []).length > 8 ? '<span class="mkc mute">+' + (p.capabilities.length - 8) + '</span>' : '') + '</div>' +
      ((p.certifications || []).length ? '<p class="small mute mb0">' + p.certifications.map(esc).join(' &middot; ') + '</p>' : '') + '</div>';
  }

  /* ---------- the brief document: one renderer for the buyer's preview, the tracker, the firm and the PDF ---------- */
  var UNITS = ['t/yr', 'kg/yr', 'L/yr', 'm3/yr', 'units/yr', 'batches/yr', 'm2/yr', 'kg/batch', 'L/batch', 'samples', 'samples/month', 'trial runs', 'campaign days'];
  var MAT = { lab: 'Proven in the lab', pilot: 'Proven at pilot scale', 'running-elsewhere': 'Running elsewhere today', 'development-needed': 'Needs development' };
  var SCOPE = { 'process-development': 'Process development', 'tech-transfer': 'Tech transfer', production: 'Production runs', 'analytical-testing': 'Analytical testing', packaging: 'Packaging', 'regulatory-support': 'Regulatory support', samples: 'Samples for customers' };
  var MATS = { 'buyer-supplies': 'The buyer supplies them', 'firm-sources': 'The manufacturer sources them', either: 'Either way, to agree' };
  var HAZ = { 'flammable-solvents': 'Flammable solvents', 'high-potency': 'High potency', 'combustible-dust': 'Combustible dust', 'pressure-or-hydrogen': 'Pressure or hydrogen', biohazard: 'Biohazard', 'corrosive-or-toxic': 'Corrosive or toxic', 'none-known': 'None known' };
  var FUND = { 'self-funded': 'Self-funded', 'grant-funded': 'Grant-funded', 'pre-seed-or-seed': 'Pre-seed or seed', 'series-a': 'Series A', 'series-b-plus': 'Series B or later', corporate: 'Corporate project', other: 'Other' };
  var chipset = function (cls, map, one) { return '<div class="aroles ' + cls + '"' + (one ? ' data-one="1"' : '') + '>' + Object.keys(map).map(function (k) { return '<button type="button" class="arole" data-k="' + k + '" aria-pressed="false">' + map[k] + '</button>'; }).join('') + '</div>'; };
  var RSTAGE = { today: 'Today', 'this-brief': 'This brief', next: 'Next step', full: 'Full scale' };
  var fmt = function (n) { return n >= 1e6 ? (Math.round(n / 1e5) / 10) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : String(Math.round(n * 100) / 100); };
  function rampSvg(r) {
    if (!r || !r.length) return '';
    var max = Math.max.apply(null, r.map(function (p) { return p.qty; })), min = Math.min.apply(null, r.map(function (p) { return p.qty; }));
    var lo = Math.log10(min) - 0.5, hi = Math.log10(max), W = 640, H = 230, n = r.length, col = (W - 20) / n, bw = Math.min(56, col * 0.42);
    var y = function (q) { return hi === lo ? 60 : 168 - 120 * (Math.log10(q) - lo) / (hi - lo); };
    var g = '<line x1="10" y1="168.5" x2="' + (W - 10) + '" y2="168.5" class="fr-ax"/>';
    r.forEach(function (p, i) {
      var cx = 10 + col * i + col / 2, top = y(p.qty), cur = p.stage === 'this-brief';
      g += '<rect x="' + (cx - bw / 2) + '" y="' + top + '" width="' + bw + '" height="' + (168 - top) + '" rx="3" class="' + (cur ? 'fr-cur' : 'fr-bar') + '"/>' +
        '<text x="' + cx + '" y="' + (top - 12) + '" text-anchor="middle" class="fr-v">' + esc(fmt(p.qty)) + '</text>' +
        '<text x="' + cx + '" y="196" text-anchor="middle" class="fr-l' + (cur ? ' fr-lc' : '') + '">' + esc(RSTAGE[p.stage] || '') + '</text>' +
        '<text x="' + cx + '" y="218" text-anchor="middle" class="fr-w">' + esc(p.when || '') + '</text>';
    });
    var unit = r[0].unit, a = r.filter(function (p) { return p.stage === 'this-brief'; })[0] || r[0], z = r[r.length - 1];
    var mult = z.qty / a.qty >= 2 && z !== a ? Math.round(z.qty / a.qty) : 0;
    return '<div class="fr-head"><span class="fr-unit">' + esc(unit) + '</span>' + (mult ? '<span class="fr-mult"><b>' + mult.toLocaleString() + '&times;</b> from this brief to ' + esc((RSTAGE[z.stage] || '').toLowerCase()) + '</span>' : '') + '</div>' +
      '<svg class="fr" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Planned volumes in ' + esc(unit) + ', log scale">' + g + '</svg><p class="fbd-note">Log scale. The buyer&rsquo;s own estimates.</p>';
  }
  var PART = { manufacturer: { noun: 'the manufacturer', kind: 'Manufacturing brief', pl: 'Contract manufacturers and tollers' },
    'process-development': { noun: 'the process development house', kind: 'Process development brief', pl: 'R&D and process development houses' },
    'analytical-lab': { noun: 'the lab', kind: 'Analytical testing brief', pl: 'Analytical labs' },
    'pilot-plant': { noun: 'the pilot facility', kind: 'Pilot trial brief', pl: 'Pilot and scale-up facilities' } };
  function part(b) { return PART[b && b.partner] || PART.manufacturer; }
  var TRIAL = 'The buyer is open to starting with one or two small trial runs, at whatever scale suits the manufacturer\u2019s equipment, before committing to larger batches. It is a low-risk way for both sides to confirm the fit.';
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function month(v) { var m = /^(\d{4})-(\d{2})/.exec(v || ''); return m ? MONTHS[+m[2] - 1] + ' ' + m[1] : v; }
  function docHtml(b, meta) {
    var d = b.doc || {}, m = meta || {}, notes = d.notes || {}, N = 0, P = part(b), cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
    var E = function (f) { return m.edit ? ' data-f="' + f + '"' : ''; };
    var sec = function (t, body) { if (!body) return ''; N++; return '<section class="fbd-s"><h3><span>' + (N < 10 ? '0' : '') + N + '</span>' + t + '</h3>' + body + '</section>'; };
    var p = function (t, f) { return t ? '<p' + (f ? E(f) : '') + '>' + esc(t) + '</p>' : ''; };
    var rows = [['Sector', lab('sectors', b.sector)], ['Where', ((b.regions || []).join(', ') || 'Anywhere') + (b.region_must ? ' only' : '')], ['Quality', b.quality || 'To agree'],
      b.maturity ? ['Process', MAT[b.maturity]] : null, b.materials ? ['Raw materials', b.materials === 'firm-sources' ? cap(P.noun) + ' sources them' : MATS[b.materials]] : null, b.funding ? ['Funding', FUND[b.funding]] : null, b.decide_by ? ['Choosing a partner by', month(b.decide_by)] : null].filter(Boolean);
    var r = b.ramp || [], ra = r.filter(function (x) { return x.stage === 'this-brief'; })[0] || r[0], rz = r[r.length - 1];
    var mult = ra && rz && rz !== ra && rz.qty / ra.qty >= 2 ? Math.round(rz.qty / ra.qty) : 0;
    var hl = [mult ? 'Grows ' + mult.toLocaleString() + '&times; to ' + esc((RSTAGE[rz.stage] || '').toLowerCase()) : '', b.funding && b.funding !== 'other' && FUND[b.funding] ? 'Funding: ' + esc(FUND[b.funding]) : '',
      b.trial ? 'Open to a trial run first' : '', b.decide_by ? 'Choosing a partner by ' + esc(month(b.decide_by)) : ''].filter(Boolean);
    var big = [['This job', b.volume], ['Scale', b.scale ? b.scale.charAt(0).toUpperCase() + b.scale.slice(1) : 'Any'], ['Start', TIMING[b.timing] || '']];
    return '<article class="fbd' + (m.edit ? ' fbd-ed' : '') + '" id="fbd">' +
      '<header class="fbd-top"><div class="fbd-mast"><span class="fbd-brand">first tonne<i></i></span><span class="fbd-kind">' + P.kind + '</span><span class="fbd-id">' + esc(m.id || 'Draft') + (m.date ? ' &middot; ' + esc(m.date) : '') + '</span></div>' +
      '<h1 class="fbd-h"' + E('headline') + '>' + esc(d.headline || b.title || b.product) + '</h1>' +
      '<p class="fbd-sum"' + E('summary') + '>' + esc(d.summary || b.product) + '</p>' +
      (hl.length ? '<ul class="fbd-hl">' + hl.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '') +
      '<div class="fbd-big">' + big.map(function (x) { return '<div><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div></header>' +
      '<div class="fbd-body">' +
      '<dl class="fbd-at">' + rows.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>' +
      sec('Growth path', rampSvg(b.ramp) + (d.growth ? p(d.growth, 'growth') : p(b.market))) +
      sec('Process', '<ol class="fbd-flow">' + (b.steps || []).map(function (k, i) {
        return '<li><span class="fbd-n">' + (i + 1) + '</span><div><b>' + esc(lab('capabilities', k)) + '</b>' + (notes[k] || m.edit ? '<p' + (m.edit ? ' data-k="' + k + '"' : '') + '>' + esc(notes[k] || '') + '</p>' : '') + '</div></li>';
      }).join('') + '</ol>') +
      sec('Asked of ' + P.noun, (b.scope || []).length ? '<ul class="fbd-ticks">' + b.scope.map(function (k) { return '<li>' + esc(SCOPE[k]) + '</li>'; }).join('') + '</ul>' : '') +
      sec('Where it stands', d.context ? p(d.context, 'context') : p(b.proven)) +
      sec('Requirements', ((d.requirements || []).length ? '<ul class="fbd-ticks"' + E('requirements') + '>' + d.requirements.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : '') + (b.specs ? p(b.specs) : '') +
        ((b.hazards || []).length ? '<p class="fbd-haz"><span>Hazards</span>' + b.hazards.map(function (k) { return esc(HAZ[k]); }).join(' &middot; ') + '</p>' : '')) +
      (d.trial || b.trial ? '<aside class="fbd-trial"><h4>Open to starting small</h4><p' + E('trial') + '>' + esc(d.trial || TRIAL.replace('the manufacturer\u2019s', P.noun + '\u2019s')) + '</p></aside>' : '') +
      sec('A good first job', d.success ? p(d.success, 'success') : '') +
      (b.notes && !m.hideNotes ? sec('From the buyer', '<blockquote>' + esc(b.notes) + '</blockquote>') : b.confidential ? sec('From the buyer', '<p class="fbd-note">More detail is shared once the buyer accepts an introduction.</p>') : '') +
      '<aside class="fbd-next"><h4>Interested?</h4><p>If this fits your capabilities, say so in your First Tonne inbox. The buyer sees your capability profile and chooses whom to meet, and both sides are introduced by email. Saying you are interested costs nothing and commits you to nothing.</p></aside>' +
      '</div><footer class="fbd-foot"><p><b>How this works.</b> ' + P.pl + ' whose capabilities fit receive this brief. One that is interested says so; the buyer then chooses whom to meet, and both are introduced by email.</p>' +
      '<p class="fbd-fine">This brief is a high-level, non-binding description based on the best information available when it was written, and may change. It is not an offer, order or contract, and neither party is committed to anything until they agree terms directly. Figures are the buyer&rsquo;s own estimates. Prepared on First Tonne, firsttonne.com.</p></footer></article>';
  }
  function pdfBtn(name) { return '<button type="button" class="btn sm ghost fbd-pdf">Download PDF</button>'; }
  function wirePdf(name) { $$('.fbd-pdf').forEach(function (x) { x.addEventListener('click', function () { var t = document.title; document.title = name; document.body.classList.add('fbd-print'); window.print(); setTimeout(function () { document.title = t; document.body.classList.remove('fbd-print'); }, 500); }); }); }

  /* ---------- buyer: write a brief (1: the facts, 2: the editor's draft to approve) ---------- */
  var draftKey = 'ft-brief';
  function form() {
    wait();
    meta().then(function () {
      var draft = {}; try { draft = JSON.parse(sessionStorage.getItem(draftKey) || localStorage.getItem('ft-brief-next') || '{}'); localStorage.removeItem('ft-brief-next'); } catch (e) {}
      // From a capability page: /makers/?cap=<step>#new starts the brief with that step picked.
      var qcap = (location.search.match(/[?&]cap=([a-z0-9-]+)/) || [])[1];
      if (qcap && !(draft.steps || []).length) { draft.steps = [qcap]; draft.from = 'capability'; }
      // From a firm's own brief link: /makers/?to=<ref>#new sends the brief to that firm first.
      var qto = qp('to').toUpperCase();
      var rrow = function (st, ph) { return '<div class="mkramp-r" data-st="' + st + '"><span class="small">' + RSTAGE[st] + '</span><input class="mkr-q" type="number" min="0" step="any" inputmode="decimal" placeholder="' + ph + '" aria-label="' + RSTAGE[st] + ' quantity"><input class="mkr-w" maxlength="12" placeholder="When" aria-label="' + RSTAGE[st] + ' when"></div>'; };
      M.innerHTML = back('#', 'Your briefs') + (qto ? '<div class="mkto" id="mkto" hidden></div>' : '') + '<form class="aform mkform" id="mkb">' +
        '<p class="small mute mkstep">Step 1 of 2 &middot; The facts. Next, our editor turns them into a brief you approve.</p>' +
        '<label class="ail" for="b-title">A short title</label><input id="b-title" maxlength="100" placeholder="e.g. First 500 L pilot batch">' +
        '<label class="ail" for="b-prod">What needs making or processing? *</label><textarea id="b-prod" rows="2" maxlength="300" placeholder="The product or step, in a line or two. Leave out anything confidential."></textarea>' +
        '<div class="mfacts"><label class="aig"><span class="ail">Sector *</span><select id="b-sec">' + opts('sectors', '', 'Choose') + '</select></label>' +
        '<label class="aig"><span class="ail">Scale *</span><select id="b-scale">' + opts('scale', '', 'Choose') + '</select></label>' +
        '<label class="aig"><span class="ail">How much, how often *</span><input id="b-vol" maxlength="120" placeholder="e.g. 3 batches of 500 L"></label>' +
        '<label class="aig"><span class="ail">When *</span><select id="b-time"><option value="">Choose</option>' + Object.keys(TIMING).map(function (k) { return '<option value="' + k + '">' + TIMING[k] + '</option>'; }).join('') + '</select></label></div>' +
        '<label class="ail" for="b-partner">Who should receive it</label><select id="b-partner" class="mksel">' + Object.keys(PART).map(function (k) { return '<option value="' + k + '">' + esc(PART[k].pl) + '</option>'; }).join('') + '</select>' +
        '<p class="ail">Process steps you need *</p><div class="aroles mksteps">' + Object.keys(T.taxonomy.capabilities).map(function (k) { return '<button type="button" class="arole" data-k="' + k + '" aria-pressed="false">' + esc(lab('capabilities', k)) + '</button>'; }).join('') + '</div>' +
        '<p class="ail">Where it can be made *</p><div class="aroles mkreg">' + REGIONS.map(function (r) { return '<button type="button" class="arole" data-k="' + r + '" aria-pressed="false">' + r + '</button>'; }).join('') + '</div>' +
        '<label class="small mcheck"><input type="checkbox" id="b-must"> Only in these regions</label>' +
        '<p class="ail">Volumes, with a unit *<span class="mute"> This brief is required; the rest show the growth, and manufacturers answer faster when they see it.</span></p><div class="mkramp"><select id="b-unit" aria-label="Unit"><option value="">Choose a unit</option>' + UNITS.map(function (u) { return '<option>' + u + '</option>'; }).join('') + '</select>' +
        rrow('today', 'e.g. 0.2') + rrow('this-brief', 'Required, e.g. 1.5') + rrow('next', 'e.g. 50') + rrow('full', 'e.g. 5000') + '</div>' +
        '<label class="ail" for="b-proven">What is already proven</label><textarea id="b-proven" rows="2" maxlength="600" placeholder="e.g. Process run at 10 L, 30 batches, yield 85%"></textarea>' +
        '<p class="ail">Where the process stands</p>' + chipset('mkmat', MAT, true) +
        '<label class="small mcheck mktrial"><input type="checkbox" id="b-trial"> <span><b>Open to starting with a trial run</b><br><span class="mute">Manufacturers say yes more often to a small first step. Your brief offers one or two small trial runs on whatever equipment suits them, before larger batches.</span></span></label>' +
        '<details class="mkmore"><summary>Help manufacturers say yes <span class="mute">(optional, about a minute)</span></summary>' +
        '<p class="ail">What you need from the firm</p>' + chipset('mkscope', SCOPE) +
        '<p class="ail">Raw materials</p>' + chipset('mkmats', MATS, true) +
        '<p class="ail">Hazards to flag</p>' + chipset('mkhaz', HAZ) +
        '<label class="ail" for="b-q">Quality standard</label><input id="b-q" maxlength="120" placeholder="e.g. GMP (EU), ISO 9001, food grade">' +
        '<label class="ail" for="b-specs">Key specifications</label><textarea id="b-specs" rows="2" maxlength="600" placeholder="Purity, particle size, form, packaging"></textarea>' +
        '<p class="ail">How the project is funded</p>' + chipset('mkfund', FUND, true) +
        '<label class="ail" for="b-dec">You plan to choose a firm by</label><input id="b-dec" type="month">' +
        '<p class="small mute">Shown to firms as a range, never your name. Funding and a decision date are the two things firms say tell them a brief is real.</p></details>' +
        '<label class="ail" for="b-notes">Anything else a manufacturer needs to judge fit</label><textarea id="b-notes" rows="3" maxlength="1500" placeholder="Materials, equipment, tech transfer, what you need from the manufacturer."></textarea>' +
        '<label class="small mcheck"><input type="checkbox" id="b-conf"> Keep these notes back until I accept a manufacturer</label>' +
        '<div class="mkmeter"><span id="b-bar"></span></div><p class="small mute" id="b-pct"></p>' +
        '<button class="btn btn-brief" type="submit">Draft my brief</button><p class="small mute">Nothing is sent yet. You check and approve every word first.</p>' +
        '<p class="small" id="b-out" aria-live="polite"></p></form>';
      $$('#mkb .aroles .arole').forEach(function (b) { b.addEventListener('click', function () {
        var on = b.getAttribute('aria-pressed') !== 'true';
        if (on && b.parentNode.dataset.one) $$('.arole', b.parentNode).forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', on ? 'true' : 'false'); meter(); }); });
      var picked = function (s) { return $$(s + ' .arole[aria-pressed="true"]').map(function (b) { return b.dataset.k; }); };
      var read = function () {
        var unit = $('#b-unit').value;
        return { title: $('#b-title').value, product: $('#b-prod').value, sector: $('#b-sec').value, scale: $('#b-scale').value, volume: $('#b-vol').value, timing: $('#b-time').value,
          steps: picked('.mksteps'), regions: picked('.mkreg'), region_must: $('#b-must').checked, quality: $('#b-q').value, notes: $('#b-notes').value, confidential: $('#b-conf').checked,
          proven: $('#b-proven').value, specs: $('#b-specs').value, maturity: picked('.mkmat')[0] || '', scope: picked('.mkscope'), materials: picked('.mkmats')[0] || '',
          hazards: picked('.mkhaz'), funding: picked('.mkfund')[0] || '', decide_by: $('#b-dec').value, trial: $('#b-trial').checked, trial_note: '', partner: $('#b-partner').value,
          ramp: $$('.mkramp-r').map(function (r) { return { stage: r.dataset.st, qty: parseFloat($('.mkr-q', r).value), when: $('.mkr-w', r).value, unit: unit }; }).filter(function (x) { return x.qty > 0; }) };
      };
      var fill = function (d) {
        ['title', 'prod:product', 'sec:sector', 'scale', 'vol:volume', 'time:timing', 'q:quality', 'notes', 'proven', 'specs'].forEach(function (x) { var a = x.split(':'), el = $('#b-' + a[0]); if (el && d[a[1] || a[0]]) el.value = d[a[1] || a[0]]; });
        $$('.mksteps .arole').forEach(function (b) { if ((d.steps || []).indexOf(b.dataset.k) >= 0) b.setAttribute('aria-pressed', 'true'); });
        $$('.mkreg .arole').forEach(function (b) { if ((d.regions || []).indexOf(b.dataset.k) >= 0) b.setAttribute('aria-pressed', 'true'); });
        [['.mkmat', 'maturity'], ['.mkscope', 'scope'], ['.mkmats', 'materials'], ['.mkhaz', 'hazards'], ['.mkfund', 'funding']].forEach(function (g) { var v = [].concat(d[g[1]] || []); $$(g[0] + ' .arole').forEach(function (b) { if (v.indexOf(b.dataset.k) >= 0) b.setAttribute('aria-pressed', 'true'); }); });
        if (d.decide_by) $('#b-dec').value = d.decide_by;
        if (d.partner && PART[d.partner]) $('#b-partner').value = d.partner;
        $('#b-trial').checked = !!d.trial;
        (d.ramp || []).forEach(function (p) { var r = $('.mkramp-r[data-st="' + p.stage + '"]'); if (r) { $('.mkr-q', r).value = p.qty; $('.mkr-w', r).value = p.when || ''; } if (p.unit) $('#b-unit').value = p.unit; });
        $('#b-must').checked = !!d.region_must; $('#b-conf').checked = !!d.confidential;
      };
      var meter = function () {
        var d = read(), need = [d.product.length >= 3, !!d.sector, d.steps.length > 0, !!d.scale, d.volume.length >= 2, !!d.timing, d.regions.length > 0,
          !!$('#b-unit').value && d.ramp.some(function (p) { return p.stage === 'this-brief'; })];
        var extra = (d.ramp.length >= 2 ? 1 : 0) + (d.proven.length >= 10 || d.maturity ? 1 : 0) + (d.scope.length ? 1 : 0) + (d.funding ? 1 : 0) + (d.decide_by ? 1 : 0);
        var pct = Math.round(100 * (need.filter(Boolean).length + extra) / 13);
        $('#b-bar').style.width = pct + '%'; $('#b-pct').textContent = pct + '% complete' + (pct < 100 ? (need.every(Boolean) ? '. Growth numbers, funding and a decision date make firms want the work.' : '. Fill the starred fields to continue.') : '. A strong brief.');
        try { sessionStorage.setItem(draftKey, JSON.stringify(d)); } catch (e) {}
      };
      fill(draft); $('#mkb').addEventListener('input', meter); meter();
      var FROM = { briefing: 'your briefing', review: 'your red-team review', project: 'your project file', route: 'the route library', capability: 'the capability directory' };
      if (FROM[draft.from]) { var nb = document.createElement('p'); nb.className = 'small mkfrom'; nb.innerHTML = 'Started from ' + FROM[draft.from] + '. We filled in what we could; check each fact and add the rest.'; $('.mkstep').after(nb); }
      $('#mkb').addEventListener('submit', function (e) {
        e.preventDefault(); var out = $('#b-out'), btn = $('#mkb button[type=submit]'), d = read();
        var miss = [[d.product.length >= 3, 'what needs making'], [!!d.sector, 'sector'], [!!d.scale, 'scale'], [d.volume.length >= 2, 'how much, how often'], [!!d.timing, 'when'], [d.steps.length > 0, 'process steps'], [d.regions.length > 0, 'where it can be made'],
          [!!$('#b-unit').value, 'a unit for the volumes'], [d.ramp.some(function (p) { return p.stage === 'this-brief'; }), 'the quantity for this brief']].filter(function (x) { return !x[0]; }).map(function (x) { return x[1]; });
        if (miss.length) { out.textContent = 'Please add ' + (miss.length > 1 ? miss.slice(0, -1).join(', ') + ' and ' + miss[miss.length - 1] : miss[0]) + '.'; return; }
        btn.disabled = true; out.textContent = 'The editor is drafting your brief. This takes about half a minute…';
        if (TO) { d.to = TO.ref; d.widen = !$('#mkto-only') || !$('#mkto-only').checked; }
        call('/brief/draft', d).then(function (r) { review(d, r.doc, r.questions || []); }).catch(function (err) { out.textContent = err.message; btn.disabled = false; });
      });
      TO = null;
      if (qto) getJSON('/makers/link?ref=' + encodeURIComponent(qto)).then(function (l) {
        TO = l; var el = $('#mkto'); el.hidden = false;
        el.innerHTML = '<p class="mkto-k">Brief sent first to</p><p class="mkto-n"><b>' + esc(l.name) + '</b> <span class="mkv">Verified</span></p>' +
          '<p class="small">' + esc(l.label) + (l.loc ? ' &middot; ' + esc(l.loc) : '') + '. Your brief goes to them only. They have about one working day to say yes, ask you a question or pass. It is free for you and for them.</p>' +
          '<label class="mkchk small"><input type="checkbox" id="mkto-only"> Keep it with ' + esc(l.name) + ' only. Otherwise, if they pass or the day runs out, we send it to the handful of other firms whose profile fits.</label>';
        if (l.partner && $('#b-partner') && !draft.partner) $('#b-partner').value = l.partner;
      }).catch(function () { var el = $('#mkto'); el.hidden = false; el.innerHTML = '<p class="small">That firm&rsquo;s brief link is not active any more. Your brief will go to the firms whose profile fits.</p>'; });
    }).catch(oops);
  }
  function review(d, doc, qs) {
    window.scrollTo(0, 0);
    var b = Object.assign({}, d, { doc: doc });
    M.innerHTML = '<p class="small mkback"><a href="#" id="mkre">&larr; Change the facts</a></p>' +
      '<div class="mkbar"><p class="small mute mkstep">Step 2 of 2 &middot; ' + (doc ? 'Drafted only from what you gave. Check every word.' : 'Your brief as firms will see it.') + '</p>' +
      (doc ? '<button type="button" class="btn sm ghost" id="mked" aria-pressed="false">Edit wording</button>' : '') + '</div>' +
      docHtml(b, { edit: !!doc }) +
      (qs.length ? '<form class="aform mkq" id="mkq"><h2 class="side-h">Make it stronger</h2><p class="small mute">Answer any you can, then redraft. Skip them if you like.</p>' +
        qs.map(function (q, i) { return '<label class="ail" for="mkq' + i + '">' + esc(q.q) + '</label><p class="small mute mb0">' + esc(q.why) + '</p><textarea id="mkq' + i + '" rows="2" maxlength="400" data-q="' + esc(q.q) + '"></textarea>'; }).join('') +
        '<button class="btn sm ghost" type="submit">Redraft with my answers</button></form>' : '') +
      '<div class="mkgo"><label class="mkok small"><input type="checkbox" id="mkok"> <span>' + (d.to && TO ? 'I agree that this brief is shared with ' + esc(TO.name) + (d.widen ? ', and, if they pass or do not reply within about one working day, without my name with other firms chosen to fit it' : '') + '.' : 'I agree that this brief is shared, without my name, with firms chosen to fit it, and that if the first ones do not reply within one working day it may also go to others that fit.') + ' I agree to the <a href="/terms/" target="_blank" rel="noopener">terms of use</a>.</span></label><button class="btn btn-brief" type="button" id="mksend" disabled>' + (d.to && TO ? 'Approve and send to ' + esc(TO.name) : 'Approve and send') + '</button><p class="small mute">' + (d.to && TO ? 'It goes to ' + esc(TO.name) + ' first. ' + (d.widen ? 'If they pass or do not reply within about a working day, it goes to the other firms whose profile fits, without your name.' : 'It stays with them only, unless you widen it later.') : 'It goes to the firms whose profile fits. Your name stays hidden until you accept one.') + '</p><p class="small" id="mkso" aria-live="polite"></p></div>';
    $('#mkre').addEventListener('click', function (e) { e.preventDefault(); form(); });
    var ed = $('#mked'); if (ed) ed.addEventListener('click', function () {
      var on = ed.getAttribute('aria-pressed') !== 'true'; ed.setAttribute('aria-pressed', on); ed.textContent = on ? 'Done editing' : 'Edit wording';
      $('#fbd').classList.toggle('fbd-editing', on);
      $$('#fbd [data-f], #fbd [data-k]').forEach(function (el) { (el.tagName === 'UL' ? $$('li', el) : [el]).forEach(function (x) { if (on) x.setAttribute('contenteditable', 'true'); else x.removeAttribute('contenteditable'); }); });
      if (on) { var f = $('#fbd [data-f]'); if (f) f.focus(); }
    });
    var grab = function () {
      if (!doc) return null;
      var o = { notes: {} };
      $$('#fbd [data-f]').forEach(function (el) { if (el.tagName === 'UL') o.requirements = $$('li', el).map(function (li) { return li.textContent.trim(); }).filter(Boolean); else o[el.dataset.f] = el.textContent.trim(); });
      $$('#fbd [data-k]').forEach(function (el) { o.notes[el.dataset.k] = el.textContent.trim(); });
      return Object.assign({}, doc, o);
    };
    var q = $('#mkq'); if (q) q.addEventListener('submit', function (e) {
      e.preventDefault(); var bt = $('button', q); bt.disabled = true; bt.textContent = 'Redrafting…';
      var ans = $$('textarea', q).map(function (t) { return { q: t.dataset.q, a: t.value }; }).filter(function (a) { return a.a.trim(); });
      call('/brief/draft', Object.assign({}, d, { answers: ans, notes: d.notes + (ans.length ? '\n' + ans.map(function (a) { return a.q + ' ' + a.a; }).join('\n') : '') })).then(function (r) {
        d.notes = (d.notes + (ans.length ? '\n' + ans.map(function (a) { return a.a; }).join('\n') : '')).slice(0, 1500); review(d, r.doc, r.questions || []);
      }).catch(function (err) { bt.textContent = err.message; });
    });
    $('#mkok').addEventListener('change', function () { $('#mksend').disabled = !this.checked; });
    $('#mksend').addEventListener('click', function () {
      if (!$('#mkok').checked) { $('#mkso').textContent = 'Please tick the box first.'; return; }
      var bt = $('#mksend'); bt.disabled = true; $('#mkso').textContent = 'Sending…';
      call('/brief/save', Object.assign({}, d, { doc: grab(), consent: true })).then(function (r) {
        try { sessionStorage.removeItem(draftKey); } catch (e2) {}
        location.hash = 'b=' + r.id + (r.held ? '&held=1' : '');
      }).catch(function (err) { $('#mkso').textContent = err.message; bt.disabled = false; });
    });
  }

  var until = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  function dibsLine(g) {
    var d = g.dibs; if (!d) return '';
    var n = esc(d.name || d.ref);
    return '<p class="small mkdib">' + ({ open: 'Sent through ' + n + '&rsquo;s own link. ' + (d.widen ? 'If they pass or the time runs out, it goes to the other firms that fit, without your name.' : 'It stays with them unless you widen it below.'),
      kept: n + ' said yes to your brief.', released: n + ' passed, or you widened the brief' + (d.widen ? '; it has gone to the other firms that fit.' : '.'), lapsed: n + ' did not reply in time' + (d.widen ? '; the brief has gone to the other firms that fit. They can still reply.' : '. They can still reply.') }[d.status] || '') + '</p>';
  }
  /* ---------- buyer: track a brief ---------- */
  var FIT = { 'as-is': 'Fits what we have today', 'with-changes': 'Fits with small changes', 'to-check': 'We need to check' };
  var NEXTS = { call: 'Introductory call', samples: 'Send samples', 'site-visit': 'Site visit', trial: 'Trial run', proposal: 'Written proposal' };
  var picked = function (sel) { var b = $(sel + ' .arole[aria-pressed="true"]'); return b ? b.dataset.k : ''; };
  var wireOne = function (sel) { $$(sel + ' .arole').forEach(function (b) { b.addEventListener('click', function () { var on = b.getAttribute('aria-pressed') !== 'true'; $$(sel + ' .arole').forEach(function (o) { o.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }); };
  var QNOTE = 'Names, emails, links and phone numbers are taken out, so both sides stay anonymous.';
  function replyHtml(r, start) {
    r = r || {};
    var rows = [start ? ['Earliest start', start] : null, r.fit ? ['Equipment', FIT[r.fit] + (r.fit_note ? ': ' + r.fit_note : '')] : r.fit_note ? ['Equipment', r.fit_note] : null, r.lead ? ['First batch', r.lead] : null, r.next ? ['Proposed next step', NEXTS[r.next]] : null].filter(Boolean);
    return rows.length ? '<dl class="mkrep small">' + rows.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>' : '';
  }
  function buyerQs(g) {
    var qs = g.qs || [];
    if (!qs.length) return '';
    return '<h2 class="side-h">Questions from manufacturers' + (qs.filter(function (q) { return !q.a; }).length ? ' <span class="mkbadge">' + qs.filter(function (q) { return !q.a; }).length + ' to answer</span>' : '') + '</h2>' +
      '<p class="small mute">They do not see your name or email, and you see only their reference. ' + QNOTE + '</p>' +
      qs.map(function (q) {
        return '<div class="mkcard mkqa"><p class="small mute mb0">' + esc(q.ref) + ' asked &middot; ' + esc(String(q.created).slice(0, 10)) + '</p><p class="mkq-q">' + esc(q.q) + '</p>' +
          (q.a ? '<p class="small"><b>Your answer:</b> ' + esc(q.a) + (q.shared ? ' <span class="mute">(shown to every manufacturer on this brief)</span>' : '') + '</p>'
            : g.status === 'open' ? '<form class="aform mkans" data-q="' + q.id + '"><textarea rows="2" maxlength="800" required aria-label="Your answer" placeholder="Your answer"></textarea><label class="mcheck small"><input type="checkbox"> Show this answer to every manufacturer on this brief</label><div class="mrow"><button class="btn sm" type="submit">Send answer</button></div><p class="small mkao" aria-live="polite"></p></form>' : '') + '</div>';
      }).join('');
  }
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
        : g.dibs && g.dibs.status === 'open' ? esc(g.dibs.name || g.dibs.ref) + ' has it first, until ' + esc(until(g.dibs.until)) + '. You get an email when they answer.'
        : g.sent ? 'Firms reply by ' + esc(g.deadline) + '. A firm that has not opened it in 3 days gets a reminder; after 7 days the next best profile gets it.'
        : g.matched ? g.matched + ' profiles fit, but none of these firms has joined First Tonne yet. We are inviting them now; you will get an email when one answers.'
        : 'No profiles fit yet. Widen the brief below, or wait: new firms are added every day.';
      var cards = g.cards.slice().sort(function (a, c) { var w = { accepted: 0, interested: 1 }; return (w[a.status] == null ? 2 : w[a.status]) - (w[c.status] == null ? 2 : w[c.status]); });
      var live = cards.filter(function (c) { return c.status !== 'matched'; }), wait = cards.filter(function (c) { return c.status === 'matched'; });
      M.innerHTML = back('#', 'Your briefs') + '<p class="kick mb0">' + esc(g.id) + ' &middot; ' + esc(g.created.slice(0, 10)) + '</p><h2 class="mkt">' + esc(b.title || b.product) + '</h2>' +
        '<ol class="mkst">' + STAGES.map(function (s, i) { return '<li class="' + (i < cur ? 'done' : i === cur ? 'now' : '') + '"><span></span>' + s[1] + '</li>'; }).join('') + '</ol>' +
        '<p class="mknext"><b>Next:</b> ' + next + '</p>' + dibsLine(g) +
        '<p class="small mute">' + g.matched + ' matched &middot; ' + g.sent + ' sent &middot; ' + g.opened + ' opened' + (g.declined ? ' &middot; ' + g.declined + ' declined' : '') + (g.lapsed ? ' &middot; ' + g.lapsed + ' did not reply' : '') + '</p>' +
        (g.status === 'open' && !g.interested && (g.sent || !g.matched) ? '<div class="mkwid"><p class="small"><b>Widen the brief</b> to reach more firms:</p><div class="aroles">' +
          (g.dibs && g.matched <= 1 ? '<button type="button" class="arole" data-w="others">Send to other firms that fit</button>' : '') +
          (b.scale ? '<button type="button" class="arole" data-w="scale">Any scale</button>' : '') + ((b.regions || []).length ? '<button type="button" class="arole" data-w="region">Anywhere</button>' : '') +
          (b.timing !== 'later' ? '<button type="button" class="arole" data-w="timing">Later start</button>' : '') + '</div></div>' : '') +
        buyerQs(g) + '<h2 class="side-h">Matching profiles</h2>' + (live.length ? live.map(tcard).join('') : '') + (wait.length ? '<p class="small mute">' + (live.length ? wait.length + ' more profile' + (wait.length === 1 ? ' fits' : 's fit') : wait.length + ' profile' + (wait.length === 1 ? ' fits' : 's fit')) + ' but ' + (wait.length === 1 ? 'is' : 'are') + ' not on First Tonne yet. We invite them, and the brief goes out as they join.</p><div class="mkcs">' + wait.map(function (c) { return '<span class="mkc">' + esc(c.ref) + ' &middot; ' + esc(c.fit) + '</span>'; }).join('') + '</div>' : '') + (!cards.length ? '<p class="small mute">None yet.</p>' : '') +
        '<h2 class="side-h">Your brief</h2>' + docHtml(b, { id: g.id, date: g.created.slice(0, 10) }) + '<p class="mkpdf">' + pdfBtn() + '</p>' +
        (g.status === 'open' || g.status === 'held' ? '<p class="small mute"><button type="button" class="linkbtn small" id="mkclose">Close this brief</button> when you have what you need.</p>' : '');
      $$('[data-w]').forEach(function (x) { x.addEventListener('click', function () { var o = {}; if (x.dataset.w !== 'others') o[x.dataset.w] = x.dataset.w === 'timing' ? 'later' : 'any'; x.disabled = true; call('/brief/widen', Object.assign({ id: id }, o)).then(function () { track(id); }).catch(oops); }); });
      $$('[data-acc]').forEach(function (x) { x.addEventListener('click', function () { x.disabled = true; call('/brief/decide', { id: id, ref: x.dataset.ref, accept: x.dataset.acc === '1' }).then(function () { track(id); }).catch(oops); }); });
      $$('.mkans').forEach(function (f) { f.addEventListener('submit', function (e) { e.preventDefault(); var bt = $('button', f); bt.disabled = true;
        call('/brief/answer', { id: id, qid: +f.dataset.q, a: $('textarea', f).value, shared: $('input', f).checked }).then(function () { track(id); }).catch(function (err) { bt.disabled = false; $('.mkao', f).textContent = err.message; }); }); });
      $$('[data-fq]').forEach(function (x) { x.addEventListener('click', function () { call('/brief/follow', { id: id, ref: x.dataset.ref, q: x.dataset.fq, answer: x.dataset.a }).then(function () { track(id); }).catch(oops); }); });
      wirePdf('First Tonne brief ' + id);
      var c = $('#mkclose'); if (c) c.addEventListener('click', function () { if (c.dataset.sure !== '1') { c.dataset.sure = '1'; c.textContent = 'Tap again to close it'; return; } call('/brief/close', { id: id }).then(function () { location.hash = ''; }); });
    }).catch(oops);
  }
  function tcard(c) {
    var st = { matched: 'Not yet on First Tonne', sent: 'Sent', opened: 'Opened', interested: 'Interested', accepted: 'Introduced', rejected: 'You passed' }[c.status] || c.status;
    var h = '<div class="mkcard' + (c.status === 'interested' || c.status === 'accepted' ? ' mkyes' : '') + '"><p class="mkref"><b>' + esc(c.name || c.ref) + '</b>' + (c.name ? '<span class="small mute"> ' + esc(c.ref) + '</span>' : '') +
      '<span class="mkst-t small">' + esc(st) + '</span></p><p class="small mb0">' + esc(c.fit) + ' &middot; ' + esc(c.loc || '') + (c.verified ? ' &middot; <span class="mkv">Verified</span>' : '') + '</p>' +
      '<div class="mkcs">' + chips(c.caps, 'capabilities') + '</div>';
    if (c.status === 'interested') h += (c.note ? '<blockquote class="small">' + esc(c.note) + '</blockquote>' : '') + replyHtml(c.reply, c.capacity_date) + (c.website ? '<p class="small"><a href="' + esc(c.website) + '" target="_blank" rel="noopener">' + esc(c.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) + '</a></p>' : '') +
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
        var qc = qp('claim');
        M.innerHTML = back('#', 'Partners') + '<h2 class="mkt">' + (qc ? 'Claim profile ' + esc(qc) : 'Your firm on First Tonne') + '</h2>' +
          '<p>Buyers on First Tonne send short briefs for work they need done: making, developing, testing, piloting or supplying. If your firm is on our list, briefs that fit your profile reach you here and by email, without the buyer&rsquo;s name until you say yes and they accept. It is free during the beta.</p>' +
          (f.pending.length ? '<p class="mknext">We are checking your claim for <b>' + esc(f.pending[0].website) + '</b>, usually within one working day. You will get an email when your profile is yours.</p>'
            : (f.free_mail ? '<p class="small">Signed in as ' + esc(f.email) + ', a personal address. Sign in with your work email instead and the profile opens at once, or ask us to check your claim below.</p>' : '<p class="small">Your email domain, ' + esc(f.email.split('@')[1]) + ', does not match the website on ' + (qc ? 'this profile' : 'any profile we list') + '. Tell us your company website and we will check it by hand.</p>') +
              '<form class="aform" id="mkcl"><label class="ail" for="mkw">Your company website</label><input id="mkw" maxlength="200" placeholder="example.com" required>' +
              '<label class="ail" for="mkrole">Your role</label><input id="mkrole" maxlength="80" placeholder="e.g. Business development manager">' +
              '<button class="btn sm" type="submit">Ask to claim this profile</button><p class="small mute">We check that you work there, usually within one working day.</p><p class="small" id="mkclo" aria-live="polite"></p></form>');
        var cl = $('#mkcl'); if (cl) cl.addEventListener('submit', function (e) { e.preventDefault(); call('/firm/claim', { website: $('#mkw').value, ref: qc, role: $('#mkrole').value }).then(function () { firm(); }).catch(function (err) { $('#mkclo').textContent = err.message; }); });
        return;
      }
      var s = f.stats || {}, open = f.inbox.filter(function (x) { return x.open && (x.status === 'sent' || x.status === 'opened'); });
      M.innerHTML = back('#', 'Partners') + '<h2 class="mkt">' + f.firms.map(function (x) { return esc(x.name); }).join(', ') + '</h2>' +
        '<p class="small mb0"><span class="mkv">Verified</span> ' + f.firms.map(function (x) { return esc(x.words.label) + ' &middot; ' + esc(x.ref); }).join(', ') + '</p>' +
        '<p class="small mute">' + (s.matched || 0) + ' brief' + (s.matched === 1 ? '' : 's') + ' matched your profile &middot; ' + (s.sent || 0) + ' sent to you &middot; ' + (s.introduced || 0) + ' introductions</p>' +
        '<h2 class="side-h">Briefs for you' + (open.length ? ' <span class="mkbadge">' + open.length + ' to answer</span>' : '') + '</h2>' +
        (f.inbox.length ? f.inbox.map(function (x) {
          // Each status has its own coloured tag (Tesh, 18 Dec 2026): green new, red declined, and so on.
          var st = { sent: 'New', opened: 'To answer', interested: 'You said yes', accepted: 'Introduced', declined: 'Declined', lapsed: 'Expired', rejected: 'Buyer passed' }[x.status] || x.status, tone = x.status;
          if (x.dibs && x.dibs.status === 'open' && (x.status === 'sent' || x.status === 'opened')) { st = 'Yours first until ' + until(x.dibs.until); tone = 'dibs'; }
          else if (x.direct && (x.status === 'sent' || x.status === 'opened')) { st = 'Via your link'; tone = 'link'; }
          return '<div class="mkcard"><p class="mkref"><a href="#f=' + esc(x.id) + '&r=' + esc(x.ref) + '"><b>' + esc(x.brief.title || x.brief.product) + '</b></a><span class="mktag mktag-' + esc(tone) + '">' + esc(st) + '</span></p>' +
            '<p class="small mute mb0">' + esc(x.id) + ' &middot; ' + esc(x.brief.scale || 'any') + ' scale &middot; ' + esc(x.brief.volume) + (x.open && (x.status === 'sent' || x.status === 'opened') ? ' &middot; reply by ' + esc(x.deadline) : '') + '</p></div>';
        }).join('') : '<p class="small mute">No briefs yet. They arrive here and by email when a buyer&rsquo;s brief fits your profile.</p>') +
        planHtml(f) + demandHtml(f) + linkHtml(f) + capHtml(f) + '<h2 class="side-h">Funding calls in your sectors</h2><div id="mkfund"><p class="small mute">Loading&hellip;</p></div>' +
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
      wireCap(f); funding(f); wireLink(); wirePlan();
      // Scale-up jobs board (Tesh, 18 Dec 2026): claimed firms post roles and read applications here (jobs-firm.js).
      if (window.ftJobsFirm) { var jb = document.createElement('section'); jb.id = 'mkjobs'; M.appendChild(jb); window.ftJobsFirm(jb); }
    }).catch(oops);
  }
  /* ---------- firm: plan and fees (Tesh, 18 Dec 2026). Absent while pricing is switched off on the server. ---------- */
  var usd = function (n) { return 'USD ' + Number(n).toLocaleString('en-US'); };
  function feeLine(x) {
    var fe = x.fee; if (!fe) return '';
    var t = { 'own-link': 'This brief came through your own link, so an introduction is free to you.', plan: 'Introductions are included in your plan.',
      'first-free': 'Your first introduction is free. If the buyer chooses to meet you, there is nothing to pay.' }[fe.why] ||
      ('If the buyer chooses to meet you, the introduction fee is ' + usd(fe.usd) + '. With a plan, every introduction is included. Saying yes is free, and nothing is charged unless the buyer chooses you.');
    return '<p class="small mkfee">' + t + '</p>';
  }
  function planHtml(f) {
    var P = f.plan; if (!P) return '';
    var p = P.prices;
    return '<h2 class="side-h">Your plan</h2>' + f.firms.map(function (fm) {
      var s = P.subs[fm.ref] || { status: 'none' }, has = s.status === 'active' || s.status === 'reserved';
      var head = has ? (s.status === 'active' ? 'Subscribed' : 'Plan reserved') + ': ' + usd(s.price) + (s.period === 'year' ? ' a year' : ' a month') + (s.founding ? ', founding price, kept while your plan stays on' : '')
        : 'No plan: pay only per introduction';
      return '<div class="mkplan" data-ref="' + esc(fm.ref) + '"><p class="mkto-k">' + esc(fm.ref) + '</p><p class="mkplan-h">' + esc(head) + '</p>' +
        (has ? '<p class="small">Every introduction is included, with demand insights for your field and up to ' + p.slots_plan + ' open capacity slots.' + (s.status === 'reserved' && !P.payments ? ' Card payment is not open yet: we will email you before anything is charged, and you can cancel at any time before then.' : '') + '</p><button type="button" class="btn sm ghost mkplan-x">Cancel the plan</button>'
          : '<ul class="small mkplan-l"><li><b>With a plan, ' + usd(p.month) + ' a month</b> or ' + usd(p.year) + ' a year: every introduction included, demand insights for your field, up to ' + p.slots_plan + ' open capacity slots.' +
            (P.founding_left ? ' <b>Founding price ' + usd(p.founding) + ' a month</b> (' + usd(p.founding_year) + ' a year) for the first 100 firms, kept while you stay subscribed: ' + P.founding_left + ' left.' : '') + '</li>' +
            '<li><b>Without a plan:</b> ' + usd(p.accept) + ' per introduction on a manufacturing, development or pilot brief, ' + usd(p.accept_lab) + ' on a lab test. Your first introduction is free.</li>' +
            '<li>Always free: your profile, the Verified tag, reading briefs, asking questions, saying yes, and every brief through your own link.</li></ul>' +
            '<div class="mrow"><button type="button" class="btn sm mkplan-go" data-p="month">' + (P.payments ? 'Subscribe' : 'Reserve') + ' monthly</button><button type="button" class="btn sm ghost mkplan-go" data-p="year">' + (P.payments ? 'Subscribe' : 'Reserve') + ' yearly</button></div>' +
            (P.payments ? '' : '<p class="small mute">Card payment is not open yet. Reserving keeps your price and starts your plan now; we email you before anything is charged.</p>')) +
        '<p class="small mkplan-o" aria-live="polite"></p></div>';
    }).join('') + '<p class="small mute">Payment never changes which briefs reach you or how buyers see you.</p>';
  }
  function wirePlan() {
    $$('.mkplan').forEach(function (d) {
      var go = function (body) { call('/firm/plan', Object.assign({ ref: d.dataset.ref }, body)).then(function () { firm(); }).catch(function (err) { $('.mkplan-o', d).textContent = err.message; }); };
      $$('.mkplan-go', d).forEach(function (b) { b.addEventListener('click', function () { b.disabled = true; go({ period: b.dataset.p }); }); });
      var x = $('.mkplan-x', d); if (x) x.addEventListener('click', function () { if (x.dataset.sure) return go({ action: 'cancel' }); x.dataset.sure = '1'; x.textContent = 'Tap again to cancel. A founding price is not kept after cancelling.'; });
    });
  }
  function demandHtml(f) {
    var d = f.demand; if (!d) return '';
    var rows = function (t, list, grp) { return list && list.length ? '<p class="ail">' + t + '</p><p class="small">' + list.map(function (r) { return esc(grp ? lab(grp, r[0]) : r[0]) + ' <b>' + r[1] + '</b>'; }).join(' &middot; ') + '</p>' : ''; };
    return '<h2 class="side-h">Demand in your field</h2><p class="small">' + (d.briefs ? '<b>' + d.briefs + '</b> brief' + (d.briefs === 1 ? '' : 's') : 'No briefs yet') + ' in the last ' + d.days + ' days asked for a step or sector you offer, whether or not it was sent to you.</p>' +
      (d.by_step ? rows('By process step', d.by_step, 'capabilities') + rows('By scale', d.by_scale) + rows('By region', d.by_region) + rows('By month', d.by_month)
        : (f.plan && d.briefs ? '<p class="small mute">A plan shows the breakdown by process step, scale, region and month.</p>' : ''));
  }

  /* ---------- firm: its own brief link and Verified badge (Tesh, 18 Dec 2026) ---------- */
  function linkHtml(f) {
    return '<h2 class="side-h">Your brief link</h2><p class="small mute">Put this link on your website, in email signatures and in replies to enquiries. A brief sent through it comes to you first and only, and it is always free to you: no other firm sees it for about one working day, or longer if you say yes. Buyers get a clear, structured brief instead of a vague enquiry.</p>' +
      f.firms.map(function (p) {
        var badge = '<a href="' + p.link + '" title="Send us a brief on First Tonne"><img src="' + location.origin + '/assets/img/ft-verified-badge.svg" alt="Verified on First Tonne: send us a brief" width="200" height="48"></a>';
        return '<div class="mklink-box"><p class="small mb0"><b>' + esc(p.ref) + '</b></p><div class="mkcopy"><input readonly value="' + esc(p.link) + '" aria-label="Your brief link"><button type="button" class="btn sm ghost" data-copy="' + esc(p.link) + '">Copy link</button></div>' +
          '<details class="small"><summary>Add the Verified badge to your website</summary><p><img src="/assets/img/ft-verified-badge.svg" alt="Verified on First Tonne" width="200" height="48"></p><div class="mkcopy"><input readonly value="' + esc(badge) + '" aria-label="Badge code"><button type="button" class="btn sm ghost" data-copy="' + esc(badge) + '">Copy code</button></div></details></div>';
      }).join('');
  }
  function wireLink() {
    $$('[data-copy]').forEach(function (b) { b.addEventListener('click', function () {
      var t = b.dataset.copy, done = function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = /^<a/.test(t) ? 'Copy code' : 'Copy link'; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, function () { b.previousSibling.select(); });
      else { b.previousSibling.select(); try { document.execCommand('copy'); done(); } catch (e) {} } }); });
  }
  /* ---------- firm: open capacity ---------- */
  function capHtml(f) {
    var mineCaps = []; f.firms.forEach(function (p) { (p.capabilities || []).forEach(function (k) { if (mineCaps.indexOf(k) < 0) mineCaps.push(k); }); });
    if (!mineCaps.length) mineCaps = Object.keys(T.taxonomy.capabilities);
    var today = new Date().toISOString().slice(0, 10);
    return '<h2 class="side-h">Open capacity</h2><p class="small mute">Free time on your lines? Post it and buyers see it on the board, under your reference code only. Each slot leaves the board at its end date or after 60 days; we remind you before then.</p>' +
      (f.capacity.length ? timeline(f.capacity, function (x) { return '<p class="mktl-a"><span class="mktl-st">' + (x.status === 'open' ? 'On the board' : 'Ended') + '</span><button type="button" class="mklink mkcr" data-id="' + esc(x.id) + '">Renew</button><button type="button" class="mklink mkcx" data-id="' + esc(x.id) + '">Remove</button></p>'; }) : '') +
      '<details class="mkcapf"' + (f.capacity.length ? '' : ' open') + '><summary class="small">Post open capacity</summary><form class="aform" id="mkcapf">' +
      (f.firms.length > 1 ? '<label class="ail" for="mkcref">Profile</label><select id="mkcref">' + f.firms.map(function (p) { return '<option>' + esc(p.ref) + '</option>'; }).join('') + '</select>' : '') +
      '<p class="ail">Process steps with free capacity *</p><div class="aroles mkcsel">' + mineCaps.map(function (k) { return '<button type="button" class="arole" data-k="' + k + '" aria-pressed="false">' + esc(lab('capabilities', k)) + '</button>'; }).join('') + '</div>' +
      '<p class="ail">Scale</p><div class="aroles mkcz" data-one="1">' + ['lab', 'pilot', 'commercial'].map(function (z) { return '<button type="button" class="arole" data-k="' + z + '" aria-pressed="false">' + z + '</button>'; }).join('') + '</div>' +
      '<div class="mkrow"><label class="aig"><span class="ail">Free from</span><input type="date" id="mkcfrom" value="' + today + '" min="' + today + '"></label><label class="aig"><span class="ail">Until (optional)</span><input type="date" id="mkcto" min="' + today + '"></label></div>' +
      '<label class="ail" for="mkceq">Equipment</label><input id="mkceq" maxlength="200" placeholder="e.g. 2 x 2,000 L glass-lined reactors, spray dryer 50 kg/h">' +
      '<label class="ail" for="mkcn">Note for buyers</label><textarea id="mkcn" rows="2" maxlength="400" placeholder="e.g. Suits campaigns of 4 to 8 weeks; solvent work welcome"></textarea>' +
      '<p class="small mute">Please leave out your company name and contact details: buyers see your reference code only, and we remove them if they slip in.</p>' +
      '<button class="btn sm" type="submit">Post to the board</button><p class="small" id="mkcapo" aria-live="polite"></p></form></details>';
  }
  function wireCap(f) {
    $$('#mkcapf .arole').forEach(function (b) { b.addEventListener('click', function () {
      var on = b.getAttribute('aria-pressed') !== 'true';
      if (on && b.parentNode.dataset.one) $$('.arole', b.parentNode).forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
      b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); });
    var fm = $('#mkcapf'); if (fm) fm.addEventListener('submit', function (e) {
      e.preventDefault();
      var on = function (s) { return $$(s + ' .arole[aria-pressed="true"]').map(function (b) { return b.dataset.k; }); };
      call('/firm/capacity/save', { ref: $('#mkcref') ? $('#mkcref').value : f.firms[0].ref, capabilities: on('.mkcsel'), scale: on('.mkcz')[0] || '', from: $('#mkcfrom').value, to: $('#mkcto').value, equipment: $('#mkceq').value, note: $('#mkcn').value })
        .then(function () { $('#mkcapo').textContent = 'Posted. Buyers see it on the board now.'; setTimeout(firm, 900); }).catch(function (err) { $('#mkcapo').textContent = err.message; });
    });
    $$('.mkcr').forEach(function (b) { b.addEventListener('click', function () { call('/firm/capacity/renew', { id: b.dataset.id }).then(function () { firm(); }).catch(function (err) { b.textContent = err.message; }); }); });
    $$('.mkcx').forEach(function (b) { b.addEventListener('click', function () { call('/firm/capacity/remove', { id: b.dataset.id }).then(function () { firm(); }).catch(function (err) { b.textContent = err.message; }); }); });
  }
  /* ---------- firm: funding calls that fit its region and sectors (from the public /funding/ list) ---------- */
  var ENERGY = ['batteries', 'hydrogen-energy', 'electrolysers-fuel-cells', 'carbon-capture', 'sustainable-fuels', 'critical-minerals', 'bulk-chemicals', 'catalysts-sorbents', 'chemical-recycling', 'membranes-water'];
  var CSEC = { all: null, 'all-energy': ENERGY, hydrogen: ['hydrogen-energy', 'electrolysers-fuel-cells', 'sustainable-fuels'] };
  function funding(f) {
    var el = $('#mkfund'); if (!el) return;
    var secs = [], ctry = [];
    f.firms.forEach(function (p) { secs = secs.concat(p.sectors || []); ctry.push(p.country || ''); });
    var any = function (list) { return ctry.some(function (x) { return list.indexOf(x) >= 0; }); };
    var inRegion = function (c) {
      if (/associated/i.test(c.region)) return any(EEA.concat(ASSOC));
      if (/^EU\b/.test(c.region)) return any(EEA);
      if (/United Kingdom/.test(c.region)) return any(['United Kingdom']);
      if (/United States/.test(c.region)) return any(['United States']);
      return true;
    };
    var today = new Date().toISOString().slice(0, 10);
    fetch('/funding/calls.json').then(function (r) { return r.json(); }).then(function (d) {
      var hit = (d.calls || []).filter(function (c) {
        var next = (c.deadlines || []).filter(function (x) { return x >= today; })[0]; c._next = next;
        if (!next && !c.rolling) return false;
        var ok = (c.sectors || []).some(function (s) { var m = CSEC[s]; return m === null || (m || [s]).some(function (k) { return secs.indexOf(k) >= 0; }); });
        return ok && inRegion(c);
      });
      el.innerHTML = '<p class="small mute">Some calls fund the manufacturer directly; many fund start-ups that will need a manufacturer, so a call in your field is also a lead. Always check the funder&rsquo;s own page before applying.</p>' +
        (hit.length ? '<ul class="mkdl">' + hit.map(function (c) {
          var days = c._next ? Math.round((dnum(c._next) - dnum(today)) / 864e5) : null;
          return '<li><div class="mkdl-c' + (days != null && days <= 45 ? ' soon' : '') + '">' + (days == null ? '<b>Rolling</b><span>apply any time</span>' : '<b>' + days + '</b><span>days &middot; ' + dshort(c._next) + '</span>') + '</div>' +
            '<div class="mkdl-b"><a href="' + esc(c.url) + '" rel="noopener" target="_blank">' + esc(c.title) + '</a><p>' + esc(c.funder) + '</p><p class="mkdl-m">' + esc(c.region) + ' &middot; ' + esc(c.amount) + '</p></div></li>';
        }).join('') + '</ul>' : '<p class="small">No open call fits your region and sectors right now.</p>') +
        '<p class="small"><a href="/funding/">All open funding calls</a></p>';
    }).catch(function () { el.innerHTML = '<p class="small"><a href="/funding/">See open funding calls</a></p>'; });
  }
  var EEA = ['Austria', 'Belgium', 'Bulgaria', 'Croatia', 'Cyprus', 'Czech Republic', 'Czechia', 'Denmark', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Ireland', 'Italy', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta', 'Netherlands', 'Poland', 'Portugal', 'Romania', 'Slovakia', 'Slovenia', 'Spain', 'Sweden', 'Norway', 'Iceland', 'Liechtenstein'];
  var ASSOC = ['United Kingdom', 'Switzerland', 'Israel', 'Turkey', 'Serbia', 'Ukraine'];
  function firmQs(x, ask) {
    var qs = x.qs || [], mine = qs.filter(function (q) { return q.mine; }).length;
    if (!qs.length && !ask) return '';
    return '<h2 class="side-h">Questions to the buyer</h2>' +
      qs.map(function (q) { return '<div class="mkcard mkqa"><p class="small mute mb0">' + (q.mine ? 'You asked' : 'Another manufacturer asked') + ' &middot; ' + esc(String(q.created).slice(0, 10)) + '</p><p class="mkq-q">' + esc(q.q) + '</p>' +
        (q.a ? '<p class="small"><b>Buyer&rsquo;s answer:</b> ' + esc(q.a) + '</p>' : '<p class="small mute mb0">Waiting for the buyer&rsquo;s answer. You will get an email.</p>') + '</div>'; }).join('') +
      (ask && mine < 5 ? '<form class="aform" id="mkask"><label class="ail" for="mkaq">Need something clarified before you decide?</label><textarea id="mkaq" rows="2" maxlength="500" required placeholder="e.g. Is the solvent fixed, or could we propose an alternative?"></textarea>' +
        '<div class="mrow"><button class="btn sm ghost" type="submit">Ask the buyer</button></div><p class="small mute">The buyer will not see your name, and you will not see theirs. ' + QNOTE + '</p><p class="small" id="mkaqo" aria-live="polite"></p></form>' : '');
  }
  function fbrief(id, ref) {
    wait();
    Promise.all([meta(), call('/firm/me')]).then(function (r) {
      var x = r[1].inbox.filter(function (i) { return i.id === id && i.ref === ref; })[0];
      if (!x) { M.innerHTML = back('#firm', 'Your briefs') + '<p>That brief was not found.</p>'; return; }
      if (x.status === 'sent') call('/firm/open', { id: id, ref: ref }).catch(function () {});
      var b = x.brief, can = x.open && (x.status === 'sent' || x.status === 'opened'), ask = x.open && (can || x.status === 'interested');
      var me = r[1].firms.filter(function (p) { return p.ref === ref; })[0], W = (me && me.words) || { yes: 'Can you take it on?', kit: 'Your equipment', kitPh: 'Optional: which equipment', lead: 'Time to first batch', leadPh: 'e.g. 6 weeks from go-ahead' };
      var dib = x.dibs && x.dibs.status === 'open' && can ? '<div class="mkto"><p class="mkto-k">Sent to you first, through your own link</p><p class="small">No other firm sees this brief until <b>' + esc(until(x.dibs.until)) + '</b>. Say yes to keep it, or pass so the buyer can look elsewhere. It is free to you, always.</p>' +
        (x.dibs.extended ? '' : '<button type="button" class="btn sm ghost" id="mkext">Ask for one more working day</button>') + '<p class="small" id="mkexto" aria-live="polite"></p></div>' : '';
      M.innerHTML = back('#firm', 'Your briefs') + '<p class="kick mb0">For ' + esc(ref) + ' &middot; matched on your ' + (x.caps || []).map(function (c) { return esc(lab('capabilities', c)); }).join(', ') + '</p>' +
        dib + (can ? '<div class="mkact"><p class="mkact-q">' + esc(W.yes) + '</p><p class="small">Read the brief below, then answer. The buyer sees your name only if you say yes.</p><div class="mkact-b">' +
          '<a class="btn btn-brief" href="#mkyes" data-go="mkyes">Yes, we are interested</a>' + (ask ? '<a class="btn ghost" href="#mkask" data-go="mkask">Ask the buyer a question</a>' : '') +
          '<a class="btn mkno-b" href="#mkno" data-go="mkno">Not for us</a></div></div>' : '') + docHtml(b, { id: id, date: (b.created || x.sent || '').slice(0, 10), hideNotes: b.confidential }) + '<p class="mkpdf">' + pdfBtn() + '</p>' +
        firmQs(x, ask) +
        (can ? '<form class="aform mkyesf" id="mkyes"><p class="mkto-k">Say yes</p><h2 class="side-h">' + esc(W.yes) + '</h2>' +
          '<p class="ail">' + esc(W.kit) + '</p>' + chipset('mkfit', FIT, true) + '<input id="mkfn" maxlength="300" placeholder="' + esc(W.kitPh) + '" aria-label="' + esc(W.kit) + '">' +
          '<div class="mk2"><label class="aig"><span class="ail">Earliest start</span><input id="mkd" type="date"></label><label class="aig"><span class="ail">' + esc(W.lead) + '</span><input id="mkl" maxlength="60" placeholder="' + esc(W.leadPh) + '"></label></div>' +
          '<p class="ail">Proposed next step</p>' + chipset('mknx', NEXTS, true) +
          '<label class="ail" for="mkn">A note for the buyer</label><textarea id="mkn" rows="3" maxlength="600" placeholder="Why you fit, similar work you have done, what you would need from them"></textarea>' +
          '<p class="small mute">Please leave prices out for now. They come once you have talked.</p>' + feeLine(x) + '<div class="mrow"><button class="btn btn-brief mkyes-go" type="submit">Yes, we are interested</button></div>' +
          '<p class="small mute">The buyer then sees your name, website and this reply, and chooses whether to be introduced.</p></form>' +
          '<div class="mkno" id="mkno"><p class="mkno-k">Not for us</p><p class="small">Pick the reason and the brief closes for you. The buyer only sees a count of declines, never your name.</p><div class="aroles">' + Object.keys(DECLINE).map(function (k) { return '<button type="button" class="arole" data-d="' + k + '">' + DECLINE[k] + '</button>'; }).join('') + '</div></div>'
          : '<p class="mknext">' + ({ interested: 'You said yes. The buyer is deciding.', accepted: 'You have been introduced by email.', declined: 'You declined this brief.', lapsed: 'This brief expired.', rejected: 'The buyer went another way.' }[x.status] || 'This brief is closed.') + '</p>');
      wireOne('.mkfit'); wireOne('.mknx');
      $$('[data-go]').forEach(function (a) { a.addEventListener('click', function (e) { var t = document.getElementById(a.dataset.go); if (!t) return; e.preventDefault(); t.scrollIntoView({ behavior: 'smooth', block: 'start' }); var f = t.querySelector('textarea, input, button'); if (f && a.dataset.go !== 'mkno') setTimeout(function () { try { f.focus({ preventScroll: true }); } catch (x) {} }, 400); }); });
      var ex = $('#mkext'); if (ex) ex.addEventListener('click', function () { ex.disabled = true; call('/firm/dibs/extend', { id: id, ref: ref }).then(function (o) { $('#mkexto').textContent = 'Done. It is yours until ' + until(o.until) + '.'; ex.remove(); }).catch(function (err) { $('#mkexto').textContent = err.message; ex.disabled = false; }); });
      var y = $('#mkyes'); if (y) y.addEventListener('submit', function (e) { e.preventDefault(); call('/firm/respond', { id: id, ref: ref, action: 'interest', note: $('#mkn').value, capacity_date: $('#mkd').value, fit: picked('.mkfit'), fit_note: $('#mkfn').value, next: picked('.mknx'), lead: $('#mkl').value }).then(function () { fbrief(id, ref); }).catch(oops); });
      var aq = $('#mkask'); if (aq) aq.addEventListener('submit', function (e) { e.preventDefault(); var bt = $('button', aq); bt.disabled = true;
        call('/firm/ask', { id: id, ref: ref, q: $('#mkaq').value }).then(function () { fbrief(id, ref); }).catch(function (err) { bt.disabled = false; $('#mkaqo').textContent = err.message; }); });
      wirePdf('First Tonne brief ' + id);
      $$('[data-d]').forEach(function (d) { d.addEventListener('click', function () { call('/firm/respond', { id: id, ref: ref, action: 'decline', reason: d.dataset.d }).then(function () { fbrief(id, ref); }).catch(oops); }); });
    }).catch(oops);
  }

  // The page hero speaks to buyers; on the firm's own views it speaks to the firm instead (claim links land here).
  var HERO = null;
  function hero(firmSide) {
    var k = $('.hero .kick'), h1 = $('.hero h1'), l = $('.hero .lede'); if (!k || !h1 || !l) return;
    if (!HERO) HERO = [k.innerHTML, h1.innerHTML, l.innerHTML];
    var t = firmSide ? ['For firms &middot; Beta &middot; Free', 'Real projects, <em>sent to you</em>', 'Briefs from start-ups and scale-ups that fit what you do: making, developing, testing, piloting or supplying. You see the whole brief; the buyer sees your name only when you say yes.'] : HERO;
    k.innerHTML = t[0]; h1.innerHTML = t[1]; l.innerHTML = t[2];
  }
  function route() {
    hero(/^#(firm|f=)/.test(location.hash) || !!qp('claim'));
    if (!sess()) {
      // Keep ?claim= and ?to= through sign-in, so a claim link or a firm's brief link lands where it should.
      var nx = '/me/?next=' + encodeURIComponent('/makers/' + location.search + location.hash), qc = qp('claim'), qt = qp('to');
      if (qt) {
        M.innerHTML = '<div class="mkto"><p class="mkto-k">Send a brief</p><p class="mkto-n" id="mktn"><b>Loading&hellip;</b></p><p class="small" id="mktl"></p></div><p><a class="btn btn-brief" href="' + nx + '">Sign in free to write your brief</a></p><p class="small mute">First Tonne turns a few facts into a clear brief: what is to be made, how much, when and where. The firm reads it and answers, usually within a working day.</p>';
        getJSON('/makers/link?ref=' + encodeURIComponent(qt)).then(function (l) { $('#mktn').innerHTML = '<b>' + esc(l.name) + '</b> <span class="mkv">Verified</span>'; $('#mktl').textContent = l.label + (l.loc ? ' · ' + l.loc : '') + '. Your brief goes to them first.'; })
          .catch(function () { $('#mktn').innerHTML = '<b>Firms that fit your project</b>'; $('#mktl').textContent = 'That firm’s link is not active any more, but your brief still reaches the firms whose profile fits.'; });
        return;
      }
      M.innerHTML = qc ? '<h2 class="mkt">Claim your verified profile</h2><p>Profile <b>' + esc(qc) + '</b> is waiting for you. Sign in with your work email: an address at your company&rsquo;s own domain opens the profile straight away.</p><p><a class="btn" href="' + nx + '">Sign in to claim it</a></p><p class="small mute">Free. No password: we email you a sign-in link, or use Google.</p>'
        : '<p>Please <a href="' + nx + '">sign in</a> to use this page.</p>';
      return;
    }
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
