/* Project files: email sign-in, saved projects with a gate tracker, and "save to project" on briefings and reviews.
   Loaded on /me/, /ask/ and /review/. Shows nothing until the service says accounts are switched on.
   The session token lives in this browser's localStorage ('ft-sess'); sign out removes it. */
(function () {
  var cfg = document.getElementById('ftacc'); if (!cfg) return;
  var BASE = cfg.dataset.api, KEY = cfg.dataset.sitekey;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var sess = function () { try { return localStorage.getItem('ft-sess') || ''; } catch (e) { return ''; } };
  /* The site keeps the session in a cookie too, so it can open signed-in pages. Hand it over after signing in,
     and take it back on sign out. */
  var cookie = function () { var s = sess(); if (!s) return Promise.resolve(); return fetch('/auth/session', { method: 'POST', headers: { Authorization: 'Bearer ' + s } }).catch(function () {}); };
  var uncookie = function () { return fetch('/auth/session?out=1', { method: 'POST' }).catch(function () {}); };
  /* Where to go after signing in: the locked page the reader came from (same site only). */
  var NEXT = 'ft-next';
  var nextOf = function (v) { return v && /^\/(?!\/)[^\s\\]*$/.test(v) && !/^\/me\//.test(v) ? v : ''; };
  function goNext() { var n = ''; try { n = nextOf(localStorage.getItem(NEXT)); localStorage.removeItem(NEXT); } catch (e) {} if (n) { location.replace(n); return true; } return false; }
  function call(path, body) {
    var h = { 'Content-Type': 'application/json' }; if (sess()) h.Authorization = 'Bearer ' + sess();
    return fetch(BASE + path, { method: 'POST', headers: h, body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().then(function (j) {
        if (r.status === 401) { try { localStorage.removeItem('ft-sess'); } catch (e) {} }
        if (!r.ok) throw new Error(j && j.message || 'That did not work. Please try again.');
        return j;
      });
    });
  }
  var feat = null;
  function features() { return feat || (feat = BASE ? fetch(BASE + '/features').then(function (r) { return r.json(); }).catch(function () { return {}; }) : Promise.resolve({})); }
  var GATES = ['A', 'B', 'C', 'D', 'E'];
  var GST = [['not-started', 'Not started'], ['working', 'Working on it'], ['passed', 'Passed'], ['n/a', 'Not needed']];
  var FORM = { solids: 'Solids or powders', liquids: 'Liquids only', gases: 'Gases', mixed: 'Mixed phases' };
  var today = function () { return new Date().toISOString().slice(0, 10); };

  /* ---------- "Save to project file" on briefings and reviews (window.FTACC.offer) ---------- */
  window.FTACC = {
    offer: function (host, entry) {
      if (!host) return;
      features().then(function (f) {
        if (!f.accounts) return;
        var box = document.createElement('div'); box.className = 'asave';
        if (!sess()) { box.innerHTML = '<p class="small mb0"><b>Keep this with your project.</b> <a href="/me/">Start a free project file</a>: save briefings and reviews, track your gates, and get a short monthly check-in.</p>'; host.appendChild(box); return; }
        call('/me').then(function (me) {
          var pre = sessionStorage.getItem('ft-proj') || '';
          box.innerHTML = '<p class="small"><b>Save to a project file</b></p><div class="mrow"><select class="asavesel">' +
            me.projects.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === pre ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') +
            '<option value="">New project…</option></select><button type="button" class="btn sm">Save</button></div><p class="small mute mb0 asaveout" aria-live="polite"></p>';
          host.appendChild(box);
          $('button', box).addEventListener('click', function () {
            var id = $('select', box).value, out = $('.asaveout', box), p = me.projects.filter(function (x) { return x.id === id; })[0];
            var e = entry(); e.date = today();
            var proj = p ? strip(p) : { name: e.projectName || 'My project', facts: e.facts || {}, gates: {}, briefings: [] };
            proj.briefings = [e].concat(proj.briefings || []).slice(0, 40);
            if (!p && e.facts) proj.facts = e.facts;
            call('/project/save', { id: p ? p.id : undefined, project: proj }).then(function (r) {
              sessionStorage.setItem('ft-proj', r.id);
              out.innerHTML = 'Saved to <a href="/me/#p=' + esc(r.id) + '">' + esc(proj.name) + '</a>.';
            }).catch(function (err) { out.textContent = err.message; });
          });
        }).catch(function () {});
      });
    },
  };
  function strip(p) { return { name: p.name, summary: p.summary, facts: p.facts, gates: p.gates, briefings: p.briefings }; }

  /* ---------- Plant watch: the plants this reader follows, kept with the account ---------- */
  function localFollow() { try { var f = JSON.parse(localStorage.getItem('ft-follow')) || {}; return { plants: f.plants || [], sectors: f.sectors || [] }; } catch (e) { return { plants: [], sectors: [] }; } }
  function syncWatch(me) {
    // Follows made on this device before signing in join the account, and the account's follows come to this device.
    var a = me.watch || { plants: [], sectors: [] }, l = localFollow();
    var u = function (x, y) { return x.concat(y.filter(function (v) { return x.indexOf(v) < 0; })); };
    var plants = u(a.plants || [], l.plants), sectors = u(a.sectors || [], l.sectors);
    try { localStorage.setItem('ft-follow', JSON.stringify({ plants: plants, sectors: sectors })); } catch (e) {}
    me.watch = { plants: plants, sectors: sectors, weekly: !!a.weekly };
    if (plants.length !== (a.plants || []).length || sectors.length !== (a.sectors || []).length) call('/me/watch', { plants: plants, sectors: sectors }).catch(function () {});
    return me;
  }
  function watchBox(me) {
    var w = me.watch || { plants: [] };
    return '<div class="macct mwatch"><h2 class="side-h">Plants you follow</h2><div id="mwl" class="small">' + (w.plants.length ? 'Loading…' : 'None yet. Open <a href="/watch/">Plant watch</a> and press Follow on the plants that matter to you.') + '</div></div>';
  }
  function paintWatch(me) {
    var el = $('#mwl'), w = me.watch || { plants: [] }; if (!el || !w.plants.length) return;
    fetch('/watch/plants.json').then(function (r) { return r.json(); }).then(function (d) {
      var by = {}; d.plants.forEach(function (p) { by[p.slug] = p; });
      el.innerHTML = '<ul class="pw-same">' + w.plants.filter(function (s) { return by[s]; }).map(function (s) { var p = by[s];
        return '<li><a href="/watch/' + esc(s) + '/">' + esc(p.name) + '</a> <span class="mute">· ' + esc(p.org) + ' · last news ' + esc(p.last || '') + '</span></li>'; }).join('') + '</ul>';
    }).catch(function () { el.textContent = ''; });
  }
  /* ---------- the /me/ page ---------- */
  var M = document.getElementById('me'); if (!M) return;
  var DATA = null;
  var lib = function () { return DATA ? Promise.resolve(DATA) : fetch('/cases/data.json').then(function (r) { return r.json(); }).then(function (d) { DATA = d; return d; }); };
  var msg = function (t) { M.innerHTML = '<div class="ai"><p class="mb0">' + t + '</p></div>'; };
  var tsId = null;
  function token(el) {
    return new Promise(function (resolve, reject) {
      if (!KEY) return resolve('');
      /* Some networks block challenges.cloudflare.com, so the check never loads. Say what is wrong rather than
         asking the visitor to try again at something that cannot succeed. */
      if (!window.turnstile) return reject(new Error('The bot check cannot load on this network, so signing in will not work from here. Some office, campus and government networks block it. The case library, the routes, the answers and the calculators all work without it.'));
      var late = setTimeout(function () { reject(new Error('The bot check did not complete. Please try again.')); }, 25000);
      var pass = function (t) { clearTimeout(late); resolve(t); };
      var stop = function (e) { clearTimeout(late); reject(e); };
      try { if (tsId !== null) { window.turnstile.remove(tsId); tsId = null; }
        tsId = window.turnstile.render(el, { sitekey: KEY, size: 'flexible', callback: pass, 'error-callback': function () { stop(new Error('The bot check did not complete. Please try again.')); }, 'timeout-callback': function () { stop(new Error('The bot check did not complete. Please try again.')); }, 'expired-callback': function () { stop(new Error('The bot check did not complete. Please try again.')); } });
      } catch (e) { stop(e); }
    });
  }
  /* Google pop-up sign-in (Google Identity Services): One Tap where the browser allows it, and Google's own button,
     which opens a pop-up instead of leaving the page. The ID token goes to the service, which checks it with Google and
     hands back the same one-time token an email link carries. If Google's script cannot load, the plain button below
     (a full-page redirect) stays in place. */
  function popup(cid, box) {
    var go = function () {
      var g = window.google && window.google.accounts && window.google.accounts.id; if (!g || !document.body.contains(box)) return;
      g.initialize({ client_id: cid, ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true, itp_support: true, context: 'signin',
        callback: function (r) {
          var out = $('#mlout'); if (out) out.textContent = 'Signing you in…';
          fetch(BASE + '/auth/google/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential: r.credential }) })
            .then(function (x) { return x.json().then(function (j) { if (!x.ok) throw new Error(j.message || 'Google sign-in did not complete.'); return j; }); })
            .then(function (j) { location.hash = 't=' + j.t; })
            .catch(function (e) { if (out) out.textContent = e.message + ' You can also use your email.'; });
        } });
      var slot = document.createElement('div'); slot.className = 'mgsi-pop';
      box.insertBefore(slot, box.firstChild);
      g.renderButton(slot, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', logo_alignment: 'center', width: Math.min(320, box.clientWidth || 320) });
      var a = $('.mgsi', box); if (a) a.style.display = 'none';
      try { g.prompt(); } catch (e) {}
    };
    if (window.google && window.google.accounts) return go();
    var sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = go; document.head.appendChild(sc);
  }
  function signin(note) {
    var back = ''; try { back = nextOf(localStorage.getItem(NEXT)); } catch (e) {}
    if (!note && back) note = 'Sign in free to open that page. You will come straight back to it.';
    M.innerHTML = (note ? '<p class="small" role="alert">' + note + '</p>' : '') + '<div id="mgoo"></div><form class="aform" id="mlogin"><label for="memail" class="ail">Your email</label><div class="mrow"><input id="memail" type="email" autocomplete="email" required placeholder="you@company.com"><button class="btn" type="submit">Email me a sign-in link</button></div>' +
      '<div id="mtsw" class="tsw"></div><p class="small mute mb0" id="mlout" aria-live="polite">No password: we email you a link that works once. We use your email only to sign you in and, if you keep a project, for one short check-in a month that you can stop with one click.</p><p class="small mute mb0 mterms">By signing in you agree to the <a href="/terms/">terms of use</a> and the <a href="/privacy/">privacy notice</a>.</p></form>';
    features().then(function (f) {
      var box = $('#mgoo'); if (!f.google || !box) return;
      /* Google's own button style (white, the four-colour G), so it reads as the sign-in people know */
      box.innerHTML = '<a class="mgsi" href="/auth/google/start" style="display:flex;align-items:center;justify-content:center;gap:12px;width:100%;max-width:320px;min-height:44px;padding:0 16px;background:#fff;color:#1F1F1F;border:1px solid #747775;border-radius:24px;font:500 16px/1 Roboto,Arial,sans-serif;letter-spacing:.25px;text-decoration:none"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Sign in with Google</span></a><p class="small mute mor">or use your email</p>';
      if (f.google_client_id) popup(f.google_client_id, box);
    });
    $('#mlogin').addEventListener('submit', function (e) {
      e.preventDefault(); var b = $('button', e.target); b.disabled = true; var out = $('#mlout');
      token($('#mtsw')).then(function (t) { return call('/login', { email: $('#memail').value.trim(), token: t }); })
        .then(function () { e.target.innerHTML = '<p class="mb0"><b>Check your email.</b> We sent a sign-in link to ' + esc($('#memail') ? $('#memail').value : 'you') + '. It works once, for 20 minutes. You can close this tab.</p>'; })
        .catch(function (err) { out.textContent = err.message; b.disabled = false; });
    });
  }
  function gateMini(p) {
    return '<span class="mgates">' + GATES.map(function (g) { var s = (p.gates[g] || {}).status || 'not-started'; return '<i class="' + s.replace('/', '') + '" title="Gate ' + g + ': ' + s + '">' + g + '</i>'; }).join('') + '</span>';
  }
  function list(me, d) {
    var L = d.labels;
    var pl = me.plan;
    /* the header's Account menu reads these, so it can say who is signed in on every page */
    try { localStorage.setItem('ft-email', me.email || ''); if (pl) localStorage.setItem('ft-plan', pl.label + ' plan'); } catch (e) {}
    if (window.ftAcct) window.ftAcct();
    hero(false);
    M.innerHTML = (pl ? '<p class="small mtop"><b>' + esc(pl.label) + ' plan</b>' + (pl.key === 'beta' ? ', free during the beta' : '') + '. Today: ' + ((pl.used || {}).ask || 0) + ' of ' + pl.ask_day + ' AI answers, ' + ((pl.used || {}).review || 0) + ' of ' + pl.review_day + ' reviews.</p>' : '') +
      '<div class="mhead"><h2>Your projects</h2><button type="button" class="btn sm" id="mnew">New project</button></div>' +
      (me.projects.length ? '<div class="mlist">' + me.projects.map(function (p) {
        var f = p.facts || {}; return '<a class="mcard" href="#p=' + esc(p.id) + '"><b>' + esc(p.name) + '</b><span class="small mute">' + esc([L.sector[f.sector], L.stage[f.stage]].filter(Boolean).join(' · ') || 'No facts yet') + '</span>' + gateMini(p) +
          '<span class="small mute">' + (p.briefings || []).length + ' saved · updated ' + esc(String(p.updated).slice(0, 10)) + '</span></a>'; }).join('') + '</div>'
        : '<div class="ai"><p class="mb0">No projects yet. Start one, then save briefings and reviews to it from <a href="/ask/">Ask</a> and <a href="/review/">Review</a>.</p></div>') +
      watchBox(me) +
      '<p class="small mute mset"><a href="#settings">Account settings</a>: your plan, emails and sign out.</p>';
    $('#mnew').addEventListener('click', function () { edit({ name: '', summary: '', facts: {}, gates: {}, briefings: [] }, d); });
    paintWatch(me);
  }
  /* The page header says "Your project file". On #settings it should talk about the account instead, so swap the
     kicker, title, lede and tab title there and put the project wording back everywhere else. */
  var HERO = null;
  /* view styles go in the head once, so re-drawing a view never drops them */
  function addCss(id, css) { if (!document.getElementById(id)) document.head.insertAdjacentHTML('beforeend', css.replace('<style', '<style id="' + id + '"').replace(/<style id="\w+" id=/, '<style id=')); }
  var HEROES = { acct: ['Your account', 'Account <em>settings</em>', 'How you sign in, your plan and the emails we send you.', 'Account settings'],
    adm: ['Private · Owner only', 'Owner <em>admin</em>', 'Held briefs, claims to approve, matches to invite and outreach progress.', 'Owner admin'],
    ins: ['Private · Owner only', 'Beta <em>insights</em>', 'What signed-in readers use, ask and tell us, so the beta decides what gets built next.', 'Beta insights'] };
  function hero(acct) {
    var h = $('.hero'); if (!h) return;
    var k = $('.kick', h), t = $('h1', h), l = $('.lede', h), x = HEROES[acct === true ? 'acct' : acct];
    if (!HERO) HERO = { k: k && k.innerHTML, t: t && t.innerHTML, l: l && l.innerHTML, d: document.title };
    if (k) k.innerHTML = x ? x[0] : HERO.k;
    if (t) t.innerHTML = x ? x[1] : HERO.t;
    if (l) l.innerHTML = x ? x[2] : HERO.l;
    document.title = x ? x[3] + ' | First Tonne' : HERO.d;
  }
  /* Beta insights (/me/#insights): the owner's private readout of phase 4's counts. It needs the service's
     admin key, typed once and kept in this browser; nothing links here. */
  var INS_CSS = '<style id="minscss">.mins h2{font-size:22px;margin:34px 0 10px}.mins .kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}' +
    '@media (min-width:700px){.mins .kpis{grid-template-columns:repeat(4,1fr)}}.mins .kpi{border:1px solid #1F2733;border-radius:14px;padding:14px}.mins .kpi b{display:block;font-size:30px;line-height:1.1;color:#EEF2F7}' +
    '.mins .kpi span{font:500 11px/1.4 Plex,ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:#9AA4AD}.mins table{width:100%;border-collapse:collapse;font-size:14px}' +
    '.mins td,.mins th{text-align:left;padding:8px 6px;border-top:1px solid #1F2733;vertical-align:top}.mins th{font:500 11px/1.4 Plex,ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:#9AA4AD}' +
    '.mins td.n{text-align:right;white-space:nowrap}.mins .bar{height:6px;border-radius:3px;background:#2EE9FF;opacity:.7;margin-top:5px}.mins .ql li{margin:0 0 12px}.mins .days a{margin-right:14px}</style>';
  var AREA = { home: 'Home', ask: 'Ask', cases: 'Cases', evidence: 'Evidence', watch: 'Plant watch', funding: 'Funding calls', routes: 'Route library', scope: 'Scope of work', calc: 'Calculators', estimate: 'Estimate', review: 'Review', me: 'Account and projects', read: 'Books (read)', library: 'Books', tools: 'Tools', path: 'Find your path', 'for': 'Seat pages', answers: 'Answers', 'five-gates': 'Five Gates', about: 'About' };
  var TOOL = { ask: 'Asked the assistant', review: 'Reviewed a document', match: 'AI case readout', project: 'Saved a project', watch: 'Followed plants', 'cap-hit': 'Reached the free AI allowance', 'want-pro': 'Asked about Buyer Pro', 'want-topup': 'Asked about an AI top-up' };
  function insights() {
    hero('ins');
    var key = ''; try { key = localStorage.getItem('ft-admin') || ''; } catch (e) {}
    addCss('minscss', INS_CSS); var css = '';
    if (!key) {
      M.innerHTML = css + '<form class="aform" id="mik" style="max-width:420px"><label class="ail" for="mikv">Admin key</label><input id="mikv" type="password" autocomplete="off" required>' +
        '<div class="aact"><button class="btn sm" type="submit">Open</button></div><p class="small mute">The ADMIN_TOKEN you saved in GitHub. It is kept in this browser only.</p></form>';
      $('#mik').addEventListener('submit', function (e) { e.preventDefault(); try { localStorage.setItem('ft-admin', $('#mikv').value.trim()); } catch (x) {} insights(); });
      return;
    }
    var days = +(location.hash.split('=')[1] || 30) || 30;
    msg('<span class="spin"></span> Reading the counts…');
    fetch(BASE + '/insights?days=' + days, { headers: { Authorization: 'Bearer ' + key } }).then(function (r) {
      if (r.status === 404) { try { localStorage.removeItem('ft-admin'); } catch (e) {} throw new Error('That key did not work. Reload to try another.'); }
      return r.json();
    }).then(function (d) {
      var a = d.accounts || {}, v = d.votes || {};
      var kpi = function (n, l) { return '<div class="kpi"><b>' + (n || 0) + '</b><span>' + l + '</span></div>'; };
      var maxA = Math.max.apply(null, [1].concat((d.areas || []).map(function (r) { return r.accounts; })));
      var tbl = function (head, rows) { return rows.length ? '<table><tr>' + head.map(function (h, i) { return '<th' + (i ? ' class="n"' : '') + '>' + h + '</th>'; }).join('') + '</tr>' + rows.join('') + '</table>' : '<p class="small mute">Nothing yet.</p>'; };
      var q = function (r) { return '<li><span class="small mute">' + esc(r.day) + (r.seat ? ' · ' + esc(r.seat) : '') + (r.sector ? ' · ' + esc(r.sector) : '') + (r.vote ? ' · ' + (r.vote === 'up' ? '👍' : '👎') : '') + '</span><br>' + esc(r.q) + '</li>'; };
      addCss('madmcss', ADM_CSS); M.innerHTML = css + '<div class="mins"><p class="small mtabs"><b>Beta insights</b><a href="#admin">Admin</a><a href="#jobs-admin">Jobs</a></p><p class="small days">Last ' + d.days + ' days. <a href="#insights=7">7 days</a><a href="#insights=30">30 days</a><a href="#insights=90">90 days</a></p>' +
        '<div class="kpis">' + kpi(a.total, 'Accounts') + kpi(a.new, 'New') + kpi(a.active, 'Active') + kpi(a.active_7d, 'Active last 7 days') + '</div>' +
        '<h2>Where they go</h2>' + tbl(['Part of the site', 'Accounts', 'Views'], (d.areas || []).map(function (r) { return '<tr><td>' + esc(AREA[r.area] || r.area) + '<div class="bar" style="width:' + Math.round(100 * r.accounts / maxA) + '%"></div></td><td class="n">' + r.accounts + '</td><td class="n">' + r.views + '</td></tr>'; })) +
        '<h2>What they use</h2>' + tbl(['Tool', 'Accounts', 'Uses'], (d.tools || []).map(function (r) { return '<tr><td>' + esc(TOOL[r.kind] || r.kind) + '</td><td class="n">' + r.accounts + '</td><td class="n">' + r.uses + '</td></tr>'; })) +
        '<h2>Briefs per active account</h2>' + tbl(['Month', 'Active accounts', 'Briefs sent', 'Per active account', 'Buyers who sent one', 'Introductions'], (d.bmon || []).map(function (r) { return '<tr><td>' + esc(r.mon) + '</td><td class="n">' + r.active + '</td><td class="n">' + r.briefs + '</td><td class="n">' + (r.active ? (100 * r.briefs / r.active).toFixed(1) + '%' : '–') + '</td><td class="n">' + r.buyers + '</td><td class="n">' + r.intros + '</td></tr>'; })) +
        '<p class="small mute">Active accounts are those that used the site that month, whole calendar month, whatever range is picked above.</p>' +
        '<h2>Reached the free AI allowance</h2>' + tbl(['Account', 'Day', 'Where', 'Then asked about'], (d.caps || []).map(function (r) { return '<tr><td>' + esc(r.email || 'deleted account') + '</td><td class="n">' + esc(r.day) + '</td><td class="n">' + esc(r.area || '') + '</td><td class="n">' + esc((r.wants || '').replace('want-pro', 'Buyer Pro').replace('want-topup', 'Top-up').replace(',', ', ') || '–') + '</td></tr>'; })) +
        (d.firmplan ? (function (F) {
          var W = { 'own-link': 'Own brief link', plan: 'Covered by a plan', 'first-free': 'First one free', fee: 'Fee' }, S = { free: 'free', waived: 'not charged (pricing or payments off)', due: 'due', paid: 'paid' };
          return '<h2>Firm plans and introduction fees</h2><p class="small">Pricing is <b>' + (F.on ? 'on' : 'off') + '</b> in the firm portal; card payments are <b>' + (F.payments ? 'on' : 'off') + '</b>. ' +
            'Plans reserved or active are worth USD ' + F.mrr + ' a month. Founding places left: ' + F.founding_left + ' of ' + F.prices.founding_slots + '.</p>' +
            tbl(['Plans', 'Founding', 'Period', 'Firms', 'USD'], (F.subs || []).map(function (r) { return '<tr><td>' + esc(r.status) + '</td><td class="n">' + (r.founding ? 'yes' : 'no') + '</td><td class="n">' + esc(r.period) + '</td><td class="n">' + r.n + '</td><td class="n">' + (r.usd || 0) + '</td></tr>'; })) +
            tbl(['Month', 'Introductions', 'Charged as', 'Count', 'USD'], (F.charges || []).map(function (r) { return '<tr><td>' + esc(r.mon) + '</td><td>' + esc(W[r.why] || r.why) + '</td><td class="n">' + esc(S[r.status] || r.status) + '</td><td class="n">' + r.n + '</td><td class="n">' + (r.usd || 0) + '</td></tr>'; })) +
            '<p class="small mute">Every introduction is logged with the fee it would carry: USD ' + F.prices.accept + ' (USD ' + F.prices.accept_lab + ' for a lab test) without a plan, first one free, own-link briefs always free.</p>';
        })(d.firmplan) : '') +
        '<h2>Answers</h2><p class="small">' + (v.answers || 0) + ' answers, ' + (v.up || 0) + ' rated useful, ' + (v.down || 0) + ' not.' +
        ((d.seats || []).length ? ' Seats: ' + d.seats.map(function (r) { return esc(r.seat) + ' ' + r.n; }).join(', ') + '.' : '') +
        ((d.sectors || []).length ? ' Sectors: ' + d.sectors.slice(0, 8).map(function (r) { return esc(r.sector) + ' ' + r.n; }).join(', ') + '.' : '') + '</p>' +
        '<h2>What the library could not answer</h2>' + ((d.gaps || []).length ? '<ul class="ql">' + d.gaps.map(q).join('') + '</ul>' : '<p class="small mute">Nothing yet.</p>') +
        '<h2>Latest questions</h2>' + ((d.questions || []).length ? '<ul class="ql">' + d.questions.map(q).join('') + '</ul>' : '<p class="small mute">Nothing yet.</p>') +
        '<h2>What people told us</h2>' + ((d.notes || []).length ? '<ul class="ql">' + d.notes.map(function (r) { return '<li><span class="small mute">' + esc(r.day) + ' · ' + esc({ prompt: 'Return question', site: 'Footer box', page: 'Feedback button', wish: 'Wish', missing: 'Missing', answer: 'On an answer' }[r.kind] || r.kind) + (r.vote ? ' · ' + (r.vote === 'up' ? '👍' : '👎') : '') + (r.page ? ' · ' + esc(r.page) : '') + '</span><br>' + esc(r.note) + '</li>'; }).join('') + '</ul>' : '<p class="small mute">Nothing yet.</p>') +
        '<p class="small mute" style="margin-top:28px"><a href="#" id="mikout">Forget the key on this device</a></p></div>';
      $('#mikout').addEventListener('click', function (e) { e.preventDefault(); try { localStorage.removeItem('ft-admin'); } catch (x) {} insights(); });
    }).catch(function (e) { msg(esc(e.message)); });
  }
  /* Owner admin (/me/#admin): the jobs only the owner can do, on one page, with the same admin key as insights.
     Held briefs (release or reject), firms asking to claim a profile (find the profile, approve or drop),
     good matches that have not claimed yet (to invite by hand), and outreach progress (read only while it is on hold). */
  var ADM_CSS = '<style id="madmcss">.madm table th.n,.madm table td.n{text-align:right!important;width:16%;white-space:nowrap}.madm .row{border-top:1px solid #1F2733;padding:14px 0}.madm .row p{margin:0 0 6px}' +
    '.madm .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.madm .acts input{flex:1 1 180px;min-width:0}.madm .found button{display:block;width:100%;height:auto;min-height:0;white-space:normal;line-height:1.35;padding:14px 24px !important;border-radius:26px;margin:8px 0 0;text-align:center}.madm .tag{font:500 11px/1.4 Plex,ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:#9AA4AD}' +
    '.madm .hold{border:1px solid #1F2733;border-radius:12px;padding:12px 14px;margin:0 0 14px;color:#C9D1D9}.mtabs a,.mtabs b{margin-right:18px}</style>';
  function admin() {
    hero('adm');
    var key = ''; try { key = localStorage.getItem('ft-admin') || ''; } catch (e) {}
    addCss('minscss', INS_CSS); addCss('madmcss', ADM_CSS);
    if (!key) { location.hash = '#insights'; return; }
    var get = function (p) { return fetch(BASE + p, { headers: { Authorization: 'Bearer ' + key } }).then(function (r) { if (r.status === 404) { try { localStorage.removeItem('ft-admin'); } catch (e) {} throw new Error('That key did not work. Reload to try another.'); } return r.json(); }); };
    var post = function (p, b) { return fetch(BASE + p, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j && j.message || 'That did not work.'); return j; }); }); };
    msg('<span class="spin"></span> Reading the queue…');
    Promise.all([get('/admin/queue'), get('/admin/outreach/export').catch(function () { return { rows: [] }; }), get('/spend').catch(function () { return null; })]).then(function (r) {
      var q = r[0], o = r[1], f = q.funnel || {}, sp = r[2];
      var KN = { ask: 'Briefings', ask_failed: 'Briefings that failed (still charged)', ask_saved: 'Briefings reused (free)', review: 'Document reviews', match: 'Case matches', brief: 'Brief drafts', shortlist: 'Shortlists' };
      var spend = '';
      if (sp) {
        var agg = {}, cut = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
        (sp.days || []).filter(function (d) { return d.day >= cut; }).forEach(function (d) { var a = agg[d.kind] = agg[d.kind] || { runs: 0, usd: 0 }; a.runs += d.runs; a.usd += d.cost_usd; });
        var rows = Object.keys(agg).sort(function (a, b) { return agg[b].usd - agg[a].usd; }).map(function (k) { var a = agg[k];
          return '<tr><td>' + esc(KN[k] || k) + '</td><td class="n">' + a.runs + '</td><td class="n">$' + a.usd.toFixed(2) + '</td><td class="n">$' + (a.runs ? (a.usd / a.runs).toFixed(2) : '0.00') + '</td></tr>'; }).join('');
        var pct = sp.month_cap_usd ? Math.round(100 * sp.month_usd / sp.month_cap_usd) : 0;
        spend = '<h2>AI spend</h2><p class="small mute">This month $' + sp.month_usd.toFixed(2) + ' of the $' + sp.month_cap_usd + ' site cap (' + pct + '%). Today $' + sp.today_usd.toFixed(2) + '. Each account is capped at $' + sp.account_cap_usd + ' a month.</p>' +
          (rows ? '<table><tr><th>Last 30 days, calculated</th><th class="n">Runs</th><th class="n">Cost</th><th class="n">Per run</th></tr>' + rows + '</table>' : '<p class="small mute">No AI runs yet.</p>');
        var calc = 0; Object.keys(agg).forEach(function (k) { calc += agg[k].usd; });
        var B = sp.billed;
        if (B && B.days) {
          var site = 0, other = 0, byKey = {};
          Object.keys(B.days).filter(function (d) { return d >= cut; }).forEach(function (d) { var o = B.days[d]; Object.keys(o).forEach(function (k) {
            byKey[k] = (byKey[k] || 0) + o[k]; if (sp.site_key_id && k === sp.site_key_id) site += o[k]; else other += o[k]; }); });
          var krows = Object.keys(byKey).sort(function (a, b) { return byKey[b] - byKey[a]; }).map(function (k) {
            return '<tr><td>' + (k === sp.site_key_id ? 'Site key' : esc(k === 'other' ? 'Console, other' : ((B.names || {})[k] || k))) + '</td><td class="n">$' + byKey[k].toFixed(2) + '</td></tr>'; }).join('');
          var gap = sp.site_key_id ? site - calc : null;
          spend += '<h2>Billed by Anthropic</h2><p class="small mute">From Anthropic&rsquo;s cost report, last 30 days, by API key. Data lands 4 to 24 hours late, so the newest day can still grow' +
            (B.refreshed ? '; complete up to ' + esc(String(B.refreshed).slice(0, 16).replace('T', ' ')) + ' UTC' : '') + '.' +
            (gap != null ? ' Site key billed $' + site.toFixed(2) + ' against $' + calc.toFixed(2) + ' calculated (' + (gap >= 0 ? '+' : '') + '$' + gap.toFixed(2) + ').' : ' The site&rsquo;s key was not found among the organisation&rsquo;s keys, so billed and calculated cannot be compared yet.') + '</p>' +
            (krows ? '<table><tr><th>API key</th><th class="n">Billed</th></tr>' + krows + '</table>' : '<p class="small mute">Nothing billed in this range yet.</p>');
        } else if (sp.admin_key) {
          spend += '<p class="small mute">Billed figures from Anthropic: ' + (sp.billed_err ? 'the cost report refused the admin key (HTTP ' + esc(String(sp.billed_err.status)) + '): ' + esc(String(sp.billed_err.msg || '').slice(0, 160)) : 'admin key saved, waiting for the first report') + '.</p>';
        } else {
          spend += '<p class="small mute">Billed figures from Anthropic appear here once an admin key is saved (see the setup steps).</p>';
        }
      }
      var kpi = function (n, l) { return '<div class="kpi"><b>' + (n || 0) + '</b><span>' + l + '</span></div>'; };
      var none = '<p class="small mute">Nothing waiting.</p>';
      var held = (q.held || []).map(function (x) {
        var b = x.brief || {}, s = x.screen || {};
        return '<div class="row" data-id="' + esc(x.id) + '"><p><b>' + esc(b.title || b.product || x.id) + '</b> <span class="tag">' + esc(x.id) + '</span></p>' +
          '<p class="small mute">' + esc(String(x.created).slice(0, 10)) + ' · ' + esc(x.email) + '</p>' +
          (s.reason ? '<p class="small">Held because: ' + esc(s.reason) + '</p>' : '') +
          '<div class="acts"><a class="btn sm ghost" href="/makers/#b=' + esc(x.id) + '">Read it</a><button class="btn sm" data-k="release">Release to manufacturers</button><button class="btn sm ghost" data-k="reject">Reject</button></div></div>';
      }).join('');
      var claims = (q.claims || []).map(function (x) {
        return '<div class="row" data-u="' + esc(x.user_id) + '" data-w="' + esc(x.website) + '"><p><b>' + esc(x.website) + '</b></p><p class="small mute">' + esc(String(x.since).slice(0, 10)) + ' · signed in as ' + esc(x.email) + (x.role ? ' · ' + esc(x.role) : '') + (x.hint ? ' · from the claim link for <b>' + esc(x.hint) + '</b>' : '') + '</p>' +
          '<div class="acts"><input class="cq" aria-label="Search the list" placeholder="Name, website or FT- reference" value="' + esc(x.hint || String(x.website).replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) + '"><button class="btn sm ghost" data-k="find">Find profile</button><button class="btn sm ghost" data-k="drop-claim">Drop</button></div><div class="found small"></div></div>';
      }).join('');
      var byBrief = {}; (q.unclaimed || []).forEach(function (x) { (byBrief[x.brief_id] = byBrief[x.brief_id] || []).push(x); });
      var unc = Object.keys(byBrief).map(function (id) {
        return '<div class="row"><p><b>Brief ' + esc(id) + '</b> <a class="small" href="/makers/#b=' + esc(id) + '">open</a></p><ul class="small">' + byBrief[id].slice(0, 8).map(function (x) {
          var c = x.contact || {};
          return '<li>' + esc(x.ref) + ' · <a href="' + esc(x.website) + '" target="_blank" rel="noopener">' + esc(x.name) + '</a>' + (c.email ? ' · ' + esc(c.email) : '') + (c.form ? ' · <a href="' + esc(c.form) + '" target="_blank" rel="noopener">form</a>' : '') +
            (x.pick && String(x.pick).indexOf('pick:') === 0 ? '<br><b>Shortlisted</b> · ' + esc(String(x.pick).slice(5)) : '') + '</li>';
        }).join('') + '</ul></div>';
      }).join('');
      var st = {}; (o.rows || []).forEach(function (x) { var k = x.channel; st[k] = st[k] || {}; st[k][x.status] = (st[k][x.status] || 0) + 1; if (x.stage === 'followup') st[k].fu = (st[k].fu || 0) + 1; });
      var CH = { email: 'By email', form: 'By contact form', none: 'No contact route' };
      var out = Object.keys(CH).filter(function (k) { return st[k]; }).map(function (k) {
        var t = st[k], n = Object.keys(t).reduce(function (a, s) { return a + t[s]; }, 0);
        return '<tr><td>' + CH[k] + '</td><td class="n">' + n + '</td><td class="n">' + (t['new'] || 0) + '</td><td class="n">' + ((t.sent || 0) + (t['form-sent'] || 0) + (t['followup-sent'] || 0) + (t['followup-form-sent'] || 0)) + '</td><td class="n">' + (t.fu || 0) + '</td></tr>';
      }).join('');
      M.innerHTML = '<div class="mins madm"><p class="small mtabs"><a href="#insights">Beta insights</a><b>Admin</b><a href="#jobs-admin">Jobs</a></p>' +
        '<div class="kpis">' + kpi((q.held || []).length, 'Briefs held') + kpi((q.claims || []).length, 'Claims waiting') + kpi(f.claimed, 'Claimed profiles') + kpi(f.briefs, 'Briefs') +
        kpi(f.sent, 'Sent to manufacturers') + kpi(f.interested, 'Interested') + kpi(f.introduced, 'Introduced') + kpi(f.matches, 'Matches') + '</div>' +
        spend + '<h2>Briefs held by the screen</h2><div id="ah">' + (held || none) + '</div>' +
        '<h2>Firms asking to claim a profile</h2><p class="small mute">Their sign-in email did not match the firm&rsquo;s website, so check before approving.</p><div id="ac">' + (claims || none) + '</div>' +
        '<h2>Good matches not yet claimed</h2><p class="small mute">Briefs only go to claimed profiles. These could be invited by hand.</p>' + (unc || none) +
        '<h2>Outreach</h2><p class="hold small">On hold until you decide the site is ready. Nothing is sent from here.</p><p class="small mute">Each firm gets one first message, then at most one follow-up, and only when a buyer&rsquo;s brief matches it.</p>' +
        (out ? '<table><tr><th>Route</th><th class="n">Firms</th><th class="n">Not contacted</th><th class="n">Contacted</th><th class="n">Follow-up due</th></tr>' + out + '</table>' : none) +
        '<p class="small mute" style="margin-top:28px"><a href="#" id="madout">Forget the key on this device</a></p></div>';
      $('#madout').addEventListener('click', function (e) { e.preventDefault(); try { localStorage.removeItem('ft-admin'); } catch (x) {} location.hash = '#insights'; });
      $$('#ah .row').forEach(function (row) { $$('button', row).forEach(function (b) { b.addEventListener('click', function () {
        if (b.dataset.k === 'reject' && !window.confirm('Reject this brief?')) return;
        b.disabled = true; post('/admin/act', { kind: b.dataset.k, id: row.dataset.id }).then(function () { row.innerHTML = '<p class="small">' + (b.dataset.k === 'release' ? 'Released and sent to matching manufacturers.' : 'Rejected.') + '</p>'; }, function (e) { b.disabled = false; window.alert(e.message); });
      }); }); });
      $$('#ac .row').forEach(function (row) {
        var u = row.dataset.u, w = row.dataset.w, box = $('.found', row);
        $('[data-k="drop-claim"]', row).addEventListener('click', function () { post('/admin/act', { kind: 'drop-claim', user_id: u, website: w }).then(function () { row.innerHTML = '<p class="small">Dropped.</p>'; }, function (e) { box.textContent = e.message; }); });
        $('[data-k="find"]', row).addEventListener('click', function () {
          box.textContent = 'Searching…';
          post('/admin/act', { kind: 'find', q: $('.cq', row).value }).then(function (r) {
            if (!(r.firms || []).length) { box.textContent = 'No profile matches. Try another word.'; return; }
            box.innerHTML = r.firms.map(function (x) { return '<button class="btn sm ghost" data-ref="' + esc(x.ref) + '">Approve as ' + esc(x.name) + ' (' + esc(x.ref) + (x.country ? ', ' + esc(x.country) : '') + ')</button>'; }).join('');
            $$('button', box).forEach(function (b) { b.addEventListener('click', function () {
              post('/admin/act', { kind: 'approve-claim', user_id: u, website: w, ref: b.dataset.ref }).then(function () { row.innerHTML = '<p class="small">Approved: ' + esc(b.dataset.ref) + ' is now claimed.</p>'; }, function (e) { box.textContent = e.message; });
            }); });
          }, function (e) { box.textContent = e.message; });
        });
      });
    }).catch(function (e) { msg(esc(e.message)); });
  }
  var SET_CSS = '<style id="msetcss">.mset-v{max-width:640px}.mset-v .mrow2{display:grid;grid-template-columns:150px 1fr;gap:6px 24px;padding:20px 0;border-top:1px solid #1F2733}' +
    '.mset-v .mrow2:first-of-type{border-top:0;padding-top:4px}.mset-v .mlab{font:500 11px/1.6 Plex,ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;color:#9AA4AD;margin:2px 0 0}' +
    '.mset-v .mval p{margin:0 0 6px}.mset-v .mval .mcheck{margin:0 0 12px}.mset-v .mval .mcheck:last-child{margin-bottom:0}.mset-v .mplan{margin:0}' +
    '.mset-v .mdelrow{margin:28px 0 0;padding-top:18px;border-top:1px solid #1F2733}.mset-v .mbk{margin-top:22px}@media (max-width:640px){.mset-v .mrow2{grid-template-columns:1fr}}</style>';
  /* Account settings (/me/#settings): who is signed in, the plan and today's use, the two emails, sign out and,
     kept small at the bottom, deleting the account. Reached from the header's Account menu. */
  function settings(me) {
    var w = me.watch || {};
    try { localStorage.setItem('ft-email', me.email || ''); if (me.plan) localStorage.setItem('ft-plan', me.plan.label + ' plan'); } catch (e) {}
    if (window.ftAcct) window.ftAcct();
    hero('acct');
    var row = function (lab, val) { return '<div class="mrow2"><p class="mlab">' + lab + '</p><div class="mval">' + val + '</div></div>'; };
    addCss('msetcss', SET_CSS); M.innerHTML = '<div class="mset-v">' +
      row('Signed in as', '<p><b>' + esc(me.email) + '</b></p><button type="button" class="btn sm ghost" id="mout">Sign out</button>') +
      row('Plan', planBox(me.plan)) +
      row('Emails', '<label class="small mcheck"><input type="checkbox" id="mdig"' + (me.digest ? ' checked' : '') + '> A short check-in once a month: new cases in your projects&rsquo; sectors and your next open gate.</label>' +
        '<label class="small mcheck"><input type="checkbox" id="mwk"' + (w.weekly ? ' checked' : '') + '> Every week: what moved at the plants you follow, funding deadlines coming up and new cases. Nothing new, no email.</label>') +
      '<p class="small mute mdelrow">Done with First Tonne? <button type="button" class="linkbtn small" id="mdel">Delete my account</button> and everything saved in it.</p>' +
      '<p class="small mbk"><a href="#" id="mback">&larr; Back to your projects</a></p></div>';
    $('#mback').addEventListener('click', function (e) { e.preventDefault(); location.hash = ''; });
    $('#mdig').addEventListener('change', function (e) { call('/me/digest', { on: e.target.checked }).catch(function () {}); });
    $('#mwk').addEventListener('change', function (e) { call('/me/watch', { plants: w.plants || [], sectors: w.sectors || [], weekly: e.target.checked }).catch(function () {}); });
    $('#mout').addEventListener('click', function () { call('/logout').then(function () {}, function () {}).then(uncookie).then(function () { ['ft-sess', 'ft-email', 'ft-plan'].forEach(function (k) { localStorage.removeItem(k); }); location.href = '/'; }); });
    $('#mdel').addEventListener('click', function () {
      var b = $('#mdel'); if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Tap again to delete everything'; return; }
      call('/me/delete').then(uncookie).then(function () { ['ft-sess', 'ft-email', 'ft-plan'].forEach(function (k) { localStorage.removeItem(k); }); if (window.ftAcct) window.ftAcct(); hero(false); msg('Your account and all your project files have been deleted.'); }).catch(function (e) { b.textContent = e.message; });
    });
  }
  // "Who makes this?": the process steps in the project's own words, with the count of contract manufacturer
  // profiles that list each one and a one-tap brief. Counts only; firms stay anonymous until they opt in.
  function whoMakes(p) {
    var box = $('#mwho'), B = window.FTBRIEF; if (!box || !B) return;
    var f = p.facts || {}, caps = B.caps((p.name || '') + ' ' + (p.summary || '')), sector = B.sector(f.sector || ''), scale = B.scale(f.stage || '');
    B.counts(function (v) {
      if (!v) return;
      var lab = function (c) { return String((v.labels.capabilities || {})[c] || c).split(' (')[0].split(':')[0]; };
      var start = function (list) { B.go({ product: p.summary || p.name, steps: list, sector: sector, scale: scale, title: p.name, from: 'project' }); };
      var rows = caps.map(function (c) { var ns = scale ? v.capability_scale[c + '|' + scale] : 0, n = ns || v.capability[c] || 0;
        return '<div class="mkwho"><span>' + esc(lab(c)) + (n ? ': <b>' + n + ' profiles</b>' + (ns ? ' at ' + esc(scale) + ' scale' : '') : '') + '</span><button type="button" class="btn sm btn-brief" data-cap="' + esc(c) + '">Draft a brief</button></div>'; }).join('');
      box.innerHTML = '<h2 class="side-h">Who makes this?</h2>' + (rows ? '<p class="small mute">Contract manufacturers on First Tonne that list the steps in your summary. They see a brief without your name; you choose whom to meet.</p>' + rows :
        '<p class="small mute">Name the process steps in your summary (for example fermentation, spray drying, calcination) to see how many contract manufacturers can run them. Or <a href="#" id="mwhoany">draft a brief</a> now.</p>');
      [].slice.call(box.querySelectorAll('[data-cap]')).forEach(function (b) { b.addEventListener('click', function () { start([b.dataset.cap]); }); });
      if ($('#mwhoany')) $('#mwhoany').addEventListener('click', function (e) { e.preventDefault(); start(caps); });
    });
  }

  function edit(p, d) {
    var L = d.labels, f = p.facts || {}, gt = L.gate || {};
    hero(false);
    var opt = function (o, v) { return Object.keys(o).map(function (k) { return '<option value="' + k + '"' + (v === k ? ' selected' : '') + '>' + esc(o[k]) + '</option>'; }).join(''); };
    M.innerHTML = '<p class="small"><a href="#" id="mback">&larr; All projects</a></p><form class="aform mform" id="mf">' +
      '<label class="ail" for="mname">Project name</label><input id="mname" maxlength="120" required value="' + esc(p.name) + '" placeholder="e.g. Sodium-ion cathode plant">' +
      '<label class="ail" for="msum">In a few lines</label><textarea id="msum" rows="3" maxlength="2000" placeholder="The technology, where it is today and the next decision. Leave out anything confidential.">' + esc(p.summary) + '</textarea>' +
      '<div class="mfacts"><label class="aig"><span class="ail">Sector</span><select id="msec"><option value="">Choose</option>' + opt(L.sector, f.sector) + '</select></label>' +
      '<label class="aig"><span class="ail">Stage</span><select id="mstage"><option value="">Choose</option>' + opt(L.stage, f.stage) + '</select></label>' +
      '<label class="aig"><span class="ail">Process</span><select id="mform"><option value="">Choose</option>' + opt(FORM, f.form) + '</select></label>' +
      '<label class="aig"><span class="ail">Plant estimate, USD million</span><input id="mcap" type="number" min="0" step="any" value="' + (f.capex_usd_m == null ? '' : f.capex_usd_m) + '"></label>' +
      '<label class="aig"><span class="ail">Steps not yet proven at scale</span><input id="msteps" type="number" min="0" max="20" value="' + (f.unproven_steps == null ? '' : f.unproven_steps) + '"></label>' +
      '<label class="aig"><span class="ail">Design data from commercial plants, %</span><input id="mbal" type="number" min="0" max="100" value="' + (f.balances_pct == null ? '' : f.balances_pct) + '"></label></div>' +
      '<h2 class="side-h">Gate tracker</h2><div class="mgt">' + GATES.map(function (g) {
        var r = p.gates[g] || {}; return '<div class="mgr" data-g="' + g + '"><p class="mgn"><b>Gate ' + g + '</b> <span class="small mute">' + esc(gt[g] || '') + '</span> <a class="small" href="/read/gates/#gate-' + g.toLowerCase() + '">What it takes</a></p>' +
          '<div class="aroles">' + GST.map(function (s) { return '<button type="button" class="arole" data-s="' + s[0] + '" aria-pressed="' + ((r.status || 'not-started') === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div>' +
          '<div class="mrow"><input class="mnote" maxlength="600" placeholder="Evidence, owner or next step" value="' + esc(r.note || '') + '"><input class="mdate" type="date" value="' + esc(r.date || '') + '" aria-label="Target date"></div></div>'; }).join('') + '</div>' +
      '<div id="mwho"></div>' +
      ((p.briefings || []).length ? '<h2 class="side-h">Saved briefings and reviews</h2><ul class="mbr">' + p.briefings.map(function (b, i) {
        return '<li><span class="small mute">' + esc(b.date) + ' · ' + (b.kind === 'review' ? 'Review' : 'Briefing') + '</span><br><b>' + (b.link ? '<a href="' + esc(b.link) + '">' + esc(b.title) + '</a>' : esc(b.title)) + '</b>' + (b.headline ? ': ' + esc(b.headline) : '') + (b.q ? '<br><span class="small mute">' + esc(b.q) + '</span>' : '') + ' <button type="button" class="linkbtn small" data-rm="' + i + '">Remove</button></li>'; }).join('') + '</ul>' : '') +
      '<div class="aact"><button class="btn sm" type="submit">Save</button><button type="button" class="btn sm ghost" id="mask">Ask about this project</button><a class="btn sm ghost" href="/review/">Review a document</a>' + (p.id ? '<button type="button" class="btn sm ghost" id="mrm">Delete project</button>' : '') + '</div><p class="small mute mb0" id="mfout" aria-live="polite"></p></form>';
    whoMakes(p);
    $$('.mgr').forEach(function (row) { $$('.arole', row).forEach(function (b) { b.addEventListener('click', function () { $$('.arole', row).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); }); }); });
    $$('[data-rm]').forEach(function (b) { b.addEventListener('click', function () { p.briefings.splice(+b.dataset.rm, 1); b.closest('li').remove(); }); });
    $('#mback').addEventListener('click', function (e) { e.preventDefault(); location.hash = ''; load(); });
    var gather = function () {
      var n = function (id) { var v = $(id).value; return v === '' ? null : +v; };
      var g = {}; $$('.mgr').forEach(function (row) { var b = $('.arole[aria-pressed=true]', row); g[row.dataset.g] = { status: b ? b.dataset.s : 'not-started', note: $('.mnote', row).value, date: $('.mdate', row).value }; });
      return { name: $('#mname').value.trim(), summary: $('#msum').value.trim(), facts: { sector: $('#msec').value || null, stage: $('#mstage').value || null, form: $('#mform').value || null,
        capex_usd_m: n('#mcap'), unproven_steps: n('#msteps'), balances_pct: n('#mbal') }, gates: g, briefings: p.briefings || [] };
    };
    $('#mf').addEventListener('submit', function (e) {
      e.preventDefault(); var out = $('#mfout'), body = gather();
      call('/project/save', { id: p.id, project: body }).then(function (r) { p.id = r.id; history.replaceState(null, '', '#p=' + r.id); out.textContent = 'Saved.'; }).catch(function (err) { out.textContent = err.message; });
    });
    $('#mask').addEventListener('click', function () {
      var b = gather(); sessionStorage.setItem('ft-pfacts', JSON.stringify(b.facts)); if (p.id) sessionStorage.setItem('ft-proj', p.id);
      sessionStorage.setItem('ft-ask', (b.summary ? b.summary + '\n\n' : '') + 'What should I prove next, and what could sink this at the next gate?'); location.href = '/ask/';
    });
    if ($('#mrm')) $('#mrm').addEventListener('click', function () {
      var b = $('#mrm'); if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Press again to delete'; return; }
      call('/project/delete', { id: p.id }).then(function () { location.hash = ''; load(); });
    });
  }
  function planBox(p) {
    if (!p) return '';
    var u = p.used || {};
    return '<p class="small mplan"><b>' + esc(p.label) + ' plan</b>' + (p.key === 'beta' ? ': everything on First Tonne, free while the site is in beta.' : '.') +
      '<br><span class="mute">Today: ' + (u.ask || 0) + ' of ' + p.ask_day + ' AI answers, ' + (u.review || 0) + ' of ' + p.review_day + ' reviews. Resets at midnight UTC.</span></p>';
  }
  function load() {
    if (!sess()) return signin();
    cookie();
    msg('<span class="spin"></span> Opening your projects…');
    Promise.all([call('/me'), lib()]).then(function (r) {
      var me = syncWatch(r[0]), d = r[1], h = location.hash.match(/^#p=([\w-]{8,20})$/);
      var p = h && me.projects.filter(function (x) { return x.id === h[1]; })[0];
      if (p) edit(p, d); else if (location.hash === '#settings') settings(me); else list(me, d);
    }).catch(function (e) { if (!sess()) signin(); else msg(esc(e.message)); });
  }
  /* Jobs board admin (/me/#jobs-admin, Tesh 18 Dec 2026): drawn by jobs-admin.js with the same admin key. */
  function jobsAdmin() {
    hero('adm');
    var key = ''; try { key = localStorage.getItem('ft-admin') || ''; } catch (e) {}
    addCss('minscss', INS_CSS); addCss('madmcss', ADM_CSS);
    if (!key) { location.hash = '#insights'; return; }
    if (window.ftJobsAdmin) window.ftJobsAdmin(M, BASE, key);
    else msg('The jobs panel did not load. Please reload the page.');
  }
  function start() { if (/^#insights/.test(location.hash)) return insights(); if (location.hash === '#admin') return admin(); if (location.hash === '#jobs-admin') return jobsAdmin(); features().then(function (f) {
    if (!f.accounts) return msg('Project files are being switched on. Meanwhile, <a href="/ask/">ask the assistant</a> or <a href="/review/">review a document</a>.');
    var q = new URLSearchParams(location.search), stop = q.get('stop'), nx = nextOf(q.get('next'));
    if (nx) { try { localStorage.setItem(NEXT, nx); } catch (e) {} history.replaceState(null, '', '/me/' + location.hash);
      /* already signed in on this device: refresh the cookie and go straight back */
      if (sess()) { msg('<span class="spin"></span> Opening the page…'); return cookie().then(function () { if (!goNext()) load(); }); } }
    if (stop) { history.replaceState(null, '', '/me/'); return call('/stop', { stop: stop }).then(function () { msg('Done: you will get no more check-in emails. Your project files are kept; <a href="/me/">open them</a> any time.'); }, function (e) { msg(esc(e.message)); }); }
    if (/^#e=/.test(location.hash)) { var why = location.hash; history.replaceState(null, '', '/me/');
      return signin(why === '#e=google' ? 'Google sign-in did not complete. Please try again, or use your email below.' : 'Google sign-in is not switched on yet. Please use your email below.'); }
    var t = location.hash.match(/^#t=([\w-]{20,64})$/);
    if (t) {
      history.replaceState(null, '', '/me/'); msg('<span class="spin"></span> Signing you in…');
      return call('/verify', { t: t[1] }).then(function (r) { localStorage.setItem('ft-sess', r.session); if (window.ftAcct) window.ftAcct(); return cookie(); }).then(function () { if (!goNext()) load(); }).catch(function (e) { msg(esc(e.message) + ' <a href="/me/">Ask for a new link</a>.'); });
    }
    load();
  }); }
  start();
  window.addEventListener('hashchange', function () { if (/^#insights/.test(location.hash)) insights(); else if (location.hash === '#admin') admin(); else if (location.hash === '#jobs-admin') jobsAdmin(); else if (/^#t=/.test(location.hash)) start(); else if (/^#p=/.test(location.hash) || location.hash === '#settings' || !location.hash) load(); });
})();
