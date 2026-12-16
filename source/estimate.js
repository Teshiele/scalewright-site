// /estimate/: score a cost estimate and its schedule against the published guides.
// Everything runs here in the browser. Nothing you type is sent anywhere.
import { estimateScore } from '/assets/js/calc.js?v=__V__';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const root = document.getElementById('escore');
if (root) {
  const Q = [
    ['Is the estimate complete?', [
      ['wbs_complete', 'A work breakdown structure covers every cost, including owner costs, land, permits and spares'],
      ['startup_costs_included', 'Pre-start-up staff, first fills, spares and initial inventory are in the estimate'],
      ['rampup_funded_slow_case', 'Operating losses through a slow ramp are funded, not just construction'],
    ]],
    ['Can someone else follow it?', [
      ['basis_documented', 'There is a written basis of estimate: assumptions, sources and method, line by line'],
      ['updated_recently', 'It has been updated since the last significant design change'],
    ]],
    ['Is it accurate?', [
      ['benchmarked', 'It has been compared with the actual costs of similar completed projects'],
      ['class_consistent', 'The estimate class matches the design maturity actually reached'],
    ]],
    ['Is it credible?', [
      ['risk_analysis', 'There is a quantified cost risk and uncertainty analysis'],
      ['independent_review', 'It has been reviewed by people the project does not employ'],
    ]],
    ['The schedule', [
      ['schedule_logic_linked', 'The schedule is logic-linked, not a list of dates'],
      ['schedule_resource_loaded', 'Resources are assigned to activities'],
      ['critical_path_identified', 'There is a valid critical path from start to finish'],
      ['schedule_risk_analysis', 'A schedule risk analysis has been run'],
    ]],
  ];
  const STATUS = [['new_concept', 'New concept, limited data'], ['bench', 'Bench-scale data'], ['pilot', 'Small pilot plant data'],
    ['modules', 'Full-sized modules have been operated'], ['commercial', 'Used commercially']];

  root.innerHTML = '<form id="ef">' + Q.map(function (g) {
    return '<fieldset class="efs"><legend>' + esc(g[0]) + '</legend>' + g[1].map(function (q) {
      return '<label class="cf cb"><input type="checkbox" name="' + q[0] + '"> <span>' + esc(q[1]) + '</span></label>';
    }).join('') + '</fieldset>';
  }).join('') +
    '<fieldset class="efs"><legend>The numbers, if you have them</legend>' +
    '<label class="cf"><span>How proven is the process?</span><select name="technology_status"><option value="">Not sure</option>' +
    STATUS.map(function (s) { return '<option value="' + s[0] + '">' + esc(s[1]) + '</option>'; }).join('') + '</select></label>' +
    '<label class="cf"><span>Process contingency carried, % of the process capital <i class="mute">(optional)</i></span><input type="number" step="any" name="process_contingency_pct"></label>' +
    '<label class="cf"><span>Project contingency carried, % <i class="mute">(optional)</i></span><input type="number" step="any" name="project_contingency_pct"></label>' +
    '<label class="cf"><span>AACE estimate class claimed, 1 to 5 <i class="mute">(optional)</i></span><input type="number" step="1" min="1" max="5" name="estimate_class"></label>' +
    '<label class="cf"><span>Level of project definition reached, % complete <i class="mute">(optional)</i></span><input type="number" step="any" name="design_definition_pct"></label>' +
    '</fieldset><button class="btn" type="submit">Score it</button></form><div id="eout" aria-live="polite"></div>';

  const bar = function (c, name) {
    var pct = Math.round((c.score / c.of) * 100);
    return '<div class="acr"><span class="acl">' + esc(name) + '</span><span class="act"><span class="acf" style="width:' + pct + '%"></span></span>' +
      '<span class="acv">' + c.score + '/' + c.of + '</span></div>';
  };

  document.getElementById('ef').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, inp = {};
    f.querySelectorAll('input[type=checkbox]').forEach(function (el) { inp[el.name] = el.checked; });
    var st = f.elements.technology_status.value; if (st) inp.technology_status = st;
    ['process_contingency_pct', 'project_contingency_pct', 'estimate_class', 'design_definition_pct'].forEach(function (k) {
      if (f.elements[k].value !== '') inp[k] = Number(f.elements[k].value);
    });
    var out = document.getElementById('eout'), w;
    try { w = estimateScore(inp); } catch (err) { out.innerHTML = '<p class="small">' + esc(err.message) + '</p>'; return; }
    var R = w.results, C = R.characteristics;
    var cont = '';
    if (R.process_contingency) {
      cont += '<p class="' + (R.process_contingency.below_published_range ? 'swarn' : 'small') + '">Process contingency: you carry <b>' +
        R.process_contingency.carried_pct + '%</b>; the published range for ' + esc(R.process_contingency.technology_status) + ' is <b>' +
        esc(R.process_contingency.published_range_pct) + '%</b> of the associated process capital.' +
        (R.process_contingency.below_published_range ? ' That is below the published range.' : '') + '</p>';
    }
    if (R.project_contingency) {
      cont += '<p class="' + (R.project_contingency.below_published_range ? 'swarn' : 'small') + '">Project contingency: you carry <b>' +
        R.project_contingency.carried_pct + '%</b> against a published <b>15 to 30%</b> for a budget-type estimate.' + '</p>';
    }
    if (R.estimate_class) {
      cont += '<p class="small">' + esc(R.estimate_class.claimed) + ' is published with a definition level of ' + esc(R.estimate_class.published_definition_pct) +
        '% and an expected accuracy of ' + esc(R.estimate_class.published_accuracy_pct) + '%. You reported ' + R.estimate_class.definition_reported_pct + '%' +
        (R.estimate_class.definition_outside_published_range ? ', which is outside that range.' : '.') + '</p>';
    }
    out.innerHTML = '<div class="ablk escard"><p class="kk">Your score</p>' +
      '<p class="ebig">' + esc(R.score) + '<span class="mute"> &middot; ' + R.score_pct + '%</span></p>' +
      '<div class="acw">' + bar(C.comprehensive, 'Comprehensive') + bar(C.well_documented, 'Well documented') + bar(C.accurate, 'Accurate') +
      bar(C.credible, 'Credible') + bar(C.schedule_practices, 'Schedule') + '</div>' + cont + '</div>' +
      (R.gaps.length ? '<div class="ablk"><p class="kk">What is missing, and what it costs you</p><ol class="sgaps">' + R.gaps.map(function (g) {
        return '<li><b>' + esc(g.gap) + '</b> <span class="srate">' + esc(g.characteristic) + '</span><br><span class="sins">' + esc(g.why) + '</span><br><span class="sins2">Fix: ' + esc(g.fix) + '</span></li>';
      }).join('') + '</ol></div>' : '<div class="ablk"><p class="kk">Nothing missing on this list</p><p class="small">That is the published checklist, not a guarantee. The numbers themselves still have to be right.</p></div>') +
      '<p class="small mute">' + w.notes.map(esc).join(' ') + ' Method: <a href="' + esc(w.source.url) + '" rel="noopener">' + esc(w.source.label) + '</a>.</p>' +
      (window.FTASK ? '<p><button class="btn sm" type="button" id="eask">Get a written read on this</button></p>' : '');
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var b = document.getElementById('eask');
    if (b) b.addEventListener('click', function () {
      var q = 'I scored my cost estimate against the published checklist and got ' + R.score + '. The gaps are: ' +
        R.gaps.slice(0, 6).map(function (g) { return g.gap.toLowerCase(); }).join('; ') + '. ' +
        (R.process_contingency ? 'I carry ' + R.process_contingency.carried_pct + '% process contingency on a ' + R.process_contingency.technology_status + ' process. ' : '') +
        'What should I fix first, and what does the case library say happens to projects that go to sanction like this?';
      try { sessionStorage.setItem('ft-ask', q); } catch (err) { /* private mode */ }
      location.href = '/ask/';
    });
  });
}
