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
V = '1'  # bump to bust caches of cases.css / cases.js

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
 ('investor', 'Investors'), ('board', 'Boards and executives'), ('cto-founder', 'CTOs and founders'), ('engineer', 'Engineers'),
 ('scientist', 'Scientists'), ('policy', 'Policy and public funders')])
TOPICS = collections.OrderedDict([('money', 'Money and funding'), ('customers', 'Customers'), ('safety', 'Safety'), ('ip', 'IP'), ('team', 'The team'), ('ai-data', 'AI and data')])
TOOLS = collections.OrderedDict([
 ('scorecard', ('Tesh’s Five Gates scorecard', '/scorecard/')), ('tea', ('TEA starter template', '/tools/')),
 ('checklists', ('Gate checklists', '/read/gates/')), ('diligence', ('Diligence quick list', '/tools/')),
 ('decision-paper', ('Decision paper with kill criteria', '/tools/')), ('ai-map', ('AI tool map by stage', '/tools/'))])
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
    m = BANNED.search(json.dumps(c, ensure_ascii=False))
    assert not m, f'{f}: banned name "{m.group(0)}" (employers, UAE and GCC stay out of the library)'
    CASES.append(c)
BYSLUG = {c['slug']: c for c in CASES}
NSRC = sum(len(c['sources']) for c in CASES)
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
    body = f'''<section class="hero cs-hero"><div class="wrap">{ch}
<p class="kick">Deep tech case &middot; {esc(sec_name)} &middot; {esc(c["years"])}</p>
<h1 class="cs-h1">{esc(c["title"])}</h1>
<div class="cs-badges">{badge(c["outcome"])}{gchip(c["gate"])}<span class="stg">{esc(STAGES[c["stage"]])}</span></div>
<p class="lede cs-lede">{esc(c["summary"])}</p>
</div></section>
<section class="alt tight"><div class="wrap cs-grid">
<div class="cs-main">
<h2>What happened</h2><ol class="tl">{tl}</ol>
<h2>Where it was decided</h2>{gate_txt}
<h3 class="cs-h3">What broke{' or held' if c['outcome'] in ('scaled', 'setbacks') else ''}</h3><ul class="ftags">{fails}</ul>
<h2>Lessons</h2><ol class="lessons">{lessons}</ol>
<h2>Ask of your own project</h2><ul class="ticks qs">{qs}</ul>
</div>
<aside class="cs-side"><div class="card"><h2 class="side-h">At a glance</h2><dl class="facts">{dl}</dl></div>
<div class="card"><h2 class="side-h">In the book</h2><ul class="side-l">{chaps}</ul>{f'<h2 class="side-h">Tools</h2><ul class="side-l">{tools}</ul>' if tools else ''}
<h2 class="side-h">Most useful to</h2><p class="small mb0">{esc(roles)}.</p></div>
<div class="card match-cta"><h2 class="side-h">Working on something similar?</h2><p class="small">Describe your project and see which cases are closest to it.</p><a class="btn sm" href="/cases/match/">Match my project</a></div>
</aside></div></section>
<section class="tight"><div class="wrap"><p class="kick">Similar cases</p>{grid(sim)}</div></section>
<section class="alt tight"><div class="wrap cs-src"><h2>Sources</h2><ol class="srcs">{srcs}</ol>
<p class="small mute">Facts last checked {esc(fdate(c["checked"]))}. Summaries are written for this library from the public sources above. {f'Spotted an error? <a href="mailto:{gen.CFG["contact_email"]}?subject=Case%20correction:%20{esc(c["slug"])}">Send a correction</a>.' if gen.CFG.get('contact_email') else ''} <a href="/cases/method/">How cases are chosen</a>.</p></div></section>'''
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
  + f'<p class="fcount" aria-live="polite"><span id="shown">{len(CASES)}</span> of {len(CASES)} cases <button type="button" class="linkbtn" id="clear" hidden>Clear filters</button></p></div>')
