# Builds the deep tech case library at /cases/ from source/cases/*.json.
# Run LAST:  SITE_OUT=site python3 source/gen.py; SITE_OUT=site python3 source/read.py /tmp/src; SITE_OUT=site python3 source/cases.py
# (read.py rewrites sitemap.xml and llms.txt from scratch; this script appends its own block to both, idempotently.)
import os, sys, json, html, re, glob, tempfile, datetime, collections

HERE = os.path.dirname(os.path.abspath(__file__))
REAL_OUT = os.environ.get('SITE_OUT', '/home/claude/site')
# gen.py builds the whole site when imported; send that copy to a scratch folder and keep only its page() helper.
os.environ['SITE_OUT'] = tempfile.mkdtemp(prefix='gen-scratch-')
sys.path.insert(0, HERE)
import gen  # noqa: E402
gen.OUT = REAL_OUT
OUT = REAL_OUT
SITE = gen.SITE
os.environ['SITE_OUT'] = REAL_OUT

CONF = json.load(open(os.path.join(HERE, 'cases_config.json')))  # public settings only: matcher API URL, Turnstile site key
V = '14'  # bump to bust caches of cases.css / cases.js

# ---------------- taxonomy ----------------
SECTORS = collections.OrderedDict([
 ('batteries', ('Batteries and energy storage', 'Cells, cathodes, anodes, flow batteries and the gigafactories that make them. Most failures here are ramp-up and yield, not chemistry.')),
 ('solar-wind', ('Solar and wind', 'New photovoltaic materials, thin films and turbine technology, in markets where the incumbent cost curve never waits.')),
 ('hydrogen', ('Hydrogen and electrolysers', 'Electrolysers, fuel cells and the plants built around them, where manufacturing scale and offtake decide more than stack efficiency.')),
 ('nuclear', ('Nuclear fission and fusion', 'Advanced reactors, small modular reactors and fusion machines: the longest timelines and the heaviest regulation in deep tech.')),
 ('carbon', ('Carbon capture and removal', 'Point-source capture, direct air capture and storage, where the first plants are judged on tonnes actually stored.')),
 ('fuels', ('Low-carbon fuels and biofuels', 'Cellulosic ethanol, renewable diesel, sustainable aviation fuel and waste-to-fuel: the graveyard of yields that did not scale.')),
 ('heavy-industry', ('Steel, cement and heavy industry', 'Low-carbon steel, cement and industrial heat, where the first plant is enormous and the customer is conservative.')),
 ('chemicals', ('Chemicals and bio-based chemicals', 'New routes to chemicals and polymers, and the process safety lessons that every chemical scale-up inherits.')),
 ('synbio', ('Synthetic biology and biomanufacturing', 'Engineered organisms making fragrances, materials and molecules, where a strain that works in a flask meets a fermenter.')),
 ('food-ag', ('Food and agriculture tech', 'Alternative proteins, vertical farms and fermentation-made food: consumer markets with process-industry economics.')),
 ('semis', ('Semiconductors and photonics', 'Chips, displays, lasers and optical components, where yield is everything and fabs cost billions.')),
 ('materials', ('Advanced materials', 'Graphene, carbon fibre, glass, aerogels and other materials that work in the lab long before anyone can make them by the tonne.')),
 ('medtech', ('Medical devices and diagnostics', 'Devices and diagnostics, where the regulator, the clinic and the quality system all sit between the prototype and the market.')),
 ('pharma', ('Biologics and pharma manufacturing', 'Drug substance and product manufacturing, where a process change can be a product change.')),
 ('mobility', ('Mobility, aviation and space', 'Electric vehicles, aircraft, launch and satellites: hardware where certification and manufacturing ramp decide survival.')),
 ('water-minerals', ('Water, mining and critical minerals', 'Desalination, water treatment, lithium extraction and mineral processing, where the feedstock is the variable.')),
])
GATE_SHORT = {l: t for l, t, _ in gen.GATES}
GATE_Q = {l: q for l, _, q in gen.GATES}
OUTCOMES = collections.OrderedDict([
 ('scaled', 'Scaled'), ('setbacks', 'Scaled after setbacks'), ('pivoted', 'Pivoted'),
 ('absorbed', 'Acquired or absorbed'), ('shut-down', 'Shut down'), ('too-early', 'Too early to call')])
FAILS = collections.OrderedDict([
 ('scale-physics', 'Scale-up physics'), ('feedstock', 'Feedstock and supply chain'), ('unit-economics', 'Unit economics and cost curve'),
 ('ramp-up', 'Ramp-up and operations'), ('quality', 'Quality and customer qualification'), ('safety', 'Safety and environmental incident'),
 ('financing', 'Financing gap'), ('market', 'Market, demand and offtake'), ('policy', 'Policy and regulation'),
 ('leadership', 'Team, governance and leadership'), ('partner', 'Partner dependence'), ('timing', 'Timing and hype'),
 ('misrepresentation', 'Misrepresentation'), ('what-went-right', 'What went right')])
STAGES = collections.OrderedDict([
 ('lab', 'Lab'), ('pilot-decision', 'Pilot decision'), ('pilot', 'Pilot or demo'), ('first-plant', 'First plant'), ('plant-two', 'Running at scale')])
ROLES = collections.OrderedDict([
 ('investor', 'Investors'), ('board', 'Boards and executives'), ('cto-founder', 'Founders, CEOs and CTOs'), ('engineer', 'Engineers'),
 ('scientist', 'Scientists'), ('policy', 'Policy and public funders')])
TOPICS = collections.OrderedDict([('money', 'Money and funding'), ('customers', 'Customers'), ('safety', 'Safety'), ('ip', 'IP'), ('team', 'The team'), ('ai-data', 'AI and data')])
TOOLS = collections.OrderedDict([
 ('scorecard', ('Tesh’s Five Gates scorecard', '/scorecard/')), ('tea', ('TEA starter template', '/tools/')),
 ('checklists', ('Gate checklists', '/read/gates/')), ('diligence', ('Diligence quick list', '/tools/')),
 ('decision-paper', ('Decision paper with kill criteria', '/tools/')), ('ai-map', ('AI tool map by stage', '/tools/'))])
# Coded data: every case carries the same fields. A field is left out when no public source gives it; it is never guessed.
METRICS = collections.OrderedDict([
 ('cost_plan_usd_m', ('First cost estimate', 'usd', 'Capital cost of the plant or programme as first approved or announced, in US$ million (nominal).')),
 ('cost_final_usd_m', ('Final or latest cost', 'usd', 'Final or latest reported capital cost, in US$ million (nominal). For a project stopped before completion, the money spent when it stopped.')),
 ('cost_growth_pct', ('Cost growth', 'pct', 'Final or latest cost minus the first estimate, divided by the first estimate. Computed when both are known; otherwise taken as reported.')),
 ('delay_years', ('Schedule slip', 'yrs', 'Years between the originally planned start of commercial operation and the actual start.')),
 ('years_to_first_plant', ('Founding to first plant', 'yrs', 'Years from the organisation (or programme) starting to the first commercial plant starting up.')),
 ('ramp_months', ('Start-up to nameplate', 'mo', 'Months from first start-up to the first sustained run at the design (nameplate) rate.')),
 ('nameplate', ('Reached design rate?', 'enum', 'Whether the plant or line ran at its design rate: reached, partly (ran, but well below design), never, or not built.')),
 ('capital_raised_usd_m', ('Capital raised', 'usd', 'Equity and debt raised by the organisation over the period of the case, in US$ million, as reported.')),
 ('public_money', ('Public money involved', 'enum', 'Whether grants, loans, loan guarantees or public equity were part of the funding: yes or no.')),
 ('fatalities', ('Deaths', 'n', 'People killed in the incident, as reported by the investigating authority.')),
])
NAMEPLATE = {'reached': 'Reached', 'partly': 'Partly (well below design)', 'never': 'Never', 'not-built': 'Not built'}
CHS = gen.CHS
def slugify(t): return re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')
def ch_url(n): return f'/read/{n:02d}-{slugify(CHS[n-1])}/'
def esc(x): return html.escape(str(x), quote=True)

BANNED = re.compile(r'\b(sasol|unilever|nexeon|ventureone|venture one|uae|emirat\w*|abu dhabi|dubai|sharjah|saudi|qatar\w*|oman\w*|kuwait\w*|bahrain\w*|gcc|gulf cooperation)\b', re.I)
REQ = ['slug', 'title', 'org', 'tech', 'sector', 'country', 'years', 'stage', 'gate', 'outcome', 'failures', 'roles', 'summary',
       'timeline', 'lessons', 'questions', 'chapters', 'sources', 'checked', 'keywords', 'lesson']

