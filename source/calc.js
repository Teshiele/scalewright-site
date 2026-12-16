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

export const CALCS = {
  pioneer_cost_growth: pioneerCostGrowth, pioneer_performance: pioneerPerformance, learning_curve: learningCurve,
  unit_economics: unitEconomics, scale_ratios: scaleRatios, reaction_heat: reactionHeat,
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
];

export function runTool(name, input) {
  const f = CALCS[name];
  if (!f) throw new Error('unknown calculator');
  const clean = Object.fromEntries(Object.entries(input || {}).filter(([, v]) => v !== null && v !== undefined));
  return f(clean);
}
