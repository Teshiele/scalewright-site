# The library: home page, Find your path (/path/), the Library (/library/) and one page per book.
# Called from the end of gen.py with build(gen_module). Data lives in library_data.py.
import os, json, html, re
import library_data as D

ROLES=[('investor','i','Investor','Investors'),('board','b','Board or executive','Boards and executives'),('cto-founder','c','CTO or founder','CTOs and founders'),
       ('engineer','e','Engineer','Engineers'),('scientist','s','Scientist','Scientists'),('policy','p','Policy or public funder','Policy makers and public funders')]
STAGES=[('lab','L','Still in the lab','still in the lab','A'),('pilot-decision','D','Deciding about a pilot','deciding about a pilot','A'),
        ('pilot','P','Running a pilot','running a pilot','B'),('first-plant','F','Building the first plant','building the first plant','C'),
        ('plant-two','T','Running it, planning plant two','running the plant and planning the second','E')]
TOPICS=[('money','Money and funding'),('customers','Customers'),('safety','Safety'),('ip','IP'),('team','The team'),('ai','AI and data')]
GATE_NAMES={'A':'Lab to next scale','B':'Pilot to demonstration','C':'Final investment decision','D':'Commissioning to steady operation','E':'First plant to second plant'}
GATE_Q={'A':'Is this worth scaling, and what changes with scale?','B':'Did the pilot, or what replaced it, find what breaks?','C':'Is the first plant estimate, ramp-up and offtake fundable?',
        'D':'Does it run like a plant, with the people who will run it?','E':'Is the first plant&rsquo;s learning ready to repeat?'}

