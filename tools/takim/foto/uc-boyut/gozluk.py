# panorama (genis) ve yuvarlak (retro) gözlük: resimlerdeki biçim, düzgün ağ + ince yüzey sayfaları -> gl_/gf_/gh_, gm_/gn_/gr_
# python gozluk.py <takim klasörü>
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *
from scipy.interpolate import splprep,splev
OUT=sys.argv[1]; CX=.0066; YC=1.7685; HS=.125; YU,YA=.050,-.057   # ön harita: |s|<HS, y YA..YU (sol yarı bölgeye katlanır)
TW,TH=1024,848; ppm=TW/HS/1000   # yarım harita, piksel/mm (düşeyde aynı ölçek)
K_='/root/w/kumas/'; gri=lambda ad: np.asarray(Image.open(K_+ad).convert('L')).astype('f4')/255
def egri(p,n=900,duz=0.): p=np.array(p,float); p=np.vstack([p,p[:1]]); t,_=splprep(p.T,s=duz,per=1); return np.array(splev(np.linspace(0,1,n),t)).T
ss_,yy_=np.meshgrid((np.arange(TW)+.5)/TW*HS,YU-(np.arange(TH)+.5)/TH*(YU-YA)); PY=(YU-YA)/TH*1000; PX=HS/TW*1000   # mm/piksel
def alan(p):   # kapalı eğri (m) -> mm cinsinden işaretli uzaklık (içeri artı), aynalı
    M=np.zeros((TH*2,TW*4),'u1'); q=np.c_[(p[:,0]/HS+1)*TW*2,(YU-p[:,1])/(YU-YA)*TH*2]; cv2.fillPoly(M,[np.round(q*16).astype(np.int32)],1,shift=4); f=lambda A: N.distance_transform_edt(A,sampling=(PY/2,PX/2)); d=f(M>0)-f(M==0); return cv2.resize(d[:,TW*2:].astype('f4'),(TW,TH),interpolation=cv2.INTER_AREA)
kutu=lambda s0,y0,a,b,r: (lambda x,y: -(np.hypot(np.maximum(x,0),np.maximum(y,0))+np.minimum(np.maximum(x,y),0)-r))(np.abs(ss_-s0)*1000-a+r,np.abs(yy_-y0)*1000-b+r)
tomb=lambda d,w,h: h*np.sqrt(np.clip(1-(1-np.clip(d/w,0,1))**2,0,1))   # kenardan w mm'de h'ye yükselen yuvarlak
ya=lambda a,b,k: np.logaddexp(a/k,b/k)*k   # yumuşak birleşim
class Yuzey:
    def __init__(s,ro,zf,rv): s.ro,s.zf,s.rv=ro,zf,rv
    def __call__(s,S,y,n=0.):   # yay boyu, yükseklik, dışa mm
        f=S/s.ro; egim=y/s.rv; nn=nrm(np.stack([np.sin(f),egim,np.cos(f)],-1)); P=np.stack([CX+s.ro*np.sin(f),YC+y,s.zf-s.ro+s.ro*np.cos(f)],-1)-np.stack([np.sin(f),0*f,np.cos(f)],-1)*(y**2/2/s.rv)[...,None]; return P+nn*(np.asarray(n)/1000.)[...,None],nn
orn=lambda A,S,y: N.map_coordinates(A,[np.clip((YU-y)/(YU-YA)*TH-.5,0,TH-1),np.clip(np.abs(S)/HS*TW-.5,0,TW-1)],order=1)
ouv=lambda S,y: np.c_[np.clip(np.abs(S)/HS*.5,.001,.4985),np.clip((YU-y)/(YU-YA),.002,.998)]
def on(F_,h,Yz,adim,ay=(-HS,HS)):   # F_>0 alanında yükseklik haritası ağı
    n=int(np.ceil((ay[1]-ay[0])/adim/2))*2; us=np.linspace(ay[0],ay[1],n+1); vs=np.linspace(YA,YU,int((YU-YA)/adim)+1); g=np.stack(np.meshgrid(us,vs),-1).reshape(-1,2); nx=len(us); a=(np.arange(len(vs)-1)[:,None]*nx+np.arange(nx-1)).ravel(); G=np.r_[np.c_[a,a+1,a+nx],np.c_[a+1,a+nx+1,a+nx]]
    d=orn(F_,g[:,0],g[:,1]); d=np.where(np.abs(d)<.02,.02,d); Q,G=kes(g,G,d); k=np.unique(G,return_inverse=True); Q=Q[k[0]]; G=k[1].reshape(-1,3); hs=N.gaussian_filter(h,(.9/PY,.9/PX)); P,nn=Yz(Q[:,0],Q[:,1],orn(hs,Q[:,0],Q[:,1])); return P,nn,ouv(Q[:,0],Q[:,1]),G
