# The open reference: the home page, one landing page per role (/for/<role>/) and /reference/ (About this reference).
# Called from library.build() with the library helpers. Numbers come from the coded case files in source/cases/*.json.
import os, json, glob, collections, html

HERE = os.path.dirname(os.path.abspath(__file__))
CASES_CSS = '<link rel="stylesheet" href="/assets/css/cases.css?v=9">'
OUT = collections.OrderedDict([('scaled', 'Scaled'), ('setbacks', 'Scaled after setbacks'), ('pivoted', 'Pivoted'),
                               ('absorbed', 'Acquired or absorbed'), ('shut-down', 'Shut down'), ('too-early', 'Too early to call')])
FAILS = {'scale-physics': 'Scale-up physics', 'feedstock': 'Feedstock and supply chain', 'unit-economics': 'Unit economics and cost curve',
         'ramp-up': 'Ramp-up and operations', 'quality': 'Quality and customer qualification', 'safety': 'Safety and environmental incident',
         'financing': 'Financing gap', 'market': 'Market, demand and offtake', 'policy': 'Policy and regulation',
         'leadership': 'Team, governance and leadership', 'partner': 'Partner dependence', 'timing': 'Timing and hype', 'misrepresentation': 'Misrepresentation'}

# Outside benchmarks: every one is cited, and every one is also used in First of a Kind.
B_RAND = ('49%', 'The earliest cost estimate for a pioneer process plant averaged about 49% of what it finally cost, across 44 plants.',
          'RAND, Merrow, Phillips and Myers (1981)', 'https://www.rand.org/pubs/reports/R2569.html')
B_RAND_OUT = ('Over half', 'of those 44 pioneer plants missed their production goals in the second six months after start-up.',
              'RAND, Merrow, Phillips and Myers (1981)', 'https://www.rand.org/pubs/reports/R2569.html')
B_AACE = ('&minus;50% to +100%', 'The accuracy range of a Class 5 screening estimate, the kind in most pitch decks. A Class 3 estimate, fit for an investment decision, is &minus;20% to +30%.',
          'AACE 18R-97, as summarised in First of a Kind, chapter 10', '/read/10-the-first-of-a-kind-plant/')
B_SOLIDS = ('Solids', 'Start-up took longer and cost more for every process step never run in a commercial plant, and plants handling solids did worse than liquids-and-gases plants.',
            'RAND, Myers et al. (1986)', 'https://www.rand.org/pubs/reports/R3215.html')
B_AMGEN = ('6 of 53', 'landmark preclinical cancer papers could be confirmed when Amgen scientists tried to repeat them.',
           'Begley and Ellis, Nature (2012)', 'https://www.doi.org/10.1038/483531A')

# Each role: who they are, their questions in their own words (question, answer link, link label, case slug), cases to read, benchmarks, book order.
R = collections.OrderedDict()
R['investor'] = dict(
    name='Investors', one='Investor', short='Tell a fundable first plant from an expensive lesson, before you sign',
    h1='For <em>investors</em>', lede='You&rsquo;re asked to back a plant that has never been built, on numbers nobody can yet check. This page is the shortcut: the questions that decide whether a deep tech scale-up is a plan or a story, the evidence behind them, and where to read more.',
    qs=[('Is this first-plant cost estimate believable?', '/read/10-the-first-of-a-kind-plant/', 'First of a Kind, ch 10', 'kemper-county'),
        ('How much more money will it need before it makes money?', '/read/14-funding-the-journey-stage-by-stage/', 'First of a Kind, ch 14', 'fulcrum-sierra'),
        ('What should diligence check that the deck won&rsquo;t show?', '/read/16-diligence-for-deep-tech/', 'First of a Kind, ch 16', 'kior'),
        ('How long will ramp-up really take, and what does it do to the model?', '/read/11-manufacturing-and-operations/', 'First of a Kind, ch 11', 'northvolt'),
        ('They want to skip the pilot plant. Is that a red flag?', '/books/pilot-optional/#ch-4', 'Pilot Optional, ch 4', 'range-fuels'),
        ('What does a customer commitment worth having look like?', '/read/18-first-customers-and-go-to-market/', 'First of a Kind, ch 18', 'lanzatech-shougang')],
    cases=['kior', 'northvolt', 'neste-nexbtl', 'solyndra', 'lanzatech-shougang', 'stegra-boden'],
    bench=[B_RAND, B_AACE, B_RAND_OUT],
    read=[('foak', 16), ('foak', 14), ('foak', 15), ('pilot', 15)],
    tools=['04', '01', '02'], stage='first-plant')
R['board'] = dict(
    name='Boards and executives', one='Board member or executive', short='Know what you&rsquo;re really approving, and what it will really cost',
    h1='For <em>boards</em> and executives', lede='You approve the commitments that can&rsquo;t be undone: the plant, the partner, the next round. This page gathers the questions to ask before you do, the record of what happens when nobody asks them, and the one-page tools that make the answer stick.',
    qs=[('Are we being asked to approve a screening estimate?', '/read/10-the-first-of-a-kind-plant/', 'First of a Kind, ch 10', 'vogtle-3-4'),
        ('What has to be true for this to work, and when would we stop?', '/read/23-leading-through-the-valley/', 'First of a Kind, ch 23', 'gtat-sapphire'),
        ('What safety question should the board itself be asking?', '/read/08-process-safety-is-a-product-feature/', 'First of a Kind, ch 8', 'texas-city'),
        ('Is this the team for the plant, not just the lab?', '/read/21-building-the-scale-up-team/', 'First of a Kind, ch 21', 'tesla-model-3-ramp'),
        ('Should we build it, license it or partner?', '/read/22-partnering-with-corporates-universities-and-governments/', 'First of a Kind, ch 22', 'asml-euv'),
        ('When is it safe to commit to a second plant?', '/read/gates/#gate-e', 'Gate E checklist', 'neste-nexbtl')],
    cases=['texas-city', 'gtat-sapphire', 'asml-euv', 'intel-10nm', 'tesla-model-3-ramp', 'orsted-green-transformation'],
    bench=[B_RAND, B_AACE, B_RAND_OUT],
    read=[('foak', 23), ('foak', 8), ('foak', 10), ('foak', 21)],
    tools=['05', '01', '04'], stage='first-plant')
