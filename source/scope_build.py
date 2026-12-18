# Scope of work by seat and gate: loads source/scope/<seat>.json, adds knowledge-base chunks and builds the
# /scope/ pages. Called from ask.py. Refuses to run if a deliverable cites a source the seat file does not list.
import os, json, glob, html, collections

HERE = os.path.dirname(os.path.abspath(__file__))
def esc(x): return html.escape(str(x), quote=True)

def base_rates(OUT):
    """How cases decided at each gate failed, from the coded library: {gate: {fail: count}} plus totals."""
    data = json.load(open(OUT + '/cases/data.json', encoding='utf-8'))
    by, tot = collections.defaultdict(collections.Counter), collections.Counter()
    cs = collections.defaultdict(lambda: collections.defaultdict(list))
    for c in data['cases']:
        tot[c['gate']] += 1
        for f in c['failures']:
            by[c['gate']][f] += 1
            cs[c['gate']][f].append([c['slug'], c.get('org') or c['title']])
    return {'labels': data['labels']['fail'], 'by_gate': {g: dict(v) for g, v in by.items()}, 'n_gate': dict(tot),
            'cases': {g: {f: v[:4] for f, v in d.items()} for g, d in cs.items()}}

FAILS = None

def load():
    out = {}
    for p in sorted(glob.glob(os.path.join(HERE, 'scope', '*.json'))):
        d = json.load(open(p))
        S = d['source_list']
        for g in d['gates']:
            for x in g['deliverables']:
                x.setdefault('sources',[])
                for s in x['sources']: assert s in S, f'{p}: {x["name"]} cites unknown source {s}'
                for k in ('maps_to', 'if_missing', 'pays_back'):
                    assert x.get(k), f'{p}: {x["name"]} has no {k}'
                if FAILS: assert x['maps_to'] in FAILS['labels'], f'{p}: {x["name"]} maps to unknown failure {x["maps_to"]}'
        out[d['seat']] = d
    return out

def gate_text(d, g):
    S = d['source_list']
    items = []
    for x in g['deliverables']:
        src = ' Sources: ' + '; '.join(f'{S[s]["publisher"]}, {S[s]["title"]}' for s in x['sources']) + '.' if x['sources'] else ''
        rate = ''
        if FAILS:
            cnt = FAILS['by_gate'].get(g['gate'], {}).get(x['maps_to'], 0); n = FAILS['n_gate'].get(g['gate'], 0)
            lbl = FAILS['labels'][x['maps_to']].lower()
            # Fewer than ten cases is an anecdote, not a rate, and must not be read as one.
            if n >= 10:
                rate = f' In the library, {cnt} of the {n} cases decided at this gate failed on {lbl}.'
            elif n:
                rate = (f' Only {n} public cases in the library were decided at this gate, too few to give a rate; '
                        f'{cnt} of them failed on {lbl}. Public records under-report decisions made this early.')
        items.append(f'{x["name"]}: {x["what"]} Done when: {x["done_when"]} Typical effort: {x["effort"]}. If it is missing: {x["if_missing"]} What it buys: {x["pays_back"]}{rate}'
                     + (f' Warning: {x["warning"]}' if x.get('warning') else '') + src)
    return (f'Scope of work for the {d["title"].lower()} seat at Gate {g["gate"]} ({g["title"]}). The gate question: {g["question"]} '
            f'What this seat owns: {g["your_job"]}\nDeliverables:\n- ' + '\n- '.join(items) +
            f'\nWhat usually goes missing: {g["usually_missing"]}\nQuestions to ask: {" ".join(g["questions"])}')

def add_chunks(chunks, OUT):
    global FAILS
    FAILS = base_rates(OUT)
    S = load()
    for sid, d in S.items():
        url = f'/scope/{sid}/'
        chunks.append(dict(id=len(chunks), kind='scope', label=f'Scope of work: {d["title"]} seat, overview', url=url, seat=sid,
                           text=f'{d["intro"]} {d["how_to_use"]} Gates covered: ' + '; '.join(f'Gate {g["gate"]} {g["title"]} ({len(g["deliverables"])} deliverables)' for g in d['gates'])))
        for g in d['gates']:
            chunks.append(dict(id=len(chunks), kind='scope', label=f'Scope of work: {d["title"]} seat, Gate {g["gate"]}', url=url + f'#gate-{g["gate"].lower()}',
                               seat=sid, text=gate_text(d, g)))
    # compact records so the Worker can run the gate readiness check
    recs = {k: {'title': v['title'], 'gates': [{'gate': g['gate'], 'title': g['title'],
                 'deliverables': [{'name': x['name'], 'maps_to': x['maps_to'], 'if_missing': x['if_missing'], 'pays_back': x['pays_back']} for x in g['deliverables']]}
                for g in v['gates']]} for k, v in S.items()}
    return {'seats': [{'id': k, 'title': v['title']} for k, v in S.items()], 'records': recs, 'fails': FAILS}

