# Builds the interactive web edition of First of a Kind at /read/.
# Run after gen.py:  python3 read.py [path to extracted manuscript-source tar, default /tmp/src]
# It imports gen.py (which rebuilds the whole site), then adds /read/ pages, read.css, read.js,
# the serif web fonts and the search index, and rewrites the sitemap.
import os, sys, re, json, html, importlib.util, math
from bs4 import BeautifulSoup, NavigableString

MS = sys.argv[1] if len(sys.argv) > 1 else '/tmp/src'
BK = sys.argv[2] if len(sys.argv) > 2 else 'foak'  # foak | pilot | lab | digest
BOOKCFG = {
    'foak': dict(slug='', title='First of a Kind', hot='Kind', img=None, col='#FF4D1C', page='/book/'),
    'pilot': dict(slug='pilot-optional', title='Pilot Optional', hot='Optional', img='pilot-optional', col='#FFC531', page='/books/pilot-optional/'),
    'lab': dict(slug='it-works-in-the-lab', title='It Works in the Lab', hot='Lab', img='it-works-in-the-lab', col='#33C6FF', page='/books/it-works-in-the-lab/'),
    'digest': dict(slug='scaling-sold-separately', title='Scaling Sold Separately', hot='Separately', img='scaling-sold-separately', col='#2EE6A6', page='/books/scaling-sold-separately/'),
}[BK]
FOAK = BK == 'foak'
RP = '/read/' + (BOOKCFG['slug'] + '/' if BOOKCFG['slug'] else '')  # this book's reading root
BT_TITLE = BOOKCFG['title']
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gen  # builds the main site into gen.OUT
OUT = gen.OUT; SITE = gen.SITE; CFG = gen.CFG
os.environ['BOOKMODE'] = 'web'
spec = importlib.util.spec_from_file_location('bookbuild', os.path.join(MS, 'build.py'))
bb = importlib.util.module_from_spec(spec)
_cwd = os.getcwd(); os.chdir(MS); spec.loader.exec_module(bb)

V = '3'  # bump to bust caches of read.css / read.js
PARTS = bb.PARTS
ROMAN = {k: v[0] for k, v in PARTS.items()}

def esc(x): return html.escape(x, quote=True)
def slugify(t): return re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')
def part_of(n): return max(k for k in PARTS if k <= n)

# ---------------- sections of the book ----------------
SECS = []  # dicts: key, slug, file, kind, num, title, short
def md_title(fn):
    for l in open(fn, encoding='utf-8'):
        if l.startswith('# '): return l[2:].strip()
SECS.append(dict(key='preface', slug='preface', file='front/preface.md', kind='front', num=None, title='Preface'))
NCH = len([f for f in os.listdir('src') if re.match(r'ch\d\d\.md$', f)])
for n in range(1, NCH + 1):
    t = re.sub(r'^Chapter \d+\.\s*', '', md_title(f'src/ch{n:02d}.md'))
    SECS.append(dict(key=f'ch{n:02d}', slug=f'{n:02d}-{slugify(t)}', file=f'src/ch{n:02d}.md', kind='chapter', num=n, title=t))
BACK = (('lastword', 'a-last-word', 'front/lastword.md', 'A last word'), ('toolkit', 'toolkit', 'src/z_toolkit.md', 'Toolkit'), ('glossary', 'glossary', 'src/z_glossary.md', 'Glossary'),
        ('cases', 'case-appendix', 'src/z_case_appendix.md', 'Case appendix'), ('cases', 'case-appendix', 'src/z_cases.md', 'Case appendix'),
        ('osprey', 'project-osprey', 'src/z_osprey.md', 'Project Osprey at every gate'), ('research', 'the-research', 'src/z_research.md', 'The research behind the book'),
        ('further', 'further-reading', 'src/z_further.md', 'Further reading'),
        ('gofurther', 'go-further', 'front/gofurther.md', 'Go further'), ('about', 'about-the-author', 'front/about.md', 'About the author'))
for key, slug, f, t in BACK:
    if FOAK and key in ('lastword', 'further'): continue
    if not os.path.exists(f) or any(x['key'] == key for x in SECS): continue
    SECS.append(dict(key=key, slug=slug, file=f, kind='back', num=None, title=md_title(f) or t))
BACKKEYS = [x['key'] for x in SECS if x['kind'] == 'back']
BYKEY = {s['key']: s for s in SECS}
def url(key): return f"{RP}{BYKEY[key]['slug']}/"
def churl(n): return url(f'ch{int(n):02d}')
def label(s): return f"{s['num']:02d}" if s['num'] else ''

# ---------------- gate map from Tool 2 ----------------
tk = open('src/z_toolkit.md', encoding='utf-8').read() if FOAK else ''
GATES = []  # (letter, title, items[(text, [chapters])])
for m in re.finditer(r'^### Gate ([A-E])\. (.+?)\n(.*?)(?=^###|^## |\Z)', tk, re.S | re.M):
    items = []
    for li in re.findall(r'^- \[ \] (.+)$', m.group(3), re.M):
        chs = []
        mm = re.search(r'\(Ch ([\d, ]+)\)\.?$', li)
        if mm: chs = [int(x) for x in re.findall(r'\d+', mm.group(1))]
        items.append((li, chs))
    GATES.append((m.group(1), m.group(2).strip(), items))
GATE_Q = {l: q for l, t, q in gen.GATES}
CH_GATES = {}
for l, t, items in GATES:
    for _, chs in items:
        for c in chs: CH_GATES.setdefault(c, set()).add(l)
# cases from the appendix table
ca = open('src/z_case_appendix.md', encoding='utf-8').read() if FOAK else ''
CASES = []
for m in re.finditer(r'^\| (\d+) \| (.+?) \| (.+?) \| ([\d, ]+) \|$', ca, re.M):
    CASES.append((int(m.group(1)), m.group(2).strip(), m.group(3).strip(), [int(x) for x in re.findall(r'\d+', m.group(4))]))
CH_CASES = {}
for i, nm, st, chs in CASES:
    for c in chs: CH_CASES.setdefault(c, []).append((i, nm))

# ---------------- web-specific post-processing ----------------
BOXTYPES = [('wnty', 'What nobody tells you', 'what-nobody-tells-you'), ('fieldnote', 'Field note', 'field-notes'),
            ('counter', 'Counterpoint', 'counterpoints'), ('ailens', 'AI lens', 'ai-lens'),
            ('stake', 'Stakeholder box', 'stakeholder-boxes'), ('gate', 'Gate check', 'gate-checks'), ('case', 'Case', 'cases')]
