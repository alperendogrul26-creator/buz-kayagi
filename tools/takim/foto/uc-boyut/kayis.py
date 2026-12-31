# gözlük kayışı: verilen baş üstü ağının dışına, kaskla aynı yükseklikte sarılır -> (yakın, yarış)
from yuzey import *; import importlib; ms=importlib.import_module('maske'); UK,AK,KX=ms.UK,ms.AK,ms.k
C=np.array([.0066,1.7747,.0154]); K=.3745; X0,X1=None,None
def uret(V,F,ek=.0015,x=(.354,.6485),yay=22,gec=.075,iceri=None):
    q=Kutup(C,K); R,_,_=q.ac(Isin(V,F)); bos=R<=0; R=np.where(bos,0,R); g,d=q.duz(R,~bos,8); R=np.where(bos,g,R)
    vv,uu=q.vv,q.uu; uk,ak=UK-6*KX*0,AK
    # çukurlara girmesin: kayış yönünde gergin kalsın (yerel en büyük, sonra yumuşat)
    T=N.maximum_filter1d(R,int(yay*4),axis=1,mode='wrap'); T=N.maximum_filter1d(T,25,axis=0,mode='nearest'); T,_=q.duz(T,np.ones_like(T),yay); T=np.maximum(T,q.duz(R,np.ones_like(R),6)[0])
    # gergin bant: her yükseklikte gözlük kollarıyla başlığın dışbükey zarfı
    from scipy.spatial import ConvexHull
    az=(np.arange(q.W)+.5)/q.W*2*np.pi-np.pi; arka=(az<=(x[0]-.5)*2*np.pi)|(az>=(x[1]-.5)*2*np.pi); st=np.arange(int(300*KX),min(int(500*KX),q.H-1),4); TT=T.copy(); O_=[]
    for i in st:
        r=T[i]*np.sin(q.TH[i]); ra=.1195; P=np.c_[r*np.sin(az),r*np.cos(az)][arka]; uc=np.array([[ra*np.sin((k-.5)*2*np.pi),ra*np.cos((k-.5)*2*np.pi)] for k in x]); P=np.vstack([P,uc]); h=P[ConvexHull(P).vertices]; a_=np.arctan2(h[:,0],h[:,1]); h2=np.vstack([h,h[:1]]); R_=np.zeros(q.W); d=np.c_[np.sin(az),np.cos(az)]
        for p,e in zip(h2[:-1],h2[1:]):   # ışın-kenar kesişimi
            n_=np.array([e[1]-p[1],p[0]-e[0]]); m=d@n_; t=np.where(np.abs(m)>1e-9,(p@n_)/np.where(np.abs(m)>1e-9,m,1),-1); X=d*t[:,None]; s_=((X-p)@(e-p))/max((e-p)@(e-p),1e-12); R_=np.where((t>0)&(s_>=-1e-6)&(s_<=1+1e-6),np.maximum(R_,t),R_)
        O_.append(R_/np.sin(q.TH[i]))
    O_=N.gaussian_filter(np.array(O_),(2,5),mode=('nearest','wrap')); i=np.arange(st[0],st[-1]+1); f=(i-st[0])/4.; k=np.minimum(f.astype(int),len(st)-2); w=(f-k)[:,None]; T=TT; T[i]=np.maximum(O_[k]*(1-w)+O_[k+1]*w,0)
    if iceri is not None: T=iceri(q,T)
    a,b=x[0]*q.W,x[1]*q.W; KB=np.minimum(np.minimum(vv-uk[None],ak[None]-vv),np.where((uu>a)&(uu<b),-9.,30.)); suv=lambda Q: np.c_[Q[:,0]/q.W,np.clip((Q[:,1]-np.interp(Q[:,0],np.arange(q.W),uk))/(np.interp(Q[:,0],np.arange(q.W),ak)-np.interp(Q[:,0],np.arange(q.W),uk)),0,1)]
    al=(0,q.W,335*KX,465*KX); y=q.yama(KB,6,T,ek=ek,etek=.0024,uv=suv,al=al); return sade(y,2600),q.yama(KB,22,T,ek=ek+.0008,uv=suv,al=al)
