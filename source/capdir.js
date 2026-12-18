/* Capability directory: search the process steps as you type (names and everyday synonyms), and filter the counts
   by scale and region. The page works without this script; the counts here come from the public /makers/counts
   endpoint (numbers only, cells under 3 shown as "under 3"). */
(function () {
  var q = document.getElementById('mkq'); if (!q) return;
  var me = document.currentScript, API = (me && me.dataset.api) || '';
  var cards = [].slice.call(document.querySelectorAll('.mkcap-list li[data-k]'));
  var groups = [].slice.call(document.querySelectorAll('.mkgrp'));
  var sc = document.getElementById('mksc'), rg = document.getElementById('mkrg'), cn = document.getElementById('mkcn'), none = document.getElementById('mknone');
  var C = null, SC = { lab: 'lab and kilo', pilot: 'pilot and demo', commercial: 'commercial' };
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); };
  var shown = function (n) { return n >= 3 ? n + ' profiles' : n > 0 ? 'under 3 profiles' : 'none yet'; };

  function count(k) {
    var s = sc.value, r = rg.value;
    if (s && r) return C.capability_scale_region[k + '|' + s + '|' + r] || 0;
    if (s) return C.capability_scale[k + '|' + s] || 0;
    if (r) return C.capability_region[k + '|' + r] || 0;
    return C.capability[k] || 0;
  }
  function apply() {
    var words = norm(q.value).split(' ').filter(Boolean), seen = 0, filtered = C && (sc.value || rg.value);
    cards.forEach(function (li) {
      var hay = ' ' + norm(li.dataset.s) + ' ', ok = words.every(function (w) { return hay.indexOf(' ' + w) >= 0 || hay.indexOf(w) >= 0 && w.length > 3; });
      li.hidden = !ok; if (ok) seen++;
      if (C) { var el = li.querySelector('.mkc-n'), n = count(li.dataset.k); if (el) el.textContent = shown(n) + (filtered ? '' : ''); li.classList.toggle('mkc-zero', !!filtered && !n); }
    });
    groups.forEach(function (g) { g.hidden = !g.querySelector('li[data-k]:not([hidden])'); });
    none.hidden = !!seen;
    var where = [sc.value ? 'at ' + SC[sc.value] + ' scale' : '', rg.value ? 'in ' + rg.value : ''].filter(Boolean).join(' ');
    cn.textContent = (words.length || filtered) ? seen + ' of ' + cards.length + ' process steps' + (where ? ', counts ' + where : '') : '';
  }
  q.addEventListener('input', apply); sc.addEventListener('change', apply); rg.addEventListener('change', apply);
  var q0 = new URLSearchParams(location.search).get('q'); if (q0) { q.value = q0; apply(); }
  if (API) fetch(API + '/makers/counts').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (v) {
    if (!v || !v.capability_scale_region) return;
    C = v; (v.regions || []).forEach(function (r) { var o = document.createElement('option'); o.value = r; o.textContent = r; rg.appendChild(o); });
    document.getElementById('mkff').hidden = false; apply();
  });
})();
