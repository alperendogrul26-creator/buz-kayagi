# yarış gövdesi: az parçalı yeni doku düzeni + bütün desen sayfalarının yeni düzene aktarılması
import sys,time; sys.path.insert(0,'/tmp/k'); from gearlib import *; import pymeshlab as ml, xatlas, trimesh
from scipy.spatial import cKDTree
from concurrent.futures import ThreadPoolExecutor
t0=time.time(); T_=lambda s: print(round(time.time()-t0,1),s,flush=True); SRC='/home/user/g/t/'; OUT='/tmp/k/oy/t/'; import os; os.makedirs(OUT,exist_ok=True)
N1=int(sys.argv[1]) if len(sys.argv)>1 else 26000; CUT=.2215
m=list(trimesh.load('gd/govde.glb',process=False).geometry.values())[0]; P,F,uv,Nh=m.vertices.view(np.ndarray).copy(),m.faces.view(np.ndarray).copy(),np.asarray(m.visual.uv).copy(),np.asarray(m.vertex_normals).copy(); uv[:,1]=1-uv[:,1]   # trimesh v'yi çevirir, glTF düzenine dön
# --- sadeleştir (UV'siz), alt ucu düz kes
Q,inv=np.unique(np.round(P,6),axis=0,return_inverse=True); G=inv.ravel()[F]; g=(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2]); G=G[g]

def kes(V,F,c):
    s=V[:,1]>=c; k=s[F].sum(1); out=[F[k==3]]; V=list(V); E={}
    def ar(a,b):
        q=(min(a,b),max(a,b))
        if q not in E: t=(c-V[a][1])/(V[b][1]-V[a][1]); V.append(V[a]+(V[b]-V[a])*t); E[q]=len(V)-1
        return E[q]
    for f in F[(k==1)|(k==2)]:
        i=np.nonzero(s[f]==(s[f].sum()==1))[0][0]; a,b,d=f[i],f[(i+1)%3],f[(i+2)%3]; p,r=ar(a,b),ar(a,d); out.append(np.array([[a,p,r]]) if s[a] else np.array([[p,b,d],[p,d,r]]))
    return np.array(V),np.vstack(out)
W=np.load('oy/w7.npz'); Vq,Fq=W['V'],W['F']
# sarma yüzeyi ince yüzeye geri oturt (0,8 mm pay), alt ucu kes
Vq,Fq=kes(Vq,Fq,CUT); ms=ml.MeshSet(); ms.add_mesh(ml.Mesh(vertex_matrix=Vq,face_matrix=Fq.astype(np.int32))); ms.meshing_remove_unreferenced_vertices()
# kesilen paçanın iç yüzünü at: yalnız en büyük parça kalsın
ms.meshing_remove_connected_component_by_face_number(mincomponentsize=3000)
ms.meshing_decimation_quadric_edge_collapse(targetfacenum=N1,qualitythr=.4,preserveboundary=True,boundaryweight=2.,preservenormal=True,optimalplacement=True,planarquadric=True,planarweight=.002)
ms.meshing_repair_non_manifold_edges(); ms.meshing_remove_unreferenced_vertices(); c=ms.current_mesh(); V,f=c.vertex_matrix(),c.face_matrix(); T_(f'sade {len(f)}')
# normal: ince yüzeyin yumuşak normali
kd=cKDTree(P); fn=np.cross(V[f[:,1]]-V[f[:,0]],V[f[:,2]]-V[f[:,0]]); n0=np.zeros_like(V); [np.add.at(n0,f[:,i],fn) for i in range(3)]; n0=nrm(n0)
d,j=kd.query(V,k=12); w=np.exp(-(d/.008)**2)*np.clip((Nh[j]*n0[:,None]).sum(-1),0,1); n=(Nh[j]*w[...,None]).sum(1); l=np.linalg.norm(n,axis=1,keepdims=True); n=nrm(np.where(l>1e-3,n/np.maximum(l,1e-6),n0)*.7+.3*n0)
at=xatlas.Atlas(); at.add_mesh(V.astype('f4'),f.astype('u4'),n.astype('f4')); co=xatlas.ChartOptions(); co.max_iterations=4; co.max_cost=12.; co.normal_deviation_weight=.6; co.normal_seam_weight=.5; co.roundness_weight=.02; co.straightness_weight=3.; po=xatlas.PackOptions(); po.resolution=2048; po.padding=10; po.bilinear=True; po.blockAlign=False; at.generate(co,po); vm,f2,u2=at[0]; T_(f'atlas {at.chart_count} ada, {at.width}x{at.height}, köşe {len(vm)}, doluluk {at.utilization}')
LP,LN,f2,u2=V[vm],n[vm],f2.astype(int),u2.astype(float)
# glTF düzeni: v aşağı doğru (flipY=false) -> satır = v*S
S=2048
def ras(uv,F,S):
    T=uv[F]*S; e1=T[:,1]-T[:,0]; e2=T[:,2]-T[:,0]; ar=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0])/2; k=np.ceil(ar*4+6).astype(int); id=np.repeat(np.arange(len(F)),k); r=np.random.default_rng(1).random((len(id),2)); w=r.sum(1)>1; r[w]=1-r[w]; b=np.c_[1-r.sum(1),r]
    ix=np.clip((T[id]*b[...,None]).sum(1).astype(int),0,S-1); tid=np.full((S,S),-1); tid[ix[:,1],ix[:,0]]=id; ok=tid>=0; yy,xx=np.nonzero(ok); t=tid[yy,xx]; c=np.c_[xx+.5,yy+.5]-T[t,0]; det=e1[t,0]*e2[t,1]-e1[t,1]*e2[t,0]; det=np.where(np.abs(det)<1e-9,1e-9,det)
    u=np.clip((c[:,0]*e2[t,1]-c[:,1]*e2[t,0])/det,-.4,1.4); v=np.clip((e1[t,0]*c[:,1]-e1[t,1]*c[:,0])/det,-.4,1.4); return ok,yy,xx,t,np.c_[1-u-v,u,v]
