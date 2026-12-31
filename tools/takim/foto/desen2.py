# öbür desenleri eski gövde sayfasından yeni atlasa taşır: python desen2.py <takim klasörü>   (önce doku2.py)
import sys, numpy as np, json, trimesh, time
from PIL import Image
from scipy import ndimage as N
from scipy.spatial import cKDTree
from concurrent.futures import ThreadPoolExecutor
OUT=sys.argv[1]; ESKI='/root/d/public/assets/takim/'; S=2048; t0=time.time()
A=np.load('atlas.npz'); yy,xx,lp,ln,MO,ey,ex,esu,jd=[A[k] for k in ('yy','xx','lp','ln','MO','ey','ex','esu','jd')]
B=open(ESKI+'kayakci_yakin.bin','rb').read(); n=int.from_bytes(B[:4],'little'); J=json.loads(B[4:4+n]); m=[m for m in J['parca'] if m['n']=='govde'][0]; o=4+n+m['o']; v=m['v']
OP=np.frombuffer(B,'<u2',v*3,o).reshape(-1,3)/65535*m['b']+m['a']; OU=np.frombuffer(B,'<u2',v*2,o+v*12).reshape(-1,2)/65535*m['d']+m['c']; OF=np.frombuffer(B,'<u2',m['i'],o+v*24).reshape(-1,3).astype(int)
tm=trimesh.Trimesh(OP,OF,process=False); sp,fi=trimesh.sample.sample_surface(tm,2500000,seed=2); bc=trimesh.triangles.points_to_barycentric(tm.triangles[fi],sp); su=(OU[OF[fi]]*bc[...,None]).sum(1); sn=tm.face_normals[fi]
bo=np.array(Image.open(ESKI+'t/g_bolge.webp').convert('RGB')).astype('f4'); h=bo.shape[0]; cls=bo[np.clip((su[:,1]*h).astype(int),0,h-1),np.clip((su[:,0]*h).astype(int),0,h-1)].argmax(1)   # 0 mont 1 pantolon 2 eldiven
uv=np.zeros((len(lp),2))
for c,sec in ((0,MO>.5),(1,MO<=.5)):
    k=np.nonzero(cls==c)[0]; d,i=cKDTree(sp[k]).query(lp[sec],k=4,workers=-1); i=k[i]; w=((sn[i]*ln[sec][:,None]).sum(-1)>.0)*1.+1e-3; w=w/(d+1e-4)**2; j=w.argmax(1); uv[sec]=su[i[np.arange(len(j)),j]]; print(c,sec.sum(),np.percentile(d[:,0],[50,95,99]).round(4),round(time.time()-t0,1),flush=True)
def bir(ad):
    I=np.array(Image.open(ESKI+'t/'+ad+'.webp').convert('RGB').resize((S,S),Image.BILINEAR)).astype('f4'); al=lambda u: np.stack([N.map_coordinates(I[...,c],[u[:,1]*S-.5,u[:,0]*S-.5],order=1,mode='nearest') for c in range(3)],-1)
    o=np.zeros((S,S,3),'f4'); o[ey,ex]=al(esu); o[yy,xx]=al(uv); o=o[jd[0],jd[1]]; im=Image.fromarray(np.clip(o+.5,0,255).astype('u1')); im.save(OUT+'t/'+ad+'.webp',quality=93,method=3); im.resize((S//2,S//2),Image.LANCZOS).save(OUT+'t1/'+ad+'.webp',quality=92,method=3); return ad
with ThreadPoolExecutor(4) as ex_: print(list(ex_.map(bir,['g_'+a for a in 'duz blok capraz zikzak topo kamuflaj hucre buz'.split()])),round(time.time()-t0,1))
