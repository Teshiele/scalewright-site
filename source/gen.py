import os, json, html, glob
OUT=os.environ.get('SITE_OUT','/home/claude/site')
SITE='https://firsttonne.com'
BRAND='First Tonne'
BRAND_DOMAIN='FirstTonne.com'
TAGLINE='From the lab to the first tonne, wafer, dose or gigawatt-hour.'
# ---- links to fill in when live (empty = shown as "coming soon") ----
CFG=dict(
  amazon_print='', amazon_kindle='', teachable_course='', teachable_ebook='',
  video_youtube_id='', video_vimeo_id='', video_mp4='',  # one of: unlisted YouTube id, Vimeo id, or self-hosted /assets/video/five-gates.mp4
  linkedin='https://www.linkedin.com/in/teshieledevprasad',         # full LinkedIn profile URL; shown in header, footer and About once filled
  photo='/assets/img/tesh-480.jpg',            # author photo path, e.g. /assets/img/tesh.jpg (square, 800px+); shown on About and home once filled
  newsletter_url='',   # monthly newsletter sign-up link (e.g. LinkedIn newsletter), when it exists
  newsletter_name='The Gate Review',
  systeme_embed='',   # optional email-list form; the scorecard itself is a free direct download
  contact_email='hello@firsttonne.com',
  launch='January 2027',
  # The library. Amazon links stay empty until each book is live on KDP; empty = no buy button.
  # read = the book's free web edition path once it exists (e.g. /read/pilot-optional/). show=False keeps a book off the site.
  books=dict(
    lab=dict(show=True, status='Launching soon', amazon_print='', amazon_kindle='', read='/read/it-works-in-the-lab/'),
    pilot=dict(show=True, status='Launching soon', amazon_print='', amazon_kindle='', read='/read/pilot-optional/'),
    digest=dict(show=True, status='Launching soon', amazon_print='', amazon_kindle='', read='/read/scaling-sold-separately/'),
    foak=dict(show=True, amazon_print='', amazon_kindle='', read='/read/'),
  ),
)
AUTHOR='Teshiele Devprasad'
V_DOCK = '24'
# Beta (Tesh, 18 Dec 2026): the About page and footer carry no founder name or photo.
BETA_ANON = True
# Firm plans and introduction fees on public pages (for-manufacturers, terms, llms). Keep False until the Worker's
# FIRM_PRICING_ON is "1" and payments are set up (worker/FIRM-PAYMENTS.md). Tesh, 18 Dec 2026: not live any time soon.
FIRM_PRICING_PUBLIC = False
ASK_V = '92'   # cache version of ask.js/ask.css; ask.py uses it, and the dock loads ask.js with it
V_HOME = '6'   # bump when source/home.js changes
UPDATED='2026-12-18'   # bump when content changes; used for the visible "Updated" line, schema dateModified and sitemap lastmod
BOOK_TITLE='First of a Kind: Scaling Deep Tech from Pilot Plant to Profit'
BIO_SHORT='Chemical Engineer (MIChemE) with nearly 20 years on the R&D and manufacturing side of new technology, across advanced materials, petrochemicals and consumer goods.'
# Five doors only (Tesh, 2026-12-16: the nine-item menu overwhelmed new visitors). The libraries sit behind
# one Evidence page; the seat paths, the Five Gates and the Field Guide are reached from Books, Tools and the footer.
# Four verbs and two doors (Tesh agreed the redesign, 18 Dec 2026): Find, Learn, Watch, Books, then the
# For manufacturers door and Sign in. The home page is the front door, so it needs no menu item.
NAV=[('/evidence/','De-risk'),('/makers/capabilities/','Accelerate'),('/watch/','Track')]   # kept for scripts that read it; the header uses MENUS
NAV_DOORS=[('/makers/for-manufacturers/','List your firm','navd')]   # Sign in / Account is added by the site Worker (gate.js withAccountLink)
# The scale-up assistant (/ask/) and its entry points show only once the AI service is switched on (matcher_api set), so no dead links.
try:
    _CC = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cases_config.json')))
    ASK = bool(_CC.get('matcher_api', '').strip()); TS_KEY = _CC.get('turnstile_sitekey', '').strip()
    API_URL = _CC.get('matcher_api', '').strip()
except Exception: ASK = False; TS_KEY = ''; API_URL = ''
# 'Ask' in the menu goes to the home page, which is the console: not everyone thinks to click the logo.
# /ask/ is the briefing workspace (deep links, shared briefings, your past briefings) and counts as Ask.
def betanote():
    """The small beta mark in the footer's More column, pointing at the feedback strip above it."""
    if not ASK: return ''
    return '<p class="small mute" style="margin:0 0 10px"><span class="beta" style="margin-left:0">Beta</span> <a href="#feedback">Send feedback</a></p>'

def betastrip():
    """An open feedback strip above the footer on every page while the site is in beta. It used to
    be a closed link in the last footer column, which nobody found. It posts to the Worker's /note
    route, which keeps the words written and the page they were written on; no name, no email."""
    if not ASK: return ''
    return (f'<section class="ftbeta" id="feedback" aria-labelledby="ftbeta-h"><div class="wrap">'
            '<div class="ftb-l"><p class="kick mb0"><span class="beta" style="margin-left:0">Beta</span></p>'
            '<h2 id="ftbeta-h">Tell us what would help</h2>'
            '<p class="small mute">First Tonne is new and built in the open. '
            'We keep what you write and the page you were on, with no name or email.</p></div>'
            f'<form class="ftnote" data-api="{API_URL}">'
            '<div class="ftb-q"><label class="ftl" for="ftnote-t">What would make this more useful to you?</label>'
            '<textarea id="ftnote-t" rows="3" maxlength="1000" '
            'placeholder="Something you came for and did not find, something that looked wrong, or what you would want it to do for your scale-up."></textarea></div>'
            '<div class="ftb-go"><button class="btn sm" type="submit">Send</button>'
            '<p class="small mute ftnote-ok" hidden>Thank you. It is read, and it shapes what gets built.</p></div></form>'
            '</div></section>\n')

def nice_date(d):
    import datetime; x=datetime.date.fromisoformat(d); return f'{x.day} {x.strftime("%B %Y")}'
def strip_tags(h):
    import re; return html.unescape(re.sub(r'<[^>]+>','',h)).strip()
def ld_base():
    # Who the author is and what the book is, on every page, so AI search and Google tie them together
    same=[u for u in (CFG['linkedin'],) if u]
    person={'@type':'Person','@id':SITE+'/#person','name':AUTHOR,'url':SITE+'/about/',
      'jobTitle':'Chemical Engineer','description':BIO_SHORT,
      'memberOf':{'@type':'Organization','name':'Institution of Chemical Engineers (IChemE)'},
      'knowsAbout':['Deep tech scale-up','Technology commercialisation','Lab to market','Pilot plants','First-of-a-kind (FOAK) plants','Process scale-up','Technology readiness levels','Stage-gate investment decisions','Techno-economic analysis'],
      'sameAs':same}
    if CFG['photo']: person['image']=SITE+CFG['photo']
    # Beta (Tesh, 18 Dec 2026): no founder name in the search profile tag; the id stays so references still resolve.
    if globals().get('BETA_ANON'): person={'@type':'Organization','@id':SITE+'/#person','name':BRAND,'url':SITE+'/'}
    book={'@type':'Book','@id':SITE+'/#book','name':BOOK_TITLE,'alternateName':'First of a Kind','author':{'@id':SITE+'/#person'},
      'url':SITE+'/book/','image':SITE+'/assets/img/og.jpg','inLanguage':'en',
      'description':'A field guide to everything that breaks between the first working prototype and the first plant that pays for itself, for deep tech investors, CTOs, engineers and scientists.',
      'about':['Deep tech scale-up','Valley of death','First-of-a-kind plant','Technology readiness levels',"Tesh’s Five Gates"],
      'audience':{'@type':'Audience','audienceType':'Deep tech investors, CTOs, founders, engineers and scientists'},
      'isAccessibleForFree':True,
      'workExample':[{'@type':'Book','bookFormat':'https://schema.org/EBook','name':BOOK_TITLE+' (free web edition)','url':SITE+'/read/','isAccessibleForFree':True}]}
    if CFG['amazon_print']: book['workExample'].append({'@type':'Book','bookFormat':'https://schema.org/Paperback','url':CFG['amazon_print']})
    if CFG['amazon_kindle']: book['workExample'].append({'@type':'Book','bookFormat':'https://schema.org/EBook','url':CFG['amazon_kindle']})
    site={'@type':'WebSite','@id':SITE+'/#website','url':SITE+'/','name':BRAND,'alternateName':BRAND_DOMAIN,'description':'The open reference for scaling deep tech: public cases, Tesh’s Five Gates, free tools and the field guides, including First of a Kind free to read. '+TAGLINE,'publisher':{'@id':SITE+'/#org'},'inLanguage':'en'}
    org={'@type':'Organization','@id':SITE+'/#org','name':BRAND,'url':SITE+'/','description':'The open reference for scaling deep tech. '+TAGLINE,'founder':{'@id':SITE+'/#person'},'logo':SITE+'/assets/img/og.jpg'}
    if same: org['sameAs']=same
    return [person,book,site,org]
def faq(items,heading='Questions people ask'):
    # items: [(question, answer_html)]. Renders visible Q&A and returns its FAQPage node.
    h=f'<div class="prose faq"><h2>{heading}</h2>'+''.join(f'<h3>{q}</h3><p>{a}</p>' for q,a in items)+'</div>'
    node={'@type':'FAQPage','mainEntity':[{'@type':'Question','name':strip_tags(q),'acceptedAnswer':{'@type':'Answer','text':strip_tags(a)}} for q,a in items]}
    return h,node
