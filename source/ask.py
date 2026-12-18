# Builds the scale-up assistant: the /ask/ page and the knowledge base the AI service searches (site/ask/kb.json).
# Run AFTER cases.py (it reads the built /read pages and site/cases/data.json):
#   SITE_OUT=site python3 source/ask.py
# The knowledge base is public text only: the four books as published on /read, the cases, the outside evidence,
# the gate criteria, the glossary and the toolkit. The deploy workflow copies kb.json into the Worker.
import os, sys, json, html, re, glob, tempfile, math, collections

HERE = os.path.dirname(os.path.abspath(__file__))
REAL_OUT = os.environ.get('SITE_OUT', '/home/claude/site')
os.environ['SITE_OUT'] = tempfile.mkdtemp(prefix='gen-scratch-')
sys.path.insert(0, HERE)
import gen  # noqa: E402
import routes_build  # noqa: E402
import patents_build  # noqa: E402
import scope_build  # noqa: E402
import answers_build  # noqa: E402
import watch_build  # noqa: E402
import home_build  # noqa: E402
gen.OUT = REAL_OUT
OUT = REAL_OUT
SITE = gen.SITE
os.environ['SITE_OUT'] = REAL_OUT

CONF = json.load(open(os.path.join(HERE, 'cases_config.json')))
V = gen.ASK_V
def esc(x): return html.escape(str(x), quote=True)

# ---------------- jobs: one-tap starting points, by role ----------------
# The instruction is sent to the model by the Worker (looked up by key), never taken from the browser.

# Keep a number with its unit ("20,000 t", "50 L", "USD 120m") so examples never break across lines.
_NB1 = re.compile(r'(\d[\d,.]*) (?=(?:t|L|kg|g|tonnes?|litres?|MW|kW|GW|MWh|bar|°C|m3|mL|ml|years?|months?|weeks?)\b)')
_NB2 = re.compile(r'\b(USD|EUR|GBP) (?=\d)')
def glue(s): return _NB2.sub('\\1\u00a0', _NB1.sub('\\1\u00a0', s))

JOBS = [
 ('investor', 'diligence', 'Diligence a scale-up claim', 'Describe the company, its technology, its stage and the claim you want to test.',
  'Write a diligence brief for an investor: the claims that matter at this stage, the "show me" evidence to ask for on each, the base rates from the library and outside evidence, red flags seen in similar cases, and 8 to 12 questions for the next meeting, grouped by gate.'),
 ('investor', 'plant-check', 'Sanity-check a first-plant plan', 'Describe the plant: technology, size, cost estimate, schedule and ramp-up assumptions.',
  'Check a first-plant plan against the evidence: how the cost estimate, schedule and ramp-up compare with base rates for similar plants, which assumptions look optimistic and why, and what evidence would change that view.'),
 ('board', 'gate-questions', 'Prepare for a gate decision', 'Describe the decision in front of the board and where the project is.',
  'Prepare a board member for a gate decision: which gate this is, what must be true to pass it, 6 to 10 questions to ask management, the evidence that should be in the papers, and the warning signs from similar cases.'),
 ('board', 'kill-criteria', 'Set kill criteria', 'Describe the project and the next stage of spending.',
  'Draft kill criteria and a one-page decision paper outline for the next stage: the decision, the evidence required, measurable stop and continue criteria with dates, and who decides.'),
 ('cto-founder', 'gate-gaps', 'Check my plan against the gates', 'Describe your technology, your stage and your plan for the next 12 to 24 months.',
  'Check the plan against Tesh\'s Five Gates: name the current gate, list the evidence that is in place and what is missing for each gate ahead, rank the gaps by risk, and give the next three actions.'),
 ('cto-founder', 'skip-pilot', 'Decide whether to skip the pilot', 'Describe your process, what you have run so far and what you plan to build next.',
  'Apply the eight jobs of a pilot plant and the skip test: for each job, whether the evidence already exists or how else it could be done, then a skip, shrink or keep view with the reasons and what would change it.'),
 ('engineer', 'pilot-plan', 'Plan a pilot or commissioning', 'Describe the process, the scale and what the pilot or start-up must prove.',
  'Plan a pilot or commissioning campaign: the question list it must answer, how long to run and why, what to measure, the slow problems to watch for at this stage, and the hand-over records to keep.'),
 ('engineer', 'safety-screen', 'Check safety at the next scale', 'Describe the chemistry or process and the scale you are moving to.',
  'Write a first hazard screen for scaling this process: hazards to check before leaving glassware, the tests and data needed, design-out options before controls, management of change, and lessons from similar incidents in the library.'),
 ('engineer', 'compare-routes', 'Compare process routes', 'Describe what you are making, the scale, and the routes or unit operations you are weighing.',
  'Compare process routes for this step: use the route library passages for the matching family. Name the two to four realistic routes, fill route_table with one row per route, run pioneer_performance for each route with inputs adjusted to the reader\'s plant (label each run with the route), say which route you recommend and what evidence would change that, list the patents to check, and name what is unexplored. If the family is not covered yet, say so and answer from the other sources only.'),
 ('scientist', 'scale-ready', 'Will my lab result survive scale-up?', 'Describe the invention, how you make it now and the result you are proud of.',
  'Apply the Scale-Ready Check from It Works in the Lab: the choices at the bench that decide whether this survives the plant, what to measure and record now, and the experiments a future plant will want to see.'),
 ('policy', 'programme', 'Judge a programme or grant ask', 'Describe the programme, the grant or loan, and what it is meant to achieve.',
  'Review a public funding programme or grant ask against audited experience: what audits and similar programmes show, the risks to the public money, conditions and milestones worth attaching, and questions for the applicant.'),
]
ROLE_LABEL = collections.OrderedDict([('investor', 'Investor'), ('board', 'Board or executive'), ('cto-founder', 'Founder, CEO or CTO'),
                                      ('engineer', 'Engineer'), ('scientist', 'Scientist'), ('policy', 'Policy or public funder')])

# ---------------- knowledge base: chunks ----------------
SKIP = {'boxes', 'about-the-author', 'go-further', 'search.json', 'further-reading', 'preface'}
MAXC = 1500

def text_of(h):
    h = re.sub(r'<(script|style|svg|nav|button)[^>]*>.*?</\1>', ' ', h, flags=re.S)
    h = re.sub(r'<a class="boxall"[^>]*>.*?</a>', ' ', h, flags=re.S)
    h = re.sub(r'</t[dh]>\s*<t[dh][^>]*>', ' | ', h)
    h = re.sub(r'</(p|li|tr|h[1-6]|blockquote|div|table|ul|ol)>', '\n', h)
    h = re.sub(r'<br\s*/?>', '\n', h)
    h = re.sub(r'<[^>]+>', ' ', h)
    h = html.unescape(h)
    h = re.sub(r'[ \t\xa0]+', ' ', h)
    h = re.sub(r'\s*\n\s*', '\n', h)
    return h.strip()

def split_long(t):
    if len(t) <= MAXC: return [t]
    out, cur = [], ''
    for para in t.split('\n'):
        if cur and len(cur) + len(para) > MAXC:
            out.append(cur.strip()); cur = ''
        cur += para + '\n'
        while len(cur) > MAXC * 1.6:  # a single very long paragraph
            cut = cur.rfind('. ', 0, MAXC) + 1 or MAXC
            out.append(cur[:cut].strip()); cur = cur[cut:]
    if cur.strip(): out.append(cur.strip())
    return out

chunks = []
def add(kind, label, url, text, **extra):
    for i, t in enumerate(split_long(text)):
        if len(t) < 60: continue
        chunks.append(dict(id=len(chunks), kind=kind, label=label + (f' (part {i + 1})' if i else ''), url=url, text=t, **extra))

