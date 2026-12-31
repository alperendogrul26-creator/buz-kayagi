# yarış eldiveni: yakın eldivenden deliksiz sadeleştirme (biçim önce, doku koordinatı sonra yüzeyden) -> el_0, el_1.  python el_yaris.py <takim klasörü>
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *; import pymeshlab; from scipy.spatial import cKDTree; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
OUT=sys.argv[1]; HEDEF=1500; pk=paket(OUT+'kayakci_yakin.bin'); PAR={}
for ad in ('el_0','el_1'):
    d=oku(pk,ad); P,Nn,U,F=d['P'],d['N'],d['U'],d['F']; n=len(P); _,kc=connected_components(coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),(n,n)),False)
    _,i0,k=np.unique(np.round(P/.0002).astype(int),axis=0,return_index=True,return_inverse=True); k=k.ravel(); G=k[F]; G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]; ms=pymeshlab.MeshSet(); ms.add_mesh(pymeshlab.Mesh(P[i0],G)); ms.meshing_close_holes(maxholesize=60); ms.meshing_decimation_quadric_edge_collapse(targetfacenum=HEDEF,qualitythr=.4,preservenormal=True,preservetopology=True,optimalplacement=True,preserveboundary=True); m=ms.current_mesh(); V,T=m.vertex_matrix(),m.face_matrix()
    r=np.random.default_rng(0); fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); ar=np.linalg.norm(fn,axis=1); f=r.choice(len(F),260000,p=ar/ar.sum()); b=r.dirichlet((1,1,1),len(f)); q=lambda A:(A[F[f]]*b[...,None]).sum(1); SP,SN,SU,SC=q(P),nrm(q(Nn)),q(U),kc[F[f][:,0]]; t=cKDTree(SP)
    tn=nrm(np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]])); c=V[T].mean(1); dd,j=t.query(c,k=24); uy=(SN[j]*tn[:,None]).sum(-1)>.2; ch=np.array([np.bincount(SC[a[o]] if o.any() else SC[a]).argmax() for a,o in zip(j,uy)]); W=np.zeros((len(T),3,2))
    for g in np.unique(ch): s=SC==g; tt=cKDTree(SP[s]); e=ch==g; W[e]=SU[s][tt.query(V[T[e]].reshape(-1,3))[1]].reshape(-1,3,2)
    _,j=t.query(V,k=40); vn=vnorm(V,T); w=((SN[j]*vn[:,None]).sum(-1)>.1)*1.+1e-6; vn=nrm((SN[j]*w[...,None]).sum(1)); key=np.c_[T.ravel(),np.round(W.reshape(-1,2)*4096)].astype(int); kk,ii,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); V2,U2,N2,T2=V[kk[:,0]],W.reshape(-1,2)[ii],vn[kk[:,0]],inv.ravel().reshape(-1,3); p=(V2,N2,U2,T2)
    if d['k']<0: _,j=cKDTree(P).query(V2); p+=(d['ji'][j],d['jw'][j])
    else: p+=(d['k'],)
    e=np.sort(np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1); print(ad,'üçgen',len(T),'nokta',len(V2),'açık kenar',(np.unique(e,axis=0,return_counts=True)[1]==1).sum(),'parça',len(np.unique(ch)),'k',d['k']); PAR[ad]=p
B=open(OUT+'kayakci_yakin.bin','rb').read(); yaz(OUT,{a:(p,p) for a,p in PAR.items()}); open(OUT+'kayakci_yakin.bin','wb').write(B)   # yalnız yarış paketi değişir