BT = {k: (n, a) for k, n, a in BOXTYPES}
def boxtype(el):
    c = el.get('class') or []
    if 'wnty' in c: return 'wnty'
    if 'fieldnote' in c: return 'fieldnote'
    for k in ('counter', 'ailens', 'stake', 'gate', 'case'):
        if 'sec-' + k in c: return k
    if 'casebox' in c: return 'case'
    return None

LINKRE = re.compile(r'\b(Chapters?|Ch)\s+(\d{1,2})((?:\s*(?:,|and|or|to|–)\s*\d{1,2}(?!\d))*)|\bGate ([A-E])\b|\bTool ([1-5])\b|\b(Case appendix|Toolkit|Glossary)\b')
def crosslink(s, cur_key):
    for t in list(s.find_all(string=True)):
        if t.parent is None or t.find_parent(['a', 'h1', 'script', 'style', 'button']): continue
        txt = str(t)
        if not LINKRE.search(txt): continue
        frag = []; pos = 0
        for m in LINKRE.finditer(txt):
            frag.append(esc(txt[pos:m.start()])); pos = m.end()
            if m.group(1):
                whole = m.group(0)
                def numlink(mm):
                    n = int(mm.group(0))
                    if not 1 <= n <= NCH or f'ch{n:02d}' == cur_key: return mm.group(0)
                    return f'<a class="xr" href="{churl(n)}">{n}</a>'
                head = esc(m.group(1)) + ' '
                rest = whole[len(m.group(1)):].lstrip()
                frag.append(head + re.sub(r'\d{1,2}', numlink, esc(rest)))
            elif m.group(4):
                frag.append(f'<a class="xr xg" href="/read/gates/#gate-{m.group(4).lower()}">Gate {m.group(4)}</a>')
            elif m.group(5):
                frag.append(m.group(0) if cur_key == 'toolkit' or 'toolkit' not in BYKEY else f'<a class="xr" href="{url("toolkit")}#tool-{m.group(5)}">Tool {m.group(5)}</a>')
            else:
                k = {'Case appendix': 'cases', 'Toolkit': 'toolkit', 'Glossary': 'glossary'}[m.group(6)]
                frag.append(m.group(0) if k == cur_key or k not in BYKEY else f'<a class="xr" href="{url(k)}">{m.group(0)}</a>')
        frag.append(esc(txt[pos:]))
        t.replace_with(BeautifulSoup(''.join(frag), 'html.parser'))

def tab_link(s, box, k):
    tl = box.find(class_='tl')
    if tl is None or not FOAK: return
    name, anchor = BT[k]
    a = s.new_tag('a', attrs={'class': 'boxall', 'href': f'/read/boxes/#{anchor}', 'title': f'See every {name.lower()} in the book'})
    a.string = 'All in the book'
    box.append(a)

