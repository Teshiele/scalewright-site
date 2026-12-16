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
<div class="top"><div><p class="k">First of a Kind &middot; Toolkit, Tool 2</p><h1>Tesh’s Five Gates <em>scorecard</em></h1></div>
<div class="meta">Lab to second plant<br>15 questions &middot; about 10 minutes</div></div>
<p class="how">{scoring}</p>
<div class="proj"><span>Project</span><span>Scored by</span><span>Date</span></div>
{sc}
<div class="res"><div><b>The gate we are really at</b><div class="line"></div></div><div><b>The weakest answer, who closes it, by when</b><div class="line"></div></div></div>
<div class="ft"><span>Free to copy and share. The evidence behind every question is in First of a Kind, free to read at FirstTonne.com/read</span><span>First Tonne &middot; Teshiele Devprasad</span></div>
</body></html>'''
open(TMP+'/sc.html','w').write(html)
def _ftw(t):
    o=[]
    for n,ch in enumerate(t):
        if ch=='o': o.append('<i class="orb"></i>')
        elif ch=='i': o.append('<span class="l ii">\u0131<i class="seed"></i></span>')
        elif ch==' ': o.append(' ')
        else: o.append(f'<span class="l">{ch}</span>')
    return '<span class="ftw">'+''.join(o)+'</span>'
FTW=_ftw('first tonne')
og=f'''<!doctype html><html><head><meta charset="utf-8"><style>{fonts}
@font-face{{font-family:S;src:url({F}/serif-600.woff2);font-weight:600}}@font-face{{font-family:S;src:url({F}/serif-600i.woff2);font-weight:600;font-style:italic}}
@font-face{{font-family:Unb;src:url({F}/unbounded-var.woff2);font-weight:200 900}}
.ftw{{display:inline-block;font:600 1em/.95 Unb,sans-serif;letter-spacing:-.03em;white-space:nowrap}}.ftw .l{{display:inline-block}}.ftw .ii{{position:relative}}
.ftw .orb{{display:inline-block;width:.56em;height:.56em;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff 0,#2EE9FF 40%,#0A8FA3 100%);box-shadow:0 0 .3em #2EE9FF;vertical-align:-.02em;margin:0 .03em}}
.ftw .seed{{position:absolute;left:50%;top:.04em;width:.17em;height:.17em;margin-left:-.085em;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff 0,#2EE9FF 45%,#0A8FA3 100%);box-shadow:0 0 .22em #2EE9FF}}
body{{margin:0;width:1200px;height:630px;background:radial-gradient(900px 500px at 85% 10%,rgba(46,233,255,.16),transparent 60%),#07090D;color:#EEF2F7;font-family:G,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:0 90px;box-sizing:border-box}}
.logo{{font-size:40px;margin:0 0 44px}}
h1{{font:600 76px/1.02 S,serif;margin:0;max-width:980px}}h1 em{{color:#2EE9FF;text-shadow:0 0 28px rgba(46,233,255,.45)}}
.t{{font:500 21px P,monospace;letter-spacing:.08em;color:#BAC3D0;margin:40px 0 0;text-transform:uppercase}}.t b{{color:#2EE9FF;font-weight:500}}
.f{{font:400 22px G,sans-serif;color:#8E98AA;margin:18px 0 0}}</style></head><body>
<p class="logo">{FTW}</p>
<h1>Make better scale-up decisions, <em>before they cost a plant.</em></h1>
<p class="t">First <b>tonne</b> &middot; first <b>wafer</b> &middot; first <b>dose</b> &middot; first <b>gigawatt-hour</b></p>
<p class="f">The open reference for scaling deep tech &middot; founded by Teshiele Devprasad</p></body></html>'''
open(TMP+'/og.html','w').write(og)
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path':'/opt/pw-browsers/chromium'} if os.path.exists('/opt/pw-browsers/chromium') else {})); pg=b.new_page()
    pg.goto('file://'+TMP+'/sc.html'); pg.wait_for_timeout(500)
    pg.pdf(path=f'{S}/assets/five-gates-scorecard.pdf',format='A4',print_background=True,prefer_css_page_size=True)
    pg2=b.new_page(viewport={'width':1200,'height':630}); pg2.goto('file://'+TMP+'/og.html'); pg2.wait_for_timeout(500)
    pg2.screenshot(path=TMP+'/og.png')
    pg3=b.new_page(viewport={'width':180,'height':180}); pg3.set_content('<body style="margin:0;width:180px;height:180px;background:#07090D;display:flex;align-items:center;justify-content:center"><i style="width:96px;height:96px;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff 0,#2EE9FF 40%,#0A8FA3 100%);box-shadow:0 0 30px #2EE9FF"></i></body>')
    pg3.screenshot(path=f'{S}/assets/img/apple-touch-icon.png'); b.close()
from PIL import Image
Image.open(TMP+'/og.png').convert('RGB').save(f'{S}/assets/img/og.jpg',quality=88)
print('ok')
