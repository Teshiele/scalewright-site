import os, json, html
OUT=os.environ.get('SITE_OUT','/home/claude/site')
SITE='https://scalewrightadvisory.com'
# ---- links to fill in when live (empty = shown as "coming soon") ----
CFG=dict(
  amazon_print='', amazon_kindle='', teachable_course='', teachable_ebook='',
  video_youtube_id='', video_vimeo_id='', video_mp4='',  # one of: unlisted YouTube id, Vimeo id, or self-hosted /assets/video/five-gates.mp4
  linkedin='',
  newsletter_url='',   # monthly newsletter sign-up link (e.g. LinkedIn newsletter), when it exists
  systeme_embed='',   # paste systeme.io form <script> embed here
  contact_email='hello@scalewrightadvisory.com',
)
NAV=[('/read/','Read online'),('/field-guide/','Field Guide'),('/book/','Book'),('/about/','About')]
def page(path,title,desc,body,cur=None,head='',tail='',bodycls=''):
    nav=''.join(f'<a href="{h}"'+(' aria-current="page"' if h==cur else '')+f'>{t}</a>' for h,t in NAV)
    full=title if title.startswith('Scalewright') else f'{title} | Scalewright'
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
<meta name="theme-color" content="#0D0D0F">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/anton.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/grotesk-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/site.css?v=4">{head}
</head>
<body{f' class="{bodycls}"' if bodycls else ''}>
<a class="skip" href="#main">Skip to content</a>
<header class="hd"><div class="wrap">
<a class="logo" href="/" aria-label="Scalewright home">SCALEWRIGHT<b>*</b></a>
<button class="menu" aria-expanded="false" aria-controls="nav">MENU</button>
<nav class="nav" id="nav" aria-label="Main">{nav}</nav>
</div></header>
<main id="main">
{body}
</main>
<footer class="ft"><div class="wrap">
<div class="g">
<div><a class="logo" href="/">SCALEWRIGHT<b>*</b></a><p class="mt40" style="max-width:38ch">Field guides for the people who take deep tech from the lab to the plant: investors, CTOs, engineers and scientists.</p></div>
<div><h4>Learn</h4><ul><li><a href="/read/">Read the book online</a></li><li><a href="/field-guide/">The free Field Guide</a></li><li><a href="/book/">First of a Kind</a></li><li><a href="/five-gates/">The Five Gates video</a></li><li><a href="/scorecard/">Free scorecard</a></li><li><a href="/course/">The course</a></li></ul></div>
<div><h4>More</h4><ul><li><a href="/about/">About</a></li>{f'<li><a href="{CFG["linkedin"]}" rel="noopener">LinkedIn</a></li>' if CFG['linkedin'] else ''}<li><a href="mailto:{CFG['contact_email']}">Email</a></li><li><a href="/privacy/">Privacy</a></li></ul></div>
</div>
<div class="base"><span>&copy; 2026 Teshiele Devprasad</span><span>scalewrightadvisory.com</span></div>
</div></footer>
<script>(function(){{var b=document.querySelector('.menu'),n=document.getElementById('nav');b.addEventListener('click',function(){{var o=n.classList.toggle('open');b.setAttribute('aria-expanded',o)}})}})();</script>{tail}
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
    return f'<span class="{cls}" aria-disabled="true">{label} &middot; soon</span>'

COVER='<picture><source type="image/webp" srcset="/assets/img/cover-480.webp 480w, /assets/img/cover-800.webp 800w" sizes="(max-width:860px) 280px, 360px"><img class="cover{cls}" src="/assets/img/cover-800.jpg" width="800" height="1200" alt="Cover of First of a Kind: Scaling Deep Tech from Pilot Plant to Profit, by Teshiele Devprasad"{lazy}></picture>'
def cover(flat=False,lazy=False): return COVER.format(cls=' flat' if flat else '',lazy=' loading="lazy"' if lazy else '')

GATES=[('A','Lab to pilot','Is there a spec a customer has seen, a first cost model, and an honest list of what changes with scale?'),
('B','Pilot to demonstration','Did the pilot run long enough, with recycles closed, to show what builds up? Has a customer tested the material?'),
('C','Final investment decision','Is the estimate good enough, the ramp-up funded in its slow case, and the kill criteria written down?'),
('D','Commissioning to steady operation','Did the people who run the plant test the procedures? Is downtime tracked weekly, by cause?'),
('E','First plant to second plant','Does the first plant know its real uptime and cost, and is the learning in documents rather than heads?')]
def gates_list():
    return '<ol class="gates">'+''.join(f'<li><span class="l">{l}</span><h3>{t}</h3><p>{q}</p></li>' for l,t,q in GATES)+'</ol>'

