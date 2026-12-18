/* Home page (redesign 2027, phase 1): the "Tailor for" choice, the job chips and the example path.
   Tailoring highlights the jobs a seat usually needs first and marks its key links. It never hides anything.
   The seat is kept in localStorage 'ft-seat' (the same key Plant watch uses). The assistant's own seat buttons
   are set only when the visitor touches the form, so the page stays light until then. */
(function () {
  var D = document.getElementById('fh-data'); if (!D) return;
  D = JSON.parse(D.textContent);
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var sel = $('#fh-seat'), path = $('#fh-path'), pf = $('#fh-pathfor'), F = $('#aform'), pending = '';

  function pressRole(role) {
    if (!F || !role) return;
    var b = $('.arole[data-role="' + role + '"]', F);
    if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
  }
  function show(k, user) {
    var s = D.seats[k] || D.seats.all; k = D.seats[k] ? k : 'all';
    sel.value = k;
    $$('.fh-col').forEach(function (c) { c.classList.toggle('fy', s.fy.indexOf(c.dataset.j) >= 0); });
    $$('.fh-col a[data-l]').forEach(function (a) { a.classList.toggle('me', s.me.indexOf(a.dataset.l) >= 0); });
    $$('.fh-job').forEach(function (b) { b.setAttribute('aria-pressed', s.fy.indexOf(b.dataset.j) >= 0 ? 'true' : 'false'); });
    var ta = F && $('#aq', F); if (ta) ta.placeholder = 'Example: ' + s.q;
    pf.textContent = k === 'all' ? 'Example' : 'Example for ' + sel.options[sel.selectedIndex].text.toLowerCase();
    path.innerHTML = s.path.map(function (p, i) {
      var j = D.jobs[p.j], inner = '<b>' + (i + 1) + '</b><span>' + p.t + '<small>' + p.s + '</small></span><em style="--jc:' + j.c + '">' + j.n + '</em>';
      return '<li>' + (p.u ? '<a href="' + p.u + '">' + inner + '</a>' : '<div>' + inner + '</div>') + '</li>';
    }).join('');
    try { localStorage.setItem('ft-seat', k); } catch (e) {}
    if (user) pressRole(s.role); else pending = s.role;
  }
  sel.addEventListener('change', function () { show(sel.value, true); });
  if (F) F.addEventListener('focusin', function () { if (pending) { var r = pending; pending = ''; pressRole(r); } });

  $$('.fh-job').forEach(function (b) {
    b.addEventListener('click', function () { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); });
  });
  /* The ticked jobs travel with the question as one plain line, so the answer leans that way. */
  var signedIn = function () { try { return !!localStorage.getItem('ft-sess'); } catch (e) { return false; } };
  if (!signedIn()) { var h = $('.fh-hint'); if (h) h.textContent = 'Tick any that apply; the answer leans that way. Answers need a free sign-in during the beta.'; }
  window.addEventListener('submit', function (e) {
    if (!F || e.target !== F) return;
    var ta = $('#aq', F); if (!ta || !ta.value.trim()) return;
    /* Signed out: sign in first, before the bot check or the follow-up questions, and come back with the question kept. */
    if (!signedIn()) {
      e.preventDefault(); e.stopImmediatePropagation();
      var on0 = $$('.fh-job[aria-pressed="true"]').map(function (b) { return b.textContent; });
      try { sessionStorage.setItem('ft-ask-go', '1'); sessionStorage.setItem('ft-ask',ta.value.trim() + (on0.length ? '\n\nHelp me most with: ' + on0.join(', ') + '.' : '')); } catch (x) {}
      var role = (D.seats[sel.value] || {}).role;
      location.href = '/me/?next=' + encodeURIComponent('/' + (sel.value && sel.value !== 'all' ? '#' + sel.value : ''));
      return;
    }
    var on = $$('.fh-job[aria-pressed="true"]').map(function (b) { return b.textContent; });
    var base = ta.value.replace(/\n*Help me most with: .*$/, '');
    ta.value = on.length ? base + '\n\nHelp me most with: ' + on.join(', ') + '.' : base;
  }, true);

  /* Phones: jobs that are not highlighted fold to their number and open on tap. */
  $$('.fh-col h3').forEach(function (h) { h.addEventListener('click', function () { h.parentNode.classList.toggle('open'); }); });

  var k = location.hash.slice(1);
  if (!D.seats[k]) { try { k = localStorage.getItem('ft-seat') || 'all'; } catch (e) { k = 'all'; } }
  show(k, false);

  /* Back from signing in: run the question they asked here, on this page. */
  try {
    if (sessionStorage.getItem('ft-ask-go') && signedIn() && F) {
      var q0 = sessionStorage.getItem('ft-ask') || '';
      sessionStorage.removeItem('ft-ask-go'); sessionStorage.removeItem('ft-ask');
      var ta0 = $('#aq', F);
      if (ta0 && q0) { ta0.value = q0; pending = ''; pressRole(D.seats[k] && D.seats[k].role); setTimeout(function () { F.requestSubmit(); }, 300); }
    }
  } catch (e) {}
})();
