"""Builds the downloadable tools for /tools/ into site/assets/tools/.
Run after gen.py:  SITE_OUT=site python3 source/make_tools.py /path/to/manuscript-source
(needs playwright + Chromium, openpyxl, python-docx). The manuscript folder holds src/z_toolkit.md and src/chNN.md."""
import os, re, sys, html, tempfile
from playwright.sync_api import sync_playwright
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
import docx
from docx.shared import Pt, RGBColor

S = os.path.abspath(os.environ.get('SITE_OUT', 'site'))
SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/src'
OUT = f'{S}/assets/tools'
os.makedirs(OUT, exist_ok=True)
TMP = tempfile.mkdtemp()
F = f'file://{S}/assets/fonts'
INK, ACC, MUTE = '#16181D', '#C2410C', '#5F6269'

TK = open(f'{SRC}/src/z_toolkit.md', encoding='utf-8').read()
def section(md, start, stop=r'^## '):
    m = re.search(start, md, re.M)
    rest = md[m.end():]
    n = re.search(stop, rest, re.M)
    return rest[:n.start()] if n else rest
def inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    t = re.sub(r'\*(.+?)\*', r'<i>\1</i>', t)
    return t
def md2html(md):
    out, lines, i = [], md.strip('\n').split('\n'), 0
    while i < len(lines):
        l = lines[i]
        if not l.strip(): i += 1; continue
        if l.startswith('### '): out.append(f'<h3>{inline(l[4:])}</h3>'); i += 1; continue
        if l.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].startswith('|'):
                if not re.match(r'^\|\s*-', lines[i]): rows.append([c.strip() for c in lines[i].strip('|').split('|')])
                i += 1
            h = ''.join(f'<th>{inline(c)}</th>' for c in rows[0])
            b = ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>' for r in rows[1:])
            out.append(f'<table><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table>'); continue
        if re.match(r'^- \[ \] ', l):
            items = []
            while i < len(lines) and re.match(r'^- \[ \] ', lines[i]): items.append(lines[i][6:]); i += 1
            out.append('<ul class="ck">' + ''.join(f'<li><span class="bx"></span>{inline(x)}</li>' for x in items) + '</ul>'); continue
        if l.startswith('- '):
            items = []
            while i < len(lines) and lines[i].startswith('- '): items.append(lines[i][2:]); i += 1
            out.append('<ul>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + '</ul>'); continue
        if re.match(r'^\d+\. ', l):
            items = []
            while i < len(lines) and re.match(r'^\d+\. ', lines[i]): items.append(re.sub(r'^\d+\. ', '', lines[i])); i += 1
            out.append('<ol>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + '</ol>'); continue
        out.append(f'<p>{inline(l)}</p>'); i += 1
    return '\n'.join(out)

FONTS = f'''@font-face{{font-family:Anton;src:url({F}/anton.woff2)}}
@font-face{{font-family:G;src:url({F}/grotesk-400.woff2);font-weight:400}}@font-face{{font-family:G;src:url({F}/grotesk-700.woff2);font-weight:700}}
@font-face{{font-family:P;src:url({F}/plexmono-500.woff2)}}'''
CSS = FONTS + f'''@page{{size:A4;margin:13mm 14mm 14mm}}
body{{margin:0;font:400 9.6pt/1.42 G,sans-serif;color:{INK}}}
.top{{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid {INK};padding-bottom:6px;margin-bottom:10px}}
h1{{font:400 25pt/1 Anton,sans-serif;text-transform:uppercase;margin:0}}h1 em{{font-style:normal;color:{ACC}}}
.k{{font:500 7.5pt P,monospace;letter-spacing:.14em;text-transform:uppercase;color:{ACC};margin:0 0 4px}}
.meta{{font:500 7.5pt P,monospace;color:{MUTE};text-align:right;line-height:1.5}}
h2{{font:700 11.5pt G,sans-serif;margin:14px 0 4px;padding-top:6px;border-top:1px solid #D3D0C7;break-after:avoid}}
h3{{font:700 10pt G,sans-serif;margin:10px 0 3px;break-after:avoid}}h3 .l{{font:400 15pt/1 Anton,sans-serif;color:{ACC};margin-right:6px}}
p{{margin:4px 0}}ul,ol{{margin:4px 0 6px;padding-left:18px}}li{{margin:2px 0}}
ol.big>li{{margin:0 0 7px;padding-left:4px}}ol.big>li::marker{{font:700 10pt G,sans-serif;color:{ACC}}}
ul.ck{{list-style:none;padding-left:0}}ul.ck li{{display:flex;gap:8px;align-items:flex-start;padding:3px 0;border-top:1px solid #ECE9E2;break-inside:avoid}}
.bx{{flex:0 0 9px;height:9px;border:1.2px solid {INK};margin-top:3px}}
table{{width:100%;border-collapse:collapse;font-size:8.4pt;margin:6px 0}}th{{text-align:left;font:500 7.2pt P,monospace;letter-spacing:.06em;text-transform:uppercase;color:{MUTE};border-bottom:1.5px solid {INK};padding:4px 6px}}
td{{vertical-align:top;border-bottom:1px solid #E2DFD7;padding:5px 6px}}tr{{break-inside:avoid}}
.blk{{border:1px solid #D3D0C7;padding:7px 10px 10px;margin:7px 0;break-inside:avoid}}.blk b{{display:block}}.blk .hint{{color:{MUTE};font-size:8.6pt}}
.ln{{border-bottom:1px solid #B9B6AD;height:17px}}
.chk{{break-inside:avoid}}.chk .ch{{font:500 7.2pt P,monospace;color:{MUTE};letter-spacing:.08em;text-transform:uppercase;margin:12px 0 0}}
.ft{{margin-top:14px;padding-top:5px;border-top:1px solid #D3D0C7;display:flex;justify-content:space-between;font:500 6.8pt P,monospace;color:{MUTE}}}'''
def doc(kicker, title, meta, body):
    return f'''<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>
<div class="top"><div><p class="k">First of a Kind &middot; {kicker}</p><h1>{title}</h1></div><div class="meta">{meta}</div></div>
{body}<div class="ft"><span>Free to copy and use. From First of a Kind, free to read at firsttonne.com/read</span><span>Teshiele Devprasad</span></div></body></html>'''

# ---- PDFs from the Toolkit ----
tea = section(TK, r'^## Tool 1\..*$')
dil = section(TK, r'^## Tool 3\..*$')
ai = section(TK, r'^## Tool 4\..*$')
dec = section(TK, r'^## Tool 5\..*$')
gates = section(TK, r'^## Tool 2\..*$')
gates = re.sub(r'^\*A printable.*\n', '', gates, flags=re.M)
gates_html = re.sub(r'<h3>Gate ([A-E])\. ', r'<h3><span class="l">\1</span>Gate \1. ', md2html(gates))

pdfs = {}
pdfs['tea-starter-template'] = doc('Toolkit, Tool 1', 'TEA <em>starter</em> template', 'What it costs to make it,<br>and how sure you are',
    md2html(tea).replace('<ol>', '<ol class="big">') + '<p style="margin-top:10px;color:#5F6269">A working spreadsheet version of this template is free at firsttonne.com/tools.</p>')
dil_html = md2html(dil).replace('<ol>', '<ol class="big">')
pdfs['diligence-quick-list'] = doc('Toolkit, Tool 3', 'Diligence <em>quick list</em>', 'Twelve questions that separate<br>a scale-up story from a plan', dil_html)
pdfs['ai-tool-map'] = doc('Toolkit, Tool 4', 'AI tool map <em>by stage</em>', 'Where AI helps scale-up,<br>and where it misleads', md2html(ai))
# decision paper: prompts with writing space
items = re.findall(r'^- \*\*(.+?):\*\* (.+)$', dec, re.M)
intro = dec.strip().split('\n')[0]
blocks = ''.join(f'<div class="blk"><b>{html.escape(h)}</b><span class="hint">{inline(t)}</span>' + '<div class="ln"></div>' * (4 if h in ('What has to be true', 'Evidence for each', 'Premortem', 'Kill criteria') else 2) + '</div>' for h, t in items)
pdfs['decision-paper'] = doc('Toolkit, Tool 5', 'Decision paper <em>with kill criteria</em>', 'One page before every<br>major commitment',
    f'<p>{inline(intro)}</p><div class="proj" style="display:flex;gap:16px;font:500 7.5pt P,monospace;color:#5F6269;margin:8px 0"><span style="flex:1;border-bottom:1px solid #B9B6AD;padding-bottom:9px">Project</span><span style="flex:1;border-bottom:1px solid #B9B6AD;padding-bottom:9px">Prepared by</span><span style="flex:1;border-bottom:1px solid #B9B6AD;padding-bottom:9px">Date</span></div>{blocks}')
# gate checklists: master gates + every chapter's own checklist
chs = []
for n in range(1, 25):
    md = open(f'{SRC}/src/ch{n:02d}.md', encoding='utf-8').read()
    title = re.search(r'^# Chapter \d+\. (.+)$', md, re.M).group(1)
    m = re.search(r'^## (Gate checklist[^\n]*)\n', md, re.M)
    if not m: continue
    body = section(md, r'^## Gate checklist[^\n]*$')
    chs.append(f'<div class="chk"><p class="ch">Chapter {n} &middot; {html.escape(title)}</p><h3>{inline(m.group(1).replace("Gate checklist: ", "").capitalize())}</h3>{md2html(body)}</div>')
pdfs['gate-checklists'] = doc('Toolkit, Tool 2 and every chapter', 'Gate <em>checklists</em>', 'The five master gates,<br>then all 24 chapter checklists',
    '<p>A gate passes when every box is ticked with evidence, not with a promise. If a box can\'t be ticked, write down who will tick it, by when, and what it costs to wait.</p><h2>The five master gates</h2>'
    + gates_html.split('</p>', 1)[1] + '<h2 style="break-before:page">Chapter by chapter</h2>' + ''.join(chs))

with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': '/opt/pw-browsers/chromium'} if os.path.exists('/opt/pw-browsers/chromium') else {}))
    pg = b.new_page()
    for k, h in pdfs.items():
        open(f'{TMP}/{k}.html', 'w').write(h)
        pg.goto(f'file://{TMP}/{k}.html'); pg.wait_for_timeout(300)
        pg.pdf(path=f'{OUT}/first-of-a-kind_{k}.pdf', format='A4', print_background=True, prefer_css_page_size=True)
    b.close()

# ---- Decision paper, editable (Word) ----
d = docx.Document()
st = d.styles['Normal']; st.font.name = 'Calibri'; st.font.size = Pt(10.5)
d.add_heading('Decision paper with kill criteria', 0)
p = d.add_paragraph(); r = p.add_run('First of a Kind · Toolkit, Tool 5. ' + re.sub(r'\*', '', intro)); r.italic = True
d.add_paragraph('Project:\t\t\tPrepared by:\t\t\tDate:')
for h, t in items:
    d.add_heading(h, 2)
    q = d.add_paragraph(re.sub(r'\*', '', t)); q.runs[0].font.color.rgb = RGBColor(0x5F, 0x62, 0x69); q.runs[0].italic = True
    if h == 'Premortem':
        for i in range(1, 4): d.add_paragraph(f'{i}. ')
    elif h in ('What has to be true', 'Evidence for each'):
        for i in range(1, 6): d.add_paragraph(f'Assumption {i}: ')
    else: d.add_paragraph('')
d.add_paragraph('Free to copy and use. From First of a Kind by Teshiele Devprasad, free to read at firsttonne.com/read').runs[0].font.size = Pt(8)
d.save(f'{OUT}/first-of-a-kind_decision-paper.docx')

# ---- TEA starter template, working spreadsheet ----
wb = Workbook()
H = Font(bold=True, color='FFFFFF'); HF = PatternFill('solid', fgColor='16181D')
INP = PatternFill('solid', fgColor='FFF4E8'); B = Font(bold=True); thin = Side(style='thin', color='D3D0C7')
def head(ws, row, vals, widths=None):
    for c, v in enumerate(vals, 1):
        x = ws.cell(row, c, v); x.font = H; x.fill = HF; x.alignment = Alignment(wrap_text=True, vertical='center')
    if widths:
        for c, w in enumerate(widths, 1): ws.column_dimensions[chr(64 + c)].width = w
rm = wb.active; rm.title = 'Read me'
rm.column_dimensions['A'].width = 110
lines = ['TEA starter template · First of a Kind, Toolkit Tool 1', '',
 'A techno-economic analysis answers one question: at what cost can this plant make its product, and how sure are we? Chapter 4 explains the method.', '',
 'How to use it', '1. On the Inputs sheet, replace the EXAMPLE numbers (orange cells) with yours. Give every input an optimistic, base and conservative value, and say where it came from.',
 '2. The Results sheet calculates cost per tonne for all three cases, at steady state and in year 1 of ramp-up.',
 '3. Copy the workbook to compare the first plant (FOAK) with the nth plant. Never present the nth-plant number alone.',
 '4. List the assumptions that would kill the project, and the test for each, on the Kill assumptions sheet.', '',
 'Three rules',
 '1. If an input comes from the lab, say so in the Source column. Lab numbers are hypotheses.',
 '2. Scale capital with the six-tenths rule only for screening (Ch 10), and label it a Class 5 estimate.',
 '3. Update the TEA at every gate. A TEA that hasn\'t changed since the pitch deck is a brochure.', '',
 'Simplifications: one main product, costs per tonne, capital recovered with a capital recovery factor (no tax, no inflation, no working capital). Good for screening and comparing cases, not for a bankable model.', '',
 'Free to copy and use. From First of a Kind by Teshiele Devprasad, free to read at firsttonne.com/read']
for i, t in enumerate(lines, 1):
    c = rm.cell(i, 1, t); c.alignment = Alignment(wrap_text=True)
    if i == 1: c.font = Font(bold=True, size=14)
    if t in ('How to use it', 'Three rules'): c.font = B
inp = wb.create_sheet('Inputs')
head(inp, 1, ['Block', 'Input', 'Unit', 'Optimistic', 'Base', 'Conservative', 'Source', 'Notes'], [14, 40, 14, 13, 13, 13, 16, 52])
rows = [
 ('Capacity', 'Nameplate capacity', 't product / yr', 10000, 10000, 10000, 'Design basis', ''),
 ('Availability', 'Uptime at steady state', '%', 90, 85, 75, 'Ramp-up assumption', 'Nth-plant studies often assume 90% or more; a first plant won\'t start there (Ch 10)'),
 ('Availability', 'Uptime in year 1', '%', 65, 50, 30, 'Ramp-up assumption', 'Use reference-class ramp-up data, not the fast case (Ch 10)'),
 ('Capital', 'Installed cost (before contingency)', '$', 38e6, 45e6, 60e6, 'Estimate', 'State the AACE estimate class (Ch 10)'),
 ('Capital', 'Contingency', '% of installed', 25, 40, 60, 'Estimate class', 'Match it to the number of new process steps'),
 ('Raw materials', 'Main feedstock use', 't feed / t product', 1.15, 1.25, 1.45, 'Pilot data', 'Rises as yield falls. Pilot data, not lab data (Ch 5, 7)'),
 ('Raw materials', 'Main feedstock price', '$ / t feed', 350, 400, 480, 'Supplier quotes', 'Use price history, not one quote (Ch 12)'),
 ('Raw materials', 'Other materials and catalysts', '$ / t product', 40, 50, 70, 'Quotes', ''),
 ('Utilities', 'Power use', 'MWh / t product', 0.7, 0.8, 1.0, 'Heat and mass balance', ''),
 ('Utilities', 'Power price', '$ / MWh', 70, 80, 100, 'Tariff', ''),
 ('Utilities', 'Heat use', 'GJ / t product', 3.5, 4, 5, 'Heat and mass balance', ''),
 ('Utilities', 'Heat price', '$ / GJ', 7, 8, 10, 'Tariff', ''),
 ('Utilities', 'Cooling and water', '$ / t product', 8, 10, 14, 'Heat and mass balance', ''),
 ('Labour', 'Operators per shift', 'people', 4, 4, 5, 'Operating model', 'Ch 11, 21'),
 ('Labour', 'Shift crews', 'crews', 5, 5, 5, 'Operating model', 'Five crews cover 24/7 with leave'),
 ('Labour', 'Cost per operator', '$ / yr', 65000, 70000, 80000, 'Benchmarks', ''),
 ('Labour', 'Support and management staff', 'people', 5, 6, 8, 'Operating model', ''),
 ('Labour', 'Cost per support staff', '$ / yr', 85000, 90000, 100000, 'Benchmarks', ''),
 ('Maintenance', 'Maintenance per year', '% of installed capital', 2.5, 3, 4, 'Benchmarks', 'Often higher in the first years of a new plant'),
 ('Waste', 'Waste treatment and disposal', '$ / t product', 10, 15, 25, 'Quotes', 'Often missing. Include it (Ch 12)'),
 ('Finance', 'Discount rate', '%', 8, 10, 12, 'Capital stack', 'Ch 14, 15'),
 ('Finance', 'Project life', 'years', 20, 20, 15, 'Design basis', ''),
 ('Revenue', 'Product price', '$ / t product', 2400, 2200, 1900, 'Customer evidence', 'From offtake terms and customer evidence (Ch 17, 18)'),
 ('Revenue', 'Co-product credit', '$ / t product', 30, 0, 0, 'Customer evidence', ''),
]
R = {}
for i, r in enumerate(rows, 2):
    for c, v in enumerate(r, 1):
        x = inp.cell(i, c, v); x.border = Border(bottom=thin)
        if 4 <= c <= 6: x.fill = INP; x.number_format = '#,##0.00' if isinstance(v, float) and v < 100 else '#,##0'
        if c == 8: x.alignment = Alignment(wrap_text=True)
    R[r[1]] = i
dv = DataValidation(type='list', formula1='"Lab (hypothesis),Pilot data,Vendor,Supplier quotes,Estimate,Benchmarks,Heat and mass balance,Design basis,Customer evidence,Tariff,Operating model,Ramp-up assumption,Estimate class,Capital stack,Quotes"', allow_blank=True)
inp.add_data_validation(dv); dv.add(f'G2:G{len(rows)+1}')
inp.cell(len(rows) + 3, 1, 'Orange cells are EXAMPLE numbers. Replace them with yours. Optimistic = the case that makes the economics look best.').font = Font(italic=True, color='5F6269')
inp.freeze_panes = 'D2'
res = wb.create_sheet('Results')
head(res, 1, ['Result', 'Unit', 'Optimistic', 'Base', 'Conservative'], [44, 16, 15, 15, 15])
def ref(name, col): return f"Inputs!{col}{R[name]}"
def f(expr_by_col):
    return [expr_by_col(c) for c in 'DEF']
out = []
def add(label, unit, fn, bold=False, fmt='#,##0'):
    out.append((label, unit, fn, bold, fmt))
crf = lambda c: f"({ref('Discount rate',c)}/100*(1+{ref('Discount rate',c)}/100)^{ref('Project life',c)}/((1+{ref('Discount rate',c)}/100)^{ref('Project life',c)}-1))"
cap = lambda c: f"{ref('Installed cost (before contingency)',c)}*(1+{ref('Contingency',c)}/100)"
prod = lambda c: f"{ref('Nameplate capacity',c)}*{ref('Uptime at steady state',c)}/100"
prod1 = lambda c: f"{ref('Nameplate capacity',c)}*{ref('Uptime in year 1',c)}/100"
lab = lambda c: f"({ref('Operators per shift',c)}*{ref('Shift crews',c)}*{ref('Cost per operator',c)}+{ref('Support and management staff',c)}*{ref('Cost per support staff',c)})"
mnt = lambda c: f"{ref('Maintenance per year',c)}/100*{ref('Installed cost (before contingency)',c)}"
var = lambda c: (f"({ref('Main feedstock use',c)}*{ref('Main feedstock price',c)}+{ref('Other materials and catalysts',c)}"
                 f"+{ref('Power use',c)}*{ref('Power price',c)}+{ref('Heat use',c)}*{ref('Heat price',c)}+{ref('Cooling and water',c)}+{ref('Waste treatment and disposal',c)})")
add('Capital incl. contingency', '$', lambda c, rc, i: f"={cap(c)}")
add('Capital recovery factor', '', lambda c, rc, i: f"={crf(c)}", fmt='0.000')
add('Annual capital charge', '$ / yr', lambda c, rc, i: f"={cap(c)}*{crf(c)}")
add('Output at steady state', 't / yr', lambda c, rc, i: f"={prod(c)}")
add('STEADY STATE: cost per tonne', '', None, True)
add('  Capital', '$ / t', lambda c, rc, i: f"={cap(c)}*{crf(c)}/({prod(c)})")
add('  Raw materials', '$ / t', lambda c, rc, i: f"={ref('Main feedstock use',c)}*{ref('Main feedstock price',c)}+{ref('Other materials and catalysts',c)}")
add('  Energy and utilities', '$ / t', lambda c, rc, i: f"={ref('Power use',c)}*{ref('Power price',c)}+{ref('Heat use',c)}*{ref('Heat price',c)}+{ref('Cooling and water',c)}")
add('  Labour', '$ / t', lambda c, rc, i: f"={lab(c)}/({prod(c)})")
add('  Maintenance', '$ / t', lambda c, rc, i: f"={mnt(c)}/({prod(c)})")
add('  Waste', '$ / t', lambda c, rc, i: f"={ref('Waste treatment and disposal',c)}")
add('Total cost per tonne', '$ / t', lambda c, rc, i: f"=SUM({rc}{i-6}:{rc}{i-1})", True)
add('Price plus co-product credit', '$ / t', lambda c, rc, i: f"={ref('Product price',c)}+{ref('Co-product credit',c)}")
add('Margin per tonne', '$ / t', lambda c, rc, i: f"={rc}{i-1}-{rc}{i-2}", True)
add('YEAR 1 OF RAMP-UP', '', None, True)
add('Output in year 1', 't / yr', lambda c, rc, i: f"={prod1(c)}")
add('Total cost per tonne in year 1', '$ / t', lambda c, rc, i: f"=({cap(c)}*{crf(c)}+{lab(c)}+{mnt(c)})/({prod1(c)})+{var(c)}", True)
add('Margin per tonne in year 1', '$ / t', lambda c, rc, i: f"={ref('Product price',c)}+{ref('Co-product credit',c)}-{rc}{i-1}", True)
for i, (label, unit, fn, bold, fmt) in enumerate(out, 2):
    res.cell(i, 1, label).font = Font(bold=bold); res.cell(i, 2, unit)
    if fn:
        for j, (icol, rc) in enumerate(zip('DEF', 'CDE')):
            x = res.cell(i, 3 + j, fn(icol, rc, i)); x.number_format = fmt; x.font = Font(bold=bold)
    for c in range(1, 6): res.cell(i, c).border = Border(bottom=thin)
n = len(out) + 3
for t in ['Show every time: cost per tonne split by block, the five inputs that move it most, and FOAK and nth-plant cases side by side.',
          'To find the five inputs that matter most: change one input at a time from base to conservative and watch Total cost per tonne.']:
    res.cell(n, 1, t).font = Font(italic=True, color='5F6269'); n += 1
ka = wb.create_sheet('Kill assumptions')
head(ka, 1, ['Assumption', 'If wrong, why it could kill the project', 'Test that would check it', 'Owner', 'By when', 'Result'], [36, 40, 40, 14, 12, 30])
for i in range(2, 10):
    for c in range(1, 7): ka.cell(i, c).border = Border(bottom=thin)
wb.save(f'{OUT}/first-of-a-kind_tea-starter-template.xlsx')
print('tools built:', sorted(os.listdir(OUT)))
