# ortak araçlar: modeli bir merkeze göre kutup haritasına açar, haritadan yama ağları keser, oyun paketine yazar
import sys; sys.path[:0]=['/root/w/u','/root/w/k']; import numpy as np,trimesh,json,cv2
from PIL import Image; from scipy import ndimage as N
nrm=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
ss=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
sd=lambda M: N.distance_transform_edt(M)-N.distance_transform_edt(~M)
sdw=lambda M: (lambda A: A[:,M.shape[1]//2:M.shape[1]//2+M.shape[1]])(sd(np.hstack([M,M])))if 0 else (lambda w,A: A[:,w:w*2])(M.shape[1],sd(np.hstack([M]*3)))
def paket(f): B=open(f,'rb').read(); n=int.from_bytes(B[:4],'little'); return B,n,json.loads(B[4:4+n])
def oku(pk,ad):
    B,n,J=pk; m=[m for m in J['parca'] if m['n']==ad][0]; o=4+n+m['o']; v=m['v']; q=lambda t,c,k,o_: np.frombuffer(B,t,c*k,o+o_).reshape(-1,k)
    d=dict(P=q('<u2',v,3,0)/65535*m['b']+m['a'],N=q('<i2',v,3,v*6)/32767.,U=q('<u2',v,2,v*12)/65535*m['d']+m['c'],F=q('<u2',m['i']//3,3,v*(24 if m['k']<0 else 16)).astype(int),k=m['k'])
    if m['k']<0: d['ji']=q('u1',v,4,v*16); d['jw']=q('u1',v,4,v*20)
    return d
def glb(y):
    m=trimesh.load(y,process=False); m=m if hasattr(m,'faces') else list(m.geometry.values())[0]; V=np.asarray(m.vertices).astype(float); F=np.asarray(m.faces); return V,F,np.asarray(m.visual.vertex_colors)[:,:3].astype('f4')
def vnorm(V,F):
    fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); return nrm(sum(np.stack([np.bincount(F[:,i],fn[:,k],minlength=len(V)) for k in range(3)],1) for i in range(3)))
class Isin:
    def __init__(s,V,F,C=None):
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        s.V,s.F,s.C=V,F,C; s.N=vnorm(V,F); s.R=RayMeshIntersector(trimesh.Trimesh(V,F,process=False))
    def __call__(s,o,d,coklu=False):   # -> vurdu, uzaklık, renk, normal
        l,r,t=s.R.intersects_location(o,d,multiple_hits=False); n=len(o); D=np.full(n,-1.); D[r]=np.linalg.norm(l-o[r],axis=1); w=trimesh.triangles.points_to_barycentric(s.V[s.F[t]],l); Q=np.zeros((n,3),'f4'); M=np.zeros((n,3),'f4')
        if s.C is not None: Q[r]=(s.C[s.F[t]]*w[...,None]).sum(1)
        M[r]=nrm((s.N[s.F[t]]*w[...,None]).sum(1)); return D,Q,M
class Kutup:
    def __init__(s,C,K,W=2048,H=1024): s.C,s.K,s.W,s.H=np.array(C,float),K,W,H; s.vv,s.uu=np.mgrid[0:H,0:W]; s.TH=(np.arange(H)+.5)/H/K
    def yon(s,u,v): th=v/s.H/s.K; ph=(u/s.W-.5)*2*np.pi; return np.stack([np.sin(th)*np.sin(ph),np.cos(th),np.sin(th)*np.cos(ph)],-1)
    def uv(s,P): d=P-s.C; r=np.linalg.norm(d,axis=-1); return (np.arctan2(d[...,0],d[...,2])/(2*np.pi)+.5)*s.W,np.arccos(np.clip(d[...,1]/r,-1,1))*s.K*s.H,r
    def ac(s,I,ic=False):   # dış yüzey haritası (ic: merkezden dışa ilk yüzey)
        d=s.yon(s.uu+.5,s.vv+.5).reshape(-1,3); o=np.repeat(s.C[None],len(d),0) if ic else s.C+d*1.; D,Q,M=I(o,d if ic else -d); R=np.where(D<0,-1.,D if ic else 1.-D); f=lambda a: a.reshape(s.H,s.W,-1); return f(R)[...,0],f(Q),f(M)
    def konum(s,R_,u,v):
        r=N.map_coordinates(np.c_[R_,R_[:,:2]],[np.clip(v-.5,0,s.H-1),np.mod(u-.5,s.W)],order=1,mode='nearest'); return s.C+r[...,None]*s.yon(u,v)
    def normal(s,R_,u,v,h=3.):
        v=np.maximum(v,h+1); du=h/np.maximum(np.sin(v/s.H/s.K),.05); a=s.konum(R_,u+du,v)-s.konum(R_,u-du,v); b=s.konum(R_,u,v+h)-s.konum(R_,u,v-h); return -nrm(np.cross(b,a))*s.isaret,nrm(a)
    isaret=1.
    def duz(s,A,w,q):   # açıya göre eşit genişlikte, ağırlıklı yumuşatma
        w=w*1.; 
        def g(X):
            Y=np.empty_like(X,dtype=float)
            for i in range(s.H): Y[i]=N.gaussian_filter1d(X[i],min(q/max(np.sin(s.TH[i]),.02),400),mode='wrap')
            return N.gaussian_filter1d(Y,q,axis=0,mode='nearest')
        d=g(w); return (g(A*w)/np.maximum(d,1e-6) if A.ndim==2 else np.stack([g(A[...,k]*w)/np.maximum(d,1e-6) for k in range(A.shape[2])],-1)),d
    def yama(s,F_,adim,R_,ek=0.,etek=0.,uv=None,al=None):   # F_>0 kalan alan; etek: kenar içe kıvrılır
        W,H=s.W,s.H; al=al or (0,W,0,H); us=np.linspace(al[0],al[1],max(3,int((al[1]-al[0])/adim)+1)); vs=np.linspace(max(al[2],.6),al[3],max(3,int((al[3]-al[2])/adim)+1)); g=np.stack(np.meshgrid(us,vs),-1).reshape(-1,2); nx=len(us); a=(np.arange(len(vs)-1)[:,None]*nx+np.arange(nx-1)).ravel(); G=np.r_[np.c_[a,a+nx,a+1],np.c_[a+1,a+nx,a+nx+1]]
        d=N.map_coordinates(F_,[np.clip(g[:,1]-.5,0,H-1),np.clip(g[:,0]-.5,0,W-1)],order=1,mode='nearest'); d=np.where(np.abs(d)<.05,.05,d); Q,G=kes(g,G,d); k_=np.unique(G,return_inverse=True); Q=Q[k_[0]]; G=k_[1].reshape(-1,3)
        P=s.konum(R_,Q[:,0],Q[:,1]); nn,_=s.normal(R_,Q[:,0],Q[:,1]); nn=nn*np.sign((nn*(P-s.C)).sum(1).mean()); P=P+nn*(ek if np.isscalar(ek) else N.map_coordinates(ek,[Q[:,1]-.5,Q[:,0]-.5],order=1,mode='nearest')[:,None])
        fn=np.cross(P[G[:,1]]-P[G[:,0]],P[G[:,2]]-P[G[:,0]]); G=G[:,::-1] if (fn*nn[G[:,0]]).sum(1).sum()<0 else G
        if etek:
            e=np.sort(np.vstack([G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]]),1); ko,sy=np.unique(e,axis=0,return_counts=True); S=set(map(tuple,ko[sy==1])); tam=al[1]-al[0]>=W
            es=[(x,y) for t in G for x,y in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0])) if (min(x,y),max(x,y)) in S and not (tam and (max(Q[x,0],Q[y,0])<.01 or min(Q[x,0],Q[y,0])>W-.01)) and min(Q[x,1],Q[y,1])>2]
            if es:
                es=np.array(es); kk=np.unique(es); ix={a:i for i,a in enumerate(kk)}; n0=len(P); a0=P[kk]; a1=a0+nrm(s.C-a0)*etek; tb=np.zeros((len(kk),3)); fnk=nrm(np.cross(P[es[:,1]]-P[es[:,0]],-nn[es[:,0]]))
                for (x,y),fk in zip(es,fnk): tb[ix[x]]+=fk; tb[ix[y]]+=fk
                tb=-nrm(tb); m=len(kk); P=np.vstack([P,a0,a1]); nn=np.vstack([nn,tb,tb]); Q=np.vstack([Q,Q[kk],Q[kk]]); G=np.vstack([G,[t for x,y in es for i,j in ((n0+ix[x],n0+ix[y]),) for t in ([j,i,i+m],[j,i+m,j+m])]])
        return P,nn,(np.c_[Q[:,0]/W,Q[:,1]/H] if uv is None else uv(Q)),G
