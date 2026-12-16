# Answer pages: short, sourced answers to the questions people ask about scaling deep tech.
# Loaded from source/answers.json and built to /answers/ by ask.py. Every figure in an answer must come
# from a finding already in source/evidence.json (or a source listed in answers.json's own source_list);
# load() refuses to run if an evidence id, case slug or chapter number does not resolve.
import os, json, glob, html, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
def esc(x): return html.escape(str(x), quote=True)

def load(nchap):
    d = json.load(open(os.path.join(HERE, 'answers.json'), encoding='utf-8'))
    EV = {e['id']: e for e in json.load(open(os.path.join(HERE, 'evidence.json'), encoding='utf-8'))['evidence']}
    CASES = {}
    for p in sorted(glob.glob(os.path.join(HERE, 'cases', '*.json'))):
        c = json.load(open(p, encoding='utf-8'))
        CASES[c['slug']] = c
    groups = {g['id']: g['title'] for g in d['groups']}
    seen = set()
    for a in d['answers']:
        assert a['slug'] not in seen, f'answers: duplicate slug {a["slug"]}'
        seen.add(a['slug'])
        assert a['group'] in groups, f'{a["slug"]}: unknown group {a["group"]}'
        assert a['question'].endswith('?'), f'{a["slug"]}: the question must end in a question mark'
        n = len(a['short'].split())
        assert 30 <= n <= 110, f'{a["slug"]}: short answer is {n} words'
        for e in a['evidence']:
            assert e in EV or e in d.get('source_list', {}), f'{a["slug"]}: unknown source {e}'
        for c in a.get('cases', []):
            assert c in CASES, f'{a["slug"]}: unknown case {c}'
        for ch in a.get('chapters', []):
            assert 1 <= ch <= nchap, f'{a["slug"]}: chapter {ch}'
    return d, EV, CASES

def src_of(d, EV, sid):
    """A source record for an id, whether it is a finding in evidence.json or a bare source in answers.json."""
    if sid in EV:
        e = EV[sid]
        return e['publisher'], e['title'], e.get('year', ''), e['url'], e['finding']
    s = d['source_list'][sid]
    return s['publisher'], s['title'], s.get('year', ''), s['url'], ''

def build_pages(gen, OUT, SITE, head, api, ch_url):
    d, EV, CASES = load(len(gen.CHS))
    groups = d['groups']
    byg = {g['id']: [] for g in groups}
    for a in d['answers']: byg[a['group']].append(a)

    for a in d['answers']:
        url = f'/answers/{a["slug"]}/'
        pts = ''.join(f'<li>{esc(p)}</li>' for p in a['points'])
        srcs = ''
        for sid in a['evidence']:
            pub, title, year, surl, finding = src_of(d, EV, sid)
            srcs += (f'<li><a href="{esc(surl)}" rel="noopener">{esc(title)}</a>, {esc(pub)}'
                     + (f', {esc(year)}' if year else '') + (f'<br><span class="mute small">{esc(finding)}</span>' if finding else '') + '</li>')
        cl = ''.join(f'<li><a href="/cases/{esc(c)}/">{esc(CASES[c]["title"])}</a> &mdash; {esc(CASES[c]["org"])}, {esc(CASES[c]["country"])}</li>' for c in a.get('cases', []))
        chl = ''.join(f'<li><a href="{ch_url(n)}">Chapter {n}. {esc(gen.CHS[n - 1])}</a></li>' for n in a.get('chapters', []))
        tl = ''.join(f'<li><a href="{esc(u)}">{esc(t)}</a></li>' for t, u in a.get('tools', []))
        qs = urllib.parse.quote(a['question'])
        ask = f'<p><a class="btn" href="/ask/?q={qs}">Ask about your own project</a></p>' if api else ''
        rel = [x for x in byg[a['group']] if x['slug'] != a['slug']][:4]
        rl = ''.join(f'<li><a href="/answers/{esc(x["slug"])}/">{esc(x["question"])}</a></li>' for x in rel)
        body = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick"><a href="/answers/">Answers</a> &middot; {esc(dict((g["id"], g["title"]) for g in groups)[a["group"]])}</p>
<h1 class="display" style="font-size:clamp(30px,4.2vw,52px)">{esc(a["question"])}</h1>
<p class="lede w">{esc(a["short"])}</p>{ask}</div></section>
<section class="tight"><div class="wrap prose">
<h2>What it means for your project</h2><ul>{pts}</ul>
<h2>Where this comes from</h2><ul>{srcs}</ul>
{f"<h2>Cases in the library</h2><ul>{cl}</ul>" if cl else ""}
{f"<h2>Read more</h2><ul>{chl}</ul>" if chl else ""}
{f"<h2>Tools</h2><ul>{tl}</ul>" if tl else ""}
{f"<h2>Related questions</h2><ul>{rl}</ul>" if rl else ""}
<p class="rnote">Every figure on this page comes from the source named beside it. Nothing here is modelled or estimated, and an average is not a forecast for your project. <a href="/cases/method/">How we check</a>.</p>
</div></section>'''
        ld = [{'@context': 'https://schema.org', '@type': 'QAPage', 'mainEntity': {
            '@type': 'Question', 'name': a['question'], 'url': SITE + url,
            'acceptedAnswer': {'@type': 'Answer', 'text': a['short'], 'url': SITE + url}}}]
        gen.page(url, a['question'], a['short'][:300], body, cur='/answers/', head=head, ld=ld)

    rows = ''
    for g in groups:
        items = ''.join(f'<li><a href="/answers/{esc(a["slug"])}/">{esc(a["question"])}</a></li>' for a in byg[g['id']])
        rows += f'<div class="rcard agrp"><span class="rc-k">{len(byg[g["id"]])} answers</span><h2>{esc(g["title"])}</h2><ul>{items}</ul></div>'
    faq = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': a['question'], 'acceptedAnswer': {'@type': 'Answer', 'text': a['short']}} for a in d['answers']]}
    body = f'''<section class="hero lib-hero"><div class="wrap">
