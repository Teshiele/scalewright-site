#!/usr/bin/env python3
"""Builds the full-text report library for the scale-up assistant.

Runs in GitHub Actions (.github/workflows/report-library.yml), not on the website build: it downloads each report in
source/reports.json, extracts the text page by page with pdftotext, cuts it into passages and writes one SQL file that
loads a Cloudflare D1 database with a full-text (FTS5) index. Nothing downloaded is committed to the repository.

    python3 source/reports_build.py OUT_DIR      -> OUT_DIR/library.sql and OUT_DIR/summary.json
"""
import html, json, os, re, subprocess, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else 'library-build'
os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 (compatible; FirstTonneLibraryBuilder/1.0; +https://firsttonne.com/ask/)'}
MAXC, MINC = 1400, 250


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return r.read(), r.headers.get('Content-Type', '')
        except Exception as e:  # noqa: BLE001
            err = e; time.sleep(3 * (i + 1))
    raise err


def find_pdf(page_url):
    body, _ = get(page_url)
    links = re.findall(r'href="([^"]+\.pdf[^"]*)"', body.decode('utf-8', 'replace'), flags=re.I)
    links = [urllib.parse.urljoin(page_url, html.unescape(l)) for l in links]
    if not links: return ''
    prefer = [l for l in links if re.search(r'gao-\d|final|report', l, re.I)]
    return (prefer or links)[0]


def pages_of(pdf_path):
    txt = subprocess.run(['pdftotext', '-enc', 'UTF-8', pdf_path, '-'], capture_output=True, check=True).stdout.decode('utf-8', 'replace')
    return txt.split('\f')


def clean(t):
    t = re.sub(r'[ \t\xa0]+', ' ', t)
    t = re.sub(r'-\n(\w)', r'\1', t)          # rejoin hyphenated line breaks
    t = re.sub(r'(?<![.:;!?])\n(?!\n)', ' ', t)  # unwrap lines inside a paragraph
    t = re.sub(r'\n{2,}', '\n', t)
    return t.strip()


def looks_like_toc(t):
    return t.count('....') > 4 or len(re.findall(r'\.\s?\.\s?\.', t)) > 8


def chunks_of(text):
    out, cur = [], ''
    for para in text.split('\n'):
        para = para.strip()
        if not para: continue
        if len(cur) + len(para) > MAXC and len(cur) >= MINC:
            out.append(cur); cur = ''
        cur = (cur + '\n' + para).strip()
        while len(cur) > MAXC * 1.6:  # very long paragraph: cut at a sentence end
            cut = cur.rfind('. ', 0, MAXC) + 1 or MAXC
            out.append(cur[:cut].strip()); cur = cur[cut:].strip()
    if len(cur) >= MINC or (cur and not out): out.append(cur)
    return out


def q(s):
    return "'" + str(s).replace("'", "''") + "'"


man = json.load(open(os.environ.get('REPORTS_JSON') or os.path.join(HERE, 'reports.json'), encoding='utf-8'))['reports']
sql = ['DROP TABLE IF EXISTS chunks;', 'DROP TABLE IF EXISTS reports;',
       'CREATE TABLE reports (id TEXT PRIMARY KEY, publisher TEXT, title TEXT, year TEXT, url TEXT, page TEXT, tags TEXT, pages INTEGER);',
       "CREATE VIRTUAL TABLE chunks USING fts5(rid UNINDEXED, page UNINDEXED, text, tokenize='porter unicode61');"]
summary = {'ok': [], 'failed': []}
for r in man:
    try:
        pdf = r.get('pdf') or find_pdf(r['page'])
        if not pdf: raise RuntimeError('no PDF link found on the page')
        data, ctype = get(pdf)
        if not data.startswith(b'%PDF'): raise RuntimeError(f'not a PDF ({ctype})')
        path = os.path.join(OUT, r['id'] + '.pdf'); open(path, 'wb').write(data)
        pages = pages_of(path); n = 0
        for i, p in enumerate(pages, 1):
            t = clean(p)
            if len(t) < 200 or looks_like_toc(t): continue
            for c in chunks_of(t):
                sql.append(f'INSERT INTO chunks (rid, page, text) VALUES ({q(r["id"])}, {i}, {q(c)});'); n += 1
        if n == 0: raise RuntimeError('no text extracted (scanned PDF?)')
        tags = ' '.join(r.get('stages', []) + r.get('sectors', []) + r.get('fails', []))
        sql.append(f'INSERT INTO reports VALUES ({q(r["id"])}, {q(r["publisher"])}, {q(r["title"])}, {q(r.get("year", ""))}, {q(pdf)}, {q(r["page"])}, {q(tags)}, {len(pages)});')
        summary['ok'].append({'id': r['id'], 'pages': len(pages), 'passages': n, 'pdf': pdf})
        print(f'ok   {r["id"]}: {len(pages)} pages, {n} passages')
        os.remove(path)
    except Exception as e:  # noqa: BLE001
        summary['failed'].append({'id': r['id'], 'error': str(e)[:200]})
        print(f'FAIL {r["id"]}: {e}')
open(os.path.join(OUT, 'library.sql'), 'w', encoding='utf-8').write('\n'.join(sql) + '\n')
json.dump(summary, open(os.path.join(OUT, 'summary.json'), 'w'), indent=1)
print(f'{len(summary["ok"])} reports loaded, {len(summary["failed"])} failed')
if not summary['ok']: sys.exit(1)
