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
    items = [('/makers/', 'Briefs and profiles'), ('/makers/capabilities/', 'Capability directory')]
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
        cards = ''.join(f'<li><a href="/makers/capabilities/{k}/"><b>{esc(C["items"][k]["name"])}</b><span class="mkc-n"><!--mkc:n:{k}--></span></a></li>' for k in keys)
        groups += f'<h2>{esc(g)}</h2><ul class="mkcap-list">{cards}</ul>'
    body = f'''<section class="hero lib-hero"><div class="wrap">{subnav('/makers/capabilities/')}
<p class="kick">Manufacturers &middot; Capability directory</p>
<h1 class="display" style="font-size:clamp(36px,5.5vw,68px)">Who can <em>make</em> it</h1>
<p class="lede w">Contract manufacturers, tollers and open pilot plants by process step: what each step involves, what to put in a brief, and how many firms on First Tonne list it today.</p>
<p class="mkc-total"><!--mkc:total--></p></div></section>
<section class="tight"><div class="wrap prose mkcap">{groups}
<p class="rnote">Counts are of anonymous capability profiles, built from each firm&rsquo;s own public website and checked by hand. A firm&rsquo;s name is shared only when it says yes to a buyer&rsquo;s brief. Firms are never ranked by payment.</p>
<p><a class="btn" href="/makers/#new">Send a brief</a></p></div></section>'''
    gen.page('/makers/capabilities/', 'Contract manufacturers by process step: capability directory',
             'Find contract manufacturers, CDMOs, tollers and open pilot plants by process step, from fermentation and crystallisation to electrode coating and fill-finish.',
             body, cur='/makers/', head=head, tail=tail)
    for k, it in C['items'].items():
        routes = ''.join(f'<li><a href="/routes/{r}/">{esc(fam.get(r, r))}</a></li>' for r in it['routes'] if r in fam)
        brief = ''.join(f'<li>{esc(b)}</li>' for b in it['brief'])
        body = f'''<section class="hero lib-hero"><div class="wrap">{subnav('/makers/capabilities/')}
<p class="kick"><a href="/makers/capabilities/">Capability directory</a></p>
<h1 class="display" style="font-size:clamp(34px,5vw,60px)">{esc(it["name"])}: contract manufacturers</h1>
<p class="lede w">{esc(it["what"])}</p>
<p><a class="btn" href="/makers/?cap={k}#new">Send a brief for {esc(it["name"].lower())}</a></p></div></section>
<section class="tight"><div class="wrap prose">
<h2>On First Tonne today</h2><!--mkc:cap:{k}-->
<h2>What to put in your brief</h2><ul>{brief}</ul>
<p>One brief goes to every firm whose profile fits. Firms see it without your name; the ones with capacity say so, and you choose whom to meet. It is free.</p>
{f"<h2>Process routes that use it</h2><ul>{routes}</ul>" if routes else ""}
<p class="rnote">Counts are of anonymous capability profiles, built from each firm&rsquo;s own public website and checked by hand. Names are shared only when a firm says yes to a brief.</p>
<p><a class="btn" href="/makers/?cap={k}#new">Send a brief</a> <a class="btn ghost" href="/makers/capabilities/">All capabilities</a></p></div></section>'''
        gen.page(f'/makers/capabilities/{k}/', f'{it["name"]}: contract manufacturers and CDMOs',
                 f'Contract manufacturers for {it["name"].lower()}: what the work involves, what to put in a brief, and how many firms on First Tonne list it, by scale and region.',
                 body, cur='/makers/', head=head, tail=tail)
        urls.append(f'/makers/capabilities/{k}/')
    return urls