pages = sorted(glob.glob(OUT + '/read/**/index.html', recursive=True))
for p in pages:
    rel = p[len(OUT):-len('index.html')]
    if any(f'/{s}/' in rel for s in SKIP) or rel.rstrip('/').count('/') < 2: continue
    h = open(p, encoding='utf-8').read()
    m = re.search(r'<article class="bk"[^>]*>(.*?)</article>', h, re.S)
    if not m: continue
    bk = re.search(r'class="rb-title"[^>]*><b>(.*?)</b><span>(.*?)</span>', h)
    book, where = (html.unescape(re.sub('<[^>]+>', '', bk.group(1))), html.unescape(re.sub('<[^>]+>', '', bk.group(2)))) if bk else ('', rel)
    where = where.replace('\xb7', '·')
    body = m.group(1)
    body = re.sub(r'<h1[^>]*>.*?</h1>', '', body, count=1, flags=re.S)
    parts = re.split(r'(<h2[^>]*>.*?</h2>)', body, flags=re.S)
    intro, secs = parts[0], list(zip(parts[1::2], parts[2::2]))
    base = f'{book}, {where}'
    add('book', base, rel, text_of(intro), book=book)
    for hd, sec in secs:
        aid = re.search(r'id="([^"]+)"', hd)
        title = text_of(hd)
        add('book', f'{base}: {title}', rel + (f'#{aid.group(1)}' if aid else ''), title + '\n' + text_of(sec), book=book)

data = json.load(open(OUT + '/cases/data.json', encoding='utf-8'))
L = data['labels']
NCASE = len(data['cases'])
for c in data['cases']:
    m = c.get('metrics') or {}
    nums = '; '.join(f'{L["metric"].get(k, k)}: {v}' for k, v in m.items() if k not in ('approx', 'min', 'note'))
    t = (f'{c["title"]} ({c["org"]}, {c["country"]}, {c["years"]}). Technology: {c["tech"]}. Stage: {L["stage"][c["stage"]]}; decided at Gate {c["gate"]}; '
         f'outcome: {L["outcome"][c["outcome"]]}; what broke: {", ".join(L["fail"][f] for f in c["failures"])}.\n{c["summary"]}\n'
         f'Lessons: {" ".join(c["lessons"])}\nQuestions to ask: {" ".join(c["questions"])}' + (f'\nNumbers: {nums}.' if nums else '') + (f' {m["note"]}' if m.get('note') else '')
         # The curated keywords say what the case is about in the words a reader uses, which the summary often
         # does not: a sugar refinery case never says "powder". Without them case search misses the plainest queries.
         + (f'\nAlso about: {", ".join(c["keywords"])}.' if c.get('keywords') else ''))
    chunks.append(dict(id=len(chunks), kind='case', label=f'Case: {c["title"]}', url=f'/cases/{c["slug"]}/', text=t, slug=c['slug']))
for e in data.get('evidence', []):
    pub = e['publisher']
    kindtag = ('Audit of a public funding programme: grants, loans, public money' if re.search(r'Accountability|Auditors|Audit Office|Inspector General', pub)
               else 'Safety investigation: accident, incident, hazard' if 'Safety Board' in pub else 'Published study and base rate')
    tags = [kindtag] + [L['sector'][x] for x in e.get('sectors', []) if x in L['sector']] + [L['stage'][x] for x in e.get('stages', []) if x in L['stage']] + \
           [L['fail'][x] for x in e.get('fails', []) if x in L['fail']]
    chunks.append(dict(id=len(chunks), kind='evidence', label=f'{e["publisher"]} ({e["year"]}): {e["title"]}', url=e['url'], ref=e['id'],
                       text=e['finding'] + (f'\nAnswers questions like: {e["asked"]}' if e.get('asked') else '')
                            + (f'\nApplies to: {", ".join(tags)}.' if tags else '')))
ROUTES = routes_build.add_chunks(chunks)
SCOPE = scope_build.add_chunks(chunks, OUT)
WPLANTS, WCALLS = watch_build.load(L['sector'], L['fail'], {c['slug'] for c in data['cases']})
NPLANT = watch_build.add_chunks(chunks, WPLANTS)
_RF = {f: {r['id']: r['name'] for r in d['routes']} for f, d in routes_build.load()[1].items()}
# Patent watch is ON HOLD (Tesh, 2026-12-17): the data stays in source/patents/ but nothing is built or retrieved
# until patents_build.ENABLED is set back to True.
PFAMS = patents_build.load(set(_RF)) if patents_build.ENABLED else []
NPAT = patents_build.add_chunks(chunks, PFAMS, _RF)
for l, t, q in gen.GATES:
    chunks.append(dict(id=len(chunks), kind='gate', label=f'Tesh’s Five Gates: Gate {l}', url=f'/read/gates/#gate-{l.lower()}', text=f'Gate {l}: {t}. The question at this gate: {q}'))
b = data['bench']['all']
chunks.append(dict(id=len(chunks), kind='bench', label='Case library: numbers across all cases', url='/cases/method/',
                   text=f'Across the {data["bench"]["all"]["n"]} cases in the library: ' + json.dumps({k: v for k, v in b.items() if k != 'top_fails'})))
for st, bb in data['bench']['stage'].items():
    chunks.append(dict(id=len(chunks), kind='bench', label=f'Case library: numbers at the {L["stage"][st].lower()} stage', url=f'/cases/?stage={st}',
                       text=f'Cases at the {L["stage"][st].lower()} stage: ' + json.dumps(bb)))

# ---------------- BM25 index (built here so the Worker does no heavy work) ----------------
STOP = set('the a an and or of to in on for with at by from is are was were be been it its this that these those as not but if then than so we our you your they their he she his her i me my can could would should will may might do does did have has had what which who whom how why when where there here into out up down over under about more most less least very also just only any all each every some such no nor too own same other both few'.split())
def toks(t):
    out = []
    for w in re.findall(r'[a-z0-9]+', t.lower()):
        if len(w) < 3 or w in STOP: continue
        for suf in ('ings', 'ing', 'ies', 'ed', 'es', 's'):
            if w.endswith(suf) and len(w) - len(suf) >= 4:
                w = w[:-len(suf)] + ('y' if suf == 'ies' else ''); break
        out.append(w)
    return out
post = collections.defaultdict(list); dl = []
for c in chunks:
    tf = collections.Counter(toks(c['label'] + ' ' + c['label'] + ' ' + c['text']))
    dl.append(sum(tf.values()))
    for w, n in tf.items(): post[w].append([c['id'], n])
N = len(chunks); avg = sum(dl) / N
idx = {w: [math.log(1 + (N - len(p) + .5) / (len(p) + .5)), [x for pair in p for x in pair]] for w, p in post.items() if len(p) < N * .5}

# chapters (from cases.py) and the catalogue the model may name
kb = {'version': V, 'stop': sorted(STOP), 'avgdl': avg, 'dl': dl, 'idx': idx, 'chunks': chunks,
      'jobs': {k: {'role': r, 'title': t, 'instruction': ins} for r, k, t, _, ins in JOBS},
      'roles': ROLE_LABEL, 'routes': ROUTES, 'scope': SCOPE,
      # Funding calls, so the funding kit (worker/src/kit.js) drafts against the call's own eligibility text.
      'calls': [{k: c.get(k) for k in ('id', 'title', 'funder', 'region', 'kind', 'amount', 'who', 'stages', 'sectors', 'deadlines', 'rolling', 'note', 'url', 'source', 'checked')} for c in WCALLS]}
