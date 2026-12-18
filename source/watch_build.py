# Plant watch and funding calls: the parts of First Tonne that change every week.
# Loaded from source/watch/plants/*.json and source/watch/calls.json, built by ask.py into
#   /watch/            map, "what moved", every plant with filters and a follow button
#   /watch/<slug>/     one plant: status, gate, dated timeline, what to watch, sources
#   /funding/          open calls by deadline, with filters and a calendar download
#   /watch/plants.json, /watch/changes.json, /watch/feed.xml, /funding/calls.json  (feeds for the weekly email and readers)
# Rules, as for the case library: every update carries a dated public source; nothing is estimated; company
# claims are marked; money stays in the currency the source gives unless the source gives US dollars too.
import os, json, glob, html, math, datetime, urllib.parse
from email.utils import format_datetime

HERE = os.path.dirname(os.path.abspath(__file__))
def esc(x): return html.escape(str(x), quote=True)

STATUS = [  # order = life cycle; colour used on the map and pills
    ('planned', 'Planned', '#8FA3BF', 'Announced or being financed, not yet building.'),
    ('building', 'Building', '#2EE9FF', 'Under construction.'),
    ('commissioning', 'Commissioning', '#FFD166', 'Built, starting up, first product not yet steady.'),
    ('ramping', 'Ramping up', '#F4B740', 'Producing, working towards nameplate.'),
    ('operating', 'Operating', '#5BE49B', 'Running commercially.'),
    ('restarting', 'Restarting', '#C39BFF', 'Restarting under a new owner or plan.'),
    ('paused', 'Paused', '#FF8A4C', 'Work stopped, project not formally ended.'),
    ('stopped', 'Stopped', '#FF5C6C', 'Cancelled or closed.'),
]
SLAB = {k: l for k, l, c, d in STATUS}
SCOL = {k: c for k, l, c, d in STATUS}
SDESC = {k: d for k, l, c, d in STATUS}
EXTRA_SECTORS = {'geothermal': 'Geothermal'}
WATCH_FAILS_EXTRA = {}
CALL_STAGES = {'lab': 'Lab', 'pilot-decision': 'Pilot decision', 'pilot': 'Pilot or demo', 'first-plant': 'First plant', 'plant-two': 'Running at scale'}
MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

def fdate(d):
    """2026-04-14 -> 14 Apr 2026; 2024-03 -> Mar 2024."""
    p = d.split('-')
    if len(p) == 3: return f'{int(p[2])} {MONTHS[int(p[1]) - 1]} {p[0]}'
    if len(p) == 2: return f'{MONTHS[int(p[1]) - 1]} {p[0]}'
    return d

# Equal Earth projection, the same maths as d3-geo's geoEqualEarth, with the scale and translate saved in world.json
A1, A2, A3, A4, M = 1.340264, -0.081106, 0.000893, 0.003796, math.sqrt(3) / 2
def project(W, lon, lat):
    lam, phi = math.radians(lon), math.radians(lat)
    l = math.asin(M * math.sin(phi)); l2 = l * l; l6 = l2 ** 3
    x = lam * math.cos(l) / (M * (A1 + 3 * A2 * l2 + l6 * (7 * A3 + 9 * A4 * l2)))
    y = l * (A1 + A2 * l2 + l6 * (A3 + A4 * l2))
    return W['tx'] + W['k'] * x, W['ty'] - W['k'] * y

