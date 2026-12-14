import sys
from fontTools import subset
from PIL import Image, ImageDraw, ImageFont
S='/tmp/src/fonts/'; O='/home/claude/site/assets/'
fonts={'anton':S+'anton/Anton.ttf','grotesk-400':S+'cover/SpaceGrotesk.ttf','grotesk-500':S+'cover/SpaceGrotesk-500.ttf','grotesk-700':S+'cover/SpaceGrotesk-700.ttf','plexmono-400':S+'cover/PlexMono-Regular.ttf','plexmono-500':S+'cover/PlexMono-Medium.ttf'}
for n,p in fonts.items():
    opts=subset.Options(); opts.flavor='woff2'; opts.layout_features=['*']
    f=subset.load_font(p,opts); s=subset.Subsetter(opts)
    s.populate(unicodes=list(range(0x20,0x7f))+list(range(0xa0,0x180))+[0x2018,0x2019,0x201c,0x201d,0x2013,0x2014,0x2026,0x2022,0x2192,0x2190,0x00b7,0x2713,0x2715,0x20ac,0x2122])
    s.subset(f); subset.save_font(f,O+f'fonts/{n}.woff2',opts)
c=Image.open('/mnt/project-files/book-production/First-of-a-Kind_ebook-cover_1600x2400.jpg').convert('RGB')
for w in (480,800):
    im=c.resize((w,w*3//2),Image.LANCZOS); im.save(O+f'img/cover-{w}.webp',quality=86); im.save(O+f'img/cover-{w}.jpg',quality=86,optimize=True)
# OG image
og=Image.new('RGB',(1200,630),'#0D0D0F'); cv=c.resize((360,540),Image.LANCZOS); og.paste(cv,(780,45))
d=ImageDraw.Draw(og)
A=ImageFont.truetype(S+'anton/Anton.ttf',92); G=ImageFont.truetype(S+'cover/SpaceGrotesk-700.ttf',40); M=ImageFont.truetype(S+'cover/PlexMono-Medium.ttf',24)
d.text((70,70),'SCALEWRIGHT',font=M,fill='#FF4D1C')
d.text((70,130),'SCALING',font=A,fill='#F2F2EE'); d.text((70,240),'DEEP TECH',font=A,fill='#FF4D1C')
d.text((70,380),'From pilot plant to profit.',font=G,fill='#F2F2EE')
d.text((70,520),'scalewrightadvisory.com',font=M,fill='#8E8E94')
og.save(O+'img/og.jpg',quality=88)
# apple touch icon
ic=Image.new('RGB',(180,180),'#0D0D0F'); d=ImageDraw.Draw(ic); F=ImageFont.truetype(S+'anton/Anton.ttf',150)
d.text((90,82),'*',font=F,fill='#FF4D1C',anchor='mm'); ic.save(O+'img/apple-touch-icon.png')
