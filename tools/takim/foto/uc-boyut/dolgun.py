# eldiven, omuz ve kolları biraz dolgunlaştırır (Alpi, 31 Ara 2026): python dolgun.py <takim klasörü> <dolgunlaşmamış takim klasörü>
# yer değiştirme yakın ağda düzgün bir alan olarak hesaplanır, iki paket aynı alanı kullanır; doku koordinatı ve ağırlık değişmez
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *; from scipy.spatial import cKDTree
OUT,ESKI=sys.argv[1:3]; ORAN=float(sys.argv[3]) if len(sys.argv)>3 else .35   # 0 = denemedeki gövde, 1 = Alpi'ye "fazla ince" gelen (1 Oca 2027)
OM,KOL,ON,GOG,BEL=-.004,.000,.006,-.012,.014   # omuz, üst kol, ön kol, göğüs ve sırt, bel (m); .022 .017 .011 .009 0 Alpi'ye "omuz göğüs ve sırtı fazla yapılı" geldi
ICE,DUZ=.011,.50                                # omuzu içe alma (m), kas gibi duran kabarıkları düzleme oranı
EL,SIS=1.09,.0020                                               # eldiven oranı ve kumaş kalınlığı (m)
pk={f:paket(ESKI+f) for f in ('kayakci_yakin.bin','kayakci.bin')}; IS=pk['kayakci.bin'][2]['iskelet']; ye=lambda a: np.array(IS['yer'][IS['ad'].index(a)])
def agir(d,b): return (d['jw']*np.isin(d['ji'],b)).sum(1)/255.
def alan(d):
    P,Nn=d['P'],d['N']; t=cKDTree(P); yan=np.where(agir(d,[6,7,8,9])>agir(d,[14,15,16,17]),1,-1); kol=np.maximum(agir(d,[7,8,9]),agir(d,[15,16,17])); omz=np.maximum(agir(d,[6]),agir(d,[14]))
    # genlik: kemik boyunca konumdan
    m=0*kol
    for s,(a,b,c) in ((1,('LeftArm','LeftForeArm','LeftHand')),(-1,('RightArm','RightForeArm','RightHand'))):
        A,B,C=ye(a),ye(b),ye(c); o=np.clip(((P-A)@(B-A))/((B-A)@(B-A)),0,1); q=np.clip(((P-B)@(C-B))/((C-B)@(C-B)),0,1); g=OM+(KOL-OM)*ss(.15,.75,o); g=g+(ON-g)*ss(.0,.8,q); m=np.where(yan==s,g,m)
    gov=1-np.clip(kol+omz,0,1); ust=ss(1.26,1.42,P[:,1])*(1-ss(1.52,1.60,P[:,1])); kapu=1-ss(1.56,1.61,P[:,1]); x=np.abs(P[:,0]); a=kol*m+omz*OM*ss(.05,.17,x)*kapu+gov*(GOG*ss(1.16,1.32,P[:,1])*(1-ss(1.47,1.57,P[:,1]))+BEL*ss(1.00,1.12,P[:,1])*(1-ss(1.20,1.34,P[:,1]))*(.35+.65*ss(.05,.13,x)))
    # yön ve genliği yüzeyde yumuşat: kırışıklar büyümesin, koltuk altında gövde ile kol karışmasın
    dd,j=t.query(P,k=160); w=np.exp(-(dd/.022)**2)*np.maximum((Nn[j]*Nn[:,None]).sum(-1),0)*np.exp(-((kol[j]-kol[:,None])/.35)**2); w[:,0]+=1e-6; w/=w.sum(1,keepdims=True)
    for _ in range(4): Nn=nrm((Nn[j]*w[...,None]).sum(1))
    for _ in range(4): a=(a[j]*w).sum(1)
    D=Nn*a[:,None]
    # omuzu içe al: gövdede yana doğru artar, üst kolda dirseğe doğru biter
    u=0*kol
    for s,(a_,b_) in ((1,('LeftArm','LeftForeArm')),(-1,('RightArm','RightForeArm'))): A,B=ye(a_),ye(b_); o=np.clip(((P-A)@(B-A))/((B-A)@(B-A)),0,1); u=np.where(yan==s,1-ss(.1,1.,o),u)
    ic=ICE*ss(.05,.19,x)*(kol*u+(1-kol)*ss(1.20,1.36,P[:,1]))*(1-ss(1.55,1.62,P[:,1]))
    for _ in range(4): ic=(ic[j]*w).sum(1)
    D[:,0]-=np.sign(P[:,0])*ic
    Q=P
    for _ in range(30): Q=(Q[j]*w[...,None]).sum(1)
    b=DUZ*ss(1.12,1.24,P[:,1])*(1-ss(1.49,1.55,P[:,1]))*np.where(kol>.5,u,1)
    for _ in range(4): b=(b[j]*w).sum(1)
    return (D+(Q-P)*b[:,None])*ORAN
def normal(P0,P1,F,N0):   # biçim değişince ışık da değişsin: yüzey normalindeki farkı ekle
    _,k=np.unique(np.round(P0/.0002).astype(int),axis=0,return_inverse=True); k=k.ravel(); G=k[F]; m=k.max()+1
    def h(P):
        f=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); o=np.zeros((m,3)); [np.add.at(o,G[:,i],f) for i in range(3)]; return nrm(o+1e-12)[k]
    a,b=h(P0),h(P1); y=np.sign((a*N0).sum(1))[:,None]; return nrm(N0+y*(b-a))
