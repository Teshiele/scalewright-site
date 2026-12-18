"""The home page (redesign 2027, phase 1; Tesh agreed the concept on 18 Dec 2026).

One front door and five jobs that every visitor shares: Make it, Prove it scales, Fund it, Decide it, Track it.
Roles overlap, so the page is not split by role. "Tailor for" only highlights the jobs a seat usually needs first
and marks its key links; it never hides anything. Every number is read from the coded files at build time, except
the live count of manufacturer profiles, which the site Worker fills from the firms table when the page is served
(<!--mkc:num-->), so no firm data sits in this public repo.

Each job also lists what is coming and paid, so future offerings have a home on the page from day one.
"""
import re
import os, json, glob, html, statistics, collections, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
esc = html.escape


def _q(role, q):
    return f'/ask/?role={role}&amp;q={urllib.parse.quote(q)}'


def numbers(cases):
    shut = [c for c in cases if c['outcome'] == 'shut-down']
    fin = sum('financing' in c['failures'] for c in shut)
    delays = [c['metrics']['delay_years'] for c in cases if (c.get('metrics') or {}).get('delay_years')]
    plants = [json.load(open(f, encoding='utf-8')) for f in glob.glob(os.path.join(HERE, 'watch', 'plants', '*.json'))]
    st = collections.Counter(p.get('status') for p in plants)
    routes = [json.load(open(f, encoding='utf-8')) for f in glob.glob(os.path.join(HERE, 'routes', '*.json'))]
    written = sum(1 for r in routes if r.get('routes'))
    nroutes = sum(len(r.get('routes') or []) for r in routes)
    return dict(n=len(cases), shut=len(shut), fin=fin, nd=len(delays),
                delay=statistics.median(delays) if delays else 0,
                plants=len(plants), moving=st['building'] + st['commissioning'], written=written, nroutes=nroutes)


def depth(cases=None):
    """What every answer is built from, counted from the files. Shown on the home page and on /ask/ so the
       depth behind the engine is visible before anyone types a question (Tesh, 18 Dec 2026)."""
    if cases is None:
        cases = [json.load(open(f, encoding='utf-8')) for f in glob.glob(os.path.join(HERE, 'cases', '*.json'))]
    N = numbers(cases)
    srcs = len({s['url'] for c in cases for s in c.get('sources', [])})
    sect = len({c['sector'] for c in cases})
    reports = len(json.load(open(os.path.join(HERE, 'reports.json'), encoding='utf-8'))['reports'])
    ev = len(json.load(open(os.path.join(HERE, 'evidence.json'), encoding='utf-8'))['evidence'])
    return [
        (str(N['n']), f'scale-ups coded by gate, outcome and failure, in {sect} sectors', '/cases/'),
        (str(srcs), 'dated public sources behind those cases', '/cases/method/'),
        (str(N['nroutes']), f'process routes compared across {N["written"]} processes', '/routes/'),
        (str(reports), 'government audit and safety reports, read in full text', '/evidence/'),
        (str(ev), 'outside studies and benchmarks (RAND, AACE and others)', '/evidence/'),
        (str(N['plants']), 'first-of-a-kind plants tracked on Plant watch', '/watch/'),
    ]


def depth_html(items, cls='fh-depth'):
    return (f'<div class="{cls}"><p class="fh-dl">Every answer is built from</p><ul>' +
            ''.join(f'<li><a href="{u}"><b>{n}</b><span>{esc(t)}</span></a></li>' for n, t, u in items) +
            '<li class="fh-dx"><span>plus published calculators, gate checklists and four field guides, with every claim linked to its source</span></li></ul></div>')


