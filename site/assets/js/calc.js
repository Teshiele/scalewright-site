// First Tonne calculators. Pure functions, shared by the scale-up assistant (worker/) and the /calc/ page.
// Every calculator returns { title, inputs, results, notes, source } so the working can be shown in full.
// Formulas are published ones, cited in `source`; nothing here is fitted to our own cases.

const r = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const num = (v, name, lo = -Infinity, hi = Infinity) => {
  const x = Number(v);
  if (!Number.isFinite(x)) throw new Error(`${name} must be a number`);
  if (x < lo || x > hi) throw new Error(`${name} must be between ${lo} and ${hi}`);
  return x;
};

const RAND_SRC = {
  label: 'RAND R-2569 (Merrow, Phillips and Myers, 1981), equations as reproduced in NREL/TP-6A2-46588 (2010)',
  url: 'https://www.rand.org/pubs/reports/R2569.html',
};

// 1. RAND pioneer plant cost growth: ratio of estimated to actual cost.
export function pioneerCostGrowth(p) {
  const pctnew = num(p.pct_new_equipment, 'pct_new_equipment', 0, 100);
  const imp = num(p.impurities_rating, 'impurities_rating', 0, 5);
  const cx = num(p.linked_steps, 'linked_steps', 1, 40);
  const inc = num(p.inclusiveness_pct, 'inclusiveness_pct', 0, 100);
  const def = num(p.project_definition, 'project_definition', 2, 8);
  const stage = p.design_stage === 'commercial' ? 'commercial' : 'rd';
  const c1 = stage === 'commercial' ? 0.04011 : 0.06361;
  const ratio = 1.12196 - 0.00297 * pctnew - 0.02125 * imp - 0.01137 * cx + 0.00111 * inc - c1 * def;
  const out = { title: 'Pioneer plant cost growth (RAND)', inputs: { ...p, design_stage: stage }, results: {}, notes: [], source: RAND_SRC };
  out.results.estimate_to_actual_ratio = r(ratio, 2);
  if (ratio > 0.05) {
    out.results.implied_cost_growth_pct = r((1 / ratio - 1) * 100, 0);
    if (p.estimate_usd_m != null) out.results.implied_final_cost_usd_m = r(num(p.estimate_usd_m, 'estimate_usd_m', 0) / ratio, 0);
  } else out.notes.push('The ratio is near zero, outside the range the equation was fitted on; treat it as "very large cost growth" only.');
  out.notes.push('Fitted on 40 to 44 US pioneer process plants of the 1960s and 1970s; a base rate to test an estimate against, not a forecast.');
  out.notes.push('Project definition runs from 2 (fully defined) to 8 (no definition). Impurities is a 0 to 5 rating of build-up from recycle or corrosion.');
  return out;
}

// 2. RAND pioneer plant performance: % of design capacity in the months after start-up.
export function pioneerPerformance(p) {
  const ns = num(p.new_steps, 'new_steps', 0, 20);
  const bal = num(p.balances_pct, 'balances_pct', 0, 100);
  const w = num(p.waste_rating, 'waste_rating', 0, 5);
  const s = p.solids ? 1 : 0;
  const perf = 85.77 - 9.69 * ns + 0.33 * bal - 4.12 * w - 17.91 * s;
  const out = { title: 'Pioneer plant performance after start-up (RAND)', inputs: { ...p, solids: !!p.solids }, results: {}, notes: [], source: RAND_SRC };
  out.results.expected_pct_of_design_capacity = r(clamp(perf, 0, 100), 0);
  if (perf < 0 || perf > 100) out.notes.push(`The raw equation gives ${r(perf, 0)}%; it is shown clipped to 0 to 100.`);
  out.notes.push('Average output in the second six months after start-up, as a share of design capacity, for the plants RAND studied.');
  out.notes.push('Balances is the share of heat and mass balance equations based on data from earlier commercial plants.');
  return out;
}

// 3. Learning curve from first plant to the nth (Merrow, RAND R-3357, 1989, as cited by PNNL).
export function learningCurve(p) {
  const first = num(p.first_plant_cost_usd_m, 'first_plant_cost_usd_m', 0);
  const n = Math.round(num(p.plant_number, 'plant_number', 2, 1000));
  let pr, how;
  if (p.progress_ratio_pct != null) { pr = num(p.progress_ratio_pct, 'progress_ratio_pct', 50, 100); how = 'given'; }
  else {
    const steps = num(p.process_steps, 'process_steps', 1, 30);
    pr = 92.3 - 3.2 * steps + (p.solids ? 6.5 : 0) + (p.primary_chemical ? 5 : 0) + (p.liquid_product ? 5 : 0);
    pr = clamp(pr, 50, 100); how = 'from the RAND correlation';
  }
  const b = Math.log2(pr / 100);
  const nth = first * n ** b;
  return {
    title: 'Learning curve to the nth plant', inputs: p,
    results: { progress_ratio_pct: r(pr, 1), progress_ratio_basis: how, nth_plant_cost_usd_m: r(nth, 1), saving_vs_first_pct: r((1 - nth / first) * 100, 0) },
    notes: ['Each doubling of plants built multiplies cost by the progress ratio. Learning only comes with plants actually built and run.',
      'The correlation fits more than 40 chemical processes: fewer steps, solids handling and simple liquid or primary products learn differently.'],
    source: { label: 'RAND R-3357 (Merrow, 1989), correlation as cited in Weber and Snowden-Swan, PNNL', url: 'https://www.rand.org/pubs/reports/R3357.html' },
  };
}