# ---------------- load and check ----------------
CASES = []
for f in sorted(glob.glob(os.path.join(HERE, 'cases', '*.json'))):
    c = json.load(open(f, encoding='utf-8'))
    miss = [k for k in REQ if k not in c]
    assert not miss, f'{f}: missing {miss}'
    assert c['slug'] == os.path.basename(f)[:-5], f'{f}: slug must match the file name'
    assert c['sector'] in SECTORS, f'{f}: sector {c["sector"]}'
    assert c['outcome'] in OUTCOMES, f'{f}: outcome {c["outcome"]}'
    assert c['stage'] in STAGES, f'{f}: stage {c["stage"]}'
    assert c['gate'] in GATE_SHORT, f'{f}: gate'
    for x in c.get('gates_at_risk', []): assert x in GATE_SHORT, f'{f}: gates_at_risk'
    for x in c['failures']: assert x in FAILS, f'{f}: failure {x}'
    for x in c['roles']: assert x in ROLES, f'{f}: role {x}'
    for x in c.get('topics', []): assert x in TOPICS, f'{f}: topic {x}'
    for x in c.get('tools', []): assert x in TOOLS, f'{f}: tool {x}'
    for n in c['chapters']: assert 1 <= n <= len(CHS), f'{f}: chapter {n}'
    assert len(c['sources']) >= 2, f'{f}: needs 2+ sources'
    for s in c['sources']:
        assert s.get('url', '').startswith('https://') and s.get('title') and s.get('publisher') and re.fullmatch(r'(\d{4}(-\d{2}(-\d{2})?)?)?', s.get('date', 'x')), f'{f}: bad source {s}'
    mt = c.get('metrics', {})
    for k, v in mt.items():
        if k in ('note', 'approx', 'min'): continue
        assert k in METRICS, f'{f}: unknown metric {k}'
        if k == 'nameplate': assert v in NAMEPLATE, f'{f}: nameplate {v}'
        elif k == 'public_money': assert v in ('yes', 'no'), f'{f}: public_money {v}'
        else: assert isinstance(v, (int, float)), f'{f}: metric {k} must be a number'
    for k in mt.get('approx', []) + mt.get('min', []): assert k in mt, f'{f}: flag on missing metric {k}'
    m = BANNED.search(json.dumps(c, ensure_ascii=False))
    assert not m, f'{f}: banned name "{m.group(0)}" (employers, UAE and GCC stay out of the library)'
    CASES.append(c)
BYSLUG = {c['slug']: c for c in CASES}
NSRC = sum(len(c['sources']) for c in CASES)
# one money figure per case, never two, so nothing is counted twice: final cost if public,
# else the plan, else the capital raised. USD millions in the case files.
MONEY_BN = round(sum((c.get('metrics') or {}).get('cost_final_usd_m')
                     or (c.get('metrics') or {}).get('cost_plan_usd_m')
                     or (c.get('metrics') or {}).get('capital_raised_usd_m') or 0 for c in CASES) / 1000)
assert CASES, 'no cases found'

# ---------------- helpers ----------------
def similar(c, k=3):
    def score(o):
        s = 3 * (o['sector'] == c['sector']) + 2 * (o['gate'] == c['gate']) + len(set(o['failures']) & set(c['failures'])) + (o['stage'] == c['stage'])
        return s
    others = sorted((o for o in CASES if o is not c), key=lambda o: (-score(o), o['title']))
    return others[:k]
def badge(o): return f'<span class="oc oc-{o}">{OUTCOMES[o]}</span>'
def gchip(g): return f'<span class="gchip" title="Gate {g}: {esc(GATE_SHORT[g])}">Gate {g}</span>'
def card(c):
    data = ' '.join([f'data-{k}="{esc(v)}"' for k, v in (('sector', c['sector']), ('gate', ' '.join([c['gate']] + c.get('gates_at_risk', []))), ('outcome', c['outcome']),
           ('fail', ' '.join(c['failures'])), ('stage', c['stage']), ('role', ' '.join(c['roles'])))])
    text = ' '.join([c['title'], c['org'], c['tech'], c['country'], SECTORS[c['sector']][0], c['lesson'], ' '.join(c['keywords'])]).lower()
    return (f'<a class="cc" href="/cases/{c["slug"]}/" {data} data-text="{esc(text)}"><div class="cc-top">{badge(c["outcome"])}{gchip(c["gate"])}</div>'
            f'<h3>{esc(c["title"])}</h3><p class="cc-m">{esc(SECTORS[c["sector"]][0])} &middot; {esc(c["country"])} &middot; {esc(c["years"])}</p>'
            f'<p class="cc-l">{esc(c["lesson"])}</p></a>')
def grid(cs): return '<div class="cgrid">' + ''.join(card(c) for c in cs) + '</div>'
def crumbs(items):
    h = '<nav class="crumb" aria-label="Breadcrumb">' + ' <span>/</span> '.join(f'<a href="{u}">{esc(t)}</a>' if u else f'<span aria-current="page">{esc(t)}</span>' for t, u in items) + '</nav>'
    ld = {'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': t, **({'item': SITE + u} if u else {})} for i, (t, u) in enumerate(items)]}
    return h, ld