def ld_json(path,full,desc,ld):
    url=SITE+path
    wp={'@type':'WebPage','@id':url+'#page','url':url,'name':full,'description':desc,'isPartOf':{'@id':SITE+'/#website'},
        'author':{'@id':SITE+'/#person'},'about':{'@id':SITE+'/#book'},'dateModified':UPDATED,'inLanguage':'en'}
    if path=='/about/':
        # Google's profile page markup wants dateCreated/dateModified with the time of day, not a bare date.
        wp['@type']='ProfilePage'; wp['mainEntity']={'@id':SITE+'/#person'}
        wp['dateModified']=UPDATED+'T00:00:00+00:00'
    extra=[]
    for n in (ld or []):
        if n.get('@type')=='FAQPage': wp['@type']='FAQPage'; wp['mainEntity']=n['mainEntity']
        else: extra.append(n)
    g={'@context':'https://schema.org','@graph':ld_base()+[wp]+extra}
    return '\n<script type="application/ld+json">'+json.dumps(g,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')+'</script>'
def ftw(t,cls=''):
    """First Tonne wordmark letters: every o is a lit sphere, every i carries a sphere seed. Decorative; pair with text for screen readers."""
    out=[];n=0
    for ch in t:
        if ch=='o': out.append(f'<i class="orb" style="--n:{n}"></i>')
        elif ch=='i': out.append(f'<span class="l ii" style="--n:{n}">\u0131<i class="seed"></i></span>')
        elif ch==' ': out.append(' ')
        elif ch=='\n': out.append('<br>')
        else: out.append(f'<span class="l" style="--n:{n}">{ch}</span>')
        n+=1
    return f'<span class="ftw{(" "+cls) if cls else ""}" aria-hidden="true">'+''.join(out)+'</span>'

def _nx(kick,h2,text,ctas):
    """One closing band: a kicker, a two-line heading, a sentence and up to two buttons."""
    # A third item 'brief' makes the button the amber "send a brief" style used across the site.
    btns=''.join(f'<a class="btn{" btn-brief" if (len(c)>2 and c[2]=="brief") else ("" if i==0 else " ghost")}" href="{c[0]}">{c[1]}</a>' for i,c in enumerate(ctas))
    return (f'<section class="nx"><div class="wrap nx-in"><div><p class="kick">{kick}</p><h2>{h2}</h2></div>'
            f'<div><p class="mute">{text}</p><div class="ctas">{btns}</div></div></div></section>\n')

def nextstep(path):
    """One clear next step at the end of most pages. It is matched to the kind of page, because the same
       band on every page stops being read. Pages that already end in their own call to action are skipped."""
    if path in ('/','/cases/match/','/404.html','/ask/','/estimate/','/review/') or path.startswith('/read/'): return ''

    # A case page: the reader has just read one story and wants the pattern behind it.
    if path.startswith('/cases/') and path.count('/')==3 and path not in ('/cases/method/',):
        slug=path.split('/')[2]
        if ASK:
            return _nx('Facing the same step?','Learn from this one.<br><em>De-risk yours.</em>',
                       'Get a briefing on your own project, read against this case and the others like it. Then brief a manufacturer, R&amp;D house or lab that has run the step before.',
                       [(f'/ask/?case={slug}','Get a briefing on my project'),('/makers/#new','Brief a partner','brief')])
        return _nx('Where to next','See the pattern,<br><em>not just the story.</em>',
                   'One case is an anecdote. The library codes every case the same way, so you can line this one up against the others at its gate, in its sector and at its stage.',
                   [('/cases/','Browse all the cases'),('/cases/match/','Find cases like mine')])

    # The case index and its filtered views.
    if path.startswith('/cases/'):
        return _nx('Where to next','Start from <em>your</em> project,<br>not from the list.',
                   'Describe what you are building and the matcher picks the cases closest to it, with the decisions most at risk at your gate. Instant, no AI, nothing stored.',
                   [('/cases/match/','Find cases like mine'),('/cases/method/','How the cases are coded')])

    # One process in the route library (a process, in plain words; a route is one way of doing it).
    if path.startswith('/routes/') and path!='/routes/':
        return _nx('Picked a route?','Trial it on real equipment<br><em>before you build.</em>',
                   'A toll manufacturer or pilot facility that already runs this kind of step can prove your route at scale, so the risks above are retired with someone else&rsquo;s equipment and experience.',
                   [('/makers/#new','Brief a partner for a trial run','brief'),('/routes/','All the processes')])

    # A sourced answer.
    if path.startswith('/answers/') and path!='/answers/':
        return _nx('Where to next','A figure is not <em>your</em> figure.',
                   'The answer above is the base rate from published studies. To see what it means for your own numbers, score your estimate against the same cost and schedule guides in thirteen questions.',
                   [('/estimate/','Score your estimate'),('/answers/','All the answers')])

    # The toolkit and the calculators.
    if path in ('/tools/','/calc/','/scorecard/'):
        return _nx('Where to next','Put a number<br><em>on your own project.</em>',
                   'Score your cost and schedule estimate against the published guides, or compare the process routes for your chemistry. Both are free and neither asks who you are.',
                   [('/estimate/','Score your estimate'),('/routes/','Compare process routes')])

    if ASK:
        return _nx('Your next step','De-risk and <em>accelerate</em><br>your own scale-up.',
                   'Describe what you are working on and get a sourced briefing: a verdict, the numbers, the closest real cases and the partners who can take on the next step.',
                   [('/','Get a briefing'),('/makers/#new','Brief a partner','brief')])
    return _nx('Your next step','Describe your project.<br><em>See who&rsquo;s been here before.</em>',
               'Matches your project to real scale-up cases, the decisions most at risk, and the chapters to read first.',
               [('/cases/match/','Find cases like mine'),('/scorecard/','Score your project')])

# The docked assistant. Every page but the assistant's own gets a button and an empty panel; dock.js fills the
# panel with the same form that /ask/ carries, the first time a visitor opens it. Nothing loads until then.
NODOCK = ('/', '/ask/', '/review/', '/404.html')   # the home page is the assistant already
def dock(path):
    if not ASK: return ''
    # The home page carries the assistant inline, so it needs the loader but no button or panel.
    if path == '/': return '\n<script src="/assets/js/dock.js?v=' + V_DOCK + '&amp;a=' + ASK_V + '" defer></script>'
    if path in NODOCK or path.startswith('/read/'): return ''
    return ('\n<button type="button" class="ftdock" id="ftdock" aria-expanded="false" aria-controls="ftpanel"'
            f' data-v="{ASK_V}" data-sitekey="{html.escape(TS_KEY)}"'
            + (' data-pin="1"' if nav_cur(path) in ('/evidence/', '/library/', '/tools/') else '') + '>'
            '<span class="ftdot" aria-hidden="true"></span><span>Apply <span class="ftd-l">this </span>to my project</span></button>'
            '\n<div class="ftscrim" id="ftscrim" hidden></div>'
            '\n<aside class="ftpanel" id="ftpanel" aria-label="Apply this page to your project" hidden></aside>'
            '\n<script src="/assets/js/dock.js?v=' + V_DOCK + '&amp;a=' + ASK_V + '" defer></script>')

NAV_OF=(('/makers/for-manufacturers/','/makers/for-manufacturers/'),('/makers/','accel'),('/jobs/','accel'),
        ('/ask/','derisk'),('/evidence/','derisk'),('/cases/','derisk'),('/routes/','derisk'),('/scope/','derisk'),('/answers/','derisk'),
        ('/tools/','derisk'),('/calc/','derisk'),('/estimate/','derisk'),('/scorecard/','derisk'),('/five-gates/','derisk'),('/field-guide/','derisk'),('/review/','derisk'),
        ('/watch/','track'),('/funding/','track'),('/me/','track'),
        ('/library/','/library/'),('/books/','/library/'),('/book/','/library/'),('/read/','/library/'),('/path/','/library/'),('/for/','/library/'))
_MENU_CACHE={}
def menus():
    """The header is built on the mission: De-risk, Accelerate, Track (Tesh, 18 Dec 2026). Each menu opens a
       panel that shows the depth behind it; every number is counted from the site's own files."""
    if _MENU_CACHE: return _MENU_CACHE['m']
    try:
        import home_build as _hb
        _cs=[json.load(open(f,encoding='utf-8')) for f in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)),'cases','*.json'))]
        N=_hb.numbers(_cs); srcs=len({x['url'] for c in _cs for x in c.get('sources',[])})
        H=os.path.dirname(os.path.abspath(__file__))
        rep=len(json.load(open(os.path.join(H,'reports.json'),encoding='utf-8'))['reports']); ev=len(json.load(open(os.path.join(H,'evidence.json'),encoding='utf-8'))['evidence'])
        calls=json.load(open(os.path.join(H,'watch','calls.json'),encoding='utf-8')); calls=len(calls['calls'] if isinstance(calls,dict) else calls)
    except Exception:
        N=dict(n=0,nroutes=0,written=0,plants=0); srcs=rep=ev=calls=0
    num=lambda n,t: f'{n} {t}' if n else t
    m=[('derisk','De-risk','Know what changes at scale <em>before</em> it costs a plant.',
        'Evidence, calculations and tests from real scale-ups, turned into a verdict on your project.',
        [('/ask/','Decision engine','Get a briefing','Your project in: a verdict, a pre-mortem and partners for next steps.'),
         ('/routes/',num(N['nroutes'],'routes'),'Process routes',f"Compared route by route across {N['written']} processes."),
         ('/cases/',num(N['n'],'scale-ups'),'Case library',f'Coded by gate, outcome and failure, from {srcs} dated sources.'),
         ('/calc/','Calculators','Scale-up numbers','Start-up odds, ramp-up, cost growth and reaction heat.'),
         ('/scope/','Gate checks','What to deliver at each gate','By seat: founder, engineer, scientist, investor, board.'),
         ('/evidence/',num(rep+ev,'reports and studies'),'Evidence',f'{rep} government audit and safety reports, {ev} outside studies.')],
        ('/ask/','Get a briefing')),
       ('accel','Accelerate','Bring in the partner who has <em>done it before.</em>',
        'Manufacturers, tollers, R&amp;D houses and labs, matched by process step and scale. They choose to hear from you; you choose whom to meet.',
        [('/makers/capabilities/','By process step','Contract manufacturers and tollers','Trial runs and production on real equipment.'),
         ('/makers/capabilities/process-development/','Develop and prove','R&amp;D and process development houses','Take a step from bench to pilot.'),
         ('/makers/capabilities/analytical-qc/','Methods and testing','Analytical labs','Impurities, characterisation, stability.'),
         ('/makers/capabilities/?q=pilot','Scale-up facilities','Pilot plants','Run a unit operation at scale.'),
         ('/makers/','Open slots','Capacity board','Equipment free in the coming months.'),
         ('','Coming','Suppliers and services','Equipment, engineering, software, QA.')],
        ('/makers/#new','Send a brief')),
       ('track','Track','See what <em>moves</em> in your field.','First-of-a-kind plants and the money behind them, updated every week.',
        [('/watch/',num(N['plants'],'plants'),'Plant watch','First-of-a-kind plants by status, coded to gates.'),
         ('/funding/',num(calls,'open calls'),'Funding calls','Grants and competitions by sector and stage.'),
         ('/me/','Signed in','Your project file','Saved briefings, briefs and the plants you follow.')],None)]
    _MENU_CACHE['m']=m; return m
def nav_html(cur):
    out=[]
    for k,lab,h,lede,items,cta in menus():
        grid=''.join((f'<a class="mxc" href="{u}">' if u else '<span class="mxc soon">')+f'<i>{i}</i><b>{b}</b><span>{t}</span>'+('</a>' if u else '</span>') for u,i,b,t in items)
        c=(f'<a class="mxcta{" mxcta-b" if k=="accel" else ""}" href="{cta[0]}">{cta[1]} <span aria-hidden="true">&rarr;</span></a>' if cta else '')
        out.append(f'<div class="mxi"><button type="button" class="mxb" aria-expanded="false" aria-controls="mx-{k}"'+(' aria-current="page"' if cur==k else '')+f'>{lab}</button>'
                   f'<div class="mxp" id="mx-{k}" hidden><div class="mxin"><div class="mxh"><p class="mxh2">{h}</p><p class="mxl">{lede}</p>{c}</div><div class="mxg">{grid}</div></div></div></div>')
    return ''.join(out)
def nav_cur(path):
    if path=='/': return '/'
    for pre,item in NAV_OF:
        if path.startswith(pre): return item
    return None

def _slug(t):
    import re as _re
    return _re.sub(r'[^a-z0-9]+','-',html.unescape(_re.sub(r'<[^>]+>','',t)).lower()).strip('-')[:60] or 's'
def contents_rail(body):
    """Long prose sections get a contents list down the left, so the side space does a job and the reader
    can see where they are (Tesh, 2026-12-16). Lists of eight or more items run in two columns on wide screens.
    Built here so every page that goes through page() gets it, with no change to the page builders."""
    import re as _re
    def one(m):
        attrs, inner = m.group(1), m.group(2)
        hs = list(_re.finditer(r'<h2([^>]*)>(.*?)</h2>', inner, _re.S))
        if len(hs) < 4 or len(inner) < 4000: return m.group(0)
        items, seen = [], set()
        def addid(h):
            a, t = h.group(1), h.group(2)
            mid = _re.search(r'id="([^"]+)"', a)
            i = mid.group(1) if mid else _slug(t)
            while i in seen: i += '-2'
            seen.add(i); items.append((i, _re.sub(r'<[^>]+>', '', t)))
            return h.group(0) if mid else f'<h2 id="{i}"{a}>{t}</h2>'
        inner = _re.sub(r'<h2([^>]*)>(.*?)</h2>', addid, inner, flags=_re.S)
        inner = _re.sub(r'<ul>((?:(?!</ul>).)*?)</ul>', lambda u: (f'<ul class="long">{u.group(1)}</ul>' if u.group(1).count('<li') >= 8 else u.group(0)), inner, flags=_re.S)
        nav = ''.join(f'<li><a href="#{i}">{t}</a></li>' for i, t in items)
        return (f'<section{attrs}><div class="wrap prl"><nav class="prl-nav" aria-label="On this page"><p class="prl-h">On this page</p><ol>{nav}</ol></nav>'
                f'<div class="prose">{inner}</div></div></section>')
    return _re.sub(r'<section([^>]*)><div class="wrap prose">(.*?)</div></section>', one, body, flags=_re.S)

def page(path,title,desc,body,cur=None,head='',tail='',bodycls='',ld=None):
    cur=nav_cur(path) or cur
    body=contents_rail(body)
    # Only case and route pages end in a band: there a briefing and a brief to a partner genuinely fit (Tesh, 18 Dec 2026).
    if ASK and ((path.startswith('/cases/') and path.count('/')==3 and path not in ('/cases/method/','/cases/match/','/cases/public-funding/')) or (path.startswith('/routes/') and path!='/routes/' and path.count('/')==3)): body+=nextstep(path)
    # Page and section titles read on one line: a <br> inside a heading becomes a space.
    import re as _hre; body=_hre.sub(r'<(h1|h2 class="big[^"]*")([^>]*)>(.*?)</(h1|h2)>',lambda m:m.group(0).replace('<br>',' '),body,flags=_hre.S)
    # Contract manufacturers is the one item marked out in the menu (Tesh, 17 Dec 2026): it is where the site earns.
    nav=nav_html(cur)
    doors=''.join(f'<a class="{c}" href="{h}"'+(' aria-current="page"' if h==cur else '')+f'>{t}</a>' for h,t,c in NAV_DOORS)
    full=title if (title.startswith(BRAND) or title.endswith(BRAND)) else f'{title} | {BRAND}'
    url=SITE+path
    doc=f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(full)}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website"><meta property="og:url" content="{url}">