def build(g):
    CFG=g.CFG; page=g.page; esc=html.escape
    BK=CFG['books']
    def foak_url(n,t): return f'/read/{n:02d}-{g.READSLUG(t)}/'
    BOOKS=[
     dict(key='lab',slug='it-works-in-the-lab',title='It Works in the Lab',sub='Scaling Deep Tech from the Bench Up',span='Bench to next scale',col='#33C6FF',ink='#0B7FA8',
          who='For scientists and founders, including university spin-outs',gates='Before and at Gate A',framework='The Scale-Ready Check',
          promise='The choices at the bench that decide whether an invention survives the plant, and how to make them before anyone asks.',
          ch=D.IW_CH,parts=D.IW_PARTS,tags=D.IW_TAGS,url='/books/it-works-in-the-lab/',img='it-works-in-the-lab',
          cover_alt='Cover of It Works in the Lab: Scaling Deep Tech from the Bench Up, by Teshiele Devprasad'),
     dict(key='pilot',slug='pilot-optional',title='Pilot Optional',sub='Scaling Deep Tech from Lab Straight to Plant',span='Lab to first plant',col='#FFC531',ink='#8A6100',
          who='For CTOs, founders and scale-up engineers, then investors and lenders',gates='Gate A, and how Gates B and C change without a pilot',framework='The eight jobs of a pilot plant, and Skip, Shrink or Keep',
          promise='When you can go straight from lab to plant, what has to replace the pilot when you do, and when you really can&rsquo;t.',
          ch=D.PO_CH,parts=D.PO_PARTS,tags=D.PO_TAGS,url='/books/pilot-optional/',img='pilot-optional',
          cover_alt='Cover of Pilot Optional: Scaling Deep Tech from Lab Straight to Plant, by Teshiele Devprasad'),
     dict(key='foak',slug='first-of-a-kind',title='First of a Kind',sub='Scaling Deep Tech from Pilot Plant to Profit',span='Pilot to profit',col='#FF4D1C',ink='#C2410C',
          who='For investors, CTOs, engineers and scientists',gates='All five gates, A to E',framework='Tesh&rsquo;s Five Gates',
          promise='Everything that breaks between the first working prototype and the first plant that pays for itself, and how to see it coming.',
          ch=D.FOAK_CH,parts=D.FOAK_PARTS,tags=D.FOAK_TAGS,url='/book/',img=None,
          cover_alt='Cover of First of a Kind: Scaling Deep Tech from Pilot Plant to Profit, by Teshiele Devprasad'),
     dict(key='digest',slug='scaling-sold-separately',title='Scaling Sold Separately',sub='Deep Tech from Bench to Profit, the Short Version',span='All five gates, the short version',col='#2EE6A6',ink='#0F8A62',
          who='For executives, boards and investors short of time',gates='All five gates, A to E, one chapter each',framework='Tesh&rsquo;s Five Gates, with the questions to ask at each',
          promise='The whole road from lab bench to a plant that pays, in Tesh&rsquo;s Five Gates: what has to be true at each gate, and the questions that catch trouble before the money does.',
          ch=D.SS_CH,parts=D.SS_PARTS,tags=D.SS_TAGS,url='/books/scaling-sold-separately/',img='scaling-sold-separately',
          cover_alt='Cover of Scaling Sold Separately: Deep Tech from Bench to Profit, the Short Version, by Teshiele Devprasad'),
    ]
    for b in BOOKS:
        c=BK.get(b['key'],{})
        b['print']=c.get('amazon_print',''); b['kindle']=c.get('amazon_kindle',''); b['read']=c.get('read','')
        b['show']=c.get('show',True); b['status']=c.get('status','')
    BOOKS=[b for b in BOOKS if b['show']]
    BY={b['key']:b for b in BOOKS}
    def ch_url(b,n,t):
        if b['key']=='foak': return foak_url(n,t)
        if b['read']: return f"{b['read']}{n:02d}-{g.READSLUG(html.unescape(t).replace('&rsquo;', '’'))}/"
        return f"{b['url']}#ch-{n}"
    def cover_img(b,cls='',lazy=True):
        if b['key']=='foak': return g.cover(flat=False,lazy=lazy).replace('class="cover','class="cover lib-cv'+(' '+cls if cls else ''))
        i=b['img']
        return (f'<picture><source type="image/webp" srcset="/assets/img/cover-{i}-480.webp 480w, /assets/img/cover-{i}-800.webp 800w" sizes="(max-width:860px) 240px, 320px">'
                f'<img class="cover lib-cv {cls}" src="/assets/img/cover-{i}-800.jpg" width="800" height="1200" alt="{b["cover_alt"]}"{" loading=lazy" if lazy else ""}></picture>')
    def status(b):
        if b['key']=='foak':
            return '<a class="lb-st go" href="/read/">Read free online &rarr;</a>'
        if b['read']: return f'<a class="lb-st go" href="{b["read"]}">Read free online &rarr;</a>'
        if b['print'] or b['kindle']: return f'<a class="lb-st go" href="{b["url"]}">Out now &rarr;</a>'
        return f'<a class="lb-st" href="{b["url"]}">{b["status"]} &middot; See inside &rarr;</a>'
    def ast(): return '<b class="sr-ast">*</b>'
    def buys(b):
        x=''
        if b['print']: x+=f'<a class="btn" href="{b["print"]}" rel="noopener">Paperback on Amazon</a>'
        if b['kindle']: x+=f'<a class="btn ghost" href="{b["kindle"]}" rel="noopener">Kindle</a>'
        if b['read']: x+=f'<a class="btn{" ghost" if x else ""}" href="{b["read"]}">Read it free online</a>'
        return x

    # ---------- reading paths ----------
    def score(b,n,stage,role):
        st,rl,tp=b['tags'][n]
        if stage not in st: return -1
        s=4+(3 if role in rl else 0)
        s+={1:2,2:2,3:1,4:0,5:-1}[len(st)]  # stage-specific chapters first, all-stage ones last
        return s
    PRIMARY={'L':'lab','D':'pilot','P':'foak','F':'foak','T':'foak'}
    def primary_for(sk,rk):
        k=PRIMARY[sk]
        if rk=='b' and 'digest' in BY: k='digest'  # boards and executives start with the short version
        return BY.get(k) or BY['foak']
    def chapters(b,sk,rk,limit=12):
        rows=[]
        for n,t,line in b['ch']:
            s=score(b,n,sk,rk)
            if s<0: continue
            rows.append((s,n,t,line))
        rows.sort(key=lambda r:(-r[0],r[1]))
        return rows[:limit]
    def tool_list(sk,rk):
        T={t[1]:t for t in g.TOOLS}
        pick={'L':['TEA starter template','Tesh’s Five Gates scorecard','AI tool map by stage'],
              'D':['Tesh’s Five Gates scorecard','TEA starter template','Decision paper with kill criteria'],
              'P':['Gate checklists','TEA starter template','AI tool map by stage'],
              'F':['Decision paper with kill criteria','Gate checklists','TEA starter template'],
              'T':['Gate checklists','Decision paper with kill criteria','TEA starter template']}[sk]
        if rk in 'ibp' and 'Diligence quick list' not in pick: pick=['Diligence quick list']+pick[:2]
        out=''
        for name in pick:
            t=T.get(name)
            if not t: continue
            lab,u=t[3][0]
            out+=f'<li><a href="{u}"{"" if u.startswith("/scorecard") else " download"}>{name}</a> <span class="mute small">&middot; {lab}</span></li>'
        return f'<ul class="pth-tools">{out}</ul>'
    HAS_CASES=os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)),'cases.py'))
    def path_page(role,stage):
        rslug,rk,rname,rplural=role; sslug,sk,sname,sphrase,gate=stage
        p=primary_for(sk,rk)
        rows=chapters(p,sk,rk)
        li=''
        for i,(s,n,t,line) in enumerate(rows):
            tp=p['tags'][n][2]
            li+=(f'<li data-t="{tp}" data-o="{i}"{" class=more" if i>=5 else ""}><span class="n" style="color:{p["ink"]}">{n:02d}</span>'
                 f'<div><a href="{ch_url(p,n,t)}"><b>{t}</b></a><span class="w">{line}</span></div><span class="m">{" ".join(x.title() if x!="ai" else "AI" for x in tp.split()) if tp else ""}</span></li>')
        first=rows[0] if rows else None
        cta=''
        if p['key']=='foak' and first: cta=f'<a class="btn" href="{ch_url(p,first[1],first[2])}">Read chapter {first[1]} free</a><a class="btn ghost" href="/read/by-role/#{"investors" if rk=="i" else "ctos" if rk in "cb" else "engineers" if rk=="e" else "scientists" if rk=="s" else "investors"}">Every chapter&rsquo;s takeaways by role</a>'
        else: cta=(buys(p) or '')+f'<a class="btn{" ghost" if buys(p) else ""}" href="{p["url"]}">See inside {p["title"]}</a>'
        # other books
        others=''
        for b in BOOKS:
            if b is p: continue
            rr=chapters(b,sk,rk,2)
            if not rr: continue
            lis=''.join(f'<li><a href="{ch_url(b,n,t)}">{n:02d} &middot; {t}</a></li>' for _,n,t,_ in rr)
            rel='Before this stage' if BOOKS.index(b)<BOOKS.index(p) else 'Alongside it' if b['key']!='foak' else 'After this stage'
            others+=f'<div class="pth-a" style="border-left-color:{b["col"]}"><span class="st">{rel}</span><h4><a href="{b["url"]}">{b["title"]}</a>{ast()}</h4><ul>{lis}</ul></div>'
        cases=(f'<div><h4>Cases like yours</h4><p>Public scale-up stories tagged for {rplural.lower()} {sphrase}.</p><a href="/cases/?stage={sslug}&amp;role={rslug}">See the cases &rarr;</a></div>') if HAS_CASES else ''
        topics=''.join(f'<button type="button" class="chip" data-topic="{k}" aria-pressed="false">{v}</button>' for k,v in TOPICS)
        title=f'Reading path: {rname}, {sname.lower()}'
        body=f'''<section class="pth-h"><div class="wrap"><p class="kick">Your reading path</p>
<h1>{rname},<br><em>{sname.lower()}.</em></h1>
<div class="sel"><span>{rname}</span><span>{sname}</span><a href="/path/">Change</a></div>
<div class="pth-tp"><span class="pk-l">Sort by what&rsquo;s on your mind</span><div class="chips lt">{topics}</div></div>
<div class="pth-g"><div class="pth-p" style="border-color:{p["col"]}"><div class="pth-cv">{cover_img(p,lazy=False)}</div><div>
<span class="sp" style="color:{p["ink"]}">Start here &middot; {p["span"]}</span><h2>{p["title"]}{ast()}</h2>
<p class="mute">Read these chapters first, in this order.</p><ol class="chl" id="chl">{li}</ol>
<div class="ctas" style="margin-top:18px">{cta}</div></div></div>
<aside class="pth-side"><div><h4>Check your gate</h4><h3><span class="gl">{gate}</span>{GATE_NAMES[gate]}</h3><p>{GATE_Q[gate]}</p><a href="/scorecard/#questions">Score your project at Gate {gate} &rarr;</a></div>
<div><h4>Tools for this stage</h4>{tool_list(sk,rk)}<a href="/tools/">All free tools &rarr;</a></div>{cases}
<div><h4>Every week</h4><p>The Field Guide on LinkedIn: a story on Tuesday, a tool on Thursday, in book order.</p><a href="/field-guide/">See the syllabus &rarr;</a></div></aside></div>
<h3 class="pth-oh">From the rest of the library</h3><div class="pth-also">{others}</div>
</div></section>'''
        page(f'/path/{rslug}/{sslug}/',title,f'Where to start in Teshiele Devprasad&rsquo;s field guides on deep tech scale-up if you are a {rname.lower()} and your project is {sphrase}: the book, the chapters, the gate and the tools.'.replace('&rsquo;',"'"),
             body,cur='/path/',tail=PATH_JS)
    for r in ROLES:
        for s in STAGES: path_page(r,s)

    # ---------- the picker ----------
    def picker(full=False):
        rc=''.join(f'<button type="button" class="chip" data-k="role" data-v="{a}" aria-pressed="false">{n}</button>' for a,_,n,_ in ROLES)
        sc=''.join(f'<button type="button" class="chip" data-k="stage" data-v="{a}" aria-pressed="false">{n}</button>' for a,_,n,_,_ in STAGES)
        tc=''.join(f'<button type="button" class="chip" data-k="topic" data-v="{a}" aria-pressed="false">{n}</button>' for a,n in TOPICS)
        nos=''.join(f'<li><b>{rn}:</b> '+' &middot; '.join(f'<a href="/path/{ra}/{sa}/">{sn}</a>' for sa,_,sn,_,_ in STAGES)+'</li>' for ra,_,rn,_ in ROLES)
        return f'''<div class="pk" id="find"><h2>Find your path{ast()}</h2><p class="sub">Two taps. You&rsquo;ll get the book to start with, the chapters to read first, the gate to check and the tools for your stage.</p>
<div class="pk-row"><span class="pk-l">I am</span><div class="chips">{rc}</div></div>
<div class="pk-row"><span class="pk-l">My project is</span><div class="chips">{sc}</div></div>
<div class="pk-row"><span class="pk-l">Most on my mind <small>(optional)</small></span><div class="chips">{tc}</div></div>
<div class="pk-go"><span>No sign-up. Nothing is stored; your choices live only in the link.</span><a class="btn" id="pk-go" href="/path/" aria-disabled="true">Show my reading path</a></div>
<noscript><ul class="pk-ns">{nos}</ul></noscript></div>'''
    # /path/ index: picker plus every path as plain links
    allp=''.join(f'<div class="pth-ix"><h3>{rn}</h3><ul>'+''.join(f'<li><a href="/path/{ra}/{sa}/">{sn}</a></li>' for sa,_,sn,_,_ in STAGES)+'</ul></div>' for ra,_,rn,_ in ROLES)
    page('/path/','Find your path through the deep tech scale-up library',
         'Pick your role and your project&rsquo;s stage, and get the book, chapters, gate and tools to start with, from Teshiele Devprasad&rsquo;s field guides on scaling deep tech.'.replace('&rsquo;',"'"),
         f'<section class="lib-hero"><div class="wrap"><p class="kick">Find your path</p><h1>Where should<br><em>you start?</em></h1>{picker(True)}</div></section>'
         f'<section class="alt tight"><div class="wrap"><p class="kick">Or browse every path</p><div class="pth-ixg">{allp}</div></div></section>',cur='/path/',tail=PICK_JS)

    # ---------- shelf ----------
    def shelf(big=False):
        o=''
        for b in BOOKS:
            o+=(f'<div class="lb"><a class="lb-cvw" href="{b["url"]}">{cover_img(b)}</a><span class="lb-sp" style="color:{b["ink"]}">{b["span"]}</span>'
                f'<h3><a href="{b["url"]}">{b["title"]}</a>{ast()}</h3><p>{b["promise"] if big else b["promise"].split(", and")[0].rstrip(".")+"."}</p>{status(b)}</div>')
        return f'<div class="shelf n{len(BOOKS)}">{o}</div>'
    def spine():
        cov={'A':['lab','pilot','foak'],'B':['pilot','foak'],'C':['pilot','foak'],'D':['foak'],'E':['foak']}
        o=''
        for l in 'ABCDE':
            bars=''.join(f'<i style="background:{BY[k]["col"]}" title="{BY[k]["title"]}"></i>' for k in cov[l] if k in BY)
            o+=f'<a href="/read/gates/#gate-{l.lower()}"><span class="gl">{l}</span><h4>{GATE_NAMES[l]}</h4><p>{GATE_Q[l]}</p><span class="bars">{bars}</span></a>'
        key=' '.join(f'<span><i style="background:{b["col"]}"></i>{b["title"]}</span>' for b in BOOKS)
        return f'<div class="spine">{o}</div><p class="spk small mute">Colour bars show which books cover each gate in depth: {key}</p>'
    QS=[('Is my first plant estimate believable?','/read/10-the-first-of-a-kind-plant/','foak'),('Do we need a pilot plant at all?','/books/pilot-optional/','pilot'),
        ('What should I check before investing?','/read/16-diligence-for-deep-tech/','foak'),('Will my lab result survive scale-up?','/books/it-works-in-the-lab/','lab'),
        ('How long does ramp-up really take?','/read/11-manufacturing-and-operations/','foak'),('How do I fund the valley of death?','/read/14-funding-the-journey-stage-by-stage/','foak'),
        ('What makes a process safe to scale?','/read/08-process-safety-is-a-product-feature/','foak'),('Where does AI actually help?','/read/03-ai-changes-the-economics-of-learning/','foak')]
    qs=''.join(f'<a class="tq" href="{u}"><h4>{q}</h4><span class="tqb" style="color:{BY[k]["ink"]}">{BY[k]["title"]}</span></a>' for q,u,k in QS if k in BY)
    nb={2:'Two',3:'Three',4:'Four'}[len(BOOKS)]
    import glob as _g
    _n=len(_g.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)),'cases','*.json')))
    NCASES=f'<span><b>{_n}</b>public cases</span>' if HAS_CASES and _n else ''
    cases_band=('<section class="tight"><div class="wrap g2" style="align-items:center"><div><p class="kick">The case library</p><h2 class="big mb0">Learn from<br><em>other people&rsquo;s</em> plants.</h2></div>'
                '<div><p class="lede w">Public deep tech scale-up stories, good and bad, tagged by sector, stage and gate, with what each one teaches. Or describe your project and find the cases closest to it.</p>'
                '<div class="ctas"><a class="btn" href="/cases/">Browse the cases</a><a class="btn ghost" href="/cases/match/">Find cases like mine</a></div></div></div></section>') if HAS_CASES else ''
    home=f'''<section class="lib-hero home2"><div class="wrap">
<p class="kick">The deep tech scale-up library</p>
<h1>Lab to plant.<br><em>Every step,</em><br>every seat{ast()}</h1>
<div class="lib-lg"><p class="lede">{nb} field guides on taking deep tech from the first bench result to the second plant, for investors, boards, CTOs, engineers, scientists and public funders. Free to read online, with the tools and sources behind every page.</p>
<div class="by">{g.photo('ph-s')}<p><b>By Teshiele Devprasad</b><br><span class="mute">{g.BIO_SHORT}</span> <a href="/about/">About the author</a></p></div></div>
<div class="proof"><span><b>{len(BOOKS)}</b>field guides</span><span><b>5</b>gates, one map</span><span><b>24</b>chapters free online</span>{NCASES}<span><b>{len(g.TOOLS)}</b>free tools</span><span><b>0</b>sign-ups needed</span></div>
{picker()}</div></section>
<section class="alt tight"><div class="wrap"><div class="g2"><div><p class="kick">The Library</p><h2 class="big mb0">{nb} books.<br><em>One journey.</em></h2></div><p class="lede w">Each book owns one stretch of the scale-up. Read the one you need now; they all share one map, Tesh&rsquo;s Five Gates. <a href="/library/">See how they fit together</a>.</p></div>{shelf()}</div></section>
<section class="tight"><div class="wrap"><p class="kick">The map &middot; Tesh&rsquo;s Five Gates</p><h2 class="big mb0">Five decisions.<br><em>Every book.</em></h2>{spine()}
<div class="ctas"><a class="btn" href="/scorecard/">Score your own project</a><a class="btn ghost" href="/five-gates/">Tesh&rsquo;s Five Gates in full</a></div></div></section>
<section class="alt tight"><div class="wrap"><p class="kick">Start with a question</p><h2 class="big mb0">What&rsquo;s keeping<br>you <em>up?</em></h2><div class="tqs">{qs}</div></div></section>
{cases_band}
<section class="dark tight"><div class="wrap g2" style="align-items:center">
<div><p class="kick">Free all year &middot; From 4 January 2027</p><h2 class="big mb0">The Field Guide,<br>one chapter a fortnight.</h2></div>
<div><p class="lede w">The books, taught in public on LinkedIn through 2027: a story on Tuesday, a tool on Thursday, and The Gate Review newsletter once a month. Every post is collected here, in book order.</p>
<div class="ctas"><a class="btn" href="/field-guide/">See the syllabus</a>{f'<a class="btn ghost" href="{CFG["linkedin"]}" rel="noopener">Follow on LinkedIn</a>' if CFG['linkedin'] else ''}</div></div>
</div></section>
<section><div class="wrap g2" style="align-items:center">
<div><p class="kick">Why it&rsquo;s free</p><h2>Written to teach.</h2>
<p class="mute">No consulting. The books are free to read here, with their tools, because the problems in them are common and expensive, and more people should see them coming. The paperback and Kindle editions are there if you want them on your desk.</p>
<p><a href="/about/">More about me</a></p></div>
<div>{g.optin()}</div></div></section>'''
    import reference as _ref
    REF_URLS=_ref.build(g,dict(BOOKS=BOOKS,BY=BY,ast=ast,picker=picker,shelf=shelf,PICK_JS=PICK_JS,GATE_NAMES=GATE_NAMES,GATE_Q=GATE_Q,STAGES=STAGES,HAS_CASES=HAS_CASES,ch_url=ch_url))

    # ---------- the library page ----------
    page('/library/','The library: field guides to scaling deep tech, from lab to plant',
         'How Teshiele Devprasad&rsquo;s field guides fit together: It Works in the Lab (bench to next scale), Pilot Optional (lab to first plant) and First of a Kind (pilot to profit), on one map of Tesh&rsquo;s Five Gates.'.replace('&rsquo;',"'"),
         f'''<section class="lib-hero"><div class="wrap"><p class="kick">The Library</p><h1>The whole<br><em>scale-up,</em><br>shelved{ast()}</h1>
<p class="lede">Each book owns one stretch of the journey from the bench to the second plant. Each one stands alone; together they cover every dimension of scaling deep tech.</p>{shelf(True)}</div></section>
<section class="alt"><div class="wrap">{g.series(intro=False)}</div></section>
<section class="tight"><div class="wrap g2" style="align-items:center"><div><h2 class="mb0">Not sure where to start?</h2></div><div><a class="btn" href="/path/">Find your path</a></div></div></section>''',cur='/library/')

    # ---------- one page per unreleased or new book ----------
    for b in BOOKS:
        if b['key']=='foak': continue
        parts=''
        P=b['parts']
        for i,(start,rom,name) in enumerate(P):
            end=P[i+1][0] if i+1<len(P) else len(b['ch'])+1
            lis=''.join(f'<li id="ch-{n}"><span class="n" style="color:{b["ink"]}">{n:02d}</span><div><b>{t}</b><span class="w">{line}</span></div></li>' for n,t,line in b['ch'] if start<=n<end)
            parts+=f'<div class="bp-part"><span class="pn">Part {rom}</span><h3>{name}</h3><ol class="chl">{lis}</ol></div>'
        bb=buys(b)
        state=(f'<div class="ctas">{bb}</div>' if bb else f'<p class="bp-state">{b["status"]}. Paperback and Kindle links appear here the day they go live.</p>')
        ld=[{'@type':'Book','@id':g.SITE+b['url']+'#book','name':f'{b["title"]}: {b["sub"]}','author':{'@id':g.SITE+'/#person'},'description':html.unescape(b['promise']),
             'url':g.SITE+b['url'],'inLanguage':'en-GB','isPartOf':{'@type':'BookSeries','name':'Field Guides to scaling deep tech'}}]
        nb_=sum(1 for _ in b['ch'])
        body=f'''<section class="hero bp-hero" style="--bc:{b["col"]}"><div class="wrap g">
<div><p class="kick" style="color:{b["ink"]}">{b["span"]} &middot; A field guide</p>
<h1 class="display">{b["title"]}{ast()}</h1>
<p class="lede">{b["sub"]}.</p>
<p class="bp-promise">{b["promise"]}</p>
{state}
<p class="small" style="margin-top:22px">By <a href="/about/">Teshiele Devprasad</a>, Chemical Engineer (MIChemE).</p></div>
<figure class="hcov">{cover_img(b,lazy=False)}</figure></div></section>
<section class="alt tight"><div class="wrap"><div class="g3 bp-facts"><div><h4>Who it&rsquo;s for</h4><p>{b["who"]}.</p></div><div><h4>Where it sits</h4><p>{b["span"]}: {b["gates"]} of <a href="/five-gates/">Tesh&rsquo;s Five Gates</a>.</p></div><div><h4>The tool it gives you</h4><p>{b["framework"]}.</p></div></div></div></section>
<section><div class="wrap"><div class="g2"><div><p class="kick">Contents</p><h2 class="big">{nb_} chapters.<br><em>One idea each.</em></h2></div><p class="lede w">Every chapter opens with its one idea and ends with what each reader should take away. Here is that idea, chapter by chapter.</p></div>
<div class="bp-parts">{parts}</div></div></section>
<section class="alt tight"><div class="wrap">{shelf()}</div></section>'''
        page(b['url'],f'{b["title"]}: {b["sub"]}',f'{b["title"]}: {html.unescape(b["promise"])} A field guide by Teshiele Devprasad.',body,cur='/library/',ld=ld)
    return REF_URLS+['/path/','/library/']+[b['url'] for b in BOOKS if b['key']!='foak']+[f'/path/{r[0]}/{s[0]}/' for r in ROLES for s in STAGES]