def itemlist(cs, name):
    return {'@type': 'ItemList', 'name': name, 'numberOfItems': len(cs),
            'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'url': f'{SITE}/cases/{c["slug"]}/', 'name': c['title']} for i, c in enumerate(cs)]}
HEAD = f'\n<link rel="stylesheet" href="/assets/css/cases.css?v={V}">'
TAIL = f'\n<script src="/assets/js/cases.js?v={V}" defer></script>'
def fdate(d):
    if not d: return 'undated'
    if re.fullmatch(r'\d{4}', d): return d
    if re.fullmatch(r'\d{4}-\d{2}', d): return datetime.date.fromisoformat(d + '-01').strftime('%B %Y')
    try:
        x = datetime.date.fromisoformat(d); return f'{x.day} {x.strftime("%B %Y")}'
    except ValueError:
        return d
def opt(key, label, items, counts):
    return (f'<label class="fsel"><span>{label}</span><select data-f="{key}"><option value="">All</option>' +
            ''.join(f'<option value="{k}">{esc(v)} ({counts[k]})</option>' for k, v in items if counts[k]) + '</select></label>')
def cnt(field, multi=False):
    C = collections.Counter()
    for c in CASES:
        vals = c[field] if multi else [c[field]]
        for v in vals: C[v] += 1
    return C

def fmt_metric(k, v, m):
    kind = METRICS[k][1]
    pre = 'at least ' if k in m.get('min', []) else ('about ' if k in m.get('approx', []) else '')
    if kind == 'usd': t = f'${v/1000:,.1f} billion' if v >= 1000 else f'${v:,.0f} million'
    elif kind == 'pct': t = f'{v:+,.0f}%'
    elif kind == 'yrs': t = f'{v:g} year' + ('' if v == 1 else 's')
    elif kind == 'mo': t = f'{v:g} months'
    elif k == 'nameplate': t = NAMEPLATE[v]
    elif k == 'public_money': t = v.capitalize()
    else: t = f'{v:,}'
    return pre + t
def median(xs):
    xs = sorted(xs); n = len(xs)
    return None if not n else (xs[n // 2] if n % 2 else (xs[n // 2 - 1] + xs[n // 2]) / 2)
def bench(cs):
    oc_ = collections.Counter(c['outcome'] for c in cs)
    npl = collections.Counter(c.get('metrics', {}).get('nameplate') for c in cs if c.get('metrics', {}).get('nameplate') in ('reached', 'partly', 'never'))
    cg = [c['metrics']['cost_growth_pct'] for c in cs if 'cost_growth_pct' in c.get('metrics', {})]
    dl = [c['metrics']['delay_years'] for c in cs if 'delay_years' in c.get('metrics', {})]
    fl = collections.Counter(f for c in cs for f in c['failures'] if f != 'what-went-right')
    return {'n': len(cs), 'outcomes': dict(oc_), 'nameplate': dict(npl), 'nameplate_n': sum(npl.values()),
            'cost_growth_median': median(cg), 'cost_growth_n': len(cg), 'delay_median': median(dl), 'delay_n': len(dl),
            'top_fails': [k for k, _ in fl.most_common(3)]}
# Fewer than 10 is never shown as a rate: a count reads honestly, a percentage of 8 does not.
def pc(a, b): return '–' if not b else (f'{a} of {b}' if b < 10 else f'{round(100 * a / b)}%')
def bench_sentences(b, what):
    o = b['outcomes']; n = b['n']; out = []
    ok = o.get('scaled', 0) + o.get('setbacks', 0)
    out.append(f'Of {n} {what} in the library, {pc(ok, n)} scaled (some after setbacks), {pc(o.get("shut-down", 0), n)} shut down and {pc(o.get("pivoted", 0) + o.get("absorbed", 0), n)} pivoted or were absorbed.')
    if b['nameplate_n'] >= 3:
        out.append(f'Where it is public ({b["nameplate_n"]} plants), {pc(b["nameplate"].get("reached", 0), b["nameplate_n"])} reached their design rate and {pc(b["nameplate"].get("never", 0), b["nameplate_n"])} never did.')
    if b['cost_growth_n'] >= 2:
        out.append(f'Median cost growth where both estimates are public: {b["cost_growth_median"]:+.0f}% ({b["cost_growth_n"]} cases).')
    if b['delay_n'] >= 2:
        out.append(f'Median schedule slip: {b["delay_median"]:g} years ({b["delay_n"]} cases).')
    if b['top_fails']:
        out.append('Most common breaks: ' + ', '.join(FAILS[k].lower() for k in b['top_fails']) + '.')
    return out

OB_LAB = [('scaled', 'Scaled'), ('setbacks', 'Scaled after setbacks'), ('pivoted', 'Pivoted'), ('absorbed', 'Acquired or absorbed'), ('shut-down', 'Shut down'), ('too-early', 'Too early to call')]
def stage_row(k):
    """One stage of the library, laid out like a gate: the count, the stage, how its cases ended, and what broke."""
    b = BENCH_STAGE[k]; o = b['outcomes']
    segs = ''.join(f'<i class="ob-{c}" style="flex:{o[c]}" title="{t}: {o[c]}"></i>' for c, t in OB_LAB if o.get(c))
    key = ''.join(f'<span><i class="ob-{c}"></i>{t} <b>{o[c]}</b></span>' for c, t in OB_LAB if o.get(c))
    rest = bench_sentences(b, 'cases')[1:]
    brk = rest.pop() if rest and rest[-1].startswith('Most common breaks') else ''
    brk_html = (f'<p class="bs-br"><span>Most common breaks</span>{esc(brk.split(": ", 1)[1].rstrip("."))}</p>' if brk else '')
    return (f'<li><span class="l">{b["n"]}</span><h3><a href="/cases/?stage={k}">{esc(STAGES[k])}</a><small>cases at this stage</small></h3>'
            f'<div class="bs-d"><div class="ob"><div class="ob-bar">{segs}</div><div class="ob-key">{key}</div></div>'
            + (f'<p class="bs-x">{esc(" ".join(rest))}</p>' if rest else '') + brk_html + '</div></li>')
BENCH_STAGE = {k: bench([c for c in CASES if c['stage'] == k]) for k in STAGES}
EVID = json.load(open(os.path.join(HERE, 'evidence.json'), encoding='utf-8'))
def evidence_for(stage, sector, fails=()):
    out = []
    for e in EVID['evidence']:
        if e['stages'] and stage not in e['stages']: continue
        if e['sectors'] and sector not in e['sectors']: continue
        score = (2 if e['sectors'] else 0) + (1 if e['stages'] else 0) + len(set(e['fails']) & set(fails))
        out.append((score, e))
    return [e for _, e in sorted(out, key=lambda x: -x[0])]

BENCH_SECTOR = {k: bench([c for c in CASES if c['sector'] == k]) for k in SECTORS}
BENCH_ALL = bench(CASES)

# ---------------- case pages ----------------
for c in CASES:
    sec_name = SECTORS[c['sector']][0]
    ch, ch_ld = crumbs([('Cases', '/cases/'), (sec_name, f'/cases/sector/{c["sector"]}/'), (c['org'], None)])
    tl = ''.join(f'<li><time>{esc(d)}</time><p>{esc(t)}</p></li>' for d, t in c['timeline'])
    fails = ''.join(f'<li><a href="/cases/?fail={k}">{esc(FAILS[k])}</a></li>' for k in c['failures'])
    risk = c.get('gates_at_risk', [])
    gate_txt = (f'<p><b>Gate {c["gate"]}, {esc(GATE_SHORT[c["gate"]].lower())}.</b> {esc(c.get("gate_note", GATE_Q[c["gate"]]))}</p>' +
                (f'<p class="small mute">Also at risk: ' + ', '.join(f'<a href="/cases/gate/{g.lower()}/">Gate {g}, {esc(GATE_SHORT[g].lower())}</a>' for g in risk) + '.</p>' if risk else ''))
    lessons = ''.join(f'<li>{esc(x)}</li>' for x in c['lessons'])
    qs = ''.join(f'<li>{esc(x)}</li>' for x in c['questions'])
    chaps = ''.join(f'<li><a href="{ch_url(n)}">Ch {n}. {esc(CHS[n-1])}</a></li>' for n in c['chapters'])
    tools = ''.join(f'<li><a href="{TOOLS[t][1]}">{esc(TOOLS[t][0])}</a></li>' for t in c.get('tools', []))
    roles = '; '.join(ROLES[r] for r in c['roles'])
    srcs = ''.join(f'<li><a href="{esc(s["url"])}" rel="noopener">{esc(s["title"])}</a><span>{esc(s["publisher"])}{(", " + esc(fdate(s["date"]))) if s["date"] else ""}</span></li>' for s in c['sources'])
    sim = similar(c)
    facts = [('Organisation', esc(c['org'])), ('Technology', esc(c['tech'])), ('Sector', f'<a href="/cases/sector/{c["sector"]}/">{esc(sec_name)}</a>'),
             ('Where', esc(c['country'])), ('Years', esc(c['years'])), ('Stage reached', esc(STAGES[c['stage']])), ('Outcome', badge(c['outcome'])),
             ('Decided at', f'<a href="/cases/gate/{c["gate"].lower()}/">Gate {c["gate"]}</a>')]
    dl = ''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in facts)
    mt = c.get('metrics', {})
    # the first four coded numbers already sit in the hero, so the side card lists only the rest
    _hero_keys = [k for k in METRICS if k in mt and k != 'note'][:4]
    mrows = ''.join(f'<div><dt>{esc(METRICS[k][0])}</dt><dd>{esc(fmt_metric(k, mt[k], mt))}</dd></div>' for k in METRICS if k in mt and k not in _hero_keys and k != 'note')
    known = sum(1 for k in METRICS if k in mt)
    bs = BENCH_STAGE[c['stage']]
    evs = evidence_for(c['stage'], c['sector'], c['failures'])[:2]
    # One side card (Tesh, 2026-12-16: four stacked cards read as clutter). The comparison and the outside
    # evidence are part of the story, so they move into the main column; the reading list becomes one line.
    ev_html = ''.join(f'<p>{esc(e["finding"])} <span class="mute small">(<a href="{esc(e["url"])}" rel="noopener">{esc(e["publisher"])}, {esc(e["year"])}</a>)</span></p>' for e in evs)
    peers = bench_sentences(bs, f'cases that reached the {STAGES[c["stage"]].lower()} stage')
    numbers = ((f'<h2 class="side-h">More numbers</h2><dl class="facts">{mrows}</dl>' if mrows else '') +
               (f'<p class="small mute">{esc(mt["note"])}</p>' if mt.get('note') else '') +
               f'<p class="small mute mb0">{known} of {len(METRICS)} coded fields are public. Nothing is estimated. <a href="/cases/method/#codebook">How cases are coded</a>.</p>')
    compare = (f'<h2>How it compares</h2><p>{esc(" ".join(peers[:3]))}</p>' + ev_html +
               '<p class="small mute"><a href="/cases/method/#sources">All data sources</a></p>')
    readnext = ('<p class="cs-next"><span class="kick">Read next</span> ' + ' &middot; '.join(
                   [f'<a href="{ch_url(n)}">Ch {n}. {esc(CHS[n-1])}</a>' for n in c['chapters']] +
                   [f'<a href="{TOOLS[t][1]}">{esc(TOOLS[t][0])}</a>' for t in c.get('tools', [])]) + '</p>')
    HERO_M = [k for k in METRICS if k in mt and k != 'note'][:4]
    hero_n = (('<div class="cs-hn"><p class="kick">Coded from public sources</p><dl class="facts">'
               + ''.join(f'<div><dt>{esc(METRICS[k][0])}</dt><dd>{esc(fmt_metric(k, mt[k], mt))}</dd></div>' for k in HERO_M)
               + f'</dl><p class="small mute mb0"><a href="#numbers">All {known} coded fields</a> &middot; '
                 f'<a href="/cases/method/#codebook">how cases are coded</a></p></div>') if HERO_M else
              ('<div class="cs-hn"><p class="kick">At a glance</p><dl class="facts">'
               + ''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in facts[:4])
               + '</dl><p class="small mute mb0">No public source gives this case&rsquo;s cost or schedule figures, '
                 'so none are shown. <a href="/cases/method/#codebook">How cases are coded</a>.</p></div>'))
    body = f'''<section class="hero cs-hero"><div class="wrap cs-hg">
<div>{ch}
<p class="kick">Deep tech case &middot; {esc(sec_name)} &middot; {esc(c["years"])}</p>
<h1 class="cs-h1">{esc(c["title"])}</h1>
<div class="cs-badges">{badge(c["outcome"])}{gchip(c["gate"])}<span class="stg">{esc(STAGES[c["stage"]])}</span></div>
<p class="lede cs-lede">{esc(c["summary"])}</p>
</div>
{hero_n}
</div></section>
<section class="alt tight"><div class="wrap cs-grid">
<div class="cs-main">
<h2>What happened</h2><ol class="tl">{tl}</ol>
<h2>Where it was decided</h2>{gate_txt}
<h3 class="cs-h3">What broke{' or held' if c['outcome'] in ('scaled', 'setbacks') else ''}</h3><ul class="ftags">{fails}</ul>
<h2>Lessons</h2><ol class="lessons">{lessons}</ol>
<h2>Ask of your own project</h2><ul class="ticks qs">{qs}</ul>
{compare}
{readnext}
</div>
<aside class="cs-side"><div class="card"><h2 class="side-h">At a glance</h2><dl class="facts">{dl}</dl>
{numbers}</div>
</aside></div></section>
<section class="tight"><div class="wrap"><p class="kick">Similar cases</p>{grid(sim)}</div></section>
<section class="alt tight"><div class="wrap cs-src"><h2>Sources</h2><ol class="srcs">{srcs}</ol>
<p class="small mute">Facts last checked {esc(fdate(c["checked"]))}. Summaries are written for this library from the public sources above. {f'Spotted an error? <a href="mailto:{gen.CFG["contact_email"]}?subject=Case%20correction:%20{esc(c["slug"])}">Send a correction</a>.' if gen.CFG.get('contact_email') else ''} <a href="/cases/method/">How cases are chosen and coded</a>.</p></div></section>'''
    art = {'@type': 'Article', '@id': f'{SITE}/cases/{c["slug"]}/#article', 'headline': c['title'], 'description': c['summary'],
           'author': {'@id': SITE + '/#person'}, 'publisher': {'@id': SITE + '/#person'}, 'datePublished': c.get('published', c['checked']),
           'dateModified': c['checked'], 'mainEntityOfPage': f'{SITE}/cases/{c["slug"]}/', 'inLanguage': 'en', 'isAccessibleForFree': True,
           'articleSection': 'Deep tech scale-up cases', 'keywords': ', '.join(c['keywords']),
           'about': [{'@type': 'Organization', 'name': c['org']}, {'@type': 'Thing', 'name': c['tech']}, {'@type': 'Thing', 'name': sec_name}],
           'citation': [{'@type': 'CreativeWork', 'name': s['title'], 'publisher': s['publisher'], 'url': s['url'], **({'datePublished': s['date']} if s['date'] else {})} for s in c['sources']]}
    desc = f'{c["summary"]}'[:300]
    gen.page(f'/cases/{c["slug"]}/', f'{c["title"]} ({c["years"]}) | Deep tech case', desc, body, cur='/cases/', head=HEAD, tail=TAIL, ld=[art, ch_ld])

# ---------------- library index ----------------
sc = cnt('sector'); gc = collections.Counter();
for c in CASES:
    for g in set([c['gate']] + c.get('gates_at_risk', [])): gc[g] += 1
oc = cnt('outcome'); fc = cnt('failures', True); stc = cnt('stage'); rc = cnt('roles', True)
filters = ('<div class="filters" id="filters">'
  '<label class="fsearch"><span>Search</span><input type="search" id="q" placeholder="Try &ldquo;electrolyser&rdquo;, &ldquo;yield&rdquo; or &ldquo;offtake&rdquo;" autocomplete="off"></label>'
  + opt('sector', 'Sector', SECTORS.items() and [(k, v[0]) for k, v in SECTORS.items()], sc)
  + opt('gate', 'Gate', [(l, f'Gate {l}, {t.lower()}') for l, t in GATE_SHORT.items()], gc)
  + opt('fail', 'What broke', FAILS.items(), fc) + opt('outcome', 'Outcome', OUTCOMES.items(), oc)
  + opt('stage', 'Stage', STAGES.items(), stc) + opt('role', 'Most useful to', ROLES.items(), rc)
  + '</div>')
fbar = (f'<div class="fbar"><p class="fcount" aria-live="polite"><span id="shown">{len(CASES)}</span> of {len(CASES)} cases'
        f' <a class="fback" href="#filters">Change filters</a>'
        f' <button type="button" class="linkbtn" id="clear" hidden>Clear filters</button></p></div>')
by_sector = ''.join(f'<li><a href="/cases/sector/{k}/">{esc(v[0])}</a> <span>{sc[k]}</span></li>' for k, v in SECTORS.items() if sc[k])
by_gate = ''.join(f'<li><a href="/cases/gate/{l.lower()}/"><b>Gate {l}</b> {esc(t)}</a> <span>{gc[l]}</span></li>' for l, t in GATE_SHORT.items())
nsec = sum(1 for k in SECTORS if sc[k])
ordered = sorted(CASES, key=lambda c: (list(SECTORS).index(c['sector']), c['title']))
body = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick">The deep tech case library &middot; Free &middot; Sourced</p>
<h1 class="display" style="font-size:clamp(52px,8vw,104px)">Scale-up <em>cases.</em></h1>
<p class="lede w">{len(CASES)} public scale-ups, each tied to the gate where it was won or lost, every source dated.</p>
<div class="stats lib-stats"><div><b>{len(CASES)}</b><span>cases</span></div><div><b>{nsec}</b><span>sectors</span></div><div><b>{NSRC}</b><span>sources</span></div><div><b>${MONEY_BN}bn</b><span>of plant cost and capital, where published</span></div></div>
<div class="ctas"><a class="btn" href="/cases/match/">Match my project</a><a class="btn ghost" href="/cases/method/">How cases are coded</a></div>
</div></section>
<section class="alt tight" id="library"><div class="wrap"><div class="fwrap">{filters}{fbar}
<div class="cgrid" id="cgrid">{''.join(card(c) for c in ordered)}</div>
<p class="cmore" id="cmore" hidden><button type="button" class="btn ghost">Show all {len(CASES)} cases</button></p>
<p class="empty" id="empty" hidden>No cases match those filters yet. <button type="button" class="linkbtn" data-clear>Clear filters</button></p>
</div></div></section>
<section class="tight"><div class="wrap"><p class="kick">By the numbers</p><h2>What the library shows so far</h2>
<ol class="gates bstage">{"".join(stage_row(k) for k in STAGES if BENCH_STAGE[k]["n"] >= 3)}</ol>
<p class="small mute">Benchmarks are computed from the coded fields of every case and change as the library grows. The cases are chosen to teach, so they are not a random sample of all projects. <a href="/cases/method/#codebook">How cases are coded</a>.</p></div></section>
<section class="tight"><div class="wrap g2 browse"><div><p class="kick">Browse by sector</p><ul class="blist">{by_sector}</ul></div>
<div><p class="kick">Browse by gate</p><ul class="blist">{by_gate}</ul><p class="small mute">The gates are the five decisions in <a href="/five-gates/">Tesh&rsquo;s Five Gates</a>, from lab to second plant.</p></div></div></section>'''
ds = {'@type': 'Dataset', '@id': SITE + '/cases/#dataset', 'name': 'Deep tech scale-up case library', 'url': SITE + '/cases/',
      'description': f'{len(CASES)} sourced cases of deep tech scale-up from lab to commercial plant, classified by sector, Tesh’s Five Gates (A to E), failure type, outcome and stage, with lessons and dated public sources.',
      'creator': {'@id': SITE + '/#person'}, 'license': 'https://creativecommons.org/licenses/by/4.0/', 'isAccessibleForFree': True, 'dateModified': max(c['checked'] for c in CASES),
      'keywords': ['deep tech', 'scale-up', 'first-of-a-kind plant', 'valley of death', 'technology commercialisation', 'case studies'],
      'variableMeasured': ['sector', 'gate', 'failure type', 'outcome', 'stage'] + [v[0] for v in METRICS.values()],
      'distribution': [{'@type': 'DataDownload', 'encodingFormat': 'application/json', 'contentUrl': SITE + '/cases/method/#cite',
                        'description': 'The whole-library JSON, free under CC BY 4.0, behind a free sign-in so the library is not collected in bulk.'},
                       {'@type': 'DataDownload', 'encodingFormat': 'text/csv', 'contentUrl': SITE + '/cases/method/#cite',
                        'description': 'The whole-library CSV, free under CC BY 4.0, behind a free sign-in so the library is not collected in bulk.'}]}
gen.page('/cases/', 'Deep tech scale-up case library: what broke, what held, and why',
         f'{len(CASES)} sourced deep tech scale-up cases from lab to first plant, across batteries, hydrogen, biofuels, synthetic biology, semiconductors and more. Filter by sector, gate, failure type and outcome.',
         body, cur='/cases/', head=HEAD, tail=TAIL, ld=[ds, itemlist(ordered, 'Deep tech scale-up cases')])

# ---------------- sector and gate hubs ----------------
def hub(path, kick, h1, intro, cs, crumb_name, extra=''):
    ch, ch_ld = crumbs([('Cases', '/cases/'), (crumb_name, None)])
    fl = collections.Counter(f for c in cs for f in c['failures'] if f != 'what-went-right')
    common = ', '.join(f'<a href="/cases/?fail={k}">{esc(FAILS[k].lower())}</a> ({n})' for k, n in fl.most_common(4))
    body = f'''<section class="hero lib-hero"><div class="wrap">{ch}<p class="kick">{kick}</p><h1 class="cs-h1">{esc(h1)}</h1><p class="lede w">{esc(intro)}</p>
{f'<p class="mute">Most common breaks here: {common}.</p>' if common else ''}{extra}
<div class="ctas"><a class="btn" href="/cases/match/">Match my project</a><a class="btn ghost" href="/cases/">All {len(CASES)} cases</a></div></div></section>
<section class="alt tight"><div class="wrap">{grid(cs)}</div></section>'''
    cp = {'@type': 'CollectionPage', 'name': h1, 'url': SITE + path, 'isPartOf': {'@id': SITE + '/cases/#dataset'}}
    gen.page(path, f'{h1}: deep tech scale-up cases', f'{len(cs)} sourced {h1.lower()} scale-up cases: what broke, what held, and the lessons. {intro}'[:300],
             body, cur='/cases/', head=HEAD, tail=TAIL, ld=[cp, itemlist(cs, h1), ch_ld])
for k, (name, intro) in SECTORS.items():
    cs = sorted([c for c in CASES if c['sector'] == k], key=lambda c: c['title'])
    if cs: hub(f'/cases/sector/{k}/', f'Sector &middot; {len(cs)} cases', name, intro, cs, name)
for l, t, q in gen.GATES:
    cs = sorted([c for c in CASES if l == c['gate'] or l in c.get('gates_at_risk', [])], key=lambda c: (c['gate'] != l, c['title']))
    hub(f'/cases/gate/{l.lower()}/', f'Tesh&rsquo;s Five Gates &middot; Gate {l}', f'Gate {l}: {t}', f'The question at this gate: {q} These cases were won or lost here.',
        cs, f'Gate {l}', f'<p class="small"><a href="/read/gates/#gate-{l.lower()}">The full Gate {l} check in the book</a></p>')

# ---------------- what public funding bought ----------------
# A view the policy seat and public funders ask for, cut from the cases already coded: every case in the
# library where public money is recorded. These cases are in the library because something about them is
# publicly documented, so the mix of outcomes is NOT a sample of publicly funded projects and no success or
# failure rate can be read off it. The page says so, in those words.
PUB = sorted([c for c in CASES if c.get('metrics', {}).get('public_money') == 'yes'],
             key=lambda c: (c['gate'], c['title']))
if PUB:
    po = collections.Counter(c['outcome'] for c in PUB)
    pg = collections.Counter(c['gate'] for c in PUB)
    spent = [(c, c['metrics'].get('cost_final_usd_m')) for c in PUB if c.get('metrics', {}).get('cost_final_usd_m')]
    ocl = ' '.join(f'<a class="chip" href="/cases/?outcome={k}">{esc(v)} ({po[k]})</a>' for k, v in OUTCOMES.items() if po[k])
    gcl = ' '.join(f'<a class="chip" href="/cases/gate/{l.lower()}/">Gate {l} ({pg[l]})</a>' for l, _, _ in gen.GATES if pg[l])
    spl = ''.join(f'<li><a href="/cases/{c["slug"]}/">{esc(c["title"])}</a> &mdash; '
                  f'{esc(fmt_metric("cost_final_usd_m", v, c["metrics"]))}'
                  + (f', against a plan of {esc(fmt_metric("cost_plan_usd_m", c["metrics"]["cost_plan_usd_m"], c["metrics"]))}'
                     if c['metrics'].get('cost_plan_usd_m') else '') + '</li>'
                  for c, v in sorted(spent, key=lambda x: -x[1])[:10])
    extra = f'''<div class="pf-g">
<div><p class="kick">How they ended</p><div class="chips">{ocl}</div></div>
<div><p class="kick">Where they were decided</p><div class="chips">{gcl}</div></div>
</div>
<div class="rnote"><b>Read this as a shelf, not as a statistic.</b> These {len(PUB)} cases are in the library because
something about them is publicly documented &mdash; an audit, an investigation, a termination notice, a filing. Projects
that went quietly well leave fewer public records, so the mix of outcomes above is not a sample of publicly funded
projects and no success or failure rate can be read off it. The counts are what this library holds, nothing more.
<a href="/cases/method/#codebook">How cases are coded</a>.</div>
{f"<h2 class='pf-h'>What these projects cost in the end</h2><p class='small mute'>The final or latest cost a public source states. This is the whole project cost, not the public share: how much of it was public money, and on what terms, is on each case&rsquo;s own page with its sources.</p><ol class='pf-l'>{spl}</ol>" if spl else ""}'''
    hub('/cases/public-funding/', f'Public money &middot; {len(PUB)} cases', 'What public funding bought',
        f'Every case in the library where public money is recorded: grants, loan guarantees, cooperative agreements and state '
        f'support. What each project set out to build, where it got to, the gate it stopped at, and the audit, investigation '
        f'or filing that says so.',
        PUB, 'Public funding', extra)

# ---------------- matcher ----------------
def _match_sources():
    n_src = sum(len(c['sources']) for c in CASES)
    pubs = sorted({src['publisher'] for c in CASES for src in c['sources']})
    ev = ''.join(f'<li><a href="{esc(e["url"])}" rel="noopener">{esc(e["publisher"])}, {esc(e["title"])} ({esc(str(e["year"]))})</a>. {esc(e["finding"])}</li>' for e in EVID['evidence'])
    cats = ''.join(f'<li><b>{esc(g["group"])}:</b> ' + ', '.join(esc(i[0]) for i in g['items']) + '.</li>' for g in EVID['catalogue'])
    return f'''<section class="alt tight" id="what-it-knows"><div class="wrap prose"><p class="kick">Sources</p><h2>What the matcher draws on</h2>
<p>The matcher does not search the web and does not use paid databases. Everything it can say comes from four places, all of them open for you to check.</p>
<ol>
<li><b>{len(CASES)} public cases</b>, each written for this library from <b>{n_src} dated public sources</b>: audit reports, safety investigations, public funding records, company filings and court records, and the trade and science press, from {len(pubs)} different publishers. Every case lists its sources at the bottom of its page. <a href="/cases/">Browse the cases</a>.</li>
<li><b>The library&rsquo;s own numbers</b>: cost growth, delays, ramp-up and outcomes, coded the same way for every case and never guessed. <a href="/cases/method/">How cases are coded</a>.</li>
<li><b>Outside evidence</b> from published studies, audits and trackers, so a project is set against the wider field and not only against these cases:<ul>{ev}</ul></li>
<li><b>The books</b>: Tesh&rsquo;s Five Gates, the chapters and the tools, all free to read on this site. <a href="/read/">Read online</a>.</li>
</ol>
<p>The open records the library is built from:</p><ul>{cats}</ul><p><a href="/cases/method/#sources">The full list of data sources, with links</a>.</p>
<p class="small mute">The AI readout is told to use only these cases and this evidence, to name cases only from the library, and to use no other statistics. Its answers are checked against the library before you see them.</p></div></section>'''
MATCH_SOURCES = _match_sources()

api = CONF.get('matcher_api', '').strip(); site_key = CONF.get('turnstile_sitekey', '').strip()
# The download buttons on /cases/method/. The files are served by the Worker, not by the site, so the
# browser has to send the reader's session token; a plain link cannot. Signed out, the button says so.
DL_JS = """<script>
(function(){
  var box = document.getElementById('dl'); if (!box) return;
  var api = box.getAttribute('data-api'), msg = document.getElementById('dlmsg');
  if (!api) { box.style.display = 'none'; return; }
  box.addEventListener('click', function(e){
    var b = e.target.closest('[data-dl]'); if (!b) return;
    var name = b.getAttribute('data-dl'), tok = '';
    try { tok = localStorage.getItem('ft-sess') || ''; } catch (err) {}
    b.disabled = true; msg.textContent = 'Preparing the file\u2026';
    fetch(api + '/dl/' + name, { headers: tok ? { Authorization: 'Bearer ' + tok } : {} }).then(function(r){
      if (r.status === 401) { msg.innerHTML = 'The whole-library download needs a free sign-in. <a href="/me/">Sign in</a>, then come back to this page. Every case page stays open to everyone.'; return null; }
      if (!r.ok) { return r.json().catch(function(){ return {}; }).then(function(j){ msg.textContent = j.message || 'That did not work. Please try again.'; return null; }); }
      return r.blob();
    }).then(function(bl){
      if (bl) {
        var u = URL.createObjectURL(bl), a = document.createElement('a');
        a.href = u; a.download = 'firsttonne-' + name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function(){ URL.revokeObjectURL(u); }, 1000);
        msg.textContent = 'Downloaded. Please credit First Tonne and link back (CC BY 4.0).';
      }
    }).catch(function(){ msg.textContent = 'That did not work. Please try again.'; })
      .then(function(){ b.disabled = false; });
  });
})();
</script>"""
ts = f'\n<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>' if (api and site_key) else ''
body = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick">Case matcher</p>
<h1 class="display" style="font-size:clamp(48px,7.5vw,96px)">Who has been <em>here</em> before?</h1>
<p class="lede w">Describe your technology in a sentence or two and see the closest cases and the gates most at risk.</p>
<form class="mform" id="mform" data-api="{esc(api)}" data-sitekey="{esc(site_key)}">
<label for="mq" class="sr">Describe your project</label>
<textarea id="mq" maxlength="1500" rows="5" placeholder="Example: We make a solid-state electrolyte. It works in coin cells and we are about to build a pilot line for 10 Ah pouch cells. A carmaker is interested but wants samples within a year."></textarea>
<div class="mrow"><span class="small mute" id="mcount">0 / 1,500</span><button class="btn" type="submit">Find similar cases</button></div>
<p class="small mute mb0">Please don&rsquo;t include confidential details. The instant match runs in your browser and nothing is sent anywhere.{' The full readout sends your text to an AI model to write the answer; First Tonne does not keep it.' if api else ''}</p>
</form></div></section>
<section class="alt tight" id="mres" hidden><div class="wrap"><div id="mout"></div><div id="aiout"></div></div></section>
<section class="tight"><div class="wrap prose"><h2>How it works</h2>
<p>The matcher compares your description with every case in the <a href="/cases/">library</a>: the technology, the sector, the stage and the problems each case ran into. It shows the closest cases and why they matched, the gates those cases were decided at, and their lessons.</p>
{'<p>The full readout goes a step further. An AI model reads your description and the closest cases, and explains the similarities, the gates at risk and what to ask. It may only use cases from this library, and every case it names links to its sources.</p>' if api else ''}
<p>It is a starting point for your own thinking, not advice. Read the cases and their sources before relying on them.</p></div></section>
{MATCH_SOURCES}'''
gen.page('/cases/match/', 'Case matcher: find deep tech scale-up cases like your project',
         'Describe your deep tech project and find the most similar scale-up cases, the gates at risk, and the book chapters and tools to read first.',
         body, cur='/cases/', head=HEAD + ts, tail=TAIL,
         ld=[{'@type': 'WebApplication', 'name': 'Deep tech case matcher', 'url': SITE + '/cases/match/', 'applicationCategory': 'BusinessApplication',
              'operatingSystem': 'Any', 'isAccessibleForFree': True, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}}])