by_sector = ''.join(f'<li><a href="/cases/sector/{k}/">{esc(v[0])}</a> <span>{sc[k]}</span></li>' for k, v in SECTORS.items() if sc[k])
by_gate = ''.join(f'<li><a href="/cases/gate/{l.lower()}/"><b>Gate {l}</b> {esc(t)}</a> <span>{gc[l]}</span></li>' for l, t in GATE_SHORT.items())
nsec = sum(1 for k in SECTORS if sc[k])
ordered = sorted(CASES, key=lambda c: (list(SECTORS).index(c['sector']), c['title']))
body = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick">The deep tech case library &middot; Free &middot; Sourced</p>
<h1 class="display" style="font-size:clamp(52px,8vw,104px)">Scale-up <em>cases.</em></h1>
<p class="lede w">{len(CASES)} public stories of deep tech going from the lab to the plant, and what decided them. Each one is tied to the gate where it was won or lost, with the lessons, the questions to ask of your own project, and every source linked and dated.</p>
<div class="stats lib-stats"><div><b>{len(CASES)}</b><span>cases</span></div><div><b>{nsec}</b><span>sectors</span></div><div><b>{NSRC}</b><span>sources</span></div><div><b>5</b><span>gates</span></div></div>
<div class="ctas"><a class="btn" href="/cases/match/">Match my project</a><a class="btn ghost" href="/cases/method/">How cases are chosen</a></div>
</div></section>
<section class="alt tight" id="library"><div class="wrap">{filters}
<div class="cgrid" id="cgrid">{''.join(card(c) for c in ordered)}</div>
<p class="empty" id="empty" hidden>No cases match those filters yet. <button type="button" class="linkbtn" data-clear>Clear filters</button></p>
</div></section>
<section class="tight"><div class="wrap g2 browse"><div><p class="kick">Browse by sector</p><ul class="blist">{by_sector}</ul></div>
<div><p class="kick">Browse by gate</p><ul class="blist">{by_gate}</ul><p class="small mute">The gates are the five decisions in <a href="/five-gates/">Tesh&rsquo;s Five Gates</a>, from lab to second plant.</p></div></div></section>'''
ds = {'@type': 'Dataset', '@id': SITE + '/cases/#dataset', 'name': 'Deep tech scale-up case library', 'url': SITE + '/cases/',
      'description': f'{len(CASES)} sourced cases of deep tech scale-up from lab to commercial plant, classified by sector, Tesh’s Five Gates (A to E), failure type, outcome and stage, with lessons and dated public sources.',
      'creator': {'@id': SITE + '/#person'}, 'license': 'https://creativecommons.org/licenses/by/4.0/', 'isAccessibleForFree': True, 'dateModified': max(c['checked'] for c in CASES),
      'keywords': ['deep tech', 'scale-up', 'first-of-a-kind plant', 'valley of death', 'technology commercialisation', 'case studies'],
      'variableMeasured': ['sector', 'gate', 'failure type', 'outcome', 'stage'],
      'distribution': [{'@type': 'DataDownload', 'encodingFormat': 'application/json', 'contentUrl': SITE + '/cases/index.json'}]}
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

# ---------------- matcher ----------------
api = CONF.get('matcher_api', '').strip(); site_key = CONF.get('turnstile_sitekey', '').strip()
ts = f'\n<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>' if (api and site_key) else ''
body = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick">Case matcher &middot; Free &middot; No sign-up</p>
<h1 class="display" style="font-size:clamp(48px,7.5vw,96px)">Who has been <em>here</em> before?</h1>
<p class="lede w">Describe your technology and where it is now, in a sentence or two. The matcher finds the closest cases in the library, the gates most at risk and the chapters and tools to read first.</p>
<form class="mform" id="mform" data-api="{esc(api)}" data-sitekey="{esc(site_key)}">
<label for="mq" class="sr">Describe your project</label>
<textarea id="mq" maxlength="1500" rows="5" placeholder="Example: We make a solid-state electrolyte. It works in coin cells and we are about to build a pilot line for 10 Ah pouch cells. A carmaker is interested but wants samples within a year."></textarea>
<div class="mrow"><span class="small mute" id="mcount">0 / 1,500</span><button class="btn" type="submit">Find similar cases</button></div>
<p class="small mute mb0">Please don&rsquo;t include confidential details. The instant match runs in your browser and nothing is sent anywhere.{' The full readout sends your text to an AI model to write the answer; teshiele.com does not keep it.' if api else ''}</p>
</form></div></section>
<section class="alt tight" id="mres" hidden><div class="wrap"><div id="mout"></div><div id="aiout"></div></div></section>
<section class="tight"><div class="wrap prose"><h2>How it works</h2>
<p>The matcher compares your description with every case in the <a href="/cases/">library</a>: the technology, the sector, the stage and the problems each case ran into. It shows the closest cases and why they matched, the gates those cases were decided at, and their lessons.</p>
{'<p>The full readout goes a step further. An AI model reads your description and the closest cases, and explains the similarities, the gates at risk and what to ask. It may only use cases from this library, and every case it names links to its sources.</p>' if api else ''}
<p>It is a starting point for your own thinking, not advice. Read the cases and their sources before relying on them.</p></div></section>'''
gen.page('/cases/match/', 'Case matcher: find deep tech scale-up cases like your project',
         'Describe your deep tech project and find the most similar scale-up cases, the gates at risk, and the book chapters and tools to read first. Free, no sign-up.',
         body, cur='/cases/', head=HEAD + ts, tail=TAIL,
         ld=[{'@type': 'WebApplication', 'name': 'Deep tech case matcher', 'url': SITE + '/cases/match/', 'applicationCategory': 'BusinessApplication',
              'operatingSystem': 'Any', 'isAccessibleForFree': True, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}}])