# The five jobs. Links go to pages that exist today; "soon" items are plain text, never a dead link.
def jobs(N):
    d = N['delay']; d = int(d) if d == int(d) else d
    return [
        ('make', 'Make it', '#2EE9FF', 'Who can make it, at the scale you need next?',
         '<!--mkc:num-->', 'capability profiles of manufacturers, tollers and pilot plants, by process step',
         [('Search by process step', '/makers/capabilities/'), ('Scale-up partners', '/makers/capabilities/?q=pilot'),
          ('Open capacity board', '/makers/'), ('Send a brief', '/makers/#new'), ('Suppliers and services', '')],
         ['Paid introductions', 'Boosted capacity slots', 'Supplier listings'],
         'founders, engineers, scientists, policy'),
        ('prove', 'Prove it scales', '#3DDC97', 'What changes at scale, and how did others do it?',
         str(N['written']), f'processes compared route by route, {N["nroutes"]} routes in all',
         [('Process routes', '/routes/'), ('Physics at scale', '/cases/?fail=scale-physics'), ('Scale-up calculators', '/calc/'),
          ('Gate deliverables', '/scope/'), ('Raw material swaps', _q('scientist', 'Which raw materials or reagents in my lab recipe will not work at scale, and what do teams swap them for?'))],
         ['Benchmarks pack', 'Tech transfer pack'],
         'engineers, scientists, founders'),
        ('fund', 'Fund it', '#FFB547', 'How did teams pay for pilots and first plants?',
         f'{N["fin"]} of {N["shut"]}', 'shut-downs in the case library where financing failed',
         [('Funding calls', '/funding/'), ('Public money cases', '/cases/public-funding/'),
          ('Capital stack', _q('cto-founder', 'How should we combine equity, grants, venture debt and offtake to fund a first plant without losing control?')),
          ('Investor questions', '/for/investor/')],
         ['Grant matching', 'Capacity gap map'],
         'founders, investors, policy'),
        ('decide', 'Decide it', '#FF6B6B', 'What should we prove before we commit?',
         f'{d} years', f'median delay across {N["nd"]} coded cases with a published schedule',
         [('Tesh’s Five Gates', '/five-gates/'), ('Board questions by gate', '/for/board/'),
          ('Check an estimate', '/estimate/'), ('Red-team a document', '/review/')],
         ['Manufacturability check', 'Gate report for boards'],
         'boards, investors, founders'),
        ('track', 'Track it', '#B9A6FF', 'What is moving in the field right now?',
         f'{N["moving"]} of {N["plants"]}', 'watched plants building or commissioning',
         [('Plant watch', '/watch/'), ('Funding deadlines', '/funding/'), ('Follow plants', '/watch/'),
          ('Weekly email', '/me/')],
         ['Plant watch Pro', 'Demand signals'],
         'investors, suppliers, policy, manufacturers'),
    ]


# Keep a number with its unit ("20,000 t", "50 L", "USD 120m") so examples never break across lines.
_NB1 = re.compile(r'(\d[\d,.]*) (?=(?:t|L|kg|g|tonnes?|litres?|MW|kW|GW|MWh|bar|°C|m3|mL|ml|years?|months?|weeks?)\b)')
_NB2 = re.compile(r'\b(USD|EUR|GBP) (?=\d)')
def glue(s): return _NB2.sub('\\1\u00a0', _NB1.sub('\\1\u00a0', s))