os.makedirs(OUT + '/ask', exist_ok=True)
json.dump(kb, open(OUT + '/ask/kb.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
kinds = collections.Counter(c['kind'] for c in chunks)

# ---------------- the /ask/ page ----------------
api = CONF.get('matcher_api', '').strip().rstrip('/'); site_key = CONF.get('turnstile_sitekey', '').strip()
role_btns = ''.join(f'<button type="button" class="arole" data-role="{k}" aria-pressed="false">{esc(v)}</button>' for k, v in ROLE_LABEL.items())
job_btns = ''.join(f'<button type="button" class="ajob" data-job="{k}" data-role="{r}" data-ph="{esc(glue(ph))}" hidden>{esc(t)}</button>' for r, k, t, ph, _ in JOBS)
ts = f'\n<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>' if (api and site_key) else ''
srcs = f'{len(data["cases"])} cases, four books, {len(data.get("evidence", []))} outside studies and audits, the gate checklists and the toolkit'
REPORTS = json.load(open(os.path.join(HERE, 'reports.json'), encoding='utf-8'))['reports']
# Claim the report library on the page only once it is confirmed loaded (cases_config.json "report_library": true).
rep_list = '; '.join(f'<a href="{esc(r["page"])}" rel="noopener">{esc(r["title"])}</a>' for r in REPORTS)
rep_para = (f'<p>It can also search the full text of {len(REPORTS)} public reports from US audit offices, the Chemical Safety Board, the Department of Energy and the FDA, '
            f'and cites them to the page: {rep_list}.</p>\n') if CONF.get('report_library') else ''
EXAMPLE = answers_build.example_card(
    gen, 'first-of-a-kind-plant-cost-overrun', 'Before you ask',
    tail_html='<p class="lede w mt40">Your own question gets more than this: a verdict with its confidence, the '
              'calculators run on your numbers, the closest cases with their coded metrics, the questions to put to '
              'management, the red flags, and a one-page board paper to download.</p>')
scope = (f'In the library: {kinds["book"]} passages from four books, {len(data["cases"])} coded cases, {len(data.get("evidence", []))} outside studies'
         + (f' and {len(REPORTS)} full government reports.' if CONF.get('report_library') else '.'))

def ask_form(rows=5, note=True, ctx_attr='', btn='Get my briefing', ph='Example: We have a working pilot for a bio-based solvent and the board wants to go straight to a 20,000 tonne plant. What should we prove first?'):
    """The assistant's form. Used by the /ask/ page, by the home page and by the docked panel on every
       other page, so the three cannot drift apart. ctx_attr carries the page it was opened from, and,
       on the home page, data-lazy so that assistant.js only loads the rest on the first interaction."""
    return (f'<form class="aform" id="aform" data-api="{esc(api + "/ask" if api else "")}" data-scope="{esc(scope)}"'
            f' data-sitekey="{esc(site_key)}"{ctx_attr}>\n'
            '<p class="aseat-l" id="aseatl">Asking as</p>\n'
            f'<div class="aroles" role="group" aria-labelledby="aseatl">{role_btns}</div>\n'
            f'<div class="ajobs" id="ajobs">{job_btns}</div>\n'
            '<label for="aq" class="sr">Your question</label>\n'
            f'<textarea id="aq" maxlength="2000" rows="{rows}" placeholder="{esc(glue(ph))}"></textarea>\n'
            '<details class="aintake" id="aintake"><summary><b>Add your project facts</b> <span class="mute" id="aicount">optional, 20 seconds</span></summary>\n'
            '<div class="aif" id="aif"></div></details>\n'
            f'<div class="mrow"><span class="small mute" id="acount">0 / 2,000</span><button class="btn" type="submit">{btn}</button></div>\n'
            '<div id="atsw" class="tsw"></div>\n'
            + ({True: f'<p class="small mute mb0">Please leave out confidential details. Questions are kept without names, to see what the library misses (<a href="/privacy/">privacy</a>). Free: up to 6 questions a day each.</p>\n',
                False: '<p class="small mute mb0">Please leave out confidential details. <a href="/ask/">Your past briefings</a>.</p>\n',
                'home': '<p class="small mute mb0">Every answer shows its sources. Please leave out confidential details. <a href="/ask/">Your past briefings</a></p>\n'}[note])
            + '</form>')

body = f'''<section class="ask-top"><div class="wrap ask-w">
<div class="ask-main">
<p class="kick" id="akick">Scale-up decision engine<span class="beta">Beta</span></p>
<h1 class="ask-h" id="ah1">De-risk your <em>scale-up</em></h1>
<p class="ask-l" id="alede">A sourced briefing in about a minute: a verdict, the numbers, the closest real cases, and the partners who can take on the next step.</p>
{ask_form()}</div>
<aside class="ask-side" id="aside0">
<div id="ahist" hidden><h2 class="side-h">Your briefings</h2><ol class="ahl" id="ahl"></ol>
<p class="small mute">Kept in this browser only, never sent anywhere. <button type="button" class="linkbtn" id="ahclr">Clear</button></p></div>
<div id="ahow">{home_build.depth_html(home_build.depth(), 'fh-depth fh-depth-side')}<h2 class="side-h">How it answers</h2><ul class="ahw">
<li>Reads the library first, then cites every point it makes.</li>
<li>Runs <a href="/calc/">published calculators</a> when a question needs a number, and shows the working.</li>
<li>Checks the live web only when your question is newer than the library, and marks those sources.</li>
<li>Says so when nothing fits. It gives no investment, legal or medical advice.</li></ul>
<p class="small mute">Also: <a href="/review/">red-team a document</a> &middot; <a href="/estimate/">score an estimate</a> &middot; <a href="/cases/match/">find similar cases</a></p></div>
</aside></div></section>
<section class="tight" id="ares" hidden><div class="wrap"><div id="aout"></div></div></section>'''
HEAD = f'\n<link rel="stylesheet" href="/assets/css/cases.css?v={V}"><link rel="stylesheet" href="/assets/css/ask.css?v={V}">' + ts
ACC = f'\n<div id="ftacc" data-api="{esc(api)}" data-sitekey="{esc(site_key)}" hidden></div><script src="/assets/js/briefmap.js?v={V}" defer></script><script src="/assets/js/me.js?v={V}" defer></script>'
TAIL = ACC + f'\n<script src="/assets/js/ask.js?v={V}" defer></script>'
gen.page('/ask/', 'Get a briefing: de-risk your scale-up with a free decision engine',
         f'Describe your scale-up and get a sourced briefing: a verdict, the numbers, the closest of {NCASE} real cases, published audits, and the partners who can take on the next step. Every point is linked to its source.',
         body, cur='/ask/', head=HEAD, tail=TAIL,
         ld=[{'@type': 'WebApplication', 'name': 'Scale-up decision engine', 'url': SITE + '/ask/', 'applicationCategory': 'BusinessApplication',
              'operatingSystem': 'Any', 'isAccessibleForFree': True, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}}])
import shutil
# The docked assistant panel, fetched by /assets/js/dock.js the first time a visitor opens it on any page.
# It is the same form as the page above, so there is one assistant, not two.
panel = ('<div class="ftp-h"><div class="ftp-hd"><p class="ftp-k"><span class="ftdot" aria-hidden="true"></span>Apply this page to your project</p><p class="ftp-t" id="ftpt"></p></div>'
         '<button type="button" class="ftp-x" id="ftpx" aria-label="Hide the assistant">Close</button></div>'
         + ask_form(rows=4, note=False, ctx_attr=' data-dock="1"', btn='Ask',
                    ph='Describe your project, or ask about anything on this page. The answer reads this page first.')
         + '<div class="ftp-sug" id="ftpsug"><p class="ftp-sl">Try</p>'
         + ''.join(f'<button type="button" class="ftq">{q}</button>' for q in (
             'What on this page could derail my scale-up?',
             'Which outside partner could de-risk this for me?',
             'Sum up this page in five points I can act on'))
         + '</div><section id="ares" hidden><div id="aout"></div></section>')
open(OUT + '/ask/panel.html', 'w', encoding='utf-8').write(panel)
shutil.copy(os.path.join(HERE, 'dock.js'), OUT + '/assets/js/dock.js')

HOME = OUT + '/index.html'
if os.path.exists(HOME):
    h = open(HOME, encoding='utf-8').read()
    if '<!--FT-ASK-FORM-->' in h:
        h = h.replace('<!--FT-ASK-FORM-->', ask_form(rows=3, note='home', ctx_attr=' data-lazy="1"'))
        # The briefing on the home page offers "Draft a brief" and "Save to project" like /ask/ does, so it needs the same helpers.
        if 'briefmap.js' not in h: h = h.replace('</body>', ACC + '\n</body>', 1)
        open(HOME, 'w', encoding='utf-8').write(h)
        print('home: assistant placed inline')
    else:
        print('home: NO MARKER, the home page has no assistant')
shutil.copy(os.path.join(HERE, 'ask.js'), OUT + '/assets/js/ask.js')
shutil.copy(os.path.join(HERE, 'ask.css'), OUT + '/assets/css/ask.css')

# ---------------- the /review/ page: red-team review of a deck, plan, TEA or grant application ----------------
os.makedirs(OUT + '/assets/vendor/pdfjs', exist_ok=True)
for fn in ('pdf.min.mjs', 'pdf.worker.min.mjs', 'LICENSE'):
    shutil.copy(os.path.join(HERE, 'vendor', 'pdfjs', fn), OUT + '/assets/vendor/pdfjs/' + fn)
shutil.copy(os.path.join(HERE, 'review.js'), OUT + '/assets/js/review.js')
kind_btns = ''.join(f'<button type="button" class="arole rkind" data-v="{k}" aria-pressed="{"true" if k == "deck" else "false"}">{esc(t)}</button>'
                    for k, t in [('deck', 'Investor deck'), ('plan', 'Business or project plan'), ('tea', 'Techno-economic analysis'), ('grant', 'Grant or loan application'), ('design', 'Design basis or technical report'), ('other', 'Something else')])
rrole_btns = ''.join(f'<button type="button" class="arole rrole" data-v="{k}" aria-pressed="false">{esc(v)}</button>' for k, v in ROLE_LABEL.items())
rbody = f'''<section class="hero lib-hero ask-hero"><div class="wrap">
<p class="kick">Red-team review<span class="beta">Beta</span></p>
<h1 class="display" style="font-size:clamp(44px,7vw,88px)">Find the holes <em>before</em> they do</h1>
<p class="lede w">A sceptical diligence read of your deck, plan, TEA or grant application, tested against the library.</p>
<p class="lede w">No document to hand? <a href="/estimate/">Score your estimate</a> against the published cost and schedule guides in thirteen questions.</p>
<form class="aform rform" id="rform" data-api="{esc(api + '/review' if api else '')}" data-sitekey="{esc(site_key)}" data-v="{V}">
<p class="ail">What is it?</p>
<div class="aroles" role="group" aria-label="Kind of document">{kind_btns}</div>
<label class="rdrop" id="rdrop" for="rfile"><input type="file" id="rfile" accept=".pdf,.txt,.md,.csv,.tsv,application/pdf,text/plain" class="sr">
<b>Choose a PDF or text file</b> <span class="mute">or drop it here. Word, PowerPoint or Excel: save as PDF first.</span></label>
<p class="small rinfo" id="rinfo" aria-live="polite">The file is read in your browser. Only its text is sent, and you can check and edit that text first.</p>
<details class="aintake" id="rtextbox"><summary><b>The text that will be sent</b> <span class="mute">check it, delete anything confidential, or paste text here</span></summary>
<label for="rdoc" class="sr">Document text</label>
<textarea id="rdoc" rows="12" placeholder="Paste the main text of your document: the plan, the technology, the numbers."></textarea>
<p class="small mute mb0" id="rcount">0 / 60,000 characters</p></details>
<details class="aintake"><summary><b>Your seat and what to check most</b> <span class="mute">optional</span></summary>
<div class="aroles" role="group" aria-label="Your seat">{rrole_btns}</div>
<label for="rfocus" class="sr">What should it check most?</label>
<input id="rfocus" maxlength="600" placeholder="Example: is the capex credible, and can we skip the pilot?"></details>
<div class="mrow"><span class="small mute">Takes about a minute.</span><button class="btn" type="submit">Review it</button></div>
<div id="rtsw" class="tsw"></div>
<p class="small mute mb0">Your document is read once to write the review and is not stored, by {gen.BRAND_DOMAIN} or anyone else. Leave out what you could not share with an outside adviser. Charts and pictures are not read, so key numbers need to be in the text. Up to 2 reviews a day each, while the daily allowance lasts.</p>
</form></div></section>
<section class="tight" id="rres" hidden><div class="wrap"><div id="rout"></div></div></section>
<section class="alt tight"><div class="wrap prose"><h2>What you get back</h2>
<ul><li><b>A verdict</b>: ready for the gate it asks for, nearly, or not yet, with the key numbers.</li>
<li><b>Findings, most serious first</b>: each quotes the claim and its page, says what is wrong, shows the evidence from the cases, books, reports or a calculator, and gives you the one question to put to the authors.</li>
<li><b>The numbers, checked</b>: capex, cost per unit, ramp-up and the rest, rerun with the <a href="/calc/">published calculators</a> and marked plausible, optimistic, unsupported or inconsistent.</li>
<li><b>A gate-by-gate view</b> of what the document shows and what is missing for its stage, against <a href="/read/gates/">Tesh&rsquo;s Five Gates</a>.</li>
<li><b>A downloadable review</b> you can take into the meeting.</li></ul>
<p>It works from the same sources as the <a href="/ask/">scale-up decision engine</a> and no others. It is a first, sceptical read by an AI model, not investment, legal or safety advice: check the sources before relying on it.</p></div></section>'''
gen.page('/review/', 'Red-team review: a free sceptical read of your scale-up deck, plan or TEA',
         f'Upload a deck, plan, techno-economic analysis or grant application and get a red-team review: claims tested against {NCASE} cases and public reports, numbers rerun with published calculators, readiness against five gates. Free; your document is not stored.',
         rbody, cur='/review/', head=HEAD, tail=ACC + f'\n<script src="/assets/js/review.js?v={V}" defer></script>',
         ld=[{'@type': 'WebApplication', 'name': 'Red-team review', 'url': SITE + '/review/', 'applicationCategory': 'BusinessApplication',
              'operatingSystem': 'Any', 'isAccessibleForFree': True, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}}])
