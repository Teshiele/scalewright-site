/* Motion for FirstTonne.com: fade-ins, count-up numbers, filling case dots. Off when the reader prefers reduced motion. */
(function () {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var d = document, root = d.documentElement;
  root.classList.add('mo');
  // rotating word in the home kicker: tonne, wafer, dose, gigawatt-hour
  d.querySelectorAll('.rot[data-words]').forEach(function (r) {
    var w = r.getAttribute('data-words').split('|'), i = 0, b = r.querySelector('b');
    setInterval(function () {
      b.classList.add('out');
      setTimeout(function () { i = (i + 1) % w.length; b.textContent = w[i]; b.classList.remove('out'); }, 380);
    }, 2600);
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
