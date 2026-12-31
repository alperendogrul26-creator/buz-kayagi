# ham modelden temiz gövde (mont+pantolon) ağı: sar, kes, sadeleştir -> g_ham.npz
import sys; KOL=.85; sys.path.insert(0,'/root/w/u'); import numpy as np, trimesh, pymeshlab as ml, json, time
from scipy.spatial import cKDTree
from scipy import sparse as sp
t0=time.time(); T=lambda *a: print(round(time.time()-t0,1),*a,flush=True); nrm=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
s=trimesh.load('/mnt/project-files/buz-kayagi/kayakci-lisans/kayakci-trellis2-ham.glb',process=False); m=list(s.geometry.values())[0]; V=np.asarray(m.vertices); P=np.c_[-V[:,0],V[:,1]+.50072,-V[:,2]]*1.85; F=np.asarray(m.faces)
Q,i=np.unique(np.round(P,6),axis=0,return_inverse=True); G=i.ravel()[F]; G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
d=np.linalg.norm(np.ptp(Q,axis=0)); ms=ml.MeshSet(); ms.add_mesh(ml.Mesh(vertex_matrix=Q.astype(float),face_matrix=G.astype(np.int32))); import os
if not os.path.exists('sar.npz'): ms.generate_alpha_wrap(alpha=ml.PercentageValue(.007/d*100),offset=ml.PercentageValue(.0009/d*100)); c=ms.current_mesh(); np.savez('sar.npz',V=c.vertex_matrix(),F=c.face_matrix())
q_=np.load('sar.npz'); V,F=q_['V'],q_['F']; T('sar',len(F))
B=open('/root/d/public/assets/takim/kayakci_yakin.bin','rb').read(); n=int.from_bytes(B[:4],'little'); J=json.loads(B[4:4+n]); mm=[q for q in J['parca'] if q['n']=='govde'][0]; v=mm['v']; o=4+n+mm['o']; OP=np.frombuffer(B,'<u2',v*3,o).reshape(-1,3)/65535*mm['b']+mm['a']; OF=np.frombuffer(B,'<u2',mm['i'],o+v*24).reshape(-1,3).astype(int)
sm,_=trimesh.sample.sample_surface(trimesh.Trimesh(OP,OF,process=False),300000,seed=1); dd,jj=cKDTree(sm).query(V,workers=-1); k_=np.clip((dd-.007)/np.maximum(dd,1e-6),0,1)*np.clip((.66-V[:,1])/.06,0,1); V=V+(sm[jj]-V)*k_[:,None]   # paçadaki kopça ve bağcık çıkıntıları
r=np.hypot(V[:,0]-.0065,V[:,2]-.018); X=np.abs(V[:,0]); sa=((X-.20)*.185-(V[:,1]-1.45)*.40)/(.185**2+.40**2)
f=np.minimum(V[:,1]-.232,1.663-V[:,1]); f=np.minimum(f,np.maximum(r-.100,np.where(V[:,2]<.03,1.634,1.600)-V[:,1])); f=np.minimum(f,np.maximum(.05-V[:,2],1.600-V[:,1])); f=np.minimum(f,np.where((X>.24)&(V[:,1]<1.25)&(V[:,1]>.95),-.034-((X-.375)*.099-(V[:,1]-1.02)*.990+(V[:,2]-np.where(V[:,0]>0,.012,.022))*.099),1.))
A=sp.coo_matrix((np.ones(len(F)*6),(np.r_[F[:,0],F[:,1],F[:,2],F[:,1],F[:,2],F[:,0]],np.r_[F[:,1],F[:,2],F[:,0],F[:,0],F[:,1],F[:,2]])),(len(V),)*2).tocsr(); W=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
kw=np.clip((.40-V[:,1])/.05,0,1)[:,None]
for _ in range(22): V=V+kw*.6*(W@V-V)
kw=np.clip((.60-V[:,1])/.06,0,1)[:,None]
for _ in range(9): V=V+kw*.6*(W@V-V)
for _ in range(3): f=.5*f+.5*(W@f)
def kes(V,G,d):  # d>0 kalan taraf, düzgün kesim
    V=list(V); d=list(d); out=[]; E={}
    def ar(a,b):
        q=(min(a,b),max(a,b))
        if q not in E: t=d[a]/(d[a]-d[b]); V.append(np.asarray(V[a])*(1-t)+np.asarray(V[b])*t); d.append(0.); E[q]=len(V)-1
        return E[q]
    for f in G:
        s=[d[i]>=0 for i in f]; k=sum(s)
        if k==3: out.append(f)
        elif k: i=s.index(k==1); a,b,c=f[i],f[(i+1)%3],f[(i+2)%3]; p,r=ar(a,b),ar(a,c); out+= [[a,p,r]] if k==1 else [[p,b,c],[p,c,r]]
    m=trimesh.Trimesh(np.array(V),np.array(out),process=False); m.remove_unreferenced_vertices(); L=m.split(only_watertight=False); m=max(L,key=lambda q:len(q.faces)); return np.array(m.vertices),np.array(m.faces)
V,F=kes(V,F,f); T('kes',len(F))
ms=ml.MeshSet(); ms.add_mesh(ml.Mesh(vertex_matrix=V,face_matrix=F.astype(np.int32))); ms.meshing_remove_connected_component_by_face_number(mincomponentsize=4000); ms.meshing_remove_unreferenced_vertices(); ms.meshing_repair_non_manifold_edges(); O={}
for k,nf in (('Y',26000),('L',11400)):
    ms.meshing_decimation_quadric_edge_collapse(targetfacenum=nf,qualitythr=.4,preserveboundary=True,boundaryweight=2.,preservenormal=True,optimalplacement=True,planarquadric=True,planarweight=.002); ms.meshing_remove_unreferenced_vertices(); c=ms.current_mesh(); O[k+'V'],O[k+'F']=c.vertex_matrix().copy(),c.face_matrix().copy(); T(k,len(O[k+'F']))
fn=np.cross(P[np.asarray(m.faces)[:,1]]-P[np.asarray(m.faces)[:,0]],P[np.asarray(m.faces)[:,2]]-P[np.asarray(m.faces)[:,0]])
for k in 'YL': t=trimesh.Trimesh(O[k+'V'],O[k+'F'],process=False); O[k+'N']=np.asarray(t.vertex_normals); T('dışa',(O[k+'N'][:,2]*np.sign(O[k+'V'][:,2]-.01)).mean())
np.savez('g_ham.npz',**O)
W_,H=1100,1640
from PIL import Image
im=[]
for y in (1,-1):
    t=trimesh.Trimesh(O['YV'],O['YF'],process=False); p,fi=trimesh.sample.sample_surface(t,1500000,seed=1); N_=t.face_normals[fi]; q=N_[:,2]*y>0; p,N_=p[q],N_[q]; o=np.argsort(p[:,2]*y); g=np.full((H//2,W_//2),255.); g[np.clip((H-20-p[o,1]*850)/2,0,H//2-1).astype(int),np.clip((W_/2+p[o,0]*850*y)/2,0,W_//2-1).astype(int)]=np.clip(N_[o]@nrm(np.array([-.4*y,.6,.7*y])),0,1)*190+35; im.append(g)
Image.fromarray(np.hstack(im).astype('u1')).save('govde.png')
