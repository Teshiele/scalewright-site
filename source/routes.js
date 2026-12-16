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