def webify(s, sec, boxes, entries):
    key = sec['key']
    # footnotes: inline span.fn -> tap-to-open note
    for i, fn in enumerate(s.find_all('span', class_='fn'), 1):
        w = s.new_tag('span', attrs={'class': 'fnw'})
        b = s.new_tag('button', attrs={'class': 'fnb', 'type': 'button', 'aria-expanded': 'false', 'aria-label': f'Note {i}'}); b.string = str(i)
        fn.replace_with(w); w.append(b); fn['role'] = 'note'; w.append(fn)
    for u in s.find_all('span', class_='url'): u.decompose()
    for a in s.find_all('a', href=True):
        if a['href'].startswith('http'): a['rel'] = 'noopener'; a['target'] = '_blank'
    # tables: no print colgroups; scroll wrapper
    for cg in s.find_all('colgroup'): cg.decompose()
    for t in s.find_all('table'):
        w = s.new_tag('div', attrs={'class': 'tw', 'tabindex': '0', 'role': 'region', 'aria-label': 'Table'}); t.wrap(w)
    # sources collapse
    for h in s.find_all('h2', class_='srch'):
        ul = h.find_next_sibling('ul')
        d = s.new_tag('details', attrs={'class': 'srcs'}); sm = s.new_tag('summary')
        h.insert_before(d); sm.append(h.extract()); d.append(sm)
        if ul is not None: d.append(ul.extract())
    # ids for tool / gate / case headings
    if key == 'toolkit':
        for h in s.find_all('h2'):
            m = re.match(r'Tool (\d)\.', h.get_text())
            if m: h['id'] = f'tool-{m.group(1)}'
        for h in s.find_all('h3'):
            m = re.match(r'Gate ([A-E])\.', h.get_text())
            if m: h['id'] = f'gate-{m.group(1).lower()}'
    if key == 'cases':
        for h in s.find_all('h2'):
            m = re.match(r'(\d+)\. ', h.get_text())
            if m: h['id'] = f'case-{m.group(1)}'
    # chapter / case columns in glossary and case tables become links
    if key in ('glossary', 'cases'):
        for t in s.find_all('table'):
            hdr = [th.get_text().strip() for th in t.find_all('th')]
            if 'Chapter' not in hdr: continue
            ci = hdr.index('Chapter')
            for tr in t.find_all('tr'):
                tds = tr.find_all('td')
                if len(tds) > ci:
                    nums = re.findall(r'\d+', tds[ci].get_text())
                    tds[ci].clear()
                    tds[ci].append(BeautifulSoup(', '.join(f'<a class="xr" href="{churl(n)}">{n}</a>' for n in nums), 'html.parser'))
                if key == 'cases' and tds:
                    n = tds[0].get_text().strip()
                    if n.isdigit():
                        nm = tds[1]; inner = nm.decode_contents(); nm.clear()
                        nm.append(BeautifulSoup(f'<a href="#case-{n}">{inner}</a>', 'html.parser'))
    # task lists -> real, remembered checkboxes
    for i, ul in enumerate(s.find_all('ul', class_='checklist')):
        for j, li in enumerate(ul.find_all('li', recursive=False)):
            bx = li.find('span', class_='box')
            cid = f'{key}-{i}-{j}'
            inp = s.new_tag('input', attrs={'type': 'checkbox', 'class': 'ck', 'data-k': cid, 'id': 'ck-' + cid})
            lab = s.new_tag('label', attrs={'for': 'ck-' + cid})
            for c in list(li.contents):
                if c is bx: continue
                lab.append(c.extract())
            if bx: bx.decompose()
            li.append(inp); li.append(lab)
    crosslink(s, key)
    # boxes: ids, "all in the book" links, gate chips, collect for the box index and search
    counts = {}
    for el in s.find_all(['div', 'blockquote']):
        k = boxtype(el)
        if not k or el.find_parent(class_=['wnty', 'fieldnote', 'sec-counter', 'sec-ailens', 'sec-stake', 'sec-gate', 'sec-case', 'casebox']): continue
        if 'who' in (el.get('class') or []): continue
        counts[k] = counts.get(k, 0) + 1
        bid = f'{BT[k][1]}' + (f'-{counts[k]}' if counts[k] > 1 else '')
        el['id'] = bid
        q = el.find(class_='q')
        title = q.get_text(' ', strip=True) if q else ''
        body_txt = el.get_text(' ', strip=True)
        for lab in (BT[k][0], 'composite', 'All in the book'):
            pass
        if not title:
            ps = [p for p in el.find_all(['p', 'li']) if 'fnhead' not in (p.get('class') or [])]
            first = ps[0].get_text(' ', strip=True) if ps else ''
            m = re.match(r'(.{20,160}?[.?!])(\s|$)', first)
            title = m.group(1) if m else first[:150]
        roles = {}
        if k == 'stake':
            for li in el.select('ul.rows > li'):
                bdg = li.find(class_='badge'); v = li.find(class_='v')
                if bdg and v: roles[bdg.get_text().strip()] = v.decode_contents()
        if k == 'gate' and sec['num'] and sec['num'] in CH_GATES:
            gs = sorted(CH_GATES[sec['num']])
            p = s.new_tag('p', attrs={'class': 'feeds'})
            p.append(BeautifulSoup('Feeds ' + ' '.join(f'<a class="chip" href="/read/gates/#gate-{g.lower()}">Gate {g}</a>' for g in gs) + ' <span>in the Five Gates</span>', 'html.parser'))
            el.append(p)
        tab_link(s, el, k)
        boxes.append(dict(type=k, sec=key, id=bid, title=title, roles=roles))
    # search entries: split at non-box h2s and at boxes
    def push(head, anchor, nodes):
        txt = ' '.join(n.get_text(' ', strip=True) if hasattr(n, 'get_text') else str(n).strip() for n in nodes)
        txt = re.sub(r'\s+', ' ', txt).replace('All in the book', '').strip()
        if txt: entries.append(dict(u=f"{url(key)}" + (f'#{anchor}' if anchor else ''), s=key, h=head, t=txt))
    cur_h, cur_a, buf = (sec['title'], '', [])
    for el in list(s.children):
        if getattr(el, 'name', None) == 'h2' and 'srch' not in (el.get('class') or []):
            push(cur_h, cur_a, buf); cur_h, cur_a, buf = el.get_text(' ', strip=True), el.get('id', ''), []
        elif getattr(el, 'name', None) in ('div', 'blockquote') and boxtype(el):
            k = boxtype(el); q = el.find(class_='q')
            push(BT[k][0] + (': ' + q.get_text(' ', strip=True) if q else ''), el.get('id', ''), [el])
        elif getattr(el, 'name', None) == 'details':
            continue
        elif getattr(el, 'name', None) == 'h1':
            continue
        else:
            buf.append(el)
    push(cur_h, cur_a, buf)
    return s

# ---------------- build every section ----------------
BOXES = []; ENTRIES = []; HTML = {}; META = {}
for sec in SECS:
    text = bb.typo(open(sec['file'], encoding='utf-8').read())
    s, run = bb.process(bb.md2html(text), 'chapter' if sec['kind'] == 'chapter' else sec['kind'], sec['num'], print_mode=True)
    if sec['key'] == 'preface':
        for p in s.find_all('p'):
            pass
    hook = s.find('p', class_='hook')
    h1 = s.find('h1')
    if sec['kind'] != 'chapter' and h1 is not None:
        h1['class'] = 'chtitle plain'
        t = h1.get_text(); h1.clear()
        tag = s.new_tag('span', attrs={'class': 'optag'}); tag.string = 'Front matter' if sec['kind'] == 'front' else 'Back matter'
        nm = s.new_tag('span', attrs={'class': 'chname'}); nm.string = t
        h1.append(tag); h1.append(nm)
        fp = h1.find_next_sibling('p')
        if fp is not None and sec['key'] in ('preface',): fp['class'] = (fp.get('class') or []) + ['hook']
    hook = s.find('p', class_='hook')
    words = len(s.get_text(' ').split())
    first_p = hook or s.find('p')
    desc = first_p.get_text(' ', strip=True) if first_p else sec['title']
    webify(s, sec, BOXES, ENTRIES)
    secs = [(h.get('id'), h.get_text(' ', strip=True)) for h in s.find_all('h2', recursive=False) if h.get('id') and 'srch' not in (h.get('class') or [])]
    if sec['key'] == 'toolkit':
        secs = [(h['id'], h.get_text(' ', strip=True)) for h in s.find_all('h2') if h.get('id', '').startswith('tool-')]
    META[sec['key']] = dict(words=words, mins=max(1, round(words / 230)), desc=desc, hook=hook.get_text(' ', strip=True) if hook else '', toc=secs)
    HTML[sec['key']] = s
os.chdir(_cwd)

# ---------------- fonts ----------------
from fontTools import subset
if FOAK:
  fdir = os.path.join(OUT, 'assets/fonts'); os.makedirs(fdir, exist_ok=True)
  SS = os.path.join(MS, 'fonts/source-serif-4.005_Desktop/TTF/')
  uni = list(range(0x20, 0x7f)) + list(range(0xa0, 0x180)) + [0x2018, 0x2019, 0x201c, 0x201d, 0x2013, 0x2014, 0x2026, 0x2022, 0x2192, 0x2190, 0x00b7, 0x2212, 0x2009, 0x202f, 0x2002, 0x20ac, 0x2122, 0x2264, 0x2265, 0x00d7, 0x2248]
  for nm, f in (('serif-400', 'SourceSerif4-Regular.ttf'), ('serif-400i', 'SourceSerif4-It.ttf'), ('serif-600', 'SourceSerif4-Semibold.ttf'), ('serif-600i', 'SourceSerif4-SemiboldIt.ttf')):
      o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'onum', 'pnum', 'lnum', 'tnum']
      ft = subset.load_font(SS + f, o); sb = subset.Subsetter(o); sb.populate(unicodes=uni); sb.subset(ft); subset.save_font(ft, os.path.join(fdir, nm + '.woff2'), o)

