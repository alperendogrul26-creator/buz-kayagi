# desenleri mevcut hafif gövde düzenine aktarır (düzen değişmez) ve kumaş kıvrımı gölgesi/parlaklığı pişirir
import sys,time; sys.path.insert(0,'/tmp/k'); from gearlib import *; import trimesh
from scipy.spatial import cKDTree
from concurrent.futures import ThreadPoolExecutor
t0=time.time(); T_=lambda s: print(round(time.time()-t0,1),s,flush=True); SRC='/tmp/k/gd/t/'; OUT='/tmp/k/oy/t_el0/'; S=2048
m=list(trimesh.load('gd/govde.glb',process=False).geometry.values())[0]; P,F,uv,Nh=m.vertices.view(np.ndarray).copy(),m.faces.view(np.ndarray).copy(),np.asarray(m.visual.uv).copy(),np.asarray(m.vertex_normals).copy(); uv[:,1]=1-uv[:,1]
W=np.load('oy/govde2.npz'); LP,LN,f2,u2=W['P'],W['N'],W['F'],W['uv']
src=open('oy/govde2.py').read(); exec(src[src.index('def ras('):src.index('\nok,yy,xx')])
ok,yy,xx,t,b=ras(u2,f2,S); lp=(LP[f2[t]]*b[...,None]).sum(1); ln=nrm((LN[f2[t]]*np.clip(b,0,1)[...,None]).sum(1))
rn=np.random.default_rng(2); a=m.area_faces; ids=np.repeat(np.arange(len(F)),np.maximum(1,np.ceil(a/a.sum()*3.2e6).astype(int))); r=rn.random((len(ids),2)); w=r.sum(1)>1; r[w]=1-r[w]; hb=np.c_[1-r.sum(1),r][...,None]; hp=(P[F[ids]]*hb).sum(1); hn=nrm((Nh[F[ids]]*hb).sum(1))
kd=cKDTree(hp,balanced_tree=False,compact_nodes=False); dd,ii=kd.query(lp,k=5,workers=4); ag=(hn[ii]*ln[:,None]).sum(-1); bi=ii[np.arange(len(ii)),(dd+.02*(ag<.3)).argmin(1)]; su=(uv[F[ids[bi]]]*hb[bi]).sum(1); T_('eşleme')
j=N.distance_transform_edt(~ok,return_distances=False,return_indices=True)
def oku(ad): return np.array(Image.open(SRC+ad+'.webp').convert('RGB')).astype('f4')
def al(I): h,w=I.shape[:2]; return np.stack([N.map_coordinates(I[...,c],[su[:,1]*h-.5,su[:,0]*w-.5],order=1,mode='nearest') for c in range(3)],-1)
def yaz(ad,v,**k): o=np.zeros((S,S,3),'f4'); o[yy,xx]=v; o=o[j[0],j[1]]; Image.fromarray(np.clip(o+.5,0,255).astype('u1')).save(OUT+ad+'.webp',**{'quality':91,'method':4,**k})
# çukurluk: komşu yüzey noktaları teğet düzlemin üstünde mi (kıvrım dibi) altında mı (kıvrım sırtı); üç ölçekte
import os
if os.path.exists('oy/cukur.npz') and '+' not in sys.argv: C=list(np.load('oy/cukur.npz')['c'])
else:
    q=(yy%2==0)&(xx%2==0); p1,n1=lp[q],hn[bi[q]]; C=[]
    for n,rs in ((260000,1),(60000,2),(14000,3)):
        s=np.random.default_rng(rs).choice(len(hp),n,replace=False); K=cKDTree(hp[s]); d,i=K.query(p1,k=40,workers=4); v=hp[s][i]-p1[:,None]; w=((hn[s][i]*n1[:,None]).sum(-1)>-.2)*1.; R=np.sqrt((w*d*d).sum(1)/np.maximum(w.sum(1),1)); C.append(((v*n1[:,None]).sum(-1)*w).sum(1)/np.maximum(w.sum(1),1)/np.maximum(R,1e-4)); T_(f'ölçek {R.mean()*1000:.0f} mm, {np.percentile(C[-1],[5,50,95]).round(3)}')
    def tam(c): o=np.zeros((S//2,S//2),'f4'); m1=np.zeros((S//2,S//2),'f4'); o[yy[q]//2,xx[q]//2]=c; m1[yy[q]//2,xx[q]//2]=1; o=N.gaussian_filter(o,1.)/np.maximum(N.gaussian_filter(m1,1.),1e-3); return N.zoom(o,2,order=1)[yy,xx]
    C=[tam(c) for c in C]; np.savez('oy/cukur.npz',c=np.array(C));
g=al(oku('g_golge')); z=al(oku('g_bolge'))/255
import json; k=json.load(open('oy/kiv.json'))
iz=np.maximum(*[np.exp(-(((lp[:,0]-x)/.026)**4+((lp[:,1]-y)/.042)**4)) for x,y in ((-.035,1.408),(.039,1.405))])*(ln[:,2]>.2)   # göğüsteki eski kabartma harfler silinir
n_=np.array(Image.open('oy/gn_ham.webp').convert('RGB')).astype('f4')[yy,xx]; n_=n_*(1-iz[:,None])+np.array([128,128,255.])*iz[:,None]; yaz('g_n',n_,quality=93); C=[c*(1-iz) for c in C]
cv=sum(a*np.clip(c/s,-1.2,1.6) for a,c,s in zip(k['agir'],C,k['olcek'])); sh=np.where(cv>0,1/(1+k['koyu']*cv),1-k['acik']*cv)  # dip koyulaşır, sırt aydınlanır
g[:,0]=np.clip(g[:,0]*sh,0,255); el=z[:,2:]; rg=np.clip(k['puruz']+k['pk']*cv,.34,.86)*255; g[:,1]=rg*(1-el[:,0])+np.clip(g[:,1],150,255)*el[:,0]; g[:,2]=np.clip(128+90*cv,0,255); yaz('g_golge',g,quality=92); T_('gölge')
def biri(a): yaz(a,al(oku(a))); return a
L_=[a for a in sys.argv[1:] if a!='+']
if L_:
    with ThreadPoolExecutor(4) as ex: print(list(ex.map(biri,L_)))
T_('bitti')