if api and os.path.exists(OUT + '/sitemap.xml'):
    sm = open(OUT + '/sitemap.xml').read()
    if f'<loc>{SITE}/review/</loc>' not in sm:
        open(OUT + '/sitemap.xml', 'w').write(sm.replace('</urlset>', f'<url><loc>{SITE}/review/</loc></url>\n</urlset>'))

# ---------------- the /funding/kit/ page: funding application kit ----------------
shutil.copy(os.path.join(HERE, 'kit.js'), OUT + '/assets/js/kit.js')
import datetime as _dt
_today = _dt.date.today().isoformat()
def _nextdl(c):
    f = [d for d in c['deadlines'] if d >= _today]
    return min(f) if f else ('9999-12-31' if c['rolling'] else '')
_live = sorted([c for c in WCALLS if _nextdl(c)], key=_nextdl)
call_opts = ''.join(f'<option value="{esc(c["id"])}">{esc(c["title"])} ({esc(c["region"])}{", next deadline " + watch_build.fdate(_nextdl(c)) if not _nextdl(c).startswith("9") else ", rolling"})</option>' for c in _live)
stage_opts = ''.join(f'<option value="{esc(k)}">{esc(v)}</option>' for k, v in L['stage'].items())
sector_opts = ''.join(f'<option value="{esc(k)}">{esc(v)}</option>' for k, v in sorted(L['sector'].items(), key=lambda kv: kv[1]))
kbody = f"""<section class="hero lib-hero ask-hero"><div class="wrap">
<p class="kick"><a href="/funding/">Funding calls</a> &middot; Application kit<span class="beta">Beta</span></p>
<h1 class="display" style="font-size:clamp(40px,6.4vw,80px)">Write the scale-up case <em>funders score</em></h1>
<p class="lede w">Pick a call, describe your project, and get a first draft of the sections reviewers judge hardest: work plan, milestones tied to real risks, risk register, readiness and path to market. Built from {NCASE} real scale-up cases and the public audits of where funded projects went wrong.</p>
<p class="kprice"><b>USD 99 per application</b> when the beta ends. <span class="kfree">Free during the beta: 2 kits a month for each account.</span></p>
<form class="aform kform" id="kform" data-api="{esc(api + '/kit' if api else '')}" data-sitekey="{esc(site_key)}" data-v="{V}">
<div class="kgrid">
<div class="kcol"><p class="ail">1. The call</p>
<label for="kcall" class="small">Choose an open call</label>
<select id="kcall"><option value="">Another call (name it below)</option>{call_opts}</select>
<div id="kother"><label for="kfunder" class="small">Funder and programme</label><input id="kfunder" maxlength="200" placeholder="Example: Innovate UK Smart Grants, or your national agency"></div>
<details class="aintake"><summary><b>Paste what the call asks for</b> <span class="mute">optional, sharpens the draft</span></summary>
<label for="kcrit" class="sr">Call criteria</label><textarea id="kcrit" rows="6" maxlength="8000" placeholder="The scope, eligibility and the scoring criteria from the call document."></textarea></details>
</div>
<div class="kcol"><p class="ail">2. Your project</p>
<div class="kproj" id="kproj" hidden><label for="kpick" class="small">Start from a saved project</label><select id="kpick"><option value="">Choose a project file</option></select></div>
<div class="krow"><div><label for="kname" class="small">Project name</label><input id="kname" maxlength="120" placeholder="Working name"></div>
<div><label for="kstage" class="small">Stage</label><select id="kstage"><option value="">Choose</option>{stage_opts}</select></div>
<div><label for="ksector" class="small">Sector</label><select id="ksector"><option value="">Choose</option>{sector_opts}</select></div></div>
<label for="ktech" class="small">The technology and what it makes <span class="req">required</span></label>
<textarea id="ktech" rows="4" maxlength="1500" placeholder="What it is, how it works, what it replaces, and why it matters."></textarea>
<label for="kwork" class="small">What the money would pay for <span class="req">required</span></label>
<textarea id="kwork" rows="3" maxlength="1500" placeholder="The work, the scale you move to, and what you will have at the end."></textarea>
<details class="aintake"><summary><b>Results, team, partners, budget, timeline</b> <span class="mute">optional, fewer gaps to fill later</span></summary>
<label for="knum" class="small">Results and numbers so far</label><textarea id="knum" rows="3" maxlength="1200" placeholder="Yields, purity, run hours, scale reached, cost per unit, letters of intent."></textarea>
<label for="kteam" class="small">The team</label><textarea id="kteam" rows="2" maxlength="800" placeholder="Who leads the technical work and the scale-up, and their track record."></textarea>
<label for="kpart" class="small">Partners in place</label><input id="kpart" maxlength="600" placeholder="Universities, pilot plants, manufacturers, customers">
<div class="krow"><div><label for="kbud" class="small">Budget asked</label><input id="kbud" maxlength="300" placeholder="Example: EUR 2.1 million over 24 months"></div>
<div><label for="ktime" class="small">Timeline</label><input id="ktime" maxlength="300" placeholder="Example: 24 months from June 2027"></div></div>
</details></div></div>
<div class="mrow"><span class="small mute">Takes one to two minutes. You need to be signed in.</span><button class="btn" type="submit">Draft my application</button></div>
<div id="ktsw" class="tsw"></div>
<p class="small mute mb0">What you type is sent once to write the draft and is not stored, by {gen.BRAND_DOMAIN} or anyone else. Leave out anything you could not share with an outside adviser. The draft is a starting point: check every claim, fill every [ADD: &hellip;] placeholder, and follow the funder&rsquo;s own template and rules.</p>
</form></div></section>
<section class="tight" id="kres" hidden><div class="wrap"><div id="kout"></div></div></section>
<section class="alt tight"><div class="wrap prose"><h2>What you get</h2>
<ul><li><b>Fit to the call</b>: stage, sector, region and applicant type checked against the call&rsquo;s own eligibility text, with gaps named.</li>
<li><b>A project summary</b> in your voice, ready to edit.</li>
<li><b>Objectives and work packages</b> with tasks, deliverables and timing.</li>
<li><b>Milestones tied to real risks</b>: each one a go or no-go test that says which risk it retires, the thing public audits most often find missing.</li>
<li><b>A risk register</b> built from what went wrong in similar cases and your route&rsquo;s known traps, with sources.</li>
<li><b>Readiness and path to market</b>: the gate you are at, the gate the work reaches, the evidence reviewers will look for, and the partners who would de-risk it.</li>
<li><b>Budget categories and reviewer questions</b>, with how to justify and answer each.</li>
<li><b>A checklist of every gap to fill</b>, and a Word file to take into your funder&rsquo;s template.</li></ul>
<p>It never invents your numbers. Where the draft needs a fact you did not give, it leaves a marked placeholder, so you can see exactly what a reviewer will look for. It is a first draft by an AI model, not grant-writing, legal or investment advice.</p>
<h2>Price</h2><p>USD 99 per application once the beta ends. During the beta each account gets 2 kits a month, free. Sending a brief to manufacturers, labs and R&amp;D houses stays free, always.</p></div></section>"""
gen.page('/funding/kit/', 'Funding application kit: draft the scale-up sections of your grant application',
         f'Pick an open grant or loan call, describe your project, and get a first draft of the work plan, risk-based milestones, risk register, readiness and path to market, built from {NCASE} real scale-up cases and public audits. USD 99 per application; free during the beta.',
         kbody, cur='/funding/', head=HEAD, tail=ACC + f'\n<script src="/assets/js/kit.js?v={V}" defer></script>',
         ld=[{'@type': 'WebApplication', 'name': 'Funding application kit', 'url': SITE + '/funding/kit/', 'applicationCategory': 'BusinessApplication',
              'operatingSystem': 'Any', 'offers': {'@type': 'Offer', 'price': '99', 'priceCurrency': 'USD', 'description': 'Per application; free during the beta (2 a month per account).'}}])
