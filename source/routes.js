/* Route family pages: the routes are cards that open. A link to one route opens that route,
   "Open all" opens the lot for reading or printing, and the contents rail marks where you are. */
(function () {
  var cards = [].slice.call(document.querySelectorAll('details.route'));
  if (!cards.length) return;
  var nav = document.querySelector('.rnav'), btn = document.getElementById('ropen');

  function openFromHash() {
    var id = (location.hash || '').slice(1); if (!id) return;
    var el = document.getElementById(id);
    if (!el) return;
    var card = el.closest ? el.closest('details.route') : null;
    if (card) { card.open = true; setTimeout(function () { card.scrollIntoView({ block: 'start' }); }, 0); }
  }
  openFromHash();
  window.addEventListener('hashchange', openFromHash);

  if (btn) btn.addEventListener('click', function () {
    var shut = cards.some(function (c) { return !c.open; });
    cards.forEach(function (c) { c.open = shut; });
    btn.textContent = shut ? 'Close all' : 'Open all';
  });

  /* Mark the route the reader is in. */
  if (nav && window.IntersectionObserver) {
    var links = {};
    [].slice.call(nav.querySelectorAll('a')).forEach(function (a) { links[a.getAttribute('href').slice(1)] = a.parentNode; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var li = links[e.target.id]; if (!li) return;
        if (e.isIntersecting) { for (var k in links) links[k].classList.remove('on'); li.classList.add('on'); }
      });
    }, { rootMargin: '-80px 0px -70% 0px' });
    cards.forEach(function (c) { io.observe(c); });
  }
})();

/* Each route card: how many contract manufacturer profiles list the steps this family needs, and a one-tap brief. */
(function () {
  var slots = [].slice.call(document.querySelectorAll('.mkwho[data-fam]')), B = window.FTBRIEF;
  if (!slots.length || !B) return;
  var fam = B.family[slots[0].dataset.fam]; if (!fam) return;
  B.counts(function (v) {
    if (!v) return;
    var n = B.best(v, fam.caps), lab = fam.caps.map(function (c) { return String((v.labels.capabilities || {})[c] || c).split(' (')[0].split(':')[0].toLowerCase(); }).join(' or ');
    var title = (document.querySelector('h1') || {}).textContent || '';
    slots.forEach(function (el) {
      el.innerHTML = '<span>' + (n ? '<b>' + n + ' contract manufacturer profiles</b> list ' : 'Contract manufacturers for ') + lab + '.</span><button type="button" class="btn sm ghost">Find a manufacturer</button>';
      el.hidden = false;
      el.querySelector('button').addEventListener('click', function () { B.go({ product: el.dataset.name + ' (' + title.trim() + ')', steps: fam.caps, sector: fam.sector, title: el.dataset.name, from: 'route' }); });
    });
  });
})();