// 4. Simple techno-economics: levelised unit cost, margin, payback.
export function unitEconomics(p) {
  const capex = num(p.capex_usd_m, 'capex_usd_m', 0) * 1e6;
  const cap = num(p.capacity_tonnes_per_year, 'capacity_tonnes_per_year', 1e-6);
  const util = num(p.utilisation_pct ?? 85, 'utilisation_pct', 1, 100) / 100;
  const varc = num(p.variable_cost_usd_per_t ?? 0, 'variable_cost_usd_per_t', 0);
  const fixed = num(p.fixed_opex_usd_m_per_year ?? 0, 'fixed_opex_usd_m_per_year', 0) * 1e6;
  const rate = num(p.discount_rate_pct ?? 10, 'discount_rate_pct', 0, 50) / 100;
  const life = Math.round(num(p.life_years ?? 20, 'life_years', 1, 60));
  const crf = rate === 0 ? 1 / life : (rate * (1 + rate) ** life) / ((1 + rate) ** life - 1);
  const out = cap * util;
  const capCharge = (capex * crf) / out, fixedPer = fixed / out;
  const unit = capCharge + fixedPer + varc;
  const res = { output_tonnes_per_year: r(out, 0), capital_charge_usd_per_t: r(capCharge, 0), fixed_cost_usd_per_t: r(fixedPer, 0),
    variable_cost_usd_per_t: r(varc, 0), levelised_cost_usd_per_t: r(unit, 0), capital_recovery_factor: r(crf, 4) };
  if (p.price_usd_per_t != null) {
    const price = num(p.price_usd_per_t, 'price_usd_per_t', 0);
    const cash = out * (price - varc) - fixed;
    res.margin_vs_levelised_usd_per_t = r(price - unit, 0);
    res.annual_cash_usd_m = r(cash / 1e6, 1);
    res.simple_payback_years = cash > 0 ? r(capex / cash, 1) : 'never at this price';
  }
  // Sensitivity: what the levelised cost becomes at lower utilisation or higher capex.
  const at = (cx, u) => (cx * crf) / (cap * u) + fixed / (cap * u) + varc;
  res.if_utilisation_60pct_usd_per_t = r(at(capex, 0.6), 0);
  res.if_capex_plus_50pct_usd_per_t = r(at(capex * 1.5, util), 0);
  return { title: 'Unit economics (levelised cost)', inputs: p, results: res,
    notes: ['Levelised cost = capital charge (capex times the capital recovery factor) plus fixed and variable cost, per tonne made.',
      'No tax, working capital or ramp-up losses; use it to see which lever matters, not as an investment case.'],
    source: { label: 'Standard capital recovery factor method', url: '/tools/' } };
}

// 5. Geometric scale-up: what changes when a stirred vessel grows.
export function scaleRatios(p) {
  const v1 = num(p.from_volume_l, 'from_volume_l', 1e-3), v2 = num(p.to_volume_l, 'to_volume_l', 1e-3);
  const f = v2 / v1, lin = f ** (1 / 3);
  const res = { volume_factor: r(f, 0), linear_factor: r(lin, 2), area_per_volume_ratio_vs_small: r(1 / lin, 3),
    heat_removal_per_volume_at_same_dT_pct_of_small: r(100 / lin, 1) };
  res.same_power_per_volume_tip_speed_factor = r(lin ** (1 / 3), 2);
  res.same_tip_speed_power_per_volume_factor = r(1 / lin, 2);
  res.same_tip_speed_mixing_time_factor = r(lin, 2);
  return { title: 'Geometric scale-up ratios', inputs: p, results: res,
    notes: [`Volume up ${r(f, 0)}x means size up ${r(lin, 2)}x, so jacket area per litre falls to ${r(100 / lin, 1)}% of the small vessel: heat removal is the usual first casualty.`,
      'With geometrically similar vessels in turbulent flow you cannot keep power per volume, tip speed and mixing time all constant; pick which one the process needs.'],
    source: { label: 'Geometric similarity rules for stirred vessels (standard chemical engineering)', url: '/read/08-process-safety-is-a-product-feature/' } };
}

