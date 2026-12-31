# GLB'yi dört yönden nokta serperek çizer: python gor.py <glb> <çıktı.png>
import sys, trimesh, numpy as np
from PIL import Image
g=list(trimesh.load(sys.argv[1],force='scene').geometry.values())[0]; n=1500000
p,f=trimesh.sample.sample_surface(g,n,seed=1); bc=trimesh.triangles.points_to_barycentric(g.triangles[f],p); uv=(g.visual.uv[g.faces[f]]*bc[...,None]).sum(1); T=np.array(g.visual.material.baseColorTexture.convert('RGB')); h,w=T.shape[:2]
c=T[np.clip(((1-uv[:,1])*h).astype(int),0,h-1),np.clip((uv[:,0]*w).astype(int),0,w-1)].astype(float); nn=g.face_normals[f]; S=520; sc=S*.95/np.ptp(g.bounds,axis=0).max(); ce=g.bounds.mean(0); O=[]
for a in (0,90,180,270):
    t=np.radians(a); R=np.array([[np.cos(t),0,np.sin(t)],[0,1,0],[-np.sin(t),0,np.cos(t)]]); q=(p-ce)@R.T; m=nn@R.T; k=m[:,2]>0; x=(S/2+q[k,0]*sc).astype(int); y=(S/2-q[k,1]*sc).astype(int); o=np.argsort(q[k,2]); im=np.full((S,S,3),255,'u1'); sh=(.55+.45*np.clip(m[k]@np.array([.3,.5,.8]),0,1))[:,None]; im[y[o],x[o]]=np.clip(c[k][o]*sh[o],0,255); O.append(im)
Image.fromarray(np.hstack(O)).save(sys.argv[2])