# ---------------- method ----------------
sec_li = ''.join(f'<li><b>{esc(v[0])}.</b> {esc(v[1])}</li>' for v in SECTORS.values())
fail_li = ''.join(f'<li>{esc(v)}</li>' for k, v in FAILS.items())
out_li = ''.join(f'<li>{badge(k)}</li>' for k in OUTCOMES)
body = f'''<section class="hero lib-hero"><div class="wrap"><p class="kick">The case library &middot; Method</p>
<h1 class="cs-h1">How cases are chosen and checked</h1>
<p class="lede w">Every case is a public story, told from public sources, with each source linked and dated on the page.</p></div></section>
<section class="alt tight"><div class="wrap prose">
<h2>What makes a case</h2>
<p>A case is a real attempt to take a new technology from the lab towards a commercial plant or product, where the public record shows what decided it. About a third of the library are successes, because what held matters as much as what broke.</p>
<h2>Sources</h2>
<p>Facts come from company filings and announcements, government and agency reports, court and bankruptcy filings, peer-reviewed papers and established business and trade press. Each case lists two to five sources with their dates. Summaries are written for this library; quotes are short and attributed.</p>
<h2>Fairness</h2>
<p>Cases describe decisions and conditions, not people. Where the record is disputed, the page says so. A failure in the library is not a judgement of the team: most deep tech fails for reasons that were hard to see at the time, which is why the cases are worth reading.</p>
<h2>How cases are classified</h2>
<p><b>Gate.</b> The decision in <a href="/five-gates/">Tesh&rsquo;s Five Gates</a> where the case was won or lost, plus any other gates it put at risk: {'; '.join(f'Gate {l}, {t.lower()}' for l, t in GATE_SHORT.items())}.</p>
<p><b>What broke.</b></p><ul>{fail_li}</ul>
<p><b>Outcome.</b></p><ul class="olist">{out_li}</ul>
<p>Cases marked &ldquo;too early to call&rdquo; are checked again every six months.</p>
<p><b>Sectors.</b></p><ul>{sec_li}</ul>
<h2>Corrections</h2>
<p>If a fact is wrong or out of date, {f'email <a href="mailto:{gen.CFG["contact_email"]}?subject=Case%20correction">{gen.CFG["contact_email"]}</a> with the case and a source' if gen.CFG.get('contact_email') else 'please get in touch with the case and a source'}. Corrections are checked and the &ldquo;last checked&rdquo; date updated.</p>
<h2>Reuse</h2>
<p>The library&rsquo;s summaries and classifications are free to reuse under <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>, with a link back to the case page. The data is at <a href="/cases/index.json">/cases/index.json</a>.</p>
</div></section>'''
gen.page('/cases/method/', 'How the deep tech case library is built', 'How cases in the deep tech scale-up library are chosen, sourced, classified by gate, failure type and outcome, and corrected.',
         body, cur='/cases/', head=HEAD, tail=TAIL)