<p class="kick">Answers &middot; {len(d["answers"])} questions</p>
<h1 class="display" style="font-size:clamp(40px,6vw,76px)">Straight <em>answers</em>, with the source</h1>
<p class="lede w">{esc(d["about"])}</p></div></section>
<section class="tight"><div class="wrap"><div class="rcards agrid2">{rows}</div>
<p class="rnote">If your question is not here, the assistant answers from the same sources plus the full text of the books and {len(glob.glob(os.path.join(HERE, "cases", "*.json")))} coded cases.</p></div></section>'''
    feed = {'name': 'First Tonne answers', 'url': SITE + '/answers/', 'license': 'https://creativecommons.org/licenses/by/4.0/',
            'about': d['about'], 'count': len(d['answers']),
            'records': [{'slug': a['slug'], 'question': a['question'], 'answer': a['short'], 'url': SITE + f'/answers/{a["slug"]}/',
                         'group': a['group'], 'points': a['points'],
                         'sources': [dict(zip(('publisher', 'title', 'year', 'url', 'finding'), src_of(d, EV, x)), id=x) for x in a['evidence']],
                         'cases': [{'slug': c, 'title': CASES[c]['title'], 'url': SITE + f'/cases/{c}/'} for c in a.get('cases', [])]}
                        for a in d['answers']]}
    os.makedirs(OUT + '/answers', exist_ok=True)
    json.dump(feed, open(OUT + '/answers/answers.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    ds = {'@type': 'Dataset', '@id': SITE + '/answers/#dataset', 'name': 'Sourced answers on scaling deep tech', 'url': SITE + '/answers/',
          'description': f'{len(d["answers"])} questions about scaling deep tech, each answered in a short paragraph that carries the figure and names the study, audit or investigation it comes from.',
          'creator': {'@id': SITE + '/#person'}, 'license': 'https://creativecommons.org/licenses/by/4.0/', 'isAccessibleForFree': True,
          'keywords': ['scale-up', 'deep tech', 'cost overrun', 'contingency', 'ramp-up', 'base rates', 'process safety'],
          'distribution': [{'@type': 'DataDownload', 'encodingFormat': 'application/json', 'contentUrl': SITE + '/answers/answers.json'}]}
    gen.page('/answers/', 'Answers: sourced figures on scaling deep tech',
             'Short, sourced answers to the questions people ask about scaling deep tech: cost overruns on first plants, contingency, ramp-up time, failure rates, public funding and process safety. Every figure is cited.',
             body, cur='/answers/', head=head, ld=[faq, ds])

    sm_path = OUT + '/sitemap.xml'
    if os.path.exists(sm_path):
        sm = open(sm_path).read()
        for u in ['/answers/'] + [f'/answers/{a["slug"]}/' for a in d['answers']]:
            if f'<loc>{SITE}{u}</loc>' not in sm: sm = sm.replace('</urlset>', f'<url><loc>{SITE}{u}</loc></url>\n</urlset>')
        open(sm_path, 'w').write(sm)
    return d


def example_card(gen, slug, kick, tail_html='', ch_url=None):
    """One real answer from the library, rendered in full, so a visitor can see what an answer looks like
       before they commit a question to a text box. Nothing here is generated: it is the answer page's own
       content, with its own sources. Returns '' if the slug is not in the library."""
    d, EV, CASES = load(len(gen.CHS))
    a = next((x for x in d['answers'] if x['slug'] == slug), None)
    if a is None: return ''
    pts = ''.join(f'<li>{esc(p)}</li>' for p in a['points'])
    srcs = ''
    for sid in a['evidence']:
        pub, title, year, surl, finding = src_of(d, EV, sid)
        srcs += (f'<li><a href="{esc(surl)}" rel="noopener">{esc(title)}</a>, {esc(pub)}'
                 + (f', {esc(year)}' if year else '') + '</li>')
    cl = ''.join(f'<li><a href="/cases/{esc(c)}/">{esc(CASES[c]["title"])}</a></li>' for c in a.get('cases', []))
    return f'''<section class="alt tight"><div class="wrap">
<p class="kick">{esc(kick)}</p>
<h2 class="big mb0">What an answer<br><em>looks like.</em></h2>
<div class="exa">
<h3 class="exa-q">{esc(a["question"])}</h3>
<p class="exa-a">{esc(a["short"])}</p>
<div class="exa-g">
<div><h4>What it means for your project</h4><ul>{pts}</ul></div>
<div><h4>Where this comes from</h4><ul class="exa-s">{srcs}</ul>
{f"<h4>Cases in the library</h4><ul>{cl}</ul>" if cl else ""}</div>
</div>
<p class="small mute mb0">Every answer carries its sources like this, and nothing on the site states a figure that is not in one of them. <a href="/answers/{esc(a["slug"])}/">Read this answer in full</a> &middot; <a href="/answers/">All {len(d["answers"])} answers</a></p>
</div>{tail_html}</div></section>'''
