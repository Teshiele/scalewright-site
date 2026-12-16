// Gate readiness check on a scope page: tick what you have, see what is left and what it maps to.
// Runs entirely in the browser; the base rates are printed into the page by the build.
(function () {
  function run(tab) {
    var out = tab.parentNode.parentNode.querySelector('.sready'); if (!out) return;
    var rows = [].slice.call(tab.querySelectorAll('tbody tr'));
    var open = rows.filter(function (r) { return !r.querySelector('.sdone').checked; });
    var done = rows.length - open.length;
    if (!done) { out.innerHTML = ''; return; }
    var ranked = open.map(function (r) {
      var el = r.querySelector('.srate'), m = (el || {}).textContent || '';
      var n = parseInt(m, 10);
      return { name: r.querySelector('b').textContent, n: isNaN(n) ? 0 : n, thin: !!(el && el.className.indexOf('thin') > -1), why: (r.querySelector('.sins') || {}).textContent || '' };
    }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
    out.innerHTML = '<p class="kk">Where you stand at this gate</p><p><b>' + done + ' of ' + rows.length + '</b> deliverables ticked.' +
      (open.length ? (ranked.some(function (g) { return g.thin; })
        ? ' Too few public cases were decided at this gate to rank the gaps by failure rate, so these are in the order the scope lists them:'
        : ' The gaps that matter most here, ranked by how often cases decided at this gate failed that way:') : ' Nothing open at this gate.') + '</p>' +
      (open.length ? '<ol class="sgaps">' + ranked.map(function (g) { return '<li><b>' + g.name + '</b>' + (g.n && !g.thin ? ' <span class="srate">' + g.n + ' cases</span>' : '') + '<br>' + g.why + '</li>'; }).join('') + '</ol>' : '');
  }
  [].forEach.call(document.querySelectorAll('table.sgate'), function (tab) {
    tab.addEventListener('change', function (e) { if (e.target.classList.contains('sdone')) run(tab); });
  });
})();
