/* First of a Kind web edition: reader behaviour. No dependencies, no tracking. */
(function () {
  var d = document, root = d.documentElement, rd = d.querySelector('.rd');
  if (!rd) return;
  var KEY = rd.getAttribute('data-key');
  var BKS = (rd.getAttribute('data-bk') || 'foak') === 'foak' ? '' : '-' + rd.getAttribute('data-bk');
  var ROOT = window.FOK_ROOT || '/';
  function href(u) { if (ROOT === '/') return u; var h = u.split('#'); return ROOT + h[0].slice(1) + (/\/$/.test(h[0]) ? 'index.html' : '') + (h[1] ? '#' + h[1] : ''); }
  function load(k, def) { try { return JSON.parse(localStorage.getItem(k)) || def; } catch (e) { return def; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ---- settings: theme and text size ---- */
  var prefs = load('fok-prefs', {});
  var aaBtn = d.querySelector('.rb-aa'), aa = d.getElementById('raa');
  function applyPrefs() {
    root.dataset.theme = prefs.theme || 'night';
    root.style.setProperty('--fs', (prefs.fs || 19) + 'px');
    aa.querySelectorAll('[data-theme]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.theme === root.dataset.theme); });
    var m = d.querySelector('meta[name=theme-color]'); if (m) m.content = root.dataset.theme === 'night' ? '#07090D' : '#FBFAF7';
  }
  applyPrefs();
  aaBtn.addEventListener('click', function (e) { e.stopPropagation(); var o = aa.hidden; aa.hidden = !o; aaBtn.setAttribute('aria-expanded', o); });
  aa.addEventListener('click', function (e) {
    e.stopPropagation();
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.theme) prefs.theme = b.dataset.theme;
    if (b.dataset.fs) { var f = prefs.fs || 19, s = +b.dataset.fs; prefs.fs = s === 0 ? 19 : Math.max(15, Math.min(25, f + s * 2)); }
    save('fok-prefs', prefs); applyPrefs();
  });
  d.addEventListener('click', function () { if (!aa.hidden) { aa.hidden = true; aaBtn.setAttribute('aria-expanded', false); } });

  /* ---- contents drawer (mobile) ---- */
  var toc = d.getElementById('rtoc'), tb = d.querySelector('.rb-toc'), scrim = d.querySelector('.rscrim');
  function drawer(open) {
    toc.classList.toggle('open', open); scrim.hidden = !open; tb.setAttribute('aria-expanded', open);
    if (open) { var c = toc.querySelector('[aria-current]'); if (c) c.scrollIntoView({ block: 'center' }); }
  }
  tb.addEventListener('click', function () {
    if (window.matchMedia('(max-width:1080px)').matches) drawer(!toc.classList.contains('open'));
    else { var c = toc.querySelector('[aria-current]') || toc; c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.focus && c.focus(); }
  });
  scrim.addEventListener('click', function () { drawer(false); });
  toc.querySelector('.rtoc-x').addEventListener('click', function () { drawer(false); });
  toc.addEventListener('click', function (e) { if (e.target.closest('a') && toc.classList.contains('open')) drawer(false); });

  /* ---- reading progress, current section, last read place ---- */
  var bk = d.getElementById('bk'), bar = d.querySelector('.rprog i');
  var heads = [].slice.call(bk.querySelectorAll('h2[id]')), sublinks = {};
  toc.querySelectorAll('.tsub a').forEach(function (a) { sublinks[a.getAttribute('href').slice(1)] = a; });
  var ticking = false, lastSave = 0;
  function onScroll() {
    ticking = false;
    var r = bk.getBoundingClientRect(), h = window.innerHeight;
    var p = Math.max(0, Math.min(1, (h * 0.35 - r.top) / Math.max(1, r.height - h * 0.5)));
    bar.style.width = (p * 100).toFixed(1) + '%';
    var cur = null;
    for (var i = 0; i < heads.length; i++) { if (heads[i].getBoundingClientRect().top < 120) cur = heads[i].id; else break; }
    for (var k in sublinks) sublinks[k].classList.toggle('cur', k === cur);
    var now = Date.now();
    if (/^ch\d|preface|toolkit|glossary|cases/.test(KEY) && now - lastSave > 1500) {
      lastSave = now; save('fok-last' + BKS, { k: KEY, u: location.pathname, t: d.querySelector('.rb-title span').textContent, p: Math.round(p * 100) });
    }
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ---- landing: continue where you left off ---- */
  var cont = d.querySelector('.lcont'), last = load('fok-last' + BKS, null);
  if (cont && last && last.u) { cont.href = last.u; cont.textContent = 'Continue: ' + last.t; cont.hidden = false; }

  /* ---- footnotes ---- */
  bk.addEventListener('click', function (e) {
    var b = e.target.closest('.fnb'); if (!b) return;
    var w = b.parentNode, o = w.classList.toggle('open'); b.setAttribute('aria-expanded', o);
  });

  /* ---- checklists remembered on this device ---- */
  var ticks = load('fok-ticks', {});
  function gateScores() {
    d.querySelectorAll('.gscore').forEach(function (el) {
      var box = el.closest('.sec-gate'), all = box.querySelectorAll('.ck'), n = 0;
      all.forEach(function (c) { if (c.checked) n++; });
      el.textContent = n + ' of ' + all.length + ' ticked' + (n === all.length ? ': this gate passes.' : '');
    });
  }
  d.querySelectorAll('.ck').forEach(function (c) {
    c.checked = !!ticks[c.dataset.k];
    c.addEventListener('change', function () { if (c.checked) ticks[c.dataset.k] = 1; else delete ticks[c.dataset.k]; save('fok-ticks', ticks); gateScores(); });
  });
  gateScores();

  /* ---- arriving at an anchor: flash the target ---- */
  function flash() {
    if (!location.hash) return;
    var t = d.getElementById(decodeURIComponent(location.hash.slice(1))); if (!t) return;
    var el = /^H[23]$/.test(t.tagName) ? t : t;
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
  window.addEventListener('hashchange', flash); flash();

  /* ---- read by role tabs ---- */
  var tabs = d.querySelectorAll('.roletabs [role=tab]');
  function pickRole(a, push) {
    tabs.forEach(function (t) {
      var on = t.dataset.role === a; t.setAttribute('aria-selected', on);
      d.getElementById('role-' + t.dataset.role).hidden = !on;
    });
    if (push) history.replaceState(null, '', '#' + a);
  }
  if (tabs.length) {
    tabs.forEach(function (t) { t.addEventListener('click', function () { pickRole(t.dataset.role, true); }); });
    var h = location.hash.slice(1); if (h && d.getElementById('role-' + h)) pickRole(h, false);
  }

  /* ---- box index filter ---- */
  var fb = d.querySelectorAll('.bfilter button');
  function pickBox(f, push) {
    fb.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.f === f); });
    d.querySelectorAll('.bgroup').forEach(function (g) { g.hidden = !(f === 'all' || g.dataset.f === f); });
    if (push) history.replaceState(null, '', f === 'all' ? location.pathname : '#' + f);
  }
  if (fb.length) {
    fb.forEach(function (b) { b.addEventListener('click', function () { pickBox(b.dataset.f, true); }); });
    var hb = location.hash.slice(1); if (hb && d.querySelector('.bgroup[data-f="' + hb + '"]')) { pickBox(hb, false); window.scrollTo(0, 0); }
  }

  /* ---- search ---- */
  var sd = d.getElementById('rsearch'), q = d.getElementById('rs-q'), res = d.getElementById('rs-res'), idx = null, loading = null;
  function getIdx() {
    if (idx) return Promise.resolve(idx);
    if (!loading) loading = fetch(href(rd.getAttribute('data-idx') || '/read/search.json')).then(function (r) { return r.json(); }).then(function (j) {
      idx = j.e.map(function (e) { return { u: e[0], s: e[1], c: j.s[e[1]], h: e[2], t: e[3], lh: e[2].toLowerCase(), lt: e[3].toLowerCase() }; });
      return idx;
    });
    return loading;
  }
  function openSearch() { sd.hidden = false; d.body.style.overflow = 'hidden'; q.focus(); getIdx(); }
  function closeSearch() { sd.hidden = true; d.body.style.overflow = ''; }
  d.querySelectorAll('.rb-search,.lsearch').forEach(function (b) { b.addEventListener('click', openSearch); });
  sd.querySelector('.rs-x').addEventListener('click', closeSearch);
  sd.addEventListener('click', function (e) { if (e.target === sd) closeSearch(); });
  sd.querySelectorAll('.rs-hint button').forEach(function (b) { b.addEventListener('click', function () { q.value = b.textContent; run(); q.focus(); }); });
  d.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (!sd.hidden) closeSearch(); if (toc.classList.contains('open')) drawer(false); }
    if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && sd.hidden && !/INPUT|TEXTAREA/.test(d.activeElement.tagName)) { e.preventDefault(); openSearch(); }
  });
  function escH(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function reEsc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  var timer;
  q.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 120); });
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var a = res.querySelector('a'); if (a) a.click(); } });
  function run() {
    var v = q.value.trim().toLowerCase();
    sd.querySelector('.rs-hint').hidden = !!v;
    if (v.length < 2) { res.innerHTML = ''; return; }
    getIdx().then(function (ix) {
      var terms = v.split(/\s+/).filter(function (t) { return t.length > 1; });
      var phrase = v, out = [];
      ix.forEach(function (e) {
        var sc = 0;
        for (var i = 0; i < terms.length; i++) {
          var t = terms[i], inH = e.lh.indexOf(t) > -1, inT = e.lt.indexOf(t) > -1;
          if (!inH && !inT) return;
          sc += (inH ? 6 : 0) + (inT ? 1 : 0);
        }
        if (terms.length > 1 && e.lt.indexOf(phrase) > -1) sc += 8;
        if (e.lh.indexOf(phrase) > -1) sc += 10;
        var cnt = e.lt.split(terms[0]).length - 1; sc += Math.min(cnt, 6) * 0.5;
        out.push([sc, e]);
      });
      out.sort(function (a, b) { return b[0] - a[0]; });
      if (!out.length) { res.innerHTML = '<li class="none">Nothing found for &ldquo;' + escH(q.value) + '&rdquo;. Try a shorter word.</li>'; return; }
      var rx = new RegExp('(' + terms.map(reEsc).join('|') + ')', 'gi');
      res.innerHTML = out.slice(0, 40).map(function (o) {
        var e = o[1], at = e.lt.indexOf(phrase); if (at < 0) at = e.lt.indexOf(terms[0]);
        var st = Math.max(0, at - 70), snip = (st > 0 ? '…' : '') + e.t.slice(st, at + 150) + (at + 150 < e.t.length ? '…' : '');
        return '<li><a href="' + escH(href(e.u)) + '"><span class="c">' + escH(e.c) + '</span><span class="h">' + escH(e.h).replace(rx, '<mark>$1</mark>') + '</span><span class="x">' + escH(snip).replace(rx, '<mark>$1</mark>') + '</span></a></li>';
      }).join('') + (out.length > 40 ? '<li class="none">' + out.length + ' matches. Add a word to narrow it down.</li>' : '');
    });
  }
  res.addEventListener('click', function (e) {
    var a = e.target.closest('a'); if (!a) return;
    var u = new URL(a.href, location.href);
    if (u.pathname === location.pathname) { closeSearch(); }
    try { sessionStorage.setItem('fok-hl', q.value.trim()); } catch (err) {}
  });
  /* highlight the search words on arrival */
  var hl = null; try { hl = sessionStorage.getItem('fok-hl'); sessionStorage.removeItem('fok-hl'); } catch (e) {}
  if (hl && location.hash) {
    var tgt = d.getElementById(decodeURIComponent(location.hash.slice(1)));
    var scope = tgt ? (/^H2$/.test(tgt.tagName) ? null : tgt) : null;
    var nodes = [], w = d.createTreeWalker(scope || bk, NodeFilter.SHOW_TEXT), rx2 = new RegExp('(' + hl.split(/\s+/).filter(function (t) { return t.length > 1; }).map(reEsc).join('|') + ')', 'i');
    var start = scope ? null : tgt, on = !tgt || !!scope, n2;
    while ((n2 = w.nextNode())) {
      if (!on && start && (start.compareDocumentPosition(n2) & Node.DOCUMENT_POSITION_FOLLOWING || start.contains(n2))) on = true;
      if (on && rx2.test(n2.nodeValue)) { nodes.push(n2); if (nodes.length > 2) break; }
    }
    nodes.forEach(function (tn) {
      var m = tn.nodeValue.match(rx2); if (!m) return;
      var r = tn.splitText(m.index); r.splitText(m[0].length);
      var mk = d.createElement('mark'); mk.className = 'hl'; r.parentNode.replaceChild(mk, r); mk.appendChild(r);
    });
  }
})();
