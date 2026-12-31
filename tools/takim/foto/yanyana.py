from PIL import Image, ImageDraw, ImageFont
F=lambda s: ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',s)
D='/mnt/project-files/buz-kayagi/gercekci-kayakci/'
def yan(a,b,out,fs=44,bos=8):
    w,h=a.size; o=Image.new('RGB',(w*2+bos,h),'white'); o.paste(a,(0,0)); o.paste(b,(w+bos,0)); d=ImageDraw.Draw(o)
    for k,t in enumerate(('ŞİMDİKİ','YENİ ÖRNEK')):
        x=k*(w+bos)+16; tw=d.textlength(t,font=F(fs)); d.rounded_rectangle((x,14,x+tw+24,14+fs+18),8,fill=(15,25,45)); d.text((x+12,20),t,font=F(fs),fill='white')
    o.save(D+out,quality=92); return o
c=lambda n,b: Image.open('/tmp/gy/'+n).convert('RGB').crop(b)
L=[yan(c('e2_0_tam.png',(330,20,1070,1130)),c('h_0_tam.png',(330,20,1070,1130)),'13-magaza-onden.jpg'),yan(c('e2_0.7_kask.png',(300,110,1400,1150)),c('h_0.7_kask.png',(300,110,1400,1150)),'14-magaza-yakin.jpg'),yan(c('eski_y3.png',(1060,430,1660,1130)),c('h_y.png',(1060,430,1660,1130)),'15-yaris-arkadan.jpg',34),yan(c('e3_0.3_bot.png',(300,120,1180,1200)),c('h_0.3_bot.png',(300,120,1180,1200)),'16-magaza-bot.jpg')]
H=640; L=[i.resize((int(i.width*H/i.height),H)) for i in L]; o=Image.new('RGB',(sum(i.width for i in L)+20,H),'white'); x=0
for i in L: o.paste(i,(x,0)); x+=i.width+10
o.save('/tmp/gy/f3.jpg',quality=88)