# ---------------- page chrome ----------------
ORDER = [s['key'] for s in SECS]
HEAD = (f'\n<link rel="preload" href="/assets/fonts/serif-400.woff2" as="font" type="font/woff2" crossorigin>'
        f'\n<link rel="stylesheet" href="/assets/css/read.css?v={V}">'
        '\n<script>try{var p=JSON.parse(localStorage.getItem("fok-prefs")||"{}");document.documentElement.dataset.theme=p.theme||"night";document.documentElement.style.setProperty("--fs",(p.fs||19)+"px")}catch(e){}</script>')
TAIL = f'\n<script src="/assets/js/read.js?v={V}" defer></script>'
ICON_SEARCH = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>'
ICON_TOC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>'

def toc_nav(cur):
    def li(key, text, num=''):
        s = BYKEY[key]; on = key == cur
        sub = ''
        if on and META[key]['toc']:
            sub = '<ol class="tsub">' + ''.join(f'<li><a href="#{a}">{esc(t)}</a></li>' for a, t in META[key]['toc']) + '</ol>'
        return (f'<li{" class=on" if on else ""}><a href="{url(key)}"' + (' aria-current="page"' if on else '') +
                f'>{f"<span class=n>{num}</span>" if num else ""}<span class=t>{esc(text)}</span></a>{sub}</li>')
    WAYS = (('home', '/read/', 'Start here'), ('gates', '/read/gates/', 'Tesh’s Five Gates'), ('roles', '/read/by-role/', 'Read by role'), ('boxes', '/read/boxes/', 'Box index')) if FOAK else \
           (('home', RP, 'Start here'), ('gates', '/read/gates/', 'Tesh’s Five Gates'), ('series', '/library/', 'All four books'))
    h = ['<div class="tin">', f'<p class="tk">{BT_TITLE}</p>',
         '<ul class="tways">' + ''.join(f'<li><a href="{u}"' + (' aria-current="page"' if cur == k else '') + f'>{t}</a></li>' for k, u, t in WAYS) + '</ul>',
         '<ul class="tl0">' + li('preface', 'Preface') + '</ul>']
    for n in range(1, NCH + 1):
        if n in PARTS:
            r, nm = PARTS[n]
            if n > 1: h.append('</ol>')
            h.append(f'<p class="tp"><span>Part {r}</span>{esc(nm)}</p><ol class="tl1">')
        h.append(li(f'ch{n:02d}', BYKEY[f'ch{n:02d}']['title'], f'{n:02d}'))
    h.append('</ol><p class="tp"><span>Back matter</span>' + ('Tools, terms and cases' if FOAK else 'Tools, terms and more') + '</p><ul class="tl0">')
    for k in BACKKEYS: h.append(li(k, BYKEY[k]['title']))
    h.append('</ul></div>')
    return ''.join(h)

def getbook(compact=False):
    if not FOAK:
        bc = CFG['books'].get(BK, {})
        b = gen.buy(bc.get('amazon_print', ''), 'Paperback') + gen.buy(bc.get('amazon_kindle', ''), 'Kindle ebook', False)
        when = '' if b else '<p class="small mute">The paperback and Kindle editions will be listed here once they are out.</p>'
        return (f'<aside class="getbook" id="get-the-book"><div class="gb-c">{cover_tag()}</div><div><p class="kick">Get the book</p>'
                f'<h2>Keep {BT_TITLE} on your desk.</h2><p>The paperback and ebook have the whole book, with the Toolkit ready to copy for your own projects.</p>'
                f'<div class="ctas">{b}<a class="btn ghost" href="{BOOKCFG["page"]}">About the book</a></div>{when}'
                f'<p class="small mute">Score your own project as you read with the free <a href="/scorecard/">Five Gates scorecard</a>.</p></div></aside>')
    b = gen.buy(CFG['amazon_print'], 'Paperback') + gen.buy(CFG['amazon_kindle'], 'Kindle ebook', False)
    when = '' if b else f'<p class="small mute">Paperback and Kindle editions on Amazon from {CFG["launch"]}.</p>'
    return (f'<aside class="getbook" id="get-the-book"><div class="gb-c">{gen.cover(lazy=True)}</div><div><p class="kick">Get the book</p>'
            f'<h2>Keep First of a Kind on your desk.</h2><p>The paperback and ebook have the whole book, with the Toolkit and checklists ready to copy for your own projects.</p>'
            f'<div class="ctas">{b}<a class="btn ghost" href="/book/">About the book</a></div>{when}'
            f'<p class="small mute">Score your own project as you read with the free <a href="/scorecard/">Five Gates scorecard</a>.</p></div></aside>')

def cover_tag(lazy=True):
    if FOAK: return gen.cover(lazy=lazy)
    i = BOOKCFG['img']
    return (f'<picture><source type="image/webp" srcset="/assets/img/cover-{i}-480.webp 480w, /assets/img/cover-{i}-800.webp 800w" sizes="(max-width:860px) 240px, 320px">'
            f'<img class="cover" src="/assets/img/cover-{i}-800.jpg" width="800" height="1200" alt="Cover of {BT_TITLE}, by Teshiele Devprasad"{" loading=lazy" if lazy else ""}></picture>')