# Seats: label, ask.js role (or ''), jobs to highlight, links to mark, example question, example path.
# Path steps: (text, small, job, url). Generic on purpose: no count we cannot show on the page it links to.
def seats(N):
    return {
        'all': ('Everyone', '', [], [],
                'Our bio-based solvent works at 50 L. The board wants a 20,000 t plant. What should we prove first?',
                [('Read when a team can skip the pilot', 'What they proved first, and what it cost', 'decide', '/answers/pilot-plant-or-not/'),
                 ('Compare routes for your process', 'Which held up from litres to tonnes', 'prove', '/routes/'),
                 ('See who runs pilot campaigns', 'Profiles by process step and scale', 'make', '/makers/capabilities/'),
                 ('Draft one brief for a trial run', 'Goes only to firms that opted in. Free.', 'make', '/makers/#new'),
                 ('Follow the plants and calls that matter', 'We tell you when they move', 'track', '/watch/')]),
        'cto-founder': ('Founder, CEO or CTO', 'cto-founder', ['make', 'fund', 'decide'], ['Send a brief', 'Capital stack', 'Tesh’s Five Gates'],
                        'Our bio-based solvent works at 50 L. The board wants a 20,000 t plant. What should we prove first?', None),
        'engineer': ('Engineer', 'engineer', ['make', 'prove'], ['Search by process step', 'Process routes', 'Scale-up calculators'],
                     'Moving a batch crystallisation from 20 L to 2,000 L. What changes, and who can run trials?',
                     [('Compare the crystallisation routes', 'Which held up from litres to tonnes', 'prove', '/routes/'),
                      ('Read cases where physics changed with scale', 'Mixing, heat transfer, impurities', 'prove', '/cases/?fail=scale-physics'),
                      ('Check the numbers with the calculators', 'Cost and time growth from real cases', 'decide', '/calc/'),
                      ('Find tollers for your step', 'Profiles by process step and scale', 'make', '/makers/capabilities/'),
                      ('Turn your notes into a brief', 'Volumes, steps, hazards, trial run', 'make', '/makers/#new')]),
        'scientist': ('Scientist', 'scientist', ['prove', 'make'], ['Gate deliverables', 'Scale-up partners', 'Raw material swaps'],
                      'Our catalyst works in the lab. What should we measure now so it survives scale-up?',
                      [('Read how often lab results replicate', 'What an independent check catches', 'prove', '/answers/how-often-do-lab-results-replicate/'),
                       ('Check the routes for your process', 'What changes between lab and pilot', 'prove', '/routes/'),
                       ('See what to deliver before the next gate', 'Robustness, raw materials, tolerances', 'prove', '/scope/scientist/'),
                       ('Find pilot and scale-up partners', 'Process development and pilot runs', 'make', '/makers/capabilities/?q=pilot'),
                       ('Follow plants built on your chemistry', 'Plant watch tells you when they move', 'track', '/watch/')]),
        'investor': ('Investor', 'investor', ['track', 'decide', 'fund'], ['Plant watch', 'Check an estimate', 'Investor questions'],
                     'A Series A electrolyser company says its first plant runs in 2028. Is that credible?',
                     [('See hydrogen plants on Plant watch', 'Status, delays, what moved', 'track', '/watch/'),
                      ('Benchmark delay and cost growth', 'From coded cases, with their base', 'decide', '/answers/first-of-a-kind-plant-cost-overrun/'),
                      ('Read the questions investors ask', 'By gate, with the evidence to request', 'decide', '/for/investor/'),
                      ('Check who could make its stacks or parts', 'Profiles by step and region', 'make', '/makers/capabilities/'),
                      ('Get what moved by email', 'Weekly, when plants change status', 'track', '/me/')]),
        'board': ('Board or executive', 'board', ['decide', 'fund'], ['Board questions by gate', 'Tesh’s Five Gates', 'Check an estimate'],
                  'Management wants to approve a USD 120m first plant. What should the board ask?',
                  [('Board questions for the investment decision', 'Gate C, from the cases decided there', 'decide', '/for/board/'),
                   ('Check the estimate against the library', 'Delay and cost growth from coded cases', 'decide', '/estimate/'),
                   ('Read cases where claims went unchecked', 'What the board missed', 'decide', '/cases/?fail=misrepresentation'),
                   ('See how similar plants are ramping', 'Plant watch', 'track', '/watch/'),
                   ('Red-team the board paper', 'A sceptical read in a minute', 'decide', '/review/')]),
        'policy': ('Policy or public funder', 'policy', ['track', 'fund', 'make'], ['Public money cases', 'Plant watch', 'Scale-up partners'],
                   'Where is pilot capacity missing for bio-manufacturing in our region?',
                   [('Map manufacturers by step and region', 'Where there are few or none', 'make', '/makers/capabilities/'),
                    ('See paused and stopped plants', 'What they have in common', 'track', '/watch/'),
                    ('Read the cases with public money', 'Grants, loans, state aid', 'fund', '/cases/public-funding/'),
                    ('Compare open funding calls', 'By sector, stage and size', 'fund', '/funding/'),
                    ('Ask about your programme', 'Cited answers', 'decide', '/ask/?role=policy')]),
        'maker': ('Manufacturer or pilot plant', '', ['track', 'make'], ['Open capacity board', 'Plant watch', 'Funding deadlines'],
                  'We have spray drying capacity free in Q2. How do we reach teams who need it?',
                  [('Find and claim your profile', 'Two minutes, with your work email', 'make', '/makers/#firm'),
                   ('Correct the facts and add your equipment', 'Dated, yours to edit', 'make', '/makers/#firm'),
                   ('Post free slots on the capacity board', 'Buyers can brief that slot', 'make', '/makers/'),
                   ('See plants building in your sectors', 'Future customers', 'track', '/watch/'),
                   ('Read how briefs and introductions work', 'Free to receive. You choose who you meet.', 'make', '/makers/for-manufacturers/')]),
        'supplier': ('Supplier or service firm', '', ['track', 'make'], ['Plant watch', 'Funding deadlines', 'Follow plants'],
                     'We supply electrolyser components. Which projects are building next?',
                     [('See hydrogen plants planned or building', 'Status and dates', 'track', '/watch/'),
                      ('Get what moved by email', 'Weekly, when plants change status', 'track', '/me/'),
                      ('Read why plants stall in ramp-up', 'Where your service helps', 'prove', '/cases/?fail=ramp-up'),
                      ('See funding flowing to your customers', 'Open calls', 'fund', '/funding/'),
                      ('Suppliers directory', 'Coming: self-serve, labelled listings', 'make', '')]),
    }