if os.path.exists(OUT + '/sitemap.xml'):
    sm = open(OUT + '/sitemap.xml').read()
    if f'<loc>{SITE}/funding/kit/</loc>' not in sm:
        open(OUT + '/sitemap.xml', 'w').write(sm.replace('</urlset>', f'<url><loc>{SITE}/funding/kit/</loc></url>\n</urlset>'))

# ---------------- the /me/ page: project files (shown only once email sign-in is switched on) ----------------
shutil.copy(os.path.join(HERE, 'me.js'), OUT + '/assets/js/me.js')
shutil.copy(os.path.join(HERE, 'briefmap.js'), OUT + '/assets/js/briefmap.js')
shutil.copy(os.path.join(HERE, 'watch.js'), OUT + '/assets/js/watch.js')
mbody = f'''<section class="hero lib-hero ask-hero"><div class="wrap">
<p class="kick">Project file &middot; Free</p>
<h1 class="display" style="font-size:clamp(40px,6vw,76px)">Your <em>project</em> file</h1>
<p class="lede w">Your project&rsquo;s facts, briefings, reviews and a gate tracker in one place, with a monthly check-in.</p>
<div id="me"><noscript><p>Project files need JavaScript.</p></noscript></div>
</div></section>'''
gen.page('/me/', 'Your project file', 'Your saved scale-up projects, briefings, reviews and gate tracker on First Tonne.',
         mbody, cur='/me/', head=HEAD, tail=ACC)
_m = open(OUT + '/me/index.html').read(); open(OUT + '/me/index.html', 'w').write(_m.replace('<head>', '<head>\n<meta name="robots" content="noindex">', 1))