R['cto-founder'] = dict(
    name='CTOs and founders', one='CTO or founder', short='Get from a working result to a plant that pays, without the classic traps',
    h1='For <em>CTOs</em> and founders', lede='You have to get from a result that works to a plant that pays, without running out of money or patience on the way. This page lines up the questions you&rsquo;ll face at each step, the companies that faced them before you, and the chapters that answer them.',
    qs=[('Do we need a pilot plant, and how big?', '/books/pilot-optional/#ch-4', 'Pilot Optional, ch 4', 'solar-foods-factory-01'),
        ('What will break when we scale up?', '/read/05-process-development-and-scale-up-science/', 'First of a Kind, ch 5', 'kior'),
        ('How do we fund each stage without losing the company?', '/read/14-funding-the-journey-stage-by-stage/', 'First of a Kind, ch 14', 'ambri-liquid-metal'),
        ('How do we win customers before we have product to sell?', '/books/pilot-optional/#ch-17', 'Pilot Optional, ch 17', 'genomatica-bdo'),
        ('How do we protect our know-how when we license or partner?', '/read/09-intellectual-property-and-know-how/', 'First of a Kind, ch 9', 'freyr-mo-i-rana'),
        ('Who do we need to hire before the plant?', '/read/21-building-the-scale-up-team/', 'First of a Kind, ch 21', 'arrival-microfactories')],
    cases=['kior', 'genomatica-bdo', 'spacex-falcon-9-landing', 'ambri-liquid-metal', 'solar-foods-factory-01', 'arrival-microfactories'],
    bench=[B_RAND, B_SOLIDS, B_AACE],
    read=[('pilot', 4), ('foak', 4), ('foak', 14), ('foak', 9)],
    tools=['02', '01', '05'], stage='pilot-decision')
R['engineer'] = dict(
    name='Engineers', one='Engineer', short='Design and start up a plant that reaches design rate, safely',
    h1='For <em>engineers</em>', lede='You&rsquo;ll be the one who makes it run. This page collects what the lab won&rsquo;t tell you: how processes change with scale, what a pilot plant is really for, why solids and start-ups bite, and the plants where it went right and wrong.',
    qs=[('What changes when we go from litres to tonnes?', '/read/05-process-development-and-scale-up-science/', 'First of a Kind, ch 5', 'dupont-nylon'),
        ('What should the pilot plant actually test?', '/books/pilot-optional/#ch-2', 'Pilot Optional, ch 2', 'haber-bosch-oppau'),
        ('Our process handles solids. What should worry us?', '/books/pilot-optional/#ch-9', 'Pilot Optional, ch 9', 'enerkem-edmonton'),
        ('What makes this process safe at scale?', '/read/08-process-safety-is-a-product-feature/', 'First of a Kind, ch 8', 't2-laboratories'),
        ('How long will commissioning and ramp-up take?', '/read/11-manufacturing-and-operations/', 'First of a Kind, ch 11', 'avantium-fdca'),
        ('What data should we collect from day one?', '/read/13-data-infrastructure-for-scale/', 'First of a Kind, ch 13', 'intel-10nm')],
    cases=['t2-laboratories', 'dupont-nylon', 'haber-bosch-oppau', 'enerkem-edmonton', 'intel-10nm', 'first-solar'],
    bench=[B_SOLIDS, B_RAND_OUT, B_AACE],
    read=[('foak', 5), ('foak', 7), ('pilot', 9), ('foak', 8)],
    tools=['03', '02', '06'], stage='pilot')
R['scientist'] = dict(
    name='Scientists', one='Scientist', short='Make your lab result survive the plant, and win the next budget',
    h1='For <em>scientists</em>', lede='Your result works in the lab. Whether it survives the plant is decided by choices you&rsquo;re making now, long before an engineer is hired. This page shows which choices matter, the discoveries that made it and the ones that didn&rsquo;t, and where to read more.',
    qs=[('Will my lab result survive scale-up?', '/books/it-works-in-the-lab/#ch-1', 'It Works in the Lab, ch 1', 'amgen-reproducibility'),
        ('What do industrial people look for in a lab technology?', '/books/it-works-in-the-lab/#ch-2', 'It Works in the Lab, ch 2', 'nichia-blue-led'),
        ('Which bench choices will matter most later?', '/books/it-works-in-the-lab/#ch-6', 'It Works in the Lab, ch 6', 'ritonavir-form-ii'),
        ('What should I record now that the plant will need?', '/books/it-works-in-the-lab/#ch-9', 'It Works in the Lab, ch 9', 'baxter-heparin'),
        ('How do I show it can scale, before anyone pays for a pilot?', '/books/it-works-in-the-lab/#ch-16', 'It Works in the Lab, ch 16', 'cfs-sparc-magnet'),
        ('How do I hand it over without losing what I know?', '/books/it-works-in-the-lab/#ch-14', 'It Works in the Lab, ch 14', 'humulin-recombinant-insulin')],
    cases=['amgen-reproducibility', 'lk-99-superconductor', 'ritonavir-form-ii', 'nichia-blue-led', 'corning-optical-fibre', 'cfs-sparc-magnet'],
    bench=[B_AMGEN, B_SOLIDS, B_RAND],
    read=[('lab', 1), ('lab', 3), ('lab', 10), ('lab', 16)],
    tools=['02', '01', '06'], stage='lab')