<meta property="og:title" content="{html.escape(full)}"><meta property="og:description" content="{html.escape(desc)}">
<meta property="og:image" content="{SITE}/assets/img/og.jpg"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#FBFAF7">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/anton.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/grotesk-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/unbounded-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/geist-var.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/assets/css/site.css?v=60">{head}{'' if path=='/404.html' else ld_json(path,full,desc,ld)}
</head>
<body{f' class="{bodycls}"' if bodycls else ''}>
<a class="skip" href="#main">Skip to content</a>
<header class="hd"><div class="wrap">
<a class="logo lg" href="/" aria-label="First Tonne, home"><span class="vh">First Tonne</span><span class="lg-y" aria-hidden="true">your</span><span class="lgw">{ftw("first")} <span class="rot lrot" data-words="tonne|wafer|dose|gigawatt-hour"><b>{ftw("tonne")}</b></span></span></a>
<button class="menu" aria-expanded="false" aria-controls="nav">MENU</button>
<nav class="nav" id="nav" aria-label="Main">{nav}<span class="navdoors">{doors}</span></nav>
<div class="hdr">{doors}</div>
</div></header>
<main id="main">
{body}
</main>
{betastrip()}<footer class="ft"><div class="wrap">
<div class="g">
<div><a class="logo lg lg-st" href="/" aria-label="First Tonne, home"><span class="vh">First Tonne</span>{ftw("first\ntonne")}</a><p class="mt40" style="max-width:40ch">De-risk and accelerate your scale-up. Where new technologies find who can make them at scale, and learn what it takes. Free for the people building.</p></div>
<div><h4>De-risk</h4><ul>{'<li><a href="/ask/">Get a briefing</a></li>' if ASK else ''}<li><a href="/routes/">Process routes</a></li><li><a href="/cases/">Case library</a></li><li><a href="/calc/">Calculators</a></li><li><a href="/scope/">Gate checks</a></li><li><a href="/evidence/">Evidence</a></li></ul></div>
<div><h4>Accelerate</h4><ul><li><a href="/makers/capabilities/">Find a partner</a></li><li><a href="/makers/#new">Send a brief</a></li><li><a href="/makers/">Capacity board</a></li><li><a href="/makers/for-manufacturers/">List your firm</a></li><li><a href="/jobs/">Scale-up jobs</a></li></ul><h4 class="ft-h2">Track</h4><ul><li><a href="/watch/">Plant watch</a></li><li><a href="/funding/">Funding calls</a></li><li><a href="/me/">Your project file</a></li></ul></div>
<div><h4>First Tonne</h4><ul><li><a href="/about/">About</a></li><li><a href="/library/">The books</a></li><li><a href="/read/">Read free online</a></li><li><a href="/reference/">Method and sources</a></li>{f'<li><a href="{CFG["linkedin"]}" rel="noopener">LinkedIn</a></li>' if CFG['linkedin'] else ''}{f'<li><a href="mailto:{CFG["contact_email"]}">Email</a></li>' if CFG['contact_email'] else ''}<li><a href="/privacy/">Privacy</a></li><li><a href="/terms/">Terms</a></li></ul></div>
</div>
<div class="base"><span>&copy; 2026 First Tonne &middot; Updated <time datetime="{UPDATED}">{nice_date(UPDATED)}</time></span><span>From the lab to the first tonne</span></div>
</div></footer>
<script>(function(){{var b=document.querySelector('.menu'),n=document.getElementById('nav');b.addEventListener('click',function(){{var o=n.classList.toggle('open');b.setAttribute('aria-expanded',o)}});
var mb=[].slice.call(n.querySelectorAll('.mxb')),shut=function(x){{mb.forEach(function(y){{if(y!==x){{y.setAttribute('aria-expanded','false');document.getElementById(y.getAttribute('aria-controls')).hidden=true}}}})}};
mb.forEach(function(x){{x.addEventListener('click',function(e){{e.stopPropagation();var o=x.getAttribute('aria-expanded')!=='true';shut(x);x.setAttribute('aria-expanded',o);document.getElementById(x.getAttribute('aria-controls')).hidden=!o}})}});
document.addEventListener('click',function(e){{if(!n.contains(e.target))shut(null)}});document.addEventListener('keydown',function(e){{if(e.key==='Escape')shut(null)}});
var f=document.querySelector('.ftnote');if(f){{
f.addEventListener('submit',function(e){{e.preventDefault();var t=document.getElementById('ftnote-t');
if(!t.value.trim())return;var u=f.dataset.api.replace(/\/ask$/,'')+'/note';
var send=function(k,v){{if(v.trim())fetch(u,{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{note:v,kind:k,page:location.pathname}})}}).catch(function(){{}})}};
send('site',t.value);
f.querySelectorAll('textarea,label.ftl,button').forEach(function(x){{x.hidden=true}});f.querySelector('.ftnote-ok').hidden=false}})}}}})();</script><script src="/assets/js/motion.js?v=9" defer></script><script src="/assets/js/fb.js?v=1" defer></script>{tail}{dock(path)}
</body>
</html>
'''
    if path.endswith('/'):
        d=OUT+path; os.makedirs(d,exist_ok=True); f=os.path.join(d,'index.html')
    else: f=OUT+path
    open(f,'w').write(doc)

def buy(url,label,primary=True):
    cls='btn' if primary else 'btn ghost'
    if url: return f'<a class="{cls}" href="{url}" rel="noopener">{label}</a>'
    return ''
def buyblock(extra=''):
    b=buy(CFG['amazon_print'],'Paperback on Amazon')+buy(CFG['amazon_kindle'],'Kindle',False)
    if b: return f'<div class="ctas">{b}<a class="btn ghost" href="/read/">Read it free online</a>{extra}</div><p class="small mute" style="margin-top:14px">Out now in paperback and Kindle.</p>'
    return f'<div class="ctas"><a class="btn" href="/read/">Read it free online</a>{extra}</div><p class="small mute" style="margin-top:14px">Paperback and Kindle editions on Amazon from {CFG["launch"]}.</p>'

COVER='<picture><source type="image/webp" srcset="/assets/img/cover-480.webp 480w, /assets/img/cover-800.webp 800w" sizes="(max-width:860px) 280px, 360px"><img class="cover{cls}" src="/assets/img/cover-800.jpg" width="800" height="1200" alt="Cover of First of a Kind: Scaling Deep Tech from Pilot Plant to Profit, by Teshiele Devprasad"{lazy}></picture>'
def cover(flat=False,lazy=False): return COVER.format(cls=' flat' if flat else '',lazy=' loading="lazy"' if lazy else '')

GATES=[('A','Lab to next scale','Is there a spec a customer has seen, a first cost model, and an honest list of what changes with scale?'),
('B','Pilot to demonstration','Did the pilot run long enough, with recycles closed, to show what builds up? Has a customer tested the material?'),
('C','Final investment decision','Is the estimate good enough, the ramp-up funded in its slow case, and the kill criteria written down?'),
('D','Commissioning to steady operation','Did the people who run the plant test the procedures? Is downtime tracked weekly, by cause?'),
('E','First plant to second plant','Does the first plant know its real uptime and cost, and is the learning in documents rather than heads?')]
def gates_list():
    return '<ol class="gates">'+''.join(f'<li id="gate-{l.lower()}"><span class="l">{l}</span><h3>{t}</h3><p>{q}</p></li>' for l,t,q in GATES)+'</ol>'

WHO=[('Investors','Telling a hard problem from a hopeless one, before the bridge round asks for you.'),
('Founders, CEOs and CTOs','Making technical bets with commercial consequences, and explaining them to a board.'),
('Engineers','Building what nobody has built before, on a schedule written by someone who never has.'),
('Scientists','Making it work in the first place, then keeping it working at forty times the scale.')]
def who():
    return '<div class="g4 mt40">'+''.join(f'<div class="who"><h3>{a}</h3><p>{b}</p></div>' for a,b in WHO)+'</div>'

SCPDF='/assets/five-gates-scorecard.pdf'
def optin(heading='Get the Five Gates scorecard',sub='One page. Fifteen questions. Score your own project at every gate from lab to second plant, in about ten minutes.'):
    nl=(f'<p class="fine">Want the monthly letter too? <a href="{CFG["newsletter_url"]}" rel="noopener">{CFG["newsletter_name"]}</a> collects each month&rsquo;s posts, one deeper note and one reader question.</p>' if CFG['newsletter_url'] else '')
    return f'''<div class="optin"><p class="kick">Free download</p><h2>{heading}</h2><p>{sub}</p>
