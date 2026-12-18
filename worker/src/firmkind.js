// What kind of firm a profile is, and the words each kind sees (Tesh, 18 Dec 2026: First Tonne now reaches R&D
// houses, analytical labs, pilot facilities and suppliers as well as contract manufacturers, so outreach, emails and
// portal buttons speak to each in its own terms). One place, so the outreach email, the brief emails and the portal agree.
//
// Kinds: manufacturer | rd | lab | pilot | supplier. A firm with several types is read by what it mainly sells:
// a named manufacturing type first, then pilot, R&D, lab, supplier. 'unsorted' (found, not yet checked) reads as
// manufacturer, because the finders listed it as contract manufacturing.

const MAKE = ['cdmo', 'cmo', 'toll', 'contract-fermentation', 'contract-formulation', 'contract-materials', 'contract-cells',
  'contract-coating', 'contract-electronics', 'co-packer'];
const PILOT = ['open-pilot', 'technology-centre'];
const RD = ['contract-lab-development', 'contract-research-scaleup'];
const LAB = ['analytical-development'];
// Not in the taxonomy yet: the suppliers directory is still to come. Listed here so the words are ready when it is.
const SUPPLY = ['supplier', 'materials-supplier', 'equipment-supplier', 'distributor'];

const A = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.keys(v).filter((k) => v[k]) : []);
const J = (s, d) => { if (s && typeof s === 'object') return s; try { return s ? JSON.parse(s) : d; } catch { return d; } };

export function kindOf(types) {
  const t = A(J(types, []));
  if (t.some((x) => MAKE.includes(x))) return 'manufacturer';
  if (t.some((x) => PILOT.includes(x))) return 'pilot';
  if (t.some((x) => RD.includes(x))) return 'rd';
  if (t.some((x) => LAB.includes(x))) return 'lab';
  if (t.some((x) => SUPPLY.includes(x))) return 'supplier';
  return 'manufacturer';
}

// The words. a = "a contract manufacturer" (for sentences about a firm), who = how we address the firm's team,
// work = what buyers send this kind, yes = the portal's main question, kit = the label over the fit chips,
// kitPh = the placeholder for "which equipment", partner = the brief's partner key that suits this kind.
export const WORDS = {
  manufacturer: {
    fix: 'process steps, scales, equipment and certifications', rows: 'Process steps', perk: 'post free time on your lines to the open capacity board, which buyers browse',
    label: 'Contract manufacturer', a: 'a contract manufacturer', pl: 'contract manufacturers and tollers',
    work: 'briefs for things they need made: trial runs, scale-up batches and supply',
    pitch: 'Buyers describe what they need made in a short brief, and we send it to the manufacturers whose process steps, scale and region fit.',
    yes: 'Can you take it on?', kit: 'Your equipment', kitPh: 'Optional: which equipment, e.g. 2,000 L glass-lined reactor',
    lead: 'Time to first batch', leadPh: 'e.g. 6 weeks from go-ahead', partner: 'manufacturer', cta: 'Claim your verified profile',
  },
  rd: {
    fix: 'development services, scales, equipment and track record', rows: 'Development work', perk: 'post open team or lab capacity to the board buyers browse',
    label: 'R&D and process development house', a: 'an R&D and process development house', pl: 'R&D and process development houses',
    work: 'development briefs: taking a process or formulation from the bench towards pilot, with the data a manufacturer will need',
    pitch: 'Buyers describe the development work they need in a short brief, and we send it to the R&D and process development houses whose skills, scale and region fit.',
    yes: 'Can your team take this on?', kit: 'Your team and equipment', kitPh: 'Optional: the lab or kit you would use, e.g. 20 L jacketed reactor, DoE platform',
    lead: 'Time to first results', leadPh: 'e.g. first data in 4 weeks', partner: 'process-development', cta: 'Claim your verified profile',
  },
  lab: {
    fix: 'techniques, accreditations, sample types and turnaround', rows: 'Methods and testing', perk: 'post free instrument or lab time to the board buyers browse',
    label: 'Analytical lab', a: 'an analytical lab', pl: 'analytical and testing labs',
    work: 'testing and method briefs: characterisation, impurities, stability, release testing and method development',
    pitch: 'Buyers describe the testing or method work they need in a short brief, and we send it to the labs whose techniques, accreditations and region fit.',
    yes: 'Can your lab run this?', kit: 'Your methods and instruments', kitPh: 'Optional: method or instrument, e.g. validated HPLC-MS, ICP-OES',
    lead: 'Turnaround', leadPh: 'e.g. results in 10 working days', partner: 'analytical-lab', cta: 'Claim your verified lab profile',
  },
  pilot: {
    fix: 'equipment, scales, access terms and open slots', rows: 'Pilot equipment for', perk: 'post open campaign slots to the board buyers browse',
    label: 'Pilot and scale-up facility', a: 'a pilot and scale-up facility', pl: 'pilot plants and scale-up facilities',
    work: 'pilot trial briefs: campaigns on real equipment to prove a step works at scale before anyone builds a plant',
    pitch: 'Buyers describe the trial or campaign they need in a short brief, and we send it to the pilot and scale-up facilities whose equipment, scale and region fit.',
    yes: 'Can your facility host this?', kit: 'Your equipment and slots', kitPh: 'Optional: which line or unit, e.g. 300 L fermenter train, pilot spray dryer',
    lead: 'Earliest campaign', leadPh: 'e.g. a 2-week slot in March', partner: 'pilot-plant', cta: 'Claim your verified facility profile',
  },
  supplier: {
    fix: 'products, grades, volumes and lead times', rows: 'Supplies for', perk: '',
    label: 'Supplier', a: 'a supplier', pl: 'materials and equipment suppliers',
    work: 'requests for the materials, equipment and consumables a scale-up needs',
    pitch: 'Buyers describe what they need to source in a short brief, and we send it to the suppliers whose products, volumes and region fit.',
    yes: 'Can you supply this?', kit: 'Your products', kitPh: 'Optional: the grade or model you would offer',
    lead: 'Lead time', leadPh: 'e.g. samples in 1 week, 8 weeks for volume', partner: 'supplier', cta: 'Claim your verified supplier profile',
  },
};
export const words = (kind) => WORDS[kind] || WORDS.manufacturer;

// How well a firm's kind suits the partner a buyer asked for: 'match' ranks it up, 'ok' leaves it, 'no' leaves it out.
// A CDMO can do development and run pilot campaigns; a test-only lab cannot run a manufacturing job.
const FIT = {
  manufacturer: { manufacturer: 'match', pilot: 'ok', rd: 'ok', lab: 'no', supplier: 'no' },
  'process-development': { rd: 'match', pilot: 'match', manufacturer: 'ok', lab: 'ok', supplier: 'no' },
  'analytical-lab': { lab: 'match', rd: 'ok', manufacturer: 'ok', pilot: 'no', supplier: 'no' },
  'pilot-plant': { pilot: 'match', rd: 'ok', manufacturer: 'ok', lab: 'no', supplier: 'no' },
  supplier: { supplier: 'match', manufacturer: 'no', rd: 'no', lab: 'no', pilot: 'no' },
};
export function partnerFit(partner, types) {
  const k = kindOf(types), row = FIT[partner] || FIT.manufacturer;
  return row[k] || 'ok';
}
// What a brief asks for, in words a firm reads in an email subject or a teaser.
export const PARTNER_WORK = {
  manufacturer: 'a manufacturing brief', 'process-development': 'a process development brief',
  'analytical-lab': 'a testing brief', 'pilot-plant': 'a pilot trial brief', supplier: 'a sourcing brief',
};