def cevre(F_,n):   # dış çizgi: alt ortadan başlayıp sağdan dolaşan (s,y)
    A=np.hstack([F_[:,::-1],F_]); c=max(cv2.findContours((A>0).astype('u1'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=len)[:,0].astype(float); q=np.c_[((c[:,0]+.5)/TW-1)*HS,YU-(c[:,1]+.5)/TH*(YU-YA)]; q=N.gaussian_filter1d(q,6,axis=0,mode='wrap')
    k=np.argmin(np.abs(q[:,0])+(q[:,1]>0)*9); q=np.roll(q,-k,0); q=q if q[20,0]>0 else np.roll(q[::-1],1,0); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.vstack([q,q[:1]]),axis=0),axis=1))]; t=np.linspace(0,L[-1],n+1); return np.stack([np.interp(t,L,np.r_[q[:,i],q[0,i]]) for i in (0,1)],-1),t/L[-1]
def yan(F_,h,Yz,I,prof,n,bas,dmin=.009,dmax=.040):   # dış çizgiden yüze doğru etek; prof: (dışa mm, derinlik 0..1)
    q,t=cevre(F_,n); P0,nn=Yz(q[:,0],q[:,1],0*q[:,0]+bas); T=nrm(np.roll(P0[:-1],-1,0)-np.roll(P0[:-1],1,0)); T=np.vstack([T,T[:1]]); O=nrm(np.cross(T,nn)); O=O*np.sign((O*(P0-P0.mean(0))).sum(1).mean()); ak=q[:,0]/Yz.ro; B=np.stack([-np.sin(ak)*(.10+.55*ss(.5,1.05,np.abs(ak))),0*ak,-np.cos(ak)*.9-.1],-1); B=nrm(B)
    D,_,_=I(P0+O*.001,B); D=np.where(D<0,dmax,D+.0015); D=np.clip(D,dmin,dmax); D=N.median_filter(D,7,mode='wrap'); D=N.gaussian_filter1d(D,max(n/60,3),mode="wrap"); D[-1]=D[0]; pr=np.array(prof,float); m=len(pr); V=P0[:,None]+O[:,None]*pr[None,:,:1]/1000+B[:,None]*(pr[None,:,1:]*D[:,None,None]); i=np.arange(n); G=np.vstack([np.vstack([np.c_[i*m+k,i*m+m+k,i*m+k+1],np.c_[i*m+k+1,i*m+m+k,i*m+m+k+1]]) for k in range(m-1)])
    V=V.reshape(-1,3); fn=np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]); 
    if (fn*np.repeat(O,m,0)[G[:,0]]).sum()<0: G=G[:,::-1]
    M=vnorm(V,G); k=np.arange(m); e=nrm(M[k]+M[n*m+k]); M[k]=M[n*m+k]=e; w=np.linspace(0,1,m); kat=np.abs(1-np.abs(2*t-1)); U=np.stack([np.repeat((.503+.494*kat)[:,None],m,1),np.repeat(pr[None,:,1],n+1,0)*.99+.005],-1).reshape(-1,2); return V,M,U,G