WHO=[('Investors','Telling a hard problem from a hopeless one, before the bridge round asks for you.'),
('CTOs and founders','Making technical bets with commercial consequences, and explaining them to a board.'),
('Engineers','Building what nobody has built before, on a schedule written by someone who never has.'),
('Scientists','Making it work in the first place, then keeping it working at forty times the scale.')]
def who():
    return '<div class="g4 mt40">'+''.join(f'<div class="who"><h3>{a}</h3><p>{b}</p></div>' for a,b in WHO)+'</div>'

def optin(heading='Get the Five Gates scorecard',sub='One page. Fifteen questions. Score your own project at every gate from lab to second plant, in about ten minutes.'):
    if CFG['systeme_embed']:
        form=CFG['systeme_embed']
    else:
        form='''<form onsubmit="return false" aria-describedby="optin-note">
<label for="fn">First name</label><input id="fn" name="first_name" autocomplete="given-name" disabled>
<label for="em">Email</label><input id="em" name="email" type="email" autocomplete="email" disabled>
<label for="rl">I am mostly a</label><select id="rl" name="role" disabled><option>Investor</option><option>CTO or founder</option><option>Engineer</option><option>Scientist</option><option>Something else</option></select>
<button class="btn" type="submit" disabled>Send me the scorecard</button>
<p class="note" id="optin-note">Sign-ups open very soon. Check back shortly.</p>
</form>'''
    return f'''<div class="optin"><p class="kick">Free download</p><h2>{heading}</h2><p>{sub}</p>{form}
<p class="fine">You'll get the scorecard and three short follow-up emails. Unsubscribe in one click. See the <a href="/privacy/">privacy notice</a>.</p></div>'''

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

PROMISE='Everything that breaks between the first working prototype and the first plant that pays for itself, and how to see it coming.'

