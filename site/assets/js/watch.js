/* Plant watch and funding calls: filters, follow, "new since your last visit", deadline countdowns and calendar files.
   Everything is kept in this browser (localStorage). When the reader is signed in and accounts are switched on,
   the follow list is also saved to their project file so the weekly email knows what to send. */
(function () {
  var LS = window.localStorage, K_F = 'ft-follow', K_SEEN = 'ft-watch-seen';
  function get(k, d) { try { var v = JSON.parse(LS.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function put(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var follow = get(K_F, { plants: [], sectors: [] });
  if (!Array.isArray(follow.plants)) follow = { plants: [], sectors: [] };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var iso = function (d) { return d.toISOString().slice(0, 10); };

  /* ---- follow buttons ---- */
  function paintFollow() {
    $$('.pw-follow').forEach(function (b) {
      var on = follow.plants.indexOf(b.dataset.s) > -1;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.querySelector('span').textContent = on ? 'Following' : 'Follow';
    });
    var n = $('.pw-nf'); if (n) n.textContent = follow.plants.length;
  }
  function sync() {
    // Saved to the account only if the reader is signed in (me.js keeps the session) and accounts are on.
    var s = '', cfg = document.getElementById('ftw'), api = cfg && cfg.dataset.api;
    try { s = LS.getItem('ft-sess') || ''; } catch (e) {}
    if (!s || !api) return;
    fetch(api.replace(/\/$/, '') + '/me/watch', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s },
      body: JSON.stringify({ plants: follow.plants, sectors: follow.sectors }) }).catch(function () {});
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.pw-follow');
    if (!b) return;
    var s = b.dataset.s, i = follow.plants.indexOf(s);
    if (i > -1) follow.plants.splice(i, 1); else follow.plants.push(s);
    put(K_F, follow); paintFollow(); sync(); applyFilter();
  });
  paintFollow();

  /* ---- filters (plants and calls) ---- */
  var filt = { f: 'all', v: '' };
  function applyFilter() {
    var items = $$('.pw-card, .fc'); if (!items.length) return;
    var shown = 0;
    items.forEach(function (el) {
      var ok = true;
      if (filt.f === 'mine') ok = follow.plants.indexOf(el.dataset.s) > -1;
      else if (filt.f === 'st') ok = el.dataset.st === filt.v;
      else if (filt.f === 'sec') ok = el.dataset.sec === filt.v;
      else if (filt.f === 'reg') ok = el.dataset.reg === filt.v;
      else if (filt.f === 'stg') ok = (' ' + el.dataset.stg + ' ').indexOf(' ' + filt.v + ' ') > -1;
      el.hidden = !ok; if (ok) shown++;
    });
    $$('.pw-dot').forEach(function (d) {
      var dim = (filt.f === 'st' && d.dataset.st !== filt.v) || (filt.f === 'sec' && d.dataset.sec !== filt.v) ||
                (filt.f === 'mine' && follow.plants.indexOf(d.dataset.s) < 0);
      d.classList.toggle('dim', !!dim);
    });
    var em = $('.pw-empty'); if (em) em.hidden = shown > 0;
  }
  $$('.pw-chip').forEach(function (c) {
    c.addEventListener('click', function () {
      var same = filt.f === c.dataset.f && filt.v === (c.dataset.v || '');
      filt = same || c.dataset.f === 'all' ? { f: 'all', v: '' } : { f: c.dataset.f, v: c.dataset.v || '' };
      $$('.pw-chip').forEach(function (x) { x.classList.toggle('on', x.dataset.f === filt.f && (x.dataset.v || '') === filt.v); });
      applyFilter();
    });
  });
  var h = location.hash.replace('#', '');
  if (h === 'following') { var m = $('.pw-chip[data-f="mine"]'); if (m) m.click(); }

  /* ---- new since your last visit (only on /watch/) ---- */
  if ($('.pw-grid')) {
    var seen = get(K_SEEN, null);
    if (seen) {
      var n = 0;
      $$('.pw-card').forEach(function (c) { if (c.dataset.d > seen) { c.classList.add('is-new'); c.querySelector('.pw-new').hidden = false; n++; } });
      $$('.pw-ups .pw-up').forEach(function (u) { if (u.dataset.d > seen) u.classList.add('is-new'); });
      var p = $('.pw-seen');
      if (p) { p.hidden = false; p.textContent = n ? (n + (n === 1 ? ' plant has' : ' plants have') + ' moved since your last visit.') : 'Nothing has moved since your last visit.'; }
    }
    // Remember this visit after a short look, so a quick bounce does not clear the marks.
    setTimeout(function () { put(K_SEEN, iso(new Date())); }, 8000);
    // The weekly-email line shows only when sign-in is switched on (the Worker says so at /features).
    var wc = document.getElementById('ftw');
    if (wc && wc.dataset.api) fetch(wc.dataset.api.replace(/\/$/, '') + '/features').then(function (r) { return r.json(); })
      .then(function (f) { if (f && f.accounts) $$('.pw-mail').forEach(function (pm) { pm.hidden = false; }); }).catch(function () {});
  }

  /* ---- deadline countdowns and hiding calls that have closed since the page was built ---- */
  $$('.pw-dl').forEach(function (s) {
    var d = new Date(s.dataset.dl + 'T00:00:00'), days = Math.round((d - today) / 864e5);
    if (isNaN(days)) return;
    var t = days < 0 ? 'closed' : days === 0 ? 'closes today' : days === 1 ? '1 day left' : days + ' days left';
    s.textContent = (s.textContent ? s.textContent + ' · ' : ' ') + t;
    s.classList.toggle('soon', days >= 0 && days <= 21);
  });
  $$('.fc').forEach(function (c) { if (c.dataset.dl && c.dataset.dl < iso(today)) c.hidden = true; });

  /* ---- add a deadline to a calendar (an .ics file made here, nothing sent anywhere) ---- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.pw-ics');
    if (!b) return;
    var d = b.dataset.dl.replace(/-/g, ''), nx = new Date(b.dataset.dl + 'T00:00:00'); nx.setDate(nx.getDate() + 1);
    var d2 = iso(nx).replace(/-/g, ''), stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    var clean = function (s) { return String(s).replace(/[\\;,]/g, function (c) { return '\\' + c; }).replace(/\n/g, ' '); };
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//First Tonne//Funding calls//EN', 'BEGIN:VEVENT',
      'UID:' + b.dataset.id + '-' + d + '@firsttonne.com', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + d2,
      'SUMMARY:' + clean('Deadline: ' + b.dataset.t), 'DESCRIPTION:' + clean('Confirm the exact time on the funder\'s page: ' + b.dataset.u), 'URL:' + b.dataset.u,
      'BEGIN:VALARM', 'TRIGGER:-P14D', 'ACTION:DISPLAY', 'DESCRIPTION:' + clean('Two weeks to: ' + b.dataset.t), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = b.dataset.id + '-deadline.ics'; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });
})();