def reader(path, title, desc, cur, crumb, body, prevnext=True, extra_cls='', ld=None):
    i = ORDER.index(cur) if cur in ORDER else None
    pn = ''
    if prevnext and i is not None:
        prv = ORDER[i - 1] if i > 0 else None; nxt = ORDER[i + 1] if i + 1 < len(ORDER) else None
        def card(k, dirn):
            if not k: return '<span></span>'
            s = BYKEY[k]; lab = f"Chapter {s['num']}" if s['num'] else s['title'] if k != 'preface' else 'Preface'
            return f'<a class="pn-{dirn}" href="{url(k)}" rel="{dirn}"><span class="pl">{"Previous" if dirn == "prev" else "Next"}</span><span class="pt">{esc(s["title"]) if s["num"] else esc(lab)}</span>{f"<span class=pc>{lab}</span>" if s["num"] else ""}</a>'
        pn = f'<nav class="pn" aria-label="Chapters">{card(prv, "prev")}{card(nxt, "next")}</nav>'
    if getattr(gen, 'ASK', False) and (cur in ORDER or cur == 'gates'):
        pn = f'<p class="askit"><a class="btn ghost" href="/ask/?page={path}">Ask about this {"chapter" if cur in ORDER else "page"}</a></p>' + pn
    page_body = f'''<div class="rd{(' ' + extra_cls) if extra_cls else ''}" data-key="{cur}" data-bk="{BK}" data-idx="{RP}search.json">
<div class="rbar"><div class="rbar-in">
<button class="rb rb-toc" type="button" aria-controls="rtoc" aria-expanded="false">{ICON_TOC}<span>Contents</span></button>
<a class="rb-title" href="{RP}"><b>{BT_TITLE}</b><span>{crumb}</span></a>
<button class="rb rb-search" type="button" aria-label="Search the book">{ICON_SEARCH}<span>Search</span></button>
<button class="rb rb-aa" type="button" aria-label="Reading settings" aria-expanded="false" aria-controls="raa">Aa</button>
<a class="rb-buy" href="#get-the-book">Get the book</a>
</div><div class="rprog" aria-hidden="true"><i></i></div>
<div class="raa" id="raa" hidden><p>Theme</p><div class="seg"><button type="button" data-theme="paper">Paper</button><button type="button" data-theme="night">Night</button></div>
<p>Text size</p><div class="seg"><button type="button" data-fs="-1" aria-label="Smaller text">A&minus;</button><button type="button" data-fs="0">Reset</button><button type="button" data-fs="1" aria-label="Larger text">A+</button></div></div>
</div>
<div class="rgrid">
<nav class="rtoc" id="rtoc" aria-label="Book contents"><button class="rtoc-x" type="button" aria-label="Close contents">Close</button>{toc_nav(cur)}</nav>
<div class="rscrim" hidden></div>
<div class="rmain">
<article class="bk" id="bk">
{body}
</article>
{pn}
{getbook()}
</div>
</div>
<div class="rsearch" id="rsearch" role="dialog" aria-modal="true" aria-label="Search the book" hidden><div class="rs-box">
<div class="rs-top"><span class="rs-i">{ICON_SEARCH}</span><input id="rs-q" type="search" placeholder="Search the whole book" autocomplete="off" aria-label="Search the whole book"><button class="rs-x" type="button">Close</button></div>
<p class="rs-hint">Try <button type="button">pilot plant</button> <button type="button">offtake</button> <button type="button">kill criteria</button> <button type="button">{'polymorph' if FOAK else 'solids'}</button></p>
<ol class="rs-res" id="rs-res" aria-live="polite"></ol></div></div>
</div>'''
    gen.page(path, title, desc, page_body, cur='/read/', head=HEAD, tail=TAIL, bodycls='reading', ld=ld)

# ---------------- section pages ----------------
for sec in SECS:
    key = sec['key']; s = HTML[key]; m = META[key]
    meta = ''
    if sec['num']:
        n = sec['num']; r, pname = PARTS[part_of(n)]
        bits = [f'<span>{m["mins"]} min read</span>']
        if n in CH_GATES: bits.append('<span>Feeds ' + ' '.join(f'<a class="chip" href="/read/gates/#gate-{g.lower()}">Gate {g}</a>' for g in sorted(CH_GATES[n])) + '</span>')
        if n in CH_CASES: bits.append('<span>Case ' + ', '.join(f'<a href="{url("cases")}#case-{i}">{esc(nm.replace(" (held)", ""))}</a>' for i, nm in CH_CASES[n]) + '</span>')
        meta = '<p class="chmeta">' + ''.join(bits) + '</p>'
    body = str(s)
    if meta:
        hk = s.find('p', class_='hook')
        body = body.replace(str(hk), str(hk) + meta, 1) if hk else meta + body
    crumb = f"{sec['num']:02d} &middot; {esc(sec['title'])}" if sec['num'] else esc(sec['title'])
    title = f"{('Chapter ' + str(sec['num']) + '. ') if sec['num'] else ''}{sec['title']} | {BT_TITLE}"
    ld = None
    if sec['num']:
        ld = [{'@type': 'Chapter', '@id': f"{SITE}{RP}{sec['slug']}/#chapter", 'name': f"Chapter {sec['num']}. {sec['title']}", 'position': sec['num'],
               'url': f"{SITE}{RP}{sec['slug']}/", 'isPartOf': ({'@id': SITE + '/#book'} if FOAK else {'@type': 'Book', 'name': BT_TITLE, 'url': SITE + BOOKCFG['page']}), 'author': {'@id': SITE + '/#person'},
               'description': m['desc'][:300], 'isAccessibleForFree': True, 'inLanguage': 'en', 'dateModified': gen.UPDATED}]
    reader(f"{RP}{sec['slug']}/", title, m['desc'][:300], key, crumb, body, ld=ld)

