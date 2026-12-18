/* Scale-up jobs board, firm side: the Jobs section of the firm portal (/makers/#firm). makers.js calls
   window.ftJobsFirm(el) once the portal is drawn. Only claimed, verified firms reach it. */
(function () {
  var cfg = document.getElementById('ftacc'); if (!cfg) return;
  var BASE = cfg.dataset.api;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var sess = function () { try { return localStorage.getItem('ft-sess') || ''; } catch (e) { return ''; } };
  function call(path, body) {
    return fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sess() }, body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) { var e = new Error(j && j.message || 'That did not work. Please try again.'); e.status = r.status; throw e; } return j; });
    });
  }
  function openPdf(path, body, btn) {
    var w = window.open('', '_blank'); if (btn) btn.disabled = true;
    return fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sess() }, body: JSON.stringify(body || {}) }).then(function (r) {
      if (!r.ok) return r.json().then(function (j) { throw new Error(j && j.message || 'That CV could not be opened.'); });
      return r.blob();
    }).then(function (b) { var u = URL.createObjectURL(b); if (w) w.location.href = u; else location.href = u; })
      .catch(function (e) { if (w) w.close(); window.alert(e.message); }).then(function () { if (btn) btn.disabled = false; });
  }
  var day = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
  var options = function (o, v, any) { return (any ? '<option value="">' + any + '</option>' : '') + Object.keys(o).map(function (k) { return '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + '>' + esc(o[k]) + '</option>'; }).join(''); };
  var ST = { live: 'Live', pending: 'Waiting for a quick check', rejected: 'Needs a change', closed: 'Closed' };
  var EL = null, D = null;

  function load() {
    EL.innerHTML = '<h2 class="side-h">Your roles on the jobs board</h2><p class="small mute">Loading&hellip;</p>';
    call('/jobs/firm/list').then(function (d) { D = d; paint(); }).catch(function (e) { EL.innerHTML = '<h2 class="side-h">Your roles on the jobs board</h2><p class="small mute">' + esc(e.message) + '</p>'; });
  }
  function paint() {
    var d = D;
    if (!d.firms.length) { EL.innerHTML = ''; return; }
    EL.innerHTML = '<h2 class="side-h">Your roles on the jobs board</h2>' +
      '<p class="small">Post scale-up roles on the <a href="/jobs/">public jobs board</a>. Free during the beta, and First Tonne takes no commission. A role goes live after a quick check and stays up for 30 days. At the end we ask two optional questions about how it went.</p>' +
      (d.on ? '' : '<p class="jb-note small">The jobs board is paused for now. Your roles and applications are safe.</p>') +
      '<div class="jbp">' + (d.jobs.length ? d.jobs.map(row).join('') : '<p class="small mute">No roles yet.</p>') + '</div>' +
      (d.on ? '<p><button type="button" class="btn sm" id="jbpnew">Post a role</button></p><div id="jbpform"></div>' : '');
    var nb = $('#jbpnew'); if (nb) nb.addEventListener('click', function () { nb.hidden = true; form(null); });
    $$('[data-act]', EL).forEach(function (b) { b.addEventListener('click', function () { act(b.dataset.act, b.dataset.id, b); }); });
    $$('details[data-apps]', EL).forEach(function (dt) { dt.addEventListener('toggle', function () { if (dt.open) apps(dt.dataset.apps, $('.jbp-in', dt)); }); });
    $$('details[data-people]', EL).forEach(function (dt) { dt.addEventListener('toggle', function () { if (dt.open) people(dt.dataset.people, $('.jbp-in', dt)); }); });
    $$('form[data-fb]', EL).forEach(function (f) { f.addEventListener('submit', function (e) { e.preventDefault();
      call('/jobs/firm/feedback', { id: f.dataset.fb, hired: (($('input[name=h]:checked', f) || {}).value) || '', rating: (($('input[name=r]:checked', f) || {}).value) || 0, note: $('textarea', f).value })
        .then(function () { f.innerHTML = '<p class="small"><b>Thank you.</b> It helps us decide what to build next.</p>'; }).catch(function (err) { $('.o', f).textContent = err.message; }); }); });
  }
  function row(x) {
    var j = x.job || {}, soon = x.status === 'live' && x.expires && Date.parse(x.expires) - Date.now() < 5 * 864e5;
    var renew = soon || (x.status === 'closed' && x.posted);
    return '<div class="jbp-r"><p class="jbp-h"><b>' + esc(j.title) + '</b><span class="jbp-st ' + esc(x.status) + '">' + esc(ST[x.status] || x.status) + '</span>' + (j.hide ? '<span class="small mute">name hidden</span>' : '') + '</p>' +
      '<p class="small mute mb0">' + (x.status === 'live' ? 'Live until ' + esc(day(x.expires)) + ' &middot; <a href="/jobs/' + esc(x.id) + '/" target="_blank" rel="noopener">see it</a> &middot; ' : x.posted ? 'First live ' + esc(day(x.posted)) + ' &middot; ' : 'Sent ' + esc(day(x.created)) + ' &middot; ') +
      x.views + ' view' + (x.views === 1 ? '' : 's') + (j.apply === 'link' ? ' &middot; ' + x.clicks + ' clicks to your site' : ' &middot; ' + x.apps + ' application' + (x.apps === 1 ? '' : 's') + (x.fresh ? ' (' + x.fresh + ' new)' : '')) + '</p>' +
      (x.status === 'rejected' && x.note ? '<p class="jb-note small">' + esc(x.note) + '</p>' : '') +
      (j.apply !== 'link' && x.posted ? '<details data-apps="' + esc(x.id) + '"><summary>Applications</summary><div class="jbp-in"></div></details>' : '') +
      (x.status === 'live' ? '<details data-people="' + esc(x.id) + '"><summary>People open to roles like this</summary><div class="jbp-in"></div></details>' : '') +
      (x.status === 'closed' && x.posted && !x.feedback ? fbForm(x) : '') +
      '<p class="mrow">' + (D.on && ['pending', 'rejected', 'live'].indexOf(x.status) >= 0 ? '<button type="button" class="linkbtn small" data-act="edit" data-id="' + esc(x.id) + '">Edit</button>' : '') +
      (D.on && renew ? '<button type="button" class="linkbtn small" data-act="renew" data-id="' + esc(x.id) + '">Renew for 30 days</button>' : '') +
      (['pending', 'live'].indexOf(x.status) >= 0 ? '<button type="button" class="linkbtn small" data-act="close" data-id="' + esc(x.id) + '">Close it now</button>' : '') + '</p></div>';
  }
  function fbForm(x) {
    return '<form class="jbchk aform" data-fb="' + esc(x.id) + '"><p class="mb0"><b>How did it go?</b> <span class="small mute">Optional, two taps.</span></p>' +
      '<p class="small mb0">Did you hire someone from this post?</p><p class="mrow small">' + [['yes', 'Yes'], ['no', 'No'], ['not-yet', 'Not yet']].map(function (h) { return '<label><input type="radio" name="h" value="' + h[0] + '"> ' + h[1] + '</label>'; }).join(' ') + '</p>' +
      '<p class="small mb0">How useful was it, 1 to 5?</p><p class="mrow small">' + [1, 2, 3, 4, 5].map(function (n) { return '<label><input type="radio" name="r" value="' + n + '"> ' + n + '</label>'; }).join(' ') + '</p>' +
      '<textarea rows="2" maxlength="1000" placeholder="Anything we should change? (optional)"></textarea><button class="btn sm" type="submit">Send</button> <span class="small o"></span></form>';
  }
  function act(k, id, b) {
    if (k === 'edit') { var x = D.jobs.filter(function (y) { return y.id === id; })[0]; var nb = $('#jbpnew'); if (nb) nb.hidden = true; form(x); return; }
    if (k === 'close' && !window.confirm('Close this role now? It comes off the board, and applications stay in your portal for six months.')) return;
    b.disabled = true;
    call('/jobs/firm/' + k, { id: id }).then(load).catch(function (e) { b.disabled = false; window.alert(e.message); });
  }

  function form(x) {
    var O = D.options, j = (x && x.job) || {}, box = $('#jbpform');
    box.innerHTML = '<form class="jbchk aform jbpf" id="jbpf"><h3 class="mb0">' + (x ? 'Edit the role' : 'Post a role') + '</h3>' +
      (D.firms.length > 1 ? '<label class="ail" for="jf-ref">For</label><select id="jf-ref">' + D.firms.map(function (f) { return '<option value="' + esc(f.ref) + '"' + (x && x.ref === f.ref ? ' selected' : '') + '>' + esc(f.name) + '</option>'; }).join('') + '</select>' : '') +
      '<label class="ail" for="jf-t">Job title</label><input id="jf-t" maxlength="120" value="' + esc(j.title || '') + '" placeholder="e.g. Senior process engineer, fermentation scale-up">' +
      '<div class="jb-2"><div><label class="ail" for="jf-role">Type of role</label><select id="jf-role">' + options(O.roles, j.role, 'Choose') + '</select></div>' +
      '<div><label class="ail" for="jf-sen">Level</label><select id="jf-sen">' + options(O.seniority, j.seniority, 'Choose') + '</select></div></div>' +
      '<p class="ail">Sectors (up to 3)</p><div class="aroles jf-sec">' + Object.keys(O.sectors).map(function (k) { return '<button type="button" class="arole" data-k="' + k + '" aria-pressed="' + ((j.sectors || []).indexOf(k) >= 0) + '">' + esc(O.sectors[k]) + '</button>'; }).join('') + '</div>' +
      '<div class="jb-2"><div><label class="ail" for="jf-type">Contract</label><select id="jf-type">' + options(O.type, j.type || 'full-time') + '</select></div>' +
      '<div><label class="ail" for="jf-work">Where</label><select id="jf-work">' + options(O.work, j.work || 'onsite') + '</select></div></div>' +
      '<div class="jb-2"><div><label class="ail" for="jf-city">City</label><input id="jf-city" maxlength="80" value="' + esc(j.city || '') + '"></div>' +
      '<div><label class="ail" for="jf-cty">Country</label><input id="jf-cty" maxlength="60" value="' + esc(j.country || '') + '"></div></div>' +
      '<label class="ail" for="jf-reg">Region</label><select id="jf-reg"><option value="">Choose</option>' + O.regions.map(function (r) { return '<option' + (r === j.region ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select>' +
      '<label class="ail" for="jf-pay">Salary range (optional)</label><input id="jf-pay" maxlength="80" value="' + esc(j.salary || '') + '" placeholder="e.g. EUR 75,000 to 90,000"><p class="small mute">Optional, but roles with a range get more applications and rank higher in Google&rsquo;s job search.</p>' +
      '<label class="ail" for="jf-d">About the role</label><textarea id="jf-d" rows="10" maxlength="6000" placeholder="What the person will do, the scale of the work (lab, pilot, first plant), the team, and what you need from them. Start a line with - for a bullet.">' + esc(j.description || '') + '</textarea>' +
      '<label class="ail" for="jf-sum">Two-line summary shown first (optional)</label><textarea id="jf-sum" rows="2" maxlength="300">' + esc(j.summary || '') + '</textarea>' +
      '<p class="ail">How people apply</p><p class="small"><label><input type="radio" name="jf-ap" value="here"' + (j.apply !== 'link' ? ' checked' : '') + '> Through First Tonne: CVs and notes arrive in this portal</label><br>' +
      '<label><input type="radio" name="jf-ap" value="link"' + (j.apply === 'link' ? ' checked' : '') + '> On our own careers page</label></p>' +
      '<input id="jf-url" maxlength="400" placeholder="https://… (your careers page for this role)" value="' + esc(j.apply_url || '') + '"' + (j.apply === 'link' ? '' : ' hidden') + '>' +
      '<label class="jb-tick"><input type="checkbox" id="jf-hide"' + (j.hide ? ' checked' : '') + '> Hide our name on the public page. It then reads, for example, &ldquo;A battery company in Germany&rdquo;. Candidates see your name before they send an application.</label>' +
      '<div id="jfchk"></div>' +
      '<label class="jb-tick"><input type="checkbox" id="jf-ok"> We will use applications only for this role, keep them private and delete them once hiring ends. We will not ask candidates for any fee, and the role is real and lawful. We understand posting is free during the beta and First Tonne takes no commission.</label>' +
      '<p class="mrow"><button type="button" class="btn sm ghost" id="jfcheck">Check my post</button><button type="submit" class="btn sm">' + (x && x.status === 'live' ? 'Save changes' : 'Send it') + '</button><button type="button" class="linkbtn small" id="jfx">Cancel</button></p><p class="small" id="jfo" aria-live="polite"></p></form>';
    $$('.jf-sec .arole', box).forEach(function (b) { b.addEventListener('click', function () {
      var on = b.getAttribute('aria-pressed') === 'true';
      if (!on && $$('.jf-sec .arole[aria-pressed="true"]', box).length >= 3) return;
      b.setAttribute('aria-pressed', on ? 'false' : 'true'); }); });
    $$('input[name=jf-ap]', box).forEach(function (r) { r.addEventListener('change', function () { $('#jf-url').hidden = r.value !== 'link' || !r.checked; }); });
    $('#jfx').addEventListener('click', function () { box.innerHTML = ''; var nb = $('#jbpnew'); if (nb) nb.hidden = false; });
    var chk = null;
    var job = function () { return { title: $('#jf-t').value, role: $('#jf-role').value, seniority: $('#jf-sen').value, sectors: $$('.jf-sec .arole[aria-pressed="true"]', box).map(function (b) { return b.dataset.k; }),
      type: $('#jf-type').value, work: $('#jf-work').value, city: $('#jf-city').value, country: $('#jf-cty').value, region: $('#jf-reg').value, salary: $('#jf-pay').value,
      description: $('#jf-d').value, summary: $('#jf-sum').value, apply: ($('input[name=jf-ap]:checked', box) || {}).value, apply_url: $('#jf-url').value, hide: $('#jf-hide').checked }; };
    $('#jfcheck').addEventListener('click', function () {
      var b = $('#jfcheck'), out = $('#jfchk'); b.disabled = true; out.innerHTML = '<p class="small"><span class="spin"></span> Checking&hellip;</p>';
      call('/jobs/firm/check', { job: job() }).then(function (r) {
        chk = r.check; b.disabled = false;
        var c = r.check, warn = (c.flags || []).length || c.scale_up === false;
        out.innerHTML = '<div class="jbchk' + (warn ? ' warn' : '') + '"><p class="mb0"><b>' + (c.by === 'ai' ? (c.scale_up === false ? 'This may not read as a scale-up role.' : 'Looks like a scale-up role.') : 'Quick check') + '</b> ' + esc(c.scope_note || '') + '</p>' +
          ((c.flags || []).length ? '<p class="small mb0">Please look at:</p><ul class="small">' + c.flags.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
          ((c.missing || []).length ? '<p class="small mb0">Candidates would also like to know:</p><ul class="small">' + c.missing.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
          (c.summary && !$('#jf-sum').value ? '<p class="small mb0">Suggested summary: &ldquo;' + esc(c.summary) + '&rdquo; <button type="button" class="linkbtn small" id="jfuse">Use it</button></p>' : '') + '</div>';
        var u = $('#jfuse'); if (u) u.addEventListener('click', function () { $('#jf-sum').value = c.summary; u.remove(); });
      }).catch(function (e) { b.disabled = false; out.innerHTML = '<p class="small">' + esc(e.message) + '</p>'; });
    });
    $('#jbpf').addEventListener('submit', function (e) {
      e.preventDefault(); var o = $('#jfo');
      if (!$('#jf-ok').checked) { o.textContent = 'Please tick the box to agree how you will use applications.'; return; }
      o.innerHTML = '<span class="spin"></span> Sending&hellip;';
      call('/jobs/firm/save', { id: x ? x.id : undefined, ref: $('#jf-ref') ? $('#jf-ref').value : D.firms[0].ref, job: job(), check: chk, terms: true }).then(function (r) {
        box.innerHTML = '<p class="jb-done small">' + (r.status === 'live' ? '<b>Saved. It is live.</b>' : '<b>Sent.</b> We check every role before it goes live, usually within a working day, and email you when it does.') + '</p>';
        setTimeout(load, 1500);
      }).catch(function (err) { o.textContent = err.message; });
    });
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function apps(id, el) {
    el.innerHTML = '<p class="small mute">Loading&hellip;</p>';
    call('/jobs/firm/apps', { id: id }).then(function (r) {
      if (!r.apps.length) { el.innerHTML = '<p class="small mute">No applications yet.</p>'; return; }
      el.innerHTML = '<p class="small mute">Listed newest first, as they arrived. Please contact the people you shortlist directly, and delete their details once hiring ends.</p>' + r.apps.map(function (a) {
        return '<div class="jba ' + esc(a.status) + '" data-app="' + esc(a.id) + '"><p class="mb0"><b>' + esc(a.name) + '</b> <a class="small" href="mailto:' + esc(a.email) + '">' + esc(a.email) + '</a></p>' +
          '<p class="small mute mb0">' + esc([a.headline, a.years ? a.years + ' years' : '', a.country].filter(Boolean).join(' · ')) + (a.headline || a.years || a.country ? ' &middot; ' : '') + 'sent ' + esc(day(a.created)) + (a.opened ? '' : ' &middot; <b>new</b>') + '</p>' +
          (a.note ? '<p class="small">' + esc(a.note).replace(/\n/g, '<br>') + '</p>' : '') +
          '<p class="mrow">' + (a.cv ? '<button type="button" class="btn sm ghost" data-cv="1">Open CV</button>' : '') +
          ['new', 'shortlisted', 'declined'].map(function (s) { return '<button type="button" class="linkbtn small" data-st="' + s + '"' + (a.status === s ? ' aria-pressed="true" style="font-weight:700"' : '') + '>' + { new: 'New', shortlisted: 'Shortlisted', declined: 'Not taking forward' }[s] + '</button>'; }).join('') + '</p></div>';
      }).join('');
      $$('.jba', el).forEach(function (row) {
        var cv = $('[data-cv]', row); if (cv) cv.addEventListener('click', function () { openPdf('/jobs/firm/cv', { app: row.dataset.app }, cv); });
        $$('[data-st]', row).forEach(function (b) { b.addEventListener('click', function () { call('/jobs/firm/mark', { app: row.dataset.app, status: b.dataset.st }).then(function () { apps(id, el); }).catch(function (e) { window.alert(e.message); }); }); });
      });
    }).catch(function (e) { el.innerHTML = '<p class="small">' + esc(e.message) + '</p>'; });
  }
  function people(id, el) {
    el.innerHTML = '<p class="small mute">Loading&hellip;</p>';
    Promise.all([call('/jobs/firm/people', { id: id }).catch(function (e) { return { people: [], err: e.message }; }), call('/jobs/firm/intros', { id: id })]).then(function (r) {
      var P = r[0].people, Y = r[1].people, err = r[0].err;
      el.innerHTML = '<p class="small mute">Only people who chose to be findable, shown without names. Ask to see a profile; if they say yes, you get their name, email and CV here.</p>' +
        (Y.length ? '<p class="small mb0"><b>Said yes</b></p>' + Y.map(function (y) { return '<div class="jba shortlisted" data-h="' + esc(y.handle) + '"><p class="mb0"><b>' + esc(y.name || y.handle) + '</b> <a class="small" href="mailto:' + esc(y.email) + '">' + esc(y.email) + '</a></p><p class="small mute mb0">' + esc(y.headline) + '</p>' + (y.cv ? '<p class="mrow"><button type="button" class="btn sm ghost" data-icv="1">Open CV</button></p>' : '') + '</div>'; }).join('') : '') +
        (P.length ? P.map(function (p) {
          return '<div class="jba" data-h="' + esc(p.handle) + '"><p class="mb0"><b>' + esc(p.headline || 'Candidate ' + p.handle) + '</b></p><p class="small mute mb0">' + esc([p.seniority, p.years ? p.years + ' years' : '', p.region].filter(Boolean).join(' · ')) + '</p>' +
            '<p class="small mb0">' + esc(p.roles.concat(p.sectors).join(', ')) + (p.skills.length ? '<br>' + esc(p.skills.join(', ')) : '') + '</p>' +
            '<p class="mrow">' + (p.intro === 'asked' ? '<span class="small mute">Asked, waiting for their answer</span>' : p.intro === 'no' ? '<span class="small mute">They said no thanks</span>' : p.intro === 'yes' ? '' : '<button type="button" class="btn sm ghost" data-ask="1">Ask to see their profile</button>') + '</p></div>';
        }).join('') : '<p class="small mute">' + esc(err || 'No one who chose to be findable fits this role yet.') + '</p>');
      $$('[data-ask]', el).forEach(function (b) { b.addEventListener('click', function () { b.disabled = true; call('/jobs/firm/intro', { id: id, handle: b.closest('.jba').dataset.h }).then(function () { b.outerHTML = '<span class="small mute">Asked. We emailed them.</span>'; }).catch(function (e) { b.disabled = false; window.alert(e.message); }); }); });
      $$('[data-icv]', el).forEach(function (b) { b.addEventListener('click', function () { openPdf('/jobs/firm/intro-cv', { id: id, handle: b.closest('.jba').dataset.h }, b); }); });
    }).catch(function (e) { el.innerHTML = '<p class="small">' + esc(e.message) + '</p>'; });
  }
  window.ftJobsFirm = function (el) { if (!el || !sess()) return; EL = el; load(); };
})();
