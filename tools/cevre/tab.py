import sys
from PIL import Image
L=sys.argv[1:]; o=Image.new('RGB',(1800,600*((len(L)+1)//2)))
for i,a in enumerate(L): o.paste(Image.open(f'/tmp/bl/out/{a}.png').convert('RGB').resize((900,600)),((i%2)*900,(i//2)*600))
o.save('/tmp/bl/tab.jpg')
