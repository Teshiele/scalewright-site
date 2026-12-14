"""Builds site/assets/five-gates-scorecard.pdf (from the built /scorecard page) and site/assets/img/og.jpg.
Run after gen.py and read.py:  SITE_OUT=site python3 source/make_assets.py  (needs playwright + Chromium)."""
import re,sys,os,tempfile
from playwright.sync_api import sync_playwright
S=os.path.abspath(os.environ.get('SITE_OUT','site'))
TMP=tempfile.mkdtemp()
F=f'file://{S}/assets/fonts'
page=open(f'{S}/scorecard/index.html').read()
sc=re.search(r'<div class="sc mt40">(.*?)</div>\s*<div class="ctas">',page,re.S).group(1)
scoring=re.search(r'<p class="lede w">(Score each.*?)</p>',page,re.S).group(1)
fonts=f'''@font-face{{font-family:Anton;src:url({F}/anton.woff2)}}
@font-face{{font-family:G;src:url({F}/grotesk-400.woff2);font-weight:400}}@font-face{{font-family:G;src:url({F}/grotesk-700.woff2);font-weight:700}}
@font-face{{font-family:P;src:url({F}/plexmono-500.woff2)}}'''
css=fonts+'''@page{size:A4;margin:12mm 13mm}
body{margin:0;font:400 9.6pt/1.35 G,sans-serif;color:#16181D}
.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #16181D;padding-bottom:6px}
h1{font:400 26pt/1 Anton,sans-serif;text-transform:uppercase;margin:0}h1 em{font-style:normal;color:#C2410C}
.k{font:500 7.5pt P,monospace;letter-spacing:.14em;text-transform:uppercase;color:#C2410C;margin:0 0 4px}
.meta{font:500 7.5pt P,monospace;color:#5F6269;text-align:right;line-height:1.5}
.how{margin:7px 0 6px;font-size:8.8pt;color:#43464E}
.proj{display:flex;gap:16px;font:500 7.5pt P,monospace;color:#5F6269;margin:0 0 6px}.proj span{flex:1;border-bottom:1px solid #B9B6AD;padding-bottom:9px}
.scg{border:1px solid #D3D0C7;padding:5px 10px 3px;margin-top:5px;break-inside:avoid}
.scg-h{display:flex;gap:10px;align-items:baseline}.scg-h .l{font:400 20pt/1 Anton,sans-serif;color:#C2410C}
.scg-h h3{margin:0;flex:1;font:700 10.5pt G,sans-serif}.scg-h .tot{font:500 8pt P,monospace;color:#5F6269;border-bottom:1px solid #B9B6AD;min-width:46px;text-align:right}
ol{list-style:none;margin:2px 0 0;padding:0}
li{display:grid;grid-template-columns:1fr 62px 74px;gap:10px;align-items:baseline;padding:3.5px 0;border-top:1px solid #ECE9E2}
.ch{font:500 7pt P,monospace;color:#5F6269}.box{font:500 8pt P,monospace;color:#43464E;letter-spacing:.05em}
.res{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:8px;font-size:8.6pt}
.res div{border-top:2px solid #16181D;padding-top:4px}
.res b{font:500 7.5pt P,monospace;letter-spacing:.12em;text-transform:uppercase;display:block;margin-bottom:3px}
.line{border-bottom:1px solid #B9B6AD;height:15px}
.ft{margin-top:8px;display:flex;justify-content:space-between;font:500 7pt P,monospace;color:#5F6269;border-top:1px solid #D3D0C7;padding-top:5px}'''
html=f'''<!doctype html><html><head><meta charset="utf-8"><style>{css}</style></head><body>
<div class="top"><div><p class="k">First of a Kind &middot; Toolkit, Tool 2</p><h1>The Five Gates <em>scorecard</em></h1></div>
<div class="meta">Lab to second plant<br>15 questions &middot; about 10 minutes</div></div>
<p class="how">{scoring}</p>
<div class="proj"><span>Project</span><span>Scored by</span><span>Date</span></div>
{sc}
<div class="res"><div><b>The gate we are really at</b><div class="line"></div></div><div><b>The weakest answer, who closes it, by when</b><div class="line"></div></div></div>
<div class="ft"><span>Free to copy and share. The evidence behind every question is in First of a Kind, free to read at scalewrightadvisory.com/read</span><span>Teshiele Devprasad</span></div>
</body></html>'''
open(TMP+'/sc.html','w').write(html)
og=f'''<!doctype html><html><head><meta charset="utf-8"><style>{fonts}
body{{margin:0;width:1200px;height:630px;background:#FBFAF7;color:#16181D;font-family:G,sans-serif;display:flex;align-items:center}}
.l{{padding:0 0 0 80px;flex:1}}.k{{font:500 18px P,monospace;letter-spacing:.16em;text-transform:uppercase;color:#C2410C;margin:0 0 22px}}
h1{{font:400 112px/.92 Anton,sans-serif;text-transform:uppercase;margin:0}}h1 em{{font-style:normal;color:#C2410C}}
p.s{{font:400 30px/1.3 G,sans-serif;margin:22px 0 0;max-width:700px;color:#43464E}}
p.a{{font:700 24px G,sans-serif;margin:34px 0 0;padding-top:20px;border-top:2px solid #16181D;max-width:620px}}p.a span{{font-weight:400;color:#5F6269}}
.r{{width:360px;padding-right:80px}}.r img{{width:300px;box-shadow:0 30px 60px -20px rgba(0,0,0,.45)}}</style></head><body>
<div class="l"><p class="k">Free to read online</p><h1>First of<br>a <em>Kind</em></h1><p class="s">Scaling deep tech from pilot plant to profit</p>
<p class="a">Teshiele Devprasad <span>&middot; Chemical Engineer (MIChemE)</span></p></div>
<div class="r"><img src="file://{S}/assets/img/cover-800.jpg"></div></body></html>'''
open(TMP+'/og.html','w').write(og)
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path':'/opt/pw-browsers/chromium'} if os.path.exists('/opt/pw-browsers/chromium') else {})); pg=b.new_page()
    pg.goto('file://'+TMP+'/sc.html'); pg.wait_for_timeout(500)
    pg.pdf(path=f'{S}/assets/five-gates-scorecard.pdf',format='A4',print_background=True,prefer_css_page_size=True)
    pg2=b.new_page(viewport={'width':1200,'height':630}); pg2.goto('file://'+TMP+'/og.html'); pg2.wait_for_timeout(500)
    pg2.screenshot(path=TMP+'/og.png'); b.close()
from PIL import Image
Image.open(TMP+'/og.png').convert('RGB').save(f'{S}/assets/img/og.jpg',quality=88)
print('ok')
