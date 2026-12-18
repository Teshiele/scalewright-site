# Capability directory: public pages under Manufacturers (/makers/capabilities/), one per process capability, for
# people and AI search looking for "who can make this". Called from ask.py. Text comes from capabilities.json.
# The live counts are NOT in this repo: the site worker fills the <!--mkc:...--> markers from the database when the
# page is served (site-worker/src/counts.js), so the counts are always current and no firm data is published here.
import os, json, html

HERE = os.path.dirname(os.path.abspath(__file__))
def esc(x): return html.escape(str(x), quote=True)

# The sub-menu shared by every page in the Manufacturers section (Tesh, 17 Dec 2026: capability pages sit in their
# own sub-menu so the main menu stays uncluttered).
def subnav(cur):
    items = [('/makers/', 'Briefs'), ('/makers/capabilities/', 'Directory'), ('/makers/for-manufacturers/', 'For firms')]
    return '<nav class="mksub" aria-label="Manufacturers">' + ''.join(
        f'<a href="{h}"' + (' aria-current="page"' if h == cur else '') + f'>{t}</a>' for h, t in items) + '</nav>'

def build(gen, V, head, tail=''):
    C = json.load(open(os.path.join(HERE, 'capabilities.json')))
    fam = {}
    for p in os.listdir(os.path.join(HERE, 'routes')):
        if p.endswith('.json') and p != 'families.json':
            d = json.load(open(os.path.join(HERE, 'routes', p))); fam[d['family']] = d['title']
    urls = ['/makers/capabilities/']
    groups = ''
    for g, keys in C['groups']:
        cards = ''.join(f'<li data-k="{k}" data-s="{esc((C["items"][k]["name"] + " " + C["items"][k].get("also", "")).lower())}"><a href="/makers/capabilities/{k}/"><b>{esc(C["items"][k]["name"])}</b><span class="mkc-n"><!--mkc:n:{k}--></span></a></li>' for k in keys)
        groups += f'<div class="mkgrp"><h2>{esc(g)}</h2><ul class="mkcap-list">{cards}</ul></div>'
    body = f'''<section class="hero lib-hero"><div class="wrap">{subnav('/makers/capabilities/')}
<p class="kick">Capability directory</p>
<h1 class="display" style="font-size:clamp(36px,5.5vw,68px)">Who can <em>make</em> it</h1>
<p class="lede w">Contract manufacturers, tollers and open pilot plants by process step: what each step involves, what to put in a brief, and how many firms on First Tonne list it today.</p>
<p class="mkc-total"><!--mkc:total--></p><div class="mkfind" id="mkfind"><input type="search" id="mkq" placeholder="Search, e.g. chromatography" aria-label="Search process steps" autocomplete="off">
<div class="mkfind-f" id="mkff" hidden><select id="mksc" aria-label="Scale"><option value="">Any scale</option><option value="lab">Lab and kilo</option><option value="pilot">Pilot and demo</option><option value="commercial">Commercial</option></select><select id="mkrg" aria-label="Region"><option value="">Anywhere</option></select></div>
<p class="small mute" id="mkcn" aria-live="polite"></p></div></div></section>
<section class="tight"><div class="wrap prose mkcap">{groups}<p class="mknone" id="mknone" hidden>No process step matches that. Try another word, or <a href="/makers/#new">send a brief</a> and describe it in your own words.</p>
<p class="rnote">Counts are of anonymous capability profiles, built from public sources such as each firm&rsquo;s own website and industry directories. Profiles marked Verified have been checked against the firm&rsquo;s own website or confirmed by the firm. A firm&rsquo;s name is shared only when it says yes to a buyer&rsquo;s brief. Firms are never ranked by payment.</p>
<div class="mkbtns"><a class="btn btn-brief" href="/makers/#new">Send a brief</a></div></div></section>'''
    api = json.load(open(os.path.join(HERE, 'cases_config.json'))).get('matcher_api', '')
    gen.page('/makers/capabilities/', 'Contract manufacturers by process step: capability directory',
             'Find contract manufacturers, CDMOs, tollers and open pilot plants by process step, from fermentation and crystallisation to electrode coating and fill-finish.',
             body, cur='/makers/', head=head, tail=tail + f'\n<script src="/assets/js/capdir.js?v={V}" data-api="{esc(api)}" defer></script>')
    import shutil; shutil.copy(os.path.join(HERE, 'capdir.js'), os.path.join(gen.OUT, 'assets/js/capdir.js'))
    for k, it in C['items'].items():
        routes = ''.join(f'<li><a href="/routes/{r}/">{esc(fam.get(r, r))}</a></li>' for r in it['routes'] if r in fam)
        brief = ''.join(f'<li>{esc(b)}</li>' for b in it['brief'])
        body = f'''<section class="hero lib-hero"><div class="wrap">{subnav('/makers/capabilities/')}
<p class="kick"><a href="/makers/capabilities/">Capability directory</a></p>
<h1 class="display" style="font-size:clamp(34px,5vw,60px)">{esc(it["name"])}: contract manufacturers</h1>
<p class="lede w">{esc(it["what"])}</p>
<div class="mkbtns"><a class="btn btn-brief" href="/makers/?cap={k}#new">Send a brief</a></div></div></section>
<section class="tight"><div class="wrap prose">
<h2>On First Tonne today</h2><!--mkc:cap:{k}-->
<h2>What to put in your brief</h2><ul>{brief}</ul>
<p>One brief goes to every firm whose profile fits. Firms see it without your name; the ones with capacity say so, and you choose whom to meet. It is free.</p>
{f"<h2>Process routes that use it</h2><ul>{routes}</ul>" if routes else ""}
<p class="rnote">Counts are of anonymous capability profiles, built from public sources such as each firm&rsquo;s own website and industry directories. Profiles marked Verified have been checked against the firm&rsquo;s own website or confirmed by the firm. Names are shared only when a firm says yes to a brief.</p>
<div class="mkbtns"><a class="btn btn-brief" href="/makers/?cap={k}#new">Send a brief</a><a class="btn ghost" href="/makers/capabilities/">All capabilities</a></div></div></section>'''
        gen.page(f'/makers/capabilities/{k}/', f'{it["name"]}: contract manufacturers and CDMOs',
                 f'Contract manufacturers for {it["name"].lower()}: what the work involves, what to put in a brief, and how many firms on First Tonne list it, by scale and region.',
                 body, cur='/makers/', head=head, tail=tail)
        urls.append(f'/makers/capabilities/{k}/')
    # For firms (Tesh, 18 Dec 2026: manufacturers, R&D houses, labs, pilot facilities and suppliers): how it works, what
    # buyers see, the firm's own brief link, and what it costs. Linked from every brief and outreach email.
    # The brief itself never mentions cost (Tesh, 17 Dec 2026); this page is where a firm reads it.
    kinds = [
        ('Contract manufacturers, CDMOs, tollers and co-packers', 'Trial runs, scale-up batches and supply, with volumes, growth path and timing stated up front.'),
        ('R&amp;D and process development houses', 'Development work: taking a process or formulation from the bench towards pilot, with the data a manufacturer will need.'),
        ('Analytical and testing labs', 'Characterisation, impurities, stability, release testing and method development, with sample types and turnaround.'),
        ('Pilot plants and scale-up facilities', 'Campaigns on real equipment to prove a step at scale before anyone builds a plant, including open-access and public facilities.'),
        ('Materials and equipment suppliers', 'Coming next: requests for the materials, equipment and consumables a scale-up needs. Claim your profile now and you are ready when it opens.'),
    ]
    kl = ''.join(f'<li><b>{t}.</b> {d}</li>' for t, d in kinds)
    steps = [
        ('Your profile', 'We build an anonymous profile from your public website: what you do (process steps, services or methods), scales, sectors, certifications and region. Buyers see it under a reference code, never your name. Claim it free by signing in with an email address at your company&rsquo;s own domain; it is yours at once and carries the Verified tag.'),
        ('A brief arrives when a project fits', 'When a buyer&rsquo;s brief fits your profile, we email it to the people who manage your profile. Each brief goes to a small handful of firms, not a crowd. You read the whole brief: what is needed, quantities and growth path, timing, quality, and where the project stands.'),
        ('Ask, then answer', 'If something is unclear, ask the buyer a question on the brief; neither side sees who the other is. Then say you are interested, with how it fits, your earliest start and the next step you propose, or pass with a reason in one tap. Please answer within a few days; a brief nobody answers passes to the next firm that fits.'),
        ('The buyer chooses whom to meet', 'When you say you are interested, the buyer sees your name and profile. If they choose you, both sides are introduced by email and you take it from there.'),
        ('A short check later', 'A couple of weeks and a couple of months after an introduction, we ask both sides one or two questions, so briefs keep getting better matched.'),
    ]
    ol = ''.join(f'<li><b>{t}.</b> {d}</li>' for t, d in steps)
    # Firm pricing (Tesh, 18 Dec 2026) is built but switched off: this page keeps the beta wording until
    # gen.FIRM_PRICING_PUBLIC is True, which goes with FIRM_PRICING_ON = "1" in worker/wrangler.toml.
    if getattr(gen, 'FIRM_PRICING_PUBLIC', False):
        costs = """<h2>What it costs</h2>
<p>Claiming your profile, the Verified tag, receiving briefs, reading them, asking questions and saying you are interested are free, and always will be. So is every brief that comes through your own link.</p>
<p>You pay only when a buyer chooses to meet you through a brief we matched. Choose how:</p>
<ul><li><b>With a plan: USD 49 a month, or USD 490 a year.</b> Every introduction is included, with demand insights for your field and more open capacity slots. The first 100 firms keep a founding price of USD 29 a month (USD 290 a year) for as long as they stay subscribed.</li>
<li><b>Without a plan:</b> USD 800 per introduction on a manufacturing, development or pilot brief, USD 200 on a lab test. Your first introduction is free.</li></ul>
<p>Nothing is charged unless a buyer chooses you, and the portal shows the cost before you say yes. You can pay by card, or by invoice and purchase order, and cancel a plan at any time. Payment never changes which briefs reach you or how buyers see you.</p>"""
    else:
        costs = """<h2>What it costs</h2>
<p>Claiming your profile, receiving briefs, reading them, asking questions and saying you are interested are free, and always will be.</p>
<p>During the beta, introductions are free too. After the beta, a modest fee will apply only when a buyer chooses to meet you through a brief we matched, and you receive their contact details. Briefs through your own link stay free. Prices will be published here well in advance, you can pay by card or by invoice and purchase order, and nothing is ever charged without your agreement first.</p>"""
    body = f'''<section class="hero lib-hero"><div class="wrap">{subnav('/makers/for-manufacturers/')}
<p class="kick">For manufacturers, R&amp;D houses, labs and pilot plants</p>
<h1 class="display" style="font-size:clamp(36px,5.5vw,64px)">Real projects, <em>sent to you</em></h1>
<p class="lede w">First Tonne helps start-ups and scale-ups de-risk and accelerate their scale-up. Buyers describe what they need once, in a clear, structured brief, and we send it to the handful of firms whose capabilities, scale and region fit.</p>
<div class="mkbtns"><a class="btn" href="/makers/#firm">Claim or manage your profile</a></div></div></section>
<section class="tight"><div class="wrap prose">
<h2>Who receives briefs</h2><ul>{kl}</ul>
<h2>How it works</h2><ol>{ol}</ol>
<h2>Your own brief link, always free</h2>
<p>Every claimed profile gets its own brief link and a Verified badge for your website, email signature and replies to enquiries. A brief sent through your link comes to you first and only. Nobody else sees it for about one working day, or for as long as you are talking, once you say you are interested. You can ask once for one more day, and passing releases it straight away. If you pass or let the time run out, the buyer may send it to other firms that fit. Briefs through your own link are free to you, during the beta and after it.</p>
<p>Why it helps you: the buyer&rsquo;s vague enquiry becomes a usable brief, with quantities, steps, materials, hazards and timing, before it reaches your inbox. Questions and answers stay structured on the brief, and you can see how many enquiries your link brings.</p>
{costs}
<h2>What makes a brief worth reading</h2>
<ul><li>Every brief states what is needed, the quantity with its unit, the scale, the timing and the region before it can be sent.</li>
<li>Our editor turns the buyer&rsquo;s facts into a clear, plain brief, and the buyer approves every word. Numbers come only from the buyer.</li>
<li>Many briefs show the growth path from this job to full scale, how the project is funded and when the buyer plans to decide.</li>
<li>Briefs are screened before they go out. If one is not a real project, tap &ldquo;not a real project&rdquo; and we review the buyer.</li>
<li>Every brief is non-binding on both sides until you agree terms directly.</li></ul>
<h2>Free with your claimed profile</h2>
<ul><li><b>Open capacity board.</b> Post free time on your lines, pilot units, instruments or team: the steps, scale, dates, equipment and a short note. Buyers browse the board under your reference code and can start a brief from your slot. Each slot leaves the board at its end date or after 60 days, with a reminder to renew, so buyers never see stale capacity.</li>
<li><b>Funding calls in your field.</b> Your portal lists open grants and loans that fit your sectors and country, with the next deadline. Some fund firms like yours directly; many fund start-ups that will need you, so they are leads too.</li></ul>
<h2>Your profile</h2>
<p>Once you have claimed your profile you can correct it, add capacity and certifications, and choose where briefs are sent. If your sign-in email is not at your company&rsquo;s own domain, we check your claim by hand, usually within one working day. To have your profile removed, email <a href="mailto:hello@firsttonne.com">hello@firsttonne.com</a> and we take it down.</p>
<p>Profiles are never ranked by payment, and any sponsored placement will always be labelled.</p>
<div class="mkbtns"><a class="btn" href="/makers/#firm">Claim or manage your profile</a><a class="btn ghost" href="/makers/capabilities/">See the capability directory</a></div>
</div></section>'''
    gen.page('/makers/for-manufacturers/', 'For manufacturers, R&D houses, labs and pilot plants: how First Tonne briefs work',
             'How First Tonne sends contract manufacturers, CDMOs, R&D houses, analytical labs and pilot plants structured briefs from start-ups and scale-ups: your own free brief link, how introductions work, and what it costs.',
             body, cur='/makers/', head=head, tail=tail)
    urls.append('/makers/for-manufacturers/')
    return urls
