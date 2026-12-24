import sys; sys.path.insert(0,'/tmp/k')
from bas import *
def straps():
    def new(): i=Image.new('RGB',(2048,160),(0,0,128)); return i,ImageDraw.Draw(i)
    R=(255,0,128); f=ImageFont.truetype(FONT,104)
    for n in ('serit','capraz','duz','kare','zikzak'):
        i,d=new()
        if n=='serit': d.rectangle((0,0,2048,16),fill=R); d.rectangle((0,144,2048,160),fill=R); None
        if n=='capraz': [d.polygon([(x,160),(x+34,160),(x+104,0),(x+70,0)],fill=R) for x in range(-200,2300,70)]; None
        if n=='duz': [d.rectangle((0,y,2048,y+9),fill=R) for y in (26,125)]
        if n=='kare': [d.rectangle((x*40,y*40,x*40+39,y*40+39),fill=R) for x in range(52) for y in range(4) if (x+y)%2]
        if n=='zikzak': [d.line([(x*80+o,120-k),(x*80+40+o,40-k),(x*80+80+o,120-k)],fill=R,width=18) for x in range(-1,27) for o in (0,) for k in (-26,26)]
        a=np.array(i).astype(float); a[...,2]*=(.86+.14*np.sin(np.arange(160)*1.6))[:,None]; Image.fromarray(a.astype('u1')).save(OUT+f'sm_{n}.webp',quality=92)
straps()
