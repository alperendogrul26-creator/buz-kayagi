# gövde: mont / pantolon / eldiven / bot ayrı bölgeler; her desen bir sayfa (R=2.renk G=3.renk B=parlaklık)
import sys; sys.path.insert(0,'/tmp/k'); import os; os.environ['LO']='1'; os.environ['VI']='1'
from body import *; from bas import noise3,lines,clo,OUT
text=lambda *a: 0*X   # yazı yok
A8=lambda a: (np.clip(a,0,1)*255+.5).astype('u1')
def sv(n,r,g,b=1.,q=88): g=clo(g); r=clo(r)*(1-g); Image.fromarray(A8(np.stack([r+0*X,g+0*X,(b+0*X)*.5],-1))).save(OUT+n+'.webp',quality=q,method=4)
a_=np.array(Image.open('vt_a.png')).astype(float); mx=a_.max(-1);mn=a_.min(-1);R=a_[...,0];L=a_.mean(-1)
red=np.clip((R-1.35*np.maximum(a_[...,1],a_[...,2]))/np.maximum(R,1)*2.6,0,1)*ss(34,60,R); wh=np.clip((mn-95)/70,0,1); BT=(Y<=.2205)*(1-GL); JKs=ss(.983,.987,Y)*(1-GL); PTs=(1-ss(.983,.987,Y))*(1-GL)*(1-BT)
redb=ss(.38,.62,N.gaussian_filter(red,4)); front=(nm[...,2]>.2)*(Z>0)
def zipx():
    zc=red*front*(AXA<.03)*(Y>1.0)*(Y<1.44)>.5; yb=np.linspace(1.0,1.44,45); xb=np.array([np.median(X[zc&(np.abs(Y-q)<.012)]) if (zc&(np.abs(Y-q)<.012)).any() else np.nan for q in yb]); g=~np.isnan(xb); return np.abs(X-np.interp(Y,yb,N.gaussian_filter1d(np.interp(yb,yb[g],xb[g]),2.5)))
zx=zipx(); ZR=(Y<1.492)*(Y>.99)*front*JK; ZIP=ss(.0072,.0060,zx)*ZR; _rx,_rz=X-.0065,Z-.010; _rr=np.hypot(_rx,_rz)+1e-6; _in=-(nm[...,0]*_rx+nm[...,2]*_rz)/_rr; COL=JK*ss(1.512,1.522,Y-.10*np.minimum(Z-.05,0))*(_rr<.20)*ss(.40,.60,N.gaussian_filter(ss(.05,.35,_in)*1.,7))*(Y<1.70)*(1-ss(.095,.105,AXA)*ss(.0,.02,Z-.02)*ss(1.56,1.54,Y))

def dikisler(): # dikiş çizgileri: uzaklık (m) -> koyu oluk, yanında hafif kabarık parlak kenar
    bk=ss(.10,-.10,nm[...,2]); fr=1-bk; gv=(1-SL)*JK; kl=SL*JK; a=side(); D=[]
    kol=np.abs(AXA-(.175+.10*np.clip(1.40-Y,0,.5))); D.append((kol*1.,JK*(Y>1.12)*(Y<1.50)))                       # kol oyuntusu
    D.append((np.abs(Y-(1.388+.10*(AXA/.2)**2)),gv*bk*(AXA<.19)))                                                      # sırt robası
    D.append((np.abs(Y-(1.372-.12*(AXA/.2)**2)),gv*fr*(AXA<.19)*(AXA>.012)))                                           # ön roba
    D.append((np.abs(AXA-(.078+.055*np.clip((Y-1.0)/.39,0,1)**1.5)),gv*bk*(Y<1.392)*(Y>1.045)))                        # sırt panelleri
    D.append((np.abs(Z-.0)*1.,gv*ss(.45,.65,np.abs(nm[...,0]))*(Y<1.30)*(Y>1.045)))                                    # yan dikiş
    D.append((np.abs(Y-1.045),gv)); D.append((np.abs(SA-.50)*.44,kl)); D.append((np.abs(SA-.90)*.44,JK*(AXA>.28)))      # etek, dirsek, manşet
    t=np.clip(((AXA-.075)*.055+(Y-1.120)*.095)/(.055**2+.095**2),0,1); D.append((np.hypot(AXA-.075-.055*t,Y-1.120-.095*t),gv*fr)) # cep
    D.append((np.abs(a+28)/57.3*.085,PT*(Y>.30)*(Y<.93))); on=ss(20,40,a)*ss(160,140,a)
    for y in (.655,.455): D.append((np.abs(Y-y-.018*np.cos(np.radians(a-90))),PT*on))                                  # diz
    D.append((np.abs(Y-.300),PT)); D.append((np.abs(Y-.955),PT)); m=1.
    for d,w in D: m=m*(1-w*(.36*np.exp(-(d/.0022)**2)+.12*np.exp(-(d/.009)**2)-.12*np.exp(-((d-.0085)/.0035)**2)))
    return m
