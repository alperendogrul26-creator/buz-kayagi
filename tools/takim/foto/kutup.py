# kask modelini kutup haritasına açar (u: çevre, ön .5; v: tepeden açı) -> kutup.npz
import numpy as np,trimesh,json
from PIL import Image
from scipy import ndimage as N
nrm=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def paket(f): B=open(f,'rb').read(); n=int.from_bytes(B[:4],'little'); return B,n,json.loads(B[4:4+n])
def oku(pk,ad):
    B,n,J=pk; m=[m for m in J['parca'] if m['n']==ad][0]; o=4+n+m['o']; v=m['v']; q=lambda t,c,k,o_: np.frombuffer(B,t,c*k,o+o_).reshape(-1,k)
    return dict(P=q('<u2',v,3,0)/65535*m['b']+m['a'],N=q('<i2',v,3,v*6)/32767.,U=q('<u2',v,2,v*12)/65535*m['d']+m['c'],F=q('<u2',m['i']//3,3,v*(24 if m['k']<0 else 16)).astype(int))
if __name__=='__main__':
    E=oku(paket('/root/d/public/assets/takim/kayakci_yakin.bin'),'h_yaris'); P,U=E['P'],E['U']
    # eski eşleme: u=azimut, v=kutup açısı; merkez en küçük kareler
    from scipy.optimize import least_squares
    def f(c): d=P-c[:3]; r=np.linalg.norm(d,axis=1); v=np.arccos(np.clip(d[:,1]/r,-1,1))*c[3]; a=(np.arctan2(d[:,0],d[:,2])/(2*np.pi)*1.+.5); k=(U[:,0]>.02)&(U[:,0]<.98)&(U[:,1]>.1); return np.r_[(v-U[:,1])[k],(a-U[:,0])[k]]
    for s in (1,-1):
        g=lambda c: np.r_[(lambda d,r:np.arccos(np.clip(d[:,1]/r,-1,1))*c[3]-U[:,1])(P-c[:3],np.linalg.norm(P-c[:3],axis=1)),((lambda x:(x+.5)%1-.5)((s*np.arctan2(P[:,0]-c[0],P[:,2]-c[2])/(2*np.pi)+.5-U[:,0])))[U[:,1]>.1]]
        m=least_squares(g,[.0065,1.755,.01,.4]); print(s,m.x.round(4),'hata',np.abs(m.fun).max().round(4),np.abs(m.fun).mean().round(5))
    m=trimesh.load('/root/w/k/kask.glb',process=False); m=list(m.geometry.values())[0]; V=np.asarray(m.vertices); F=np.asarray(m.faces); uv=np.asarray(m.visual.uv); T=np.array(m.visual.material.baseColorTexture.convert('RGB')).astype('f4'); h=T.shape[0]
    V=np.c_[-V[:,0],V[:,1],-V[:,2]]*.28+[.0066,1.744,.0085]; tm=trimesh.Trimesh(V,F,process=False)
    _,ix,iv=np.unique(np.round(V,6),axis=0,return_index=True,return_inverse=True); iv=iv.ravel(); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); vn=np.zeros((len(ix),3)); [np.add.at(vn,iv[F[:,i]],fn) for i in range(3)]; vn=nrm(vn)[iv]
    C=np.array([.0066,1.7747,.0154]); K=.3745; W,H=2048,1024; R=np.full(W*H,-1.); I=np.full((W*H,3),0.,'f4'); NN=np.zeros((W*H,3),'f4')
    for s in range(6):
        p,f=trimesh.sample.sample_surface(tm,3000000,seed=s); b=trimesh.triangles.points_to_barycentric(V[F[f]],p); d=p-C; r=np.linalg.norm(d,axis=1); u=np.arctan2(d[:,0],d[:,2])/(2*np.pi)+.5; v=np.arccos(d[:,1]/r)*K; k=np.minimum((u*W).astype(int),W-1)+W*np.clip((v*H).astype(int),0,H-1)
        o=np.argsort(r); k=k[o]; r=r[o]; R2=np.full(W*H,-1.); J=np.full(W*H,-1); R2[k]=r; J[k]=o; up=R2>R; R[up]=R2[up]; j=J[up]; t=(uv[F[f[j]]]*b[j][...,None]).sum(1); I[up]=T[np.clip(((1-t[:,1])*h).astype(int),0,h-1),np.clip((t[:,0]*h).astype(int),0,h-1)]; NN[up]=nrm((vn[F[f[j]]]*b[j][...,None]).sum(1))
    R,I,NN=R.reshape(H,W),I.reshape(H,W,3),NN.reshape(H,W,3); print('dolu',(R>0).mean()); np.savez('kutup.npz',R=R.astype('f4'),I=I,N=NN,C=C,K=K)
    g=N.gaussian_filter(np.where(R>0,R,0),6)/np.maximum(N.gaussian_filter((R>0)*1.,6),1e-3); a=np.clip((R-.08)/.09,0,1)*255; b=np.clip((R-g)/.004*.5+.5,0,1)*255
    o=np.vstack([np.repeat(a[...,None],3,2),np.repeat(b[...,None],3,2),np.clip(I*2.2,0,255)]).astype('u1'); Image.fromarray(o).resize((1400,2100)).save('/tmp/gy/z.png')