def halka(F_,Yz,n,sat):   # yarış: çerçevenin önü, dış çizgiden içeri düzgün şerit; sat: (içeri mm, yükseklik mm)
    q,_=cevre(F_,n); T=nrm(np.roll(q[:-1],-1,0)-np.roll(q[:-1],1,0)); T=np.vstack([T,T[:1]]); O=np.c_[-T[:,1],T[:,0]]; m=len(sat); k=np.array(sat,float); O*=np.sign(orn(F_,*(q+O*.002).T).mean()-orn(F_,*(q-O*.002).T).mean()); Q=(q[:,None]+O[:,None]*k[None,:,:1]/1000).reshape(-1,2)
    P,nn=Yz(Q[:,0],Q[:,1],np.tile(k[:,1],n+1)); i=np.arange(n); G=np.vstack([np.vstack([np.c_[i*m+j,i*m+m+j,i*m+j+1],np.c_[i*m+j+1,i*m+m+j,i*m+m+j+1]]) for j in range(m-1)]); fn=np.cross(P[G[:,1]]-P[G[:,0]],P[G[:,2]]-P[G[:,0]])
    if (fn*nn[G[:,0]]).sum()<0: G=G[:,::-1]
    M=vnorm(P,G); j=np.arange(m); e=nrm(M[j]+M[n*m+j]); M[j]=M[n*m+j]=e; return P,M,ouv(Q[:,0],Q[:,1]),G
def dil(Yz,s0,y0,yar,h,adim,uc,yarS,kal=2.2):   # yandan kayışa uzanan parça: (s0,y) -> kayış ucu ; UV ön haritada s0..HS
    out=[]
    for sg in (1,-1):
        us=np.linspace(0,1,adim[0]); vs=np.linspace(-1,1,adim[1]); u,v=np.meshgrid(us,vs,indexing='ij'); A,nA=Yz(np.full(u.shape,s0*sg),y0+v*yar,0*u); az=np.radians(52.6)*sg; nB=np.array([np.sin(az),0,np.cos(az)]); mB=np.array([uc[0]*sg+CX,1.7718,uc[1]]); Bp=mB+np.stack([0*v,v*yarS,0*v],-1); t=(u**1.0)[...,None]; kn=(h*(1-u*.35)+kal*(1-v**8)**.5*0+0)/1000; P=A*(1-t)+Bp*t; nn=nrm(nA*(1-t)+nB*t); P=P+nn*(kn[...,None]+.0012*np.sin(np.pi*u)[...,None])
        # kenarlar içeri kıvrılsın
        P2=np.concatenate([(P[:,:1]-nn[:,:1]*.0035),P,(P[:,-1:]-nn[:,-1:]*.0035)],1); vv=np.concatenate([v[:,:1],v,v[:,-1:]],1); uu=np.concatenate([u[:,:1],u,u[:,-1:]],1); a_,b_=P2.shape[:2]; i=np.arange(a_-1)[:,None]*b_+np.arange(b_-1); i=i.ravel(); G=np.r_[np.c_[i,i+b_,i+1],np.c_[i+1,i+b_,i+b_+1]]; V=P2.reshape(-1,3); fn=np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]); G=G if (fn.sum(0)*nB).sum()>0 else G[:,::-1]
        S=(s0+(HS-.0012-s0)*uu); y=y0+vv*yar; out.append((V,vnorm(V,G),ouv(S.ravel(),y.ravel()),G))
    return topla(out)
def sayfa(ad,on_,yan_):   # on_/yan_: (h mm, renk RGB 0..1, parlak, pürüz) -> gm, gn, gr (1024x256)
    def cift(k): return [cv2.resize(np.asarray(a[k],'f4'),(512,256),interpolation=cv2.INTER_AREA) for a in (on_,yan_)]
    def norm(h,px,py): gx=np.gradient(h,axis=1)/px; gy=np.gradient(h,axis=0)/py; return nrm(np.stack([-gx,-gy,np.ones_like(h)],-1))
    n=[cv2.resize(norm(on_[0],PX,PY).astype('f4'),(512,256),interpolation=cv2.INTER_AREA),cv2.resize(norm(yan_[0],yan_[4],yan_[5]).astype('f4'),(512,256),interpolation=cv2.INTER_AREA)]; n=np.hstack(n); n[...,:2]=np.clip(n[...,:2],-.8,.8); webp(OUT,'gn_'+ad,n*127.5+128,94,1024,256)
    webp(OUT,'gm_'+ad,np.hstack(cift(1))*np.array([255,255,127.5]),93,1024,256); R=np.hstack(cift(2)); G=np.hstack(cift(3)); webp(OUT,'gr_'+ad,np.stack([R*255,G*255,0*R],-1),94,1024,256)
def karo(a,h,w,mm,px,py):   # dokuyu gerçek ölçekte yay: a'nın kenarı mm
    y,x=np.mgrid[0:h,0:w]; return N.map_coordinates(a,[(y*py/mm*a.shape[0])%a.shape[0],(x*px/mm*a.shape[1])%a.shape[1]],order=1,mode='grid-wrap')