def build(g, cases, page, head, has_ask, cases_css):
    N = numbers(cases)
    J = jobs(N)
    S = seats(N)
    S['cto-founder'] = S['cto-founder'][:5] + (S['all'][5],)
    jn = {k: (n, c) for k, n, c, *_ in J}

    cols = ''
    for k, n, col, q, num, small, links, soon, who in J:
        li = ''.join((f'<li><a href="{u}" data-l="{esc(t)}">{esc(t)}</a></li>' if u else f'<li><span class="fh-soonl">{esc(t)} <em>soon</em></span></li>') for t, u in links)
        numh = f'<b class="fh-live">{num}</b>' if num.startswith('<!--') else f'<b>{esc(num)}</b>'
        cols += (f'<div class="fh-col" data-j="{k}" style="--jc:{col}"><span class="fh-fy">For you</span>'
                 f'<h3><i></i>{n}</h3><p class="fh-q">{q}</p><div class="fh-num">{numh}<small>{esc(small)}</small></div>'
                 f'<ul>{li}</ul><div class="fh-soon"><span>Coming, paid</span>{"".join(f"<em>{esc(x)}</em>" for x in soon)}</div>'
                 f'<p class="fh-who">Used most by {who}</p></div>')

    chips = ''.join(f'<button type="button" class="fh-job" data-j="{k}" aria-pressed="false" style="--jc:{c}">{n}</button>' for k, (n, c) in jn.items())
    opts = ''.join(f'<option value="{k}">{esc(v[0])}</option>' for k, v in S.items())
    data = {k: dict(role=v[1], fy=v[2], me=v[3], q=glue(v[4]), path=[dict(t=a, s=b, j=j, u=u.replace('&amp;', '&')) for a, b, j, u in v[5]]) for k, v in S.items()}
    jobmeta = {k: dict(n=n, c=c) for k, (n, c) in jn.items()}

    door = ('<!--FT-ASK-FORM-->' if has_ask else
            '<p class="mute">The assistant is switched off on this copy of the site.</p>')
    body = f'''<section class="fh-top"><div class="wrap fh-w">
<h1 class="fh-h1">De-risk and <em>accelerate</em> your scale-up.</h1>
<p class="fh-sub">Find who can make it, check what changes at scale, and decide on evidence. Free for the people building.</p>
<div class="fh-tg">
<div class="fh-door">
<div class="fh-lbl"><span>What are you working on today?</span><span class="fh-tailor"><label for="fh-seat">Tailor for</label><select id="fh-seat">{opts}</select></span></div>
{door}
<div class="fh-jobs" role="group" aria-label="What you need help with">{chips}</div>
<p class="fh-hint small mute">Tick any that apply; the answer leans that way.</p>
</div>
<div class="fh-out"><div class="fh-lbl"><span>A path to start from</span><span id="fh-pathfor">Example</span></div><ol class="fh-path" id="fh-path"></ol></div>
</div>
<!--FH-TICK-->
</div></section>
<section class="chome-a" id="ares" hidden><div class="wrap"><div id="aout"></div></div></section>
<section class="fh-dwrap"><div class="wrap fh-w">{depth_html(depth(cases))}</div></section>
<section class="fh-board"><div class="wrap fh-w">
<div class="fh-bh"><div><h2>Five jobs, <em>one evidence base</em></h2><p>Everyone sees all five. Tailoring only highlights what your seat usually needs first. What is listed is free now; what is coming is marked.</p></div></div>
<div class="fh-cols" id="fh-cols">{cols}</div>
</div></section>
<section class="fh-strip"><div class="wrap fh-w fh-sg">
<div><b>Free for the people building</b><span>No paywall to see who can make it.</span></div>
<div><b>Manufacturers choose to hear from you</b><span>Briefs reach only firms that opted in.</span></div>
<div><b>Nobody pays to rank</b><span>Ordered by fit, with source and date.</span></div>
<a class="fh-b" href="/makers/for-manufacturers/">How it works</a>
</div></section>
<section class="fh-mk"><div class="wrap fh-w"><div><h2>Run a plant, a toll line or <em>a pilot facility?</em></h2><p>Receive briefs from teams scaling new technology. Free to receive. You choose who you meet.</p></div><a class="fh-b fh-bd" href="/makers/for-manufacturers/">For manufacturers</a></div></section>
<script id="fh-data" type="application/json">{json.dumps(dict(seats=data, jobs=jobmeta), ensure_ascii=False).replace("</", "<\\/")}</script>
'''
    return body
