# tam yüz kask (1_tamyuz.glb) -> h_tam, t_tam, l_tam, s_tam, hn_/hr_tam, hm_duztam, hm_alev.  python tam.py <takim klasörü>
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *; import os
GL='/root/w/u3/m/1_tamyuz.glb'; C=np.array([.0066,1.7747,.0154]); K=.3745
def yukle():
    V,F,Q=glb(GL); V=V*[-1,1,-1]; s=.240/np.ptp(V[np.abs(V[:,1]-np.median(V[:,1]))<.2][:,0]); V=V*s; a,b=V.min(0),V.max(0); V=V-[(a[0]+b[0])/2,b[1],a[2]]+[C[0],1.888,-.134]; print('ölçek',s,V.min(0).round(3),V.max(0).round(3)); return V,F,Q
def harita():
    if os.path.exists('/tmp/tam.npz'): z=np.load('/tmp/tam.npz'); return z['R'],z['Q'],z['M']
    V,F,Q=yukle(); q=Kutup(C,K); R,Q,M=q.ac(Isin(V,F,Q)); np.savez('/tmp/tam.npz',R=R.astype('f4'),Q=Q.astype('f4'),M=M.astype('f4')); return R,Q,M
if __name__=='__main__' and len(sys.argv)<2:
    R,Q,M=harita(); l=np.clip(M@nrm(np.array([.3,.8,.5])),0,1)*200+40; r=np.clip((R-.08)/.16,0,1)*255; A=np.vstack([Q,np.repeat(l[...,None],3,2),np.repeat(r[...,None],3,2)]); A=A.clip(0,255).astype('u1').copy()
    for i in range(3):
        for x in range(0,2048,128): cv2.line(A,(x,i*1024),(x,i*1024+1023),(255,0,0) if x%512==0 else (90,40,40),1)
        for y in range(0,1024,128): cv2.line(A,(0,y+i*1024),(2047,y+i*1024),(40,90,40),1)
    cv2.imwrite('/tmp/gy/z.png',cv2.resize(A,(1400,2100),interpolation=cv2.INTER_AREA)[...,::-1])
D_=2048/1333.
def egri(p,W=2048):   # sol yarı noktaları (2048 px), sağ ayna
    p=np.array(p,float); x=np.arange(W)+.5; return np.interp(np.minimum(x,W-x),p[:,0],p[:,1])
