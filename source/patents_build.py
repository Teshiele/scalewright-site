# Patent watch: patent landscapes by process route family, built from source/patents/<family>.json.
#
# Each family file holds patents checked one by one on Google Patents (number, holder, filer type, priority date,
# status and expiry as Google lists them) and insights drawn from them, tagged by seat. A monthly GitHub job
# (tools/patents_ops.mjs) adds filing counts and new filers from the EPO's Open Patent Services once its key exists,
# in source/patents/<family>.trend.json; the pages show that section only when the file is there.
#
# Pages: /patents/ (index) and /patents/<family>/. Feed: /patents/patents.json. Chunks: kind 'patent' for the assistant.
# Nothing here is legal advice: statuses are Google's assumptions, and the page says so.
import os, json, glob, html, datetime

ENABLED = False  # on hold (Tesh, 2026-12-17); set True to bring Patent watch back
HERE = os.path.dirname(os.path.abspath(__file__))
esc = lambda s: html.escape(str(s if s is not None else ''), quote=True)
MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
def fdate(d):
    p = str(d).split('-')
    return f'{int(p[2])} {MON[int(p[1]) - 1]} {p[0]}' if len(p) == 3 else (f'{MON[int(p[1]) - 1]} {p[0]}' if len(p) == 2 else str(d))

FILER = {'start-up': 'Start-up', 'scale-up': 'Scale-up', 'corporate': 'Established company', 'university': 'University',
         'research-institute': 'Public research institute', 'individual': 'Individual'}
STATUS = {'active': ('In force', '#5BE49B'), 'pending': ('Application pending', '#FFD166'), 'expired': ('Expired (full term)', '#8E98AA'),
          'lapsed': ('Lapsed (fees not paid)', '#8E98AA'), 'abandoned': ('Abandoned', '#8E98AA'),
          'international': ('International application', '#2EE9FF')}
EXTRA_ROUTES = {'material': 'Active material that feeds the electrode line'}
KINDS = {'expiring': 'Expired or lapsing', 'filers': 'Who is filing', 'direction': 'Where the effort is going', 'white-space': 'White space'}
SEATS = ['investor', 'board', 'cto-founder', 'engineer', 'scientist', 'policy']

def load(route_titles):
    fams = []
    for f in sorted(glob.glob(os.path.join(HERE, 'patents', '*.json'))):
        if f.endswith('.trend.json'): continue
        d = json.load(open(f, encoding='utf-8'))
        nums = {p['number'] for p in d['patents']}
        assert d['family'] in route_titles, f'{f}: unknown route family {d["family"]}'
        for p in d['patents']:
            assert p['filer'] in FILER and p['status'] in STATUS, (f, p['number'])
            assert len(p['priority']) == 10, (f, p['number'])
        for i in d['insights']:
            assert i['kind'] in KINDS and set(i['seats']) <= set(SEATS), (f, i)
            assert set(i['basis']) <= nums, (f, 'insight cites a patent not in the file', set(i['basis']) - nums)
        tf = f[:-5] + '.trend.json'
        d['trend'] = json.load(open(tf, encoding='utf-8')) if os.path.exists(tf) else None
        fams.append(d)
    return fams

def add_chunks(chunks, fams, routes_by_family):
    n = 0
    for d in fams:
        rt = routes_by_family.get(d['family'], {})
        lst = '; '.join(f'{p["number"]} ({p["holder"]}, {FILER[p["filer"]].lower()}, first filed {p["priority"][:4]}, {STATUS[p["status"]][0].lower()}'
                        f'{", expiry listed " + fdate(p["expiry"]) if p.get("expiry") else ""}; route: {rt.get(p["route"], EXTRA_ROUTES.get(p["route"], p["route"]))}): {p["covers"]}' for p in d['patents'])
        chunks.append(dict(id=len(chunks), kind='patent', family=d['family'], seats=SEATS, label=f'Patent watch: {d["title"]}', url=f'/patents/{d["family"]}/', ref=d['family'],
                           text=f'Patent watch, {d["title"]}: patents checked one by one on Google Patents ({fdate(d["checked"])}); statuses are Google\'s assumptions, not legal findings, and this is research, not freedom-to-operate advice. {lst}'))
        n += 1
        for k, i in enumerate(d['insights']):
            chunks.append(dict(id=len(chunks), kind='patent', family=d['family'], seats=i['seats'], label=f'Patent watch: {d["title"]} ({KINDS[i["kind"]].lower()})',
                               url=f'/patents/{d["family"]}/#i{k + 1}', ref=d['family'], plants=i.get('plants', []) + d.get('plants', []),
                               text=f'Patent watch insight, {d["title"]} ({KINDS[i["kind"]].lower()}; based on {", ".join(i["basis"])}): {i["text"]}' + ''.join(f' (Source for the company facts: {x["publisher"]}, {fdate(x["date"])}.)' for x in i.get('sources', []))))
            n += 1
    return n