PICK_JS='''<script>(function(){var s={role:'',stage:'',topic:''},go=document.getElementById('pk-go');if(!go)return;
document.querySelectorAll('.pk .chip').forEach(function(c){c.addEventListener('click',function(){var k=c.dataset.k,v=c.dataset.v;
s[k]=(k==='topic'&&s[k]===v)?'':v;document.querySelectorAll('.pk .chip[data-k="'+k+'"]').forEach(function(o){o.setAttribute('aria-pressed',o.dataset.v===s[k]?'true':'false')});
if(s.role&&s.stage){go.href='/path/'+s.role+'/'+s.stage+'/'+(s.topic?'?topic='+s.topic:'');go.removeAttribute('aria-disabled')}})});
go.addEventListener('click',function(e){if(!(s.role&&s.stage)){e.preventDefault();var m=document.querySelector('.pk-row .chips');(s.role?document.querySelectorAll('.pk-row .chips')[1]:m).classList.add('nudge');setTimeout(function(){document.querySelectorAll('.nudge').forEach(function(n){n.classList.remove('nudge')})},900)}})})();</script>'''
PATH_JS='''<script>(function(){var l=document.getElementById('chl');if(!l)return;var it=[].slice.call(l.children);
function apply(t){it.sort(function(a,b){var x=t&&a.dataset.t.split(' ').indexOf(t)>-1?0:1,y=t&&b.dataset.t.split(' ').indexOf(t)>-1?0:1;return x-y||a.dataset.o-b.dataset.o});
it.forEach(function(e,i){l.appendChild(e);e.classList.toggle('more',i>=5)});document.querySelectorAll('.pth-tp .chip').forEach(function(c){c.setAttribute('aria-pressed',c.dataset.topic===t?'true':'false')})}
var q=new URLSearchParams(location.search).get('topic');if(q)apply(q);
document.querySelectorAll('.pth-tp .chip').forEach(function(c){c.addEventListener('click',function(){var t=c.getAttribute('aria-pressed')==='true'?'':c.dataset.topic;apply(t);history.replaceState(null,'',t?'?topic='+t:location.pathname)})})})();</script>'''