# ================= HOME =================
page('/','Scalewright | Scaling deep tech from pilot plant to profit',
 'Field guides for taking deep tech from the lab to the first commercial plant. The book First of a Kind, a free Five Gates video and scorecard, and a self-paced course.',
f'''<section class="hero fkhero"><div class="wrap fkg">
<h1 class="fk"><picture><source type="image/webp" srcset="/assets/img/fk-mark-640.webp 640w, /assets/img/fk-mark-1280.webp 1280w" sizes="(max-width:860px) 82vw, 520px"><img src="/assets/img/fk-mark-640.png" width="640" height="497" alt="F**K"></picture>
<span class="fkt">First of a Kind</span><span class="fks">Scaling deep tech from pilot plant to profit</span></h1>
<div class="fkr"><p class="kick fkk">For deep tech investors, CTOs, engineers and scientists</p>
<p class="lede">A field guide to everything that breaks between the first working prototype and the first plant that pays for itself. All 24 chapters are free to read online.</p>
<div class="hcta"><a class="btn xl" href="/read/">Read the book free online</a>
<a class="hsub" href="/book/">Or get the book: paperback and Kindle</a></div></div>
</div></section>

<section class="tight start"><div class="wrap"><p class="kick">Start here</p><h2 class="big">Three ways <em>in.</em></h2>
<div class="g3 mt40">
<a class="card route" href="/read/01-why-good-science-dies/"><span class="n">01</span><h3>Read from Chapter 1</h3><p class="mute">Start at the beginning: why good science dies on the way out of the lab. All 24 chapters, in order.</p><span class="go">Start reading</span></a>
<a class="card route" href="/read/gates/"><span class="n">02</span><h3>Take the Five Gates</h3><p class="mute">The five decisions where scale-up projects get waved through. Tick the checklist against your own project.</p><span class="go">Score your project</span></a>
<div class="card route"><span class="n">03</span><h3>Jump to your role</h3><p class="mute">The book&rsquo;s advice for your seat at the table, on one page.</p>
<div class="roles"><a href="/read/by-role/#investors">Investor</a><a href="/read/by-role/#ctos">CTO or founder</a><a href="/read/by-role/#engineers">Engineer</a><a href="/read/by-role/#scientists">Scientist</a></div></div>
</div></div></section>

<section class="band tight"><div class="wrap g2" style="align-items:center">
<div><p class="kick">Free all year &middot; From 4 January 2027</p><h2 class="big mb0">The Field Guide,<br>free, all of 2027.</h2></div>
<div><p class="lede w" style="color:var(--ink)">One chapter of the book a fortnight, free on LinkedIn: a story on Tuesday, a tool on Thursday, the sharpest line on Friday. Every post is collected here, in book order.</p>
<div class="ctas"><a class="btn" href="/field-guide/">See the syllabus</a></div></div>
</div></section>

<section class="alt"><div class="wrap">
<p class="kick">The valley has a postcode</p>
<h2 class="big">Too expensive for grants.<br><em>Too slow for venture.</em><br>Too unproven for banks.</h2>
<div class="g2 mt40"><p class="lede w mb0">Between the first integrated prototype and the first plant that earns its keep, roughly readiness levels 4 to 9, almost every kind of capital gets nervous at once. That's where the money, the time and the stress of deep tech pile up.</p>
<div><p class="mute">It rarely dies of anything new. A trace impurity that only shows up once the recycle loop closes. A ramp-up plan written for the fast case. A customer qualification that takes three times longer than the pitch deck said. Predictable things, which is the good news: predictable things can be planned for.</p></div></div>
</div></section>

<section><div class="wrap">
<div class="g2"><div><p class="kick">The framework</p><h2 class="big">Five gates.<br><em>No waving through.</em></h2></div>
<p class="lede w">Scale-up projects rarely fail at random. They fail at the same five handovers, usually because a gate was passed on a promise instead of evidence.</p></div>
{gates_list()}
<div class="ctas"><a class="btn" href="/five-gates/">Watch the free 20-minute video</a><a class="btn ghost" href="/scorecard/">Score your own project</a></div>
</div></section>

<section class="alt"><div class="wrap g2" style="align-items:center">
<div>{cover(flat=True,lazy=True)}</div>
<div><p class="kick">The book</p><h2 class="big">First of a Kind</h2>
<p class="lede">A field guide to scaling deep tech from pilot plant to profit.</p>
<p class="mute">Twenty-four chapters across six parts, from the physics of scale-up and the pilot plant to process safety, IP, financing the first plant, customer qualification and the team that runs it. Every chapter ends with a stakeholder box and a gate checklist all four readers can agree on. Funny where it can be, rigorous where it has to be.</p>
<div class="ctas"><a class="btn" href="/book/">Inside the book</a></div></div>
</div></section>

<section><div class="wrap"><p class="kick">Written for four seats at the same table</p>
<h2 class="big">Most scale-up failures happen<br><em>between</em> what they each know.</h2>
{who()}</div></section>


<section class="alt"><div class="wrap g2" style="align-items:center">
<div><p class="kick">Go further</p><h2 class="big">Free to start.<br><em>Go deeper</em> when it's useful.</h2>
<ul class="ticks mt40">
<li><b>The Field Guide.</b> <span class="mute">Free, one chapter a fortnight through 2027.</span></li>
<li><b>The Five Gates video.</b> <span class="mute">Twenty minutes, one public case at each gate.</span></li>
<li><b>The book.</b> <span class="mute">The full field guide, with a toolkit you can lift straight into your next board paper.</span></li>
<li><b>The course.</b> <span class="mute">Self-paced lessons and a gate workshop per module, run on your own project.</span></li></ul></div>
<div>{optin()}</div>
</div></section>

<section class="tight"><div class="wrap g2" style="align-items:center">
<div><p class="kick">About</p><h2>Written from the plant floor, not the conference stage.</h2></div>
<div><p class="mute">Teshiele Devprasad is a Chemical Engineer (MIChemE) who has spent their career taking new process technologies from the laboratory towards commercial scale, across pilot plants, first-of-a-kind projects and the teams that run them.</p><a href="/about/">More about Tesh</a></div>
</div></section>
''')

