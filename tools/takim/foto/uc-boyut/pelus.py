# hayvan kulaklı kasklar: kürk sayfaları (tuy.py), yeni kulaklar, koyu peluş iç dolgu.  python pelus.py <takim klasörü>
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *; import os,tuy,tuysayfa,kayis
OUT=sys.argv[1]; CX=.0066
if not os.path.exists('/tmp/tuy.npz'): L,Y=tuy.yap(); np.savez('/tmp/tuy.npz',L=L,Y=Y)
PK=(.378,.452,.62,.97); TL=(.470,.545,.62,.97); KO=(.563,.622,.62,.97)   # yüz boşluğundaki yamalar: pembe peluş, uzun iç tüy, koyu peluş (u0,u1,v0,v1)
def kulak(tip,na,nt):
    t=np.linspace(0,1,nt); H_,W_=(.070,.0345) if tip=='ayi' else (.088,.0300)
    w=W_*np.sqrt(np.clip(1-(2*t-1)**2,0,1))**.92 if tip=='ayi' else W_*np.clip(1-t,0,1)**.80*(1+.55*t)*np.clip((t+.06)/.10,0,1)**.5; w=np.maximum(w,.0004)
    q=np.clip(w/W_,0,1); s=np.cos(np.linspace(0,np.pi,na)); b,o=(.017,.010) if tip=='ayi' else (.015,.013); y=t*H_
    def yuz(on): z=(.0035*np.sqrt(1-s**2)[None]-o*((1-s**2)**1.5)[None]*q[:,None]) if on else -b*((1-s**2)**.7)[None]*q[:,None]; return np.stack([w[:,None]*s[None],np.repeat(y[:,None],na,1),z],-1)
    A,B=yuz(True),yuz(False)[:,::-1]; P=np.concatenate([A,B[:,1:-1],A[:,:1]],1); n=P.shape[1]; i=(np.arange(nt-1)[:,None]*n+np.arange(n-1)).ravel(); G=np.r_[np.c_[i,i+1,i+n],np.c_[i+1,i+n+1,i+n]]; V=P.reshape(-1,3); N_=vnorm(V,G)
    k=np.arange(nt)*n; e=nrm(N_[k]+N_[k+n-1]); N_[k]=N_[k+n-1]=e
    if (N_*(V-[0,H_/2,-.004])).sum()<0: N_=-N_; G=G[:,::-1]
    u0=.06 if tip=='ayi' else .70; pay=np.concatenate([s*W_,(s[::-1])[1:-1]*W_+.075,[s[0]*W_+.15]]); U=np.stack([np.repeat((u0+pay/.785)[None],nt,0),np.repeat((.46+y/.334)[:,None],n,1)],-1).reshape(-1,2)
    # iç yüz
    m=.74 if tip=='ayi' else .70; tt=np.linspace(.13,.90 if tip=='ayi' else .93,max(nt//2,6)); wi=np.interp(tt,t,w)*m; si=np.linspace(-1,1,max(na//2,7)); qi=np.clip(np.interp(tt,t,w)/W_,0,1); S,_=np.meshgrid(si,tt); z=.0035*np.sqrt(1-(S*m)**2)-o*((1-(S*m)**2)**1.5)*qi[:,None]+.0010+.0022*np.sqrt(np.clip(1-S**2,0,1)); Q=np.stack([wi[:,None]*S,np.repeat((tt*H_)[:,None],len(si),1),z],-1); n=len(si); i=(np.arange(len(tt)-1)[:,None]*n+np.arange(n-1)).ravel(); G2=np.r_[np.c_[i,i+1,i+n],np.c_[i+1,i+n+1,i+n]]; V2=Q.reshape(-1,3); N2=vnorm(V2,G2)
    if N2[:,2].sum()<0: N2=-N2; G2=G2[:,::-1]
    r=PK if tip=='ayi' else TL; U2=np.stack([r[0]+(r[1]-r[0])*(.5+.46*Q[...,0]/W_),r[2]+(r[3]-r[2])*(.04+.62*Q[...,1]/H_)],-1).reshape(-1,2)
    # yerine koy: iki yan
    ro,ya,eg=np.radians((20,14,-10) if tip=='ayi' else (15,16,-6)); by=np.array([.0575,1.8475,.014]) if tip=='ayi' else np.array([.0530,1.8500,.012]); c_,s_=np.cos,np.sin
    M=np.array([[c_(ya),0,s_(ya)],[0,1,0],[-s_(ya),0,c_(ya)]])@np.array([[c_(-ro),-s_(-ro),0],[s_(-ro),c_(-ro),0],[0,0,1]])@np.array([[1,0,0],[0,c_(eg),-s_(eg)],[0,s_(eg),c_(eg)]])
    def iki(V,N_,U,G): V=V@M.T+by; N_=N_@M.T; a=[1,1,1]; b=[-1,1,1]; return topla([(V+[CX,0,0],N_,U,G),(V*b+[CX,0,0],N_*b,U,G[:,::-1])])
    return iki(V,N_,U,G),iki(V2,N2,U2,G2)
PAR={}
for tip in('ayi','tilki'):
    d1,i1=kulak(tip,21,20); d0,i0=kulak(tip,8,8); PAR['ear_'+tip]=(d1,d0); PAR['earin_'+tip]=(i1,i0)
for ad,i in (('kayakci_yakin.bin',0),('kayakci.bin',1)):
    q=oku(paket('/root/d/public/assets/takim/'+ad),'s2_pelus'); _,kk=np.unique(np.round(q['P']/.0004).astype(int),axis=0,return_inverse=True); kk=kk.ravel(); q['N']=nrm(np.stack([np.bincount(kk,q['N'][:,c]) for c in range(3)],1))[kk]; P=q['P']+q['N']*.0030; a=np.arctan2(P[:,0]-CX,P[:,2]); U=np.c_[KO[0]+(KO[1]-KO[0])*(.1+.8*np.abs(a)/np.pi),KO[2]+(KO[3]-KO[2])*np.clip(.05+.9*(P[:,1]-1.64)/.21,.03,.97)]; PAR.setdefault('s2_pelus',[None,None])[i]=(P,q['N'],U,q['F'])
hy=oku(paket(OUT+'kayakci_yakin.bin'),'h_pelus'); PAR['s_pelus']=kayis.uret(hy['P'],hy['F'],ek=.0042)
yaz(OUT,PAR)
W,H=2048,1024; vv,uu=np.mgrid[0:H,0:W]; u,v=(uu+.5)/W,(vv+.5)/H; kt=lambda r: ((u>r[0]-.006)&(u<r[1]+.006)&(v>r[2]-.02)&(v<r[3]+.02))*1.
tuysayfa.yazdir(OUT,kt(PK),kt(TL),kt(KO))