def ortak():
    sh=np.clip(L/30,.45,1.5)**.55; ds=np.clip(R/135,.6,1.3)**.40; S=(sh*(1-red)+ds*red)*(1-wh)+.93*wh; logo=np.exp(-(((AXA-.135)/.050)**4+((Y-1.50)/.042)**4))*(Z>.03); cuff=ss(.90,.93,SA)*(1-GL)*(AXA>.28); S=S*(1-logo)+.97*logo; S=S*(1-cuff)+np.clip(S,.92,1.05)*cuff; S=S*(1-.55*ss(20,9,mx)*(1-logo)*(1-cuff)); S=S*(1-.40*ss(.0098,.0085,zx)*(1-ss(.0072,.0060,zx))*ZR)
    det=np.maximum(red,wh); G=np.clip(L/34,.5,1.6)**.8*(1-det)+(ds*red+.95*wh*(1-red))/np.maximum(np.maximum(red,wh*(1-red)+red),1e-3)*det; G=np.clip(G,.4,1.6)
    O=np.clip(N.gaussian_filter(R,1.5)/135,.50,1.25)**.75*redb+(1-redb)*(.10+.95*ss(35,150,N.gaussian_filter(L,2.5))); S=S*(1-GL)+G*GL; S=S*(1-BT)+O*BT; yz=ss(1.598,1.604,Y)*((np.hypot(X-.0065,Z-.018)<.108)|(Z>.055)); S=S*(1-.95*yz); S=np.where((GL>0)|(BT>0),S,S*dikisler())
    mr=np.array(Image.open('vt_mr.png')).astype(float)[...,1]; mr=np.where(BT>0,np.minimum(mr,90),np.maximum(mr,175)); Image.fromarray(np.stack([A8(S*.5),mr.astype('u1'),A8(.5+0*S)],-1)).save(OUT+'g_golge.webp',quality=90,method=4)
    pass
    n=np.array(Image.open('vt_n.png')).astype(float); l=logo[...,None]; None