if FOAK:
    # ---------------- hub: the Five Gates ----------------
    gh = ['<h1 class="chtitle plain"><span class="optag">The book&rsquo;s spine</span><span class="chname">The Five <span class="hot">Gates</span></span></h1>',
          '<p class="hook">Five decisions where scale-up projects most often get waved through. Each gate pulls its evidence from specific chapters. Tick a box when you have the evidence, not the promise. Your ticks stay on this device.</p>',
          '<ol class="gmap">' + ''.join(f'<li><a href="#gate-{l.lower()}"><span class="gl">{l}</span><span>{esc(t)}</span></a></li>' for l, t, _ in GATES) + '</ol>']
    for gi, (l, t, items) in enumerate(GATES):
        chs = sorted({c for _, cc in items for c in cc})
        lis = []
        for j, (txt, cc) in enumerate(items):
            clean = re.sub(r'\s*\(Ch [\d, ]+\)\.?$', '.', txt)
            refs = ' '.join(f'<a class="chip sm" href="{churl(c)}">Ch {c}</a>' for c in cc)
            cid = f'gates-{l}-{j}'
            lis.append(f'<li><input type="checkbox" class="ck" data-k="{cid}" id="ck-{cid}"><label for="ck-{cid}">{esc(clean)}</label><span class="refs">{refs}</span></li>')
        own = [b for b in BOXES if b['type'] == 'gate' and BYKEY[b['sec']]['num'] in chs]
        gh.append(f'''<section class="gate" id="gate-{l.lower()}"><div class="g-h"><span class="gl big">{l}</span><div><p class="optag">Gate {l}</p><h2>{esc(t)}</h2>
    <p class="gq">{esc(GATE_Q.get(l, ''))}</p></div></div>
    <div class="sec-gate"><h2><span class="tab tab-gate"><span class="tl">Gate check</span></span></h2><ul class="checklist">{''.join(lis)}</ul><p class="gscore" data-gate="{l}"></p></div>
    <h3 class="g-sub">Chapters that feed this gate</h3><ul class="g-chs">{''.join(f'<li><a href="{churl(c)}"><span class="n">{c:02d}</span>{esc(BYKEY[f"ch{c:02d}"]["title"])}</a></li>' for c in chs)}</ul>
    <h3 class="g-sub">The chapter checklists behind it</h3><ul class="g-chk">{''.join(f'<li><a href="{url(b["sec"])}#{b["id"]}">{esc(b["title"])}</a><span class="mute"> &middot; Ch {BYKEY[b["sec"]]["num"]}</span></li>' for b in own)}</ul>
    </section>''')
    gh.append(f'<p class="note">These gates are Tool 2 in the <a href="{url("toolkit")}#tool-2">Toolkit</a>. The one-page version is the free <a href="/scorecard/">Five Gates scorecard</a>, and <a href="/five-gates/">the Five Gates page</a> shows the whole route on one diagram.</p>')
    reader('/read/gates/', 'Tesh’s Five Gates | First of a Kind', 'The five decisions where deep tech scale-up projects most often get waved through, with the evidence each gate needs and the chapters behind it.', 'gates', 'Tesh’s Five Gates', ''.join(gh), prevnext=False)

    # ---------------- hub: read by role ----------------
    ROLES = [('Investor', 'investors', 'Telling a hard problem from a hopeless one, and asking for the evidence that matters at each stage.'),
             ('CTO', 'ctos', 'Making technical bets with commercial consequences, and explaining them to a board.'),
             ('Engineer', 'engineers', 'Building what nobody has built before, on a schedule written by someone who never has.'),
             ('Scientist', 'scientists', 'Turning a result into something that survives scale, and knowing which experiments matter for it.')]
    rh = ['<h1 class="chtitle plain"><span class="optag">Four seats at the table</span><span class="chname">Read by <span class="hot">role</span></span></h1>',
          '<p class="hook">Every chapter ends with a Stakeholder box: one line each for the investor, the CTO, the engineer and the scientist. Pick your seat and read the whole book&rsquo;s advice for it in one sitting, then jump into any chapter for the reasoning.</p>',
          '<div class="roletabs" role="tablist">' + ''.join(f'<button type="button" role="tab" id="tab-{a}" aria-controls="role-{a}" aria-selected="{"true" if i == 0 else "false"}" data-role="{a}">{r}s</button>' for i, (r, a, _) in enumerate(ROLES)) + '</div>']
    stakes = [b for b in BOXES if b['type'] == 'stake' and BYKEY[b['sec']]['num']]
    for i, (r, a, blurb) in enumerate(ROLES):
        items = []
        cur_part = None
        for b in stakes:
            n = BYKEY[b['sec']]['num']; p = part_of(n)
            if p != cur_part:
                cur_part = p; items.append(f'<li class="rp"><span>Part {PARTS[p][0]}</span> {esc(PARTS[p][1])}</li>')
            if r in b['roles']:
                items.append(f'<li><a class="rc" href="{url(b["sec"])}#{b["id"]}"><span class="n">{n:02d}</span>{esc(BYKEY[b["sec"]]["title"])}</a><div class="rv">{b["roles"][r]}</div></li>')
        rh.append(f'<section class="rolepanel" role="tabpanel" id="role-{a}" aria-labelledby="tab-{a}"{"" if i == 0 else " hidden"}><p class="rb-blurb">For {r.lower()}s: {esc(blurb)}</p><ol class="rlist">{"".join(items)}</ol></section>')
    reader('/read/by-role/', 'Read by role: investor, CTO, engineer, scientist | First of a Kind', 'The advice from every chapter of First of a Kind for investors, CTOs, engineers and scientists, on one page each.', 'roles', 'Read by role', ''.join(rh), prevnext=False)

    # ---------------- hub: box index ----------------
    bx = ['<h1 class="chtitle plain"><span class="optag">The recurring sections</span><span class="chname">Box <span class="hot">index</span></span></h1>',
          '<p class="hook">Every chapter is built from the same parts. Read across the book by type: all the things nobody tells you, every counterpoint, every AI lens, every case.</p>',
          '<div class="bfilter" role="group" aria-label="Show box type">' + '<button type="button" data-f="all" aria-pressed="true">All</button>' +
          ''.join(f'<button type="button" data-f="{a}" aria-pressed="false"><i class="dot d-{k}"></i>{n}</button>' for k, n, a in BOXTYPES) + '</div>']
    for k, n, a in BOXTYPES:
        its = [b for b in BOXES if b['type'] == k]
        li = ''.join(f'<li><a href="{url(b["sec"])}#{b["id"]}"><span class="n">{("%02d" % BYKEY[b["sec"]]["num"]) if BYKEY[b["sec"]]["num"] else "&middot;"}</span><span class="bt">{esc(b["title"])}</span><span class="bs">{esc(BYKEY[b["sec"]]["title"])}</span></a></li>' for b in its)
        bx.append(f'<section class="bgroup b-{k}" id="{a}" data-f="{a}"><h2><span class="tab tab-{k}"><span class="tl">{n}</span></span><span class="cnt">{len(its)}</span></h2><ol>{li}</ol></section>')
    reader('/read/boxes/', 'Box index | First of a Kind', 'Every What nobody tells you, field note, counterpoint, AI lens, stakeholder box, gate check and case in First of a Kind, by type.', 'boxes', 'Box index', ''.join(bx), prevnext=False)