MV = '56'  # cache version of makers.js and makers.css; bump on each change to them
CHEAD_K = f'\n<link rel="stylesheet" href="/assets/css/cases.css?v={V}"><link rel="stylesheet" href="/assets/css/ask.css?v={V}"><link rel="stylesheet" href="/assets/css/makers.css?v={MV}">'
# ---------------- the /makers/ page: contract manufacturer profiles, briefs and the firm portal (signed in) ----------------
shutil.copy(os.path.join(HERE, 'makers.js'), OUT + '/assets/js/makers.js')
shutil.copy(os.path.join(HERE, 'makers.css'), OUT + '/assets/css/makers.css')
import capabilities_build
kbody = f'''<section class="hero lib-hero ask-hero"><div class="wrap">{capabilities_build.subnav('/makers/')}
<p class="kick">Contract manufacturers &middot; Beta &middot; Free</p>
<h1 class="display" style="font-size:clamp(40px,6vw,76px)">Find who can <em>make</em> it</h1>
<p class="lede w">Contract manufacturers, tollers and open pilot plants, worldwide. Describe what you need once; the firms that fit answer, and you meet the ones that say yes.</p>
<div id="mk"><noscript><p>This page needs JavaScript.</p></noscript></div>
</div></section>'''
gen.page('/makers/', 'Contract manufacturers: find who can make it', 'Find contract manufacturers, tollers and open pilot plants by process step, scale and region, and send one brief to the firms that fit.',
         kbody, cur='/makers/', head=CHEAD_K, tail=ACC + f'\n<script src="/assets/js/makers.js?v={MV}" defer></script>')
_m = open(OUT + '/makers/index.html').read(); open(OUT + '/makers/index.html', 'w').write(_m.replace('<head>', '<head>\n<meta name="robots" content="noindex">', 1))
# The capability directory: public pages in the Manufacturers sub-menu, for people and AI search (counts filled in by the site worker).
_cap_urls = capabilities_build.build(gen, V, CHEAD_K)
if os.path.exists(OUT + '/sitemap.xml'):
    _sm = open(OUT + '/sitemap.xml').read()
    _add = ''.join(f'<url><loc>{SITE}{u}</loc></url>\n' for u in _cap_urls if f'<loc>{SITE}{u}</loc>' not in _sm)
    if _add: open(OUT + '/sitemap.xml', 'w').write(_sm.replace('</urlset>', _add + '</urlset>'))

# ---------------- the /calc/ page: the assistant's calculators as plain forms ----------------
shutil.copy(os.path.join(HERE, 'calc.js'), OUT + '/assets/js/calc.js')
open(OUT + '/assets/js/calc-page.js', 'w').write(open(os.path.join(HERE, 'calc-page.js')).read().replace('__V__', V))
cbody = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick">Calculators &middot; Free &middot; Runs in your browser</p>
<h1 class="display" style="font-size:clamp(40px,6vw,76px)">Check the <em>numbers</em></h1>
<p class="lede w">The assistant&rsquo;s calculators, open to anyone. Nothing you type leaves your browser.</p>
<p class="lede w">Testing a whole estimate rather than one number? <a href="/estimate/">Score your estimate</a> against the published cost and schedule guides first.</p>
</div></section>
<section class="tight"><div class="wrap" id="calcs"><noscript><p>These calculators need JavaScript.</p></noscript></div></section>
<section class="alt tight"><div class="wrap prose"><h2>Where the formulas come from</h2>
<p>The cost growth and start-up performance equations come from RAND&rsquo;s study of 44 pioneer process plants (<a href="https://www.rand.org/pubs/reports/R2569.html" rel="noopener">R-2569, 1981</a>), and the learning curve from RAND&rsquo;s later work on cost improvement (<a href="https://www.rand.org/pubs/reports/R3357.html" rel="noopener">R-3357, 1989</a>). Unit economics use the standard capital recovery method. The scale-up ratios follow geometric similarity. The reaction heat screen uses Stoessel&rsquo;s criticality classes, explained in <a href="/read/08-process-safety-is-a-product-feature/">First of a Kind, Chapter 8</a>. Agitation scale-up uses the standard stirred-vessel rules (constant power per volume, tip speed or blend time), heat removal the jacket heat balance Q&nbsp;=&nbsp;U&middot;A&middot;&Delta;T, and gas-liquid mass transfer the van &rsquo;t Riet (1979) kLa correlation.</p>
<p>They give base rates and first screens, not forecasts or safety cases. Old data, simple models: use them to ask better questions of an estimate, then get the specialist work done.</p></div></section>'''
CHEAD = f'\n<link rel="stylesheet" href="/assets/css/cases.css?v={V}"><link rel="stylesheet" href="/assets/css/ask.css?v={V}">'
gen.page('/calc/', 'Scale-up calculators: pioneer plant cost growth, learning curve, unit economics',
         'Free calculators for first-of-a-kind plants: RAND pioneer plant cost growth and start-up performance, cost of the nth plant, levelised unit cost, vessel scale-up, agitation, heat removal, kLa and a reaction heat screen.',
         cbody, cur='/calc/', head=CHEAD, tail=f'\n<script type="module" src="/assets/js/calc-page.js?v={V}"></script>',
         ld=[{'@type': 'WebApplication', 'name': 'Scale-up calculators', 'url': SITE + '/calc/', 'applicationCategory': 'BusinessApplication',
              'operatingSystem': 'Any', 'isAccessibleForFree': True, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}}])
sm_path = OUT + '/sitemap.xml'
if os.path.exists(sm_path):
    sm = open(sm_path).read()
    if f'<loc>{SITE}/calc/</loc>' not in sm:
        sm = sm.replace('</urlset>', f'<url><loc>{SITE}/calc/</loc></url>\n</urlset>'); open(sm_path, 'w').write(sm)

# ---------------- the /estimate/ page: score an estimate against the published guides ----------------
open(OUT + '/assets/js/estimate.js', 'w').write(open(os.path.join(HERE, 'estimate.js')).read().replace('__V__', V))
ebody = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick">Free &middot; Runs in your browser &middot; Nothing is sent anywhere</p>
<h1 class="display" style="font-size:clamp(40px,6vw,76px)">Score your <em>estimate</em></h1>
<p class="lede w">Thirteen checks from US GAO and DOE guidance that score your estimate and name each gap.</p>
</div></section>
<section class="tight"><div class="wrap" id="escore"><noscript><p>This needs JavaScript. The questions and the method are listed below.</p></noscript></div></section>
<section class="alt tight"><div class="wrap prose"><h2>What this is, and what it is not</h2>
<p>It scores the <em>process</em> behind an estimate, not the numbers in it. An estimate can pass every question here and still be wrong, because someone priced a compressor badly. What it catches is the thing that goes wrong far more often on a first-of-a-kind plant: a screening estimate presented as a budget, with no contingency basis, no independent review and no money for the ramp.</p>
<p>The four characteristics of a reliable estimate come from the <a href="https://www.gao.gov/products/gao-20-195g" rel="noopener">GAO Cost Estimating and Assessment Guide</a>, and four of the ten schedule practices from its <a href="https://www.gao.gov/products/GAO-16-89G" rel="noopener">Schedule Assessment Guide</a>. The contingency ranges are from the <a href="https://netl.doe.gov/projects/files/QGESSCostEstMethodforNETLAssessmentsofPowerPlantPerformance_022621.pdf" rel="noopener">NETL cost estimation methodology</a>, which puts process contingency at 40 per cent or more of the associated process capital for a new concept with limited data, falling to 0 to 10 per cent once the process is used commercially, with project contingency of 15 to 30 per cent on top.</p>
<p>When you are ready to test the numbers themselves, the <a href="/calc/">calculators</a> run the RAND pioneer plant equations on your own figures, and the <a href="/scope/">scope of work</a> says what else belongs in the pack at this gate.</p></div></section>'''
gen.page('/estimate/', 'Score your cost estimate against the GAO guides',
         'Free scorecard for a first-of-a-kind plant cost estimate and schedule: the GAO four characteristics, four schedule practices and the published NETL contingency ranges. Runs in your browser.',
         ebody, cur='/estimate/', head=CHEAD,
         tail=(f'\n<script>window.FTASK={"true" if api else "false"};</script>' + f'\n<script type="module" src="/assets/js/estimate.js?v={V}"></script>'),
         ld=[{'@type': 'WebApplication', 'name': 'Score your cost estimate', 'url': SITE + '/estimate/', 'applicationCategory': 'BusinessApplication',
              'operatingSystem': 'Any', 'isAccessibleForFree': True, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}}])