# ================= BOOK =================
page('/book/','First of a Kind: Scaling Deep Tech from Pilot Plant to Profit',
 'First of a Kind is a field guide to everything that breaks between the first working prototype and the first plant that pays for itself, for investors, CTOs, engineers and scientists.',
f'''<section class="hero"><div class="ast" aria-hidden="true">*</div><div class="wrap g">
<div><p class="kick">The book &middot; A field guide</p>
<h1 class="display">First<br>of a <em>Kind</em></h1>
<p class="lede">Scaling deep tech from pilot plant to profit.</p>
<p class="mute" style="max-width:52ch">There is a moment in every deep tech company when the slide deck and the plant stop agreeing with each other. The deck shows a line going up and to the right. The plant shows a pressure reading nobody can explain, a filter that blocks every six hours and a product that is perfect on Tuesdays. This book is about that gap.</p>
<div class="ctas">{buy(CFG['amazon_print'],'Paperback on Amazon')}{buy(CFG['amazon_kindle'],'Kindle',False)}</div>
<p class="small mute" style="margin-top:16px">Want a heads-up on launch day? <a href="/scorecard/">Get the free scorecard</a> and you'll be first to know.</p></div>
<div>{cover()}</div>
</div></section>

<section class="alt tight"><div class="wrap"><p class="kick">The promise</p><p class="promise">{PROMISE}</p></div></section>

<section><div class="wrap"><div class="g2"><div><p class="kick">What it covers</p><h2 class="big">Readiness levels<br><em>4 to 9.</em></h2></div>
<p class="lede w">There are good books on starting a company from a lab, and good books on running large capital projects. This one lives in between: from the first integrated prototype to the first commercial plant, and the decision to build the second.</p></div>
{parts()}</div></section>

<section class="alt"><div class="wrap"><p class="kick">How every chapter works</p><h2 class="big">Built to be <em>used,</em><br>not just read.</h2>
<div class="g3 mt40">
<div class="card"><span class="n">01</span><h3>Field notes</h3><p class="mute">Composite stories built from patterns that recur across many published scale-ups, plus real, cited public cases.</p></div>
<div class="card"><span class="n">02</span><h3>What nobody tells you</h3><p class="mute">The thing you learn at 3 a.m. next to a blocked filter, written down so you don't have to.</p></div>
<div class="card"><span class="n">03</span><h3>Counterpoint</h3><p class="mute">The strongest argument against the chapter's own advice, taken seriously.</p></div>
<div class="card"><span class="n">04</span><h3>AI lens</h3><p class="mute">Where AI genuinely speeds up learning at that stage, and where physics still sets the pace.</p></div>
<div class="card"><span class="n">05</span><h3>Stakeholder box</h3><p class="mute">What the investor, the CTO, the engineer and the scientist should each take away.</p></div>
<div class="card"><span class="n">06</span><h3>Gate checklist</h3><p class="mute">Boxes ticked with evidence, not promises. Rolled up into a master Toolkit at the back.</p></div>
</div></div></section>

<section><div class="wrap">{''.join([])}<p class="kick">Who it's for</p><h2 class="big">Four readers.<br><em>One table.</em></h2>{who()}</div></section>

<section class="alt"><div class="wrap g2">
<div><p class="kick">In the Toolkit</p><h2>Lift these straight into your next board paper.</h2>
<ul class="ticks mt40"><li>Techno-economic analysis starter template</li><li>Master readiness gates, A to E</li><li>Diligence quick list: the twelve questions that matter most</li><li>AI tool map by stage</li><li>Decision paper with kill criteria</li></ul>
<p class="mute small">Plus a glossary and a case appendix of public scale-up stories, cited throughout.</p></div>
<div>{optin('Start with the free scorecard','The Five Gates from the Toolkit, as a one-page scorecard. Score your own project in about ten minutes.')}</div>
</div></section>
''',cur='/book/')

# ================= SCORECARD =================
page('/scorecard/','Free Five Gates scorecard',
 'A free one-page scorecard: fifteen questions to score your deep tech project at each of the five gates from lab to second plant.',
f'''<section class="hero"><div class="ast" aria-hidden="true">*</div><div class="wrap g2" style="align-items:start">
<div><p class="kick">Free &middot; One page &middot; Ten minutes</p>
<h1 class="display" style="font-size:clamp(52px,8vw,104px)">Score your<br><em>scale-up.</em></h1>
<p class="lede">Fifteen questions across the five gates where scale-up projects most often get waved through. Answer honestly and you'll know which gate you're really at, and what it'll take to pass it.</p>
<ul class="ticks mt40">
<li>Three questions per gate, A to E, from lab to second plant</li>
<li>A score that tells you where the evidence is thin</li>
<li>Works for a founder checking their homework, or an investor checking someone else's</li>
<li>Pairs with the free <a href="/five-gates/">20-minute video</a> and the book's Toolkit</li></ul></div>
<div>{optin()}</div>
</div></section>
<section class="alt tight"><div class="wrap"><p class="kick">The five gates</p>{gates_list()}</div></section>
''')

