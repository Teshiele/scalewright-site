# Process route library: loads source/routes/<family>.json, adds knowledge-base chunks for the assistant and
# builds the public /routes/ pages. Called from ask.py. Every fact in a family file carries a source id that
# resolves in that file's source_list; build() refuses to run if one does not.
import os, json, glob, html, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
MAT = {'commercial-many': 'Commercial, many plants', 'commercial-few': 'Commercial, few plants', 'demo': 'Demonstration',
       'pilot': 'Pilot', 'lab': 'Lab'}
def esc(x): return html.escape(str(x), quote=True)

def perf_label(v): return '95%+' if v >= 95 else f'{v}%'

def rand_perf(rd):
    """RAND R-2569 pioneer plant performance with the route's typical inputs (same equation as calc.js)."""
    v = 85.77 - 9.69 * rd['new_steps_typical'] + 0.33 * rd['balances_pct_typical'] - 4.12 * rd.get('waste_typical', 1) - 17.91 * (1 if rd['solids'] else 0)
    return max(0, min(100, round(v)))

# The families name their own industries in their own words (112 different strings across 41 files), which is
# right on a page and useless as a filter, so each is mapped to one of a dozen plain industry names for the
# chips. The family's own words still show on its page and still feed the search.
IND = [('Pharma and biotech', ('pharma', 'biolog', 'vaccin', 'cell and gene', 'therap', 'medic', 'diagnost', 'synthetic biology', 'bioproc')),
       ('Chemicals', ('chemical', 'surfactant', 'polymer', 'plastic', 'agrochem', 'fertilis', 'catalyst', 'solvent', 'coating', 'petrochem', 'refining')),
       ('Food and ingredients', ('food', 'ingredient', 'nutrition', 'protein', 'brewing', 'dairy', 'agric')),
       ('Hydrogen and fuels', ('hydrogen', 'fuel', 'ammonia', 'methanol', 'biogas', 'oil and gas', 'shipping', 'aviation')),
       ('Batteries and storage', ('batter', 'storage', 'anode', 'cathode', 'electrolyser', 'fuel cell')),
       ('Minerals, metals and recycling', ('mineral', 'metal', 'mining', 'lithium', 'nickel', 'cobalt', 'rare earth', 'steel', 'iron', 'recycl', 'uranium', 'alumin')),
       ('Electronics and photonics', ('semiconduct', 'electronic', 'photonic', 'display', 'optic', 'sensor', 'chip')),
       ('Advanced materials', ('advanced material', 'nanomaterial', 'composite', 'ceramic', 'graphene', 'carbon', 'textile', 'fibre', 'abrasive', 'pigment')),
       ('Water and environment', ('water', 'desalination', 'wastewater', 'effluent', 'environment', 'emission', 'capture')),
       ('Energy and power', ('power', 'energy', 'nuclear', 'solar', 'wind', 'grid', 'geotherm')),
       ('Cement and construction', ('cement', 'lime', 'concrete', 'construction', 'glass')),
       ('Aerospace, space and defence', ('aerospace', 'space', 'defence', 'defense', 'satellite', 'launch')),
       ('Mobility and automotive', ('mobility', 'automotive', 'vehicle', 'rail', 'aviation'))]

def buckets(industries):
    """Plain industry names for a family, from the words it uses itself."""
    out = []
    low = ' ; '.join(i.lower() for i in industries)
    for name, keys in IND:
        if any(k in low for k in keys): out.append(name)
    return out

def load():
    fam = json.load(open(os.path.join(HERE, 'routes', 'families.json')))
    out = {}
    for p in sorted(glob.glob(os.path.join(HERE, 'routes', '*.json'))):
        if p.endswith('families.json'): continue
        d = json.load(open(p))
        S = d['source_list']
        for r in d['routes']:
            for s in r['sources']: assert s in S, f'{p}: route {r["id"]} cites unknown source {s}'
            r['rand_perf'] = rand_perf(r['rand'])
        for u in d.get('unexplored', []): assert u['source'] in S, f'{p}: unexplored cites unknown source {u["source"]}'
        out[d['family']] = d
    return fam, out