yk=pk['kayakci_yakin.bin']; g=oku(yk,'govde'); D=alan(g); print('omuz payı mm',np.linalg.norm(D,axis=1).max().round(4)*1000); PAR={}
tG=cKDTree(g['P'])
def tasi(d): dd,j=tG.query(d['P'],k=12); w=np.maximum((g['N'][j]*d['N'][:,None]).sum(-1),0)**2/(dd+.001)**2+1e-9; w/=w.sum(1,keepdims=True); return (D[j]*w[...,None]).sum(1)
def el(d,s):
    a='Left' if s==0 else 'Right'; q=np.array(IS['q'][a+'Hand']); x,y,z,w=q; R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); gr=np.array(IS['grip'])*([1,1,1] if s==0 else [-1,1,1]); c=ye(a+'Hand')+R@gr
    P=d['P']; _,k=np.unique(np.round(P/.0002).astype(int),axis=0,return_inverse=True); k=k.ravel(); n=nrm(np.stack([np.bincount(k,d['N'][:,i]) for i in range(3)],1))[k]; return c,c+(P-c)*EL+n*SIS
def bilek(p,ayr):   # kol ağzı: tırtıklı kenarı düzelt, içini kumaşla kapat (arkası görünmesin)
    P,Nn,U,F,ji,jw=[np.array(a) for a in p]; _,k=np.unique(np.round(P/.0002).astype(int),axis=0,return_inverse=True); k=k.ravel(); m=k.max()+1; i0=np.zeros(m,int); i0[k]=np.arange(len(P)); G=k[F]; yonlu=np.vstack([G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]]); e=np.sort(yonlu,1); _,ix,c=np.unique(e,axis=0,return_index=True,return_counts=True); b=yonlu[ix[c==1]]; b=b[(P[i0[b[:,0]],1]<1.10)&(np.abs(P[i0[b[:,0]],0])>.28)]; son=dict(map(tuple,b)); ek=[[],[],[],[],[],[]]; top_=len(P)
    b=b[b[:,0]!=b[:,1]]
    while len(son):   # açık zincirler: başı olmayan köşeden başla
        bas=[x for x in son if x not in set(son.values())]; a=bas[0] if bas else next(iter(son)); L=[a]
        while L[-1] in son: L.append(son.pop(L[-1]))

        L=L[:-1] if L[0]==L[-1] else L
        if len(L)<20: continue
        q=P[i0[L]]; q2=N.gaussian_filter1d(q,2.6,axis=0,mode='wrap')
        dp=np.zeros((m,3)); dp[L]=q2-q; yk=cKDTree(q); d_,j=yk.query(P); sec=(d_<.012)&(np.abs(P[:,0]-q[:,0].mean())<.08); P[sec]+=(q2-q)[j[sec]]*(1-ss(0,.012,d_[sec]))[:,None]; q=q2
        c_=q.mean(0); s_=1 if c_[0]>0 else -1; yu=nrm(ye(('Left' if s_>0 else 'Right')+'ForeArm')-ye(('Left' if s_>0 else 'Right')+'Hand')); n=len(L); hal=[(1.0,.0),(.93,.0015),(.80,.012),(.30,.030)] if ayr else [(1.0,.0),(.40,.026)]
        R=np.concatenate([c_+(q-c_)*o+yu*h for o,h in hal]+[(c_+yu*.032)[None]]); nn=np.concatenate([nrm((c_-q)*(.4 if t else .2)-yu*(.9 if t else .4)) for t in range(len(hal))]+[-yu[None]]); i=np.arange(n); j=(i+1)%n; T=[]
        for t in range(len(hal)-1): T+=[np.c_[t*n+i,(t+1)*n+i,t*n+j],np.c_[t*n+j,(t+1)*n+i,(t+1)*n+j]]
        t=len(hal)-1; T+=[np.c_[t*n+i,np.full(n,(t+1)*n),t*n+j]]; T=np.vstack(T); fn=np.cross(R[T[:,1]]-R[T[:,0]],R[T[:,2]]-R[T[:,0]]); T=T if (fn@-yu).sum()>0 else T[:,::-1]
        t0=np.r_[np.tile(i0[L],len(hal)),i0[L[0]]]; 
        for l,x in zip(ek,(R,nn,U[t0],T+top_,ji[t0],jw[t0])): l.append(x)
        top_+=len(R)
    print('  kol ağzı',[len(x) for x in ek[3]]); return tuple(np.concatenate([a]+l) for a,l in zip((P,Nn,U,F,ji,jw),ek))
for i,f in enumerate(('kayakci_yakin.bin','kayakci.bin')):
    d=oku(pk[f],'govde'); y=lambda d,P: (P,normal(d['P'],P,d['F'],d['N']),d['U'],d['F'],d['ji'],d['jw']); PAR.setdefault('govde',[None,None])[i]=bilek(y(d,d['P']+(D if i==0 else tasi(d))),i==0)
    for s in (0,1): e=oku(pk[f],f'el_{s}'); c,Q=el(e,s); PAR.setdefault(f'el_{s}',[None,None])[i]=y(e,Q); print(f,s,'avuç',c.round(3),'eldiven ortası',e['P'].mean(0).round(3))
for f in pk: open(OUT+f,'wb').write(open(ESKI+f,'rb').read())
yaz(OUT,PAR)