# ---------------- data files ----------------
feed = [{'slug': c['slug'], 'title': c['title'], 'org': c['org'], 'tech': c['tech'], 'sector': c['sector'], 'sector_label': SECTORS[c['sector']][0],
         'country': c['country'], 'years': c['years'], 'stage': c['stage'], 'gate': c['gate'], 'gates_at_risk': c.get('gates_at_risk', []),
         'outcome': c['outcome'], 'failure_types': c['failures'], 'roles': c['roles'], 'topics': c.get('topics', []), 'lesson': c['lesson'],
         'url': f'{SITE}/cases/{c["slug"]}/'} for c in ordered]
os.makedirs(OUT + '/cases', exist_ok=True)
json.dump({'name': 'Deep tech scale-up case library', 'url': SITE + '/cases/', 'license': 'CC BY 4.0', 'updated': max(c['checked'] for c in CASES),
           'count': len(feed), 'cases': feed}, open(OUT + '/cases/index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
# the matcher's data: everything it scores on and shows, plus the label maps
mdata = {'labels': {'sector': {k: v[0] for k, v in SECTORS.items()}, 'outcome': OUTCOMES, 'fail': FAILS, 'stage': STAGES, 'gate': GATE_SHORT,
                    'chapter': {str(i + 1): t for i, t in enumerate(CHS)}, 'chapter_url': {str(i + 1): ch_url(i + 1) for i in range(len(CHS))},
                    'tool': {k: list(v) for k, v in TOOLS.items()}},
         'cases': [{k: c[k] for k in ('slug', 'title', 'org', 'tech', 'sector', 'country', 'years', 'stage', 'gate', 'outcome', 'failures', 'summary', 'lesson', 'lessons', 'questions', 'chapters', 'keywords')}
                   | {'gates_at_risk': c.get('gates_at_risk', []), 'tools': c.get('tools', [])} for c in ordered]}
json.dump(mdata, open(OUT + '/cases/data.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
# a copy for the Cloudflare Worker, so its answers are grounded in exactly the same library
wd = os.path.join(os.path.dirname(HERE), 'worker', 'src')
if os.path.isdir(wd):
    json.dump(mdata, open(os.path.join(wd, 'library.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ---------------- assets ----------------
os.makedirs(OUT + '/assets/js', exist_ok=True)
for src, dst in (('cases.css', 'assets/css/cases.css'), ('cases.js', 'assets/js/cases.js')):
    open(os.path.join(OUT, dst), 'w', encoding='utf-8').write(open(os.path.join(HERE, src), encoding='utf-8').read())

# ---------------- sitemap and llms.txt (append, idempotent) ----------------
urls = ['/cases/', '/cases/match/', '/cases/method/'] + [f'/cases/{c["slug"]}/' for c in ordered] + \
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
     f'{len(CASES)} sourced public cases of deep tech scale-up, each classified by sector, the gate where it was decided (Tesh’s Five Gates, A to E), failure type and outcome, with lessons and dated sources. Machine-readable list: {SITE}/cases/index.json', '',
     f'- [Case library]({SITE}/cases/): all cases, with filters',
     f'- [Case matcher]({SITE}/cases/match/): describe a project and find the closest cases',
     f'- [Method]({SITE}/cases/method/): how cases are chosen, sourced and classified', '']
for c in ordered:
    L.append(f'- [{c["title"]}]({SITE}/cases/{c["slug"]}/): {c["lesson"]} ({SECTORS[c["sector"]][0]}; {c["years"]}; Gate {c["gate"]}; {OUTCOMES[c["outcome"]]})')
L += ['<!-- cases:end -->', '']
open(ll_path, 'w', encoding='utf-8').write(ll + '\n' + '\n'.join(L))
print(f'cases: {len(CASES)} cases, {NSRC} sources, {sum(1 for k in SECTORS if sc[k])} sectors')