def load(sectors, fails, case_slugs):
    plants = []
    for p in sorted(glob.glob(os.path.join(HERE, 'watch', 'plants', '*.json'))):
        x = json.load(open(p, encoding='utf-8'))
        s = x['slug']
        assert os.path.basename(p) == s + '.json', f'watch: file name must match slug {s}'
        assert x['status'] in SLAB, f'{s}: status {x["status"]}'
        assert x['gate'] in 'ABCDE' and len(x['gate']) == 1, f'{s}: gate'
        assert x['sector'] in sectors or x['sector'] in EXTRA_SECTORS, f'{s}: sector {x["sector"]}'
        for f in x.get('watch', []): assert f in fails, f'{s}: watch item {f}'
        if x.get('case'): assert x['case'] in case_slugs, f'{s}: unknown case {x["case"]}'
        ids = {z['id'] for z in x['sources']}
        assert len(ids) == len(x['sources']), f'{s}: duplicate source id'
        for z in x['sources']:
            assert z['date'] and z['url'].startswith('http') and z['title'] and z['publisher'], f'{s}: source {z["id"]} incomplete'
        assert len(x['sources']) >= 2, f'{s}: needs at least two dated sources'
        assert x['updates'], f'{s}: no updates'
        for u in x['updates']:
            assert u['status'] in SLAB, f'{s}: update status'
            assert len(u['date']) == 10, f'{s}: update date must be YYYY-MM-DD'
            assert u['src'] and all(r in ids for r in u['src']), f'{s}: update cites unknown source'
        x['updates'] = sorted(x['updates'], key=lambda u: u['date'])
        assert x['updates'][-1]['status'] == x['status'], f'{s}: latest update status must equal plant status'
        x['last'] = x['updates'][-1]['date']
        plants.append(x)
    calls = json.load(open(os.path.join(HERE, 'watch', 'calls.json'), encoding='utf-8'))['calls']
    for c in calls:
        assert c['url'].startswith('http') and c['checked'] and c['source'], f'call {c["id"]}: source'
        assert c['rolling'] or c['deadlines'], f'call {c["id"]}: needs deadlines or rolling'
        for st in c['stages']: assert st in CALL_STAGES, f'call {c["id"]}: stage {st}'
    for p in plants:
        assert set(p.get('seats', {})) == {k for k, _ in SEATS}, f"{p['slug']}: needs a seats line for each of {[k for k, _ in SEATS]}"
    return plants, calls

REGIONS = {  # order shown on the chips
 'North America': ['United States', 'Canada', 'Mexico'],
 'Latin America': ['Brazil', 'Chile', 'Argentina', 'Colombia', 'Peru', 'Uruguay', 'Paraguay', 'Costa Rica'],
 'Europe': ['Sweden', 'Iceland', 'Norway', 'Finland', 'Denmark', 'Germany', 'France', 'Netherlands', 'Belgium', 'Spain', 'Portugal', 'Italy', 'United Kingdom', 'Ireland', 'Austria', 'Switzerland', 'Poland', 'Czechia', 'Hungary', 'Romania', 'Greece', 'Slovakia', 'Estonia', 'Lithuania', 'Latvia'],
 'Africa': ['Namibia', 'South Africa', 'Morocco', 'Egypt', 'Kenya', 'Mauritania', 'Nigeria', 'Ghana', 'Tunisia', 'Ethiopia', 'Rwanda', 'Senegal', 'Zimbabwe'],
 'Asia': ['China', 'India', 'Japan', 'South Korea', 'Taiwan', 'Indonesia', 'Malaysia', 'Singapore', 'Thailand', 'Vietnam', 'Philippines', 'Kazakhstan', 'Uzbekistan', 'Pakistan', 'Bangladesh', 'Turkey', 'Israel', 'Jordan'],
 'Oceania': ['Australia', 'New Zealand'],
}
CREG = {c: r for r, cs in REGIONS.items() for c in cs}
def region(p):
    assert p['country'] in CREG, f"{p['slug']}: add {p['country']} to REGIONS in watch_build.py"
    return CREG[p['country']]

SEATS = [('investor', 'Investor'), ('board', 'Board'), ('cto-founder', 'Founder, CEO or CTO'), ('engineer', 'Engineer'), ('scientist', 'Scientist'), ('policy', 'Policy and funders')]
def seat_block(p):
    tabs = ''.join(f'<button type="button" class="pw-seat" data-seat="{k}" aria-pressed="false">{esc(l)}</button>' for k, l in SEATS)
    rows = ''.join(f'<div class="pw-sl" data-seat="{k}"><dt>{esc(l)}</dt><dd>{esc(p["seats"][k])}</dd></div>' for k, l in SEATS)
    return (f'<h2 class="pw-h">Why it matters to you</h2><div class="pw-seats" role="group" aria-label="Your seat">{tabs}</div>'
            f'<dl class="pw-sls">{rows}</dl>')

def sector_label(sectors, k):
    v = EXTRA_SECTORS.get(k) or sectors[k]
    return v if isinstance(v, str) else v[0]

def pill(st):
    return f'<span class="pw-pill" style="--pc:{SCOL[st]}"><i></i>{esc(SLAB[st])}</span>'