<div class="ctas" style="margin-top:22px"><a class="btn" href="{SCPDF}" download>Download the PDF</a><a class="btn ghost" href="/scorecard/#questions">Use it on this site</a></div>
<p class="fine">Print it and use it in your next gate review.</p>{nl}</div>'''

SC=[('A','Lab to next scale',[('Has a customer seen a written specification for the product?','Ch 2, 18'),('Is there a first techno-economic analysis, with every lab input marked as a hypothesis?','Ch 4'),('Are the effects that change with scale listed (mixing, heat and mass transfer, solids, impurities), and is hazard screening done?','Ch 5, 8')]),
('B','Pilot to demonstration',[('Did the pilot run long enough, with recycle streams closed, to show what builds up?','Ch 6, 7'),('Are yield, uptime and quality measured rather than estimated, and fed back into the cost model?','Ch 4, 7'),('Has a first customer tested pilot material against their own specification?','Ch 18, 19')]),
('C','Final investment decision',[('Is the capital estimate at least AACE Class 3, with contingency matched to the number of new process steps?','Ch 10'),('Is the ramp-up assumption written down and funded in its slow case?','Ch 10, 15'),('Are kill criteria written down and agreed before the money is committed?','Ch 23')]),
('D','Commissioning to steady operation',[('Were the operating procedures written for, and tested by, the operators who will use them?','Ch 11, 21'),('Are OEE, yield by step and the top causes of downtime tracked every week?','Ch 11'),('Is customer qualification planned step by step, on the customer&rsquo;s own timeline?','Ch 19')]),
('E','First plant to second plant',[('Has the first plant run at design rate long enough to know its real uptime and cost?','Ch 11, 15'),('Are the changes for plant two listed, each with its risk, and is the design mostly frozen?','Ch 15, 24'),('Is the learning from plant one in documents and data, not just in people&rsquo;s heads?','Ch 9, 13, 21')])]
SCORING='Score each question 0 (no), 1 (partly, or promised) or 2 (yes, with evidence you could show a sceptic). Each gate is out of 6. A gate passes at 6. At 4 or 5 it can pass only with named conditions: who closes each gap, by when, and what waiting costs. At 3 or less you are not at that gate yet. Your real gate is the first one that scores under 6.'
def scorecard_html():
    rows=''
    for l,name,qs in SC:
        q=''.join(f'<li><span class="q">{x}</span><span class="ch">{c}</span><span class="box" aria-hidden="true">0 &nbsp; 1 &nbsp; 2</span></li>' for x,c in qs)
        rows+=f'<div class="scg"><div class="scg-h"><span class="l">{l}</span><h3>Gate {l}. {name}</h3><span class="tot">&nbsp;&nbsp;/ 6</span></div><ol>{q}</ol></div>'
    return rows

STAGES=['Lab','Pilot','Demo','First plant: build','First plant: run','Plant two']
TRL=['TRL 3&ndash;4','TRL 5&ndash;6','TRL 7','TRL 8','TRL 9','']
def diagram():
    W,x0,dx,y=1100,70,192,150
    xs=[x0+i*dx for i in range(6)]
    g=[]
    g.append(f'<rect x="{xs[0]+40}" y="38" width="{xs[4]-xs[0]-10}" height="58" rx="2" fill="var(--valley)"/>')
    g.append(f'<text x="{(xs[0]+xs[4])/2+15}" y="62" text-anchor="middle" class="dv">THE VALLEY: TOO EXPENSIVE FOR GRANTS, TOO SLOW FOR VENTURE, TOO UNPROVEN FOR BANKS</text>')
    g.append(f'<text x="{(xs[0]+xs[4])/2+15}" y="84" text-anchor="middle" class="dm">roughly readiness levels 4 to 9</text>')
    g.append(f'<line x1="{xs[0]}" y1="{y}" x2="{xs[-1]}" y2="{y}" class="dl"/>')
    for i,x in enumerate(xs):
        g.append(f'<circle cx="{x}" cy="{y}" r="9" class="dn"/>')
        g.append(f'<text x="{x}" y="{y+44}" text-anchor="middle" class="ds">{STAGES[i]}</text>')
        if TRL[i]: g.append(f'<text x="{x}" y="{y+66}" text-anchor="middle" class="dm">{TRL[i]}</text>')
    for i,(l,_,_) in enumerate(GATES):
        gx=(xs[i]+xs[i+1])/2
        g.append(f'<a href="#gate-{l.lower()}" aria-label="Gate {l}"><circle cx="{gx}" cy="{y}" r="19" class="dg"/><text x="{gx}" y="{y+6}" text-anchor="middle" class="dgl">{l}</text></a>')
    h=''.join(g)
    v=[]
    for i in range(6):
        yy=30+i*96
        v.append(f'<circle cx="40" cy="{yy}" r="8" class="dn"/><text x="66" y="{yy+6}" class="ds">{STAGES[i]}</text>')
        if TRL[i]: v.append(f'<text x="330" y="{yy+6}" text-anchor="end" class="dm">{TRL[i]}</text>')
        if i<5:
            gy=yy+48; l=GATES[i][0]
            v.append(f'<a href="#gate-{l.lower()}"><circle cx="40" cy="{gy}" r="18" class="dg"/><text x="40" y="{gy+6}" text-anchor="middle" class="dgl">{l}</text><text x="70" y="{gy+5}" class="dm">Gate {l}: {GATES[i][1].lower()}</text></a>')
    vv=f'<line x1="40" y1="30" x2="40" y2="510" class="dl"/>'+''.join(v)
    return (f'<figure class="dia" role="img" aria-label="Tesh’s Five Gates: Lab, gate A, Pilot, gate B, Demo, gate C, first plant build, gate D, first plant running, gate E, plant two. The valley spans roughly readiness levels 4 to 9.">'
            f'<svg class="dia-h" viewBox="0 0 {W} 240" aria-hidden="true">{h}</svg>'
            f'<svg class="dia-v" viewBox="0 0 340 540" aria-hidden="true">{vv}</svg></figure>')

PARTS=[('I','The scale-up problem',['Why good science dies','A shared map: readiness levels and gates','AI changes the economics of learning']),
('II','From bench to pilot',['Choosing what to scale','Process development and scale-up science','Designing experiments at speed','The pilot plant','Process safety is a product feature','Intellectual property and know-how']),
('III','From pilot to first of a kind',['The first-of-a-kind plant','Manufacturing and operations','Supply chain and critical inputs','Data infrastructure for scale']),
('IV','Money',['Funding the journey stage by stage','Financing FOAK and beyond','Diligence for deep tech']),
('V','Market',['Business models for hard tech','First customers and go-to-market','Quality and customer qualification','Regulation, standards and certification']),
('VI','People and leadership',['Building the scale-up team','Partnering with corporates, universities and governments','Leading through the valley','The next decade of scale-up'])]
def parts():
    out=[];n=1
    for r,name,chs in PARTS:
        li=''
        for c in chs: li+=f'<li><span>{n:02d}</span>{c}</li>'; n+=1
        out.append(f'<div><span class="pn">Part {r}</span><h3>{name}</h3><ol>{li}</ol></div>')
    return '<div class="parts">'+''.join(out)+'</div>'

BOOK_FAQ=[
('What is the &ldquo;valley of death&rdquo; in deep tech?','The stretch between research money and commercial money: roughly technology readiness levels (TRL) 4 to 7, where a technology works in the lab but hasn&rsquo;t yet worked at a scale anyone would buy from. It is too expensive for grants, too slow for most venture funds and too unproven for lenders. Its far edge is usually the first-of-a-kind plant. The valley isn&rsquo;t a gap in science; it&rsquo;s a gap in who will pay for the next piece of learning. (<a href="/read/01-why-good-science-dies/">Chapter 1</a>)'),
('What is a first-of-a-kind (FOAK) plant?','The first plant built on a new technology at commercial scale, and the first one expected to earn its keep. It is where the valley of death usually ends, and where most of the money, time and risk in deep tech pile up. (<a href="/read/10-the-first-of-a-kind-plant/">Chapter 10</a>)'),
('Why do deep tech scale-ups fail?','Rarely because of bad science. <i>First of a Kind</i> names seven recurring causes: the physics changed with scale (heat removal, mixing, mass transfer); the pilot answered the wrong question; the cost model was optimistic; the money was the wrong shape; the customer wanted consistency, not novelty; lab feedstocks didn&rsquo;t match commercial ones; and nobody handed the know-how over from the scientists to the people running the plant. (<a href="/read/01-why-good-science-dies/">Chapter 1</a>)'),
('How much do first-of-a-kind plants overrun?','A lot, and predictably. RAND&rsquo;s study of 44 pioneer process plants (Merrow, Phillips and Myers, 1981) found the earliest cost estimates averaged about 49% of the final cost, and more than half the plants missed their production goals in the second six months after start-up. Overruns grew with the number of unproven process steps, and plants that handle solids did worst. (<a href="/read/01-why-good-science-dies/">Chapter 1</a>, <a href="/read/10-the-first-of-a-kind-plant/">Chapter 10</a>)'),
('How long does a first-of-a-kind plant take to reach nameplate capacity?','Usually months, sometimes years. The book&rsquo;s illustrative plan for a first plant with a moderate number of new steps reaches 60 to 85% of nameplate in months 10 to 18, and 85% or more only after 18 months. A ramp-up shortfall is the base case, not the bad case, so fund the slow case. (<a href="/read/10-the-first-of-a-kind-plant/">Chapter 10</a>)'),
('Who is <i>First of a Kind</i> for, and is it free?','Deep tech investors, founders, CEOs and CTOs, engineers and scientists working between the first integrated prototype and the first commercial plant (readiness levels 4 to 9). The whole book is free to read online at <a href="/read/">FirstTonne.com/read</a>, with its <a href="/tools/">tools</a>. '+('Paperback and Kindle editions are on Amazon.' if (CFG['amazon_print'] or CFG['amazon_kindle']) else f'Paperback and Kindle editions follow in {CFG["launch"]}.')),
]
GATES_FAQ=[
('What are Tesh’s Five Gates?','Tesh’s Five Gates are five decision points in <i>First of a Kind</i> where a deep tech scale-up must show evidence, not promises, before more money is released: Gate A, lab to next scale; Gate B, pilot to demonstration; Gate C, final investment decision on the first plant; Gate D, commissioning to steady operation; and Gate E, first plant to second plant. Each gate has one question, a written list of the evidence that answers it, and a cap on what it unlocks. (<a href="/read/02-a-shared-map-readiness-levels-and-gates/">Chapter 2</a>)'),
('How do the Five Gates relate to technology readiness levels (TRL)?','A readiness level describes where you are; a gate decides whether to spend the money to go further. Typically Gate A sits at TRL 4 to 5, Gate B at TRL 6, Gate C at TRL 7, Gate D at TRL 8 and Gate E at TRL 9. The gates combine readiness levels with Robert Cooper&rsquo;s Stage-Gate model, and ask for evidence on manufacturing and commercial readiness as well as technology. (<a href="/read/02-a-shared-map-readiness-levels-and-gates/">Chapter 2</a>)'),
('What evidence do you need before the final investment decision on a first plant?','At Gate C: a capital estimate of at least AACE Class 3 (budget-approval quality, typically &minus;20% to +30%), offtake terms, permits, an operating team, a ramp-up plan funded in its slow case, and kill criteria written down and agreed before the money is committed. (<a href="/read/10-the-first-of-a-kind-plant/">Chapter 10</a>)'),
('What class of cost estimate is the number in a pitch deck?','Almost always AACE Class 5: a screening estimate with 0 to 2% of the project defined, and a range as wide as &minus;50% to +100%. That&rsquo;s fine, as long as nobody presents it as a Class 3 budget estimate. For new technology, plan for the top of the range. (<a href="/read/10-the-first-of-a-kind-plant/">Chapter 10</a>)'),
('How do I check which gate my project is really at?','Use the free <a href="/scorecard/">Five Gates scorecard</a>: fifteen questions, three per gate, each pointing to the chapter that explains it. It takes about ten minutes and works as a one-page PDF for a gate review.'),
]
PROMISE='Everything that breaks between the first working prototype and the first plant that pays for itself, and how to see it coming.'

# ================= HOME =================
def photo(cls='ph-a'):
    return f'<img class="{cls}" src="{CFG["photo"]}" width="480" height="480" alt="Teshiele Devprasad">' if CFG['photo'] else ''
# ---- the three-book series: one journey, three books ----
SER_STAGES=[('Lab','TRL 3&ndash;4'),('Pilot','TRL 5&ndash;6'),('Demo','TRL 7'),('First plant','TRL 8&ndash;9'),('Plant two','Repeat')]
# (gate letter, column it sits before)
SER_GATES=[('A',2),('B',3),('C',4),('D',4.5),('E',5)]
SERIES=[
 dict(n='3',verb='Design',key='b3',status='Read free now',href='/read/it-works-in-the-lab/',title='It Works in the Lab',subtitle='Scaling Deep Tech from the Bench Up',sub='Bench to next scale',start=1,end=3,
      who='For scientists and founders',
      line='The choices at the bench that decide whether an invention survives the plant, and how to make them before anyone asks.'),
 dict(n='2',verb='Decide',key='b2',status='Read free now',href='/read/pilot-optional/',title='Pilot Optional',subtitle='Scaling Deep Tech from Lab Straight to Plant',sub='Lab to first plant: skip, shrink or keep the pilot',start=1,end=5,skip=True,
      who='For CTOs and engineers',
      line='When you can go straight from lab to plant, what has to replace the pilot when you do, and when you really can&rsquo;t.'),
 dict(n='1',verb='Build',key='b1',status='Read free now',title='First of a Kind',subtitle='Scaling Deep Tech from Pilot Plant to Profit',sub='Pilot to profit',start=2,end=6,href='/read/',
      who='For investors, CTOs, engineers and scientists',
      line='Everything that breaks between the first working prototype and the first plant that pays for itself, and how to see it coming.'),
 dict(n='4',verb='Brief',key='b4',status='Read free now',href='/read/scaling-sold-separately/',title='Scaling Sold Separately',subtitle='Deep Tech from Bench to Profit, the Short Version',sub='The whole road, the short version',start=1,end=6,
      who='For executives, boards and investors',
      line='What has to be true at each of the five gates, and the questions that catch trouble before the money does.'),
]
SER_DIMS=[
 ('Technology and process','Routes, materials and lab methods that survive scale-up','What a pilot proves that lab data and models can&rsquo;t, and what can stand in for it','Scale-up physics, recycles, impurities, design, commissioning, ramp-up','The questions that test any technical claim, gate by gate'),
 ('Money','A first cost model from the bench, and designing out the expensive steps','The cost and time of a pilot against the risk it actually retires','Capital estimates, contingency, funding the valley, the second plant','What to fund at each gate, and what a slow ramp-up costs'),
 ('Customers and market','A specification a customer will buy against, before the lab locks the product','Samples and qualification when there is no pilot material','Offtake, customer qualification, first sales','Who has signed to buy, and when revenue really starts'),
 ('Risk and safety','Inherently safer choices made at the bench','Which risks a pilot retires, and how else to retire them','Process safety, hazard studies, operating risk','What happens when things fail, asked at every gate'),
 ('People and organisation','Scientists and engineers working together from day one','Who makes the skip call, and on what evidence','Teams, operators, contractors and every handover','Who runs the next scale, and the board&rsquo;s job'),
 ('IP and regulation','Protecting what scales, not just what works','Permits and regulators without a pilot track record','IP strategy, permitting, licensing','What is written down, and who owns it'),
 ('AI and data','Lab data habits that models can use later','Where models and digital twins can stand in for pilot data, and where they can&rsquo;t','An AI lens in every chapter','Where the AI has been tested, and where it hasn&rsquo;t'),
 ('Tesh’s Five Gates','Before and at Gate A','Gate A, and how Gates B and C change without a pilot','All five gates, A to E','All five gates, one chapter each'),
]
def series(intro=True):
    cols=''.join(f'<div class="sr-st" style="grid-column:{i+2}"><b>{s}</b><span>{t}</span></div>' for i,(s,t) in enumerate(SER_STAGES))
    gates=''.join(f'<a class="sr-g" href="/five-gates/#gate-{l.lower()}" style="left:calc({(c-1)/5*100:.2f}% - 13px)" title="Gate {l}" aria-label="Gate {l}">{l}</a>' for l,c in SER_GATES)
    rows=''
    for b in SERIES:
        tag=f'<a class="sr-go" href="{b["href"]}">{b["status"]}</a>' if b.get('href') else f'<span class="sr-tag">{b["status"]}</span>'
        skip='<span class="sr-skip" aria-hidden="true">skip &middot; shrink &middot; keep</span>' if b.get('skip') else ''
        rows+=(f'<div class="sr-row {b["key"]}"><div class="sr-lab"><span class="sr-n">{b["verb"]}</span></div>'
               f'<div class="sr-bar" style="grid-column:{b["start"]+1}/{b["end"]+1}">{skip}<div class="sr-txt"><p class="sr-sub">{b["sub"]}</p><h3>{b["title"]}<b class="sr-ast">*</b></h3><p class="sr-subt">{b["subtitle"]}</p><p class="sr-line">{b["line"]}</p><p class="sr-who">{b["who"]}</p>{tag}</div></div></div>')
    dims=''.join(f'<tr><th scope="row">{d}</th><td>{a}</td><td>{b}</td><td>{c}</td><td>{e}</td></tr>' for d,a,b,c,e in SER_DIMS)
    head=('<div class="g2"><div><p class="kick">The series</p><h2 class="big">Four books.<br><em>One journey.</em></h2></div>'
          '<p class="lede w">Lab to plant, every dimension of it. Read them in any order: each book stands alone, together they cover the whole scale-up of deep tech, from the first bench result to the second plant, and the fourth gives the whole road in short. All four are free to read here.</p></div>') if intro else ''
    return f'''{head if intro else ""}<figure class="series" aria-label="The four-book series mapped onto the scale-up journey from lab to plant two">
