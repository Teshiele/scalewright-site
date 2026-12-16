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
  var SEL = '.rt,.cc,.nm,.bm-i,.tq,.lb,.rq li,.idx div,.spine>*,.rl-read li,.rl-tools li,.tool,.pth-a,.pth-p,.pth-side>div,.std li,.fl li,.bp-part,.card,.scg,section h2.big,section .lede.w';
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
  var NUM = '.nm b,.idx dt,.proof b,.cs-n b,.bm-i b';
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
  d.querySelectorAll(NUM).forEach(function (n) { if (!n.closest('.rv')) io.observe(n); });
})();