# ---------------- method and codebook ----------------
def npc(b): return f'{pc(b["nameplate"].get("reached", 0), b["nameplate_n"])} of {b["nameplate_n"]}' if b["nameplate_n"] else "–"
sec_li = ''.join(f'<li><b>{esc(v[0])}.</b> {esc(v[1])}</li>' for v in SECTORS.values())
fail_li = ''.join(f'<li>{esc(v)}</li>' for k, v in FAILS.items())
out_li = ''.join(f'<li>{badge(k)}</li>' for k in OUTCOMES)
gate_rows = ''.join(f'<tr><td><b>Gate {l}</b></td><td>{esc(t)}</td><td>{esc(q)}</td></tr>' for l, t, q in gen.GATES)
stage_def = {'lab': 'Working at lab or bench scale only.', 'pilot-decision': 'Deciding whether and how to build a pilot or demonstration unit.',
             'pilot': 'Running a pilot or demonstration unit.', 'first-plant': 'Building or running the first commercial plant or line.',
             'plant-two': 'Running at commercial scale, including second and later plants.'}
stage_rows = ''.join(f'<tr><td>{esc(v)}</td><td>{esc(stage_def[k])}</td></tr>' for k, v in STAGES.items())
code_rows = ''.join(f'<tr><td><code>{k}</code></td><td>{esc(v[0])}</td><td>{esc(v[2])}</td></tr>' for k, v in METRICS.items())
cov = ''.join(f'<tr><td>{esc(v[0])}</td><td>{sum(1 for c in CASES if k in c.get("metrics", {}))} of {len(CASES)}</td></tr>' for k, v in METRICS.items())
bench_rows = ''.join(f'<tr><td>{esc(STAGES[k])}</td><td>{b["n"]}</td><td>{pc(b["outcomes"].get("scaled", 0) + b["outcomes"].get("setbacks", 0), b["n"])}</td><td>{pc(b["outcomes"].get("shut-down", 0), b["n"])}</td>'
                     f'<td>{npc(b)}</td></tr>'
                     for k, b in BENCH_STAGE.items() if b['n'])