// 6. Reaction heat screen: adiabatic temperature rise, MTSR and Stoessel criticality class.
export function reactionHeat(p) {
  const dH = Math.abs(num(p.reaction_enthalpy_kj_per_mol, 'reaction_enthalpy_kj_per_mol', -5000, 5000));
  const c = num(p.concentration_mol_per_kg, 'concentration_mol_per_kg', 0, 100);
  const cp = num(p.heat_capacity_kj_per_kg_k ?? 1.8, 'heat_capacity_kj_per_kg_k', 0.1, 10);
  const tp = num(p.process_temp_c, 'process_temp_c', -100, 600);
  const acc = num(p.accumulation_pct ?? 100, 'accumulation_pct', 0, 100) / 100;
  const dTad = (dH * c) / cp, mtsr = tp + acc * dTad;
  const res = { adiabatic_temp_rise_k: r(dTad, 0), mtsr_c: r(mtsr, 0) };
  const notes = [];
  if (dTad > 200) notes.push('An adiabatic rise above 200 K is usually rated high severity.');
  else if (dTad > 50) notes.push('An adiabatic rise between 50 and 200 K is usually rated medium severity.');
  else notes.push('An adiabatic rise under 50 K is usually rated low severity if nothing else is in play.');
  if (p.boiling_point_c != null && p.td24_c != null) {
    const mtt = num(p.boiling_point_c, 'boiling_point_c', -100, 800), td = num(p.td24_c, 'td24_c', -100, 1000);
    let cls;
    if (mtsr < mtt && mtsr < td) cls = mtt < td ? 1 : 2;
    else if (mtsr >= mtt && mtsr < td) cls = 3;
    else cls = mtt < td ? 4 : 5;
    res.criticality_class = cls;
    notes.push({ 1: 'Class 1: the runaway stays below the boiling point and the decomposition onset.', 2: 'Class 2: the runaway stays below the decomposition onset; the boiling point is not a barrier but is not reached.',
      3: 'Class 3: the mixture would boil but stays below decomposition; boiling is the safety barrier, so the condenser and venting must cope.',
      4: 'Class 4: the runaway would pass the decomposition onset, with boiling as the only barrier; that barrier must be engineered and proven.',
      5: 'Class 5: decomposition would start before boiling can act; redesign the process (semi-batch dosing, dilution, lower temperature).' }[cls]);
  } else notes.push('Add the boiling point (MTT) and the 24-hour decomposition onset (TD24) from calorimetry to get the criticality class.');
  notes.push('A screen from published method only: real numbers need reaction calorimetry and a process safety specialist.');
  return { title: 'Reaction heat screen', inputs: p, results: res, notes,
    source: { label: 'Stoessel criticality classes (Thermal Safety of Chemical Processes); see First of a Kind, Ch 8', url: '/read/08-process-safety-is-a-product-feature/' } };
}

// 7. Agitation scale-up: what happens to speed, power, tip speed and Reynolds number under each common rule.
export function agitationScaleup(p) {
  const v1 = num(p.from_volume_l, 'from_volume_l', 1e-3), v2 = num(p.to_volume_l, 'to_volume_l', 1e-3);
  const n1 = num(p.small_speed_rpm, 'small_speed_rpm', 1, 20000), d1 = num(p.small_impeller_diameter_m, 'small_impeller_diameter_m', 0.005, 10);
  const np = num(p.power_number ?? 1.3, 'power_number', 0.1, 10), rho = num(p.density_kg_m3 ?? 1000, 'density_kg_m3', 300, 3000);
  const mu = num(p.viscosity_pa_s ?? 0.001, 'viscosity_pa_s', 1e-5, 1000);
  const rule = ['power_per_volume', 'tip_speed', 'mixing_time'].includes(p.keep_constant) ? p.keep_constant : 'power_per_volume';
  const L = (v2 / v1) ** (1 / 3), d2 = d1 * L;
  const n2 = rule === 'power_per_volume' ? n1 * L ** (-2 / 3) : rule === 'tip_speed' ? n1 / L : n1;
  const at = (n, d, v) => { const ns = n / 60, P = np * rho * ns ** 3 * d ** 5; return { tip: Math.PI * ns * d, pv: P / (v / 1000), P, re: (rho * ns * d * d) / mu }; };
  const a = at(n1, d1, v1), b = at(n2, d2, v2);
  const res = { large_speed_rpm: r(n2, 0), large_impeller_diameter_m: r(d2, 2), tip_speed_small_m_s: r(a.tip, 2), tip_speed_large_m_s: r(b.tip, 2),
    power_per_volume_small_w_m3: r(a.pv, 0), power_per_volume_large_w_m3: r(b.pv, 0), motor_power_large_kw: r(b.P / 1000, 1),
    reynolds_small: r(a.re, 0), reynolds_large: r(b.re, 0), mixing_time_factor: r(n1 / n2, 2) };
  const notes = [`Keeping ${rule.replace(/_/g, ' ')} constant, the speed goes from ${r(n1, 0)} to ${r(n2, 0)} rpm in a vessel ${r(L, 2)} times larger in each direction.`];
  if (rule === 'power_per_volume') notes.push(`Tip speed rises ${r(b.tip / a.tip, 2)} times (shear on crystals, cells or droplets goes up) and blend time grows about ${r(n1 / n2, 2)} times.`);
  if (rule === 'tip_speed') notes.push(`Power per volume falls to ${r(100 * b.pv / a.pv, 0)}% of the small vessel: suspension, gas dispersion and heat transfer may suffer.`);
  if (rule === 'mixing_time') notes.push(`Power per volume rises ${r(b.pv / a.pv, 0)} times: usually impractical beyond a few hundred litres.`);
  if (b.re < 1e4) notes.push('The large vessel is not fully turbulent (Reynolds under 10,000), so the power number and these rules are less reliable.');
  notes.push('Assumes geometrically similar vessels and turbulent flow; a screen, not a design. Confirm with the impeller supplier and, for sensitive steps, a scale-down test.');
  return { title: 'Agitation scale-up', inputs: { ...p, keep_constant: rule }, results: res, notes,
    source: { label: 'Standard stirred-vessel scale-up rules (constant P/V, tip speed or blend time; P = Np·ρ·N³·D⁵)', url: '/calc/' } };
}

