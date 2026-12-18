# Scale-up jobs board pages (Tesh, 18 Dec 2026). Writes two shells the site Worker fills from the account store:
#   /jobs/       the public list (filters, alerts and the candidate's own job profile at /jobs/#profile)
#   /jobs/view/  the template for each live role, /jobs/<id>/ (the Worker swaps in the role, its title and JobPosting data)
# Run on its own after the rest of the build:  SITE_OUT=site python3 source/jobs_build.py
# (ask.py also calls build() so a full rebuild includes it.)
import os, sys, json, html, re, shutil, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
JV = '3'   # cache version of jobs.js / jobs.css / jobs-firm.js / jobs-admin.js; bump on each change to them
OPT = json.load(open(os.path.join(HERE, '..', 'worker', 'src', 'jobs-options.json'), encoding='utf-8'))
def esc(x): return html.escape(str(x), quote=True)


def build(gen, OUT, acc, mv):
    SITE = gen.SITE
    os.makedirs(OUT + '/assets/js', exist_ok=True); os.makedirs(OUT + '/assets/css', exist_ok=True)
    for f in ('jobs.js', 'jobs-firm.js', 'jobs-admin.js'): shutil.copy(os.path.join(HERE, f), OUT + '/assets/js/' + f)
    shutil.copy(os.path.join(HERE, 'jobs.css'), OUT + '/assets/css/jobs.css')
    V = gen.ASK_V
    head = f'\n<link rel="stylesheet" href="/assets/css/cases.css?v={V}"><link rel="stylesheet" href="/assets/css/ask.css?v={V}"><link rel="stylesheet" href="/assets/css/makers.css?v={mv}"><link rel="stylesheet" href="/assets/css/jobs.css?v={JV}">'
    tail = acc + f'\n<script src="/assets/js/jobs.js?v={JV}" defer></script>'
    sel = lambda k, d, opts: f'<label class="vh" for="jf-{k}">{d}</label><select id="jf-{k}" data-f="{k}"><option value="">{d}</option>' + ''.join(f'<option value="{esc(v)}">{esc(t)}</option>' for v, t in opts) + '</select>'
    filters = ('<div class="jb-f" role="search">' + '<label class="vh" for="jf-q">Search roles</label><input id="jf-q" type="search" placeholder="Search title, firm, skill" data-f="q">' +
               sel('role', 'Any role', OPT['roles'].items()) + sel('sectors', 'Any sector', OPT['sectors'].items()) +
               sel('region', 'Any region', [(r, r) for r in OPT['regions']]) + sel('work', 'On site, hybrid or remote', OPT['work'].items()) +
               sel('sen', 'Any level', OPT['seniority'].items()) + sel('type', 'Any contract', OPT['type'].items()) +
               '<label class="jb-tick small"><input type="checkbox" id="jf-pay" data-f="pay"> Salary shown</label>' +
               '<select id="jf-sort" data-f="sort" aria-label="Sort"><option value="">Newest first</option><option value="close">Closing soonest</option></select>' +
               '<button type="button" class="linkbtn small" id="jf-clear" hidden>Clear filters</button></div>')
    body = f'''<section class="hero lib-hero jb-hero"><div class="wrap">
<p class="kick">Scale-up jobs &middot; Beta &middot; Free</p>
<h1 class="display" style="font-size:clamp(38px,5.6vw,72px)">Jobs that take technology <em>to scale</em></h1>
<p class="lede w">Process engineering, scale-up, pilot plant, tech transfer and manufacturing roles, posted by verified firms. Free for candidates, and free for firms during the beta.</p>
<p class="jb-cta"><a class="btn" href="#profile">Get job alerts</a><a class="btn ghost" href="/makers/#firm">Post a role (verified firms)</a></p>
</div></section>
<section class="tight"><div class="wrap jb-wrap">
<div class="jb-main"><div class="jb-head"><h2 class="side-h">Open roles <span class="jb-n"><!--jobs:n--></span></h2></div>
{filters}<ol class="jb-l" id="jbl"><!--jobs:list--></ol><!--jobs:empty--><p class="jb-nf small mute" id="jbnf" hidden>No open role matches those filters. Clear one, or <a href="#profile">set an alert</a> and we will email you when one fits.</p></div>
<aside class="jb-side"><h2 class="side-h">How it works</h2><ol class="jb-how">
<li><b>Free for you.</b> Browse without signing in. Sign in free to apply or get alerts.</li>
<li><b>One CV, less typing.</b> Upload a PDF once; our AI fills in your skills and experience, and you check them.</li>
<li><b>You choose who sees it.</b> Your CV goes only to employers you apply to. Being findable by other employers is a separate tick, off unless you turn it on.</li>
<li><b>Direct to the employer.</b> Employers contact shortlisted people themselves. First Tonne plays no part in hiring decisions and charges no fees or commission.</li></ol>
<p class="small mute">Employers: roles are posted by firms with a claimed, verified profile on First Tonne. <a href="/makers/for-manufacturers/">Claim yours free</a>, then post from your portal.</p></aside>
</div></section>
<section class="tight alt" id="profile"><div class="wrap"><div id="jbme" class="jb-me"><h2 class="side-h">Your job profile</h2><p class="small mute">Loading&hellip;</p><noscript><p>This needs JavaScript.</p></noscript></div></div></section>'''
    ld = [{'@type': 'CollectionPage', 'name': 'Scale-up jobs', 'url': SITE + '/jobs/',
          'description': 'Process engineering, scale-up, pilot plant, tech transfer and manufacturing roles in deep tech, posted by verified firms.'}]
    gen.page('/jobs/', 'Scale-up jobs: process engineering, pilot plant and tech transfer roles',
             'Scale-up jobs in deep tech: process engineering, pilot plant, tech transfer, manufacturing and technical leadership roles, posted by verified firms. Free for candidates.',
             body, cur='/jobs/', head=head, tail=tail, ld=ld)
    vbody = '''<section class="hero lib-hero jb-hero jbv-hero"><div class="wrap"><!--jobs:item--></div></section>
<section class="tight alt"><div class="wrap"><p class="small mute">More roles on the <a href="/jobs/">scale-up jobs board</a>. Get new ones by email: <a href="/jobs/#profile">set an alert</a>.</p></div></section>'''
    gen.page('/jobs/view/', 'Scale-up role', 'A scale-up role on First Tonne.', vbody, cur='/jobs/', head=head, tail=tail)
    v = open(OUT + '/jobs/view/index.html').read()
    open(OUT + '/jobs/view/index.html', 'w').write(v.replace('<head>', '<head>\n<meta name="robots" content="noindex">', 1))

    # Sitemap, robots and llms.txt (GEO rule, Tesh 17 Dec 2026): the board and its own sitemap of live roles.
    sm = open(OUT + '/sitemap.xml').read()
    if f'<loc>{SITE}/jobs/</loc>' not in sm: open(OUT + '/sitemap.xml', 'w').write(sm.replace('</urlset>', f'<url><loc>{SITE}/jobs/</loc></url>\n</urlset>'))
    rb = open(OUT + '/robots.txt').read()
    if '/jobs/sitemap.xml' not in rb: open(OUT + '/robots.txt', 'w').write(rb.rstrip('\n') + f'\nSitemap: {SITE}/jobs/sitemap.xml\n')
    if os.path.exists(OUT + '/llms.txt'):
        ll = re.sub(r'\n?<!-- jobs:start -->.*?<!-- jobs:end -->\n?', '\n', open(OUT + '/llms.txt', encoding='utf-8').read(), flags=re.S).rstrip('\n')
        L = ['', '<!-- jobs:start -->', '## Scale-up jobs', '',
             f'- [Scale-up jobs board]({SITE}/jobs/): process engineering, scale-up and tech transfer, R&D and process development, pilot plant, manufacturing, project engineering, analytical, quality and technical leadership roles in deep tech, chemicals, biotech, materials and energy. Posted only by firms with a claimed, verified First Tonne profile; each role is live for 30 days. Free for candidates (alerts, one CV upload that fills in their details, apply in a few taps) and free for firms during the beta. Applications go only to the employer; First Tonne plays no part in hiring decisions and charges no fees or commission. Live roles are listed in {SITE}/jobs/sitemap.xml.',
             '<!-- jobs:end -->', '']
        open(OUT + '/llms.txt', 'w', encoding='utf-8').write(ll + '\n' + '\n'.join(L))
    print('jobs: /jobs/ and /jobs/view/ written')


if __name__ == '__main__':
    # Standalone: build gen into a scratch folder (as ask.py does), then write only the jobs pages into SITE_OUT.
    REAL_OUT = os.environ.get('SITE_OUT', 'site')
    os.environ['SITE_OUT'] = tempfile.mkdtemp(prefix='gen-scratch-')
    sys.path.insert(0, HERE)
    import gen  # noqa: E402
    gen.OUT = REAL_OUT
    conf = json.load(open(os.path.join(HERE, 'cases_config.json')))
    acc = f'\n<div id="ftacc" data-api="{esc(conf.get("matcher_api", "").strip().rstrip("/"))}" hidden></div>'
    mv = re.search(r"^MV = '(\d+)'", open(os.path.join(HERE, 'ask.py')).read(), re.M).group(1)
    build(gen, REAL_OUT, acc, mv)