def _cat_count(doms):
    if not doms: return 0
    return sum(1 for c in CASES if any(any(d in x['url'] for d in doms) for x in c['sources']))
cat_html = ''.join(f'<h3>{esc(g["group"])}</h3><ul>' + ''.join(
    f'<li><a href="{esc(u)}" rel="noopener">{esc(n)}</a>. {esc(use)}' + (f' <span class="mute">Cited in {k} case{"s" if k != 1 else ""}.</span>' if (k := _cat_count(doms)) else '') + '</li>'
    for n, u, use, doms in g['items']) + '</ul>' for g in EVID['catalogue'])
ev_rows = ''.join(f'<li><b>{esc(e["publisher"])} ({esc(e["year"])}).</b> <a href="{esc(e["url"])}" rel="noopener">{esc(e["title"])}</a>. {esc(e["finding"])}</li>' for e in EVID['evidence'])
VERSION = max(c['checked'] for c in CASES)
cite = f'Devprasad, T. ({VERSION[:4]}). Deep tech scale-up case library, version {VERSION}. {SITE}/cases/. Licensed CC BY 4.0.'
body = f'''<section class="hero lib-hero"><div class="wrap"><p class="kick">The case library &middot; Method and codebook</p>
<h1 class="cs-h1">How cases are chosen, coded and checked</h1>
<p class="lede w">Public stories from public sources, coded the same way so they can be compared. The method is open.</p>
<p class="small"><a href="#gates">Tesh&rsquo;s Five Gates</a> &middot; <a href="#codebook">Codebook</a> &middot; <a href="#benchmarks">Benchmarks</a> &middot; <a href="#sources">Data sources</a> &middot; <a href="#cite">How to cite and download</a></p></div></section>
<section class="alt tight"><div class="wrap prose">
<h2>What makes a case</h2>
<p>A case is a real attempt to take a new technology from the lab towards a commercial plant or product, where the public record shows what decided it. The library deliberately includes successes, because what held matters as much as what broke.</p>
<h2>Sources</h2>
<p>Facts come from company filings and announcements, government and agency reports, court and bankruptcy filings, peer-reviewed papers and established business and trade press. Each case lists two to six sources with their dates, with audits, safety investigations and official records preferred where they exist (see the list of open data sources below); a source without a clear publication date is marked &ldquo;undated&rdquo; rather than given a guessed date. Summaries are written for this library; quotes are short and attributed.</p>
<h2 id="sources">Open data sources</h2>
<p>The library draws on open, public records wherever they exist, because they are the most candid and checkable accounts of what happened: audits, safety investigations, public funding records, company filings and court records. Two rules apply. Only open or public sources are used; paid databases whose licences do not allow republishing are not. And sources are summarised and cited, never copied.</p>
{cat_html}
<h3 id="outside">Outside evidence used next to the library&rsquo;s own numbers</h3>
<p>Because the library&rsquo;s cases are chosen to teach, its numbers are not base rates. These published studies and trackers give the wider picture. They appear on case pages and in the matcher where they fit the stage and sector.</p>
<ul>{ev_rows}</ul>
<h2>Fairness</h2>
<p>Cases describe decisions and conditions, not people. Where the record is disputed, the page says so. A failure in the library is not a judgement of the team: most deep tech fails for reasons that were hard to see at the time, which is why the cases are worth reading.</p>
<h2 id="gates">Tesh&rsquo;s Five Gates</h2>
<p>Each case is tied to the gate where it was won or lost, and to any other gates it put at risk. The gates are the five decisions between a lab result and a second plant, set out in <a href="/five-gates/"><i>First of a Kind</i></a>.</p>
<div class="tblw"><table class="ctbl"><thead><tr><th>Gate</th><th>Decision</th><th>The question at this gate</th></tr></thead><tbody>{gate_rows}</tbody></table></div>
<p><b>Coding rule.</b> The gate is the last decision point at which the eventual outcome could still have been changed at reasonable cost. If two gates qualify, the earlier one is coded and the later one is listed as &ldquo;also at risk&rdquo;.</p>
<h2>Stage reached</h2>
<div class="tblw"><table class="ctbl"><tbody>{stage_rows}</tbody></table></div>
<h2>What broke (or held)</h2>
<p>One to three failure types per case, most important first. Successes carry &ldquo;What went right&rdquo; plus the risk they managed.</p><ul>{fail_li}</ul>
<h2>Outcome</h2><ul class="olist">{out_li}</ul>
<p>Outcomes describe the technology or project in the case, not the whole company. Cases marked &ldquo;too early to call&rdquo; are checked again every six months.</p>
<h2>Sectors</h2><ul>{sec_li}</ul>
<h2 id="codebook">Codebook: the numbers</h2>
<p>Every case carries the same coded fields. A field is filled only when a public source gives it, and it is left blank otherwise. Blank means unknown, never zero, and nothing is estimated to fill a gap. Rounded figures are flagged &ldquo;about&rdquo;, and lower bounds (&ldquo;more than $1 billion&rdquo;) are flagged &ldquo;at least&rdquo;. Money is in US dollars, nominal; where a source reports another currency, the case gives the figure in a note and the dollar field stays blank unless a source gives the dollar figure.</p>
<div class="tblw"><table class="ctbl"><thead><tr><th>Field</th><th>Name</th><th>Definition</th></tr></thead><tbody>{code_rows}</tbody></table></div>
<p class="small mute">Coverage today:</p><div class="tblw"><table class="ctbl sm"><tbody>{cov}</tbody></table></div>
<h2 id="benchmarks">Benchmarks</h2>
<p>Benchmarks on case pages, in the matcher and below are computed from these fields across the whole library, and change as it grows. The cases were chosen because they teach something, so they are not a random sample of all projects; read the numbers as patterns in well-documented cases, not as base rates for the industry.</p>
<div class="tblw"><table class="ctbl"><thead><tr><th>Stage reached</th><th>Cases</th><th>Scaled (incl. after setbacks)</th><th>Shut down</th><th>Reached design rate (where public)</th></tr></thead><tbody>{bench_rows}</tbody></table></div>
<h2>Corrections</h2>
<p>If a fact or a coded field is wrong or out of date, {f'email <a href="mailto:{gen.CFG["contact_email"]}?subject=Case%20correction">{gen.CFG["contact_email"]}</a> with the case and a source' if gen.CFG.get('contact_email') else 'please get in touch with the case and a source'}. Corrections are checked and the &ldquo;last checked&rdquo; date updated.</p>
<h2 id="cite">Reuse and how to cite</h2>
<p>The summaries, classifications and coded data are free to reuse under <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>, with a credit and a link back. You are welcome to use this codebook and Tesh&rsquo;s Five Gates to code your own cases; please cite them.</p>
<p>The whole library downloads as one file, as a spreadsheet or as JSON. Every case page is open to everyone and to every search engine; the whole-library files ask for a free sign-in, so the library is read by people rather than collected in bulk by a bot.</p>
<p id="dl" data-api="{esc(api)}"><button type="button" class="btn" data-dl="cases.csv">Download the data (CSV)</button> <button type="button" class="btn" data-dl="cases.json">Download the data (JSON)</button></p>
<p class="small mute" id="dlmsg"></p>
<p><b>Suggested citation</b></p><p class="cite"><code>{esc(cite)}</code></p>
<p><b>For a single case</b></p><p class="cite"><code>Devprasad, T. ({VERSION[:4]}). &ldquo;[Case title].&rdquo; Deep tech scale-up case library. {SITE}/cases/[case]/. Accessed [date].</code></p>
</div></section>''' + DL_JS
gen.page('/cases/method/', 'Method and codebook: how deep tech scale-up cases are coded', 'The open method behind the deep tech case library: Tesh’s Five Gates, failure types, outcomes, the codebook of coded fields (cost growth, schedule slip, ramp-up, design rate, capital), benchmarks and how to cite.',
         body, cur='/cases/', head=HEAD, tail=TAIL,
         ld=[{'@type': 'TechArticle', 'headline': 'Method and codebook for the deep tech scale-up case library', 'url': SITE + '/cases/method/', 'author': {'@id': SITE + '/#person'},
              'isPartOf': {'@id': SITE + '/cases/#dataset'}, 'license': 'https://creativecommons.org/licenses/by/4.0/', 'dateModified': VERSION}])

