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
  /* Each group (status, industry, region, call stage, following) filters on its own;
     the groups combine. A chip in a group already chosen replaces it; tap it again to clear. */
  var filt = {};
  function match(el) {
    for (var k in filt) {
      var v = filt[k];
      if (k === 'mine') { if (follow.plants.indexOf(el.dataset.s) < 0) return false; }
      else if (k === 'stg') { if ((' ' + (el.dataset.stg || '') + ' ').indexOf(' ' + v + ' ') < 0) return false; }
      else if (el.dataset[k] !== v) return false;
    }
    return true;
  }
  function applyFilter() {
    var items = $$('.pw-card, .fc'); if (!items.length) return;
    var shown = 0;
    items.forEach(function (el) { var ok = match(el); el.hidden = !ok; if (ok) shown++; });
    var dots = $$('.pw-dot');
    dots.forEach(function (d) {
      var ok = match(d); d.classList.toggle('off', !ok);
      if (ok) d.removeAttribute('tabindex'); else d.setAttribute('tabindex', '-1');
      d.setAttribute('aria-hidden', ok ? 'false' : 'true');
    });
    var keys = Object.keys(filt), any = keys.length > 0;
    var em = $('.pw-empty');
    if (em) {
      em.hidden = shown > 0;
      var e1 = $('.pw-e1'), e2 = $('.pw-e2'), onlyMine = keys.length === 1 && !!filt.mine;
      if (e1) e1.hidden = onlyMine; if (e2) e2.hidden = !onlyMine;
    }
    var ct = $('.pw-count'); if (ct) ct.textContent = any && dots.length ? 'Showing ' + shown + ' of ' + items.length + ' plants.' : '';
    $$('.pw-chip').forEach(function (x) {
      var f = x.dataset.f;
      var on = f === 'all' ? !any : f === 'mine' ? !!filt.mine : filt[f] === x.dataset.v;
      x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  $$('.pw-chip').forEach(function (c) {
    c.addEventListener('click', function () {
      var f = c.dataset.f, v = c.dataset.v || '';
      if (f === 'all') filt = {};
      else if (f === 'mine') { if (filt.mine) delete filt.mine; else filt.mine = 1; }
      else if (filt[f] === v) delete filt[f];
      else filt[f] = v;
      applyFilter();
    });
  });
  /* ---- your seat: one line per plant on what it means for you (kept on this device) ---- */
  var K_SEAT = 'ft-seat';
  function paintSeat(v) {
    $$('.pw-seat').forEach(function (b) { var on = b.dataset.seat === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $$('.pw-cs').forEach(function (x) { x.hidden = x.dataset.seat !== v; });
    var sls = $('.pw-sls'); if (sls) { sls.classList.toggle('picked', !!v); $$('.pw-sl').forEach(function (x) { x.classList.toggle('on', x.dataset.seat === v); }); }
  }
  var seat = ''; try { seat = localStorage.getItem(K_SEAT) || ''; } catch (e) {}
  $$('.pw-seat').forEach(function (b) {
    b.addEventListener('click', function () {
      seat = seat === b.dataset.seat ? '' : b.dataset.seat;
      try { localStorage.setItem(K_SEAT, seat); } catch (e) {}
      paintSeat(seat);
    });
  });
  paintSeat(seat);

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