SW,SHH=1024,512   # etek haritası: yarım çevre x derinlik
def cam_(F_,Yz,h,kub,sinir):   # cam ağı; kub: kenarda yuvarlanma (mm)
    H_=h+kub*(1-ss(0,2.2,F_))*-1; H_=H_-0; s0,y1,y0=sinir
    def y_(adim): P,nn,_,G=on(F_,H_,Yz,adim); return P,nn,G
    return y_
pk=paket(OUT+'kayakci_yakin.bin'); L=[oku(pk,a) for a in('core','buff')]; I=Isin(np.vstack([l['P'] for l in L]),np.vstack([L[0]['F'],L[1]['F']+len(L[0]['P'])])); PAR={}
UC=(.0958,.0872)
# ---------------------------------------------------------------- panorama
Yz=Yuzey(.1015,.1505,.17); half=[(0,-.0185),(.011,-.0200),(.021,-.0270),(.031,-.0385),(.043,-.0490),(.059,-.0535),(.077,-.0505),(.093,-.0395),(.1035,-.0220),(.1075,-.002),(.1062,.0170),(.0975,.0325),(.078,.0415),(.043,.0458)]; tam=half+[(0,.0466)]+[(-x,y) for x,y in half[:0:-1]]
D=alan(egri(tam)); BW=5.2; kl=np.maximum(kutu(.083,.0345,7.0,2.3,2.0),kutu(.1010,-.0040,6.5,1.7,1.6)); cer=np.minimum(D,BW-D); F1=np.maximum(np.minimum(D,BW+1-D),np.minimum(kl,D)); h=np.maximum(tomb(D,2.6,2.0)*ss(BW+.9,BW-.9,D)-.6*ss(BW-1.2,BW+.2,D),np.where(kl>0,1.6+tomb(kl,1.3,1.5),-9)); h=np.where(D<=0,0,h)
ince=np.random.default_rng(1).normal(size=(TH,TW)); ince=N.gaussian_filter(ince,.8); ince/=ince.std()
gol=1-.45*np.exp(-(np.abs(D-BW)/.7)**2)*(kl<0); r1=np.zeros((TH,TW,3)); r1[...,2]=gol; tabS=ss_>.1100; hd=np.where(tabS,1.2*np.sin(np.clip((ss_-.1165)/.0045,-1,1)*np.pi/2)*0+.8*tomb(4.6-np.abs(ss_-.1165)*1000,1.2,1.)*(np.abs(yy_)<.0145),0)+h+.006*ince; r1[...,2]*=np.where(tabS&(np.abs(np.abs(ss_-.1165)*1000-4.9)<.5)&(np.abs(yy_)<.0150),.55,1)
sy,sx=np.mgrid[0:SHH,0:SW]; dv=(sy+.5)/SHH; du=(sx+.5)/SW; BOY=250.; DR=30.; px,py=BOY/SW,DR/SHH; FO=.46
sun=N.gaussian_filter(np.random.default_rng(2).normal(size=(SHH,SW)),(2.2*.45/py/2.2,.5/px),mode='wrap'); sun/=sun.std(); sun2=N.gaussian_filter(np.random.default_rng(5).normal(size=(SHH,SW)),(.9/py,1.1/px),mode='wrap'); sun2/=sun2.std()
# üstte ve altta hava kanalları
kan=np.zeros((SHH,SW)); 
for c_ in list(np.arange(.70,.985,.052))+[.16,.21,.26,.31]: kan=np.maximum(kan,ss(-.3,.3,1.6-np.abs(dv-.215)*DR)*ss(-.4,.4,4.6-np.abs(du-c_)*BOY))
oluk=np.exp(-((dv-FO)*DR/.55)**2); kop=ss(FO-.005,FO+.01,dv); ek=np.exp(-((dv-.74)*DR/.35)**2)
hs=-1.1*kan*0-.8*oluk+kop*(.10*sun+.10*sun2)-.5*ek*kop; r2=np.zeros((SHH,SW,3)); r2[...,0]=kop; r2[...,2]=(1-.90*kan)*(1-.6*oluk)*(1+kop*(np.clip(.30*sun+.18*sun2,-.55,.7)))*(1-.35*ek*kop)
sayfa('genis',(hd,r1,ss(0,1,1.)*np.ones_like(h)*1.,.4*np.ones_like(h)),(hs,r2,1-np.maximum(kop,kan),.5+.45*kop,px,py))
prof=[(-.2,-.045),(.5,0.),(.9,.05),(1.0,.14),(1.0,.30),(.7,.40),(-.4,.445),(-.5,.475),(.6,.50),(1.7,.56),(2.0,.68),(1.7,.80),(.7,.91),(-1.2,.98),(-4,1.0)]; profL=[(-.2,-.045),(1.,.06),(.9,.40),(-.4,.46),(1.7,.60),(1.6,.82),(-3,1.0)]
cY=lambda adim: on(np.minimum(D-BW+(.4 if adim<.01 else 1.8),D),np.where(D>BW-1,1.25-1.0*(1-ss(BW-.4,BW+1.6,D)),0),Yz,adim)
def cuv(p,s0,y1,y0): S=np.arctan2(p[0][:,0]-CX,p[0][:,2]-(Yz.zf-Yz.ro))*Yz.ro; return p[0],p[1],np.clip(np.c_[(S/s0+1)/2,(y1-(p[0][:,1]-YC))/(y1-y0)],.002,.998),p[3]
gf=topla([sade(on(F1,h,Yz,.0015),5200),yan(D,h,Yz,I,prof,190,0.)]); gf0=topla([halka(D,Yz,64,[(0,0),(.9,1.5),(2.6,2.0),(4.6,1.5),(5.6,.2)]),yan(D,h,Yz,I,profL,64,0.)])
PAR['gl_genis']=(sade(cuv(cY(.0040),.1035,.0430,-.0500),2600),cuv(cY(.0125),.1035,.0430,-.0500)); PAR['gf_genis']=(gf,gf0); PAR['gh_genis']=(dil(Yz,.1035,.0030,.0165,.2,(9,9),UC,.0205),dil(Yz,.1035,.0030,.0165,.2,(3,4),UC,.0205))
# ---------------------------------------------------------------- yuvarlak (deri + metal)
Yz=Yuzey(.098,.1445,.15); LC=np.array([.0425,.0010]); lp=np.array([(-.0235,.0095),(-.0135,.0195),(.002,.0220),(.0165,.0170),(.0245,.0050),(.0225,-.0090),(.0115,-.0190),(-.0030,-.0205),(-.0150,-.0135),(-.0225,-.0020)])*[.98,1.]+LC
a=alan(egri(lp)); DW,MW,KW=6.0,5.0,5.5   # deri halka, metal, dış yastık (mm)
m0=a+DW+MW; m1=N.gaussian_filter(np.hstack([m0[:,::-1],m0]),(2.2/PY,2.2/PX))[:,TW:]; kop_=np.minimum(m1,m0+30); kpr=kutu(0,.0125,17.,6.8,4.)   # köprü
Mt=ya(m0,kpr,1.6); Mt=np.where(a>-DW,-(-a-DW)*0+Mt,Mt); ic=a+DW   # metalin dış sınırı Mt=0, iç sınırı ic=0
Dd=ya(Mt+KW,kutu(0,.0125,18.,11.,6.),1.5); Dd=N.gaussian_filter(np.hstack([Dd[:,::-1],Dd]),(1./PY,1./PX))[:,TW:]
met=np.minimum(Mt,-ic); hm=np.where(met>0,1.6+tomb(met,1.5,1.6)-.25*ss(1.6,2.6,met),0)
hd_=np.where(ic>0,-1.2+2.3*np.maximum(np.sin(np.clip(ic/DW,0,1)*np.pi),0)**.8,0); hy=tomb(Dd,4.5,2.0)*ss(2.,-1.,Mt)-.6*ss(-1.,1.,Mt)
pl=kutu(.0105,.0205,7.2,3.0,2.6); hp=np.where(pl>0,tomb(pl,.8,.8),0); vd=np.hypot((ss_-.0105)*1000,(yy_-.0205)*1000); hv=np.where(vd<2.1,tomb(2.1-vd,1.2,.9)-.6*ss(.42,.2,np.abs((ss_-.0105)*1000*.8+(yy_-.0205)*1000*.6))*(vd<1.7),0)
H=np.where(met>0,hm+hp+hv,np.where(ic>0,hd_,hy)); F1=np.minimum(Dd,-(a-.6))
deri=gri('brown_leather_Displacement.jpg'); deri=deri-N.gaussian_filter(deri,60,mode='wrap'); deri/=deri.std(); dY=karo(deri,TH,TW,90,PX,PY)
# dikiş: halkanın iç kenarında
yy2=np.arctan2(yy_-LC[1],ss_-LC[0]); dik=ss(.75,.35,np.abs(-a-1.7))*(np.abs((yy2/(2*np.pi)*46)%1-.5)<.32); dkc=ss(1.1,.4,np.abs(-a-1.7))
tb=ss_>.0905; rv=np.hypot((ss_-.0985)*1000,(yy_-.0005)*1000); hr_=np.where(rv<3.4,tomb(3.4-rv,1.6,1.3)-.7*ss(.5,.25,np.abs((ss_-.0985)*1000))*(rv<2.6),0); Ht=.05*dY+hr_-.35*np.exp(-((14.0-np.abs(yy_)*1000)/.5)**2)
mt=(met>0)|((rv<3.4)&tb); hh=np.where(tb,Ht,H+(met<=0)*(.055*dY-.30*dkc+.55*dik)); r1=np.zeros((TH,TW,3)); r1[...,0]=N.gaussian_filter(mt*1.,.7)
ao=1-.55*np.exp(-np.maximum(-met,0)/1.0)*(met<=0)*(~tb)-.4*np.exp(-np.maximum(3.4-np.minimum(rv,99),-(3.4-rv))/.8)*tb*(rv>=3.4)-.35*np.exp(-(np.abs(pl)/.4)**2)*(met>0)-.5*np.exp(-((vd-2.1)/.35)**2); r1[...,2]=np.clip(ao*np.where(mt,1.,1+.16*np.clip(dY,-2,2)*.6+.55*dik-.35*dkc),.12,1.6)
fir=N.gaussian_filter1d(np.random.default_rng(4).normal(size=(TH,TW)),7,axis=1,mode='wrap'); fir/=fir.std()
BOY=240.; DR=30.; px,py=BOY/SW,DR/SHH; dY2=karo(deri,SHH,SW,90,px,py); kir=N.gaussian_filter(np.random.default_rng(8).normal(size=(SHH,SW)),(9/py,1.6/px),mode='wrap'); kir/=kir.std(); dk2=np.exp(-((dv-.30)*DR/.45)**2)
hs=.055*dY2+.22*kir*np.sin(np.pi*dv)-.5*dk2; r2=np.zeros((SHH,SW,3)); r2[...,2]=np.clip((1+.10*np.clip(dY2,-2,2))*(1-.4*dk2)*(1-.45*ss(.7,1,dv)),.2,1.5)
sayfa('retro',(hh,r1,mt*1.,np.where(mt,.28+.05*fir,.62)),(hs,r2,0*dv,.62+0*dv,px,py))
prof=[(-.6,-.05),(.6,.02),(1.6,.09),(2.2,.18),(2.0,.27),(1.1,.31),(2.0,.36),(2.6,.50),(2.4,.66),(1.4,.80),(-.4,.92),(-3,1.0)]; profL=[(-.6,-.05),(1.8,.12),(1.2,.31),(2.6,.55),(1.4,.80),(-3,1.0)]
c2=lambda adim: on(a+.8,np.full_like(a,-1.3)+.9*np.clip(1-(np.hypot((ss_-LC[0])/.024,(yy_-LC[1])/.021))**2,0,1),Yz,adim)
gf=topla([sade(on(F1,H,Yz,.0015),6400),yan(Dd,H,Yz,I,prof,170,0.)]); gf0=topla([sade(on(F1,H,Yz,.0021),900),yan(Dd,H,Yz,I,profL,36,0.)])
PAR['gl_retro']=(sade(cuv(c2(.0035),.0680,.0235,-.0200),1800),cuv(c2(.0100),.0680,.0235,-.0200)); PAR['gf_retro']=(gf,gf0); PAR['gh_retro']=(dil(Yz,.0800,.0005,.0130,1.4,(12,9),UC,.0190),dil(Yz,.0800,.0005,.0130,1.4,(4,4),UC,.0190))
yaz(OUT,PAR)