R['policy'] = dict(
    name='Policy makers and public funders', one='Policy maker or public funder', short='Fund the stretch the market won&rsquo;t, and know what good looks like',
    h1='For <em>policy makers</em> and public funders', lede='You fund the stretch the market won&rsquo;t: the demonstration and the first plant. This page sets out how to tell which projects are ready for public money and at which gate, what the record says about grants, loans and guarantees, and how partnerships succeed.',
    qs=[('Which projects are ready for public money, and at which gate?', '/read/02-a-shared-map-readiness-levels-and-gates/', 'First of a Kind, ch 2', 'solyndra'),
        ('What do funders get wrong about first-of-a-kind plants?', '/read/15-financing-foak-and-beyond/', 'First of a Kind, ch 15', 'kemper-county'),
        ('How should grants, loans and guarantees be staged?', '/books/pilot-optional/#ch-16', 'Pilot Optional, ch 16', 'hybrit'),
        ('What makes a demonstration plant worth funding?', '/read/07-the-pilot-plant/', 'First of a Kind, ch 7', 'sleipner-ccs'),
        ('How do government, corporate and university partners make it work?', '/read/22-partnering-with-corporates-universities-and-governments/', 'First of a Kind, ch 22', 'asml-euv'),
        ('Which rules slow scale-up, and which help?', '/read/20-regulation-standards-and-certification/', 'First of a Kind, ch 20', 'nuscale-uamps')],
    cases=['solyndra', 'sleipner-ccs', 'hybrit', 'kemper-county', 'boundary-dam-ccs', 'nuscale-uamps'],
    bench=[B_RAND, B_RAND_OUT, B_AACE],
    read=[('foak', 2), ('foak', 15), ('foak', 22), ('foak', 20)],
    tools=['01', '03', '05'], stage='first-plant')


def load_cases():
    cs = []
    for f in sorted(glob.glob(os.path.join(HERE, 'cases', '*.json'))):
        with open(f, encoding='utf-8') as fh: cs.append(json.load(fh))
    return cs


def stats(cs):
    n = len(cs)
    src = len({s['url'] for c in cs for s in c.get('sources', [])})
    sect = len({c['sector'] for c in cs})
    oc = collections.Counter(c['outcome'] for c in cs)
    gate = collections.Counter(c['gate'] for c in cs)
    fl = collections.Counter(f for c in cs for f in c['failures'] if f in FAILS)
    npl = collections.Counter((c.get('metrics') or {}).get('nameplate') for c in cs)
    np_n = npl['reached'] + npl['partly'] + npl['never']
    return dict(n=n, src=src, sect=sect, oc=oc, gate=gate, fl=fl, np_reached=npl['reached'], np_n=np_n, np_never=npl['never'])


def pc(a, b): return round(100 * a / b) if b else 0