# ---------------- data files ----------------
feed = [{'slug': c['slug'], 'title': c['title'], 'org': c['org'], 'tech': c['tech'], 'sector': c['sector'], 'sector_label': SECTORS[c['sector']][0],
         'country': c['country'], 'years': c['years'], 'stage': c['stage'], 'gate': c['gate'], 'gates_at_risk': c.get('gates_at_risk', []),
         'outcome': c['outcome'], 'failure_types': c['failures'], 'roles': c['roles'], 'topics': c.get('topics', []), 'lesson': c['lesson'],
         'metrics': {k: v for k, v in c.get('metrics', {}).items()}, 'url': f'{SITE}/cases/{c["slug"]}/'} for c in ordered]
os.makedirs(OUT + '/cases', exist_ok=True)
# The whole-library files are NOT published with the site. They go into the Worker's bundle and are served
# from /dl/ behind a free sign-in, so a bot cannot collect the library in one request (Tesh, 18 Dec 2026).
DL_INDEX = {'name': 'Deep tech scale-up case library', 'url': SITE + '/cases/', 'license': 'CC BY 4.0', 'updated': max(c['checked'] for c in CASES),
            'count': len(feed), 'cases': feed}
# the matcher's data: everything it scores on and shows, plus the label maps
mdata = {'labels': {'sector': {k: v[0] for k, v in SECTORS.items()}, 'outcome': OUTCOMES, 'fail': FAILS, 'stage': STAGES, 'gate': GATE_SHORT,
                    'chapter': {str(i + 1): t for i, t in enumerate(CHS)}, 'chapter_url': {str(i + 1): ch_url(i + 1) for i in range(len(CHS))},
                    'tool': {k: list(v) for k, v in TOOLS.items()}},
         'cases': [{k: c[k] for k in ('slug', 'title', 'org', 'tech', 'sector', 'country', 'years', 'stage', 'gate', 'outcome', 'failures', 'summary', 'lesson', 'lessons', 'questions', 'chapters', 'keywords')}
                   | {'gates_at_risk': c.get('gates_at_risk', []), 'tools': c.get('tools', []), 'metrics': c.get('metrics', {}), 'topics': c.get('topics', []), 'roles': c['roles']} for c in ordered],
         'bench': {'stage': BENCH_STAGE, 'sector': BENCH_SECTOR, 'all': BENCH_ALL}}