// 8. Heat removal: can the jacket keep up with the heat the reaction releases, and how big can the vessel get?
export function heatRemoval(p) {
  const v = num(p.volume_m3, 'volume_m3', 1e-4, 1000), q = num(p.heat_release_w_per_kg, 'heat_release_w_per_kg', 0, 10000);
  const rho = num(p.density_kg_m3 ?? 1000, 'density_kg_m3', 300, 3000), U = num(p.u_w_m2k ?? 300, 'u_w_m2k', 10, 3000);
  const dT = num(p.delta_t_k ?? 30, 'delta_t_k', 1, 300), hd = num(p.height_to_diameter ?? 1.2, 'height_to_diameter', 0.5, 4);
  const D = ((4 * v) / (Math.PI * hd)) ** (1 / 3), A = Math.PI * D * (hd * D) + (Math.PI * D * D) / 4;
  const cool = U * A * dT, release = q * rho * v;
  const res = { jacket_area_m2: r(A, 2), area_per_volume_m2_m3: r(A / v, 2), cooling_capacity_kw: r(cool / 1000, 1), heat_release_kw: r(release / 1000, 1),
    cooling_margin_pct: release > 0 ? r(100 * (cool / release - 1), 0) : null };
  if (release > 0) res.largest_volume_jacket_can_cool_m3 = r(v * (cool / release) ** 3, 2);
  if (p.total_heat_kj_per_kg != null) res.shortest_safe_dosing_time_h = r((num(p.total_heat_kj_per_kg, 'total_heat_kj_per_kg', 0, 20000) * 1000 * rho * v) / cool / 3600, 1);
  const notes = [release > cool ? 'The jacket cannot remove the heat at this rate: the batch will heat up. Slow the dosing, add internal coils or an external loop, or dilute.'
    : `The jacket removes the heat with ${res.cooling_margin_pct}% to spare at this size.`,
  'Jacket area grows with volume to the power 2/3, heat release with volume: every scale-up eats into the margin.',
  'Assumes a vertical cylinder jacketed on the wall and base and a steady heat release; real U values need measurement. A screen, not a safety case.'];
  return { title: 'Heat removal versus heat release', inputs: p, results: res, notes,
    source: { label: 'Jacket heat balance Q = U·A·ΔT for a cylindrical vessel (standard heat transfer); see First of a Kind, Ch 8', url: '/read/08-process-safety-is-a-product-feature/' } };
}

// 9. Gas-liquid mass transfer: kLa at two scales from the van 't Riet correlation.
export function klaScaleup(p) {
  const nc = p.medium === 'non-coalescing';
  const k = (pv, vs) => (nc ? 0.002 * pv ** 0.7 * vs ** 0.2 : 0.026 * pv ** 0.4 * vs ** 0.5);
  const pv1 = num(p.small_power_per_volume_w_m3, 'small_power_per_volume_w_m3', 1, 1e5), pv2 = num(p.large_power_per_volume_w_m3, 'large_power_per_volume_w_m3', 1, 1e5);
  const vs1 = num(p.small_gas_velocity_m_s, 'small_gas_velocity_m_s', 1e-4, 0.5), vs2 = num(p.large_gas_velocity_m_s, 'large_gas_velocity_m_s', 1e-4, 0.5);
  const a = k(pv1, vs1), b = k(pv2, vs2);
  const res = { kla_small_per_h: r(a * 3600, 0), kla_large_per_h: r(b * 3600, 0), kla_ratio_large_to_small: r(b / a, 2) };
  if (p.saturation_mmol_l != null) {
    const cs = num(p.saturation_mmol_l, 'saturation_mmol_l', 0.01, 100);
    res.max_transfer_small_mmol_l_h = r(a * 3600 * cs, 0); res.max_transfer_large_mmol_l_h = r(b * 3600 * cs, 0);
  }
  const notes = [b < a ? `The large vessel transfers gas ${r(100 * (1 - b / a), 0)}% more slowly per volume: a gas-limited step will run slower or need more power or gas.` : 'The large vessel matches or beats the small one on kLa at these settings.',
    'Superficial gas velocity usually cannot rise in step with volume (foaming, flooding), which is why kLa often falls on scale-up.',
    'Order-of-magnitude only (about ±30 to 40% in the original fit, water-like liquids, stirred vessels). Viscous or surfactant-rich broths differ.'];
  return { title: 'Gas-liquid mass transfer (kLa)', inputs: { ...p, medium: nc ? 'non-coalescing' : 'coalescing' }, results: res, notes,
    source: { label: "van 't Riet (1979) kLa correlation for stirred vessels, Ind. Eng. Chem. Process Des. Dev. 18, 357", url: '/calc/' } };
}


