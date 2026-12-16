/* The docked assistant. A button on every page opens the same assistant that lives on /ask/, in a panel
   beside what you are reading, carrying that page as its context. Nothing is loaded until it is opened:
   the panel markup, the two stylesheets, the bot check and ask.js all arrive on the first open. */
(function () {
  var B = document.getElementById('ftdock'); if (!B) return;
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
    return fetch('/ask/panel.html?v=' + V).then(function (r) { return r.text(); }).then(function (h) {
      P.innerHTML = h;
      /* tell the assistant which page it was opened from, so the answer reads it first */
      var F = P.querySelector('#aform');
      var m = location.pathname.match(/^\/cases\/([a-z0-9-]+)\/$/);
      if (m && ['match', 'method', 'public-funding'].indexOf(m[1]) === -1) F.dataset.ctxCase = m[1];
      else if (location.pathname !== '/') F.dataset.ctxPage = location.pathname;
      P.querySelector('#ftpx').addEventListener('click', close);
      return js('/assets/js/ask.js?v=' + V);
    }).then(function () { loaded = true; loading = false; })
      .catch(function () {
        loading = false;
        P.innerHTML = '<div class="ftp-h"><p class="kick mb0">Scale-up assistant</p>'
          + '<button type="button" class="ftp-x" onclick="document.getElementById(\'ftdock\').click()">Close</button></div>'
          + '<p>The assistant could not load here. <a href="/ask/">Open it on its own page</a>.</p>';
      });
  }

  function open_() {
    lastFocus = document.activeElement;
    document.body.classList.add('ftp-on');
    P.hidden = false; SC.hidden = false; B.setAttribute('aria-expanded', 'true');
    load().then(function () { var t = P.querySelector('#aq'); if (t) t.focus(); });
  }
  function close() {
    document.body.classList.remove('ftp-on');
    P.hidden = true; SC.hidden = true; B.setAttribute('aria-expanded', 'false');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  B.addEventListener('click', function () { return P.hidden ? open_() : close(); });
  SC.addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !P.hidden) close(); });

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