# ================= FIVE GATES =================
if CFG['video_youtube_id']:
    vid=f'<iframe src="https://www.youtube-nocookie.com/embed/{CFG["video_youtube_id"]}?rel=0&modestbranding=1" title="The Five Gates video" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>'
elif CFG['video_vimeo_id']:
    vid=f'<iframe src="https://player.vimeo.com/video/{CFG["video_vimeo_id"]}?dnt=1&title=0&byline=0&portrait=0" title="The Five Gates video" allow="fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>'
elif CFG['video_mp4']:
    vid=f'<video controls preload="metadata" playsinline style="position:absolute;inset:0;width:100%;height:100%"><source src="{CFG["video_mp4"]}" type="video/mp4"></video>'
else:
    vid='<div class="ph"><b>Coming soon</b><p class="mute mb0">The video goes live here shortly. Grab the scorecard now and we\'ll email you the day it\'s up.</p></div>'
chaps=[('00:00','Who this is for, and the one question to ask of your own technology'),('Gate A','Lab to pilot'),('Gate B','Pilot to demonstration'),('Gate C','Final investment decision on the first plant'),('Gate D','Commissioning to steady operation'),('Gate E','First plant to second plant'),('Wrap-up','Scoring your project, and where to go next')]
page('/five-gates/','The Five Gates: a free 20-minute video',
 'A free 20-minute video on the five gates where deep tech scale-up projects get waved through, with one public case at each gate.',
f'''<section class="hero" style="padding-bottom:60px"><div class="wrap">
<p class="kick">Free video &middot; About 20 minutes</p>
<h1 class="display" style="font-size:clamp(52px,8vw,110px)">The Five <em>Gates</em></h1>
<p class="lede w">For deep tech investors, CTOs, engineers and scientists. Five gates from lab to second plant, one public case at each, and a scorecard so you can grade your own technology as you watch.</p>
<div class="video mt40">{vid}</div>
<ul class="chap">{''.join(f'<li><code>{a}</code>{b}</li>' for a,b in chaps)}</ul>
</div></section>
<section class="alt"><div class="wrap g2">
<div><p class="kick">Watch with the scorecard</p><h2 class="big">Don't just watch.<br><em>Score.</em></h2>
<p class="mute">The video is built to be paused. At each gate, answer the three questions on the scorecard for your own project. By the end you'll know which gate you're really at.</p>
<p class="mute">When you want the full playbook, it's in <a href="/book/">the book</a>, and the <a href="/course/">course</a> walks you through applying it to your own project.</p></div>
<div>{optin()}</div></div></section>
''',cur='/five-gates/')

# ================= COURSE =================
mods=[('0','Orientation','How scale-up dies, the shared map of readiness levels and gates, and how to use AI without fooling yourself.'),
('1','From bench to pilot','Choosing what to scale, scale-up science, experiments at speed, the pilot plant, process safety and know-how.'),
('2','From pilot to first of a kind','The FOAK plant, operations, supply chain and the data infrastructure that makes plant two cheaper.'),
('3','Money','Funding each stage, financing the first plant, and diligence from both sides of the table.'),
('4','Market','Business models, first customers, customer qualification, and regulation and standards.'),
('5','People and leadership','The scale-up team, partnering, and leading through the valley.'),
('6','Capstone','A decision paper with kill criteria for your own project, ready for your board.')]
tiers=[('Toolkit','The templates on their own','Every field card, template and gate checklist from the course, ready to use.',[ 'TEA starter, gate checklists, decision paper','Editable files'],False),
('Essentials','The full self-paced course','All modules in short video lessons, with a field card per lesson.',['~32 lessons across 6 modules','Gate workshop per module','Toolkit included'],True),
('Professional','Course plus role paths','Everything in Essentials, plus tailored paths for your seat at the table.',['Investor, CTO, engineer and scientist paths','Capstone decision paper','Certificate of completion'],False),
('Teams','For a whole team','Seats for 5 or 10, so everyone works from the same map.',['Shared gate language across functions','Team and site licences available'],False)]
def tier(t):
    n,tag,d,li,hot=t
    return f'<div class="card tier{" hot" if hot else ""}"><p class="tag">{tag}</p><h3>{n}</h3><p class="mute">{d}</p><ul>{"".join(f"<li>{x}</li>" for x in li)}</ul>{buy(CFG["teachable_course"],"Enrol",hot) if CFG["teachable_course"] else ""}</div>'