<div class="sr-grid"><div class="sr-st sr-corner"><span>Stage</span></div>{cols}
<div class="sr-gates" style="grid-column:2/7"><a class="sr-gl" href="/five-gates/">Tesh’s Five Gates &rarr;</a>{gates}</div>
{rows}</div>
<figcaption class="small mute">The orange asterisk marks the series; each book has its own second colour. Gate letters follow Tesh’s Five Gates from <i>First of a Kind</i>.</figcaption></figure>
<div class="sr-dims"><h3>Every dimension, at every stage</h3><div class="sr-tw"><table><thead><tr><th scope="col">Dimension</th><th scope="col" class="c3">Design<br><span>It Works in the Lab</span></th><th scope="col" class="c2">Decide<br><span>Pilot Optional</span></th><th scope="col" class="c1">Build<br><span>First of a Kind</span></th><th scope="col" class="c4">Brief<br><span>Scaling Sold Separately</span></th></tr></thead><tbody>{dims}</tbody></table></div></div>'''

# ================= BOOK =================
BOOK_FAQ_HTML,BOOK_FAQ_LD=faq(BOOK_FAQ,'Questions about scaling deep tech')
page('/book/','First of a Kind: Scaling Deep Tech from Pilot Plant to Profit',
 'First of a Kind is a field guide to everything that breaks between the first working prototype and the first plant that pays for itself, for investors, CTOs, engineers and scientists.',
f'''<section class="hero"><div class="ast" aria-hidden="true">*</div><div class="wrap g">
<div><p class="kick">The book &middot; A field guide</p>
<h1 class="display">First<br>of a <em>Kind</em></h1>
<p class="lede">Scaling deep tech from pilot plant to profit.</p>
<p class="mute" style="max-width:52ch">There is a moment in every deep tech company when the slide deck and the plant stop agreeing with each other. The deck shows a line going up and to the right. The plant shows a pressure reading nobody can explain, a filter that blocks every six hours and a product that is perfect on Tuesdays. This book is about that gap.</p>
{buyblock()}
<p class="small" style="margin-top:22px">By <a href="/about/">Teshiele Devprasad</a>, Chemical Engineer (MIChemE).</p></div>
<figure class="hcov">{cover()}<figcaption><b>F**K?</b> Read it twice. FOAK is the industry&rsquo;s shorthand for the first-of-a-kind plant: the first one built at commercial scale, and the first one expected to earn its keep.</figcaption></figure>
</div></section>

<section class="alt tight"><div class="wrap"><p class="kick">The promise</p><p class="promise">{PROMISE}</p></div></section>

<section><div class="wrap"><div class="g2"><div><p class="kick">What it covers</p><h2 class="big">Readiness levels<br><em>4 to 9.</em></h2></div>
<p class="lede w">There are good books on starting a company from a lab, and good books on running large capital projects. This one lives in between: from the first integrated prototype to the first commercial plant, and the decision to build the second.</p></div>
{parts()}</div></section>


<section class="alt"><div class="wrap"><p class="kick">How every chapter works</p><h2 class="big">Built to be <em>used,</em><br>not just read.</h2>
<div class="g3 mt40">
<div class="card"><span class="n">01</span><h3>Field notes</h3><p class="mute">Composite stories built from patterns that recur across many published scale-ups, plus real, cited public cases.</p></div>
<div class="card"><span class="n">02</span><h3>What nobody tells you</h3><p class="mute">The things practitioners learn the expensive way, written down so you don&rsquo;t have to.</p></div>
<div class="card"><span class="n">03</span><h3>Counterpoint</h3><p class="mute">The strongest argument against the chapter's own advice, taken seriously.</p></div>
<div class="card"><span class="n">04</span><h3>AI lens</h3><p class="mute">Where AI genuinely speeds up learning at that stage, and where physics still sets the pace.</p></div>
<div class="card"><span class="n">05</span><h3>Stakeholder box</h3><p class="mute">What the investor, the CTO, the engineer and the scientist should each take away.</p></div>
<div class="card"><span class="n">06</span><h3>Gate checklist</h3><p class="mute">Boxes ticked with evidence, not promises. Rolled up into a master Toolkit at the back.</p></div>
</div></div></section>