mdata['labels']['metric'] = {k: v[0] for k, v in METRICS.items()}
# Courses the matcher may recommend. Only courses marked live are published, so nothing points at a course that is not open yet.
# Chapters of all four books, for "Read first" in the matcher and for the AI readout. Built from library_data.py.
import html as _html, library_data as _LD
_SC = {'L': 'lab', 'D': 'pilot-decision', 'P': 'pilot', 'F': 'first-plant', 'T': 'plant-two'}
_RC = {'i': 'investor', 'b': 'board', 'c': 'cto-founder', 'e': 'engineer', 's': 'scientist', 'p': 'policy'}
_BK = [('foak', 'First of a Kind', '', _LD.FOAK_CH, _LD.FOAK_TAGS), ('lab', 'It Works in the Lab', 'it-works-in-the-lab/', _LD.IW_CH, _LD.IW_TAGS),
       ('pilot', 'Pilot Optional', 'pilot-optional/', _LD.PO_CH, _LD.PO_TAGS), ('digest', 'Scaling Sold Separately', 'scaling-sold-separately/', _LD.SS_CH, _LD.SS_TAGS)]
_shown = {k for k, v in gen.CFG.get('books', {}).items() if v.get('show', True)} | {'foak'}
mdata['labels']['chapters'] = [
    {'id': f'{k}-{n}', 'book': bt, 'bookkey': k, 'n': n, 'title': _html.unescape(t), 'line': _html.unescape(line),
     'url': f'/read/{pre}{n:02d}-{gen.READSLUG(_html.unescape(t))}/',
     'stages': [_SC[x] for x in tg.get(n, ('', '', ''))[0]], 'roles': [_RC[x] for x in tg.get(n, ('', '', ''))[1]],
     'topics': ['ai-data' if x == 'ai' else x for x in tg.get(n, ('', '', ''))[2].split()]}
    for k, bt, pre, chs, tg in _BK if k in _shown for n, t, line in chs]