const GAO_SRC = {
  label: 'GAO Cost Estimating and Assessment Guide (GAO-20-195G) and Schedule Assessment Guide (GAO-16-89G); contingency ranges from NETL QGESS cost estimation methodology (2021)',
  url: 'https://www.gao.gov/products/gao-20-195g',
};

// Process contingency as a share of the associated process capital, by how proven the technology is
// (NETL QGESS, Exhibit 2-3). Ranges are published; nothing here is our own judgement.
const PROC_CONT = {
  new_concept: { lo: 40, hi: null, label: 'new concept with limited data' },
  bench: { lo: 30, hi: 70, label: 'concept with bench-scale data' },
  pilot: { lo: 20, hi: 35, label: 'small pilot plant data' },
  modules: { lo: 5, hi: 20, label: 'full-sized modules have been operated' },
  commercial: { lo: 0, hi: 10, label: 'process is used commercially' },
};
// AACE classes as given in the same methodology (Exhibit 2-2). Only Class 4 and 5 are covered there.
const AACE = { 5: { def: [0, 2], acc: [-25, 50] }, 4: { def: [1, 15], acc: [-15, 30] } };

// 10. Score a cost estimate and its schedule against the published guides.
// Deterministic: every point comes from an answer the reader gave, and every rule cites a guide.
export function estimateScore(p) {
  const yes = (k) => p[k] === true;
  const findings = [], strengths = [];
  const char = (name, items) => {
    const got = items.filter((i) => yes(i.k)).length;
    items.filter((i) => !yes(i.k)).forEach((i) => findings.push({ characteristic: name, gap: i.gap, why: i.why, fix: i.fix, severity: i.sev || 2 }));
    items.filter((i) => yes(i.k)).forEach((i) => strengths.push(i.gap));
    return { score: got, of: items.length };
  };

  // The GAO's four characteristics of a reliable cost estimate.
  const comprehensive = char('Comprehensive', [
    { k: 'wbs_complete', gap: 'A work breakdown structure covering every cost', why: 'Costs left outside the structure are not estimated low, they are not estimated at all.', fix: 'Build the estimate from a WBS that includes owner costs, land, permits and spares.' },
    { k: 'startup_costs_included', gap: 'Start-up costs, pre-start-up staff and initial inventory included', why: 'RAND found the share of these included in the estimate is one of the predictors of cost growth.', fix: 'Add pre-start-up staffing, first fills, spares and working capital as named lines.' },
    { k: 'rampup_funded_slow_case', sev: 5, gap: 'Operating losses through a slow ramp funded', why: 'Funding mechanical completion is not funding a business; this is the most common way a built plant fails.', fix: 'Model the ramp taking two to three times as long and fund it, or name the gap.' },
  ]);
  const documented = char('Well documented', [
    { k: 'basis_documented', gap: 'A written basis of estimate: assumptions, sources and methods per line', why: 'An estimate nobody can trace cannot be challenged, corrected or defended.', fix: 'Write the basis of estimate before the review, not after it.' },
    { k: 'updated_recently', gap: 'Updated as the design changed', why: 'A stale estimate is presented as current at the moment of sanction.', fix: 'Re-cost after every significant design change and date each version.' },
  ]);
  const accurate = char('Accurate', [
    { k: 'benchmarked', sev: 3, gap: 'Compared with the actual costs of similar completed projects', why: 'Without a comparison the estimate is judged only against itself.', fix: 'Find three comparable built plants and compare cost per unit of capacity.' },
    { k: 'class_consistent', sev: 4, gap: 'The estimate class matches the design maturity', why: 'A screening estimate presented as a budget is the most common serious defect in a first-of-a-kind case.', fix: 'State the class and the accuracy range on the face of the paper.' },
  ]);
  const credible = char('Credible', [
    { k: 'risk_analysis', sev: 4, gap: 'A quantified risk and uncertainty analysis', why: 'The GAO warns against confidence levels with no analysis behind them.', fix: 'Run the uncertainty analysis before quoting any probability of coming in under budget.' },
    { k: 'independent_review', sev: 4, gap: 'Reviewed by people the project does not employ', why: 'The US Department of Energy requires that the owner is never the sole estimator.', fix: 'Commission an independent estimate review reporting to the board, not to the project.' },
  ]);

  // Four of the GAO's ten schedule practices, the ones an owner can answer without the schedule file.
  const schedule = char('Schedule', [
    { k: 'schedule_logic_linked', gap: 'Activities sequenced with logic links, not dates', why: 'A bar chart of intentions cannot show what slips when one activity slips.', fix: 'Rebuild the schedule with predecessors and successors on every activity.' },
    { k: 'schedule_resource_loaded', gap: 'Resources assigned to activities', why: 'An unresourced schedule hides the moment two activities need the same crane or the same crew.', fix: 'Load labour and key equipment onto the activities.' },
    { k: 'critical_path_identified', gap: 'A valid critical path', why: 'Without it nobody knows which delay costs money and which does not.', fix: 'Confirm the critical path runs from start to finish with no dangling logic.' },
    { k: 'schedule_risk_analysis', sev: 3, gap: 'A schedule risk analysis', why: 'Interest during construction and the start of revenue both move with the dates.', fix: 'Run the risk analysis and present the date range, not the date.' },
  ]);

  const out = { title: 'Estimate and schedule score', inputs: { ...p }, results: {}, notes: [], source: GAO_SRC };
  const total = [comprehensive, documented, accurate, credible, schedule].reduce((a, b) => ({ score: a.score + b.score, of: a.of + b.of }), { score: 0, of: 0 });
  out.results.characteristics = { comprehensive, well_documented: documented, accurate, credible, schedule_practices: schedule };
  out.results.score = `${total.score} of ${total.of}`;
  out.results.score_pct = r((total.score / total.of) * 100, 0);
  out.results.gaps = findings;
  out.results.in_place = strengths;

  // Contingency against the published ranges for this technology status.
  const st = PROC_CONT[p.technology_status];
  if (st && p.process_contingency_pct != null) {
    const pc = num(p.process_contingency_pct, 'process_contingency_pct', 0, 200);
    const low = pc < st.lo;
    out.results.process_contingency = { carried_pct: pc, published_range_pct: st.hi === null ? `${st.lo} or more` : `${st.lo} to ${st.hi}`,
      technology_status: st.label, below_published_range: low };
    if (low) findings.push({ severity: 5, characteristic: 'Credible', gap: `Process contingency of ${pc}% against a published range of ${st.hi === null ? st.lo + ' per cent or more' : st.lo + ' to ' + st.hi + ' per cent'} for ${st.label}`,
      why: 'An estimate without the published contingency is not conservative, it is incomplete.', fix: 'Carry the published range, or write down why this project is different.' });
  }
  if (p.project_contingency_pct != null) {
    const jc = num(p.project_contingency_pct, 'project_contingency_pct', 0, 200);
    out.results.project_contingency = { carried_pct: jc, published_range_pct: '15 to 30', below_published_range: jc < 15 };
    if (jc < 15) findings.push({ severity: 4, characteristic: 'Credible', gap: `Project contingency of ${jc}% against a published 15 to 30 per cent for a budget-type estimate`,
      why: 'Project contingency covers what the design does not yet show, which on a first plant is a great deal.', fix: 'Carry 15 to 30 per cent on top of the process contingency.' });
  }

  // Class against the definition level actually reached.
  const cls = p.estimate_class != null ? String(p.estimate_class) : '';
  if (AACE[cls] && p.design_definition_pct != null) {
    const def = num(p.design_definition_pct, 'design_definition_pct', 0, 100), a = AACE[cls];
    out.results.estimate_class = { claimed: `Class ${cls}`, published_definition_pct: `${a.def[0]} to ${a.def[1]}`, published_accuracy_pct: `${a.acc[0]} to +${a.acc[1]}`,
      definition_reported_pct: def, definition_outside_published_range: def < a.def[0] || def > a.def[1] };
    out.notes.push(`A Class ${cls} estimate is published with an expected accuracy of ${a.acc[0]} to +${a.acc[1]} per cent. Present the range, not the point.`);
  } else if (cls) {
    out.notes.push('The published methodology used here covers Class 4 and Class 5 estimates. For a Class 3 or better estimate, use the AACE guideline for that class directly.');
  }

  findings.sort((a, b) => (b.severity || 2) - (a.severity || 2));
  out.notes.push('Scored against the four characteristics of a reliable cost estimate in the GAO cost guide and four of the ten practices in its schedule guide. The score is a count of the answers given, not a judgement of the numbers in the estimate.');
  out.notes.push('Contingency ranges are from the published NETL methodology and are for the associated process capital, not for the whole estimate.');
  return out;
}