ok,yy,xx,t,b=ras(u2,f2,S); lp=(LP[f2[t]]*b[...,None]).sum(1); ln=nrm((LN[f2[t]]*np.clip(b,0,1)[...,None]).sum(1)); T_(f'dolu {ok.mean():.2f}')
# ince yüzeyde yoğun örnekler
rn=np.random.default_rng(2); a=m.area_faces; ids=np.repeat(np.arange(len(F)),np.maximum(1,np.ceil(a/a.sum()*3.2e6).astype(int))); r=rn.random((len(ids),2)); w=r.sum(1)>1; r[w]=1-r[w]; hb=np.c_[1-r.sum(1),r][...,None]; hp=(P[F[ids]]*hb).sum(1); hn=nrm((Nh[F[ids]]*hb).sum(1)); T_(f'örnek {len(ids)}')
kd=cKDTree(hp,balanced_tree=False,compact_nodes=False); dd,ii=kd.query(lp,k=5,workers=4); ag=(hn[ii]*ln[:,None]).sum(-1); bi=ii[np.arange(len(ii)),(dd+.02*(ag<.3)).argmin(1)]; T_('eşleme')
su=(uv[F[ids[bi]]]*hb[bi]).sum(1)
def tan(P,F,uv):
    E1=P[F[:,1]]-P[F[:,0]]; E2=P[F[:,2]]-P[F[:,0]]; U1=uv[F[:,1]]-uv[F[:,0]]; U2=uv[F[:,2]]-uv[F[:,0]]; dt=U1[:,0]*U2[:,1]-U1[:,1]*U2[:,0]; dt=np.where(np.abs(dt)<1e-14,1e-14,dt); return (E1*U2[:,1:]-E2*U1[:,1:])/dt[:,None],(E2*U1[:,:1]-E1*U2[:,:1])/dt[:,None]
def cer(tid,N_,TB): tt=nrm(TB[0][tid]-N_*(TB[0][tid]*N_).sum(1,keepdims=True)); bb=np.cross(N_,tt); return tt,bb*np.sign((bb*TB[1][tid]).sum(1,keepdims=True))
TH,TL=tan(P,F,uv),tan(LP,f2,u2)
j=N.distance_transform_edt(~ok,return_distances=False,return_indices=True)
def oku(ad): return np.array(Image.open(SRC+ad+'.webp').convert('RGB')).astype('f4')
def al(I): h,w=I.shape[:2]; return np.stack([N.map_coordinates(I[...,c],[su[:,1]*h-.5,su[:,0]*w-.5],order=1,mode='nearest') for c in range(3)],-1)
def yaz(ad,v,S2=2048,**k): o=np.zeros((S,S,3),'f4'); o[yy,xx]=v; o=o[j[0],j[1]]; im=Image.fromarray(np.clip(o+.5,0,255).astype('u1')); im.save(OUT+ad+'.webp',**{'quality':91,'method':4,**k}) if S2==S else im.resize((S2,S2),Image.LANCZOS).save(OUT+ad+'.webp',**{'quality':91,'method':4,**k})
s=al(oku('g_n'))/127.5-1; bn=hn[bi]; tt,bb=cer(ids[bi],bn,TH); wn=nrm(tt*s[:,:1]+bb*s[:,1:2]+bn*np.maximum(s[:,2:],.05)); wn=np.where(((wn*ln).sum(1)>.15)[:,None],wn,ln); tt,bb=cer(t,ln,TL); ts=np.stack([(wn*tt).sum(1),(wn*bb).sum(1),(wn*ln).sum(1)],-1); yaz('g_n',ts*127.5+128,quality=92)
yaz('g_bolge',al(oku('g_bolge')),1024,lossless=True)
def biri(a): yaz(a,al(oku(a))); return a
with ThreadPoolExecutor(4) as ex: print(list(ex.map(biri,['g_golge','g_blok','g_buz','g_capraz','g_duz','g_hucre','g_kamuflaj','g_serit','g_topo','g_zikzak'])))
np.savez('oy/govde2.npz',P=LP,N=LN,F=f2,uv=u2); trimesh.Trimesh(LP,f2,vertex_normals=LN,visual=trimesh.visual.TextureVisuals(uv=np.c_[u2[:,0],1-u2[:,1]]),process=False).export('oy/govde2.glb'); T_('bitti')