if os.path.exists(sm_path):
    sm = open(sm_path).read()
    if f'<loc>{SITE}/estimate/</loc>' not in sm:
        sm = sm.replace('</urlset>', f'<url><loc>{SITE}/estimate/</loc></url>\n</urlset>'); open(sm_path, 'w').write(sm)

# ---------------- the /routes/ pages: the process route library ----------------
RHEAD = CHEAD
nfam, nroutes, nqueued = routes_build.build_pages(gen, OUT, SITE, V, RHEAD, api)
shutil.copy(os.path.join(HERE, 'scope.js'), OUT + '/assets/js/scope.js')
nseat, ndel = scope_build.build_pages(gen, OUT, SITE, RHEAD, api, V)

# ---------------- the /answers/ pages: short sourced answers to common questions ----------------
def _ch_url(n): return f'/read/{n:02d}-' + re.sub(r'[^a-z0-9]+', '-', gen.CHS[n - 1].lower()).strip('-') + '/'
ANS = answers_build.build_pages(gen, OUT, SITE, RHEAD, api, _ch_url)
_CBS = {c['slug']: c for c in data['cases']}
WPL, WCL, WCH = watch_build.build_pages(gen, OUT, SITE, RHEAD, api, L['sector'], L['fail'], _CBS)
NPF, NPP = patents_build.build_pages(gen, OUT, SITE, RHEAD, PFAMS, _RF, None, {p['slug']: p for p in WPLANTS}) if PFAMS else (0, 0)
print(f'routes: {nfam} processes written, {nqueued} queued, {nroutes} routes; scope: {nseat} seats, {ndel} deliverables; answers: {len(ANS["answers"])}')

# ---------------- /evidence/: one door into the four libraries ----------------
# Tesh, 2026-12-16: nine menu items left new visitors lost. The menu now has five, and this page is the
# single way into the cases, the routes, the scope of work and the answers, each with one line on when to use it.
_cd = json.load(open(OUT + '/cases/data.json', encoding='utf-8'))
_ncase = len(_cd['cases']) if isinstance(_cd, dict) and 'cases' in _cd else len(_cd)
_doors = [
    ('/cases/', f'{_ncase} cases', 'The case library',
     'Real scale-ups, coded the same way: what happened, the gate where it was decided, the numbers where they are public.',
     'Use it when you want to know who has been here before.',
     [('/cases/match/', 'Find cases like mine'), ('/cases/?gate=D', 'Plants that struggled to start up')]),
    ('/routes/', f'{nroutes} routes across {nfam} processes', 'Process routes',
     'For a given product or process, the routes on the table, where each runs commercially, how it fails and what to test first. Search it by product, unit operation or how proven a route is.',
     'Use it when you are choosing how to make something at scale.',
     [('/ask/?role=engineer&q=Should%20my%20process%20run%20batch%20or%20continuous%20at%20full%20scale%3F%20Compare%20the%20routes%20in%20the%20library%20and%20tell%20me%20what%20decides%20it.', 'Batch or continuous?'), ('/ask/?role=engineer&q=Compare%20the%20routes%20for%20my%20process%3A%20which%20are%20proven%20at%20scale%2C%20how%20do%20they%20fail%2C%20and%20what%20should%20I%20test%20first%3F', 'Compare routes for my process')]),
    ('/scope/', f'{ndel} deliverables for {nseat} seats', 'What to deliver at each gate',
     'What an engineer, scientist, investor, board, founder or public funder owes the project at each of the five gates, and what counts as done.',
     'Use it when you need to know what is due before the next decision.',
     [('/scope/engineer/', 'For engineers'), ('/scope/investor/', 'For investors')]),
    ('/watch/', f'{len(WPL)} plants, {len(WCL)} funding calls', 'Plant watch',
     'The first-of-a-kind plants being built now, on a map, with what moved this week and the open funding calls by deadline.',
     'Use it to see where the field is today, and come back to see what changed.',
     [('/watch/', 'What moved this week'), ('/funding/', 'Funding deadlines')]),
    *([('/patents/', f'{NPP} patents in {NPF} families', 'Patent watch',
     'Who holds the patents on each process route, what has expired, where the filing is going and where nobody is filing yet.',
     'Use it before you choose a route, back a team or plan what to protect.',
     [('/patents/electrode-manufacturing/', 'Battery electrodes'), ('/patents/water-electrolysis/', 'Water electrolysis')])] if PFAMS else []),
    ('/answers/', f'{len(ANS["answers"])} answers', 'Sourced answers',
     'Short answers to the questions people ask most, each with the figure and the study, audit or investigation behind it.',
     'Use it when you need one number you can quote.',
     [('/answers/first-of-a-kind-plant-cost-overrun/', 'How much do first plants overrun?'), ('/answers/how-long-to-reach-nameplate/', 'How long to reach nameplate?')]),
]
_dh = ''.join(
    f'<article class="door"><p class="door-n">{esc(n)}</p><h2><a href="{h}">{esc(t)}</a></h2>'
    f'<p>{esc(d)}</p><p class="door-u">{esc(u)}</p>'
    f'<p class="door-l">' + ' '.join(f'<a href="{esc(lh)}">{esc(lt)}</a>' for lh, lt in links[:2]) + '</p>'
    f'<a class="door-go" href="{h}">Open {"the answers" if t.startswith("Sourced") else t if t in ("Plant watch", "Patent watch") else esc(t[0].lower() + t[1:])} &rarr;</a></article>'
    for h, n, t, d, u, links in _doors)
_ebody = f"""<section class="hero lib-hero ev-hero"><div class="wrap"><p class="kick">The evidence</p>
<h1 class="cs-h1">{"Six" if PFAMS else "Five"} libraries, <em>one question each.</em></h1>
<p class="lede w">Every figure names its public source. Pick the library that fits your question.</p></div></section>
<section class="tight ev-sec"><div class="wrap"><div class="doors">{_dh}</div>
<p class="ev-foot small mute">Not sure where to start? {'<a href="/ask/">Ask a question</a> and the assistant will draw on all four. Or ' if api else ''}<a href="/path/">find the reading path for your seat</a>.</p></div></section>"""
gen.page('/evidence/', 'The evidence: cases, process routes, deliverables and sourced answers',
         f'One way into the First Tonne libraries: {_ncase} coded scale-up cases, {nroutes} process routes, {ndel} gate deliverables by seat and {len(ANS["answers"])} sourced answers.',
         _ebody, head=RHEAD)
if os.path.exists(sm_path := OUT + '/sitemap.xml'):
    _sm = open(sm_path).read()
    if f'<loc>{SITE}/evidence/</loc>' not in _sm:
        open(sm_path, 'w').write(_sm.replace('</urlset>', f'<url><loc>{SITE}/evidence/</loc></url>\n</urlset>'))

# sitemap: list /ask/ only once the AI service is configured (no page that cannot answer)
sm_path = OUT + '/sitemap.xml'
if api and os.path.exists(sm_path):
    sm = open(sm_path).read()
    if f'<loc>{SITE}/ask/</loc>' not in sm:
        sm = sm.replace('</urlset>', f'<url><loc>{SITE}/ask/</loc></url>\n</urlset>'); open(sm_path, 'w').write(sm)
