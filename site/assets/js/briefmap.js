/* Shared by the assistant, the red-team review, the project file, the route library and the capability pages:
   turns what the reader is working on into a ready-to-finish manufacturing brief, and counts the contract
   manufacturer profiles that can do the work. Counts come from the public /makers/counts endpoint (numbers only;
   cells under 3 come back as 0). Nothing here names a firm. */
(function () {
  var me = document.currentScript, API = (me && me.dataset.api) || ((document.getElementById('ftacc') || {}).dataset || {}).api || '';

  // Route library family -> the capabilities and sector a contract manufacturer would need.
  var FAMILY = {
    'algae-and-photobioreactors': { caps: ['fermentation-microbial', 'dsp'], sector: 'industrial-biotech' },
    'ammonia-hydrogen-carriers': { caps: ['high-pressure', 'hydrogenation'], sector: 'bulk-chemicals' },
    'battery-cathode-synthesis': { caps: ['calcination-kilns', 'crystallisation'], sector: 'batteries' },
    'battery-recycling': { caps: ['extraction', 'crystallisation'], sector: 'batteries' },
    'carbon-capture-solvents': { caps: ['distillation', 'extraction'], sector: 'bulk-chemicals' },
    'catalytic-hydrogenation': { caps: ['hydrogenation', 'high-pressure'], sector: 'fine-chemicals' },
    'cell-and-gene-therapy': { caps: ['fermentation-mammalian', 'sterile-fill-finish'], sector: 'cell-gene' },
    'cell-culture-biologics': { caps: ['fermentation-mammalian', 'dsp'], sector: 'biologics' },
    'cement-clinker-alternatives': { caps: ['calcination-kilns', 'milling-micronisation'], sector: 'advanced-materials' },
    'continuous-pharma': { caps: ['continuous-flow', 'crystallisation'], sector: 'pharma-small-molecule' },
    'crystallisation-solids': { caps: ['crystallisation', 'milling-micronisation'], sector: 'fine-chemicals' },
    'cultivated-and-fermented-food': { caps: ['fermentation-microbial', 'spray-drying'], sector: 'food-ingredients' },
    'distillation-intensification': { caps: ['distillation'], sector: 'fine-chemicals' },
    'downstream-bioprocessing': { caps: ['dsp'], sector: 'biologics' },
    'electrode-manufacturing': { caps: ['electrode-coating', 'cell-assembly'], sector: 'batteries' },
    'exothermic-liquid-reactions': { caps: ['hazardous-chemistry', 'continuous-flow'], sector: 'fine-chemicals' },
    'fermentation-scale-up': { caps: ['fermentation-microbial', 'dsp'], sector: 'industrial-biotech' },
    'gas-solid-catalysis': { caps: ['high-pressure', 'calcination-kilns'], sector: 'bulk-chemicals' },
    'high-temperature-kilns-furnaces': { caps: ['calcination-kilns'], sector: 'advanced-materials' },
    'hydrometallurgy-leaching': { caps: ['extraction', 'crystallisation'], sector: 'batteries' },
    'additive-manufacturing': { caps: ['additive-manufacturing', 'metal-forming'], sector: 'advanced-materials' },
    'low-carbon-iron-steel': { caps: ['calcination-kilns'], sector: 'advanced-materials' },
    'membrane-separation': { caps: ['dsp', 'extraction'], sector: 'membranes-water' },
    'polymerisation-recycling': { caps: ['polymerisation', 'compounding-extrusion'], sector: 'polymers' },
    'solvent-extraction-ion-exchange': { caps: ['extraction'], sector: 'critical-minerals' },
    'syngas-to-fuels': { caps: ['high-pressure', 'distillation'], sector: 'sustainable-fuels' },
    'thermochemical-conversion': { caps: ['calcination-kilns', 'distillation'], sector: 'bulk-chemicals' },
    'thin-film-deposition': { caps: ['coating-deposition'], sector: 'semis-electronics' },
    'water-electrolysis': { caps: ['electrochemistry', 'coating-deposition'], sector: 'electrolysers-fuel-cells' }
  };
  // Case library sector -> manufacturer sector.
  var SECTOR = { batteries: 'batteries', carbon: 'carbon-capture', chemicals: 'fine-chemicals', 'food-ag': 'food-ingredients', fuels: 'sustainable-fuels',
    'heavy-industry': 'advanced-materials', hydrogen: 'electrolysers-fuel-cells', materials: 'advanced-materials', medtech: 'medical-devices', pharma: 'pharma-small-molecule',
    semis: 'semis-electronics', synbio: 'industrial-biotech', 'water-minerals': 'critical-minerals' };
  // Words in the reader's own text -> capabilities. Checked in order; the first few hits win.
  var WORDS = [
    [/mammalian|cho cell|cell culture|antibod|insect cell/i, 'fermentation-mammalian'], [/ferment|bioreactor|e\.? ?coli|yeast|fungal|microb|strain/i, 'fermentation-microbial'],
    [/downstream|purif|chromatograph|ultrafiltr|diafiltr|centrifug/i, 'dsp'], [/spray[- ]dr/i, 'spray-drying'], [/freeze[- ]dr|lyophil/i, 'freeze-drying'],
    [/hydrogenat/i, 'hydrogenation'], [/high[- ]pressure|autoclave/i, 'high-pressure'], [/cryogen|low[- ]temperature chem/i, 'cryogenic'],
    [/nitrat|sulfonat|sulphonat|SO3|oleum|chlorinat|azide|phosgene|organometall|grignard|hazardous/i, 'hazardous-chemistry'], [/high[- ]potency|cytotoxic|hpapi|containment/i, 'high-potency'],
    [/continuous|flow chem|flow reactor/i, 'continuous-flow'], [/crystalli|particle|precipitat/i, 'crystallisation'], [/mill|micronis|micronization|grind/i, 'milling-micronisation'],
    [/3d print|additive manuf|powder bed|binder jet/i, 'additive-manufacturing'], [/distil|fractionat/i, 'distillation'], [/extract|leach|solvent recovery|supercritical/i, 'extraction'], [/polymeris|polymeriz|resin|monomer/i, 'polymerisation'],
    [/compound|extru/i, 'compounding-extrusion'], [/calcin|kiln|furnace|sinter|roast/i, 'calcination-kilns'], [/electroly|electrochem/i, 'electrochemistry'],
    [/coating|cvd|pvd|ald\b|thin film|deposition/i, 'coating-deposition'], [/fill[- ]finish|aseptic|sterile/i, 'sterile-fill-finish'], [/tablet|capsule|solid dosage/i, 'solid-dosage'],
    [/electrode|slurry|calender/i, 'electrode-coating'], [/cell assembly|pouch cell|cylindrical cell/i, 'cell-assembly'],
    [/co-?pack|private label|white label/i, 'co-packing'], [/beverage|drink|bottling|canning/i, 'beverage-production'], [/gumm|chewable/i, 'gummies-confectionery'],
    [/softgel|soft gel/i, 'softgel-encapsulation'], [/microencaps|encapsulat/i, 'microencapsulation'], [/aerosol/i, 'aerosol-filling'], [/detergent|cleaner|laundry/i, 'detergent-manufacture'],
    [/cream|lotion|emulsion/i, 'emulsions'], [/granulat|agglomerat/i, 'granulation'], [/herbicide|pesticide|fungicide|insecticide|crop protection|biostimulant/i, 'agro-formulation'],
    [/catalyst/i, 'catalyst-manufacture'], [/precipitat|precursor/i, 'precipitation'], [/gasif|pyroly|torrefa|hydrothermal/i, 'gasification-pyrolysis'],
    [/fischer|hydrotreat|methanol synth|ammonia synth|e-?fuel|\bsaf\b/i, 'catalytic-upgrading'], [/biogas|anaerobic dig/i, 'anaerobic-digestion'],
    [/carbon capture|co2 capture|sorbent|amine/i, 'gas-separation'], [/black mass|leach|electrowin|hydrometall/i, 'hydrometallurgy'], [/smelt|pyrometall/i, 'pyrometallurgy'],
    [/depolymer|solvolysis|glycolysis|chemical recycl/i, 'depolymerisation'], [/shred|regrind|mechanical recycl/i, 'mechanical-recycling'],
    [/membrane|hollow fib/i, 'membrane-manufacture'], [/fib(re|er) spin|electrospin/i, 'fibre-spinning'], [/nonwoven|textile/i, 'nonwovens-textiles'],
    [/composite|carbon fib|prepreg/i, 'composites'], [/ceramic/i, 'ceramic-forming'], [/glass/i, 'glass-processing'], [/metal powder|atomis|metal injection/i, 'powder-metallurgy'],
    [/casting|forging|foundry/i, 'casting-forging'], [/weld|fabricat|skid/i, 'fabrication-welding'], [/pcb|smt|electronics assembly|box build/i, 'electronics-assembly'],
    [/wafer|mems|lithograph/i, 'wafer-fab'], [/wire bond|die attach|flip[- ]chip/i, 'semiconductor-packaging'], [/lens|optic|photonic/i, 'optics-fabrication'],
    [/microfluid|lab on a chip/i, 'microfluidics'], [/lateral flow|rapid test/i, 'lateral-flow'], [/reagent|assay kit|diagnostic/i, 'reagent-manufacture'],
    [/radiopharm|isotope/i, 'radiopharma'], [/cold chain|frozen storage/i, 'cold-chain']
  ];
  function caps(text) { var out = []; WORDS.forEach(function (w) { if (out.length < 3 && w[0].test(text || '') && out.indexOf(w[1]) < 0) out.push(w[1]); }); return out; }
  var STAGE = { lab: 'lab', 'pilot-decision': 'pilot', pilot: 'pilot', 'first-plant': 'commercial', 'plant-two': 'commercial' };

  function go(p) {
    var d = { product: String(p.product || '').slice(0, 300), notes: String(p.notes || '').slice(0, 1500), steps: p.steps || caps((p.product || '') + ' ' + (p.notes || '')),
      sector: p.sector || '', scale: p.scale || '', title: String(p.title || '').slice(0, 100), from: p.from || '',
      scope: p.scope || [], trial: !!p.trial, partner: p.partner || '' };
    try { sessionStorage.setItem('ft-brief', JSON.stringify(d)); localStorage.setItem('ft-brief-next', JSON.stringify(d)); } catch (e) {}
    location.href = '/makers/#new';
  }
  var cache = null, waiting = [];
  function counts(cb) {
    if (cache) return cb(cache);
    waiting.push(cb); if (waiting.length > 1) return;
    try { var s = JSON.parse(sessionStorage.getItem('ft-mkc') || 'null'); if (s && Date.now() - s.t < 600000) { cache = s.v; waiting.splice(0).forEach(function (f) { f(cache); }); return; } } catch (e) {}
    if (!API) { waiting.splice(0).forEach(function (f) { f(null); }); return; }
    fetch(API.replace(/\/ask$/, '') + '/makers/counts').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (v) {
      cache = v; if (v) try { sessionStorage.setItem('ft-mkc', JSON.stringify({ t: Date.now(), v: v })); } catch (e) {}
      waiting.splice(0).forEach(function (f) { f(v); });
    });
  }
  // The biggest count among the capabilities: "at least N profiles can do part of this".
  function best(v, list, scale) {
    var n = 0; (list || []).forEach(function (c) { var x = scale ? (v.capability_scale || {})[c + '|' + scale] : (v.capability || {})[c]; if (x > n) n = x; }); return n;
  }
  /* The free AI allowance (a set amount of AI a month per account). When a reader reaches it, the page shows two
     ways on, side by side: send a brief to manufacturers, which is always free, or Buyer Pro, with a one-off top-up
     below it. Nobody can pay during the beta, so the Buyer Pro and top-up buttons only log the interest. */
  var AL_CTX = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function allowance(where, ctx) {
    AL_CTX[where] = ctx || {};
    return '<section class="ftal" data-where="' + esc(where) + '"><p class="kick">Free AI allowance</p>' +
      '<h3>You have used this month’s free AI allowance</h3><p class="small mute ftal-sub">It resets on the 1st. Until then, two ways to keep moving:</p>' +
      '<div class="ftal-two"><div class="ftal-opt ftal-free"><h4>Send a brief to manufacturers <span class="ftal-tag">Free</span></h4>' +
      '<p class="small">Turn what you are working on into a brief. Drafting and sending a brief never use your allowance, and each manufacturer chooses whether to reply.</p>' +
      '<button type="button" class="btn btn-brief" data-ftal="brief">Draft a brief</button></div>' +
      '<div class="ftal-opt ftal-pro"><h4>Keep going with Buyer Pro</h4>' +
      '<p class="small">More AI briefings, document reviews and shortlists every month. Buyer Pro is not open yet during the beta.</p>' +
      '<button type="button" class="btn ghost" data-ftal="pro">Tell me when Buyer Pro opens</button>' +
      '<p class="small ftal-top">Only need a little more this month? A one-off AI top-up, planned at $9 to $19, is coming too. <a href="#" data-ftal="topup">Tell me when top-ups open</a></p></div></div></section>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ftal]'); if (!b) return;
    e.preventDefault();
    var box = b.closest('.ftal'), where = box ? box.dataset.where : '', what = b.dataset.ftal, c = AL_CTX[where] || {};
    if (what === 'brief') return go({ product: c.product || '', notes: c.notes || '', from: c.from || where, steps: c.steps, sector: c.sector, scale: c.scale });
    var s = ''; try { s = localStorage.getItem('ft-sess') || ''; } catch (x) {}
    if (API && s) fetch(API.replace(/\/ask$/, '') + '/makers/interest', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s }, body: JSON.stringify({ what: what, where: where }) }).catch(function () {});
    var t = document.createElement('p'); t.className = 'small ftal-ok';
    t.textContent = what === 'topup' ? 'Noted. We will tell you when top-ups open.' : 'Noted. We will tell you when Buyer Pro opens.';
    (what === 'topup' ? b.parentNode : b).replaceWith(t);
  });
  window.FTBRIEF = { allowance: allowance, go: go, caps: caps, counts: counts, best: best, family: FAMILY, sector: function (s) { return SECTOR[s] || ''; }, scale: function (s) { return STAGE[s] || ''; } };
})();
