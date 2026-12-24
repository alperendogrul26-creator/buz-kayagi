import glob,sys,os; from PIL import Image
C=Image.new('RGB',(9*220,((len(glob.glob('/tmp/k/oy/kr/*.png'))+8)//9)*220),(30,45,80)); os.makedirs('/tmp/k/oy/kw',exist_ok=True)
for i,f in enumerate(sorted(glob.glob('/tmp/k/oy/kr/*.png'))):
    im=Image.open(f).convert('RGBA'); b=im.getchannel('A').point(lambda v:255*(v>20)).getbbox(); im=im.crop(b); k=min(300/im.width,264/im.height,1.); im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS); im.save('/tmp/k/oy/kw/'+os.path.basename(f)[:-4]+'.webp',quality=88,method=6)
    im.thumbnail((210,210)); C.paste(im,(i%9*220+(220-im.width)//2,i//9*220+(220-im.height)//2),im)
C.save('/tmp/k/oy/kr.jpg',quality=88); print(sum(os.path.getsize(f) for f in glob.glob('/tmp/k/oy/kw/*'))//1024,'KB')