def alev(W=2048,H=1024):   # arkaya akan alev dilleri: işaretli uzaklık (sol yarı, sağ ayna)
    S=2; M=np.zeros((H*S,W*S//2+80),'u1'); f=lambda q: (np.array(q,float)*D_*S)
    govde=[[(667,322),(600,322),(520,335),(462,356),(425,385),(405,420),(412,470),(425,515),(450,560),(520,566),(590,548),(630,520),(667,512)]]
    for g in govde: cv2.fillPoly(M,[f(g).astype(np.int32)],255)
    dil=[([(600,330),(545,285),(500,225),(440,205),(330,150),(255,118)],46),([(520,345),(450,300),(400,292),(330,262),(262,215),(185,205)],44),([(450,380),(390,345),(340,352),(270,325),(215,285),(120,292)],42),([(425,430),(360,402),(310,425),(240,412),(170,372),(70,392)],46),([(430,490),(365,475),(315,500),(250,500),(180,462),(95,478)],42),([(450,550),(385,552),(330,575),(270,572),(205,545),(130,560)],36),([(560,545),(500,582),(440,590),(380,612),(310,604),(250,612)],34),([(655,322),(640,285),(618,262),(600,215),(560,170),(530,110)],26)]
    for p,w in dil:
        p=np.array(p,float); n=len(p); P=np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]]); L=[]
        for i in range(1,n):
            for t in np.linspace(0,1,40,endpoint=False): L.append(.5*((2*P[i])+(-P[i-1]+P[i+1])*t+(2*P[i-1]-5*P[i]+4*P[i+1]-P[i+2])*t*t+(-P[i-1]+3*P[i]-3*P[i+1]+P[i+2])*t**3))
        for q,t in zip(L,np.linspace(0,1,len(L))): cv2.circle(M,tuple(int(v) for v in f(q)),max(1,int(w*.5*D_*S*(1-t)**.85*(1+.25*np.sin(t*9)))),255,-1)
    k=W*S//2; M[:,k:]=M[:,k-80:k][:,::-1]
    A=N.gaussian_filter((M>0).astype('f4'),13); d=sd(A>.5)/S; d=cv2.resize(d.astype('f4'),(d.shape[1]//S,H),interpolation=cv2.INTER_AREA)[:,:W//2]; return np.hstack([d,d[:,::-1]])
def uret(OUT):
    import kayis; R,Q,_=harita(); W,H=2048,1024; ay=lambda A: np.concatenate([A[:,:W//2],A[:,:W//2][:,::-1]],1); R,Q=ay(R),ay(Q); L=Q@np.array([.3,.59,.11]); q=Kutup(C,K); vv,uu=q.vv,q.uu; bir=np.ones((H,W))
    ALT=N.gaussian_filter1d(egri([(0,909),(180,909),(265,910),(290,913),(310,920),(330,930),(345,939),(358,945),(395,949),(440,951),(500,949),(540,945),(600,937),(650,933),(700,929),(760,925),(815,920),(840,916),(870,909),(905,898),(940,885),(975,875),(1000,871),(1024,870)]),5,mode='wrap')
    # vizör açıklığı: merkezden dışa, yarıçapın sıçradığı ilk yer
    c=np.array([1024.,632.]); a=np.linspace(0,2*np.pi,1440,endpoint=False); t=np.arange(20,480,1.); X=c[0]+np.cos(a)[:,None]*t; Y=c[1]+np.sin(a)[:,None]*t; Rs=N.map_coordinates(R,[Y,X],order=1); Ls=N.map_coordinates(N.gaussian_filter(L,1),[Y,X],order=1); T0=.108
    ok=(Rs>.108)&(Ls>62); son=N.uniform_filter1d(ok.astype('f4'),35,axis=1,origin=-17)>.97; r=t[np.argmax(son,1)]; r=N.median_filter(r,15,mode='wrap'); r=N.gaussian_filter1d(r,4,mode='wrap'); r=(r+np.interp(np.mod(np.pi-a,2*np.pi),a,r,period=2*np.pi))/2
    PM=np.zeros((H,W),'u1'); cv2.fillPoly(PM,[np.round(np.c_[c[0]+np.cos(a)*r,c[1]+np.sin(a)*r]*16).astype(np.int32)],1,shift=4); PS=N.gaussian_filter(sd(PM>0),1.5)   # açıklık içinde artı
    dis=(vv>ALT[None])|(PS>-3); del_=(N.gaussian_filter(L,1.5)<58)&~dis; del_=cv2.morphologyEx(del_.astype('u1'),cv2.MORPH_OPEN,np.ones((5,5),'u1'))>0; n,lb,st,_=cv2.connectedComponentsWithStats(del_.astype('u1')); buyuk=[i for i in range(1,n) if st[i,4]>700 and min(st[i,2],st[i,3])>13]; VM=np.isin(lb,buyuk)&~((np.minimum(uu,W-1-uu)>160*D_)&(np.minimum(uu,W-1-uu)<222*D_)&(vv>258*D_)&(vv<440*D_)); VS=N.gaussian_filter(sd(N.binary_dilation(VM,iterations=3)),4); print('açıklık',np.where(PM.any(0))[0][[0,-1]]/W,np.where(PM.any(1))[0][[0,-1]]/H,'delik',len(buyuk))
    # taban yüzey: delik ve açıklık dışarıdan doldurulur, voksel dalgası silinir
    w=(~dis)&(VS<-3); kaba,d=q.duz(R,w,3.6); f,_=q.duz(R,w,60); e=np.where(d>.3,kaba,f)
    for s in (40,25,14,9,6,6): g,_=q.duz(e,bir,s); e=np.where(d<=.3,g,e)
    # kenara 6 pikselden yakın yerde kenarın kendi değeri içeriden uzatılır
    ic=(vv<ALT[None]-5)&(PS<-6); g,_=q.duz(np.where(ic,e,0),ic,9); m=ss(1,9,np.minimum(ALT[None]-vv,-PS)); m=np.where(dis,0,m); TAB=np.where(ic|(m>0),e*m+g*(1-m),g); uz=(vv>ALT[None]+30)|(PS>30); f,_=q.duz(np.where(ic,e,0),ic,45); TAB=np.where(uz,f,TAB); TAB,_=q.duz(TAB,bir,1.8)
    ince,_=q.duz(R,w|VM,1.2); KFm=np.minimum(np.minimum(-PS,ALT[None]-vv),60.)
    dr=N.gaussian_filter(ss(-2,13,VS)*.0042,2); RY=TAB-dr   # delikler gerçekten çukur
    np.savez('/tmp/tam2.npz',TAB=TAB,PS=PS,ALT=ALT,VS=VS,L=L,R=R)
    h=q.yama(KFm,5,RY,etek=.004); h0=q.yama(KFm,13,TAB,etek=.004); print('kabuk',len(h[3]),len(h0[3])); sf=lambda Q_: np.zeros((len(Q_),2))
    # açıklık ve alt kenar lastiği: kenar boyunca yuvarlak fitil
    def kenar(U_,V_,n,en,yuk,ic,ters):
        k=np.linspace(0,len(U_),n,endpoint=False).astype(int); u_,v_=np.mod(U_[k],W),V_[k]; P=q.konum(TAB,u_,v_); nn,_=q.normal(TAB,u_,v_,5.); nn=nn*np.sign((nn*(P-C)).sum(1))[:,None]; f=lambda A: N.gaussian_filter1d(A,1.2,axis=0,mode='wrap'); P,nn=f(P),nrm(f(nn)); r_=fitil(P[::ters],nn[::ters],en,yuk,ic,5 if n<100 else 8); return r_
    pu,pv=c[0]+np.cos(a)*(r-1),c[1]+np.sin(a)*(r-1); ax=np.arange(W)+.5; kn=lambda n: topla([kenar(pu,pv,n,.0034,.0022,.010,1),kenar(ax,ALT-1.,n,.0026,.0016,.008,1)])
    # çene deliğinin ızgarası: iki yatay çubuk
    iz=[]
    for y0 in (793,812): iz.append(q.yama(np.minimum(np.minimum(vv-y0,y0+7-vv),np.minimum(uu-972,1076-uu)),4,TAB,ek=-.0022,etek=.004,uv=sf,al=(966,1082,y0-4,y0+12)))
    iz=[]; t1,t0=kn(200),kn(44)
    # iç astar (içe bakan) ve ense dolgusu
    IM=np.minimum(np.minimum(-PS-2,ALT[None]-vv+6),60.); l=q.yama(IM,16,TAB-.0125,uv=sf); l=(l[0],-l[1],l[2],l[3][:,::-1]); bk=np.clip((vv-ALT[None]+14)/52,0,1); RD=TAB-.0085-.030*bk**2.2; en=np.where(np.minimum(uu,W-uu)<760,30.,-9); en=N.gaussian_filter(en,6); ens=q.yama(np.minimum(np.minimum(vv-ALT[None]+14,ALT[None]+38-vv),en),12,RD,uv=sf)
    l1=topla([l,ens]); l0=[q.yama(IM,38,TAB-.0125,uv=sf),q.yama(np.minimum(np.minimum(vv-ALT[None]+14,ALT[None]+38-vv),en),30,RD,uv=sf)]; l0[0]=(l0[0][0],-l0[0][1],l0[0][2],l0[0][3][:,::-1]); l0=topla(l0)
    s1,s0=kayis.uret(h[0],h[3],ek=.0016)
    yaz(OUT,{'h_tam':(sade(h,16000),sade(h0,3900)),'t_tam':(t1,t0),'l_tam':(sade(l1,2200),l0),'s_tam':(s1,s0)},sil=('c_tam',))
    # --- kabartma: düşük genlikli dalga atılır, panel çizgileri resimden
    ham=np.where(w,ince-TAB,0); ham=N.gaussian_filter(ham,1.5,mode=('nearest','wrap')); ham=np.sign(ham)*np.maximum(np.abs(ham)-.00045,0); ham=np.clip(ham,-.0022,.0022)*ss(6,20,np.minimum(-PS,ALT[None]-vv))
    Ld=np.where(dis|(VS>-4),0,L); wd=(~dis&(VS<=-4))*1.; ort=N.gaussian_filter(Ld,9)/np.maximum(N.gaussian_filter(wd,9),.05); cz=np.clip((ort-N.gaussian_filter(Ld,.8)/np.maximum(N.gaussian_filter(wd,.8),.3))/60-.12,0,1)*wd*ss(3,9,-PS)*ss(3,9,ALT[None]-vv); cz=np.where(uu<0,0,cz)
    ub=np.minimum(uu,W-1-uu)/D_; sil=N.gaussian_filter(((ub>160)&(ub<222)&(vv>258*D_)&(vv<440*D_))*1.,5); cz=cz*(1-sil); ham=ham*(1-sil)   # resimdeki anlamsız üçgen işaret
    dol=TAB+N.gaussian_filter(ham,.8)-cz*.0011
    u,v=uu+.5,vv+.5; nb,tt=q.normal(TAB,u,v); yn=np.sign((nb*(q.konum(TAB,u,v)-C)).sum(-1).mean()); nb=nb*yn; nf,_=q.normal(dol,u,v,1.6); nf=nf*yn; tt=nrm(tt-nb*(tt*nb).sum(-1,keepdims=True)); bb=np.cross(nb,tt); bi=q.konum(TAB,u,v+2)-q.konum(TAB,u,v-2); bb=bb*np.sign((bb*bi).sum(-1,keepdims=True)); ts=nrm(np.stack([(nf*tt).sum(-1),(nf*bb).sum(-1),np.maximum((nf*nb).sum(-1),.1)],-1)); webp(OUT,'hn_tam',ts*127.5+128,93)
    dm=ss(-1,3,VS); webp(OUT,'hr_tam',np.stack([(1-dm)*255,(.42+.4*dm)*255,0*dm],-1),94)
    # iki tonlu üst panel (resimdeki gibi biraz koyu), çizgi ve delik karası
    Lm=cv2.medianBlur(np.clip(np.where(dis,0,L),0,255).astype('u1'),9); PN=np.zeros((H,W),'u1'); np.savez('/tmp/tam3.npz',Lm=Lm,cz=cz)
    pts=np.array([(667,40),(560,58),(470,47),(330,37),(200,40),(110,52),(60,85),(38,130),(28,200),(22,260),(22,357),(75,357),(105,325),(170,265),(210,215),(270,176),(370,168),(420,190),(480,225),(520,221),(560,224),(598,250),(606,274),(640,250),(667,250)],float)*D_; cv2.fillPoly(PN,[np.round(pts*16).astype(np.int32)],1,cv2.LINE_8,4); PN=PN|PN[:,::-1]; PNs=ss(-1.5,1.5,sd(PN>0)); print('panel',PN.mean())
    B=(1-.13*PNs)*(1-.62*cz)*(1-.93*dm); B*=1-.35*np.exp(-np.maximum(-PS-5,0)/5.)-.22*np.exp(-np.maximum(ALT[None]-vv,0)/6.)
    UC=egri([(0,745),(150,742),(323,712),(415,726),(522,742),(615,778),(684,812),(768,822),(860,814),(937,778),(985,742),(1024,734)]); LC=egri([(0,745),(150,744),(323,718),(430,762),(537,818),(645,872),(737,915),(860,1000),(1024,1000)]); g1=np.minimum(vv-UC[None],LC[None]-vv); ser=ss(-1.2,1.2,g1)*ss(150,175,np.minimum(uu,W-uu)); UC2=UC-13; ince2=ss(-1.,1.,np.minimum(vv-UC2[None],UC2[None]+4-vv))*ss(190,330,np.minimum(uu,W-uu))*ss(8,14,-PS); r=np.maximum(ser,ince2)*(1-dm)
    son_=lambda ad,r,g_: webp(OUT,'hm_'+ad,np.stack([r*(1-g_)*255,g_*255,np.clip(B*127.5,3,255)],-1),92)
    son_('duztam',r,0*r); da=alev(); r=ss(-1.,1.2,da)*(1-dm); g_=ss(9,50,da)*(1-dm)*.92; son_('alev',r,g_)
if __name__=='__main__' and len(sys.argv)>1: uret(sys.argv[1])