page('/course/','The First of a Kind course',
 'A self-paced online course that walks investors, CTOs, engineers and scientists through scaling their own deep tech project, gate by gate.',
f'''<section class="hero"><div class="ast" aria-hidden="true">*</div><div class="wrap g">
<div><p class="kick">Self-paced course &middot; Launching 2027</p>
<h1 class="display" style="font-size:clamp(52px,8vw,110px)">Run the gates on <em>your own</em> project.</h1>
<p class="lede">The book's journey in short video lessons. Each lesson comes with a one-page field card, and each module ends with a gate workshop where you score your own technology.</p>
<div class="ctas">{buy(CFG['teachable_course'],'See the course on Teachable') if CFG['teachable_course'] else '<a class="btn" href="/scorecard/">Join the list for founding prices</a>'}<a class="btn ghost" href="/five-gates/">Try the free video first</a></div></div>
<div>{cover()}</div></div></section>
<section class="alt"><div class="wrap"><p class="kick">What's inside</p><h2 class="big">Seven modules.<br><em>One decision paper.</em></h2>
<ol class="gates">{''.join(f'<li><span class="l">{a}</span><h3>{b}</h3><p>{c}</p></li>' for a,b,c in mods)}</ol></div></section>
<section><div class="wrap"><p class="kick">Ways to take it</p><h2 class="big">Pick your <em>depth.</em></h2>
<div class="g4 mt40">{''.join(tier(t) for t in tiers)}</div>
<p class="mute small mt40">Founding prices go to the email list first. <a href="/scorecard/">Get the free scorecard</a> to be on it.</p></div></section>
''',cur='/course/')


# ================= FIELD GUIDE =================
import datetime
START=datetime.date(2027,1,4)  # Monday of week 1
DAYOFF={'Tue':1,'Thu':3,'Fri':4}; DAYJOB={'Tue':'The story','Thu':'The tool','Fri':'From the field guide'}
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
    return ''.join(postrow(w,*p) for p in posts.get(w,[]))
chweeks={}
for w in posts: chweeks.setdefault(wkch(w),[]).append(w)
CHS=[c for _,_,cs in PARTS for c in cs]
import re as _re
def READSLUG(t): return _re.sub(r'[^a-z0-9]+','-',t.lower()).strip('-')
live=sum(1 for w in posts for p in posts[w] if p[2]); total=sum(len(v) for v in posts.values())
def special(key,label,title,blurb):
    ws=sorted(chweeks.get(key,[]))
    return f'<div class="fg-ch fg-sp"><div class="fg-h"><span class="fg-n">{label}</span><div><h3>{title}</h3><p class="mute small mb0">{blurb} &middot; Week {ws[0]}, from {fmt(START+datetime.timedelta(days=7*(ws[0]-1)))}</p></div></div><ul class="fg-p">{"".join(weekblock(w) for w in ws)}</ul></div>'
sy=[special('launch','00','Launch week','Who the Field Guide is for, and the seven places scale-up fails')]
n=1
for r,name,cs in PARTS:
    sy.append(f'<div class="fg-part"><span class="pn">Part {r}</span><h2 class="big mb0">{name}</h2></div>')
    for c in cs:
        ws=sorted(chweeks.get(n,[]))
        rng=f'Weeks {ws[0]}&ndash;{ws[-1]} &middot; {fmt(START+datetime.timedelta(days=7*(ws[0]-1)))} to {fmt(START+datetime.timedelta(days=7*(ws[-1]-1)+4))}'
        sy.append(f'<div class="fg-ch" id="ch{n}"><div class="fg-h"><span class="fg-n">{n:02d}</span><div><h3>{c}</h3><p class="mute small mb0">{rng} &middot; <a href="/read/{n:02d}-{READSLUG(c)}/">Read the chapter</a></p></div></div><ul class="fg-p">{"".join(weekblock(w) for w in ws)}</ul></div>')
        if n==12: sy.append(special('half','&frac12;','Half-time','The questions readers asked most, and the Five Gates on one page'))
        n+=1
