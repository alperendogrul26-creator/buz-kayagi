# örgü bere: ağ (kıvrılmış bant, ilmek kabartması), örgü dokusu fotoğraftan -> h_bere, l_bere, s2_bere, s_bere, hn_/hr_bere, hm_bere, hm_norvec
# python bere.py <takim klasörü>
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *; import kayis
OUT=sys.argv[1]; R_='/root/w/u3/r/'; W,H=2048,1024; CX=.0065; KV=.60   # v: 0 tepe .. KV bandın üst kenarı .. 1 alt kenar
def doku(ad,sut,sat,en,boy):   # fotoğraf dokusunu yineleyerek yayar: sut sütun x sat satırlık karo -> en x boy
    a=np.asarray(Image.open(R_+ad+'.png').convert('L')).astype('f4'); a=a-N.gaussian_filter(a,120,mode='reflect'); a=a/a.std(); return a
def karo(a,p,q):   # dikişsiz karo: kenarları kendi kaydırılmış haliyle karıştır
    h,w=a.shape; m=min(p,w//2),min(q,h//2)
    wx=ss(0,m[0],np.arange(w-m[0])); b=a[:,:w-m[0]].copy(); b[:,:m[0]]=b[:,:m[0]]*wx[:m[0]]+a[:,w-m[0]:]*(1-wx[:m[0]]); a=b; h,w=a.shape
    wy=ss(0,m[1],np.arange(h-m[1]))[:,None]; b=a[:h-m[1]].copy(); b[:m[1]]=b[:m[1]]*wy[:m[1]]+a[h-m[1]:]*(1-wy[:m[1]]); return b
def periyot(a,eks,lo,hi):   # baskın tekrar boyu (özilinti)
    x=a.mean(1-eks) if eks==0 else a.mean(0); A=a-a.mean(); F=np.abs(np.fft.rfft(A,axis=eks))**2; F=F.mean(1-eks); n=a.shape[eks]; r=np.fft.irfft(F,n); k=np.arange(n); s=(k>=lo)&(k<=hi); i=k[s][np.argmax(r[s])]; return i
if __name__=='__main__':
    # --- örgü dokuları
    og,rb=doku('orgu',0,0,0,0),doku('ribana',0,0,0,0); po=51; pr=periyot(rb,1,50,240); qo=50; print('ilmek',po,qo,'kaburga',pr)
    def kes_(a,p,q):   # tam sayıda ilmek içeren, dikişsiz
        w=(a.shape[1]-p)//p*p; h=(a.shape[0]-q)//q*q; return karo(a[:h+q,:w+p],p,q)
    og=kes_(og,po,qo); rb=kes_(rb,pr,qo); no,nr=og.shape[1]/po,rb.shape[1]/pr
    SUT,KAB=72,40   # çevredeki ilmek sütunu ve kaburga sayısı
    CEV=.66; boyG,boyB=.165,.062   # çevre, gövde ve bant boyu (m)
    vv,uu=np.mgrid[0:H,0:W]; u=(uu+.5)/W; v=(vv+.5)/H; bant=v>KV; t=np.where(bant,(v-KV)/(1-KV),v/KV)
    # gövde: sütun sayısı sabit, tepede ilmekler daralır; satır aralığı gerçek ölçekte
    so,sr=SUT*po/og.shape[1],KAB*pr/rb.shape[1]
    X1=(u*SUT*po)%og.shape[1]; Y1=(t*boyG/(CEV/SUT)*po)%og.shape[0]; X2=(u*KAB*pr)%rb.shape[1]; Y2=(t*boyB/(CEV/KAB)*pr)%rb.shape[0]
    f=lambda a,y,x: N.map_coordinates(a,[y,x],order=1,mode='grid-wrap'); h1,h2=f(og,Y1,X1),f(rb,Y2,X2); hh=np.where(bant,h2,h1); hh=np.clip(hh,-2.4,2.2)
    kaburga=N.gaussian_filter1d(f(N.gaussian_filter(rb,(40,6),mode='wrap'),Y2,X2),3,axis=1,mode='wrap')*bant; kaburga/=max(np.abs(kaburga).max(),1e-3)
    np.savez('/tmp/bere_h.npz',hh=hh.astype('f4'),kab=kaburga.astype('f4'))
    # --- ağ
    ye=lambda ph: 1.786-.066*ss(np.radians(38),np.radians(82),np.abs(ph))-.008*ss(np.radians(100),np.radians(170),np.abs(ph)); YT=1.897
    def yuzey(uq,vq,kab=True):
        ph=(uq-.5)*2*np.pi; b=vq>KV; y0=ye(ph); sn,cs=np.sin(ph),np.cos(ph); rz=np.where(cs>0,.1205,.1165); R0=1/np.maximum((np.abs(sn/.1015)**2.3+np.abs(cs/rz)**2.3)**(1/2.3),1e-6)
        # meridyen: s 0 alt kenar, 1 tepe
        tb=np.clip((vq-KV)/(1-KV),0,1); tg=np.clip(vq/KV,0,1); Lb=.060; ust=y0+Lb   # bandın üst kenarının yüksekliği
        a=np.where(b,0,(1-tg)); th=a*np.pi/2; yb=y0+Lb*(1-tb); yg=ust-.006+(YT-ust+.006)*np.sin(th)**.94; y=np.where(b,yb,yg); r=np.where(b,1.0+.012*np.sin(np.pi*tb),np.maximum(np.cos(th),0)**.78); r=r*np.where(b,1,1-.045*np.exp(-((a-.97)/.09)**2))
        ek=np.where(b,.0075*(1-.55*(1-ss(0,.10,tb))-.5*(1-ss(0,.12,1-tb)))+.0,.0); R=R0*r+ek
        # yumuşak buruşuklar, bantta kaburga
        R=R+.0016*np.sin(ph*5+1.3+3*a)*np.sin(np.pi*np.clip(a*1.1,0,1))*(~b)+.0011*np.sin(ph*3+.7)*b
        if kab: R=R+.0017*N.map_coordinates(kaburga,[np.clip(vq*H-.5,0,H-1),(uq*W-.5)%W],order=1,mode='grid-wrap')*b
        zc=.0025-.016*np.clip((y-1.79)/.107,0,1)**1.3; return np.stack([CX+R*sn,y,zc+R*cs],-1)
    def ag(nu,nb,ng,kab):
        us=np.linspace(0,1,nu+1); vs=np.r_[np.linspace(.004,KV,ng+1),np.linspace(KV+1e-4,1,nb+1)]; g=np.stack(np.meshgrid(us,vs),-1); P=yuzey(g[...,0],g[...,1],kab)
        # alt kenar içe kıvrılsın
        ic=[]
        for i,(d,yk) in enumerate(((.0045,-.0022),(.0085,.0010),(.0095,.0120))): Q=P[-1].copy(); m=Q-np.array([CX,0,.0025]); m[:,1]=0; Q=Q-nrm(m)*d; Q[:,1]+=yk; ic.append(Q)
        P=np.concatenate([P,np.array(ic)]); vs=np.r_[vs,[1,1,1]]; G=[]
        n=nu+1
        for i in range(len(vs)-1): a=i*n+np.arange(nu); G+=[np.c_[a,a+n,a+1],np.c_[a+1,a+n,a+n+1]]
        G=np.vstack(G); P=P.reshape(-1,3); tep=len(P); P=np.vstack([P,[[CX,YT-.001,-.0135]]]); G=np.vstack([G,np.c_[np.full(nu,tep),np.arange(nu),np.arange(1,n)]])
        U=np.c_[np.tile(us,len(vs)),np.repeat(vs,n)]; U=np.vstack([U,[[.5,0]]]); 
        if (np.cross(P[G[:,1]]-P[G[:,0]],P[G[:,2]]-P[G[:,0]])*(P[G[:,0]]-[CX,1.77,0])).sum()<0: G=G[:,::-1]
        nn=vnorm(P,G); k0,k1=np.arange(len(vs))*n,np.arange(len(vs))*n+nu; o=nrm(nn[k0]+nn[k1]); nn[k0]=nn[k1]=o; return P,nn,U,G
    yak,yar=ag(272,14,18,True),ag(48,5,8,False); print('üçgen',len(yak[3]),len(yar[3]))
    # --- kabartma: örgü yüksekliği yüzey boyunca eğime çevrilir
    dG,dB=boyG/(KV*H),boyB/((1-KV)*H); g=np.maximum(np.sin(np.clip(t,0,1)*np.pi/2)**.8,.16); du=CEV/W*np.where(bant,1,g); dv=np.where(bant,dB,dG); der=np.where(bant,.0011,.0010)
    hs=N.gaussian_filter(hh,(.6,.8),mode=('nearest','wrap'))*der; kn=(kaburga*.0014 if False else 0); gx=(np.roll(hs,-1,1)-np.roll(hs,1,1))/(2*du); gy=np.gradient(hs,axis=0)/dv; gy[np.abs(vv-KV*H)<2]=0
    n_=nrm(np.stack([-gx,-gy*1.,np.ones_like(gx)],-1)); n_[...,:2]=np.clip(n_[...,:2],-.75,.75); n_[-12:]=[0,0,1]; webp(OUT,'hn_bere',n_*127.5+128,92)
    golge=np.clip(.90+.20*hh/1.4,.42,1.28); golge*=1-.45*np.exp(-np.maximum(KV-v,0)/.012)*(~bant)-.18*np.exp(-np.maximum(1-v,0)/.03)*bant-.20*np.exp(-np.maximum(v-KV,0)/.012)*bant; golge*=.80+.20*ss(0,.10,v)
    golge[-12:]=(.34+.86*(np.arange(W)+.5)/W)[None]
    webp(OUT,'hr_bere',np.stack([0*v,0*v+240,0*v],-1),90,1024,512)
    def sayfa(ad,r,g_): r=np.clip(r,0,1)*(1-np.clip(g_,0,1)); r=r.copy(); r[-12:]=1; webp(OUT,'hm_'+ad,np.stack([r*255,np.clip(g_,0,1)*255,np.clip(golge*127.5,3,255)],-1),92)
    # desen kenarı ilmek ilmek: konumu ilmek ızgarasına yuvarla
    sat=CEV/SUT*(qo/po); iu=(np.floor(u*SUT)+.5)/SUT; iv=(np.floor(t*boyG/sat)+.5)*sat/boyG; kay=(np.abs((u*SUT)%1-.5)*.9)*sat/boyG; iv=(np.floor((t+kay)*boyG/sat)+.5)*sat/boyG   # V biçimli satır
    B1=bant*1.; se=lambda a,b: ((iv>a)&(iv<b)&~bant)*1.
    sayfa('bere',B1,np.maximum(se(.40,.52),se(.70,.82)))
    kx=(u*SUT)%1; sutn=np.floor(u*SUT).astype(int); satn=np.floor((t+kay)*boyG/sat).astype(int); TS=int(boyG/sat); print('satır',TS)
    # norveç bandı: 9 x 9 ilmeklik kar tanesi (46 sütun -> 11,5'luk aralık yerine 46/4... düzgün bölünsün diye 46=2x23: aralık 11.5 yerine tek sıra)
    K=["....#....","..#.#.#..",".#.###.#.","..#.#.#..","####.####","..#.#.#..",".#.###.#.","..#.#.#..","....#...."]; K=np.array([[c=='#' for c in s] for s in K]); per=SUT/5.; orta=int(TS*.60); yy=satn-(orta-4); xx=np.floor((u*SUT)%per).astype(int)-1; ic=(yy>=0)&(yy<9)&(xx>=0)&(xx<9); k=np.zeros((H,W)); k[ic]=K[yy[ic],xx[ic]]
    nok=((satn==orta-6)|(satn==orta+6))*1.; nok2=((satn==orta-8)|(satn==orta+8))*(sutn%2==0)*1.
    sayfa('norvec',B1,np.maximum(np.maximum(k,nok),nok2)*(~bant))
    # --- iç, bant içi, gözlük kayışı
    P=yak[0]; ic_=lambda p,d,al: (lambda V:(V,-p[1],p[2]*0,p[3][:,::-1]))(p[0]-p[1]*d)
    yb=ag(48,4,8,False); kr=lambda p: (p[0]-nrm(p[0]-np.array([CX,1.77,0]))*.013,-p[1],p[2]*0+.5,p[3][:,::-1]); l1,l0=kr(ag(64,4,10,False)),kr(ag(24,3,4,False))
    bos=(np.zeros((3,3))+[CX,1.80,0],np.tile([0,1.,0],(3,1)),np.zeros((3,2)),np.array([[0,1,2]]))
    s1,s0=kayis.uret(yak[0],yak[3],ek=.0012)
    def ponpon(n,kes,seg):   # kesilmiş yün ipler: her biri ince boru; renk sayfanın en altındaki parlaklık şeridinden
        r=np.random.default_rng(7); i=np.arange(n)+.5; ph=np.arccos(1-2*i/n); az=np.pi*(1+5**.5)*i; d=np.stack([np.cos(az)*np.sin(ph),np.cos(ph),np.sin(az)*np.sin(ph)],-1); d=nrm(d+r.normal(size=d.shape)*.10); C_=np.array([CX,YT+.024,-.0135]); L=[]; ka=.0021*(600/n)**.42
        for q in d:
            e1=nrm(np.cross(q,[.3,.8,.5])); e2=np.cross(q,e1); bo=.0385*r.uniform(.86,1.05); yat=(e1*r.normal()+e2*r.normal())*.0045+np.array([0,-.0022,0]); t=np.linspace(0,1,seg+1); w=np.linspace(0,2*np.pi,kes,endpoint=False); o=q*(.010+(bo-.010)*t[:,None])+yat*t[:,None]**2; yr=ka*(.55+.55*t); hl=np.cos(w)[:,None]*e1+np.sin(w)[:,None]*e2; P=(o[:,None]+hl[None]*yr[:,None,None]).reshape(-1,3); Nn=nrm((hl[None]*.75+q*(.25+.55*t[:,None,None])).reshape(-1,3)); par=np.repeat(.10+.82*t**1.3*r.uniform(.8,1.05),kes)
            G=[[a*kes+k,a*kes+(k+1)%kes,(a+1)*kes+k] for a in range(seg) for k in range(kes)]+[[a*kes+(k+1)%kes,(a+1)*kes+(k+1)%kes,(a+1)*kes+k] for a in range(seg) for k in range(kes)]; m=len(P); P=np.vstack([P,[o[-1]+q*ka*.7]]); Nn=np.vstack([Nn,[q]]); par=np.r_[par,par[-1]*1.05]; G+=[[seg*kes+k,seg*kes+(k+1)%kes,m] for k in range(kes)]; G=np.array(G); f=np.cross(P[G[:,1]]-P[G[:,0]],P[G[:,2]]-P[G[:,0]]); G=G if (f*Nn[G[:,0]]).sum()>0 else G[:,::-1]; L.append((P+C_,Nn,np.c_[np.clip(par,.02,.98),np.full(len(P),.9945)],G))
        return topla(L)
    pp=(ponpon(620,4,2),ponpon(150,3,1)); print('ponpon',len(pp[0][3]),len(pp[1][3]))
    yaz(OUT,{'h_bere':(yak,yar),'l_bere':(l1,l0),'s_bere':(s1,s0),'ponpon':pp},sil=('s2_bere',))
