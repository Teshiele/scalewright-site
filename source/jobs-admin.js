/* Scale-up jobs board: the owner's Jobs tab (/me/#jobs-admin, Tesh 18 Dec 2026). me.js calls
   window.ftJobsAdmin(M, BASE, key) with the admin key kept in this browser.
   Shows: roles waiting for approval, the kill switch and cost controls, what the board costs this month (as incurred),
   board numbers, where views come from, firm feedback, and every role with its applicants and their CVs. */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var kpi = function (n, l) { return '<div class="kpi"><b>' + (n == null ? 0 : n) + '</b><span>' + l + '</span></div>'; };
  var usd = function (n) { return '$' + (Number(n) || 0).toFixed(2); };
  var day = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
  var KIND = { 'jobs-cv': 'Reading CVs (fills in profiles)', 'jobs-check': 'Checking job posts', 'jobs-note': 'Drafting cover notes' };
  var SRC = { google: 'Google', linkedin: 'LinkedIn', site: 'First Tonne pages', search: 'Other search engines', other: 'Other sites', direct: 'Direct or email' };
  var SW = [['on', 'Jobs board on', 'Off pauses everything: no new posts, uploads, applications or alerts. Live pages stay up and say so.'],
    ['uploads', 'CV uploads', 'Off: people fill in their details by hand and apply without a CV.'],
    ['ai_cv', 'AI reads CVs', 'Off: no AI cost for CVs; people fill in their fields by hand.'],
    ['ai_note', 'AI drafts cover notes', 'Off: the "Draft a note for me" button is hidden.'],
    ['ai_check', 'AI checks job posts', 'Off: posts get a simple rules check instead.'],
    ['alerts', 'Job alert emails', 'Off: no weekly alert emails go out.'],
    ['auto_approve', 'Let the AI check put clean posts live', 'Off (as now): every post waits for you. On: a post the AI check finds to be a scale-up role with no flags goes live by itself; anything else still waits for you. Posts are always checked again on our side.']];
  var NUM = [['budget_usd', 'Monthly AI budget for the board, USD', 'Emails you at 50, 80 and 100%. At 100% the AI features switch off until next month; the board keeps working without them.'],
    ['storage_cap_gb', 'CV storage cap, GB', 'New uploads pause at the cap. The first 10 GB are free.'],
    ['cv_reads_day', 'CV reads a day', ''], ['notes_day', 'Cover-note drafts a day', ''],
    ['posts_per_firm', 'Live roles per firm', ''], ['people_views_day', 'Looks at findable people, per firm a day', '']];
  var CSS = '<style id="jbadmcss">.jbadm .sw{display:grid;gap:10px;margin:0 0 12px}.jbadm .sw label{display:flex;gap:10px;align-items:flex-start;border:1px solid #1F2733;border-radius:12px;padding:10px 12px}' +
    '.jbadm .sw input{margin-top:4px}.jbadm .sw b{display:block;color:#EEF2F7}.jbadm .sw span{font-size:13px;color:#9AA4AD}.jbadm .sw .kill{border-color:#FF6B6B}' +
    '.jbadm .nums{display:grid;grid-template-columns:1fr;gap:10px}@media (min-width:700px){.jbadm .nums{grid-template-columns:repeat(3,1fr)}}.jbadm .nums label{font-size:13px;color:#C9D1D9}.jbadm .nums input{width:100%;margin-top:4px}' +
    '.jbadm .nums small{display:block;color:#9AA4AD;margin-top:4px}.jbadm .warn{border:1px solid #FFB547;border-radius:12px;padding:10px 12px;color:#FFD89A;margin:0 0 12px}' +
    '.jbadm .app{border-top:1px solid #1F2733;padding:10px 0}.jbadm .app p{margin:0 0 4px}.jbadm details{border-top:1px solid #1F2733;padding:10px 0}.jbadm summary{cursor:pointer}' +
    '.jbadm .st{font:500 11px/1.4 Plex,ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:#9AA4AD;margin-left:8px}.jbadm .st.live{color:#3DDC97}.jbadm .st.rejected{color:#FF6B6B}</style>';

  window.ftJobsAdmin = function (M, BASE, key) {
    if (!document.getElementById('jbadmcss')) document.head.insertAdjacentHTML('beforeend', CSS);
    var H = { Authorization: 'Bearer ' + key };
    var get = function (p) { return fetch(BASE + p, { headers: H }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j && j.message || 'That did not work.'); return j; }); }); };
    var post = function (p, b) { return fetch(BASE + p, { method: 'POST', headers: { Authorization: H.Authorization, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j && j.message || 'That did not work.'); return j; }); }); };
    function openCv(app, btn) {
      var w = window.open('', '_blank'); btn.disabled = true;
      fetch(BASE + '/admin/jobs/cv', { method: 'POST', headers: { Authorization: H.Authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ app: app }) }).then(function (r) {
        if (!r.ok) return r.json().then(function (j) { throw new Error(j && j.message || 'That CV could not be opened.'); });
        return r.blob();
      }).then(function (b) { var u = URL.createObjectURL(b); if (w) w.location.href = u; else location.href = u; })
        .catch(function (e) { if (w) w.close(); window.alert(e.message); }).then(function () { btn.disabled = false; });
    }
    M.innerHTML = '<p class="small"><span class="spin"></span> Reading the jobs board…</p>';
    get('/admin/jobs').then(function (d) {
      var S = d.settings, n = d.numbers || {}, e = d.estimate || {}, pct = S.budget_usd ? Math.round(100 * e.ai_usd / S.budget_usd) : 0, gb = d.bytes / 1e9;
      var warn = [];
      if (!d.r2) warn.push('CV storage is not connected yet, so uploads are off. It switches on by itself once the private storage bucket exists on your Cloudflare account (R2 needs enabling once in the Cloudflare dashboard).');
      if (!S.on) warn.push('The jobs board is paused.');
      if (pct >= 100) warn.push('The AI budget is used up for this month, so the AI features are off until the 1st.');
      var pending = (d.pending || []).map(function (x) {
        var j = x.job || {}, c = x.check || {};
        return '<div class="row" data-id="' + esc(x.id) + '"><p><b>' + esc(j.title) + '</b> &middot; ' + esc(x.firm) + ' (' + esc(x.ref) + ')' + (j.hide ? ' &middot; name hidden' : '') + '</p>' +
          '<p class="small mute">' + esc([j.city, j.country].filter(Boolean).join(', ')) + ' &middot; ' + esc(j.work) + ' &middot; ' + esc(j.type) + (j.salary ? ' &middot; ' + esc(j.salary) : '') + ' &middot; sent ' + esc(day(x.created)) + ' by ' + esc(x.email || '') + '</p>' +
          (c.scale_up === false ? '<p class="small" style="color:#FFB547">The check says this may not be a scale-up role. ' + esc(c.scope_note || '') + '</p>' : c.scope_note ? '<p class="small mute">' + esc(c.scope_note) + '</p>' : '') +
          ((c.flags || []).length ? '<p class="small" style="color:#FFB547">Flags: ' + esc(c.flags.join(' · ')) + '</p>' : '') +
          '<details><summary class="small">Read the post</summary><p class="small" style="white-space:pre-wrap">' + esc(j.description) + '</p>' + (j.apply === 'link' ? '<p class="small">Applies on: ' + esc(j.apply_url) + '</p>' : '') + '</details>' +
          '<div class="acts"><button class="btn sm" data-k="approve">Approve: live for 30 days</button><input placeholder="Reason, sent to the firm (for reject)" maxlength="400"><button class="btn sm ghost" data-k="reject">Reject</button></div></div>';
      }).join('');
      var cost = (d.cost || []).map(function (r) { return '<tr><td>' + esc(KIND[r.kind] || r.kind) + '</td><td class="n">' + r.runs + '</td><td class="n">' + usd(r.usd) + '</td><td class="n">' + usd(r.runs ? r.usd / r.runs : 0) + '</td></tr>'; }).join('');
      var months = (d.months || []).map(function (r) { return '<tr><td>' + esc(r.mon) + '</td><td class="n">' + r.runs + '</td><td class="n">' + usd(r.usd) + '</td></tr>'; }).join('');
      var srcT = (d.sources || []).reduce(function (a, r) { return a + r.n; }, 0);
      var srcs = (d.sources || []).map(function (r) { return '<tr><td>' + esc(SRC[r.src] || r.src) + '<div class="bar" style="width:' + Math.max(2, Math.round(100 * r.n / (srcT || 1))) + '%"></div></td><td class="n">' + r.n + '</td></tr>'; }).join('');
      var top = (d.top || []).map(function (r) { return '<tr><td><a href="/jobs/' + esc(r.id) + '/" target="_blank" rel="noopener">' + esc(r.title) + '</a><br><span class="small mute">' + esc(r.employer) + '</span><span class="st ' + esc(r.status) + '">' + esc(r.status) + '</span></td><td class="n">' + r.views + '</td><td class="n">' + r.clicks + '</td><td class="n">' + r.apps + '</td></tr>'; }).join('');
      var fb = (d.feedback || []).map(function (r) { return '<li><b>' + esc(r.title) + '</b> &middot; hired: ' + esc(r.hired || 'not said') + (r.rating ? ' &middot; ' + r.rating + '/5' : '') + (r.note ? '<br><span class="small">' + esc(r.note) + '</span>' : '') + '</li>'; }).join('');
      var roles = (d.jobs || []).map(function (r) {
        return '<details data-id="' + esc(r.id) + '"><summary><b>' + esc(r.title) + '</b> &middot; ' + esc(r.firm || r.ref) + '<span class="st ' + esc(r.status) + '">' + esc(r.status) + '</span> <span class="small mute">' + r.apps + ' application' + (r.apps === 1 ? '' : 's') + (r.posted ? ' &middot; posted ' + esc(day(r.posted)) : '') + '</span></summary><div class="in"></div></details>';
      }).join('');
      var none = '<p class="small mute">Nothing here yet.</p>';
      M.innerHTML = '<div class="mins madm jbadm"><p class="small mtabs"><a href="#insights">Beta insights</a><a href="#admin">Admin</a><b>Jobs</b></p>' +
        warn.map(function (w) { return '<p class="warn small">' + esc(w) + '</p>'; }).join('') +
        '<div class="kpis">' + kpi((d.pending || []).length, 'Waiting for you') + kpi(n.live, 'Live roles') + kpi(n.firms, 'Firms that posted') + kpi(n.apps_mon, 'Applications this month') +
        kpi(n.views, 'Role views') + kpi(n.clicks, 'Clicks to firm sites') + kpi(n.profiles, 'Candidate profiles') + kpi(usd(e.total_usd), 'Cost this month') + '</div>' +
        '<h2>Roles waiting for approval</h2><div id="jbq">' + (pending || none) + '</div>' +
        (function (a) { a = a || {}; var p = a.n ? Math.round(100 * a.agree / a.n) : 0;
          return '<h2>How often you agree with the AI check</h2><p class="small mute">The AI check only advises; every post waits for you unless you switch on automatic approval below. This counts your decisions on posts the AI checked.</p>' +
            (a.n ? '<table><tr><td>Agreed with the AI<div class="bar" style="width:' + Math.max(2, p) + '%"></div></td><td class="n">' + a.agree + ' of ' + a.n + ' (' + p + '%)</td></tr>' +
              '<tr><td>AI said clean, you rejected (the risky miss for auto-approval)</td><td class="n">' + a.clean_rejected + '</td></tr>' +
              '<tr><td>AI flagged it, you approved anyway</td><td class="n">' + a.flagged_approved + '</td></tr></table>' +
              '<p class="small mute">' + (a.n >= 30 && a.clean_rejected / a.n <= 0.05 ? 'At this rate, automatic approval of clean posts looks safe to try.' : 'Suggested before switching on automatic approval: at least 30 decisions, and AI-clean posts you rejected at 5% or less.') + '</p>'
              : '<p class="small mute">No decisions on AI-checked posts yet.</p>'); })(d.agree) +
        '<h2>What the board costs this month</h2><p class="small mute">As incurred. AI is calculated from every run (failed runs included); storage and email are estimates from use. Hosting and the database sit inside the $5 Workers plan you already pay.</p>' +
        '<table><tr><th>Item</th><th class="n">This month</th></tr>' +
        '<tr><td>AI (' + pct + '% of the ' + usd(S.budget_usd) + ' budget)<div class="bar" style="width:' + Math.min(100, Math.max(2, pct)) + '%"></div></td><td class="n">' + usd(e.ai_usd) + '</td></tr>' +
        '<tr><td>CV storage: ' + gb.toFixed(2) + ' GB stored (first 10 GB free)</td><td class="n">' + usd(e.storage_usd) + '</td></tr>' +
        '<tr><td>Emails: ' + d.mails + ' sent by the board (share of the email plan)</td><td class="n">' + usd(e.mail_usd) + '</td></tr>' +
        '<tr><td><b>Total</b>' + (e.per_app_usd != null ? '<br><span class="small mute">about ' + usd(e.per_app_usd) + ' per application</span>' : '') + '</td><td class="n"><b>' + usd(e.total_usd) + '</b></td></tr></table>' +
        (cost ? '<table style="margin-top:14px"><tr><th>AI by feature</th><th class="n">Runs</th><th class="n">Cost</th><th class="n">Per run</th></tr>' + cost + '</table>' : '') +
        (months ? '<table style="margin-top:14px"><tr><th>AI by month</th><th class="n">Runs</th><th class="n">Cost</th></tr>' + months + '</table>' : '') +
        '<h2>Kill switch and cost controls</h2><form id="jbset"><div class="sw">' + SW.map(function (w) {
          return '<label' + (w[0] === 'on' ? ' class="kill"' : '') + '><input type="checkbox" data-s="' + w[0] + '"' + (S[w[0]] ? ' checked' : '') + '><div><b>' + w[1] + '</b><span>' + w[2] + '</span></div></label>'; }).join('') + '</div>' +
        '<div class="nums">' + NUM.map(function (w) { return '<label>' + w[1] + '<input type="number" min="0" step="any" data-n="' + w[0] + '" value="' + esc(S[w[0]]) + '">' + (w[2] ? '<small>' + w[2] + '</small>' : '') + '</label>'; }).join('') + '</div>' +
        '<p class="acts"><button class="btn sm" type="submit">Save the controls</button> <span class="small" id="jbseto" aria-live="polite"></span></p></form>' +
        '<h2>Board numbers</h2><table>' + [
          ['Roles ever posted', n.posted], ['Firms that posted', n.firms], ['Claimed profiles', n.claimed], ['Firms that posted within 30 days of claiming', n.claimed_then_posted],
          ['Applications, all time', n.apps], ['Candidate profiles', n.profiles], ['With job alerts on', n.alerts], ['Findable by employers', n.share], ['CVs stored', n.cvs],
          ['Employer requests to see a profile', n.intros], ['Said yes', n.intros_yes], ['Firms that gave feedback', n.feedback], ['Hired from a post', n.hired], ['Average rating', n.rating == null ? '–' : n.rating + ' / 5']
        ].map(function (r) { return '<tr><td>' + r[0] + '</td><td class="n">' + (r[1] == null ? 0 : r[1]) + '</td></tr>'; }).join('') + '</table>' +
        '<h2>Where role views come from</h2><p class="small mute">Last 30 days.</p>' + (srcs ? '<table>' + srcs + '</table>' : none) +
        '<h2>Most viewed roles</h2>' + (top ? '<table><tr><th>Role</th><th class="n">Views</th><th class="n">Clicks</th><th class="n">Applied</th></tr>' + top + '</table>' : none) +
        '<h2>Firm feedback</h2>' + (fb ? '<ul class="ql">' + fb + '</ul>' : none) +
        '<h2>All roles and their applicants</h2><p class="small mute">Open a role to see who applied and read their CVs. Candidates are told First Tonne&rsquo;s admin can see applications, only to run the board.</p>' + (roles || none) + '</div>';

      $$('#jbq .row').forEach(function (row) { $$('button', row).forEach(function (b) { b.addEventListener('click', function () {
        var k = b.dataset.k, why = $('input', row).value.trim();
        if (k === 'reject' && !why && !window.confirm('Reject without a reason? The firm gets a general one.')) return;
        b.disabled = true;
        post('/admin/jobs/act', { kind: k, id: row.dataset.id, reason: why }).then(function () { row.innerHTML = '<p class="small">' + (k === 'approve' ? 'Live. The firm has been emailed.' : 'Rejected. The firm has been emailed.') + '</p>'; })
          .catch(function (err) { b.disabled = false; window.alert(err.message); });
      }); }); });
      $('#jbset').addEventListener('submit', function (ev) {
        ev.preventDefault(); var s = {};
        $$('[data-s]', this).forEach(function (i) { s[i.dataset.s] = i.checked; });
        $$('[data-n]', this).forEach(function (i) { s[i.dataset.n] = Number(i.value); });
        if (!s.on && S.on && !window.confirm('Pause the whole jobs board?')) return;
        $('#jbseto').textContent = 'Saving…';
        post('/admin/jobs/act', { kind: 'settings', settings: s }).then(function () { $('#jbseto').textContent = 'Saved. It applies at once.'; S = s; }).catch(function (err) { $('#jbseto').textContent = err.message; });
      });
      $$('details[data-id]', M).forEach(function (dt) { dt.addEventListener('toggle', function () {
        if (!dt.open || dt.dataset.done) return; dt.dataset.done = '1';
        var box = $('.in', dt); box.innerHTML = '<p class="small mute">Loading…</p>';
        post('/admin/jobs/apps', { id: dt.dataset.id }).then(function (r) {
          box.innerHTML = '<p class="small"><a href="/jobs/' + esc(r.job.id) + '/" target="_blank" rel="noopener">Open the public page</a></p>' + (r.apps.length ? r.apps.map(function (a) {
            return '<div class="app"><p><b>' + esc(a.name) + '</b> <a class="small" href="mailto:' + esc(a.email) + '">' + esc(a.email) + '</a> <span class="st">' + esc(a.gone ? 'deleted' : a.status) + '</span></p>' +
              '<p class="small mute">' + esc(a.headline) + (a.headline ? ' &middot; ' : '') + 'applied ' + esc(day(a.created)) + (a.opened ? ' &middot; firm opened the CV ' + esc(day(a.opened)) : ' &middot; firm has not opened it yet') + '</p>' +
              (a.note ? '<p class="small" style="white-space:pre-wrap">' + esc(a.note) + '</p>' : '') +
              (a.cv ? '<p><button class="btn sm ghost" data-app="' + esc(a.id) + '">Open CV</button></p>' : '') + '</div>';
          }).join('') : '<p class="small mute">No applications.</p>');
          $$('[data-app]', box).forEach(function (b) { b.addEventListener('click', function () { openCv(b.dataset.app, b); }); });
        }).catch(function (err) { box.innerHTML = '<p class="small">' + esc(err.message) + '</p>'; });
      }); });
    }).catch(function (err) { M.innerHTML = '<p class="small">' + esc(err.message) + '</p>'; });
  };
})();
