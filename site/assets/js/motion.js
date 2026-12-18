/* The menu: a glow pill rests on the current page and slides to whichever item the pointer is on.
   Desktop only (the phone menu is a list). Works with or without motion; reduced motion just stops the slide. */
(function () {
  var nav = document.getElementById('nav'); if (!nav) return;
  var ask = nav.querySelector('a[href="/"]'); if (ask) ask.classList.add('nav-ask');
  var pill = document.createElement('span'); pill.className = 'nav-pill'; pill.setAttribute('aria-hidden', 'true'); nav.insertBefore(pill, nav.firstChild);
  var cur = nav.querySelector(':scope > a[aria-current]');
  var desk = window.matchMedia('(min-width:901px)');
  function put(a, hov) {
    if (!desk.matches || !a) { pill.classList.remove('on'); return; }
    pill.style.width = a.offsetWidth + 'px'; pill.style.transform = 'translateX(' + a.offsetLeft + 'px)';
    pill.classList.add('on'); pill.classList.toggle('hov', !!hov && a !== cur);
  }
  // Place it without sliding in from the left on page load.
  var t = pill.style.transition; pill.style.transition = 'none'; put(cur); pill.offsetWidth; pill.style.transition = t;
  nav.querySelectorAll(':scope > a').forEach(function (a) {
    a.addEventListener('mouseenter', function () { put(a, true); });
    a.addEventListener('focus', function () { put(a, true); });
  });
  nav.addEventListener('mouseleave', function () { put(cur); });
  nav.addEventListener('focusout', function (e) { if (!nav.contains(e.relatedTarget)) put(cur); });
  window.addEventListener('resize', function () { put(cur); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { put(cur); });
})();
/* "On this page" lists: mark the section in view. Works with or without motion. */
(function () {
  var nav = document.querySelector('.prl-nav'); if (!nav || !('IntersectionObserver' in window)) return;
  var links = {}, hs = [];
  nav.querySelectorAll('a[href^="#"]').forEach(function (a) { var h = document.getElementById(a.getAttribute('href').slice(1)); if (h) { links[h.id] = a.parentNode; hs.push(h); } });
  var cur = null;
  function set(id) { if (cur === id) return; if (cur && links[cur]) links[cur].classList.remove('on'); cur = id; if (links[id]) links[id].classList.add('on'); }
  var io = new IntersectionObserver(function () {
    var best = hs[0].id;
    hs.forEach(function (h) { if (h.getBoundingClientRect().top < innerHeight * 0.35) best = h.id; });
    set(best);
  }, { rootMargin: '-20% 0px -60% 0px' });
  hs.forEach(function (h) { io.observe(h); });
  set(hs[0].id);
})();
/* Motion for FirstTonne.com: fade-ins, count-up numbers, filling case dots. Off when the reader prefers reduced motion. */
(function () {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var d = document, root = d.documentElement;
  root.classList.add('mo');
  // First Tonne wordmark: letters rise, the o drops in as a sphere, the seed lands on the i
  function ftw(t) {
    var h = '', n = 0;
    t.split('').forEach(function (c) {
      if (c === 'o') h += '<i class="orb" style="--n:' + n + '"></i>';
      else if (c === 'i') h += '<span class="l ii" style="--n:' + n + '">\u0131<i class="seed"></i></span>';
      else h += '<span class="l" style="--n:' + n + '">' + c + '</span>';
      n++;
    });
    return '<span class="ftw go" aria-hidden="true">' + h + '</span>';
  }
  function play(w) { w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }
  // header logo plays once per visit, and again on hover; the footer logo plays when it scrolls into view
  var hl = d.querySelector('.hd .logo .ftw');
  if (hl) {
    var seen = false; try { seen = sessionStorage.getItem('ftSeen'); sessionStorage.setItem('ftSeen', 1); } catch (e) {}
    if (!seen) play(hl);
    hl.parentNode.addEventListener('mouseenter', function () { play(hl); });
  }
  var fl = d.querySelector('.ft .logo .ftw');
  if (fl) {
    fl.classList.add('pre');
    new IntersectionObserver(function (es, o) { es.forEach(function (x) { if (x.isIntersecting) { fl.classList.remove('pre'); play(fl); o.disconnect(); } }); }, { threshold: 0.6 }).observe(fl);
  }
  // rotating word in the home kicker, drawn in the wordmark style: tonne, wafer, dose, gigawatt-hour
  d.querySelectorAll('.rot[data-words]').forEach(function (r) {
    var w = r.getAttribute('data-words').split('|'), i = 0, b = r.querySelector('b');
    var lg = r.classList.contains('lrot'), longest = w.slice().sort(function (a, c) { return c.length - a.length; })[0];
    // The header mark rotates only where the LONGEST word still clears the nav or the
    // menu button. Measured, not guessed at a breakpoint, because the nav changes length.
    function fits() {
      if (!lg) return true;
      var a = r.parentNode.parentNode, nav = d.querySelector('.hd .nav'), mb = d.querySelector('.hd .menu');
      var stop = (mb && mb.offsetParent) ? mb : nav;
      if (!a || !stop) return false;
      var cur = b.innerHTML; b.innerHTML = ftw(longest);
      var room = stop.getBoundingClientRect().left - a.getBoundingClientRect().right;
      b.innerHTML = cur;
      return room > 28;
    }
    var first = b.querySelector('.ftw'); if (first) play(first);
    var tick = null;
    function start() { if (tick) return; tick = setInterval(function () {
      if (!fits()) { stop(); return; }
      b.classList.add('out');
      setTimeout(function () { i = (i + 1) % w.length; b.innerHTML = ftw(w[i]); b.classList.remove('out'); }, 320);
    }, 3200); }
    function stop() { if (tick) { clearInterval(tick); tick = null; } if (i) { i = 0; b.innerHTML = ftw(w[0]); } }
    function check() { if (fits()) start(); else stop(); }
    // the wordmark font can land after this runs, and it changes the measurement,
    // so on the header wait for it rather than measure the fallback face
    if (lg && d.fonts && d.fonts.ready) d.fonts.ready.then(check); else check();
    if (lg) { var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(check, 200); }); }
  });
  var SEL = '.cseats li,.door,.rcard,.tgo-c,.fg-ch,.tl li,.cs-side .card,.cs-main>h2,.prl-nav,.ev-foot,.rq-g,.rt,.cc,.nm,.bm-i,.tq,.lb,.rq li,.idx div,.spine>*,.rl-read li,.rl-tools li,.tool,.pth-a,.pth-p,.pth-side>div,.std li,.fl li,.bp-part,.card,.scg,section h2.big,section .lede.w';
  var els = [].slice.call(d.querySelectorAll(SEL)).filter(function (e) { return !e.closest('.lib-hero .wrap>h1'); });
  els.forEach(function (e) {
    var sib = e.parentNode ? [].indexOf.call(e.parentNode.children, e) : 0;
    e.classList.add('rv'); e.style.transitionDelay = (Math.min(sib, 8) * 70) + 'ms';
  });
  d.querySelectorAll('.dc').forEach(function (c) {
    c.querySelectorAll('.dc-d i').forEach(function (i, n) { i.style.transitionDelay = (n * 9) + 'ms'; });
    els.push(c); c.classList.add('rv');
  });
  // numbers that count up
  var NUM = '.door-n,.nm b,.idx dt,.proof b,.cs-n b,.bm-i b';
  function count(el) {
    var txt = el.textContent, parts = txt.split(/(\d[\d,]*)/);
    if (parts.length < 2 || el.dataset.counted) return; el.dataset.counted = 1;
    var targets = parts.map(function (p, i) { return i % 2 ? parseInt(p.replace(/,/g, ''), 10) : null; });
    var t0 = null, dur = 1400;
    function step(t) {
      if (!t0) t0 = t; var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = parts.map(function (p, i) { return i % 2 ? Math.round(targets[i] * e).toLocaleString('en-GB') : p; }).join('');
      if (k < 1) requestAnimationFrame(step); else el.textContent = txt;
    }
    requestAnimationFrame(step);
  }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (x) {
      if (!x.isIntersecting) return;
      var el = x.target; el.classList.add('in'); io.unobserve(el);
      if (el.matches(NUM)) count(el); else el.querySelectorAll && el.querySelectorAll(NUM).forEach(count);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  els.forEach(function (e) { io.observe(e); });
  // a thin progress line under the header on long pages, so a reader can see how far there is to go
  if (root.scrollHeight > innerHeight * 3 && !d.querySelector('.ccon')) {
    var bar = d.createElement('div'); bar.className = 'rdbar'; bar.setAttribute('aria-hidden', 'true'); d.body.appendChild(bar);
    var raf = 0;
    function prog() { raf = 0; var m = root.scrollHeight - innerHeight; bar.style.transform = 'scaleX(' + (m > 0 ? Math.min(1, scrollY / m) : 0) + ')'; }
    addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(prog); }, { passive: true }); prog();
  }
  d.querySelectorAll(NUM).forEach(function (n) { if (!n.closest('.rv')) io.observe(n); });
})();