def world_svg(W, plants, big=True, focus=None):
    """The world in dark grey with one lit dot per plant. Plants in the same town are nudged apart so every dot can be clicked."""
    pts, out = [], []
    for p in sorted(plants, key=lambda p: -p['lat']):
        x, y = project(W, p['lon'], p['lat'])
        for _ in range(8):
            if all((x - a) ** 2 + (y - b) ** 2 > 81 for a, b in pts): break
            x += 7
        pts.append((x, y))
        cls = 'pw-dot' + (' on' if focus == p['slug'] else '')
        out.append(f'<a href="/watch/{esc(p["slug"])}/" class="{cls}" data-s="{esc(p["slug"])}" data-st="{p["status"]}" data-sec="{esc(p["sector"])}" data-reg="{esc(region(p))}" style="--pc:{SCOL[p["status"]]}">'
                   f'<title>{esc(p["name"])}, {esc(p["place"])}, {esc(p["country"])}: {esc(SLAB[p["status"]])}</title>'
                   f'<circle class="h" cx="{x:.1f}" cy="{y:.1f}" r="13"/><circle class="g" cx="{x:.1f}" cy="{y:.1f}" r="9"/><circle class="c" cx="{x:.1f}" cy="{y:.1f}" r="4.2"/></a>')
    vb = f'0 0 {W["w"]} {W["h"]}'
    if not focus and pts:
        # Frame the map on where the plants are (most are in North America and Europe), so the dots read at phone size.
        xs, ys = [a for a, b in pts], [b for a, b in pts]
        x0, x1, y0, y1 = min(xs) - 60, max(xs) + 60, min(ys) - 40, max(ys) + 40
        vw = max(x1 - x0, 2.5 * (y1 - y0), 420); vh = vw / 2.5
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        vb = f'{max(0, min(W["w"] - vw, cx - vw / 2)):.0f} {max(0, min(W["h"] - vh, cy - vh / 2)):.0f} {vw:.0f} {vh:.0f}'
    if focus:
        f = next(p for p in plants if p['slug'] == focus)
        fx, fy = project(W, f['lon'], f['lat'])
        vw, vh = 420, 210
        vb = f'{max(0, min(W["w"] - vw, fx - vw / 2)):.0f} {max(0, min(W["h"] - vh, fy - vh / 2)):.0f} {vw} {vh}'
    return (f'<svg class="pw-map{" pw-mini" if focus else ""}" viewBox="{vb}" role="img" aria-label="World map of the plants on watch">'
            f'<path class="land" d="{W["d"]}"/>' + ''.join(out) + '</svg>')

def update_li(p, u, srcmap, show_plant=False):
    refs = ' '.join(f'<a class="pw-src" href="{esc(srcmap[r]["url"])}" rel="noopener" title="{esc(srcmap[r]["publisher"])}, {esc(fdate(srcmap[r]["date"]))}">{esc(srcmap[r]["publisher"])}</a>' for r in u['src'])
    who = f'<a class="pw-up-p" href="/watch/{esc(p["slug"])}/">{esc(p["name"])}</a> ' if show_plant else ''
    return (f'<li class="pw-up" data-d="{u["date"]}" data-s="{esc(p["slug"])}"><span class="pw-up-d">{"about " if u.get("approx") else ""}{esc(fdate(u["date"] if not u.get("approx") else u["date"][:7]))}</span>'
            f'<div>{who}{pill(u["status"])}<p>{esc(u["text"])}</p><p class="pw-up-s">{refs}</p></div></li>')

def changes(plants):
    rows = []
    for p in plants:
        srcmap = {z['id']: z for z in p['sources']}
        for u in p['updates']:
            rows.append(dict(plant=p['slug'], name=p['name'], org=p['org'], sector=p['sector'], country=p['country'], date=u['date'], added=u.get('added', u['date']), approx=bool(u.get('approx')),
                             status=u['status'], text=u['text'], sources=[dict(publisher=srcmap[r]['publisher'], title=srcmap[r]['title'], date=srcmap[r]['date'], url=srcmap[r]['url']) for r in u['src']]))
    return sorted(rows, key=lambda r: r['date'], reverse=True)