toc=''.join(f'<li><a href="#ch{i+1}"><span>{i+1:02d}</span>{c}</a></li>' for i,c in enumerate(CHS))
nl=(f'<a class="btn ghost" href="{CFG["newsletter_url"]}" rel="noopener">Get the monthly newsletter</a>' if CFG['newsletter_url'] else '<span class="btn ghost" aria-disabled="true">Monthly newsletter &middot; soon</span>')
page('/field-guide/','The Field Guide: scaling deep tech, free, one chapter a fortnight',
 'A free year-long course in public: one chapter of First of a Kind a fortnight through 2027, as LinkedIn posts collected in book order.',
f"""<section class="hero"><div class="ast" aria-hidden="true">*</div><div class="wrap g2" style="align-items:end">
<div><p class="kick">Free &middot; 2027 &middot; One chapter a fortnight</p>
<h1 class="display" style="font-size:clamp(56px,9vw,120px)">The Field<br><em>Guide</em></h1>
<p class="lede">A free course in public on taking deep tech from pilot plant to profit. All 24 chapters of First of a Kind, in book order, from 4 January to Christmas. Follow along all year and you'll have the whole argument.</p></div>
<div><div class="card"><p class="kick">Every week</p>
<ul class="fg-rh"><li><b>Tuesday</b><span>The story: why this chapter's problem bites</span></li><li><b>Thursday</b><span>The tool: something worth saving</span></li><li><b>Friday</b><span>The sharpest line from the book</span></li></ul>
<p class="small mute mb0">{(f"{live} of {total} posts live so far. New links are added every month." if live else f"{total} posts, starting 4 January 2027. Links go live here as each post is published.")}</p></div></div>
</div></section>

<section class="band tight"><div class="wrap g2" style="align-items:center">
<div><p class="kick">The shortcut</p><h2 class="mb0">Want it all now? Read the whole book.</h2></div>
<div><p style="color:var(--ink)">Everything in the Field Guide, and a lot that won't fit in a post, is in First of a Kind. Read it free online, chapter by chapter, or get your own copy.</p><div class="ctas" style="margin-top:0"><a class="btn" href="/read/">Read it online</a><a class="btn ghost" href="/book/" style="color:var(--ink);border-color:var(--ink)">Get the book</a></div></div>
</div></section>

<section class="tight"><div class="wrap"><p class="kick">Jump to a chapter</p><ol class="fg-toc">{toc}</ol></div></section>

<section class="alt"><div class="wrap fg">{''.join(sy)}</div></section>

<section><div class="wrap g2">
<div><p class="kick">Keep going</p><h2 class="big">Score your project<br><em>as you follow.</em></h2>
<p class="mute">Five Gate posts land through the year, from Gate A in March to Gate E in December. The free scorecard puts all five on one page.</p>
<p class="mute">Prefer it in your inbox? The monthly newsletter collects that month's posts, one deeper note and one reader question.</p>
<div class="ctas">{nl}{f'<a class="btn ghost" href="{CFG["linkedin"]}" rel="noopener">Follow on LinkedIn</a>' if CFG['linkedin'] else ''}</div></div>
<div>{optin()}</div></div></section>
""",cur='/field-guide/')