def build(g, L):
    page, esc = g.page, html.escape
    BOOKS, BY, ast, picker, shelf = L['BOOKS'], L['BY'], L['ast'], L['picker'], L['shelf']
    PICK_JS, GATE_NAMES, GATE_Q, STAGES = L['PICK_JS'], L['GATE_NAMES'], L['GATE_Q'], L['STAGES']
    CS = load_cases(); HAS = bool(CS) and L['HAS_CASES']
    CB = {c['slug']: c for c in CS}
    S = stats(CS) if HAS else None
    TOOLS = {t[0]: t for t in g.TOOLS}

    def card(c):
        return (f'<a class="cc" href="/cases/{c["slug"]}/"><div class="cc-top"><span class="oc oc-{c["outcome"]}">{OUT[c["outcome"]]}</span>'
                f'<span class="gchip" title="Gate {c["gate"]}: {esc(GATE_NAMES[c["gate"]])}">Gate {c["gate"]}</span></div>'
                f'<h3>{esc(c["title"])}</h3><p class="cc-m">{esc(c["country"])} &middot; {esc(c["years"])}</p><p class="cc-l">{esc(c["lesson"])}</p></a>')

    DCOL = {'scaled': '#2F9E62', 'setbacks': '#E0A526', 'pivoted': '#8B87D6', 'absorbed': '#4E9BC7', 'shut-down': '#E2553F', 'too-early': '#9A9AA0'}
    def dots(cs, title, role=None):
        if not cs: return ''
        o = ''
        for l in 'ABCDE':
            g_ = sorted((c for c in cs if c['gate'] == l), key=lambda c: list(OUT).index(c['outcome']))
            q = f'/cases/?gate={l}' + (f'&amp;role={role}' if role else '')
            o += (f'<a class="dc-col" href="{q}"><span class="dc-n">{len(g_)}</span><span class="dc-d">' + ''.join(f'<i style="background:{DCOL[c["outcome"]]}" title="{esc(c["title"])}"></i>' for c in g_) +
                  f'</span><span class="dc-h"><b>GATE {l}</b>{GATE_NAMES[l]}</span></a>')
        key = ''.join(f'<span><i style="background:{DCOL[k]}"></i>{v}</span>' for k, v in OUT.items())
        return f'<figure class="dcw"><figcaption class="dc-t">{title}</figcaption><div class="dc" role="img" aria-label="{esc(title)}">{o}</div><div class="dc-k">{key}</div><p class="dc-note">Why so few at Gates A and B? Projects that stop early rarely leave a public record, so a library built only on public sources fills up where failures get big and visible: the plant gates. The small numbers are a gap in the public record, not in reality. <a href="/cases/method/">How cases are chosen</a>.</p></figure>'

    def bench_html(items):
        return '<div class="bm">' + ''.join(
            f'<div class="bm-i"><b>{v}</b><p>{t}</p><a class="bm-s" href="{u}"{" rel=noopener" if u.startswith("http") else ""}>Source: {s}</a></div>' for v, t, s, u in items) + '</div>'

    def outcome_bar(oc, n, compact=False):
        segs = ''.join(f'<i class="ob-{k}" style="flex:{oc.get(k, 0)}" title="{OUT[k]}: {oc.get(k, 0)}"></i>' for k in OUT if oc.get(k))
        key = ''.join(f'<span><i class="ob-{k}"></i>{OUT[k]} <b>{oc.get(k, 0)}</b></span>' for k in OUT if oc.get(k))
        return f'<div class="ob{" ob-c" if compact else ""}"><div class="ob-bar">{segs}</div><div class="ob-key">{key}</div></div>'

    # ---------------- the numbers ----------------
    def numbers():
        if not HAS: return ''
        top = S['fl'].most_common(3)
        gd = S['gate']['D']
        return f'''<section class="dark nums"><div class="wrap">
<div class="g2 nums-h"><div><p class="kick">By the numbers</p><h2 class="big mb0">What {S["n"]} cases<br><em>actually show.</em></h2></div>
<p class="lede w">Every case in the library is coded the same way, from public sources only: stage, gate, outcome, what went wrong and, where it&rsquo;s public, whether the plant ever ran at its design rate. Nothing is guessed. <a href="/reference/#method">How the coding works</a>.</p></div>
<div class="nums-g">
<div class="nm"><b>{S["n"]}</b><span>public cases, in {S["sect"]} sectors, from {S["src"]} cited sources</span></div>
<div class="nm"><b>{pc(gd, S["n"])}%</b><span>were decided at Gate D, getting a new plant to run. More than at any other gate.</span><a href="/cases/?gate=D">See the {gd} cases</a></div>
<div class="nm"><b>{S["np_reached"]} of {S["np_n"]}</b><span>plants with public data reached their design rate. {S["np_never"]} never did.</span><a href="/cases/">Browse the cases</a></div>
<div class="nm"><b>About 2&times;</b><span>Pioneer plants finally cost about twice their earliest estimate, on average (RAND, 44 plants).</span><a href="https://www.rand.org/pubs/reports/R2569.html" rel="noopener">The RAND study</a></div>
</div>
<div class="nums-b"><div><h4>How the {S["n"]} cases turned out</h4>{outcome_bar(S["oc"], S["n"])}</div>
<div><h4>The most common ways they went wrong</h4><ol class="fl">{"".join(f'<li><a href="/cases/?fail={k}"><span>{FAILS[k]}</span><b>{v}</b></a></li>' for k, v in top)}</ol>
<p class="small mute">A case can carry more than one.</p></div></div>
{dots(CS, 'Where the public record catches them: every case, by the gate where it was decided')}
</div></section>'''

    # ---------------- role tiles ----------------
    def tiles(cur=None):
        o = ''
        for k, r in R.items():
            if k == cur: continue
            o += f'<a class="rt" href="/for/{k}/"><span class="rt-k">For</span><h3>{r["name"]}</h3><p>{r["short"]}</p><span class="rt-go">Start here &rarr;</span></a>'
        return f'<div class="rts">{o}</div>'

    def gate_map():
        o = ''
        cov = {'A': ['lab', 'pilot', 'foak'], 'B': ['pilot', 'foak'], 'C': ['pilot', 'foak'], 'D': ['foak'], 'E': ['foak']}
        for l in 'ABCDE':
            bars = ''.join(f'<i style="background:{BY[k]["col"]}" title="{BY[k]["title"]}"></i>' for k in cov[l] if k in BY)
            nc = f'<a class="gm-c" href="/cases/?gate={l}">Cases &rarr;</a>' if HAS else ''
            o += f'<div class="gm"><a class="gm-h" href="/read/gates/#gate-{l.lower()}"><span class="gl">{l}</span><h4>{GATE_NAMES[l]}</h4><p>{GATE_Q[l]}</p></a><div class="gm-f"><span class="bars">{bars}</span>{nc}</div></div>'
        key = ' '.join(f'<span><i style="background:{b["col"]}"></i>{b["title"]}</span>' for b in BOOKS)
        return f'<div class="spine gmap">{o}</div><p class="spk small mute">Colour bars show which core text covers each gate in depth: {key}. </p>'

    FEAT = ['kior', 'northvolt', 'neste-nexbtl', 't2-laboratories', 'moderna-mrna-scale-up', 'amgen-reproducibility']
    feat = ''.join(card(CB[s]) for s in FEAT if s in CB)
    QS = [('Is my first plant estimate believable?', '/read/10-the-first-of-a-kind-plant/', 'foak'), ('Do we need a pilot plant at all?', '/books/pilot-optional/', 'pilot'),
          ('What should I check before investing?', '/read/16-diligence-for-deep-tech/', 'foak'), ('Will my lab result survive scale-up?', '/books/it-works-in-the-lab/', 'lab'),
          ('How long does ramp-up really take?', '/read/11-manufacturing-and-operations/', 'foak'), ('How do I fund the valley of death?', '/read/14-funding-the-journey-stage-by-stage/', 'foak'),
          ('What makes a process safe to scale?', '/read/08-process-safety-is-a-product-feature/', 'foak'), ('Where does AI actually help?', '/read/03-ai-changes-the-economics-of-learning/', 'foak')]
    qs = ''.join(f'<a class="tq" href="{u}"><h4>{q}</h4><span class="tqb" style="color:{BY[k]["ink"]}">{BY[k]["title"]}</span></a>' for q, u, k in QS if k in BY)
    nb = {2: 'Two', 3: 'Three', 4: 'Four'}[len(BOOKS)]
    CFG = g.CFG
    ncs = f'{S["n"]} public cases coded the same way, ' if HAS else ''
    idx = ('<dl class="idx">' + (f'<div><dt>{S["n"]}</dt><dd><a href="/cases/">Public cases</a>, coded by stage, gate and outcome</dd></div>' if HAS else '') +
           f'<div><dt>5</dt><dd><a href="/five-gates/">Gates</a>: one map for every scale-up</dd></div><div><dt>{len(BOOKS)}</dt><dd><a href="/library/">Core texts</a>, all free to read online</dd></div>'
           f'<div><dt>{len(g.TOOLS)}</dt><dd><a href="/tools/">Tools</a>, free with no sign-up</dd></div></dl>')
    seats = ''.join(f'<li><a href="/for/{k}/"><b>{r["name"]}</b><span>{r["short"]}</span><i aria-hidden="true">&rarr;</i></a></li>' for k, r in R.items())
    home = f'''<section class="lib-hero home3 h5"><div class="wrap h5g{" h5ask" if g.ASK and HAS else ""}">
<div class="h5l">
<p class="kick rot-k"><span class="rot-y">Your first</span> <span class="rot" data-words="tonne.|wafer.|dose.|gigawatt-hour."><b>{g.ftw('tonne.')}</b><span class="vh" aria-live="off">tonne, wafer, dose or gigawatt-hour.</span></span></p>
<h1>Make better<br>scale-up decisions,<br><em>before they<br>cost a plant</em>{ast()}</h1>
<p class="lede h5-l">A free guide to taking new technology from the lab to its first full-scale plant, built on real projects that worked and ones that didn&rsquo;t.</p>
</div>
<div class="h5b">{(f"""<form class="h5m" action="/ask/" method="get" onsubmit="try{{sessionStorage.setItem('ft-ask',document.getElementById('h5q').value)}}catch(e){{}}">
<label for="h5q">Ask about your scale-up</label>
<div class="h5m-r"><input id="h5q" maxlength="1500" autocomplete="off" placeholder="Example: should we skip the pilot and go to a plant?"><button class="btn" type="submit">Ask</button></div>
<p class="h5-roles small mb0"><span class="mute">Or ask the assistant as:</span> {' '.join(f'<a href="/ask/?role={k}">{r["name"]}</a>' for k, r in R.items())}</p>
<p class="small mute mb0">Answers from the four books, {S['n']} real cases and public evidence, with sources. Free, no sign-up, nothing stored.</p></form>""" if g.ASK else f"""<form class="h5m" action="/cases/match/" method="get" onsubmit="try{{sessionStorage.setItem('ft-mq',document.getElementById('h5q').value)}}catch(e){{}}">
<label for="h5q">Try it now: what are you scaling, and where is it?</label>
<div class="h5m-r"><input id="h5q" maxlength="300" autocomplete="off" placeholder="e.g. a new battery material, moving from lab to pilot"><button class="btn" type="submit">See who&rsquo;s been here</button></div>
<p class="small mute mb0">Matches your project to {S['n']} real cases, with their sources. Free, no sign-up, nothing stored.</p></form>""") if HAS else ''}
<p class="h5-by">Founded by <a href="/about/">Teshiele Devprasad</a>, Chemical Engineer (MIChemE)</p></div>
<div class="h5r"><p class="kick">What it does for you</p><p class="small mute h5s-h">Six seats, six guides. Each one opens a page of its own.</p><ul class="h5s">{seats}</ul></div>
</div></section>
<section class="hiw tight"><div class="wrap"><p class="kick">How it works</p><h2 class="big mb0">Three steps.<br><em>About ten minutes.</em></h2>
<ol class="hiw-s">
<li><span class="hiw-n">1</span><h3>Say where you stand</h3><p>Pick your seat, or describe your project in a sentence. Investor, board, founder, engineer, scientist or public funder.</p><a href="/path/">Find your path &rarr;</a></li>
<li><span class="hiw-n">2</span><h3>See what happened to projects like yours</h3><p>{S['n'] if HAS else 'Real'} real scale-ups, coded the same way from {S['src'] if HAS else 'public'} public sources: what worked, what broke, and at which decision.</p>{'<a href="/ask/">Ask about your project &rarr;</a>' if g.ASK else '<a href="/cases/match/">Find cases like mine &rarr;</a>'}</li>
<li><span class="hiw-n">3</span><h3>Check your next decision</h3><p>Score your project against Tesh&rsquo;s Five Gates, then read the chapters that close the gaps. All four books are free to read here.</p><a href="/scorecard/">Score your project &rarr;</a></li>
</ol></div></section>
{numbers()}
<section class="alt tight"><div class="wrap"><div class="g2"><div><p class="kick">The method &middot; Tesh&rsquo;s Five Gates</p><h2 class="big mb0">Five decisions.<br><em>One map.</em></h2></div><p class="lede w">Every scale-up passes the same five decisions, whatever the technology. The cases are coded against them, the books are organised around them, and the scorecard tells you which one you&rsquo;re really at.</p></div>{gate_map()}
<div class="ctas"><a class="btn" href="/scorecard/">Score your own project</a><a class="btn ghost" href="/five-gates/">Tesh&rsquo;s Five Gates in full</a></div></div></section>
{f"""<section class="tight"><div class="wrap"><div class="g2"><div><p class="kick">From the case library</p><h2 class="big mb0">Learn from<br><em>other people&rsquo;s</em> plants.</h2></div><div><p class="lede w">Successes and failures, side by side, each with the lesson it teaches and the sources behind it. Or describe your project and find the cases closest to it.</p><div class="ctas"><a class="btn" href="/cases/">All {S['n']} cases</a><a class="btn ghost" href="/cases/match/">Find cases like mine</a></div></div></div><div class="cgrid hc">{feat}</div></div></section>""" if HAS else ''}
<section class="alt tight"><div class="wrap"><div class="g2"><div><p class="kick">The core texts</p><h2 class="big mb0">{nb} books.<br><em>One journey.</em></h2></div><p class="lede w">Each book owns one stretch of the scale-up and stands on its own, and the fourth gives the whole road in short. All four are free to read here in full. <a href="/library/">See how they fit together</a>.</p></div>{shelf()}</div></section>
<section class="tight"><div class="wrap"><p class="kick">Start with a question</p><h2 class="big mb0">What&rsquo;s keeping<br>you <em>up?</em></h2><div class="tqs">{qs}</div></div></section>
<section class="dark tight"><div class="wrap g2" style="align-items:center">
<div><p class="kick">Free all year &middot; From 4 January 2027</p><h2 class="big mb0">The Field Guide,<br>one chapter a fortnight.</h2></div>
<div><p class="lede w">The reference, taught in public on LinkedIn through 2027: a story on Tuesday, a tool on Thursday, and The Gate Review newsletter once a month. Every post is collected here, in book order.</p>
<div class="ctas"><a class="btn" href="/field-guide/">See the syllabus</a>{f'<a class="btn ghost" href="{CFG["linkedin"]}" rel="noopener">Follow on LinkedIn</a>' if CFG['linkedin'] else ''}</div></div>
</div></section>
<section><div class="wrap g2" style="align-items:center">
<div><p class="kick">Why it&rsquo;s free</p><h2>Written to teach.</h2>
<p class="mute">No consulting. The reference is free, with its tools, because the problems in it are common and expensive, and more people should see them coming. The paperback and Kindle editions are there if you want them on your desk.</p>
<p><a href="/about/">More about me</a></p></div>
<div>{g.optin()}</div></div></section>'''
    page('/', f'{g.BRAND} | The open reference for scaling deep tech, from lab to plant',
         f'The open reference for scaling deep tech from the lab bench to the second plant: {ncs}Tesh’s Five Gates, and field guides by Teshiele Devprasad, Chemical Engineer (MIChemE). Built for investors, boards, CTOs, engineers, scientists and public funders.',
         home, tail=PICK_JS, bodycls='lib', head=CASES_CSS if HAS else '')

    # ---------------- one landing page per role ----------------
    # Fix: a visitor should see one real, sourced answer before being asked to type a question into a text box.
    # These are the answers from the library that fit each seat; the card is built from the answer page's own content.
    EX_FOR = {'investor': ('does-diligence-catch-misrepresentation', 'Before you ask'),
              'board': ('first-of-a-kind-plant-cost-overrun', 'Before you ask'),
              'cto-founder': ('pilot-plant-or-not', 'Before you ask'),
              'engineer': ('what-changes-when-you-scale-a-reaction', 'Before you ask'),
              'scientist': ('how-often-do-lab-results-replicate', 'Before you ask'),
              'policy': ('does-public-money-get-first-plants-built', 'Before you ask')}
    EX = {}
    try:
        import answers_build
        for _k, (_slug, _kick) in EX_FOR.items():
            EX[_k] = answers_build.example_card(
                g, _slug, _kick,
                tail_html=('<p class="lede w mt40">Ask your own question and you get more than this: a verdict with its '
                           'confidence, the calculators run on your numbers, the closest cases with their coded metrics, '
                           'the questions to put to management and the red flags.</p>'
                           f'<div class="ctas"><a class="btn" href="/ask/?role={_k}">Ask about your own project</a>'
                           '<a class="btn ghost" href="/answers/">All the answers</a></div>') if g.ASK else '')
    except Exception as e:
        print('  (no example answers on the seat pages:', e, ')')
    urls = ['/reference/']
    for k, r in R.items():
        qrows = ''
        for q, u, lab, slug in r['qs']:
            c = CB.get(slug) if HAS else None
            cl = f'<a class="rq-c" href="/cases/{slug}/"><span>Case</span>{esc(c["title"].split(":")[0])}</a>' if c else ''
            qrows += f'<li><h3>{q}</h3><div class="rq-a"><a class="rq-r" href="{u}"><span>Read</span>{lab}</a>{cl}</div></li>'
        mine = [c for c in CS if k in c['roles']] if HAS else []
        rcases = ''.join(card(CB[s]) for s in r['cases'] if s in CB)
        numsec = ''
        if HAS and mine:
            fl = collections.Counter(f for c in mine for f in c['failures'] if f in FAILS).most_common(3)
            oc = collections.Counter(c['outcome'] for c in mine)
            numsec = (f'<div class="rl-n"><h4>The {len(mine)} cases tagged for {r["name"].lower()}</h4>{outcome_bar(oc, len(mine), True)}'
                      f'<p class="small">Most common ways they went wrong: ' + ', '.join(f'<a href="/cases/?role={k}&amp;fail={f}">{FAILS[f].lower()}</a> ({v})' for f, v in fl) + '.</p></div>')
        reads = ''
        for bk, n in r['read']:
            b = BY.get(bk)
            if not b: continue
            t, line = next((t, l) for nn, t, l in b['ch'] if nn == n)
            reads += f'<li><a href="{L["ch_url"](b, n, t)}"><span class="n" style="color:{b["ink"]}">{n:02d}</span><div><b>{t}</b><span class="w">{line}</span><span class="bk" style="color:{b["ink"]}">{b["title"]}</span></div></a></li>'
        paths = ' '.join(f'<a class="chip" href="/path/{k}/{sa}/">{sn}</a>' for sa, _, sn, _, _ in STAGES)
        tl = ''.join(f'<li><a href="/tools/#tool-{TOOLS[t][0]}"><b>{TOOLS[t][1]}</b><span>{TOOLS[t][2]}</span></a></li>' for t in r['tools'] if t in TOOLS)
        guide_rows = ''.join(
            f'<li><a href="#{anc}"><b>{lab}</b><span>{line}</span></a></li>'
            for anc, lab, line in [
                ('questions', f'{len(r["qs"])} questions', 'the ones that decide it, each with where the answer is'),
                ('evidence', f'{len(r["bench"])} benchmarks', 'published figures, every one with its source'),
            ] + ([('cases', f'{len(mine)} cases', f'tagged for {r["name"].lower()}, all coded the same way')] if HAS and mine else []) + [
                ('read', f'{len(r["read"])} chapters', 'to read first, from the four free books'),
                ('tools', f'{len(r["tools"])} tools', 'free, no sign-up, nothing stored'),
            ])
        askbtn = f'<a class="btn" href="/ask/?role={k}">Ask as {r["name"].lower()[:-1] if r["name"].lower().endswith("s") else r["name"].lower()}</a>' if g.ASK else ''
        body = f'''<section class="lib-hero rl-hero"><div class="wrap rl-g">
<div>
<p class="kick">The open reference for scaling deep tech</p>
<h1>{r["h1"]}{ast()}</h1>
<p class="lede rl-lede">{r["lede"]}</p>
</div>
<aside class="rl-side"><p class="kick">In this guide</p><ul class="rl-side-l">{guide_rows}</ul>{askbtn}</aside>
</div></section>
<section class="tight" id="questions"><div class="wrap"><p class="kick">Your questions</p><h2 class="big mb0">The questions<br><em>you&rsquo;re asking.</em></h2>
<ol class="rq">{qrows}</ol></div></section>
<section class="alt tight" id="evidence"><div class="wrap"><p class="kick">The evidence</p><h2 class="big mb0">Benchmarks<br><em>worth knowing.</em></h2>{bench_html(r["bench"])}{numsec}{dots(mine, f'The {len(mine)} cases tagged for {r["name"].lower()}, by gate', k) if HAS else ''}</div></section>
{f'<section class="tight" id="cases"><div class="wrap"><div class="g2"><div><p class="kick">Cases to read first</p><h2 class="big mb0">Been there<br><em>before you.</em></h2></div><div><p class="lede w">Six public cases chosen for {r["name"].lower()}: what happened, what it teaches, and the sources.</p><div class="ctas"><a class="btn" href="/cases/?role={k}">All {len(mine)} cases for {r["name"].lower()}</a><a class="btn ghost" href="/cases/match/">Find cases like mine</a></div></div></div><div class="cgrid">{rcases}</div></div></section>' if HAS else ''}
<section class="alt tight" id="read"><div class="wrap g2" style="align-items:start"><div><p class="kick">What to read</p><h2 class="big">Start with<br><em>these chapters.</em></h2>
<p class="mute">Then pick your project&rsquo;s stage for a full reading path, with the gate to check.</p><div class="chips rl-paths">{paths}</div></div>
<ol class="rl-read">{reads}</ol></div></section>
<section class="tight" id="tools"><div class="wrap g2" style="align-items:start"><div><p class="kick">Tools</p><h2 class="big mb0">Free, and<br><em>ready to use.</em></h2></div><ul class="rl-tools">{tl}</ul></div></section>
{EX.get(k, '')}
<section class="alt tight"><div class="wrap"><p class="kick">Somebody else at the table?</p><h2 class="mb0">The same reference, from the other seats</h2>{tiles(k)}</div></section>'''
        ld = None
        page(f'/for/{k}/', f'Scaling deep tech: a guide for {r["name"].lower()}',
             html.unescape(f'For {r["name"].lower()}: the questions that decide a deep tech scale-up, cited benchmarks, public cases and the chapters to read first. From the open reference by Teshiele Devprasad.'),
             body, cur='/path/', head=CASES_CSS if HAS else '', ld=ld)
        urls.append(f'/for/{k}/')

    # ---------------- About this reference ----------------
    src_line = f'{S["n"]} public cases in {S["sect"]} sectors, coded from {S["src"]} cited sources' if HAS else 'public cases'
    ref = f'''<section class="lib-hero rl-hero"><div class="wrap"><p class="kick">About this reference</p><h1>How this<br><em>reference</em> works{ast()}</h1>
<p class="lede rl-lede">First Tonne is an open reference on scaling deep tech: taking new technology from the first lab result to a plant that pays, and then to the second one. This page sets out what it covers, how it&rsquo;s built, where its facts come from and the standards it holds itself to.</p>
<nav class="rl-jump small"><a href="#scope">Scope</a><a href="#method">Method</a><a href="#sources">Sources</a><a href="#standards">Standards</a><a href="#who">Who</a><a href="#cite">How to cite</a></nav></div></section>
<section class="tight prose-sec" id="scope"><div class="wrap g2" style="align-items:start"><div><p class="kick">Scope</p><h2>What it covers</h2></div><div class="prose">
<p>Deep tech here means technology that has to be manufactured at scale before it can earn money: new materials, chemicals and fuels, batteries, biomanufacturing, semiconductors, clean energy, carbon capture, food technology and hardware. The reference covers the stretch from a working lab result (roughly technology readiness level 4) to the second commercial plant (level 9 and beyond).</p>
<p>It is written for the six seats around that journey: <a href="/for/investor/">investors</a>, <a href="/for/board/">boards and executives</a>, <a href="/for/cto-founder/">CTOs and founders</a>, <a href="/for/engineer/">engineers</a>, <a href="/for/scientist/">scientists</a> and <a href="/for/policy/">policy makers and public funders</a>.</p>
<p>It does not cover company formation, early-stage fundraising in general, or software scale-up, which are well served elsewhere.</p></div></div></section>
<section class="alt tight" id="method"><div class="wrap g2" style="align-items:start"><div><p class="kick">Method</p><h2>One map, used everywhere</h2></div><div class="prose">
<p><b>Tesh&rsquo;s Five Gates.</b> Every scale-up faces the same five decisions: A, lab to next scale; B, pilot to demonstration; C, the final investment decision; D, commissioning to steady operation; E, first plant to second plant. The books, the cases, the tools and the <a href="/scorecard/">scorecard</a> all use this one map, so a reader can move between them without translating. <a href="/five-gates/">The gates in full</a>.</p>
<p><b>The case library.</b> {src_line}. Cases are chosen because they teach something about scaling, not because they are famous, and successes are included alongside failures. Each case is coded the same way:</p>
<ul><li><b>Stage</b> it reached: lab, pilot decision, pilot or demonstration, first plant, or running at scale.</li><li><b>Gate</b> where it was decided, and the gates that were at risk.</li><li><b>Outcome</b>: scaled, scaled after setbacks, pivoted, acquired or absorbed, shut down, or too early to call.</li><li><b>Failure types</b> from a fixed list of thirteen (scale-up physics, ramp-up, financing gap and so on), plus &ldquo;what went right&rdquo;.</li><li><b>Hard numbers</b> such as whether the plant reached its design rate, cost growth or delay, only where a public source gives them. A field is left empty rather than guessed.</li></ul>
<p>Each case also records who it is most useful to, the chapters and tools it connects to, and the date it was last checked.</p>
<p><b>The core texts.</b> Four books, written to one template and one voice, all free to read online: <a href="/books/it-works-in-the-lab/">It Works in the Lab</a> (bench to next scale), <a href="/books/pilot-optional/">Pilot Optional</a> (lab to first plant, and when to skip the pilot), <a href="/book/">First of a Kind</a> (pilot to profit) and <a href="/books/scaling-sold-separately/">Scaling Sold Separately</a> (the whole road, the short version).</p></div></div></section>
<section class="tight" id="sources"><div class="wrap g2" style="align-items:start"><div><p class="kick">Sources</p><h2>Where the facts come from</h2></div><div class="prose">
<p>Published sources only: peer-reviewed research, government and regulator reports (for example the US Chemical Safety Board and the national audit offices), company filings and announcements, court records, and reputable trade and news reporting. Foundational studies, such as RAND&rsquo;s work on pioneer process plants and the AACE cost-estimate classes, are cited where they are used.</p>
<p>Every case links to its sources and shows when it was last checked. In the books, every claim that is not common knowledge carries a citation, and quotations are checked against the original.</p>
<p>Nothing on this site comes from confidential material, and no current or former employer&rsquo;s projects are described.</p></div></div></section>
<section class="alt tight" id="standards"><div class="wrap g2" style="align-items:start"><div><p class="kick">Editorial standards</p><h2>What you can rely on</h2></div><div class="prose">
<ul><li><b>Cited and dated.</b> Facts link to sources; case pages show when they were last checked.</li><li><b>Composites are labelled.</b> The books use &ldquo;field notes&rdquo; to show how things typically go. They are clearly marked composites, never disguised true stories about real people or companies.</li><li><b>Fair to both sides.</b> The chapters set out the strongest case against their own advice.</li><li><b>Corrections.</b> If something is wrong, write to <a href="mailto:{CFG.get("contact_email") or "hello@teshiele.com"}">{CFG.get("contact_email") or "hello@teshiele.com"}</a>. Errors are fixed and the page&rsquo;s date is updated.</li><li><b>Independent.</b> No consulting, no sponsors and no paid placements. The books are sold; everything else is free, with no sign-up.</li><li><b>AI, used openly.</b> AI tools help with research, drafting and checking. Every source is opened and every claim is reviewed by the author before it is published.</li></ul></div></div></section>
<section class="tight" id="who"><div class="wrap g2" style="align-items:center"><div><p class="kick">Who is behind it</p><h2>Founded by Teshiele Devprasad</h2><p class="mute">{g.BIO_SHORT}</p><p><a class="btn ghost" href="/about/">About the author</a></p></div><div>{g.photo('ph-a')}</div></div></section>
<section class="alt tight" id="cite"><div class="wrap g2" style="align-items:start"><div><p class="kick">How to cite</p><h2>Using this reference</h2></div><div class="prose">
<p>You&rsquo;re welcome to quote and link to anything here with credit. For a case: <i>Devprasad, T. &ldquo;[Case title].&rdquo; First Tonne case library, FirstTonne.com, checked [date on the case page].</i> For a book: <i>Devprasad, T. First of a Kind: Scaling Deep Tech from Pilot Plant to Profit.</i></p>
<p>Each source keeps its own copyright; follow the links to the originals.</p>
<p>If you want the underlying data rather than the pages, the case library, the process routes, the scope of work and the answers are each published as JSON under a Creative Commons Attribution 4.0 licence: <a href="/cases/index.json">/cases/index.json</a>, <a href="/routes/routes.json">/routes/routes.json</a>, <a href="/scope/scope.json">/scope/scope.json</a> and <a href="/answers/answers.json">/answers/answers.json</a>.</p></div></div></section>'''
    page('/reference/', 'About this reference: scope, method, sources and editorial standards',
         'How First Tonne works as an open reference on scaling deep tech: what it covers, how cases are coded against Tesh’s Five Gates, where the facts come from, and the editorial standards behind it.',
         ref, cur='/about/')
    return urls