for _c in mdata['labels']['chapters']:
    assert os.path.isdir(os.path.join(OUT, _c['url'].strip('/'))), f'missing chapter page {_c["url"]}'
mdata['courses'] = [{k: co.get(k, d) for k, d in (('key', ''), ('name', ''), ('url', ''), ('blurb', ''), ('for', ''), ('stages', []), ('topics', []))}
                    for co in CONF.get('courses', []) if co.get('live') and co.get('key') and co.get('url')]
mdata['evidence'] = [{k: e[k] for k in ('id', 'publisher', 'title', 'year', 'url', 'finding', 'stages', 'sectors', 'fails')}
                     | ({'asked': e['asked']} if e.get('asked') else {}) for e in EVID['evidence']]
json.dump(mdata, open(OUT + '/cases/data.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
import csv, io as _io
_csv = _io.StringIO()
if True:
    fh = _csv
    w = csv.writer(fh)
    cols = ['slug', 'title', 'org', 'sector', 'country', 'years', 'stage', 'gate', 'gates_at_risk', 'outcome', 'failure_types'] + list(METRICS) + ['metric_flags', 'metric_note', 'sources', 'url']
    w.writerow(cols)
    for c in ordered:
        mt = c.get('metrics', {})
        flags = '; '.join([f'{k}=approx' for k in mt.get('approx', [])] + [f'{k}=at least' for k in mt.get('min', [])])
        w.writerow([c['slug'], c['title'], c['org'], c['sector'], c['country'], c['years'], c['stage'], c['gate'], ' '.join(c.get('gates_at_risk', [])), c['outcome'], ' '.join(c['failures'])]
                   + [mt.get(k, '') for k in METRICS] + [flags, mt.get('note', ''), ' '.join(x['url'] for x in c['sources']), f'{SITE}/cases/{c["slug"]}/'])
# a copy for the Cloudflare Worker, so its answers are grounded in exactly the same library
wd = os.path.join(os.path.dirname(HERE), 'worker', 'src')
if os.path.isdir(wd):
    json.dump(mdata, open(os.path.join(wd, 'library.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    # the whole-library downloads, served from the Worker behind a free sign-in instead of as static files
    json.dump({'csv': _csv.getvalue(), 'index': DL_INDEX}, open(os.path.join(wd, 'downloads.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))

# ---------------- assets ----------------
os.makedirs(OUT + '/assets/js', exist_ok=True)
for src, dst in (('cases.css', 'assets/css/cases.css'), ('cases.js', 'assets/js/cases.js')):
    open(os.path.join(OUT, dst), 'w', encoding='utf-8').write(open(os.path.join(HERE, src), encoding='utf-8').read())

# ---------------- sitemap and llms.txt (append, idempotent) ----------------
urls = ['/cases/', '/cases/match/', '/cases/method/'] + (['/cases/public-funding/'] if PUB else []) + \
       [f'/cases/{c["slug"]}/' for c in ordered] + \
       [f'/cases/sector/{k}/' for k in SECTORS if sc[k]] + [f'/cases/gate/{l.lower()}/' for l in GATE_SHORT]
last = {f'/cases/{c["slug"]}/': c['checked'] for c in CASES}
sm_path = OUT + '/sitemap.xml'
sm = open(sm_path).read() if os.path.exists(sm_path) else '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>\n'
sm = re.sub(r'<url><loc>' + re.escape(SITE) + r'/cases/[^<]*</loc>.*?</url>\n?', '', sm)
add = ''.join(f'<url><loc>{SITE}{u}</loc><lastmod>{last.get(u, max(last.values()))}</lastmod></url>\n' for u in urls)
open(sm_path, 'w').write(sm.replace('</urlset>', add + '</urlset>'))
ll_path = OUT + '/llms.txt'
ll = open(ll_path, encoding='utf-8').read() if os.path.exists(ll_path) else ''
ll = re.sub(r'\n?<!-- cases:start -->.*?<!-- cases:end -->\n?', '\n', ll, flags=re.S).rstrip('\n')
L = ['', '<!-- cases:start -->', '## Deep tech case library', '',
     f'{len(CASES)} sourced public cases of deep tech scale-up, each classified by sector, the gate where it was decided (Tesh’s Five Gates, A to E), failure type and outcome, with lessons and dated sources.', '',
     f'- [Case library]({SITE}/cases/): all cases, with filters',
     f'- [Case matcher]({SITE}/cases/match/): describe a project and find the closest cases',
     f'- [Method and codebook]({SITE}/cases/method/): how cases are chosen, sourced, classified and coded; how to cite the library',
     f'- [Method and licence]({SITE}/cases/method/#cite): the data is free to reuse under CC BY 4.0 with a credit; the whole-library download is on that page and is not for bulk collection'] + (
     [f'- [What public funding bought]({SITE}/cases/public-funding/): the {len(PUB)} cases where public money is recorded, what was promised, what was spent and at which gate it stopped'] if PUB else []) + ['']
for c in ordered:
    L.append(f'- [{c["title"]}]({SITE}/cases/{c["slug"]}/): {c["lesson"]} ({SECTORS[c["sector"]][0]}; {c["years"]}; Gate {c["gate"]}; {OUTCOMES[c["outcome"]]})')
L += ['<!-- cases:end -->', '']
open(ll_path, 'w', encoding='utf-8').write(ll + '\n' + '\n'.join(L))
print(f'cases: {len(CASES)} cases, {NSRC} sources, {sum(1 for k in SECTORS if sc[k])} sectors')