T3=lambda s,c: s*0+c
def zig(f,amp): x=np.where(SL>.5,Z,X); return np.abs(((x*f)%1)-.5)*2*amp
def sayfa(n):
    z=0*X; r,g,b=z.copy(),z.copy(),z+1; a=side(); gr,gg,gb=z.copy(),z.copy(),z+1; det=np.maximum(red,wh); br=z.copy(); bk=1-red
    # kemer/diz/bilek yardımcıları
    if n=='serit':
        r=JK*band(CH,1.235,1.300); g=JK*(band(CH,1.306,1.318)+band(CH,1.217,1.229)+text('BUZ',.17,0,1.150,0)); r=np.maximum(r,ZIP); g=g*(1-ZIP); r+=PT*band(np.abs(a+6),-1,9,1); g+=PT*band(np.abs(a+6),11,14,1)
    if n=='capraz':
        dg=np.where(SL>.5,Y,Y+.62*X); r=JK*np.maximum(ss(1.352,1.354,dg),band(dg,1.262,1.288)); g=JK*(band(dg,1.300,1.340)+band(dg,1.238,1.250)); r=np.maximum(r,JK*text('BUZ RACING',.25,0,1.120,0)); g=np.maximum(g,ZIP); g+=PT*band(a,-32,20,1); r+=PT*(band(a,20,28,1)+band(a,-40,-32,1)); gr=det; br=ss(.118,.122,Y)
    if n=='hucre':
        d,i,rr,q=vor(1500,4); c=rr[i]; cy=q[:,1][i]; o=(c<np.clip((cy-1.20)/.26,0,1)*.72)*JK; o2=(c<np.clip((.52-cy)/.26,0,1)*.8)*PT; oo=np.maximum(o,o2); r=oo; b=np.where(oo>0,.66+.52*((c*7)%1),.62+.95*c**1.6)*(1-.35*np.exp(-(d/.0010)**2)); g=np.maximum(JK*text('BUZ PRO',.24,0,1.150,0),ZIP); b=b*(1-g)+g; gr=(c<.42)*1.; gb=.7+.6*((c*5)%1); d3,i3,r3,q3=vor(2600,31); br=(r3[i3]<.20)*1.
    if n=='buz':
        d,i,rr,q=vor(620,9); c=rr[i]; tj=np.clip((Y-1.02)/.46,0,1); k=np.exp(-(d/.0015)**2); w=np.where(JK>0,.25+.75*tj,.30*np.clip((Y-.3)/.6,0,1)+.12); r=np.where(JK>0,tj,.10*np.clip((Y-.3)/.6,0,1)); g=np.maximum(k*w*(JK+PT),np.maximum(ZIP,JK*text('BUZ',.18,0,1.150,0))); b=.80+.34*c; d2,i2,r2,q2=vor(2600,19); gg=np.exp(-(d2/.0011)**2)*.75; gb=.8+.4*r2[i2]; gr=np.clip((SA-1.05)/.35,0,1); br=np.clip((Y-.02)/.2,0,1)
    if n=='topo':
        h=noise3(pm,42,7); r=lines(h,.40,.034)*(JK+PT); g=np.maximum(ZIP,JK*text('BUZ',.17,0,1.150,0)); r=r*(1-ss(.0,.3,N.gaussian_filter(g*(Y<1.21)*(Y>1.09),6))); gr=lines(noise3(pm,95,3),.42,.05); br=lines(noise3(pm,75,15),.42,.055)
    if n=='kamuflaj':
        h=noise3(pm,36,1);h2=noise3(pm,36,33); r=ss(.28,.33,h); g=ss(.60,.65,h2); r=r*(JK+PT); g=g*(JK+PT); r=np.maximum(r*(1-ZIP),0); g=np.maximum(g,ZIP); h=noise3(pm,80,9); gr=ss(.2,.26,h); gg=ss(.8,.86,noise3(pm,80,50)); br=ss(.24,.30,noise3(pm,75,23))
    if n=='blok':
        r=JK*ss(1.349,1.351,CH); g=JK*(band(CH,1.330,1.345)+SL*(1-ss(1.18,1.182,Y)))+0; g=np.maximum(g,np.maximum(ZIP,JK*text('BUZ',.17,0,1.200,0))); r+=PT*(1-ss(.518,.520,Y+.05*np.cos(np.radians(a)))); g+=PT*band(Y+.05*np.cos(np.radians(a)),.524,.536); gr=ss(1.24,1.25,SA); br=ss(.118,.122,Y)
    if n=='zikzak':
        q=Y-zig(11,.034)-1.245; r=JK*(band(q,0,.030)+band(q,-.066,-.050)+band(q,.066,.082)); g=JK*(band(q,.040,.052)+band(q,-.028,-.016)); g=np.maximum(g,np.maximum(ZIP,JK*text('BUZ',.15,0,1.090,0))); r=r*(1-ZIP); qa=Y-np.abs(((a/45)%1)-.5)*2*.034-.33; r+=PT*(band(qa,0,.030)+band(qa,-.066,-.050)); g+=PT*(band(qa,.040,.052)+band(qa,-.028,-.016)); s=(SA-1.0); gr=band(s,.03,.10,.004)
    if n=='duz': g=np.maximum(ZIP,JK*text('BUZ',.17,0,1.150,0)); 
    r=np.maximum(r,COL*(1-g)) if n not in('capraz',) else r; 
    r=r*(1-GL)*(1-BT)+gr*GL+br*redb*BT; g=g*(1-GL)*(1-BT)+gg*GL+(1-redb)*BT; b=b*(1-GL)*(1-BT)+gb*GL+BT; sv('g_'+n,r,g,b); return n
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as ex: f=ex.submit(ortak) if "-" not in sys.argv else ex.submit(int,0); print(list(ex.map(sayfa,[q for q in sys.argv[1:] if q not in '-+'] if len(sys.argv)>1 else ['serit','capraz','hucre','buz','topo','kamuflaj','blok','zikzak','duz']))); f.result()
