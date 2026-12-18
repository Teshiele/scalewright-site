/* Scale-up jobs board (Tesh, 18 Dec 2026): filters on /jobs/, the candidate's own job profile (/jobs/#profile) and
   applying on each role page (/jobs/<id>/). Signed-in calls go to the account service with the session token. */
(function () {
  var cfg = document.getElementById('ftacc'); if (!cfg) return;
  var BASE = cfg.dataset.api;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var sess = function () { try { return localStorage.getItem('ft-sess') || ''; } catch (e) { return ''; } };
  function call(path, body) {
    return fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sess() }, body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) { var e = new Error(j && j.message || 'That did not work. Please try again.'); e.status = r.status; e.code = j && j.code; throw e; } return j; });
    });
  }
  // A CV is streamed from the private store with the session token, then opened from this browser's memory.
  function openPdf(path, body, btn) {
    var w = window.open('', '_blank'); if (btn) btn.disabled = true;
    return fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sess() }, body: JSON.stringify(body || {}) }).then(function (r) {
      if (!r.ok) return r.json().then(function (j) { throw new Error(j && j.message || 'That CV could not be opened.'); });
      return r.blob();
    }).then(function (b) { var u = URL.createObjectURL(b); if (w) w.location.href = u; else location.href = u; })
      .catch(function (e) { if (w) w.close(); window.alert(e.message); }).then(function () { if (btn) btn.disabled = false; });
  }
  var day = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
  var signin = function (next, label) { return '<a class="btn" href="/me/?next=' + encodeURIComponent(next) + '">' + (label || 'Sign in free') + '</a>'; };
  function readPdf(file) {
    return new Promise(function (ok, no) {
      if (!file) return no(new Error('Please choose a PDF file.'));
      if (file.size > 5 * 1024 * 1024) return no(new Error('That file is over 5 MB. Please save a smaller PDF.'));
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return no(new Error('Please upload a PDF. In Word or Google Docs, choose File, then Save as or Download, then PDF.'));
      var fr = new FileReader(); fr.onload = function () { ok({ name: file.name, data: String(fr.result).split(',')[1] }); }; fr.onerror = function () { no(new Error('That file could not be read.')); }; fr.readAsDataURL(file);
    });
  }
  var chipset = function (cls, opts, on) { return '<div class="aroles ' + cls + '">' + Object.keys(opts).map(function (k) { return '<button type="button" class="arole" data-k="' + esc(k) + '" aria-pressed="' + ((on || []).indexOf(k) >= 0) + '">' + esc(opts[k]) + '</button>'; }).join('') + '</div>'; };
  var picked = function (sel, r) { return $$(sel + ' .arole[aria-pressed="true"]', r).map(function (b) { return b.dataset.k; }); };
  var toggles = function (r) { $$('.arole', r).forEach(function (b) { b.addEventListener('click', function () { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); }); }); };
  var options = function (o, v, any) { return (any ? '<option value="">' + any + '</option>' : '') + Object.keys(o).map(function (k) { return '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + '>' + esc(o[k]) + '</option>'; }).join(''); };

  /* ---------- the list: filters, all in the page ---------- */
  var L = $('#jbl');
  if (L) {
    var items = $$('.jb', L), nf = $('#jbnf');
    var total = items.length, cnt = $('.jb-n');
    var val = function (el) { return el.type === 'checkbox' ? (el.checked ? '1' : '') : (el.value || '').trim().toLowerCase(); };
    var run = function (keepUrl) {
      var f = {}; $$('[data-f]').forEach(function (el) { f[el.dataset.f] = val(el); });
      // Every word typed must appear somewhere in the role (title, employer, place, sector, level, summary or description).
      var words = (f.q || '').split(/\s+/).filter(Boolean), shown = 0;
      items.forEach(function (li) {
        var ok = words.every(function (w) { return li.dataset.s.indexOf(w) >= 0; }) && (!f.role || li.dataset.role === f.role) && (!f.sectors || (' ' + li.dataset.sectors + ' ').indexOf(' ' + f.sectors + ' ') >= 0) &&
          (!f.region || li.dataset.region.toLowerCase() === f.region || li.dataset.work === 'remote') && (!f.work || li.dataset.work === f.work) &&
          (!f.sen || li.dataset.sen === f.sen) && (!f.type || li.dataset.type === f.type) && (!f.pay || li.dataset.pay === '1');
        li.hidden = !ok; if (ok) shown++;
      });
      // Sort: newest first (as served) or closing soonest (30 days after posting).
      items.slice().sort(function (x, y) { var a = x.dataset.posted || '', b = y.dataset.posted || ''; return f.sort === 'close' ? (a < b ? -1 : a > b ? 1 : 0) : (a < b ? 1 : a > b ? -1 : 0); }).forEach(function (li) { L.appendChild(li); });
      var any = Object.keys(f).some(function (k) { return k !== 'sort' && f[k]; });
      if (cnt && total) cnt.textContent = any ? shown + ' of ' + total : String(total);
      if (nf) nf.hidden = !total || shown > 0;
      var cl = $('#jf-clear'); if (cl) cl.hidden = !any;
      // The filters live in the address, so a search can be bookmarked or shared.
      if (!keepUrl && history.replaceState) { var q = new URLSearchParams(); Object.keys(f).forEach(function (k) { if (f[k]) q.set(k, f[k]); }); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
    };
    var qs = new URLSearchParams(location.search);
    $$('[data-f]').forEach(function (el) {
      var v = qs.get(el.dataset.f); if (v) { if (el.type === 'checkbox') el.checked = true; else el.value = v; }
      el.addEventListener(el.tagName === 'INPUT' && el.type !== 'checkbox' ? 'input' : 'change', function () { run(); });
    });
    var cl = $('#jf-clear'); if (cl) cl.addEventListener('click', function () { $$('[data-f]').forEach(function (el) { if (el.type === 'checkbox') el.checked = false; else el.value = ''; }); run(); });
    if (total) run(true);
  }

  /* ---------- the candidate's job profile (/jobs/#profile) ---------- */
  var P = $('#jbme');
  function profile() {
    if (!P) return;
    if (!sess()) { P.innerHTML = '<h2 class="side-h">Your job profile</h2><p>Get new scale-up roles by email once a week, and apply in a few taps. Free.</p><p>' + signin('/jobs/#profile', 'Sign in free to set alerts') + '</p><p class="small mute">No password: we email you a link, or use Google.</p>'; return; }
    P.innerHTML = '<h2 class="side-h">Your job profile</h2><p class="small mute">Loading&hellip;</p>';
    call('/jobs/me').then(function (d) { paint(d); }).catch(function (e) {
      if (e.status === 401) { try { localStorage.removeItem('ft-sess'); } catch (x) {} return profile(); }
      P.innerHTML = '<h2 class="side-h">Your job profile</h2><p>' + esc(e.message) + '</p>';
    });
  }
  var WHAT = { 'cv-opened': 'Opened your CV', 'intro-yes': 'You said yes; they can see your name and CV' };
  function paint(d, filled) {
    var O = d.options, p = filled || d.profile || {}, sw = d.switches;
    var cv = d.cv ? '<p class="jbme-cv"><b>' + esc(d.cv.name) + '</b> <span class="small mute">' + Math.max(1, Math.round(d.cv.size / 1024)) + ' KB &middot; added ' + esc(day(d.cv.uploaded)) + '</span></p>' +
      '<p class="mrow"><button type="button" class="btn sm ghost" id="jbcvv">View</button><label class="btn sm ghost jbfile">Replace<input type="file" accept="application/pdf,.pdf" id="jbcvf" hidden></label><button type="button" class="btn sm ghost" id="jbcvx">Remove</button></p>'
      : (sw.uploads ? '<p class="small">Add your CV as a PDF (up to 5 MB). ' + (sw.ai_cv ? 'Our AI reads it once and fills in the details below, so you only check them. ' : '') + 'It goes to an employer only when you apply to them.</p><p><label class="btn jbfile">Choose a PDF<input type="file" accept="application/pdf,.pdf" id="jbcvf" hidden></label></p>'
        : '<p class="small mute">CV uploads are paused for now. You can still fill in your details and set alerts.</p>');
    P.innerHTML = '<h2 class="side-h">Your job profile</h2>' + (sw.on ? '' : '<p class="jb-note">The jobs board is paused for now. Your details are safe.</p>') +
      '<div class="jbme-g"><div><h3>Your CV</h3>' + cv + '<p class="small" id="jbcvo" aria-live="polite">' + (filled ? '<b>We filled in your details from your CV.</b> Please check them, then save.' : '') + '</p>' +
      '<h3>Your details</h3><form class="aform" id="jbpf">' +
      '<label class="ail" for="jp-name">Your name</label><input id="jp-name" maxlength="80" value="' + esc(p.name || '') + '" autocomplete="name">' +
      '<label class="ail" for="jp-head">One line about you</label><input id="jp-head" maxlength="140" value="' + esc(p.headline || '') + '" placeholder="e.g. Process engineer, 8 years in fermentation scale-up">' +
      '<p class="ail">Roles you want</p>' + chipset('jp-roles', O.roles, p.roles) +
      '<p class="ail">Sectors</p>' + chipset('jp-sec', O.sectors, p.sectors) +
      '<div class="jb-2"><div><label class="ail" for="jp-sen">Level</label><select id="jp-sen">' + options(O.seniority, p.seniority, 'Choose') + '</select></div>' +
      '<div><label class="ail" for="jp-yrs">Years of relevant experience</label><input id="jp-yrs" type="number" min="0" max="60" value="' + esc(p.years || '') + '"></div></div>' +
      '<div class="jb-2"><div><label class="ail" for="jp-cty">Country you are in</label><input id="jp-cty" maxlength="60" value="' + esc(p.country || '') + '" autocomplete="country-name"></div>' +
      '<div><label class="ail" for="jp-reg">Your region</label><select id="jp-reg"><option value="">Choose</option>' + O.regions.map(function (r) { return '<option' + (r === p.region ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select></div></div>' +
      '<p class="ail">Regions you would work in</p>' + chipset('jp-regs', O.regions.reduce(function (a, r) { a[r] = r; return a; }, {}), p.regions) +
      '<p class="ail">Ways of working</p>' + chipset('jp-work', O.work, p.work) +
      '<label class="ail" for="jp-sk">Skills, comma separated</label><input id="jp-sk" maxlength="900" value="' + esc((p.skills || []).join(', ')) + '" placeholder="e.g. spray drying, tech transfer, HAZOP">' +
      '<label class="ail" for="jp-sum">A few lines on your scale-up experience</label><textarea id="jp-sum" rows="3" maxlength="600">' + esc(p.summary || '') + '</textarea>' +
      '<label class="jb-tick"><input type="checkbox" id="jp-al"' + ((d.profile && d.profile.alerts) || (!d.profile && sw.alerts) ? ' checked' : '') + '> Email me new roles that fit, at most once a week.</label>' +
      '<label class="jb-tick"><input type="checkbox" id="jp-sh"' + (d.profile && d.profile.share ? ' checked' : '') + '> Let matching employers on First Tonne ask to see my profile. They see an anonymous summary first (your line, skills, level, sectors and region, no name or CV), and you say yes or no to each request.</label>' +
      '<button class="btn" type="submit">Save</button><p class="small" id="jbpo" aria-live="polite"></p></form></div>' +
      '<div><h3>Employers asking to see your profile</h3>' + (d.intros.filter(function (i) { return i.status === 'asked'; }).length ? d.intros.filter(function (i) { return i.status === 'asked'; }).map(function (i) {
        return '<div class="jb-row"><p class="mb0"><b>' + esc(i.title) + '</b><br><span class="small mute">' + esc(i.employer) + ' &middot; asked ' + esc(day(i.created)) + '</span></p><p class="mrow"><a class="btn sm ghost" href="/jobs/' + esc(i.job) + '/" target="_blank" rel="noopener">See the role</a><button type="button" class="btn sm" data-iy="' + esc(i.job) + '">Yes, share my profile</button><button type="button" class="btn sm ghost" data-in="' + esc(i.job) + '">No thanks</button></p></div>';
      }).join('') : '<p class="small mute">None waiting.</p>') +
      '<h3>Your applications</h3>' + (d.apps.length ? d.apps.map(function (a) {
        return '<div class="jb-row"><p class="mb0"><a href="/jobs/' + esc(a.job) + '/"><b>' + esc(a.title) + '</b></a><br><span class="small mute">' + esc(a.employer) + ' &middot; sent ' + esc(day(a.created)) +
          (a.withdrawn ? ' &middot; withdrawn' : a.opened ? ' &middot; opened by the employer ' + esc(day(a.opened)) : ' &middot; not opened yet') + '</span></p>' +
          (a.withdrawn ? '' : '<p class="mrow"><button type="button" class="linkbtn small" data-wd="' + esc(a.id) + '">Withdraw</button></p>') + '</div>';
      }).join('') : '<p class="small mute">None yet.</p>') +
      '<h3>Who opened your CV</h3>' + (d.log.length ? '<ul class="jb-log small">' + d.log.map(function (l) { return '<li>' + esc(day(l.ts)) + ' &middot; ' + esc(l.employer || 'An employer') + (l.title ? ' (' + esc(l.title) + ')' : '') + ': ' + esc(WHAT[l.what] || l.what) + '</li>'; }).join('') + '</ul>' : '<p class="small mute">No one yet.</p>') +
      '<h3>Your data</h3><p class="small mute">We keep your job profile and CV for 24 months after you last use them, then delete them. You can delete everything now; employers you already applied to keep their copy.</p><p><button type="button" class="btn sm ghost" id="jbdel">Delete my job profile and CV</button></p></div></div>';
    toggles(P);
    var f = $('#jbcvf'); if (f) f.addEventListener('change', function () { upload(f.files[0], d); });
    var v = $('#jbcvv'); if (v) v.addEventListener('click', function () { openPdf('/jobs/cv/get', {}, v); });
    var x = $('#jbcvx'); if (x) x.addEventListener('click', function () { if (!window.confirm('Remove your CV? Employers you already applied to keep their copy.')) return; call('/jobs/cv/delete').then(profile).catch(function (e) { $('#jbcvo').textContent = e.message; }); });
    $('#jbpf').addEventListener('submit', function (e) {
      e.preventDefault(); var o = $('#jbpo'); o.textContent = 'Saving…';
      call('/jobs/profile/save', { alerts: $('#jp-al').checked, share: $('#jp-sh').checked, profile: { name: $('#jp-name').value, headline: $('#jp-head').value, roles: picked('.jp-roles', P), sectors: picked('.jp-sec', P),
        seniority: $('#jp-sen').value, years: $('#jp-yrs').value, country: $('#jp-cty').value, region: $('#jp-reg').value, regions: picked('.jp-regs', P), work: picked('.jp-work', P), skills: $('#jp-sk').value, summary: $('#jp-sum').value } })
        .then(function () { o.textContent = 'Saved.' + ($('#jp-al').checked ? ' New roles that fit will reach you weekly.' : ''); }).catch(function (err) { o.textContent = err.message; });
    });
    $$('[data-iy],[data-in]').forEach(function (b) { b.addEventListener('click', function () { b.disabled = true; call('/jobs/intro/answer', { job: b.dataset.iy || b.dataset['in'], yes: !!b.dataset.iy }).then(profile).catch(function (e) { b.disabled = false; window.alert(e.message); }); }); });
    $$('[data-wd]').forEach(function (b) { b.addEventListener('click', function () { if (!window.confirm('Withdraw this application? The employer will no longer see it.')) return; call('/jobs/withdraw', { id: b.dataset.wd }).then(profile).catch(function (e) { window.alert(e.message); }); }); });
    $('#jbdel').addEventListener('click', function () { if (!window.confirm('Delete your job profile, CV, alerts and applications from First Tonne? This cannot be undone.')) return; call('/jobs/delete-all').then(profile).catch(function (e) { window.alert(e.message); }); });
  }
  function upload(file, d) {
    var o = $('#jbcvo'); o.innerHTML = '<span class="spin"></span> Uploading' + (d.switches.ai_cv ? ' and reading your CV, about 20 seconds' : '') + '&hellip;';
    readPdf(file).then(function (x) { return call('/jobs/cv/upload', x); }).then(function (r) {
      return call('/jobs/me').then(function (d2) {
        if (r.fields) { var keep = d2.profile || {}; var merged = {}; Object.keys(r.fields).forEach(function (k) { var v = r.fields[k]; merged[k] = (v && (!Array.isArray(v) || v.length)) ? v : keep[k]; }); paint(d2, merged); }
        else { paint(d2); $('#jbcvo').textContent = 'Your CV is saved. Please fill in your details below.'; }
        P.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }).catch(function (e) { o.textContent = e.message; });
  }
  if (P) { profile(); if (location.hash === '#profile') setTimeout(function () { P.scrollIntoView(); }, 60); }

  /* ---------- applying on a role's page ---------- */
  var A = $('#jbapply');
  if (A && sess()) {
    var job = A.dataset.job;
    call('/jobs/apply/prep', { job: job }).then(function (d) {
      if (d.apply === 'link') {
        A.innerHTML = '<a class="btn btn-brief" id="jbext" href="' + esc(d.apply_url) + '" target="_blank" rel="noopener nofollow">Apply on ' + esc(d.to) + '&rsquo;s site</a><p class="small mute">This employer takes applications on its own site.</p>';
        $('#jbext').addEventListener('click', function () { call('/jobs/click', { job: job }).catch(function () {}); });
        return;
      }
      if (d.applied) { A.innerHTML = '<p class="jb-done"><b>You applied on ' + esc(day(d.applied)) + '.</b> ' + esc(d.to) + ' has your CV and note, and will contact you directly if you are shortlisted.</p><p class="small"><a href="/jobs/#profile">Your applications</a></p>'; return; }
      A.innerHTML = '<button type="button" class="btn btn-brief" id="jbgo">Apply</button>';
      $('#jbgo').addEventListener('click', function () { form(d); });
      if (location.hash === '#apply') form(d);
    }).catch(function (e) { if (e.status === 401) { try { localStorage.removeItem('ft-sess'); } catch (x) {} } else A.insertAdjacentHTML('beforeend', '<p class="small mute">' + esc(e.message) + '</p>'); });
  } else if (A) {
    A.innerHTML = '<a class="btn btn-brief" href="/me/?next=' + encodeURIComponent(location.pathname + '#apply') + '">' + (A.dataset.mode === 'link' ? 'Sign in free to apply' : 'Apply') + '</a><p class="small mute">Sign in free (no password) to apply. ' + (A.dataset.mode === 'link' ? '' : 'Upload your CV once and reuse it.') + '</p>';
  }
  function form(d) {
    var p = d.profile || {};
    A.innerHTML = '<div class="jb-apply"><p class="jb-to">Your application goes to<br><b>' + esc(d.to) + '</b>' + (d.hidden ? '<br><span class="small mute">This employer keeps its name off the public page.</span>' : '') + '</p>' +
      '<div id="jbacv">' + (d.cv ? '<p class="small">Your CV on file goes with it. <a href="/jobs/#profile">Change it</a></p>' : (d.uploads ? '<p class="small">Add your CV (PDF, up to 5 MB). You only do this once.</p><p><label class="btn sm jbfile">Choose a PDF<input type="file" accept="application/pdf,.pdf" id="jbaf" hidden></label></p>' : '<p class="small">CV uploads are paused for now, so applying here is paused too. Please try again later.</p>')) + '<p class="small" id="jbafo" aria-live="polite"></p></div>' +
      '<label class="ail" for="jba-n">Your name</label><input id="jba-n" maxlength="80" value="' + esc(p.name || '') + '" autocomplete="name">' +
      '<p class="small mute mb0">The employer also gets your sign-in email, ' + esc(d.email) + ', to contact you.</p>' +
      '<label class="ail" for="jba-note">A short note (optional)</label><textarea id="jba-note" rows="5" maxlength="1500" placeholder="Why this role, and what you bring."></textarea>' +
      (d.ai_note ? '<p><button type="button" class="linkbtn small" id="jbadraft">Draft a note for me</button> <span class="small mute">You can edit or delete it before sending.</span></p>' : '') +
      '<label class="jb-tick"><input type="checkbox" id="jba-ok"> I understand my CV, note, name and email go to ' + esc(d.to) + ', who will contact me directly if I am shortlisted. First Tonne&rsquo;s admin can also see applications, only to run the board. First Tonne plays no part in hiring decisions and charges no fees or commission.</label>' +
      '<button type="button" class="btn btn-brief" id="jbasend">Send my application</button><p class="small" id="jbao" aria-live="polite"></p></div>';
    var af = $('#jbaf'); if (af) af.addEventListener('change', function () {
      var o = $('#jbafo'); o.innerHTML = '<span class="spin"></span> Uploading' + (d.ai_cv ? ' and reading your CV' : '') + '&hellip;';
      readPdf(af.files[0]).then(function (x) { return call('/jobs/cv/upload', x); }).then(function (r) {
        d.cv = true; var f = r.fields || {};
        if (f.name && !$('#jba-n').value) $('#jba-n').value = f.name;
        // Keep what the AI read in the candidate's job profile, with alerts and sharing off; they can check it any time.
        var save = r.fields && !d.profile ? call('/jobs/profile/save', { alerts: false, share: false, profile: f }) : Promise.resolve();
        return save.then(function () { $('#jbacv').innerHTML = '<p class="small"><b>CV added.</b>' + (r.fields ? ' We filled in your job profile from it; you can check it any time in <a href="/jobs/#profile">your job profile</a>.' : '') + '</p>'; });
      }).catch(function (e) { o.textContent = e.message; });
    });
    var dr = $('#jbadraft'); if (dr) dr.addEventListener('click', function () {
      if (!d.cv) { $('#jbao').textContent = 'Add your CV first, so the draft can use it.'; return; }
      dr.disabled = true; dr.textContent = 'Drafting…';
      call('/jobs/apply/note', { job: A.dataset.job }).then(function (r) { $('#jba-note').value = r.note; dr.textContent = 'Draft again'; dr.disabled = false; }).catch(function (e) { dr.remove(); $('#jbao').textContent = e.message; });
    });
    $('#jbasend').addEventListener('click', function () {
      var o = $('#jbao'), b = $('#jbasend');
      if (!d.cv) { o.textContent = 'Please add your CV first.'; return; }
      if (!$('#jba-ok').checked) { o.textContent = 'Please tick the box to confirm.'; return; }
      b.disabled = true; o.innerHTML = '<span class="spin"></span> Sending&hellip;';
      call('/jobs/apply', { job: A.dataset.job, name: $('#jba-n').value, note: $('#jba-note').value, consent: true }).then(function () {
        A.innerHTML = '<p class="jb-done"><b>Sent.</b> ' + esc(d.to) + ' has your CV and note, and will contact you directly if you are shortlisted. You can see when they open it in <a href="/jobs/#profile">your job profile</a>.</p>';
      }).catch(function (e) { b.disabled = false; o.textContent = e.message; });
    });
    A.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
})();