def kes(V,G,d):
    d=np.asarray(d); s=d[G]>=0; c=s.sum(1); out=[G[c==3]]; V=[V]; n=len(V[0]); E={}; Q=[]
    def ar(a,b):
        q=(a,b) if a<b else (b,a)
        if q not in E: t=d[a]/(d[a]-d[b]); Q.append(V[0][a]*(1-t)+V[0][b]*t); E[q]=n+len(Q)-1
        return E[q]
    add=[]
    for f,q,k in zip(G[(c>0)&(c<3)],s[(c>0)&(c<3)],c[(c>0)&(c<3)]):
        i=list(q).index(k==1); a,b,e=f[i],f[(i+1)%3],f[(i+2)%3]; p,r=ar(a,b),ar(a,e); add+=[[a,p,r]] if k==1 else [[p,b,e],[p,e,r]]
    return (np.vstack([V[0],Q]) if Q else V[0]),(np.vstack([out[0],add]) if add else out[0])
def sade(p,n,uv=True,kirp=.4):
    if len(p[3])<=n: return p
    import hafif; hafif.YOL='/tmp/hfk_'; m=hafif.sade(trimesh.Trimesh(p[0],p[3],vertex_normals=p[1],visual=trimesh.visual.TextureVisuals(uv=p[2]),process=False),n,kirp); return np.asarray(m.vertices),nrm(np.asarray(m.vertex_normals)),np.asarray(m.visual.uv),np.asarray(m.faces)