def route_text(d, r):
    S = d['source_list']
    rd = r['rand']
    pats = '; '.join(f'{x["number"]} "{x["title"]}"' + (f' ({x["assignee"]})' if x.get('assignee') else '') for x in r['patents']['examples'])
    return (f'Process route for {d["title"].lower()}: {r["name"]}. {r["summary"]}\n'
            f'Unit operations: {", ".join(r["unit_ops"])}. Maturity: {MAT[r["maturity"]]}. Where it runs: {r["commercial_examples"]}\n'
            f'RAND pioneer performance screen with typical inputs (new unit count {rd["new_steps_typical"]}, proven balances {rd["balances_pct_typical"]}%, waste {rd.get("waste_typical", 1)}/5, solids {"yes" if rd["solids"] else "no"}): '
            f'about {perf_label(r["rand_perf"])} of design output in the second half-year. {rd["note"]}\n'
            f'Strengths: {"; ".join(r["strengths"])}.\nWatch-outs: {"; ".join(r["watch_outs"])}.\nHow it fails: {"; ".join(r["failure_modes"])}.\n'
            f'Control: {r["control"]}\nSafety: {r["safety"]}\nPatents: {r["patents"]["note"]}' + (f' Examples: {pats}.' if pats else '') +
            f'\nFirst tests: {"; ".join(r["first_tests"])}.\nPrimary sources: ' + '; '.join(f'{S[s]["publisher"]}, {S[s]["title"]}' for s in r['sources']) + '.')

def family_text(d):
    S = d['source_list']
    return (f'Choosing a process route for {d["title"].lower()}. {d["challenge"]} {d["why_it_matters"]}\n'
            f'Routes covered: ' + '; '.join(f'{r["name"]} ({MAT[r["maturity"]].lower()}, RAND performance screen about {perf_label(r["rand_perf"])})' for r in d['routes']) + '.\n'
            'How to choose: ' + ' '.join(f'If {g["if"].lower()}: prefer {g["prefer"]}, because {g["why"][0].lower() + g["why"][1:]}' for g in d['decision_guide']) +
            '\nThin or unexplored: ' + ' '.join(f'{u["idea"]}: {u["why_thin"]}' for u in d.get('unexplored', [])))

def add_chunks(chunks):
    fam, F = load()
    for fid, d in F.items():
        url = f'/routes/{fid}/'
        chunks.append(dict(id=len(chunks), kind='route', label=f'Process routes: {d["title"]}', url=url, text=family_text(d), family=fid))
        for r in d['routes']:
            chunks.append(dict(id=len(chunks), kind='route', label=f'Process routes: {r["name"]}', url=url + '#' + r['id'], text=route_text(d, r), family=fid))
    # compact records for the route_library tool in the Worker
    lib = {'families': [{'id': f['id'], 'title': f['title'], 'status': 'covered' if f['id'] in F else 'queued'} for f in fam['families']],
           'records': {fid: {k: d[k] for k in ('family', 'title', 'challenge', 'why_it_matters', 'routes', 'decision_guide', 'unexplored', 'source_list')} for fid, d in F.items()}}
    return lib

def li(xs): return ''.join(f'<li>{esc(x)}</li>' for x in xs)

