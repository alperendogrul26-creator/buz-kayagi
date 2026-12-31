# ham TRELLIS modelinin düz (ortografik) ön/arka görüntüleri: renk, normal, derinlik -> ham.npz
import numpy as np, trimesh, sys
from PIL import Image
s=trimesh.load('/mnt/project-files/buz-kayagi/kayakci-lisans/kayakci-trellis2-ham.glb',process=False); m=list(s.geometry.values())[0]
V=np.asarray(m.vertices); F=np.asarray(m.faces); uv=np.asarray(m.visual.uv); P=np.c_[-V[:,0],V[:,1]+.50072,-V[:,2]]*1.85
nrm=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); print('dış yön', (fn*(P[F].mean(1)-[0,1,0]))[:, [0,2]].sum(1).mean()>0)
_,fi,inv=np.unique(np.round(P,6),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); nn=np.zeros((len(fi),3)); [np.add.at(nn,inv[F[:,i]],fn) for i in range(3)]; Nn=nrm(nn)[inv]
A=np.array(m.visual.material.baseColorTexture.convert('RGB')).astype('f4'); print(A.shape,P.min(0),P.max(0))
a=np.linalg.norm(fn,axis=1)/2; id=np.repeat(np.arange(len(F)),np.maximum(2,np.ceil(a/a.sum()*9e6).astype(int))); r=np.random.default_rng(0).random((len(id),2)).astype('f4'); w=r.sum(1)>1; r[w]=1-r[w]; b=np.c_[1-r.sum(1),r][...,None]
hp=(P[F[id]]*b).sum(1).astype('f4'); hn=nrm((Nn[F[id]]*b).sum(1)).astype('f4'); hu=(uv[F[id]]*b).sum(1); h=A.shape[0]; ha=A[np.clip(((1-hu[:,1])*h).astype(int),0,h-1),np.clip((hu[:,0]*h).astype(int),0,h-1)]
np.savez('ham.npz',P=hp,N=hn,A=ha.astype('u1'))
PPM=850; W,H=1100,1640
def cek(yon):
    q=hn[:,2]*yon>.0; p=hp[q]; x=np.round(W/2+p[:,0]*PPM*yon).astype(int); y=np.round(H-20-p[:,1]*PPM).astype(int); k=(x>=0)&(x<W)&(y>=0)&(y<H); o=np.argsort(p[k][:,2]*yon); idx=np.full((H,W),-1); J=np.nonzero(q)[0][k][o]; idx[y[k][o],x[k][o]]=J; return idx
for ad,yon in (('on',1),('arka',-1)):
    i=cek(yon); ok=i>=0; c=np.full((H,W,3),255,'u1'); c[ok]=ha[i[ok]]; n=np.zeros((H,W,3),'f4'); n[ok]=hn[i[ok]]; L=nrm(np.array([-.4*yon,.6,.7*yon])); sh=np.clip((n@L),0,1)*.8+.15; g=np.full((H,W,3),230,'u1'); g[ok]=np.repeat((sh[ok]*235)[:,None],3,1)
    Image.fromarray(c).save(f'{ad}_renk.png'); Image.fromarray(g).save(f'{ad}_sekil.png'); np.save(f'{ad}_i.npy',i)
o=Image.new('RGB',(W*4,H)); [o.paste(Image.open(f),(W*k,0)) for k,f in enumerate(('on_renk.png','on_sekil.png','arka_renk.png','arka_sekil.png'))]; o.resize((2200,820)).save('ham.jpg',quality=88)