topla=lambda L: (np.vstack([p[0] for p in L]),np.vstack([p[1] for p in L]),np.vstack([p[2] for p in L]),np.vstack([p[3]+sum(len(x[0]) for x in L[:i]) for i,p in enumerate(L)]))
def yaz(OUT,PAR,sil=(),kemik=5):   # PAR: ad -> (yakın, yarış) ; parça (P,N,U,F) ya da (P,N,U,F,ji,jw) ya da kemik no ile (P,N,U,F,k)
    def kodla(ad,p):
        V,Nn,U,F=p[:4]; k=kemik; ek=b''
        if len(p)==5: k=p[4]
        if len(p)==6: k=-1; ek=p[4].astype('u1').tobytes()+p[5].astype('u1').tobytes()
        n=len(V); assert n<65536,ad; a,b=V.min(0),np.maximum(np.ptp(V,axis=0),1e-6); c,d=U.min(0),np.maximum(np.ptp(U,axis=0),1e-6); q=np.round((V-a)/b*65535).astype('<u2').tobytes()+np.round(np.clip(nrm(Nn),-1,1)*32767).astype('<i2').tobytes()+np.round((U-c)/d*65535).astype('<u2').tobytes()+ek; F=F[np.lexsort((F.max(1),F.min(1)))]; q+=F.astype('<u2').tobytes(); q+=b'\0'*(-len(q)%4); r6=lambda x:[round(float(v),6) for v in x]; return dict(n=ad,v=n,i=int(F.size),k=int(k),a=r6(a),b=r6(b),c=r6(c),d=r6(d)),q
    for dosya,i in (('kayakci.bin',1),('kayakci_yakin.bin',0)):
        B,n,J=paket(OUT+dosya); base=4+n; meta=[]; buf=b''; var=set()
        for m in J['parca']:
            ad=m['n']; v=m['v']; boy=v*16+(v*8 if m['k']<0 else 0)+m['i']*2; boy+=-boy%4; q=B[base+m['o']:base+m['o']+boy]; var.add(ad)
            if ad in sil: continue
            if ad in PAR: m,q=kodla(ad,PAR[ad][i])
            m=dict(m); m['o']=len(buf); meta.append(m); buf+=q
        for ad in PAR:
            if ad not in var: m,q=kodla(ad,PAR[ad][i]); m['o']=len(buf); meta.append(m); buf+=q
        js=json.dumps(dict(J,parca=meta),separators=(',',':')).encode(); js+=b' '*(-len(js)%4); open(OUT+dosya,'wb').write(np.array([len(js)],'<u4').tobytes()+js+buf); print(dosya,len(js)+len(buf),{a:PAR[a][i][3].shape[0] for a in PAR})
def webp(OUT,ad,a,q=92,W=2048,H=1024):
    im=Image.fromarray(np.clip(np.asarray(a)+.5,0,255).astype('u1')).convert('RGB'); im.resize((W,H),Image.LANCZOS).save(OUT+'t/'+ad+'.webp',quality=q,method=4); im.resize((W//2,H//2),Image.LANCZOS).save(OUT+'t1/'+ad+'.webp',quality=q,method=4)
def fitil(P,Nn,en,yuk,ic,kes=7,kapali=True,kalin=None):   # yol boyunca lastik kenar: P yol, Nn yüzey normali, en yarım genişlik, yuk yükseklik, ic: içe kıvrılma payı; +yan taraf açıklık yönü
    n=len(P); T=nrm((np.roll(P,-1,0)-np.roll(P,1,0)) if kapali else np.gradient(P,axis=0)); Nn=nrm(Nn-T*(Nn*T).sum(1,keepdims=True)); Y=np.cross(T,Nn); w=np.linspace(np.pi,0,kes); pr=np.c_[np.cos(w)*en,np.sin(w)*yuk]; pn=np.c_[np.cos(w)/en,np.sin(w)/yuk]; pr=np.vstack([pr,[en*.9,-ic]]); pn=np.vstack([pn,[1,0]]); m=len(pr)
    V=(P[:,None]+Y[:,None]*pr[None,:,:1]+Nn[:,None]*pr[None,:,1:]).reshape(-1,3); M=nrm(Y[:,None]*pn[None,:,:1]+Nn[:,None]*pn[None,:,1:]).reshape(-1,3); i=np.arange(n if kapali else n-1); j=(i+1)%n; G=np.vstack([np.vstack([np.c_[i*m+k,j*m+k,i*m+k+1],np.c_[i*m+k+1,j*m+k,j*m+k+1]]) for k in range(m-1)]); fn=np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]); G=G if (fn*M[G[:,0]]).sum()>0 else G[:,::-1]; return V,M,np.zeros((len(V),2)),G