def build_pages(gen, OUT, SITE, V, head, api):
    fam, F = load()
    groups = fam['groups']
    for fid, d in F.items():
        S = d['source_list']
        cmp_rows = ''.join(f'<tr><td><a href="#{r["id"]}">{esc(r["name"])}</a></td><td>{esc(MAT[r["maturity"]])}</td><td>{perf_label(r["rand_perf"])}</td>'
                           f'<td>{esc(r["watch_outs"][0])}</td></tr>' for r in d['routes'])
        secs = ''
        for r in d['routes']:
            rd = r['rand']
            pats = ''.join(f'<li><a href="{esc(x["url"])}" rel="noopener">{esc(x["number"])}</a>: {esc(x["title"])}' + (f' ({esc(x["assignee"])})' if x.get('assignee') else '') + '</li>' for x in r['patents']['examples'])
            srcs = ''.join(f'<li><a href="{esc(S[s]["url"])}" rel="noopener">{esc(S[s]["title"])}</a>, {esc(S[s]["publisher"])}' + (f', {S[s]["year"]}' if S[s].get('year') else '') + '</li>' for s in r['sources'])
            secs += f'''<details class="route" id="{r["id"]}"{" open" if r is d["routes"][0] else ""}>
<summary><h2 class="rsum-n">{esc(r["name"])}</h2><span class="rsum-m">{esc(MAT[r["maturity"]])} &middot; start-up screen about {perf_label(r["rand_perf"])} of design</span></summary>
<p class="rmeta"><span>{esc(MAT[r["maturity"]])}</span><span>RAND start-up screen: about {perf_label(r["rand_perf"])} of design</span></p>
<p>{esc(r["summary"])}</p>
<p><b>Unit operations:</b> {esc(", ".join(r["unit_ops"]))}</p>
<div class="mkwho" data-fam="{fid}" data-name="{esc(r["name"])}" hidden></div>
<p><b>Where it runs:</b> {esc(r["commercial_examples"])}</p>
<div class="rgrid"><div><h3>Strengths</h3><ul>{li(r["strengths"])}</ul></div><div><h3>Watch-outs</h3><ul>{li(r["watch_outs"])}</ul></div>
<div><h3>How it fails</h3><ul>{li(r["failure_modes"])}</ul></div><div><h3>First tests</h3><ul>{li(r["first_tests"])}</ul></div></div>
<p><b>Control:</b> {esc(r["control"])}</p><p><b>Safety:</b> {esc(r["safety"])}</p>
<p><b>Patents:</b> {esc(r["patents"]["note"])}</p>{f"<ul>{pats}</ul>" if pats else ""}
<p class="rnote"><b>Start-up screen inputs:</b> {rd["new_steps_typical"]} new steps, {rd["balances_pct_typical"]}% proven balances, waste {rd.get("waste_typical", 1)} of 5, solids {"yes" if rd["solids"] else "no"}. {esc(rd["note"])} Change the inputs for your plant in the <a href="/calc/">calculators</a>.</p>
<details class="rsrc"><summary>Sources</summary><ul>{srcs}</ul></details></details>'''
        nav = ''.join(f'<li><a href="#{r["id"]}">{esc(r["name"])}</a><span>{esc(MAT[r["maturity"]])}</span></li>' for r in d['routes'])
        guide = ''.join(f'<tr><td>{esc(g["if"])}</td><td>{esc(g["prefer"])}</td><td>{esc(g["why"])}</td></tr>' for g in d['decision_guide'])
        unx = ''.join(f'<li><b>{esc(u["idea"])}.</b> {esc(u["why_thin"])} (<a href="{esc(S[u["source"]]["url"])}" rel="noopener">source</a>)</li>' for u in d.get('unexplored', []))
        cases = ''.join(f'<a href="/cases/{c}/">{esc(c.replace("-", " ").title())}</a> ' for c in d.get('related_cases', []))
        ask = f'<p><a class="btn" href="/ask/?role=engineer">Compare routes for your process</a></p>' if api else ''
        inds = ('<span class="rind-h">Used in</span>' + ''.join(
            f'<a href="/routes/?q={esc(i.lower().replace(" ", "+"))}">{esc(i)}</a>' for i in d.get('industries', []))) if d.get('industries') else ''
        body = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick"><a href="/routes/">Process routes</a> &middot; Updated {esc(d["updated"])}</p>