# ---------------- llms.txt: the tools, the route library and the scope of work (append, idempotent) ----------------
# read.py writes llms.txt from scratch and cases.py appends its own block; this adds a third, so an AI
# assistant reading the site can see the calculators, the scorer, the route library and the scope seats.
ll_path = OUT + '/llms.txt'
if os.path.exists(ll_path):
    ll = open(ll_path, encoding='utf-8').read()
    ll = re.sub(r'\n?<!-- work:start -->.*?<!-- work:end -->\n?', '\n', ll, flags=re.S).rstrip('\n')
    _fam = json.load(open(os.path.join(HERE, 'routes', 'families.json'), encoding='utf-8'))['families']
    fams = [f for f in _fam if f.get('status') == 'deep']
    _seats = [(os.path.basename(x)[:-5], json.load(open(x, encoding='utf-8'))['title'])
              for x in sorted(glob.glob(os.path.join(HERE, 'scope', '*.json')))]
    W = ['', '<!-- work:start -->', '## Tools, process routes and scope of work', '',
         'The calculators and the estimate scorer run in the reader\u2019s own browser; nothing is sent anywhere.', '',
         f'- [Scale-up calculators]({SITE}/calc/): RAND pioneer plant cost growth and start-up performance, learning curve, levelised unit cost, vessel and agitation scale-up, heat removal, kLa, reaction heat screen',
         f'- [Score your cost estimate]({SITE}/estimate/): thirteen checks from the GAO cost estimating and schedule guides, with the NETL process and project contingency ranges',
         f'- [Red-team a document]({SITE}/review/): paste or upload a deck, plan or techno-economic analysis and get the questions a sceptical engineer would ask']
    if api:
        W.append(f'- [Ask the assistant]({SITE}/ask/): a question about your own project, answered from the books, the case library, the route library and public reports, with sources')
    W += ['', '### Process route library', '',
          'Evidence-backed process routes, one page per process (a process is the thing being made; a route is one way of making it): what each route is, where it runs commercially, how it screens on the RAND pioneer predictors, its failure modes, safety, patents to check, the first tests to run, and what is unexplored. The index is searchable by product, unit operation, industry and how proven a route is, and ?q= opens it already searched.', '',
          f'- [Process routes]({SITE}/routes/): {nfam} processes written up so far and {nqueued} more being researched, searchable (for example {SITE}/routes/?q=spray+drying)']
    for f in fams:
        W.append(f'- [{f["title"]}]({SITE}/routes/{f["id"]}/): {f["challenge"]}')
    W += ['', '### Scope of work by seat', '',
          'What each seat owes the project at each of Tesh\u2019s Five Gates: the deliverables, what counts as done, what it costs to leave one open, and what the case library shows about failures decided at that gate.', '',
          f'- [Scope of work]({SITE}/scope/): all six seats']
    for k, t in _seats:
        W.append(f'- [{t}]({SITE}/scope/{k}/): the deliverables this seat owes at each gate, what counts as done, and what it costs to leave one open')
    W += ['', '### Answers', '',
          'Short, sourced answers to the questions people ask about scaling deep tech. Every figure names the study, audit or investigation it comes from.', '',
          f'- [Answers]({SITE}/answers/): all {len(ANS["answers"])} questions']
    for _a in ANS['answers']:
        W.append(f'- [{_a["question"]}]({SITE}/answers/{_a["slug"]}/): {_a["short"]}')
    W += ['', '### Plant watch and funding calls', '',
          'A live tracker of first-of-a-kind plants being built now, each with its status, the gate it faces and a dated, sourced timeline; and open funding calls for scale-up work, by deadline. Checked weekly.', '',
          f'- [Plant watch]({SITE}/watch/): {len(WPLANTS)} plants on a world map, what moved, follow a plant (RSS: {SITE}/watch/feed.xml)',
          f'- [Funding calls]({SITE}/funding/): {len(WCALLS)} open grants, loans and auctions with deadlines',
          f'- [Funding application kit]({SITE}/funding/kit/): pick an open call, describe the project, and get a first draft of the scale-up sections funders score (fit to the call, summary, objectives, work packages, milestones tied to the risks they retire, a risk register built from {NCASE} cases and public audits, readiness, path to market, budget categories, reviewer questions), with placeholders where facts are missing; USD 99 per application, free during the beta (2 a month per account), sign-in needed']
    for _p in sorted(WPLANTS, key=lambda p: p['name']):
        W.append(f'- [{_p["name"]}]({SITE}/watch/{_p["slug"]}/): {_p["org"]}, {_p["country"]}; status {_p["status"]}')
    if PFAMS: W += ['', '### Patent watch', '',
          'Patent landscapes by process route family: patents checked one by one on Google Patents, who holds them (companies, start-ups, universities), what has expired, where filing is going and the white space. Research, not legal advice.', '',
          f'- [Patent watch]({SITE}/patents/): all families']
    for _d in PFAMS:
        W.append(f'- [{_d["title"]}]({SITE}/patents/{_d["family"]}/): {len(_d["patents"])} patents, {len(_d["insights"])} insights')
    W += ['', '### Machine-readable data', '',
          'The coded data is free to reuse under CC BY 4.0, with a credit and a link back, and every record carries the public source behind it. The whole-library downloads are for people, not for bulk collection: they are listed on the method page and excluded in robots.txt, so cite the pages instead.', '',
          f'- [{SITE}/funding/calls.json]({SITE}/funding/calls.json): open funding calls with deadlines',
          '', f'Plant watch ({SITE}/watch/) is not openly licensed: quote it with a link to the plant page.',
          '<!-- work:end -->', '']
    open(ll_path, 'w', encoding='utf-8').write(ll + '\n' + '\n'.join(W))

print(f'ask: {len(chunks)} chunks ({dict(kinds)}), {len(idx)} terms, kb {os.path.getsize(OUT + "/ask/kb.json") // 1024} KB')

# llms.txt: the capability directory (append, idempotent), so AI assistants can point people to who makes what.
if os.path.exists(OUT + '/llms.txt'):
    _ll = re.sub(r'\n?<!-- caps:start -->.*?<!-- caps:end -->\n?', '\n', open(OUT + '/llms.txt', encoding='utf-8').read(), flags=re.S).rstrip('\n')
    _C = json.load(open(os.path.join(HERE, 'capabilities.json'), encoding='utf-8'))
    _L = ['', '<!-- caps:start -->', '## Contract manufacturers by process step', '',
          'Who can make it: contract manufacturers, CDMOs, tollers and open pilot plants by process step, with live counts of anonymous capability profiles by scale and region, and what to put in a brief. A buyer sends one free brief; firms that fit answer; names are shared only when a firm says yes. Profiles checked against the firm\'s own website or confirmed by the firm are marked Verified.', '',
          f'- [Capability directory]({SITE}/makers/capabilities/)', f'- [For manufacturers, R&D houses, labs and pilot plants]({SITE}/makers/for-manufacturers/): how contract manufacturers, R&D and process development houses, analytical labs and pilot facilities claim a free verified profile and receive briefs that fit them; each claimed firm gets its own brief link and Verified badge, and a brief sent through it goes to that firm first and only for about one working day, always free to that firm; how firms ask buyers questions anonymously, reply with equipment fit and timing, what buyers see and what it costs; claimed profiles can post open capacity on a board buyers browse (slots expire after 60 days) and see funding calls that fit their sectors; buyers can describe a job in plain words and get a free shortlist of best-fit anonymous profiles with fit reasons and questions to ask']
    _L += [f'- [{it["name"]}]({SITE}/makers/capabilities/{k}/): {it["what"]}' for k, it in _C['items'].items()]
    _L += ['<!-- caps:end -->', '']
    open(OUT + '/llms.txt', 'w', encoding='utf-8').write(_ll + '\n' + '\n'.join(_L))

# One tidy-up at the end: three appenders write llms.txt in turn and the joins leave the odd run of
# blank lines, which reads as a gap in an AI-search file. Collapse any run of three or more newlines.
if os.path.exists(OUT + '/llms.txt'):
    _t = open(OUT + '/llms.txt', encoding='utf-8').read()
    _n = re.sub(r'\n{3,}', '\n\n', _t)
    if _n != _t: open(OUT + '/llms.txt', 'w', encoding='utf-8').write(_n)