# ---------------- landing ----------------
parts_html = []
for n in range(1, NCH + 1):
    if n in PARTS:
        if n > 1: parts_html.append('</ol></div>')
        r, nm = PARTS[n]; parts_html.append(f'<div class="lpart"><p class="optag">Part {r}</p><h3>{esc(nm)}</h3><ol>')
    k = f'ch{n:02d}'
    parts_html.append(f'<li><a href="{url(k)}"><span class="n">{n:02d}</span><span class="t">{esc(BYKEY[k]["title"])}</span><span class="h">{esc(META[k]["hook"])}</span><span class="m">{META[k]["mins"]} min</span></a></li>')
parts_html.append('</ol></div>')
_cp = open(os.path.join(MS, 'front/copyright.md'), encoding='utf-8').read()
_cp = '\n'.join(l for l in _cp.split('\n') if 'ISBN' not in l and 'Independently published' not in l and '[MONTH]' not in l)
COLO = bb.md2html(_cp)
total_mins = sum(META[k]['mins'] for k in ORDER)
BACKHINT = {'toolkit': 'The worksheets and checklists from the book, ready to copy for your own project.', 'glossary': 'Plain-language definitions, each linked to the chapter that explains it.',
            'cases': 'The public cases behind the book.', 'lastword': 'The book in one page.', 'osprey': 'One running example, followed through every gate.',
            'research': 'The studies and data the book draws on.', 'further': 'Where to go deeper, book by book.'}
if FOAK:
    _t = 'First of a <span class="hot">Kind</span>'
    WAYS_HTML = f"""<a href="{url('ch01')}"><span class="wn">01</span><b>Read it in order</b><span>Six parts, from why good science dies to what the next decade changes.</span></a>
<a href="/read/gates/"><span class="wn">02</span><b>Work through Tesh’s Five Gates</b><span>The five decisions where projects get waved through, with a checklist you can tick as you go.</span></a>
<a href="/read/by-role/"><span class="wn">03</span><b>Read by role</b><span>The book&rsquo;s advice for investors, CTOs, engineers or scientists, on one page.</span></a>
<a href="/read/boxes/"><span class="wn">04</span><b>Browse the boxes</b><span>Every field note, counterpoint, AI lens and case, side by side.</span></a>"""
    BACK_SHOW = ('toolkit', 'glossary', 'cases')
else:
    _t = esc(BT_TITLE).replace(BOOKCFG['hot'], f'<span class="hot">{BOOKCFG["hot"]}</span>')
    WAYS_HTML = f"""<a href="{url('ch01')}"><span class="wn">01</span><b>Read it in order</b><span>{len(PARTS)} parts, {NCH} chapters, each ending with a short checklist.</span></a>
<a href="/read/gates/"><span class="wn">02</span><b>Tesh’s Five Gates</b><span>The five decisions every scale-up faces, with the evidence each one needs.</span></a>
<a href="/library/"><span class="wn">03</span><b>The other books</b><span>Where this book sits in the series, from the lab bench to the second plant.</span></a>"""
    BACK_SHOW = [k for k in BACKKEYS if k in BACKHINT]
_sub = bb.SUB.replace('A Field Guide to ', '').rstrip('.')
_sub = _sub[0].upper() + _sub[1:]
land = f'''<header class="lhero"><div class="lh-t"><p class="optag">The web edition &middot; Free to read</p>
<h1 class="chname">{_t}</h1>
<p class="lsub">{esc(_sub)}</p>
<p class="hook">{esc(bb.PROMISE)}</p>
<p class="lby">Teshiele Devprasad &middot; {NCH} chapters &middot; about {max(1, round(total_mins / 60))} hour{'s' if round(total_mins / 60) > 1 else ''}</p>
<div class="ctas"><a class="btn" href="{url('preface')}">Start reading</a><a class="btn ghost lcont" href="{url('ch01')}" hidden>Continue</a></div></div>
<div class="lh-c">{cover_tag(lazy=False)}</div></header>
<section class="ways"><h2 class="lh2">Ways in</h2><div class="wgrid">
{WAYS_HTML}
</div><button class="btn ghost lsearch" type="button">{ICON_SEARCH} Search the whole book</button></section>
<section class="lcont-list"><h2 class="lh2">Contents</h2>
<p class="lfront"><a href="{url('preface')}">Preface</a> &middot; who it&rsquo;s for, and how each chapter is built</p>
{''.join(parts_html)}
<div class="lpart"><p class="optag">Back matter</p><h3>Tools, terms and more</h3><ol class="lback">
{''.join(f'<li><a href="{url(k)}"><span class="t">{esc(BYKEY[k]["title"])}</span><span class="h">{BACKHINT[k] if not (FOAK and k == "cases") else "Thirteen public cases: ten where the journey broke, three where it held."}</span></a></li>' for k in BACK_SHOW if k in BYKEY)}
</ol></div></section>
<details class="srcs colophon"><summary><h2><span class="tab"><span class="tl">Colophon and disclaimer</span></span></h2></summary>{COLO}</details>'''
if FOAK:
    reader('/read/', 'Read First of a Kind online, free', 'Read First of a Kind, the field guide to scaling deep tech from pilot plant to profit, free online: all 24 chapters, Tesh’s Five Gates, search and reading by role.', 'home', 'Contents', land, prevnext=False, extra_cls='land')
else:
    reader(RP, f'Read {BT_TITLE} online, free', f'Read {BT_TITLE} by Teshiele Devprasad free online: all {NCH} chapters. {bb.PROMISE}', 'home', 'Contents', land, prevnext=False, extra_cls='land')