<h1 class="display" style="font-size:clamp(36px,5.5vw,68px)">{esc(d["title"])}</h1>
<p class="lede w">{esc(d["challenge"])}</p>
{f'<p class="rind">{inds}</p>' if inds else ''}{ask}</div></section>
<section class="tight"><div class="wrap prose"><h2>Why it is hard to scale</h2><p>{esc(d["why_it_matters"])}</p>{f"<p>Related cases: {cases}</p>" if cases else ""}
<h2>The routes at a glance</h2>
<p class="rnote">A route is one way of making this product: its own chain of unit operations, its own equipment, and its own way of failing at scale.</p><div class="tablewrap"><table class="rtab"><thead><tr><th>Route</th><th>Maturity</th><th>Start-up screen</th><th>Main watch-out</th></tr></thead><tbody>{cmp_rows}</tbody></table></div>
<p class="rnote">The start-up screen runs RAND&rsquo;s pioneer plant performance equation (R-2569) with typical inputs for each route: the average share of design output in the second six months after start-up for plants like those RAND studied. It is a base rate for comparing routes, not a chance of success. Your plant&rsquo;s own new steps and proven balances matter more.</p>
<h2>How to choose</h2><div class="tablewrap"><table class="rtab"><thead><tr><th>If</th><th>Prefer</th><th>Why</th></tr></thead><tbody>{guide}</tbody></table></div>
</div></section>
<section class="tight rsec"><div class="wrap"><div class="rlayout">
<nav class="rnav" aria-label="The routes on this page"><p class="rnav-h">The routes</p><ol>{nav}</ol><p class="rnav-a"><button type="button" class="linkbtn" id="ropen">Open all</button></p></nav>
<div class="rbody prose">{secs}</div></div></div></section>
<section class="tight"><div class="wrap prose">
<h2>What is thin or unexplored</h2><ul>{unx}</ul>
{f'<p><b>Patents:</b> who holds what in this family, what has expired and where nobody is filing, in <a href="/patents/{fid}/">Patent watch</a>.</p>' if os.path.exists(os.path.join(HERE, 'patents', fid + '.json')) and __import__('patents_build').ENABLED else ''}
<p class="rnote">Compiled from the public sources listed under each route. Vendor claims are marked as such. Nothing here is a design or safety case: test on your own material.</p></div></section>'''
        gen.page(f'/routes/{fid}/', f'{d["title"]}: the process routes compared', f'{d["title"]}: the process routes in use, their maturity, how each fails, first tests to run, patents and public sources, with a RAND start-up screen for each.',
                 body, cur='/routes/', head=head, tail=f'\n<script src="/assets/js/briefmap.js?v={V}" data-api="{esc(api or "")}" defer></script><script src="/assets/js/routes.js?v={V}" defer></script>')
    # index: every process that is written up, as a card with its routes listed, searchable and filterable;
    # anything still being researched as a short list by area underneath. Plain words throughout: a "process"
    # is the thing being made, a "route" is one way of making it (Tesh, 18 Dec: name them what they are).
    MGROUP = {'commercial-many': 'commercial', 'commercial-few': 'commercial', 'demo': 'demo', 'pilot': 'pilot', 'lab': 'lab'}
    cards = ''
    for f in fam['families']:
        if f['id'] not in F: continue
        d = F[f['id']]
        inds = d.get('industries', [])
        buck = buckets(inds)
        mats = sorted({MGROUP[r['maturity']] for r in d['routes']})
        hay = ' '.join([d['title'], d['challenge']] + inds + [r['name'] for r in d['routes']]
                       + [u for r in d['routes'] for u in r['unit_ops']]).lower()
        rl = ''.join(f'<li><a href="/routes/{f["id"]}/#{r["id"]}" data-q="{esc((r["name"] + " " + " ".join(r["unit_ops"])).lower())}">{esc(r["name"])}</a></li>'
                     for r in d['routes'])
        cards += (f'<div class="rcard" data-g="{esc(f["group"])}" data-m="{esc(" ".join(mats))}" '
                  f'data-i="{esc("|".join(buck))}" data-q="{esc(hay)}">'
                  f'<span class="rc-n">{len(d["routes"])} routes &middot; {esc(groups.get(f["group"], ""))}</span>'
                  f'<b><a href="/routes/{f["id"]}/">{esc(f["title"])}</a></b>'
                  f'<span class="rc-t">{esc(f["challenge"])}</span>'
                  f'<span class="rc-rh">Matching routes</span><ul class="rc-routes">{rl}</ul></div>')
    queue = ''
    for g, gt in groups.items():
        q = [f for f in fam['families'] if f['group'] == g and f['id'] not in F]
        if q: queue += (f'<details class="rq-g"><summary><span class="rq-h">{esc(gt)}</span>'
                        f'<span class="rq-n">{len(q)}</span></summary><ul>'
                        + ''.join(f'<li title="{esc(f["challenge"])}">{esc(f["title"])}</li>' for f in q) + '</ul></details>')
    n = sum(len(d['routes']) for d in F.values())
    industries = [n for n, _ in IND if any(n in buckets(d.get('industries', [])) for d in F.values())]
    def chips(k, xs):
        return ''.join(f'<button type="button" class="rchip" data-k="{k}" data-v="{esc(v)}">{esc(lab)}</button>' for v, lab in xs)
    filt = ('<div class="rfilt" id="rfilt">'
            '<label class="rsearch"><span class="vh">Search the process routes</span>'
            '<input type="search" id="rq" placeholder="Search a product, process or unit operation &mdash; lithium, crystalliser, electrolyser, spray dryer" autocomplete="off"></label>'
            f'<div class="rchips"><span class="rchip-h">Industry</span>{chips("i", [(i, i) for i in industries])}</div>'
            f'<div class="rchips"><span class="rchip-h">Process area</span>{chips("g", list(groups.items()))}</div>'
            '<div class="rchips"><span class="rchip-h">How proven</span>'
            + chips('m', [('commercial', 'Running commercially'), ('demo', 'Demonstration'), ('pilot', 'Pilot'), ('lab', 'Lab')]) + '</div>'
            f'<p class="rcount"><span id="rshow">{len(F)}</span> of {len(F)} processes &middot; {n} routes '
            '<button type="button" class="linkbtn" id="rclear" hidden>Clear</button></p></div>')
    rows = (filt + f'<div class="rcards">{cards}</div>'
            '<p class="rnone" id="rnone" hidden>Nothing matches that yet. Clear the filters, or '
            '<a href="/ask/?role=engineer">ask the assistant</a> about your process.</p>'
            + (f'<div class="rqueue"><h2>Being researched</h2><p class="mute small">{len([f for f in fam["families"] if f["id"] not in F])} more processes are being written up, a few each day. '
               'A process is added only once its routes, failure modes, patents and public sources have been checked one by one.</p>'
               f'<div class="rq-cols">{queue}</div></div>' if queue else ''))
    body = ('<section class="hero lib-hero"><div class="wrap">'
            '<p class="kick">Process routes &middot; For engineers and scientists</p>'
            '<h1 class="display" style="font-size:clamp(40px,6vw,76px)">Compare <em>process routes</em></h1>'
            f'<p class="lede w">For {len(F)} processes, the {n} routes in use to make each one: what each route is, where it already runs, how it fails at scale and what to test first.</p>'
            '<p class="small mute">A <b>process</b> is the thing you are making or doing &mdash; water electrolysis, battery cathode material, microbial fermentation. '
            'A <b>route</b> is one way of doing it, with its own unit operations, equipment and failure modes.</p></div></section>'
            f'<section class="tight"><div class="wrap">{rows}</div></section>')
    # machine-readable feed, so the library can be read, quoted and cited without scraping the pages
    feed = {'name': 'First Tonne process route library', 'url': SITE + '/routes/', 'license': 'https://creativecommons.org/licenses/by/4.0/',
            'about': 'Process routes by family, with maturity, where each runs commercially, the RAND pioneer start-up screen, failure modes, control, safety, patents, first tests and the public source behind every claim.',
            'families': len(F), 'routes': n, 'queued': [f['id'] for f in fam['families'] if f['id'] not in F],
            'records': [{'family': fid, 'title': d['title'], 'url': SITE + f'/routes/{fid}/', 'updated': d['updated'],
                         'challenge': d['challenge'], 'decision_guide': d['decision_guide'], 'unexplored': d.get('unexplored', []),
                         'routes': [{k: r[k] for k in ('id', 'name', 'summary', 'unit_ops', 'maturity', 'commercial_examples', 'rand', 'rand_perf',
                                                       'strengths', 'watch_outs', 'failure_modes', 'control', 'safety', 'patents', 'first_tests')}
                                    | {'url': SITE + f'/routes/{fid}/#' + r['id'],
                                       'sources': [{'id': s, **d['source_list'][s]} for s in r['sources']]} for r in d['routes']]}
                        for fid, d in F.items()]}
    os.makedirs(OUT + '/routes', exist_ok=True)
    os.makedirs(OUT + '/assets/js', exist_ok=True)
    shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'routes.js'), OUT + '/assets/js/routes.js')
    json.dump(feed, open(OUT + '/routes/routes.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    ds = {'@type': 'Dataset', '@id': SITE + '/routes/#dataset', 'name': 'Process routes for scale-up', 'url': SITE + '/routes/',
          'description': f'{n} process routes across {len(F)} processes, each with its maturity, where it runs commercially, the RAND pioneer plant start-up screen, failure modes, control and safety notes, patents to check, first tests to run, and dated public sources.',
          'creator': {'@id': SITE + '/#person'}, 'license': 'https://creativecommons.org/licenses/by/4.0/', 'isAccessibleForFree': True,
          'dateModified': max(d['updated'] for d in F.values()),
          'keywords': ['process routes', 'unit operations', 'scale-up', 'process design', 'first-of-a-kind plant', 'pioneer plant'],
          'variableMeasured': ['maturity', 'new process steps', 'solids handling', 'share of proven heat and material balances', 'RAND start-up performance screen'],
          'distribution': [{'@type': 'DataDownload', 'encodingFormat': 'application/json', 'contentUrl': SITE + '/routes/routes.json'}]}
    gen.page('/routes/', 'Process routes: compare the ways to make it, how each fails and what to test first',
             'A free, sourced library of process routes for scale-up, searchable by product, unit operation, industry and how proven a route is: crystallisation, hydrogenation, battery cathode materials and more, each with its maturity, failure modes, first tests, patents and a RAND start-up screen.',
             body, cur='/routes/', head=head, ld=[ds], tail=f'\n<script src="/assets/js/routes.js?v={V}" defer></script>')
    sm_path = OUT + '/sitemap.xml'
    if os.path.exists(sm_path):
        sm = open(sm_path).read()
        for u in ['/routes/'] + [f'/routes/{f}/' for f in F]:
            if f'<loc>{SITE}{u}</loc>' not in sm: sm = sm.replace('</urlset>', f'<url><loc>{SITE}{u}</loc></url>\n</urlset>')
        open(sm_path, 'w').write(sm)
    return len(F), n, len([f for f in fam['families'] if f['id'] not in F])