export const CALCS = {
  pioneer_cost_growth: pioneerCostGrowth, pioneer_performance: pioneerPerformance, learning_curve: learningCurve,
  unit_economics: unitEconomics, scale_ratios: scaleRatios, reaction_heat: reactionHeat,
  agitation_scaleup: agitationScaleup, heat_removal: heatRemoval, kla_scaleup: klaScaleup,
  estimate_score: estimateScore,
};

// Tool definitions for the Claude API (strict JSON schemas).
const o = (props, req) => ({ type: 'object', additionalProperties: false, properties: props, required: req });
const N = (d) => ({ type: 'number', description: d }), B = (d) => ({ type: 'boolean', description: d });
const opt = (t) => ({ ...t, type: [t.type, 'null'] });
export const TOOLS = [
  { name: 'pioneer_cost_growth', description: 'RAND pioneer plant cost-growth equation: from how new and how defined a first-of-a-kind process plant is, estimate the ratio of estimated to actual cost and the implied cost growth. Use for first-plant or demonstration plant cost estimates. Ask for or assume inputs explicitly and say which were assumed.',
    input_schema: o({ pct_new_equipment: N('Installed cost of commercially unproven equipment, % of total equipment cost (0-100)'), impurities_rating: N('Build-up of impurities from recycle or corrosion, 0 (none) to 5 (severe)'),
      linked_steps: N('Number of continuously linked process steps'), inclusiveness_pct: N('Share of pre-start-up staff, start-up inventory and land included in the estimate, % (0, 33, 67 or 100)'),
      project_definition: N('2 (site and engineering fully defined) to 8 (no definition)'), design_stage: { type: 'string', enum: ['rd', 'commercial'], description: 'rd for R&D or exploratory designs, commercial for pre-commercial or commercial designs' },
      estimate_usd_m: opt(N('Current cost estimate in USD million, if known')) }, ['pct_new_equipment', 'impurities_rating', 'linked_steps', 'inclusiveness_pct', 'project_definition', 'design_stage', 'estimate_usd_m']) },
  { name: 'pioneer_performance', description: 'RAND pioneer plant performance equation: expected output as % of design capacity in the months after start-up, from new steps, proven heat and mass balances, waste problems and solids handling.',
    input_schema: o({ new_steps: N('Number of process steps not proven at commercial scale'), balances_pct: N('% of heat and mass balance equations based on data from earlier commercial plants (0-100)'),
      waste_rating: N('Waste handling difficulty, 0 (none) to 5 (severe)'), solids: B('Does the process handle solids?') }, ['new_steps', 'balances_pct', 'waste_rating', 'solids']) },
  { name: 'learning_curve', description: 'Cost of the nth plant from the first plant cost and a progress ratio, either given or estimated from the RAND correlation for chemical processes.',
    input_schema: o({ first_plant_cost_usd_m: N('First plant cost, USD million'), plant_number: N('Which plant to estimate (2 or more)'), progress_ratio_pct: opt(N('Progress ratio % if known (e.g. 85)')),
      process_steps: opt(N('Number of major process steps, if estimating the ratio')), solids: opt(B('Solids handling in the main train')), primary_chemical: opt(B('Primary or commodity chemical')), liquid_product: opt(B('Liquid product')) },
      ['first_plant_cost_usd_m', 'plant_number', 'progress_ratio_pct', 'process_steps', 'solids', 'primary_chemical', 'liquid_product']) },
  { name: 'unit_economics', description: 'Levelised cost per tonne, margin and simple payback for a plant, with sensitivity to lower utilisation and higher capex. Use for TEA questions.',
    input_schema: o({ capex_usd_m: N('Total installed cost, USD million'), capacity_tonnes_per_year: N('Nameplate capacity, tonnes a year'), utilisation_pct: opt(N('Average utilisation %, default 85')),
      variable_cost_usd_per_t: opt(N('Feedstock, energy and other variable cost per tonne')), fixed_opex_usd_m_per_year: opt(N('Fixed operating cost, USD million a year')),
      price_usd_per_t: opt(N('Selling price per tonne')), discount_rate_pct: opt(N('Discount rate %, default 10')), life_years: opt(N('Plant life in years, default 20')) },
      ['capex_usd_m', 'capacity_tonnes_per_year', 'utilisation_pct', 'variable_cost_usd_per_t', 'fixed_opex_usd_m_per_year', 'price_usd_per_t', 'discount_rate_pct', 'life_years']) },
  { name: 'scale_ratios', description: 'Geometric scale-up of a stirred vessel: linear factor, loss of jacket area per volume (heat removal) and the mixing trade-offs.',
    input_schema: o({ from_volume_l: N('Current vessel volume, litres'), to_volume_l: N('Target vessel volume, litres') }, ['from_volume_l', 'to_volume_l']) },
  { name: 'reaction_heat', description: 'Thermal screen of an exothermic reaction: adiabatic temperature rise, MTSR and, with boiling point and TD24, the Stoessel criticality class.',
    input_schema: o({ reaction_enthalpy_kj_per_mol: N('Reaction enthalpy, kJ/mol (sign ignored)'), concentration_mol_per_kg: N('Limiting reactant, mol per kg of reaction mass'),
      heat_capacity_kj_per_kg_k: opt(N('Specific heat of the mixture, default 1.8')), process_temp_c: N('Process temperature, deg C'), accumulation_pct: opt(N('Unreacted accumulation at the worst moment, %, default 100')),
      boiling_point_c: opt(N('Boiling point of the mixture, deg C (MTT)')), td24_c: opt(N('Temperature at which decomposition time to maximum rate is 24 h, deg C')) },
      ['reaction_enthalpy_kj_per_mol', 'concentration_mol_per_kg', 'heat_capacity_kj_per_kg_k', 'process_temp_c', 'accumulation_pct', 'boiling_point_c', 'td24_c']) },
  { name: 'agitation_scaleup', description: 'Stirred-vessel agitation scale-up: impeller speed, tip speed, power per volume, motor power and Reynolds number at the large scale when keeping power per volume, tip speed or blend time constant. Use for mixing, suspension, shear-sensitive or crystallisation steps.',
    input_schema: o({ from_volume_l: N('Small vessel volume, litres'), to_volume_l: N('Large vessel volume, litres'), small_speed_rpm: N('Impeller speed in the small vessel, rpm'),
      small_impeller_diameter_m: N('Impeller diameter in the small vessel, m'), power_number: opt(N('Impeller power number, default 1.3 (pitched blade); Rushton about 5, hydrofoil about 0.3')),
      density_kg_m3: opt(N('Liquid density, default 1000')), viscosity_pa_s: opt(N('Viscosity, Pa.s, default 0.001')),
      keep_constant: { type: 'string', enum: ['power_per_volume', 'tip_speed', 'mixing_time'], description: 'Which quantity to hold constant' } },
      ['from_volume_l', 'to_volume_l', 'small_speed_rpm', 'small_impeller_diameter_m', 'power_number', 'density_kg_m3', 'viscosity_pa_s', 'keep_constant']) },
  { name: 'heat_removal', description: 'Can a jacketed vessel remove the heat an exothermic reaction releases? Cooling capacity (U.A.dT) against heat release, the margin, the largest volume the jacket can cool, and the shortest safe dosing time.',
    input_schema: o({ volume_m3: N('Reaction volume, m3'), heat_release_w_per_kg: N('Peak heat release rate, W per kg of reaction mass'), density_kg_m3: opt(N('Density, default 1000')),
      u_w_m2k: opt(N('Overall heat transfer coefficient, W/m2K, default 300')), delta_t_k: opt(N('Temperature difference reactor to coolant, K, default 30')),
      height_to_diameter: opt(N('Liquid height to vessel diameter, default 1.2')), total_heat_kj_per_kg: opt(N('Total reaction heat, kJ per kg of reaction mass, for the dosing time')) },
      ['volume_m3', 'heat_release_w_per_kg', 'density_kg_m3', 'u_w_m2k', 'delta_t_k', 'height_to_diameter', 'total_heat_kj_per_kg']) },
  { name: 'estimate_score', description: "Score a cost estimate and its schedule against the GAO's four characteristics of a reliable estimate and four of its ten schedule practices, and check the contingency carried against the published NETL ranges for the technology's maturity. Use when the reader asks whether their estimate is good enough, is approaching a final investment decision, or quotes a contingency. Ask for the answers you do not have rather than assuming them, and say which you assumed.",
    input_schema: o({ wbs_complete: B('Does a work breakdown structure cover every cost, including owner costs, land, permits and spares?'),
      startup_costs_included: B('Are pre-start-up staff, first fills, spares and initial inventory in the estimate?'),
      rampup_funded_slow_case: B('Are operating losses through a slow ramp funded, not just construction?'),
      basis_documented: B('Is there a written basis of estimate with assumptions and sources per line?'),
      updated_recently: B('Has the estimate been updated since the last significant design change?'),
      benchmarked: B('Has it been compared with actual costs of similar completed projects?'),
      class_consistent: B('Does the estimate class match the design maturity actually reached?'),
      risk_analysis: B('Is there a quantified cost risk and uncertainty analysis?'),
      independent_review: B('Has it been reviewed by people the project does not employ?'),
      schedule_logic_linked: B('Is the schedule logic-linked rather than a list of dates?'),
      schedule_resource_loaded: B('Are resources assigned to schedule activities?'),
      critical_path_identified: B('Is there a valid critical path?'),
      schedule_risk_analysis: B('Has a schedule risk analysis been run?'),
      technology_status: { type: ['string', 'null'], enum: ['new_concept', 'bench', 'pilot', 'modules', 'commercial', null], description: 'How proven the process is, for the published process contingency range' },
      process_contingency_pct: opt(N('Process contingency carried, % of the associated process capital')),
      project_contingency_pct: opt(N('Project contingency carried, %')),
      estimate_class: opt(N('AACE estimate class claimed, 1 to 5')),
      design_definition_pct: opt(N('Level of project definition reached, % complete')) },
      ['wbs_complete', 'startup_costs_included', 'rampup_funded_slow_case', 'basis_documented', 'updated_recently', 'benchmarked', 'class_consistent',
       'risk_analysis', 'independent_review', 'schedule_logic_linked', 'schedule_resource_loaded', 'critical_path_identified', 'schedule_risk_analysis',
       'technology_status', 'process_contingency_pct', 'project_contingency_pct', 'estimate_class', 'design_definition_pct']) },
  { name: 'kla_scaleup', description: "Gas-liquid mass transfer at two scales (van 't Riet kLa correlation): kLa small and large and the maximum transfer rate. Use for aerobic fermentation, hydrogenation, oxidation and other gas-liquid steps.",
    input_schema: o({ small_power_per_volume_w_m3: N('Power per volume in the small vessel, W/m3'), large_power_per_volume_w_m3: N('Power per volume in the large vessel, W/m3'),
      small_gas_velocity_m_s: N('Superficial gas velocity small, m/s'), large_gas_velocity_m_s: N('Superficial gas velocity large, m/s'),
      medium: { type: 'string', enum: ['coalescing', 'non-coalescing'], description: 'coalescing (water-like) or non-coalescing (salt or broth)' }, saturation_mmol_l: opt(N('Gas solubility at saturation, mmol/L, e.g. about 0.25 for oxygen from air in water')) },
      ['small_power_per_volume_w_m3', 'large_power_per_volume_w_m3', 'small_gas_velocity_m_s', 'large_gas_velocity_m_s', 'medium', 'saturation_mmol_l']) },
];

export function runTool(name, input) {
  const f = CALCS[name];
  if (!f) throw new Error('unknown calculator');
  const clean = Object.fromEntries(Object.entries(input || {}).filter(([, v]) => v !== null && v !== undefined));
  return f(clean);
}
