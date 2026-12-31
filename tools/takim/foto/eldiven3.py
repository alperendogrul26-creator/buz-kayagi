# ham modelin açık elini baton tutan yumruğa çevirir -> el3_{1,-1}.npz (Y: mağaza, H: ham konum, W: el ağırlığı)
import numpy as np,trimesh,sys; from scipy import sparse as sp
nrm=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9); ss=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
def quat(q): x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
Q={1:[0.889579,0.169803,-0.052207,0.420822],-1:[0.89051,-0.164849,0.049864,0.421106]}; H={1:[.372,1.019,.012],-1:[-.372,1.019,.022]}; GR=np.array([-.0321,.0958,-.0003])
def rot(r):  # dönme vektörleri -> matrisler
    t=np.linalg.norm(r,axis=-1); k=nrm(r); K=np.zeros((len(r),3,3)); K[:,0,1],K[:,0,2],K[:,1,0],K[:,1,2],K[:,2,0],K[:,2,1]=-k[:,2],k[:,1],k[:,2],-k[:,0],-k[:,1],k[:,0]; return np.eye(3)+np.sin(t)[:,None,None]*K+(1-np.cos(t))[:,None,None]*(K@K)
def duz(V,F):   # sarma ağının basamaklarını al (Taubin)
    e=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); A=((lambda a:(a+a.T)>0)(sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(V),)*2).tocsr())).astype(float); W=sp.diags(1/np.asarray(A.sum(1)).ravel())@A; V=V.copy()
    for _ in range(8): V=V+.6*(W@V-V); V=V-.62*(W@V-V)
    return V
def yumruk(s_=1,ORAN=.68,ac=(40,62,62),yer=(.012,.050,.076),MER=(.117,-.017),RB=.0195):
    q=dict(np.load('/root/w/f/el_ham1.npz')); F=q['F']; q['V']=duz(q['V'],F); V=q['V'].copy()   # iki el de sol elden: aynı biçim, aynalı
    W=np.array([.375,1.02,.012]); d=nrm(np.array([.1,-1,.1])); b=np.array([1,0,.3]); b=nrm(b-d*(b@d)); a=np.cross(b,d)
    p=(V-W)@np.stack([d,b,a],1); s,h,x=p.T.copy()
    # parmak ekseni: ham eğri C0 -> baton çevresinde kapanan C1
    T0=.100; kn=np.array([[.100,.027],[.13,.026],[.15,.015],[.168,-.001],[.185,-.017],[.200,-.031]]); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(kn,axis=0),axis=1))]; t=np.linspace(0,L[-1],400)
    from scipy.interpolate import CubicSpline; C0=CubicSpline(L,kn,bc_type=((1,(1.,0.)),(2,(0.,0.))))(t); dt=t[1]; t0=nrm(np.gradient(C0,axis=0))
    ph=np.zeros(400)
    for A,y in zip(ac,yer): ph+=np.radians(A)*ss(y-.013,y+.013,t)
    t1=np.c_[np.cos(ph),-np.sin(ph)]; C1=C0[0]+np.r_[[[0,0]],np.cumsum((t1[1:]+t1[:-1])/2*dt,axis=0)]
    par=1-ss(-.026,-.036,h+.12*np.clip(.115-s,-.05,.05))*ss(.0,-.02,x)*ss(.158,.150,s)  # baş parmak dışarıda
    k=(s>T0-.004)&(par>0); P2=np.c_[s,h][k]; from scipy.spatial import cKDTree
    j=cKDTree(C0).query(P2)[1]; j=np.where(P2[:,0]<T0,0,j); n0=np.c_[-t0[:,1],t0[:,0]]; n1=np.c_[-t1[:,1],t1[:,0]]; r=P2-C0[j]; u=(r*t0[j]).sum(1); v=(r*n0[j]).sum(1); Y=C1[j]+u[:,None]*t1[j]+v[:,None]*n1[j]; w=par[k][:,None]; Y=P2*(1-w)+Y*w; s[k],h[k]=Y.T
    O=np.array(MER)   # avuç ile kapanan parmaklar arasındaki boşluk
    p=np.c_[s,h,x]; R=np.stack([d,b,a],1)   # sütunlar: ham çatı
    G=quat(Q[1]); Rg=np.stack([G[:,1],G[:,0],G[:,2]],1); D_=Rg@R.T   # ham -> oyun el çatısı
    an=np.arccos(np.clip((np.trace(D_)-1)/2,-1,1)); ek=np.array([D_[2,1]-D_[1,2],D_[0,2]-D_[2,0],D_[1,0]-D_[0,1]])/(2*np.sin(an)); print('dönüş',np.degrees(an).round(1),ek.round(2))
    s0=q['V']@d-W@d; bw=ss(-.028,.045,s0); wd=p@R.T; M=rot(ek[None]*an*ORAN*bw[:,None]); V2=np.einsum('nij,nj->ni',M,wd)
    o3=np.array([O[0],O[1],-.03]); g=(rot((ek*an*ORAN)[None])[0]@(R@o3)); hed=G@GR; V2=V2+(hed-g)*bw[:,None]; ax=G[:,2]; e=V2-hed; al=(e@ax)[:,None]*ax; rd=e-al; r_=np.linalg.norm(rd,axis=1,keepdims=True); V2=hed+al+rd/np.maximum(r_,1e-6)*np.where(bw[:,None]>.2,(np.maximum(r_,.004)**5+RB**5)**.2,r_); V2+=np.array(H[1]); print('kayma cm',((hed-g)*100).round(1))
    V0=q['V']; Wt=ss(-.026,.030,s0)
    if s_<0: V2=(V2-H[1])*[-1,1,1]+H[-1]; V0=V0*[-1,1,1]; F=F[:,::-1]
    return V0,V2,F,Wt,s0