# ================= ABOUT =================
page('/about/','About Teshiele Devprasad',
 'Teshiele Devprasad is a Chemical Engineer (MIChemE) and the author of First of a Kind, a field guide to scaling deep tech from pilot plant to profit.',
f'''<section class="hero"><div class="wrap g2" style="align-items:start">
<div><p class="kick">About</p><h1 class="display" style="font-size:clamp(52px,8vw,104px)">Teshiele<br><em>Devprasad</em></h1>
<p class="lede">Chemical Engineer (MIChemE). Author of <a href="/book/">First of a Kind</a>.</p></div>
<div><p>Tesh has spent their career taking new process technologies from the laboratory towards commercial scale: pilot plants, first-of-a-kind projects, and the teams that commission and run them.</p>
<p class="mute">Somewhere along the way it became clear that the same handful of problems kept turning up, in different sectors and different decades, and that each of the four people in the room (the investor, the CTO, the engineer and the scientist) usually held a piece of the answer the others were missing.</p>
<p class="mute">Scalewright exists to put those pieces on one table. The book, the free Five Gates video and scorecard, and the course all share one aim: help good science survive the trip to the plant.</p>
<div class="ctas">{f'<a class="btn ghost" href="{CFG["linkedin"]}" rel="noopener">LinkedIn</a>' if CFG['linkedin'] else ''}<a class="btn ghost" href="mailto:{CFG['contact_email']}">Email</a></div></div>
</div></section>
<section class="band tight"><div class="wrap g2" style="align-items:center"><div><p class="kick">Start here</p><h2 class="mb0">Score your project at the five gates, free.</h2></div><div><a class="btn" href="/scorecard/">Get the scorecard</a></div></div></section>
''',cur='/about/')

# ================= PRIVACY =================
page('/privacy/','Privacy notice',
 'How scalewrightadvisory.com handles your personal data.',
f'''<section><div class="wrap prose"><p class="kick">Privacy notice</p><h1 class="display" style="font-size:clamp(48px,7vw,88px)">Privacy</h1>
<p class="mute small">Last updated: 13 December 2026</p>
<p>This site is run by Teshiele Devprasad ("we"). This notice explains what personal data we collect through scalewrightadvisory.com and what we do with it.</p>
<h2>What we collect</h2>
<p>If you sign up for the free scorecard, we collect your first name, email address and the role you choose. We use an email service provider to store this and send emails. If you email us, we receive your email address and whatever you write.</p>
<p>This site does not use advertising or tracking cookies. Our web host keeps standard server logs (such as IP address and pages requested) for security and to keep the site running.</p>
<h2>Why we use it</h2>
<p>To send you the scorecard and a short series of follow-up emails about the Five Gates, the book and the course, which you asked for by signing up (your consent). You can unsubscribe at any time using the link in every email.</p>
<h2>Who we share it with</h2>
<p>Only the service providers that run the site and the email list on our behalf. We never sell your data. Some providers may process data outside your country, under appropriate safeguards.</p>
<h2>Embedded video</h2>
<p>The Five Gates video may be played through a third-party video player (such as YouTube in privacy-enhanced mode, or Vimeo with tracking turned off). That provider may set cookies once you press play, under its own privacy policy.</p>
<h2>How long we keep it</h2>
<p>Until you unsubscribe or ask us to delete it, after which we remove it within 30 days.</p>
<h2>Your rights</h2>
<p>You can ask to see, correct, export or delete your data, or object to how we use it, by emailing <a href="mailto:{CFG['contact_email']}">{CFG['contact_email']}</a>. You can also complain to your local data protection authority.</p>
<h2>Purchases</h2>
<p>The book and course are sold through third parties (such as Amazon and Teachable). Their own privacy policies apply to anything you buy there.</p>
</div></section>
''')

# ================= 404 =================
page('/404.html','Page not found','This page does not exist.',
'''<section class="hero"><div class="ast" aria-hidden="true">*</div><div class="wrap"><p class="kick">Error 404</p>
<h1 class="display">This page didn't<br><em>scale.</em></h1><p class="lede">It may have moved, or it never made it out of the pilot plant.</p>
<div class="ctas"><a class="btn" href="/">Go to the homepage</a><a class="btn ghost" href="/book/">See the book</a></div></div></section>''')

open(OUT+'/favicon.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="8" fill="#0D0D0F"/><g fill="#FF4D1C" transform="translate(32 32)"><rect x="-5" y="-24" width="10" height="48"/><rect x="-5" y="-24" width="10" height="48" transform="rotate(60)"/><rect x="-5" y="-24" width="10" height="48" transform="rotate(-60)"/></g></svg>')
open(OUT+'/robots.txt','w').write(f'User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n')
urls=['/','/field-guide/','/read/','/book/','/five-gates/','/scorecard/','/course/','/about/','/privacy/']
open(OUT+'/sitemap.xml','w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join(f'<url><loc>{SITE}{u}</loc></url>\n' for u in urls)+'</urlset>\n')
# Netlify config: _redirects and _headers are written by hand in the site folder
print('built')