def build_pages(gen, OUT, SITE, head, api, sectors, fails, cases_by_slug):
    plants, calls = load(sectors, fails, set(cases_by_slug))
    W = json.load(open(os.path.join(HERE, 'world.json')))
    today = datetime.date.today().isoformat()
    os.makedirs(OUT + '/watch', exist_ok=True); os.makedirs(OUT + '/funding', exist_ok=True)
    WHEAD = head + '<script src="/assets/js/watch.js?v=3" defer></script>'
    PATFAM = {}
    import patents_build
    for f in [] if not patents_build.ENABLED else sorted(glob.glob(os.path.join(HERE, 'patents', '*.json'))):
        if f.endswith('.trend.json'): continue
        d = json.load(open(f, encoding='utf-8'))
        for s in d.get('plants', []): PATFAM.setdefault(s, []).append((d['family'], d['title']))
    CFG = f'<div id="ftw" data-api="{html.escape(api or "")}" hidden></div>'
    def wpage(path, title, desc, body, **kw): return gen.page(path, title, desc, body + CFG, **kw)
    CH = changes(plants)

    # ---------- feeds ----------
    # Plant watch data is NOT openly licensed (Tesh, 17 Dec 2026: a paid tier is planned). Publish only the slim index
    # the /me/ page needs (name, org, status, last news), never the timelines, sources or seat lines in bulk.
    feed_plants = [{k: p[k] for k in ('slug', 'name', 'org', 'sector', 'country', 'status', 'last')} | {'url': f'{SITE}/watch/{p["slug"]}/'} for p in plants]
    meta = {'name': 'First Tonne Plant watch', 'rights': 'All rights reserved. Not licensed for reuse; quote with a link to the plant page.', 'built': today, 'url': f'{SITE}/watch/'}
    json.dump(meta | {'plants': feed_plants}, open(OUT + '/watch/plants.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(meta | {'changes': CH[:200]}, open(OUT + '/watch/changes.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump({'name': 'First Tonne funding calls', 'built': today, 'url': f'{SITE}/funding/', 'note': 'Deadlines move: confirm on the funder\'s page.', 'calls': calls},
              open(OUT + '/funding/calls.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    items = ''
    for r in CH[:40]:
        d = datetime.datetime.strptime(r['date'], '%Y-%m-%d').replace(hour=9, tzinfo=datetime.timezone.utc)
        items += (f'<item><title>{esc(r["name"])}: {esc(SLAB[r["status"]])}</title><link>{SITE}/watch/{r["plant"]}/</link>'
                  f'<guid isPermaLink="false">{r["plant"]}-{r["date"]}</guid><pubDate>{format_datetime(d)}</pubDate>'
                  f'<description>{esc(r["text"] + " Source: " + "; ".join(s["publisher"] + ", " + s["date"] for s in r["sources"]))}</description></item>')
    open(OUT + '/watch/feed.xml', 'w', encoding='utf-8').write(
        f'<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>First Tonne Plant watch</title><link>{SITE}/watch/</link>'
        f'<description>What moved at the first-of-a-kind plants we follow, each with its dated source.</description>{items}</channel></rss>')

    # ---------- /watch/ ----------
    counts = {k: sum(1 for p in plants if p['status'] == k) for k, *_ in STATUS}
    NSRC = sum(len(p['sources']) for p in plants); NPUB = len({z['publisher'] for p in plants for z in p['sources']}); NUPD = sum(len(p['updates']) for p in plants)
    legend = ''.join(f'<button type="button" class="pw-chip" data-f="st" data-v="{k}" style="--pc:{c}"><i></i>{esc(l)} <b>{counts[k]}</b></button>'
                     for k, l, c, d in STATUS if counts[k])
    secs = sorted({p['sector'] for p in plants}, key=lambda k: sector_label(sectors, k))
    scount = {k: sum(1 for p in plants if p['sector'] == k) for k in secs}
    secchips = ''.join(f'<button type="button" class="pw-chip" data-f="sec" data-v="{esc(k)}">{esc(sector_label(sectors, k))} <b>{scount[k]}</b></button>' for k in secs)
    rcount = {r: sum(1 for p in plants if region(p) == r) for r in REGIONS}
    regchips = ''.join(f'<button type="button" class="pw-chip" data-f="reg" data-v="{esc(r)}">{esc(r)} <b>{n}</b></button>' for r, n in rcount.items() if n)
    cards = ''
    for p in sorted(plants, key=lambda p: p['last'], reverse=True):
        u = p['updates'][-1]
        cards += (f'<article class="pw-card" data-s="{esc(p["slug"])}" data-st="{p["status"]}" data-sec="{esc(p["sector"])}" data-reg="{esc(region(p))}" data-d="{p["last"]}">'
                  f'<p class="pw-k">{esc(sector_label(sectors, p["sector"]))} &middot; {esc(p["country"])}</p>'
                  f'<h3><a href="/watch/{esc(p["slug"])}/">{esc(p["name"])}</a></h3><p class="pw-org">{esc(p["org"])}</p>'
                  f'<p class="pw-meta">{pill(p["status"])}<span class="pw-gate" title="{esc(dict((l, t) for l, t, q in gen.GATES)[p["gate"]])}">Gate {p["gate"]}</span><span class="pw-new" hidden>New</span></p>'
                  f'<p class="pw-last"><span>{esc(fdate(u["date"]))}</span> {esc(u["text"][:190].rsplit(" ", 1)[0] + "…" if len(u["text"]) > 190 else u["text"])}</p>'
                  + ''.join(f'<p class="pw-cs" data-seat="{k}" hidden><b>For you:</b> {esc(p["seats"][k])}</p>' for k, _ in SEATS) +
                  f'<button type="button" class="pw-follow" data-s="{esc(p["slug"])}" aria-pressed="false"><span>Follow</span></button></article>')
    recent = ''
    for r in CH[:8]:
        p = next(x for x in plants if x['slug'] == r['plant'])
        u = next(x for x in p['updates'] if x['date'] == r['date'] and x['text'] == r['text'])
        recent += update_li(p, u, {z['id']: z for z in p['sources']}, show_plant=True)
    nxt = sorted((c for c in calls if c['deadlines'] and max(c['deadlines']) >= today), key=lambda c: min(d for d in c['deadlines'] if d >= today))[:3]
    fund = ''.join(f'<li><a href="/funding/#{esc(c["id"])}">{esc(c["title"])}</a><span class="pw-dl" data-dl="{min(d for d in c["deadlines"] if d >= today)}">{esc(fdate(min(d for d in c["deadlines"] if d >= today)))}</span></li>' for c in nxt)
    body = f'''<section class="hero lib-hero pw-hero"><div class="wrap">
<p class="kick">Plant watch</p>
<h1 class="cs-h1">The first plants being built <em>right now.</em></h1>
<p class="lede w">{len(plants)} first-of-a-kind plants, followed from announcement to steady operation. Every update names its dated source.</p>
</div></section>
<section class="tight pw-sec"><div class="wrap">
<div class="pw-mapwrap">{world_svg(W, plants)}<div class="pw-legend" role="group" aria-label="Filter by status">{legend}</div></div>
<div class="pw-cols">
 <div class="pw-main">
  <div class="pw-bar">
   <div class="pw-chips" role="group" aria-label="Show"><button type="button" class="pw-chip on" data-f="all">All plants</button><button type="button" class="pw-chip" data-f="mine">Following <b class="pw-nf">0</b></button></div>
   <p class="pw-fl">Your seat</p><div class="pw-seats" role="group" aria-label="Your seat">{''.join(f'<button type="button" class="pw-seat" data-seat="{k}" aria-pressed="false">{esc(l)}</button>' for k, l in SEATS)}</div>
   <p class="pw-fl">Industry</p><div class="pw-chips" role="group" aria-label="Filter by industry">{secchips}</div>
   <p class="pw-fl">Region</p><div class="pw-chips" role="group" aria-label="Filter by region">{regchips}</div>
  </div>
  <p class="pw-count small mute" aria-live="polite"></p>
  <p class="pw-seen small mute" hidden></p>
  <div class="pw-grid">{cards}</div>
  <p class="pw-empty mute" hidden><span class="pw-e1">No plant matches all of these filters. Tap <b>All plants</b> to clear them.</span><span class="pw-e2">Nothing here yet. Tap <b>Follow</b> on a plant and it will show here, with a <b>New</b> mark when something moves.</span></p>
 </div>
 <aside class="pw-side">
  <h2 class="pw-h">What moved</h2><ol class="pw-ups">{recent}</ol>
  <h2 class="pw-h">Funding deadlines</h2><ul class="pw-fund">{fund}</ul><p><a class="door-go" href="/funding/">All open calls &rarr;</a></p>
  <h2 class="pw-h">Keep up</h2><p class="small">Follow plants on this page and they stay marked on this device. <a href="/watch/feed.xml">RSS feed</a>.</p>{'<p class="small">Who holds the patents behind these plants: <a href="/patents/">Patent watch</a>.</p>' if PATFAM else ''}
  <p class="small pw-mail" hidden><a href="/me/">Sign in</a> to get a weekly email of what moved and the deadlines in your sector.</p>
 </aside>
</div>
<div class="pw-how" id="trust"><h2 class="pw-h">Why you can trust this</h2>
<ul class="pw-trust">
<li><b>Every update names its source and date.</b> {NSRC} dated public sources from {NPUB} publishers behind {NUPD} updates, each linked on the plant&rsquo;s page. Every plant has at least two.</li>
<li><b>Company claims are marked.</b> When the only source is the company itself, the update says so. Where two sources disagree, both figures are shown.</li>
<li><b>Nothing is guessed.</b> An unknown date or number is left out, never estimated. Approximate dates are marked as approximate.</li>
<li><b>Status and gate follow written rules.</b> Each status has a fixed meaning, shown on every plant&rsquo;s page, and the gate is the one the project faces now, from <a href="/five-gates/">Tesh&rsquo;s Five Gates</a>.</li>
<li><b>Independent.</b> No company pays to be listed or to change what is said about it, and no paid databases are used.</li>
<li><b>A dated record.</b> Updates are never edited away: each plant keeps its full timeline, so you can see what was said and when. New updates also go out on the <a href="/watch/feed.xml">RSS feed</a>.</li>
<li><b>Checked every week.</b> Each plant page shows the date it was last checked. Spotted something wrong or out of date? Use the box at the foot of the page and it is corrected with a source.</li>
</ul>
<p class="small mute">A plant is listed when it is the first of its kind at commercial or near-commercial scale, the first of its technology in a region, or a new company&rsquo;s first commercial plant, and has public, dated reporting. Plants that copy a proven design are left out.</p></div>
</div></section>'''
    ld = [{'@context': 'https://schema.org', '@type': 'Dataset', 'name': 'First Tonne Plant watch', 'url': f'{SITE}/watch/',
           'description': 'Status, gate and dated public sources for first-of-a-kind plants being built or started up.',
           'dateModified': today}]
    wpage('/watch/', 'Plant watch: first-of-a-kind plants being built now',
             f'{len(plants)} first-of-a-kind plants followed from announcement to steady operation, on a map, with what moved this week and the dated source for every update.',
             body, head=WHEAD + '<link rel="alternate" type="application/rss+xml" title="First Tonne Plant watch" href="/watch/feed.xml">', ld=ld)

    # ---------- /watch/<slug>/ ----------
    GT = {l: (t, q) for l, t, q in gen.GATES}
    for p in plants:
        srcmap = {z['id']: z for z in p['sources']}
        tl = ''.join(update_li(p, u, srcmap) for u in reversed(p['updates']))
        wl = ''.join(f'<li><a href="/cases/?fail={esc(f)}">{esc(fails[f])}</a></li>' for f in p.get('watch', []))
        case = cases_by_slug.get(p.get('case') or '')
        same = [x for x in plants if x['sector'] == p['sector'] and x['slug'] != p['slug']][:4]
        sl = ''.join(f'<li><a href="/watch/{esc(x["slug"])}/">{esc(x["name"])}</a> {pill(x["status"])}</li>' for x in same)
        srcs = ''.join(f'<li><a href="{esc(z["url"])}" rel="noopener">{esc(z["title"])}</a>, {esc(z["publisher"])}, {esc(fdate(z["date"]))}</li>' for z in p['sources'])
        gt, gq = GT[p['gate']]
        q = urllib.parse.quote(f'What does the {p["name"]} ({p["org"]}) tell someone planning a similar first plant? What should they check at Gate {p["gate"]}?')
        ask = f'<a class="btn ghost" href="/ask/?q={q}">Ask what this means for your plant</a>' if api else ''
        met = p.get('metrics') or {}
        metl = ''
        if met.get('cost_plan_usd_m') and met.get('cost_latest_usd_m'):
            g = round(100 * (met['cost_latest_usd_m'] / met['cost_plan_usd_m'] - 1))
            metl = f'<div><dt>Cost estimate</dt><dd>USD {met["cost_plan_usd_m"]:,}m to USD {met["cost_latest_usd_m"]:,}m (+{g}%) so far</dd></div>'
        body = f'''<section class="hero lib-hero pw-hero"><div class="wrap">
<p class="kick"><a href="/watch/">Plant watch</a> &middot; {esc(sector_label(sectors, p["sector"]))}</p>
<h1 class="cs-h1">{esc(p["name"])}</h1>
<p class="lede w">{esc(p["org"])}, {esc(p["place"])}, {esc(p["country"])}. {esc(p["tech"])}.</p>
<p class="pw-meta big">{pill(p["status"])}<a class="pw-gate" href="/five-gates/#gate-{p["gate"].lower()}">Gate {p["gate"]}: {esc(gt)}</a>
<button type="button" class="pw-follow" data-s="{esc(p["slug"])}" aria-pressed="false"><span>Follow</span></button></p>
</div></section>
<section class="tight pw-sec"><div class="wrap pw-cols">
<div class="pw-main">
 <h2 class="pw-h">Why it is on the watch list</h2><p class="pw-why">{esc(p["why"])}</p>
 {seat_block(p)}
 <dl class="pw-facts"><div><dt>Size</dt><dd>{esc(p["capacity"])}</dd></div><div><dt>Next milestone</dt><dd>{esc(p["target"])}</dd></div>
 <div><dt>Status</dt><dd>{esc(SLAB[p["status"]])}: {esc(SDESC[p["status"]])}</dd></div>{metl}
 <div><dt>The question at this gate</dt><dd>{esc(gq)}</dd></div></dl>
 <h2 class="pw-h">What happened, newest first</h2><ol class="pw-ups pw-tl">{tl}</ol>
 {'<p class="small mute">Several updates here come from the company itself and have not been independently checked.</p>' if p.get('vendor') else ''}
 <p class="pw-ask">{ask}</p>
</div>
<aside class="pw-side">
 {world_svg(W, plants, focus=p["slug"])}
 {f'<h2 class="pw-h">What to watch for</h2><ul class="pw-wl">{wl}</ul><p class="small mute">Each links to the cases in the library where that went wrong.</p>' if wl else ''}
 {''.join(f'<h2 class="pw-h">Patents in this field</h2><p><a href="/patents/{f}/">{esc(t)}</a>: who holds what, what has expired, the white space.</p>' for f, t in PATFAM.get(p['slug'], []))}
 {f'<h2 class="pw-h">The case so far</h2><p><a href="/cases/{esc(case["slug"])}/">{esc(case["title"])}</a></p>' if case else ''}
 {f'<h2 class="pw-h">Same sector</h2><ul class="pw-same">{sl}</ul>' if sl else ''}
 <h2 class="pw-h">Sources</h2><ul class="pw-srcs small">{srcs}</ul>
 <p class="small mute">Last checked {esc(fdate(p["checked"]))}. <a href="/watch/#trust">How we check</a>.</p>
</aside></div></section>'''
        wpage(f'/watch/{p["slug"]}/', f'{p["name"]} ({p["org"]}): status and timeline',
                 f'{p["name"]}, {p["place"]}, {p["country"]}: {SLAB[p["status"]].lower()}. {p["why"]}'[:300], body, head=WHEAD)

    # ---------- /funding/ ----------
    def nextdl(c):
        f = [d for d in c['deadlines'] if d >= today]
        return min(f) if f else ('9999-12-31' if c['rolling'] else '0000')
    live = sorted([c for c in calls if c['rolling'] or any(d >= today for d in c['deadlines'])], key=nextdl)
    regions = sorted({c['region'] for c in live})
    rchips = ''.join(f'<button type="button" class="pw-chip" data-f="reg" data-v="{esc(r)}">{esc(r)}</button>' for r in regions)
    stchips = ''.join(f'<button type="button" class="pw-chip" data-f="stg" data-v="{k}">{esc(v)}</button>' for k, v in CALL_STAGES.items() if any(k in c['stages'] for c in live))
    rows = ''
    for c in live:
        nd = nextdl(c)
        opens_later = c.get('opens') and c['opens'] > today
        when = ('Rolling, no deadline' if c['rolling'] and not c['deadlines'] else
                ('Opens ' + fdate(c['opens']) + ', closes ' + fdate(nd)) if opens_later else
                'Next deadline ' + fdate(nd))
        more = [d for d in c['deadlines'] if d >= today and d != nd]
        rows += (f'<article class="fc" id="{esc(c["id"])}" data-reg="{esc(c["region"])}" data-stg="{" ".join(c["stages"])}" data-dl="{"" if nd.startswith("9") else nd}">'
                 f'<p class="pw-k">{esc(c["kind"])} &middot; {esc(c["region"])}</p>'
                 f'<h3><a href="{esc(c["url"])}" rel="noopener">{esc(c["title"])}</a></h3><p class="pw-org">{esc(c["funder"])}</p>'
                 f'<p class="fc-when"><b>{esc(when)}</b>{"<span class=\"pw-dl\" data-dl=\"" + nd + "\"></span>" if not nd.startswith("9") else ""}'
                 + (f'<br><span class="small mute">Later rounds: {esc(", ".join(fdate(d) for d in more))}</span>' if more else '') + '</p>'
                 f'<dl class="pw-facts"><div><dt>How much</dt><dd>{esc(c["amount"])}</dd></div><div><dt>Who can apply</dt><dd>{esc(c["who"])}</dd></div>'
                 f'<div><dt>Stages</dt><dd>{esc(", ".join(CALL_STAGES[s] for s in c["stages"]))}</dd></div></dl>'
                 + (f'<p class="small">{esc(c["note"])}</p>' if c.get('note') else '') +
                 f'<p class="small mute">Source: <a href="{esc(c["url"])}" rel="noopener">{esc(c["source"])}</a>. Checked {esc(fdate(c["checked"]))}.</p>'
                 + f'<p class="small"><a href="/funding/kit/?call={esc(c["id"])}">Draft my application for this call &rarr;</a></p>'
                 + (f'<p><button type="button" class="pw-ics" data-id="{esc(c["id"])}" data-t="{esc(c["title"])}" data-dl="{nd}" data-u="{esc(c["url"])}">Add the deadline to my calendar</button></p>' if not nd.startswith('9') else '') +
                 '</article>')
    body = f'''<section class="hero lib-hero pw-hero"><div class="wrap">
<p class="kick"><a href="/watch/">Plant watch</a> &middot; Funding</p>
<h1 class="cs-h1">Open funding calls, <em>by deadline.</em></h1>
<p class="lede w">Grants, loans and auctions for scale-up work, with who can apply and the date that matters. Checked every week.</p>
<p class="fc-kit"><a class="btn" href="/funding/kit/">Draft your application</a> <span class="small mute">The funding kit drafts the work plan, risk-based milestones and risk register reviewers score. Free during the beta.</span></p>
</div></section>
<section class="tight pw-sec"><div class="wrap">
<div class="pw-bar"><div class="pw-chips" role="group" aria-label="Filter calls"><button type="button" class="pw-chip on" data-f="all">All</button>{rchips}{stchips}</div></div>
<div class="fc-list">{rows}</div>
<p class="pw-empty mute" hidden>No open call matches those filters.</p>
<p class="small mute fc-foot">Deadlines move and calls close early. Always confirm on the funder&rsquo;s own page before you plan around a date. Missing a call you know about? Tell us in the box below. <a href="/funding/calls.json">Data (JSON)</a>.</p>
</div></section>'''
    wpage('/funding/', 'Open funding calls for scale-up, by deadline',
             f'{len(live)} open grants, loans and auctions for deep tech scale-up in the EU, UK and US, sorted by deadline, with who can apply and the source for each.',
             body, head=WHEAD)

    # ---------- sitemap ----------
    smp = OUT + '/sitemap.xml'
    if os.path.exists(smp):
        sm = open(smp).read()
        add = ''.join(f'<url><loc>{SITE}{u}</loc></url>\n' for u in ['/watch/', '/funding/'] + [f'/watch/{p["slug"]}/' for p in plants] if f'<loc>{SITE}{u}</loc>' not in sm)
        if add: open(smp, 'w').write(sm.replace('</urlset>', add + '</urlset>'))
    return plants, calls, CH

def add_chunks(chunks, plants):
    """Plant watch entries for the assistant's knowledge base, so it can answer 'where is X now?' with the dated source."""
    n = 0
    for p in plants:
        ups = ' '.join(f'{fdate(u["date"])}: {u["text"]}' for u in p['updates'])
        txt = (f'Plant watch: {p["name"]} ({p["org"]}), {p["place"]}, {p["country"]}. {p["tech"]}. Status: {SLAB[p["status"]]} (as of {fdate(p["last"])}); '
               f'facing Gate {p["gate"]}. Size: {p["capacity"]}. Next milestone: {p["target"]}. Why it matters: {p["why"]} By seat: ' + ' '.join(f'{l}: {p["seats"][k]}' for k, l in SEATS) + f' Timeline: {ups}')
        chunks.append(dict(id=len(chunks), kind='plant', label=f'Plant watch: {p["name"]} ({p["org"]})', url=f'/watch/{p["slug"]}/', ref=p['slug'], text=txt))
        n += 1
    return n