def hazirla(n=6500):   # kes, sadeleştir -> el3.npz
    import pymeshlab as ml; from scipy.spatial import cKDTree
    V0,V,F,Wt,s0=yumruk(1); iç=np.clip((-.034-s0)/.010,0,1); D=nrm(np.array([.1,-1,.1])); hal=(np.abs(s0+.036)<.004); m0=V[hal].mean(0); e_=V-m0; e_=e_-(e_@D)[:,None]*D; V=V-e_*(.16*iç)[:,None]; k=(s0[F]>-.066).all(1); m=trimesh.Trimesh(V,F[k],process=False); m.remove_unreferenced_vertices(); c=max(m.split(only_watertight=False),key=lambda c:len(c.faces))
    ms=ml.MeshSet(); ms.add_mesh(ml.Mesh(vertex_matrix=np.asarray(c.vertices),face_matrix=np.asarray(c.faces,np.int32))); ms.meshing_decimation_quadric_edge_collapse(targetfacenum=n,preserveboundary=True,preservenormal=True,optimalplacement=False); c=ms.current_mesh(); Y=c.vertex_matrix(); YF=c.face_matrix(); d,j=cKDTree(V).query(Y); print('el',len(YF),'eşleşme',d.max())
    N0=np.asarray(trimesh.Trimesh(V0,F,process=False).vertex_normals)[j]; NY=np.asarray(trimesh.Trimesh(V,F,process=False).vertex_normals)[j]; _,VR,_,_,_=yumruk(-1)
    VR=VR-0; VR[:]=(V-H[1])*[-1,1,1]+H[-1]
    np.savez('/root/w/f/el3.npz',P0=V0[j],N0=N0,P=Y,N=NY,F=YF,W=Wt[j],PR=VR[j],s=s0[j])
if __name__=='__main__':
    hazirla()
    exec(open('/tmp/el0.py').read())
    V0,V,F,Wt,s0=yumruk(1); k=(s0[F]>-.045).all(1); p,nn=sac(V,F[k],600000); G=quat(Q[1]); c=np.array(H[1])+G@GR*.75
    ax=G[:,2]; import sys; O=np.array(H[1])+G@GR; r=np.random.default_rng(0).random((60000,2)); th=r[:,0]*6.283; e1,e2=G[:,0],G[:,1]; bn=np.cos(th)[:,None]*e1+np.sin(th)[:,None]*e2; bp=O+ax*(r[:,1:]*.22-.09)+bn*.019
    P=np.vstack([p,bp]); N=np.vstack([nn,bn]); C=np.vstack([np.full((len(p),3),235.),np.tile([230.,120,60],(len(bp),1))])
    I=[ciz(P,N,y,c,S=480,b=.27,col=C) for y in (np.array([-G[:,2],-G[:,1],G[:,0]]),np.array([G[:,2],-G[:,1],-G[:,0]]),np.array([G[:,0],-G[:,1],G[:,2]]),np.array([-G[:,0],-G[:,2],G[:,1]]),YON[0],YON[1],YON[2],YON[3])]
    Image.fromarray(np.vstack([np.hstack(I[:4]),np.hstack(I[4:])])).save('/tmp/gy/z.png')