<section class="alt"><div class="wrap g2">
<div><p class="kick">In the Toolkit</p><h2>Lift these straight into your next board paper.</h2>
<ul class="ticks mt40"><li>Techno-economic analysis starter template</li><li>Master readiness gates, A to E</li><li>Diligence quick list: the twelve questions that matter most</li><li>AI tool map by stage</li><li>Decision paper with kill criteria</li></ul>
<p class="mute small">Plus a glossary and a case appendix of public scale-up stories, cited throughout.</p></div>
<div>{optin('Start with the free scorecard','The Five Gates from the Toolkit, as a one-page scorecard. Score your own project in about ten minutes.')}</div>
</div></section>
<section><div class="wrap">{BOOK_FAQ_HTML}</div></section>
<section class="tight alt"><div class="wrap g2" style="align-items:center">
<div><p class="kick">About the author</p><h2>Teshiele Devprasad</h2></div>
<div><p class="mute">{BIO_SHORT} The book draws on that experience and on published, cited cases. It names no employer and tells no confidential stories: the field notes are labelled composites.</p><a href="/about/">More about the author</a></div>
</div></section>
''',cur='/book/',ld=[BOOK_FAQ_LD])

# ================= SCORECARD =================
page('/scorecard/',"Tesh’s Five Gates scorecard, free",
 'A free one-page scorecard: fifteen questions to score your deep tech project at each of the five gates from lab to second plant.',
f'''<section class="hero"><div class="wrap g2" style="align-items:start">
<div><p class="kick">One page &middot; Ten minutes</p>
<h1 class="display" style="font-size:clamp(52px,8vw,104px)">Score your<br><em>scale-up.</em></h1>
<p class="lede">Fifteen questions that tell you which gate your project is really at.</p>
<ul class="ticks mt40">
<li>Three questions per gate, A to E, from lab to second plant</li>
<li>Works for a founder checking their homework, or an investor checking someone else&rsquo;s</li>
<li>Each question points to the chapter that explains it, free to <a href="/read/">read online</a></li></ul></div>
<div>{optin()}</div>
</div></section>
<section class="alt" id="questions"><div class="wrap"><p class="kick">The scorecard</p><h2 class="big">Fifteen <em>questions.</em></h2>
<p class="lede w">{SCORING}</p>
<div class="sc mt40">{scorecard_html()}</div>
<div class="ctas"><a class="btn" href="{SCPDF}" download>Download the printable PDF</a><a class="btn ghost" href="/read/gates/">Every gate check in full</a></div>
</div></section>
''')

# ================= TOOLS =================
T='/assets/tools/first-of-a-kind_'
TOOLS=[
 ('01','Tesh’s Five Gates scorecard','Before a gate review, a funding round or a board meeting: fifteen questions that tell you which gate your project is really at.',
  [('PDF, one page',SCPDF),('Use it on this site','/scorecard/#questions')],[('Toolkit, Tool 2','/read/toolkit/#tool-2'),('Chapter 2','/read/02-a-shared-map-readiness-levels-and-gates/')]),
 ('02','TEA starter template','Whenever someone asks what the product will cost to make. A working spreadsheet: optimistic, base and conservative cases, cost per tonne at steady state and in year 1 of ramp-up.',
  [('Spreadsheet (Excel)',T+'tea-starter-template.xlsx'),('PDF guide',T+'tea-starter-template.pdf')],[('Toolkit, Tool 1','/read/toolkit/#tool-1'),('Chapter 4','/read/04-choosing-what-to-scale/')]),
 ('03','Gate checklists','At every handover from lab to second plant. The five master gates, then all 24 chapter checklists, with boxes to tick against evidence, not promises.',
  [('PDF, 8 pages',T+'gate-checklists.pdf')],[('Toolkit, Tool 2','/read/toolkit/#tool-2'),('Every gate check','/read/gates/')]),
 ('04','Diligence quick list','Before you invest, join a board or sign a partnership, or to check your own homework. Twelve questions that separate a scale-up story from a scale-up plan.',
  [('PDF, one page',T+'diligence-quick-list.pdf')],[('Toolkit, Tool 3','/read/toolkit/#tool-3'),('Chapter 16','/read/16-diligence-for-deep-tech/')]),
 ('05','Decision paper with kill criteria','Before every major commitment: a plant phase, a funding round, a partnership. One page that writes down what has to be true, and when you would stop.',
  [('Word, editable',T+'decision-paper.docx'),('PDF, one page',T+'decision-paper.pdf')],[('Toolkit, Tool 5','/read/toolkit/#tool-5'),('Chapter 23','/read/23-leading-through-the-valley/')]),
 ('06','AI tool map by stage','When someone pitches AI for your scale-up. Where AI genuinely speeds up learning at each stage, where it misleads, and the data you need first.',
  [('PDF, one page',T+'ai-tool-map.pdf')],[('Toolkit, Tool 4','/read/toolkit/#tool-4'),('Chapter 3','/read/03-ai-changes-the-economics-of-learning/')]),
]
def toolcard(n,title,when,dls,reads):
    d=''.join(f'<a class="btn{"" if i==0 else " ghost"}" href="{u}"{"" if u.startswith("/scorecard") else " download"}>{l}</a>' for i,(l,u) in enumerate(dls))
    r=' &middot; '.join(f'<a href="{u}">{l}</a>' for l,u in reads)
    return f'<div class="card tool" id="tool-{n}"><span class="rc-n">Tool {n}</span><h3>{title}</h3><p class="mute">{when}</p><div class="ctas">{d}</div><p class="small mute mb0">In the book: {r}</p></div>'
page('/tools/','Free tools for deep tech scale-up',
 'Free, downloadable tools from First of a Kind: the Five Gates scorecard, a TEA spreadsheet, gate checklists, a diligence list, a decision paper with kill criteria and an AI tool map.',
f"""<section class="hero" style="padding-bottom:40px"><div class="wrap">
<p class="kick">Checks, calculators and the toolkit</p>
<h1 class="display" style="font-size:clamp(52px,8vw,104px)">The <em>tools.</em></h1>
<p class="lede w">Three checks that run in your browser, and the book&rsquo;s toolkit to download.</p>
</div></section>
<section class="tight" style="padding-top:8px"><div class="wrap"><p class="kick">Run in your browser</p><h2 class="mb0">Three checks, <em>nothing sent anywhere.</em></h2>
<div class="tgo mt40">
<a class="tgo-c" href="/calc/"><span class="rc-n">Calculators</span><b>Put a number on it</b><span class="rc-t">Check a first-plant estimate against the RAND pioneer plant studies, or run a learning curve, unit economics, scale ratios or reaction heat. The working is shown.</span><span class="door-go">Open the calculators &rarr;</span></a>
<a class="tgo-c" href="/estimate/"><span class="rc-n">Cost and schedule</span><b>Score an estimate</b><span class="rc-t">Thirteen checks from the US GAO cost and schedule guides, with the contingency ranges the US DOE&rsquo;s laboratory publishes for each stage of proof.</span><span class="door-go">Score your estimate &rarr;</span></a>
<a class="tgo-c" href="/review/"><span class="rc-n">Decks, plans, TEAs</span><b>Red-team a document</b><span class="rc-t">Get the questions a sceptical engineer would ask, against the case library and the public record. Read in your browser, never stored.</span><span class="door-go">Review a document &rarr;</span></a>
</div>
<p class="small mute ev-foot">Also here: <a href="/five-gates/">Tesh&rsquo;s Five Gates</a> &middot; <a href="/scorecard/">the scorecard</a> &middot; <a href="/field-guide/">the free Field Guide</a>. The libraries of cases, routes and answers are under <a href="/evidence/">Evidence</a>.</p></div></section>
<section class="alt tight"><div class="wrap"><p class="kick">Download</p><h2>The book&rsquo;s <em>toolkit.</em></h2>
<div class="g2 tools">{''.join(toolcard(*t) for t in TOOLS)}</div></div></section>
""",cur='/tools/')

# ================= FIVE GATES =================
if CFG['video_youtube_id']:
    vid=f'<iframe src="https://www.youtube-nocookie.com/embed/{CFG["video_youtube_id"]}?rel=0&modestbranding=1" title="The Five Gates video" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>'
elif CFG['video_vimeo_id']:
    vid=f'<iframe src="https://player.vimeo.com/video/{CFG["video_vimeo_id"]}?dnt=1&title=0&byline=0&portrait=0" title="The Five Gates video" allow="fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>'
elif CFG['video_mp4']:
    vid=f'<video controls preload="metadata" playsinline style="position:absolute;inset:0;width:100%;height:100%"><source src="{CFG["video_mp4"]}" type="video/mp4"></video>'
else:
    vid=''
chaps=[('00:00','Who this is for, and the one question to ask of your own technology'),('Gate A','Lab to next scale'),('Gate B','Pilot to demonstration'),('Gate C','Final investment decision on the first plant'),('Gate D','Commissioning to steady operation'),('Gate E','First plant to second plant'),('Wrap-up','Scoring your project, and where to go next')]
hasvid=bool(vid)
GATES_FAQ_HTML,GATES_FAQ_LD=faq(GATES_FAQ,'Questions about Tesh’s Five Gates')
page('/five-gates/',"Tesh’s Five Gates",
 'The five gates where deep tech scale-up projects get waved through, from lab to second plant, with a free scorecard to grade your own project.',
f'''<section class="hero" style="padding-bottom:60px"><div class="wrap">
<p class="kick">{'Free video &middot; About 20 minutes' if hasvid else 'The framework from First of a Kind'}</p>
<h1 class="display" style="font-size:clamp(52px,8vw,110px)">Tesh’s Five <em>Gates</em></h1>
<p class="lede w">Five handovers from lab to second plant, where projects get waved through on a promise.</p>
{(f'<div class="video mt40">{vid}</div><ul class="chap">'+''.join(f'<li><code>{a}</code>{b}</li>' for a,b in chaps)+'</ul>') if hasvid else diagram()+'<p class="small mute">A 20-minute video walk-through, with one public case at each gate, is being recorded and will appear on this page.</p>'}
</div></section>
<section class="alt"><div class="wrap"><p class="kick">Tesh’s Five Gates</p>{gates_list()}</div></section>
<section><div class="wrap"><p class="kick">Use it on your own project</p><h2 class="big">Don&rsquo;t just read. <em>Score.</em></h2></div><div class="wrap g2 mt24">
<div><p class="mute">The scorecard puts three questions on each gate. Answer them for your own project and you&rsquo;ll know which gate you&rsquo;re really at.</p>
<p class="mute">The evidence behind each gate is in <a href="/read/gates/">the book&rsquo;s gate checks</a>, free to read online.</p></div>
<div>{optin()}</div></div></section>
<section class="alt"><div class="wrap">{GATES_FAQ_HTML}</div></section>
''',cur='/five-gates/',ld=[GATES_FAQ_LD])

# ================= COURSE =================
mods=[('0','Orientation','How scale-up dies, the shared map of readiness levels and gates, and how to use AI without fooling yourself.'),
('1','From bench to pilot','Choosing what to scale, scale-up science, experiments at speed, the pilot plant, process safety and know-how.'),
('2','From pilot to first of a kind','The FOAK plant, operations, supply chain and the data infrastructure that makes plant two cheaper.'),
('3','Money','Funding each stage, financing the first plant, and diligence from both sides of the table.'),
('4','Market','Business models, first customers, customer qualification, and regulation and standards.'),
('5','People and leadership','The scale-up team, partnering, and leading through the valley.'),
('6','Capstone','A decision paper with kill criteria for your own project, ready for your board.')]
page('/course/','The First of a Kind course (in development)',
 'A self-paced course based on First of a Kind is in development. Until it is ready, the whole book is free to read online.',
f'''<section class="hero"><div class="wrap g">
<div><p class="kick">Self-paced course &middot; In development</p>
<h1 class="display" style="font-size:clamp(52px,8vw,110px)">Run the gates on <em>your own</em> project.</h1>
<p class="lede">A self-paced course based on the book is being built: short lessons, a one-page field card for each, and a gate workshop per module where you score your own technology.</p>
<p class="mute">It isn&rsquo;t ready yet, and there&rsquo;s nothing to buy. Until it is, everything the course will teach is in the book, free to read online.</p>
<div class="ctas"><a class="btn" href="/read/">Read the book free online</a><a class="btn ghost" href="/scorecard/">Take the free scorecard</a></div></div>
<div>{cover()}</div></div></section>
<section class="alt"><div class="wrap"><p class="kick">The planned outline</p><h2 class="big">Seven modules.<br><em>One decision paper.</em></h2>
<ol class="gates">{''.join(f'<li><span class="l">{a}</span><h3>{b}</h3><p>{c}</p></li>' for a,b,c in mods)}</ol></div></section>
''',cur='/course/')


# ================= FIELD GUIDE =================
import datetime
START=datetime.date(2027,1,4)  # Monday of week 1
DAYOFF={'Tue':1,'Thu':3}; DAYJOB={'Tue':'The story','Thu':'The tool'}
posts={}
for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'field-guide.txt'),encoding='utf-8'):
    line=line.strip()
    if not line or line.startswith('#'): continue
    wk,day,title,url=[x.strip() for x in (line.split('|')+['',''])[:4]]
    posts.setdefault(int(wk),[]).append((day,title,url))
def wkch(w):
    if w==1: return 'launch'
    if w==27: return 'half'
    if 2<=w<=19: return (w-2)//2+1
    if 21<=w<=26: return (w-21)//2+10
    if 28<=w<=51: return (w-28)//2+13
def d(w,day): return START+datetime.timedelta(days=7*(w-1)+DAYOFF[day])
def fmt(dt): return f'{dt.day} {dt.strftime("%b")}'
def postrow(w,day,title,url):
    dt=d(w,day); tt=html.escape(title)
    st=(f'<a class="fg-st live" href="{html.escape(url)}" rel="noopener">Read on LinkedIn</a>' if url else f'<span class="fg-st">Coming {fmt(dt)}</span>')
    t=(f'<a href="{html.escape(url)}" rel="noopener">{tt}</a>' if url else tt)
    return f'<li><span class="fg-d">{day}</span><span class="fg-t"><small>{DAYJOB[day]}</small>{t}</span>{st}</li>'
def weekblock(w):
    ps=posts.get(w,[])
    if any(p[2] for p in ps) or w==1: return ''.join(postrow(w,*p) for p in ps)
    return ''
def chblock(ws):
    body=''.join(weekblock(w) for w in ws)
    if body: return f'<ul class="fg-p">{body}</ul>'
    first=d(ws[0],'Tue')
    return f'<p class="small mute fg-next">{len([p for w in ws for p in posts.get(w,[])])} posts, from {fmt(first)}.</p>'
chweeks={}
for w in posts: chweeks.setdefault(wkch(w),[]).append(w)
CHS=[c for _,_,cs in PARTS for c in cs]
import re as _re
def READSLUG(t): return _re.sub(r'[^a-z0-9]+','-',t.lower()).strip('-')
live=sum(1 for w in posts for p in posts[w] if p[2]); total=sum(len(v) for v in posts.values())
def special(key,label,title,blurb):
    ws=sorted(chweeks.get(key,[]))
    return f'<div class="fg-ch fg-sp"><div class="fg-h"><span class="fg-n">{label}</span><div><h3>{title}</h3><p class="mute small mb0">{blurb} &middot; Week {ws[0]}, from {fmt(START+datetime.timedelta(days=7*(ws[0]-1)))}</p></div></div>{chblock(ws)}</div>'
sy=[special('launch','00','Launch week','Who the Field Guide is for, and the seven places scale-up fails')]
n=1
for r,name,cs in PARTS:
    sy.append(f'<div class="fg-part"><span class="pn">Part {r}</span><h2 class="big mb0">{name}</h2></div><div class="fg-grid">')
    for c in cs:
        ws=sorted(chweeks.get(n,[]))
        rng=f'Weeks {ws[0]}&ndash;{ws[-1]} &middot; {fmt(START+datetime.timedelta(days=7*(ws[0]-1)))} to {fmt(START+datetime.timedelta(days=7*(ws[-1]-1)+4))}'
        sy.append(f'<div class="fg-ch" id="ch{n}"><div class="fg-h"><span class="fg-n">{n:02d}</span><div><h3>{c}</h3><p class="mute small mb0">{rng} <a href="/read/{n:02d}-{READSLUG(c)}/">Read the chapter</a></p></div></div>{chblock(ws)}</div>')
        if n==12: sy.append(special('half','&frac12;','Half-time','The questions readers asked most, and the Five Gates on one page'))
        n+=1
    sy.append('</div>')
toc=''.join(f'<li><a href="#ch{i+1}"><span>{i+1:02d}</span>{c}</a></li>' for i,c in enumerate(CHS))
nl=(f'<a class="btn ghost" href="{CFG["newsletter_url"]}" rel="noopener">Get {CFG["newsletter_name"]}, monthly</a>' if CFG['newsletter_url'] else '')
page('/field-guide/','The Field Guide: scaling deep tech, free, one chapter a fortnight',
 'A free year-long course in public: one chapter of First of a Kind a fortnight through 2027, as LinkedIn posts collected in book order.',
f"""<section class="hero"><div class="wrap g2" style="align-items:end">
<div><p class="kick">Free &middot; 2027 &middot; One chapter a fortnight</p>
<h1 class="display" style="font-size:clamp(56px,9vw,120px)">The Field<br><em>Guide</em></h1>
<p class="lede">A free course in public: all 24 chapters of First of a Kind, a week at a time, from 4 January.</p></div>
<div><div class="card"><p class="kick">Every week</p>
<ul class="fg-rh"><li><b>Tuesday</b><span>The story: why this chapter's problem bites</span></li><li><b>Thursday</b><span>The tool: something worth saving</span></li><li><b>Monthly</b><span>The Gate Review newsletter: the month in one issue</span></li></ul>
<p class="small mute mb0">{(f"{live} of {total} posts live so far. New links are added every month." if live else f"{total} posts, starting 4 January 2027. Links go live here as each post is published.")}</p></div></div>
</div></section>

<section class="dark tight"><div class="wrap"><p class="kick">The shortcut</p><h2 class="big">Want it all now? <em>Read the whole book.</em></h2>
<div class="fg-sc"><p class="mute">Everything in the Field Guide, and a lot that won&rsquo;t fit in a post, is in First of a Kind. Read it free online, chapter by chapter.</p><div class="ctas" style="margin-top:0"><a class="btn" href="/read/">Read it online</a><a class="btn ghost" href="/book/">About the book</a></div></div>
</div></section>

<section class="tight"><div class="wrap"><p class="kick">Jump to a chapter</p><ol class="fg-toc">{toc}</ol></div></section>

<section class="alt"><div class="wrap fg">{''.join(sy)}</div></section>

<section><div class="wrap"><p class="kick">Keep going</p><h2 class="big">Score your project <em>as you follow.</em></h2></div><div class="wrap g2 mt24">
<div><p class="mute">Five Gate posts land through the year, from Gate A in March to Gate E in December. The free scorecard puts all five on one page.</p>
{f'<p class="mute">Prefer it in your inbox? {CFG["newsletter_name"]} collects each month&rsquo;s posts, one deeper note and one reader question.</p>' if CFG['newsletter_url'] else ''}
<div class="ctas">{nl}{f'<a class="btn ghost" href="{CFG["linkedin"]}" rel="noopener">Follow on LinkedIn</a>' if CFG['linkedin'] else ''}</div></div>
<div>{optin()}</div></div></section>
""",cur='/field-guide/')

# ================= ABOUT =================
def _about_counts():
    import glob as _g
    H = os.path.dirname(os.path.abspath(__file__)); J = lambda p: json.load(open(os.path.join(H, p), encoding='utf-8'))
    cs = [json.load(open(p, encoding='utf-8')) for p in _g.glob(os.path.join(H, 'cases', '*.json'))]
    rf = [p for p in _g.glob(os.path.join(H, 'routes', '*.json')) if not p.endswith('families.json')]
    rp = J('reports.json'); rp = rp['reports'] if isinstance(rp, dict) else rp
    import library_data as _ld
    return {'cases': len(cs), 'sectors': len({c['sector'] for c in cs}), 'fams': len(rf),
            'routes': sum(len(json.load(open(p, encoding='utf-8'))['routes']) for p in rf), 'reports': len(rp),
            'answers': len(J('answers.json')['answers']),
            'deliv': sum(sum(len(g['deliverables']) for g in json.load(open(p, encoding='utf-8'))['gates']) for p in _g.glob(os.path.join(H, 'scope', '*.json'))),
            'chapters': len(_ld.FOAK_CH) + len(_ld.PO_CH) + len(_ld.IW_CH) + len(_ld.SS_CH)}
_AB = _about_counts()
_ab_cards = ''.join(f'<a class="rcard" href="{u}"><span class="rc-k">{k}</span><b>{t}</b><span class="rc-t">{d}</span></a>' for u, k, t, d in [
    ('/ask/', 'De-risk &middot; about a minute', 'The decision engine', 'Describe your project and get a sourced briefing: a verdict, the numbers run by published calculators, the closest real cases, a pre-mortem and the partners who can take on the next step.'),
    ('/makers/capabilities/', 'Accelerate &middot; by process step', 'Partners who can make it', 'Contract manufacturers, tollers, R&amp;D houses, analytical labs and pilot plants, by process step and scale. Send one brief without your name; they choose to reply and you choose whom to meet.'),
    ('/routes/', f'De-risk &middot; {_AB["routes"]} routes', 'Process routes', f'For {_AB["fams"]} products and processes, the routes in commercial use, how each one fails at scale and what to test first.'),
    ('/cases/', f'De-risk &middot; {_AB["cases"]} cases', 'The case library', f'Public scale-ups in {_AB["sectors"]} sectors, coded the same way: what happened, the gate where it was decided, and the hard numbers where they are public.'),
    ('/watch/', 'Track &middot; every week', 'Plant watch and funding calls', 'First-of-a-kind plants by status, coded to gates, and the open grants and competitions by sector and stage.'),
    ('/library/', f'Context &middot; 4 books, {_AB["chapters"]} chapters', 'The books behind it', 'Four books that follow a technology from the bench to the second plant. They give the engine its method, and they are free to read online.')])
_ab_seats = ''.join(f'<a class="rcard ab-seat" href="/for/{r}/"><span class="rc-k">{k}</span><b>{t}</b><span class="rc-t">{d}</span><span class="ab-go">{g} &rarr;</span></a>' for r, k, t, d, g in [
    ('investor', 'For investors', 'Test the claim before the term sheet.', 'Check a scale-up story against public cases that went the same way, run the cost-growth and ramp-up numbers, and get the questions to put to management.', 'Start as an investor'),
    ('board', 'For boards and executives', 'Know if the number in the paper is believable.', 'Score a cost estimate against government audit practice, see how plants at the same stage really ran, and take a one-page board paper into the meeting.', 'Start as a board member'),
    ('cto-founder', 'For founders, CEOs and CTOs', 'See the failure before you fund the plant.', 'A pre-mortem built from real cases, what each gate needs from you, and a red-team read of your own deck or plan before an investor gives you one.', 'Start as a founder'),
    ('engineer', 'For engineers', 'Choose the route that survives scale.', 'Process routes compared side by side, how each one fails at scale, the heat, mixing and safety checks, and what to test first.', 'Start as an engineer'),
    ('scientist', 'For scientists', 'Know what has to be true before the pilot.', 'What changes between the flask and the plant, the experiments that take the risk out early, and the cases where a lab result did not hold.', 'Start as a scientist'),
    ('policy', 'For public funders', 'Back projects that get built.', 'Published audit findings on where public money went wrong, cases coded by sector and gate, and the checks that would have caught them.', 'Start as a funder')])
_ab_trust = ''.join(f'<div class="ab-tr"><span class="rc-k">{k}</span><b>{t}</b><p>{d}</p></div>' for k, t, d in [
    ('Cited', 'Every figure names its source', 'Cases, numbers and findings link to the public record they came from. When the record is silent, the field stays empty: nothing is estimated to fill a gap.'),
    ('Comparable', 'Like compared with like', 'Every case is coded the same way, by stage, gate, failure type and outcome, so a first plant is never benchmarked against a pilot. The codebook is open.'),
    ('Practitioner-built', 'Written from the plant floor', 'Built by a chemical engineer who has taken new technologies from the lab to commercial scale, and who has sat in the room when the numbers did not hold.')])
_AB_FOUNDER = f'''<section class="ab-hero ab-fd"><div class="wrap ab-top">
<p class="kick ab-fk">Who builds it</p>
<div class="ab-id ab-anon" style="display:block"><div><h2 class="ab-h">Built by a <em>practitioner</em></h2>
<p class="ab-l">A Chemical Engineer (MIChemE) with nearly 20 years on the R&amp;D and manufacturing side of new technology.</p>
<div class="ab-tags"><span>R&amp;D</span><span>Scale-up</span><span>Contract manufacturing</span><span>First-of-a-kind plants</span></div>
<div class="ctas ab-ctas"><a class="btn ghost" href="/">Get a briefing on your project</a><a class="btn ghost" href="mailto:{CFG["contact_email"]}">Email</a></div></div></div>
''' if BETA_ANON else f'''<section class="ab-hero ab-fd"><div class="wrap ab-top">
<p class="kick ab-fk">About the founder</p>
<div class="ab-id"><span class="ab-phw">{photo('ab-ph')}</span>
<div><h2 class="ab-h">Teshiele <em>Devprasad</em></h2>
<p class="ab-l">Chemical Engineer (MIChemE). Founder of First Tonne and author of four books on scaling deep tech.</p>
<div class="ab-tags"><span>R&amp;D</span><span>Scale-up</span><span>Contract manufacturing</span><span>First-of-a-kind plants</span></div>
<div class="ctas ab-ctas">{f'<a class="btn" href="{CFG["linkedin"]}" rel="noopener">Connect on LinkedIn</a>' if CFG['linkedin'] else ''}<a class="btn ghost" href="/">Get a briefing on your project</a>{f'<a class="btn ghost" href="mailto:{CFG["contact_email"]}">Email</a>' if CFG['contact_email'] else ''}</div></div></div>
'''
page('/about/','About First Tonne' if BETA_ANON else f'About First Tonne and {AUTHOR}',
 f'First Tonne helps teams de-risk and accelerate the scale-up of new technology: sourced briefings on your project, the evidence from real scale-ups, and the partners who can take on the next step. {'Built by' if BETA_ANON else 'Founded by Teshiele Devprasad,'} a Chemical Engineer (MIChemE) with nearly 20 years taking new technology from the lab to commercial scale.',
f'''<section class="hero ab-site"><div class="wrap">
<p class="kick">About First Tonne</p><h1 class="ab-sh">De-risk and <em>accelerate</em> your scale-up.</h1>
<p class="ab-sl">Know what changes at scale before it costs a plant, bring in the partner who has done it before, and keep track of what moves in your field. Free for the people building.</p>
</div></section>
<section class="tight ab-sec"><div class="wrap">
<p class="kick">What&rsquo;s inside</p><h2 class="sec-h">The depth behind <em>every answer.</em></h2>
<div class="rcards ab-cards">{_ab_cards}</div>
</div></section>
<section class="tight ab-sec"><div class="wrap">
<p class="kick">Why trust it</p><h2 class="sec-h">Built to be <em>checked.</em></h2>
<div class="ab-trust">{_ab_trust}</div>
</div></section>
{_AB_FOUNDER}<div class="ab-story"><div class="ab-row"><p class="ab-k">Experience</p><div><p>I&rsquo;ve spent nearly 20 years on the R&amp;D and manufacturing side of new technology, in advanced materials, petrochemicals and consumer goods, at global multinationals, at start-ups and at new deep technology ventures, across Europe, Africa, Asia and the Middle East.</p>
<p>I&rsquo;ve sat in most of the seats this site serves: as a scientist, as an engineer, and in senior technical and leadership roles. Throughout, I&rsquo;ve worked with contract manufacturers, tollers, R&amp;D houses, analytical labs and the wider chain of suppliers that every scale-up depends on. The work has always followed one arc: novel technologies taken from the lab to commercial scale, as fast and as safely as the evidence allows.</p></div></div>
<div class="ab-row"><p class="ab-k">Why First Tonne</p><div><p>In every role, the same challenges came back. Heat that won&rsquo;t come out of a big vessel. A powder that jams a hopper. A ramp-up planned like a light switch. The right partner for a trial run, hard to find and harder to brief. And four people in the room (the investor, the CTO, the engineer and the scientist), each holding a piece of the answer the others were missing.</p>
<p>First Tonne is those challenges, consolidated and designed into one place with the technology available today: the evidence from real scale-ups, a decision engine that turns it into a verdict on your own project, and a way to reach the partners who can take on the next step. Two words have driven my work in every industry I&rsquo;ve worked in: de-risk and accelerate. Everything here is a means to those two ends.</p></div></div>
<div class="ab-row"><p class="ab-k">Help shape it</p><div><p>Scaling technology fast has always depended on feedback, early and often. It has been the hallmark of every fast scale-up I&rsquo;ve been part of, and it is how First Tonne will keep improving.</p>
<p>If First Tonne helps you, please share it with anyone it could help. And tell me how it&rsquo;s helping, what more it could do for you, and which needs in this field it doesn&rsquo;t serve yet, or doesn&rsquo;t serve as well as you&rsquo;d like.</p>
<div class="ctas ab-ctas"><a class="btn ghost" href="#feedback">Share your feedback</a>{f'<a class="btn ghost" href="mailto:{CFG["contact_email"]}?subject=First%20Tonne%20feedback">Email me</a>' if CFG['contact_email'] else ''}</div></div></div>
</div>
<p class="small mute ab-ai">I used an AI assistant to help with research, drafting, editing and layout. The scope, structure, arguments and judgement are mine, and I reviewed and stand behind every page.</p>
</div></section>
''',cur='/about/')

# ================= TERMS (beta clickwrap, Tesh 18 Dec 2026) =================
page('/terms/','Terms of use',
 'The terms for using First Tonne: the manufacturer directory, briefs, AI answers and accounts.',
'''<section><div class="wrap prose"><p class="kick">Terms of use</p><h1 class="display" style="font-size:clamp(48px,7vw,88px)">Terms</h1>
<p class="mute small">Last updated: 18 December 2026. First Tonne is in a free beta, and these terms may change as it grows; the date above shows the latest version.</p>
<p>These terms apply when you use First Tonne (FirstTonne.com). By creating an account or signing in, you agree to them and to the <a href="/privacy/">privacy notice</a>.</p>
<h2>Using the site</h2>
<p>You may use First Tonne for your own work and your organisation&rsquo;s. Please don&rsquo;t scrape, crawl or bulk-download the manufacturer directory, the briefings or the account features, don&rsquo;t use automated tools to get round the daily limits, and don&rsquo;t share your sign-in with others. We may limit or close an account that does.</p>
<h2>The manufacturer directory</h2>
<p>The directory is a database we have built with substantial effort from public sources, such as each firm&rsquo;s own website and industry directories, and from what firms tell us. You may search it and use what you find for your own sourcing. You may not copy, extract or reuse all or a substantial part of it, in one go or bit by bit. Firm names are shared only through briefs, when a manufacturer agrees. Profiles marked Verified have been checked against the firm&rsquo;s own website or confirmed by the firm; others are built from public sources and may be out of date.</p>
<p>The case library, by contrast, is open data: its terms of reuse are on the <a href="/cases/method/">method page</a>.</p>
<h2>Briefs</h2>
<p>When you send a brief, you agree that it is shared, without your name, with manufacturers chosen to fit it. If the first ones do not reply within one working day, it may also go to others that fit. Your name and contact details go to a manufacturer only when you accept it. Please leave out anything you could not share with an outside supplier at this stage.</p>
<p>Manufacturers choose whether to reply, and we cannot promise that any will, or that a reply leads to an agreement. Any agreement you make is between you and the manufacturer.</p>
<h2>Manufacturers who claim a profile</h2>
<p>If you claim a profile, you confirm that you work for that firm and may speak for it, and that what you add is accurate. Briefs you receive are shared with you in confidence, for deciding whether to take on the work.</p>
<h2>The jobs board</h2>
<p>Roles on the <a href="/jobs/">jobs board</a> are posted by firms with a claimed, verified profile. A firm that posts confirms the role is real, lawful and open, that it will use applications only to fill that role, keep them private and delete them once hiring ends, and that it will not ask candidates for any fee. Posting is free during the beta and First Tonne takes no commission; if that changes we will give at least 30 days&rsquo; notice before any charge. We check posts before they go live and may refuse or remove any role.</p>
<p>When you apply, your CV, note, name and email go to that employer, who contacts you directly if you are shortlisted. First Tonne plays no part in hiring decisions, charges candidates nothing and promises no outcome. Any offer or contract is between you and the employer.</p>
<h2>AI answers</h2>
<p>Briefings, reviews and shortlists are written with AI from the sources shown with them. They are a starting point for your own judgement, not professional, engineering, legal or investment advice, and they can be wrong. Check anything you rely on.</p>
<h2>No warranty</h2>
<p>First Tonne is provided free and as it is during the beta. To the extent the law allows, we are not liable for losses that come from using it or relying on it.</p>
<h2>Contact</h2>
<p>Questions about these terms: <a href="mailto:hello@firsttonne.com">hello@firsttonne.com</a>.</p>
</div></section>
''')

# ================= PRIVACY =================
_MATCHER = ASK
page('/privacy/','Privacy notice',
 'How this site handles your personal data.',
f'''<section><div class="wrap prose"><p class="kick">Privacy notice</p><h1 class="display" style="font-size:clamp(48px,7vw,88px)">Privacy</h1>
<p class="mute small">Last updated: 18 December 2026</p>
<p>This notice explains what personal data First Tonne (FirstTonne.com) collects and what happens to it.</p>
<h2>What we collect</h2>
<p>As little as we can. There are no advertising or tracking cookies. While First Tonne is in beta, most of it needs a free account, and what that account keeps is set out under Your account below. The books, the scorecard and the pages about the site are open without one. Our web host keeps standard server logs (such as IP address and pages requested) for security and to keep the site running.</p>
<p>The online reader remembers your theme and text size in your own browser (local storage). That setting never leaves your device.</p>
{'<h2>Your account</h2><p>You sign in with a link sent to your email, or with Google. There is no password. We keep your email address, the date you joined, your plan (for now, the free beta for everyone) and a sign-in cookie that keeps you signed in on this site for up to 90 days. If you sign in with Google, the only thing we keep from Google is your email address.</p><p>While First Tonne is in beta, we use what signed-in accounts do to decide what to build next and to find what is missing. For that we keep, linked to your account:</p><ul><li>the questions you ask the assistant, with what each answer drew on and any rating you give it;</li><li>which pages you open (the page address only, never what you type on a page);</li><li>which tools you use and when: asking, reviewing a document, the AI readout, saving a project and following plants.</li></ul><p>We read these ourselves. We do not sell them, share them, use them for advertising or show them to anyone else. They are kept for 12 months and then deleted. Deleting your account (under Account settings) deletes them straight away, and you can email us at any time to ask for any of your information to be deleted.</p><p>After a few visits we may ask you one short question about what would bring you back. Your answer is kept with the page you were on, without your name or email.</p>' if _MATCHER else ''}
<h2>Case library and case matcher</h2>
<p>The case library at /cases/ is static pages. The instant case match runs in your browser, and what you type is not sent anywhere.</p>
{'<p>If you press &ldquo;Get the full readout&rdquo;, your description is sent to a small service run on Cloudflare, which passes it to an AI model from Anthropic to write the answer. A Cloudflare Turnstile check runs first to keep bots out. The service keeps the question with your account, as set out under Your account, and we read those questions to see what the library fails to answer and what to research next. It counts the answers each account uses against the plan&rsquo;s daily allowance, and the AI cost of each account against a free monthly AI allowance (drafting and sending briefs never count). If an account reaches that allowance, we record the date, and whether you then tap to hear when Buyer Pro or an AI top-up opens. Anthropic processes the text under its own commercial terms and privacy policy. If you rate an answer, we record your Yes or No and any tags you tap against that answer, so we can see which kinds of answer work. If you write something in the &ldquo;what was missing&rdquo; box, or in the beta box in the footer, we keep what you wrote, with the page it was written on, and read it. Neither box asks for your name or address, so please don&rsquo;t put one in. We also record what each answer drew on: how many cases and reports it used, whether it had to search the web, and what it could not find, kept with the question. Please don&rsquo;t include confidential details.</p><p>If you press &ldquo;Share link&rdquo; on a briefing, the service stores that briefing, and your question only if you tick the box, so that anyone with the link can read it. It shows no name. Your browser keeps a private key that lets you stop sharing; pressing &ldquo;Stop sharing&rdquo; deletes the stored copy, and every shared briefing is deleted after a year. We count how often a link is opened, with no data about who opened it.</p><p>Your last six briefings are kept in your own browser, so you can reopen them on the Ask page without asking again. They are never sent to us, and the Clear button there removes them.</p><p>If you use &ldquo;Review a document&rdquo;, the text of your document is read in your own browser and only that text, which you can check and edit first, is sent to the service and on to Anthropic to write the review. It is not stored by us. Charts and pictures are not sent.</p><p>Project files are optional. If you start one, we keep what you save in it: the project&rsquo;s name and facts, your gate tracker and the briefings and reviews you choose to save. Sign-in emails and the monthly check-in are sent through Resend, an email service. The check-in goes out at most once a month; you can stop it with one click from any check-in or on your project page. You can delete any project, or your whole account and everything in it, at any time from Account settings; deletion is immediate.</p><p>On Plant watch, the plants you follow and the date of your last visit are kept in your own browser. If you are signed in, the plants you follow are also kept with your account so they show on your project page, and if you tick the weekly email we send you, at most once a week through Resend, what moved at those plants, funding deadlines coming up and new cases. It stops with one click from any email or on your project page. The &ldquo;Add to my calendar&rdquo; button makes the calendar file in your browser; nothing is sent to us.</p>' if _MATCHER else ''}
{'<h2>Scale-up jobs board</h2><p>Browsing roles needs no account. If you set up a job profile, we keep the details you give or confirm (such as your headline, roles, sectors, level, years of experience, region and skills) and whether you want job alerts. If you upload a CV, the PDF is kept in private storage on Cloudflare (R2), never on a public link, and one copy is kept at a time. When you upload it, the AI model from Anthropic reads it once to fill in your details for you to check; Anthropic processes it under its own commercial terms. The AI does not score, rank or sort candidates for employers. If you ask, it also drafts a short cover note from your profile and the role, which you edit before sending.</p><p>When you apply for a role, your CV, note, name and email go to that employer only, through their First Tonne portal; CVs are never sent by email. We tell you when an employer opens your CV. First Tonne&rsquo;s admin can also see applications, only to run and check the board. Being findable by other employers is a separate tick, off unless you turn it on: they then see an anonymous summary, without your name, and can ask to see your profile; your name, email and CV go to them only if you say yes. Job alerts are sent through Resend, at most once a week, and stop with one click.</p><p>How long we keep it: applications are removed from the employer&rsquo;s portal six months after the role closes and deleted 12 months after it closes; your job profile and CV are deleted after 24 months without use, with an email a month before. You can withdraw an application, delete your CV or delete everything on the jobs board at any time from your job profile, and deleting your account deletes all of it.</p>' if _MATCHER else ''}
<h2>Embedded video</h2>
<p>If a video is added to this site, it may be played through a third-party player (such as YouTube in privacy-enhanced mode, or Vimeo with tracking turned off). That provider may set cookies once you press play, under its own privacy policy.</p>
<h2>Purchases and other sites</h2>
<p>The book is sold through third parties such as Amazon, and the Field Guide posts live on LinkedIn. Their own privacy policies apply there.</p>
<h2>Contact and your rights</h2>
<p>You can ask about, or ask us to delete, any data we hold about you {f'by emailing <a href="mailto:{CFG["contact_email"]}">{CFG["contact_email"]}</a>' if CFG['contact_email'] else (f'by messaging Teshiele Devprasad on <a href="{CFG["linkedin"]}" rel="noopener">LinkedIn</a>' if CFG['linkedin'] else 'by messaging Teshiele Devprasad on LinkedIn')}. You can also complain to your local data protection authority.</p>
</div></section>
''')

# ================= 404 =================
page('/404.html','Page not found','This page does not exist.',
'''<section class="hero"><div class="ast" aria-hidden="true">*</div><div class="wrap"><p class="kick">Error 404</p>
<h1 class="display">This page didn't<br><em>scale.</em></h1><p class="lede">It may have moved, or it never made it out of the pilot plant.</p>
<div class="ctas"><a class="btn" href="/">Go to the homepage</a><a class="btn ghost" href="/book/">See the book</a></div></div></section>''')

open(OUT+'/favicon.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><radialGradient id="g" cx=".34" cy=".3" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#2EE9FF"/><stop offset="1" stop-color="#0A8FA3"/></radialGradient></defs><rect width="64" height="64" rx="14" fill="#07090D"/><circle cx="32" cy="32" r="17" fill="#2EE9FF" opacity=".25"/><circle cx="32" cy="32" r="15" fill="url(#g)"/></svg>')
open(OUT+'/robots.txt','w').write(f'''# FirstTonne.com: the whole book is free to read, and AI assistants are welcome to read and cite it.