def build_pages(gen, OUT, SITE, head, api, V='1'):
    global FAILS
    if not FAILS: FAILS = base_rates(OUT)
    S = load()
    for sid, d in S.items():
        SL = d['source_list']
        secs = ''
        for g in d['gates']:
            rows = ''; di = 0
            for x in g['deliverables']:
                src = ' '.join(f'<a href="{esc(SL[s]["url"])}" rel="noopener">{esc(SL[s]["publisher"])}</a>' for s in x['sources'])
                cnt = FAILS['by_gate'].get(g['gate'], {}).get(x['maps_to'], 0); ncase = FAILS['n_gate'].get(g['gate'], 0)
                lab = esc(FAILS['labels'][x['maps_to']].lower())
                rate = (f'<br><span class="srate">{cnt} of {ncase} cases at this gate failed on {lab}</span>' if ncase >= 10
                        else f'<br><span class="srate thin">{cnt} of only {ncase} public cases at this gate failed on {lab} &mdash; too few for a rate</span>' if ncase else '')
                rows += (f'<tr><td class="c1"><label><input type="checkbox" class="sdone" data-i="{di}"> <b>{esc(x["name"])}</b></label><br><span class="sdw">{esc(x["what"])}</span>'
                         + (f'<br><span class="swarn">{esc(x["warning"])}</span>' if x.get('warning') else '')
                         + f'</td><td class="c2">{esc(x["done_when"])}</td>'
                         + f'<td class="c3"><span class="sins"><b>If it is missing.</b> {esc(x["if_missing"])}</span><br><span class="sins2"><b>What it buys.</b> {esc(x["pays_back"])}</span>{rate}</td>'
                         + f'<td class="c4">{esc(x["effort"])}<br><span class="ssrc">{src}</span></td></tr>')
                di += 1
            secs += f'''<details class="route" id="gate-{g["gate"].lower()}"{" open" if g is d["gates"][0] else ""}>
<summary><h2 class="rsum-n">Gate {g["gate"]}: {esc(g["title"])}</h2><span class="rsum-m">{len(g["deliverables"])} deliverables</span></summary>
<p class="rmeta"><span>{len(g["deliverables"])} deliverables</span></p>
<p class="sq">{esc(g["question"])}</p><p><b>What you own:</b> {esc(g["your_job"])}</p>
<p class="rnote">Tick what you already have, in a form someone else could check. Nothing leaves your browser.</p>
<div class="tablewrap"><table class="rtab sgate" data-gate="{g["gate"]}"><thead><tr><th>Deliverable</th><th>Done when</th><th>Why it pays</th><th>Effort and source</th></tr></thead><tbody>{rows}</tbody></table></div>
<div class="sready" data-gate="{g["gate"]}"></div>
<p><b>What usually goes missing.</b> {esc(g["usually_missing"])}</p>
<p><b>Three questions to ask:</b></p><ul>{"".join(f"<li>{esc(q)}</li>" for q in g["questions"])}</ul></details>'''
        srcs = ''.join(f'<li><a href="{esc(v["url"])}" rel="noopener">{esc(v["title"])}</a>, {esc(v["publisher"])}' + (f', {v["year"]}' if v.get('year') else '') + '</li>' for v in SL.values())
        ask = '<p><a class="btn" href="/ask/?role=' + sid + '">Ask about your project</a></p>' if api else ''
        nav = ''.join(f'<a class="btn sm ghost" href="#gate-{g["gate"].lower()}">Gate {g["gate"]}</a> ' for g in d['gates'])
        rail = ''.join(f'<li><a href="#gate-{g["gate"].lower()}">Gate {g["gate"]}: {esc(g["title"])}</a><span>{len(g["deliverables"])} deliverables</span></li>' for g in d['gates'])
        body = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick"><a href="/scope/">Scope of work</a> &middot; Updated {esc(d["updated"])}</p>
