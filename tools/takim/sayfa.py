import glob,os; from PIL import Image; from concurrent.futures import ThreadPoolExecutor as X
S='/home/user/g/t/'; G='/tmp/k/oy/t/'; O='/tmp/k/oy/cik/'; os.makedirs(O+'t',exist_ok=True); os.makedirs(O+'t1',exist_ok=True)
def f(p):
    a=os.path.basename(p)[:-5]; q=G+a+'.webp'; p=q if os.path.exists(q) else p; im=Image.open(p).convert('RGB'); kay=a=='g_bolge'; nor=a in('g_n','bn','tn') or a[:3]=='hn_'
    im.save(O+'t/'+a+'.webp',quality=88 if nor else 86,method=5,lossless=False) if not kay else im.save(O+'t/'+a+'.webp',lossless=True,method=5)
    h=im.resize((max(32,im.width//2),max(32,im.height//2)),Image.LANCZOS); h.save(O+'t1/'+a+'.webp',quality=86 if nor else 82,method=5) if not kay else h.save(O+'t1/'+a+'.webp',lossless=True,method=5); return a
with X(4) as e: list(e.map(f,sorted(glob.glob(S+'*.webp'))))
for d in ('t','t1'): z={os.path.basename(q)[:-5]:os.path.getsize(q)//1024 for q in glob.glob(O+d+'/*.webp')}; print(d,sum(z.values()),'KB',sorted(z.items(),key=lambda t:-t[1])[:14])