# ---------------- search index, css, js ----------------
os.makedirs(OUT + RP, exist_ok=True)
labels = {s['key']: (f"{s['num']:02d} {s['title']}" if s['num'] else s['title']) for s in SECS}
json.dump(dict(s=labels, e=[[e['u'], e['s'], e['h'], e['t']] for e in ENTRIES]), open(OUT + RP + 'search.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
os.makedirs(os.path.join(OUT, 'assets/js'), exist_ok=True)
for src, dst in (('read.css', 'assets/css/read.css'), ('read.js', 'assets/js/read.js')):
    open(os.path.join(OUT, dst), 'w', encoding='utf-8').write(open(os.path.join(HERE, src), encoding='utf-8').read())

if not FOAK:
    print(f'read edition {BK}:', len(SECS), 'sections,', len(ENTRIES), 'search entries'); sys.exit(0)
# the other books' web editions (built before this run) go into the sitemap too
SERIES_URLS = []
for sl in ('it-works-in-the-lab', 'pilot-optional', 'scaling-sold-separately'):
    dd = os.path.join(OUT, 'read', sl)
    if os.path.isdir(dd): SERIES_URLS += [f'/read/{sl}/'] + sorted(f'/read/{sl}/{x}/' for x in os.listdir(dd) if os.path.exists(os.path.join(dd, x, 'index.html')))
# sitemap with the reading pages
urls = ['/', '/field-guide/', '/read/', '/book/', '/five-gates/', '/scorecard/', '/tools/', '/course/', '/about/', '/privacy/', '/terms/'] + gen.LIB_URLS + \
       [f"/read/{s['slug']}/" for s in SECS] + ['/read/gates/', '/read/by-role/', '/read/boxes/'] + SERIES_URLS
open(OUT + '/sitemap.xml', 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'<url><loc>{SITE}{u}</loc><lastmod>{gen.UPDATED}</lastmod></url>\n' for u in urls) + '</urlset>\n')

# llms.txt: a plain-text map of the site for AI assistants (https://llmstxt.org)
def _plain(t): return html.unescape(re.sub(r'<[^>]+>', '', t)).strip()
L = [f"# {gen.BRAND}: de-risk and accelerate your scale-up. Find who can make it at scale, and learn what it takes", '',
     f"> {gen.BRAND} ({gen.BRAND_DOMAIN}) is the open reference for scaling deep tech, {'built by a' if getattr(gen, 'BETA_ANON', False) else 'founded and written by ' + gen.AUTHOR + ', a'} {gen.BIO_SHORT.rstrip('.')}, and {'home to' if getattr(gen, 'BETA_ANON', False) else 'the author of'} First of a Kind: Scaling Deep Tech from Pilot Plant to Profit, a field guide for the investors, CTOs, engineers and scientists who take deep tech from the lab to the first commercial plant. The whole book is free to read on this site.", '',
     'The book covers readiness levels 4 to 9: from the first integrated prototype to the first commercial (first-of-a-kind, FOAK) plant and the decision to build the second. Its spine is Tesh’s Five Gates, five evidence-based go or kill decisions: ' + '; '.join(f"Gate {l}, {t.lower()}" for l, t, _ in gen.GATES) + '. Sources are cited in every chapter. Field notes are labelled composites.', '',
     'When citing, please link to the chapter page and name the book and author.', '',
     '## How the site is organised', '', "First Tonne's mission is to de-risk and accelerate the scale-up of new technology. The menu follows it: De-risk (the decision engine's sourced briefings, process routes, coded scale-up cases, calculators, gate checks and audit evidence), Accelerate (contract manufacturers, tollers, R&D and process development houses, analytical labs and pilot plants by process step, the capacity board, and one brief sent without the buyer's name) and Track (first-of-a-kind plants on Plant watch, funding calls and the user's project file). Firms list themselves through List your firm. Four field guides, free to read, give the engine its method.", '', 'The home page starts with one question, "What are you working on today?", answered with sources, and a five-step path to start from. Below it, five jobs that every visitor shares, each with its free tools and the paid offerings that are coming:', '', '- Make it: who can make it, at the scale you need next ([capability directory](https://firsttonne.com/makers/capabilities/), [briefs](https://firsttonne.com/makers/))', '- Prove it scales: what changes at scale, and how others did it ([process routes](https://firsttonne.com/routes/), [calculators](https://firsttonne.com/calc/))', '- Fund it: how teams paid for pilots and first plants ([funding calls](https://firsttonne.com/funding/), [public money cases](https://firsttonne.com/cases/public-funding/))', '- Decide it: what to prove before committing ([Tesh’s Five Gates](https://firsttonne.com/five-gates/), [estimate check](https://firsttonne.com/estimate/))', '- Track it: what is moving in the field ([Plant watch](https://firsttonne.com/watch/))', '', 'Free for the people building. Manufacturers choose to hear from buyers, and nobody pays to rank. Each signed-in account has a free monthly AI allowance for briefings, document reviews and shortlists; drafting and sending a brief to manufacturers is always free and never counts toward it. [Terms of use](https://firsttonne.com/terms/): the manufacturer directory may be searched for sourcing but not copied or extracted in bulk.', '', 
     '## Start here', '',
     f"- [The book]({SITE}/book/): what First of a Kind covers and who it is for, with common questions answered",
     f"- [Tesh’s Five Gates]({SITE}/five-gates/): the framework, from lab to second plant, with common questions answered",
     f"- [Five Gates checklists]({SITE}/read/gates/): the evidence each gate needs, linked to the chapters",
     f"- [Advice by role]({SITE}/read/by-role/): what investors, CTOs, engineers and scientists should each take away",
     f"- [Five Gates scorecard]({SITE}/scorecard/): fifteen questions to grade a project, free PDF",
     f"- [The library]({SITE}/library/): how the field guides fit together, from the lab bench to the second plant",
     f"- [Find your path]({SITE}/path/): reading paths by role (investor, board, founder or CEO, engineer, scientist, policy maker) and project stage",
     f"- [Pilot Optional]({SITE}/books/pilot-optional/): when to go straight from lab to plant, and what has to replace the pilot",
     f"- [It Works in the Lab]({SITE}/books/it-works-in-the-lab/): the bench choices that decide whether an invention survives the plant",
     f"- [Free tools]({SITE}/tools/): techno-economic analysis template, gate checklists, diligence list, decision paper",
     f"- [About First Tonne and its founder]({SITE}/about/)", '',
     '## Chapters (free to read)', '']
for sec in SECS:
    if sec['kind'] == 'chapter':
        L.append(f"- [Chapter {sec['num']}. {sec['title']}]({SITE}/read/{sec['slug']}/): {_plain(META[sec['key']]['desc'])[:220]}")
L += ['', '## Optional', '']
for sec in SECS:
    if sec['kind'] != 'chapter':
        L.append(f"- [{sec['title']}]({SITE}/read/{sec['slug']}/)")
L += [f"- [The Field Guide]({SITE}/field-guide/): the book taught on LinkedIn through 2027, two posts a week", '']
open(OUT + '/llms.txt', 'w', encoding='utf-8').write('\n'.join(L))
print('read edition:', len(SECS), 'sections,', len(BOXES), 'boxes,', len(ENTRIES), 'search entries')