def build_pages(gen, OUT, SITE, head, fams, routes_by_family, family_titles, plants_by_slug):
    os.makedirs(OUT + '/patents', exist_ok=True)
    json.dump({'name': 'First Tonne patent watch', 'licence': 'CC BY 4.0', 'built': datetime.date.today().isoformat(),
               'note': 'Statuses and expiry dates as listed by Google Patents, which says they are assumptions, not legal conclusions. Not legal advice.',
               'families': [{k: d[k] for k in ('family', 'title', 'checked', 'patents', 'insights')} for d in fams]},
              open(OUT + '/patents/patents.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    note = ('<p class="small mute pt-legal">Statuses and expiry dates are as Google Patents lists them, which it calls an assumption, not a legal conclusion. '
            'A patent lapsed in one country can be in force in another. This is research to help you ask better questions, not freedom-to-operate advice: '
            'before you build, sell or invest on it, ask a patent attorney.</p>')
    cards = ''
    for d in fams:
        filers = sorted({FILER[p['filer']] for p in d['patents']})
        cards += (f'<a class="pt-fam" href="/patents/{d["family"]}/"><p class="pw-k">{len(d["patents"])} patents checked &middot; {len(d["insights"])} insights</p>'
                  f'<h3>{esc(d["title"])}</h3><p class="small mute">{esc(", ".join(filers))}</p><p class="small">{esc(d["insights"][0]["text"][:170])}&hellip;</p></a>')
    body = f'''<section class="hero lib-hero pw-hero"><div class="wrap">
<p class="kick">Patent watch</p>
<h1 class="cs-h1">Who is protecting what, <em>route by route.</em></h1>
<p class="lede w">For each process family: the patents that matter, who holds them, what has expired, where the effort is going and where nobody is filing. Start-ups and university spin-outs show up here years before they have a plant.</p>
</div></section>
<section class="tight pw-sec"><div class="wrap">
<div class="pt-grid">{cards}</div>
<div class="pw-how"><h2>How we build this</h2><p>We start from the technology, not a company list: for each process route family we search for patents on the routes in the <a href="/routes/">route library</a>, open each one on Google Patents and record its holder, the kind of filer, when it was first filed, its status and what it covers, in our own words. The insights are drawn only from the patents listed with them. This is a checked sample, not a count. Filing counts by year and new filers are added monthly from the European Patent Office once that feed is switched on.</p>{note}
<p class="small mute">Three families so far; more follow the route library. <a href="/patents/patents.json">Data (JSON)</a>. See also <a href="/watch/">Plant watch</a>.</p></div>
</div></section>'''
    gen.page('/patents/', 'Patent watch: who is protecting what in deep tech scale-up', 'Patent landscapes by process route: who holds what, what has expired, where the effort is going and the white space.', body, head=head)
    for d in fams:
        rt = routes_by_family.get(d['family'], {})
        rows = ''
        for p in sorted(d['patents'], key=lambda p: p['priority'], reverse=True):
            lab, col = STATUS[p['status']]
            rcell = (f'<td><a href="/routes/{d["family"]}/#{esc(p["route"])}">{esc(rt[p["route"]])}</a>' if p['route'] in rt
                     else f'<td><span class="mute">{esc(EXTRA_ROUTES.get(p["route"], p["route"]))}</span>')
            exp = f'<span class="small">to {fdate(p["expiry"])}</span>' if p.get('expiry') and p['status'] == 'active' else ''
            rows += (f'<tr><td><a href="{esc(p["url"])}" rel="noopener">{esc(p["number"])}</a><span class="small mute">{esc(p["title"])}</span></td>'
                     f'<td>{esc(p["holder"])}<span class="small mute">{FILER[p["filer"]]}</span></td><td>{p["priority"][:4]}</td>'
                     f'<td><span class="pw-pill" style="--pc:{col}"><i></i>{lab}</span>{exp}</td>'
                     + rcell + f'<span class="small">{esc(p["covers"])}</span></td></tr>')
        ins = ''
        for k, i in enumerate(d['insights']):
            src = ''.join(f' <a class="pw-src" href="{esc(s["url"])}" rel="noopener">{esc(s["publisher"])}, {esc(fdate(s["date"]))}</a>' for s in i.get('sources', []))
            pl = ''.join(f' <a class="pt-pl" href="/watch/{s}/">{esc(plants_by_slug[s]["name"])}</a>' for s in i.get('plants', []) if s in plants_by_slug)
            ins += (f'<article class="pt-ins" id="i{k + 1}"><p class="pw-k">{KINDS[i["kind"]]}</p><p>{esc(i["text"])}</p>'
                    f'<p class="small mute">Based on {", ".join(esc(b) for b in i["basis"])}.{src}{(" On Plant watch:" + pl) if pl else ""}</p></article>')
        tr = ''
        if d.get('trend'):
            t = d['trend']; mx = max([y['n'] for y in t.get('years', [])] or [1])
            bars = ''.join(f'<div class="pt-bar"><i style="height:{max(2, round(100 * y["n"] / mx))}%"></i><span>{y["year"]}</span><b>{y["n"]:,}</b></div>' for y in t.get('years', []))
            tops = ''.join(f'<li>{esc(a["name"])} <span class="mute">{a["n"]}</span></li>' for a in t.get('top', [])[:10])
            new = ''.join(f'<li>{esc(a["name"])} <span class="mute">{esc(a.get("first", ""))}</span></li>' for a in t.get('new', [])[:10])
            tr = (f'<h2 class="pw-h">Filings by year</h2><p class="small mute">Published patent documents worldwide in {esc(", ".join(t.get("cpc", [])))}, from the EPO, counted {fdate(t["built"])}. Recent years are low because applications publish about 18 months after filing.</p>'
                  f'<div class="pt-bars">{bars}</div><div class="pt-two"><div><h3 class="pw-h">Most active filers, last 12 months</h3><ol class="pt-top">{tops}</ol></div>'
                  f'<div><h3 class="pw-h">New filers, last 12 months</h3><ul class="pt-top">{new or "<li class=mute>None yet</li>"}</ul></div></div>')
        pls = ''.join(f'<li><a href="/watch/{s}/">{esc(plants_by_slug[s]["name"])}</a> <span class="mute">{esc(plants_by_slug[s]["org"])}</span></li>' for s in d.get('plants', []) if s in plants_by_slug)
        body = f'''<section class="hero lib-hero pw-hero"><div class="wrap">
<p class="kick"><a href="/patents/">Patent watch</a> &middot; <a href="/routes/{d["family"]}/">Route library</a></p>
<h1 class="cs-h1">{esc(d["title"])}: <em>the patents.</em></h1>
<p class="lede w">{len(d["patents"])} patents checked one by one, from established companies to start-ups and universities, mapped to the routes in this family. Checked {fdate(d["checked"])}.</p>
</div></section>
<section class="tight pw-sec"><div class="wrap">
<h2 class="pw-h">What the patents say</h2><div class="pt-ins-l">{ins}</div>
{tr}
<h2 class="pw-h">The patents</h2><div class="pt-tw"><table class="pt-t"><thead><tr><th>Patent</th><th>Holder</th><th>First filed</th><th>Status</th><th>Route and what it covers</th></tr></thead><tbody>{rows}</tbody></table></div>
{note}
{f'<h2 class="pw-h">Plants on watch in this field</h2><ul class="pw-same">{pls}</ul>' if pls else ''}
<p class="pw-ask"><a class="btn ghost" href="/routes/{d["family"]}/">Compare the routes in this family</a></p>
</div></section>'''
        gen.page(f'/patents/{d["family"]}/', f'{d["title"]}: patent landscape', f'Who holds the patents in {d["title"].lower()}, what has expired, where filing is going and the white space.', body, head=head)
    smp = OUT + '/sitemap.xml'
    if os.path.exists(smp):
        sm = open(smp).read()
        add = ''.join(f'<url><loc>{SITE}{u}</loc></url>\n' for u in ['/patents/'] + [f'/patents/{d["family"]}/' for d in fams] if f'<loc>{SITE}{u}</loc>' not in sm)
        if add: open(smp, 'w').write(sm.replace('</urlset>', add + '</urlset>'))
    return len(fams), sum(len(d['patents']) for d in fams)