# Everyone, including Googlebot (Google Search, AI Overviews, AI Mode) and Bingbot (Bing and Copilot)
User-agent: *
Allow: /

# Bulk data files: the pages are open to every crawler, the whole-library downloads are not.
# The coded data stays free to reuse under CC BY 4.0 from the method page; it is not for bulk collection.
Disallow: /cases/data.json
Disallow: /dl/
Disallow: /routes/routes.json
Disallow: /scope/scope.json
Disallow: /answers/answers.json
Disallow: /makers/

# AI search and answer engines, and the fetchers they use when a person asks a question
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: DuckAssistBot
User-agent: Applebot
User-agent: MistralAI-User
Allow: /

# Bulk data files: the pages are open to every crawler, the whole-library downloads are not.
# The coded data stays free to reuse under CC BY 4.0 from the method page; it is not for bulk collection.
Disallow: /cases/data.json
Disallow: /dl/
Disallow: /routes/routes.json
Disallow: /scope/scope.json
Disallow: /answers/answers.json
Disallow: /makers/

# AI training crawlers: allowed on purpose, so models learn the book and its author
User-agent: GPTBot
User-agent: ClaudeBot
User-agent: Google-Extended
User-agent: Applebot-Extended
User-agent: CCBot
Allow: /

# Bulk data files: the pages are open to every crawler, the whole-library downloads are not.
# The coded data stays free to reuse under CC BY 4.0 from the method page; it is not for bulk collection.
Disallow: /cases/data.json
Disallow: /dl/
Disallow: /routes/routes.json
Disallow: /scope/scope.json
Disallow: /answers/answers.json
Disallow: /makers/

Sitemap: {SITE}/sitemap.xml
''')
import sys as _sys; _sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import library as _library
LIB_URLS=_library.build(_sys.modules[__name__]) or []
import shutil as _sh; _sh.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)),'motion.js'),os.path.join(OUT,'assets','js','motion.js')) if os.path.isdir(os.path.join(OUT,'assets','js')) else None
_sh.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)),'fb.js'),os.path.join(OUT,'assets','js','fb.js')) if os.path.isdir(os.path.join(OUT,'assets','js')) else None
_sh.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)),'home.js'),os.path.join(OUT,'assets','js','home.js')) if os.path.isdir(os.path.join(OUT,'assets','js')) else None
urls=['/','/field-guide/','/read/','/book/','/five-gates/','/scorecard/','/course/','/about/','/privacy/','/terms/']+LIB_URLS  # read.py rewrites the sitemap
open(OUT+'/sitemap.xml','w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join(f'<url><loc>{SITE}{u}</loc></url>\n' for u in urls)+'</urlset>\n')
# Netlify config: _redirects and _headers are written by hand in the site folder
print('built')
