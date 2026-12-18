/* The docked assistant. A button on every page opens the same assistant that lives on /ask/, in a panel
   beside what you are reading, carrying that page as its context. Nothing is loaded until it is opened:
   the panel markup, the two stylesheets, the bot check and ask.js all arrive on the first open. */
(function () {
  var B = document.getElementById('ftdock');

  /* The home page carries the real form already (ask.py put it there), so nothing is fetched: the first
     time someone touches it, we load the stylesheet, the bot check and ask.js, then replay what they did. */
  if (!B) {
    var HF = document.querySelector('#aform[data-lazy]'); if (!HF) return;
    var hv = (document.querySelector('script[src*="/assets/js/dock.js"]') || {}).src || '';
    hv = (hv.match(/[?&]a=([0-9]+)/) || hv.match(/v=([0-9]+)/) || [0, '1'])[1];
    var hKey = HF.dataset.sitekey || '', hLoaded = false, hBusy = false;
    function hcss(href) { if (!document.querySelector('link[href="' + href + '"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); } }
    var hQueue = [];
    function hload(then) {
      if (hLoaded) { then && then(); return; }
      if (then) hQueue.push(then);
      if (hBusy) return; hBusy = true;
      hcss('/assets/css/ask.css?v=' + hv);
      if (hKey) { var t = document.createElement('script'); t.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; document.body.appendChild(t); }
      var sc = document.createElement('script'); sc.src = '/assets/js/ask.js?v=' + hv;
      sc.onload = function () { hLoaded = true; hBusy = false; hQueue.splice(0).forEach(function (f) { f(); }); };
      sc.onerror = function () { hBusy = false; HF.action = '/ask/'; HF.method = 'get'; };
      document.body.appendChild(sc);
    }
    HF.addEventListener('focusin', function () { hload(); });
    HF.addEventListener('click', function (e) {
      if (hLoaded) return;                /* ask.js owns the buttons from here */
      var r = e.target.closest && e.target.closest('.arole');
      hload(r ? function () { r.click(); } : null);
    }, true);
    HF.addEventListener('submit', function (e) {
      if (hLoaded) return;             /* ask.js owns it from here */
      e.preventDefault(); e.stopPropagation();
      hload(function () { HF.requestSubmit(); });
    }, true);
    /* the example questions fill the box instead of leaving the page */
    [].slice.call(document.querySelectorAll('.cq')).forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        var u = new URL(a.href, location.origin), q = u.searchParams.get('q'), role = u.searchParams.get('role');
        var ta = HF.querySelector('#aq'); if (ta) { ta.value = q || ''; ta.focus(); }
        hload(function () {
          var t2 = HF.querySelector('#aq');
          if (t2) { t2.value = q || ''; t2.dispatchEvent(new Event('input')); }
          var b2 = HF.querySelector('.arole[data-role="' + role + '"]');
          if (b2 && b2.getAttribute('aria-pressed') !== 'true') b2.click();
          if (t2) t2.focus();
        });
      });
    });
    return;
  }

  var V = B.dataset.v || '1', KEY = B.dataset.sitekey || '', loaded = false, loading = false;
  var P = document.getElementById('ftpanel'), SC = document.getElementById('ftscrim');
  var lastFocus = null;

  function css(href) {
    if (document.querySelector('link[href="' + href + '"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
  }
  function js(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.body.appendChild(s);
    });
  }

  function load() {
    if (loaded || loading) return Promise.resolve();
    loading = true;
    css('/assets/css/cases.css?v=' + V); css('/assets/css/ask.css?v=' + V);
    if (KEY) js('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit').catch(function () {});
    return fetch('/ask/panel.html?v=' + V).then(function (r) {
      /* signed out: the assistant is for signed-in readers, so the panel asks them to sign in */
      if (r.status === 401) { var e = new Error('signin'); e.signin = true; throw e; }
      return r.text();
    }).then(function (h) {
      P.innerHTML = h;
      /* tell the assistant which page it was opened from, so the answer reads it first */
      var F = P.querySelector('#aform');
      var m = location.pathname.match(/^\/cases\/([a-z0-9-]+)\/$/);
      if (m && ['match', 'method', 'public-funding'].indexOf(m[1]) === -1) F.dataset.ctxCase = m[1];
      else if (location.pathname !== '/') F.dataset.ctxPage = location.pathname;
      P.querySelector('#ftpx').addEventListener('click', close);
      return js('/assets/js/ask.js?v=' + V);
    }).then(function () { loaded = true; loading = false; })
      .catch(function (err) {
        loading = false;
        if (err && err.signin) {
          P.innerHTML = '<div class="ftp-h"><p class="ftp-k">Apply this page to your project</p>'
            + '<button type="button" class="ftp-x" onclick="document.getElementById(\'ftdock\').click()">Close</button></div>'
            + '<p>The assistant answers from the cases, Plant watch and the books, with sources. It is free during the beta: sign in with Google or your email, no password.</p>'
            + '<p><a class="btn" href="/me/?next=' + encodeURIComponent(location.pathname + location.search) + '">Sign in free</a></p>';
          return;
        }
        P.innerHTML = '<div class="ftp-h"><p class="ftp-k">Apply this page to your project</p>'
          + '<button type="button" class="ftp-x" onclick="document.getElementById(\'ftdock\').click()">Close</button></div>'
          + '<p>The assistant could not load here. <a href="/ask/">Open it on its own page</a>.</p>';
      });
  }

  /* On the Evidence, Books and Tools pages the assistant stays open beside the page on a wide screen, so asking
     about what you are reading is always one click away. The page gives it room instead of sitting under it.
     Hide tucks it back into the corner button, and that choice is remembered. */
  var PIN = B.dataset.pin === '1', MQ = window.matchMedia ? window.matchMedia('(min-width:1200px)') : { matches: false };
  function pinned() { var off = null; try { off = localStorage.getItem('ft-dock'); } catch (e) {} return PIN && MQ.matches && off !== 'off'; }
  function headline() {
    var h = document.querySelector('main h1'); var t = h ? h.textContent.replace(/\s+/g, ' ').trim() : document.title.split('|')[0].trim();
    return t.length > 80 ? t.slice(0, 78) + '…' : t;
  }
  function dress() {
    var t = P.querySelector('#ftpt'); if (t) t.textContent = headline();
    var x = P.querySelector('#ftpx'); if (x) x.textContent = document.body.classList.contains('ftp-dock') ? 'Hide' : 'Close';
    [].slice.call(P.querySelectorAll('.ftq')).forEach(function (b) {
      if (b.dataset.on) return; b.dataset.on = '1';
      b.addEventListener('click', function () { var t = P.querySelector('#aq'); if (!t) return; t.value = b.textContent; t.dispatchEvent(new Event('input')); t.focus(); });
    });
  }
  function applyPin() {
    if (pinned()) {
      document.body.classList.remove('ftp-on'); SC.hidden = true;
      document.body.classList.add('ftp-dock'); P.hidden = false; B.setAttribute('aria-expanded', 'true');
      load().then(dress);
    } else if (document.body.classList.contains('ftp-dock')) {
      document.body.classList.remove('ftp-dock'); P.hidden = true; B.setAttribute('aria-expanded', 'false');
    }
  }
  function setPref(v) { try { if (v) localStorage.removeItem('ft-dock'); else localStorage.setItem('ft-dock', 'off'); } catch (e) {} }

  function open_() {
    if (PIN && MQ.matches) { setPref(true); applyPin(); load().then(function () { var t = P.querySelector('#aq'); if (t) t.focus(); }); return; }
    lastFocus = document.activeElement;
    document.body.classList.add('ftp-on');
    P.hidden = false; SC.hidden = false; B.setAttribute('aria-expanded', 'true');
    load().then(function () { dress(); var t = P.querySelector('#aq'); if (t) t.focus(); });
  }
  function close() {
    if (document.body.classList.contains('ftp-dock')) { setPref(false); applyPin(); B.focus(); return; }
    document.body.classList.remove('ftp-on');
    P.hidden = true; SC.hidden = true; B.setAttribute('aria-expanded', 'false');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  B.addEventListener('click', function () { return P.hidden ? open_() : close(); });
  SC.addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('ftp-on')) close(); });
  if (MQ.addEventListener) MQ.addEventListener('change', applyPin);
  applyPin();

  /* a link anywhere on the page can open the panel instead of navigating away */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="/ask/"]');
    if (!a || a.dataset.full === '1' || e.metaKey || e.ctrlKey || e.shiftKey || window.innerWidth < 760) return;
    e.preventDefault();
    var u = new URL(a.href, location.origin), role = u.searchParams.get('role'), q = u.searchParams.get('q');
    if (P.hidden) open_();
    if (role || q) load().then(function () {
      if (role) { var b = P.querySelector('.arole[data-role="' + role + '"]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); }
      var t = P.querySelector('#aq');
      if (q && t) { t.value = q; t.dispatchEvent(new Event('input')); t.focus(); }
    });
  });
})();
