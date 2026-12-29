from PIL import Image, ImageDraw, ImageFont
import sys,glob
out=sys.argv[1]
f=ImageFont.truetype(glob.glob('/usr/share/fonts/**/DejaVuSansMono-Bold.ttf',recursive=True)[0],11)
T=["AY TEST - PRESS 1 TO 9, 0 = SILENCE","","1 ONE AY TONE, 3.5 MHZ","2 + 28 MHZ","3 + TURBOSOUND: 3 AYS, A CHORD","4 + DAC SWITCHED ON","5 + DMA PLAYING SILENCE TO THE DAC","6 + 300 HZ INTERRUPT (IM 2)","7 + SOFT SID RUNNING, NO NOTES","8 + AY REGISTERS WRITTEN 50 A SEC","9 + ONE DISK CALL","","NEXTREG 06    08    09    07"]
im=Image.new('1',(256,192),0); d=ImageDraw.Draw(im); d.fontmode='1'
g=ImageFont.load_default(8) if False else f
for i,l in enumerate(T):
    # 8 x 8 cells, 35 characters of 7 pixels
    d.text((4,i*12+(4 if i else 2)),l,1,font=f)
px=im.load(); b=bytearray(6912)
for y in range(192):
    for x in range(256):
        if px[x,y]: b[((y&7)<<8)|((y&0x38)<<2)|((y&0xC0)<<5)|(x>>3)]|=0x80>>(x&7)
for i in range(768): b[6144+i]=0x47
open(out+'/aytest.scr','wb').write(b)
h=bytearray()
for c in '0123456789ABCDEF':
    q=Image.new('1',(8,8),0); e=ImageDraw.Draw(q); e.fontmode='1'; e.text((1,-2),c,1,font=ImageFont.truetype(f.path,9)); p=q.load()
    for y in range(8): h.append(sum((0x80>>x) if p[x,y] else 0 for x in range(8)))
open(out+'/aytest.hex','wb').write(h)