<h1 class="display" style="font-size:clamp(36px,5.5vw,68px)">The <em>{esc(d["title"].lower())}</em> seat, gate by gate</h1>
<p class="lede w">{esc(d["intro"])}</p>{ask}</div></section>
<section class="tight"><div class="wrap prose"><p class="rnote">{esc(d["how_to_use"])}</p><p class="snav-btns">{nav}</p></div></section>
<section class="tight rsec"><div class="wrap"><div class="rlayout">
<nav class="rnav" aria-label="The gates on this page"><p class="rnav-h">The gates</p><ol>{rail}</ol><p class="rnav-a"><button type="button" class="linkbtn" id="ropen">Open all</button></p></nav>
<div class="rbody sbody">{secs}</div></div></div></section>
<section class="tight"><div class="wrap prose">
<h2>Sources</h2><ul>{srcs}</ul>
<p class="rnote">Compiled from public audit and regulator guidance and from the coded cases on this site. Practice standards that sit behind paywalls (AACE, CCPS, ISO, IChemE) are named and summarised, never reproduced. This is a scoping aid, not a design, safety or compliance case.</p></div></section>'''
        gen.page(f'/scope/{sid}/', f'What a {d["title"].lower()} should deliver at each scale-up gate',
                 f'The {d["title"].lower()} seat gate by gate: the deliverables, what counts as done, typical effort, what usually goes missing, and the public sources behind each.',
                 body, cur='/scope/', head=head, tail=f'\n<script src="/assets/js/scope.js?v={V}" defer></script><script src="/assets/js/routes.js?v={V}" defer></script>')

    def seat_name(t):
        t = t.replace('Cto', 'CTO').replace('cto', 'CTO')
        return t[0].upper() + t[1:]
    items = ''.join(f'<a class="rcard" href="/scope/{k}/"><span class="rc-k">{sum(len(g["deliverables"]) for g in v["gates"])} deliverables &middot; 5 gates</span><b>{esc(seat_name(v["title"]))}</b><span class="rc-t">{esc(v["intro"])}</span><span class="door-go">Open the {esc(seat_name(v["title"]).lower().replace("cto", "CTO"))} seat &rarr;</span></a>' for k, v in S.items())
    body = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick">Scope of work &middot; By seat and gate</p>
<h1 class="display" style="font-size:clamp(40px,6vw,76px)">What you <em>owe</em> the project</h1>
<p class="lede w">What each seat owes the project at each of the five gates, and what usually goes missing.</p></div></section>
<section class="tight"><div class="wrap"><div class="rcards">{items}</div>
<p class="mt40">Also for engineers and scientists: the <a href="/routes/">process route library</a>.</p>
<p class="rnote">More seats are being written. Each one is published only once its sources are checked.</p></div></section>'''
    ndel = sum(sum(len(g['deliverables']) for g in v['gates']) for v in S.values())
    feed = {'name': 'First Tonne scope of work by seat and gate', 'url': SITE + '/scope/',
            'license': 'https://creativecommons.org/licenses/by/4.0/',
            'about': 'What each seat owes the project at each of the five scale-up gates: the deliverable, what counts as done, typical effort, the failure type it guards against, what it costs to leave it open, and the public source behind it.',
            'seats': len(S), 'deliverables': ndel,
            'records': [{'seat': k, 'title': v['title'], 'url': SITE + f'/scope/{k}/', 'updated': v['updated'], 'intro': v['intro'],
                         'gates': [{'gate': g['gate'], 'title': g['title'], 'question': g['question'], 'your_job': g['your_job'],
                                    'usually_missing': g['usually_missing'], 'questions': g['questions'],
                                    'deliverables': [dl | {'sources': [{'id': x, **v['source_list'][x]} for x in dl['sources']]} for dl in g['deliverables']]}
                                   for g in v['gates']]} for k, v in S.items()]}
    os.makedirs(OUT + '/scope', exist_ok=True)
    json.dump(feed, open(OUT + '/scope/scope.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    ds = {'@type': 'Dataset', '@id': SITE + '/scope/#dataset', 'name': 'Scope of work by seat and scale-up gate', 'url': SITE + '/scope/',
          'description': f'{ndel} deliverables across {len(S)} seats and five scale-up gates: what each is, what counts as done, typical effort, the failure type it guards against, what it costs to leave it open, and dated public sources.',
          'creator': {'@id': SITE + '/#person'}, 'license': 'https://creativecommons.org/licenses/by/4.0/', 'isAccessibleForFree': True,
          'dateModified': max(v['updated'] for v in S.values()),
          'keywords': ['scope of work', 'stage gate', 'deliverables', 'technology readiness', 'due diligence', 'scale-up'],
          'variableMeasured': ['seat', 'gate', 'deliverable', 'what counts as done', 'typical effort', 'failure type guarded against'],
          'distribution': [{'@type': 'DataDownload', 'encodingFormat': 'application/json', 'contentUrl': SITE + '/scope/scope.json'}]}
    gen.page('/scope/', 'Scope of work by seat and gate: what each role should deliver',
             'What an engineer, scientist, investor, board member, founder or funder should deliver at each scale-up gate, what counts as done, and what usually goes missing.',
             body, cur='/scope/', head=head, ld=[ds])
    sm = OUT + '/sitemap.xml'
    if os.path.exists(sm):
        t = open(sm).read()
        for u in ['/scope/'] + [f'/scope/{k}/' for k in S]:
            if f'<loc>{SITE}{u}</loc>' not in t: t = t.replace('</urlset>', f'<url><loc>{SITE}{u}</loc></url>\n</urlset>')
        open(sm, 'w').write(t)
    return len(S), ndel
