# eldivenin desen, gölge, pürüz ve kabartma sayfaları (eldoku.py'nin yerleşimine): temiz sayfalar oy/t_el0, çıktı oy/t
import sys,time; sys.path[:0]=['/tmp/k/oy','/tmp/k']; from eldiven import *; from bas import noise3,lines; from PIL import Image; import scipy.ndimage as N; from concurrent.futures import ThreadPoolExecutor
t0=time.time(); T_=lambda s: print(round(time.time()-t0,1),s,flush=True); S=2048; K0='oy/t_el0/'; K1='oy/t/'
src=open('oy/govde2.py').read(); exec(src[src.index('def ras('):src.index('\nok,yy,xx')]); exec(src[src.index('def tan('):src.index('TH,TL=')])
z=np.load('oy/eldiven_uv.npz'); V,n,f,uv=z['P'],z['N'],z['F'],z['uv']; B=np.load('oy/govde4.npz'); dolu=ras(B['uv'],B['F'],S)[0]
ok,yy,xx,ti,b=ras(uv,f,S); p=(V[f[ti]]*b[...,None]).sum(1); ln=nrm((n[f[ti]]*np.clip(b,0,1)[...,None]).sum(1))
with ThreadPoolExecutor(4) as ex:
    par=lambda g,p: np.concatenate(list(ex.map(g,np.array_split(p,16))))
    sd=lambda p: par(lambda c: tum(*c.T),p)
    for _ in range(2): p=p-ln*np.clip(sd(p),-.004,.004)[:,None]
    G0=nrm(np.stack([sd(p+np.eye(3)[i]*.0007)-sd(p-np.eye(3)[i]*.0007) for i in range(3)],-1)); G0=np.where(((G0*ln).sum(1)>.2)[:,None],G0,ln); T_(f'{len(p)} piksel')
    ao=np.ones(len(p))
    for d,a in ((.003,.30),(.008,.34),(.018,.34),(.034,.25)): ao*=1-a*(1-np.clip(sd(p+G0*d)/d,0,1))
    T_('gölge')
def alan(p):
    q,(t,u,v)=loc(*p.T); fin=np.min([parmak(q,i) for i in range(4)],0); bas=[]
    for a,c,ra,rb in (((.026,.074,-.014),(.054,.040,-.034),.0245,.0210),((.054,.040,-.034),(.053,.008,-.049),.0208,.0190),((.053,.008,-.049),(.032,-.020,-.050),.0190,.0168)): bas.append(kap(q,a,c,ra,rb))
    th=np.min([d for d,_ in bas],0); s=box((q[0],q[1],q[2]),(-.001,.055,.013),(.056,.036,.0265),.022); pd=smax(smax(np.abs(q[0])-.044,np.abs(q[1]-.050)-.024,.010),-q[2],.002); return q,(t,u,v),fin,th,s,pd,bas
q,(t,u,v),fin,th,s_,pd,bas=alan(p); by=(sel(u,v,.0445,.0465,2.2)-1)*.045; A=lambda e,x,w=.0007: ss(w,-w,x-e)   # x<e içeride
sirt=(G0@XX); aci=np.arctan2(v,u); ic=(ic_(*p.T)<.0016)&(t>.045)
kay=A(.0130,np.abs(t-.018))*(by>.0040); tk=A(.0102,np.abs(t-.018))*(by>.0078)*A(.0205,np.abs(v+.004))*(u>.010); kon=ss(.0300,.0312,t)*(1-ic); agz=ss(.0862,.0872,t)*(1-ic)
bap=(th<np.minimum(fin,s_)-.0005)&(t<.004)&(q[2]<.005); PM=(fin<np.minimum(th,s_)+.0012)&(t<.006); par_=PM*A(.0245,q[1]); sirtp=A(.0,pd)*(q[2]>.018)*(t<.004)
ky=smax(np.abs(q[0])-.050,np.abs(q[1]-.0075)-.0125,.006); KN=A(0,ky)*(q[2]>.018)*(t<.004)                                     # parmak kökü koruması
fk=[(q[0]-FP[i])/KIS[i] for i in range(4)]; FY=np.max([A(.0088,np.abs(k))*ss(.034,.037,q[2]*.35+(.034-q[1])*.9) for k in fk],0)*(q[1]<-.012)*(q[1]>-.050)*(q[2]>-.016)*(fin<.004)*(t<0)   # parmak üstü yastık
avuc=ss(.25,-.10,sirt)*(t<.002)*(1-kay)
# dikiş: çizgiden uzaklık -> koyu oluk + kesik iplik
def dik(x): return np.exp(-(x/.0011)**2)
sm=1-.40*dik(pd)*(q[2]>.018)*(t<.004)-.40*dik(ky)*(q[2]>.018)*(t<.004); 
for e in (.0312,.0862): sm*=1-.45*dik(t-e)*(1-ic)
sm*=1-.35*dik(np.abs(t-.018)-.0132)*(by>.002)
gl=np.clip(ao**1.0*sm,.28,1.); gl=np.where(ic,.30,gl)
nz=noise3(p,420,3)*.6+noise3(p,900,11)*.4; gl=gl*(1+.10*(noise3(p,60,5)-.5))
b0=np.ones(len(p)); b0*=1-.42*avuc; b0*=1-.45*kay*(1-tk); b0*=1+.08*FY; b0*=1-.12*agz; pz=.60+0*b0; pz=pz*(1-avuc)+.50*avuc; pz=pz*(1-kay)+.72*kay; pz=pz*(1-tk)+.34*tk; pz=pz*(1-KN)+.40*KN; pz=pz*(1-agz)+.66*agz
# kabartma: iplik dikişleri, kumaş/deri dokusu, kayış dişleri, yastık kabarması
def yuk(p):
    q,(t,u,v)=loc(*p.T); pd=smax(smax(np.abs(q[0])-.044,np.abs(q[1]-.050)-.024,.010),-q[2],.002); ky=smax(np.abs(q[0])-.050,np.abs(q[1]-.0075)-.0125,.006); on=(q[2]>.018)*(t<.004); a=np.arctan2(v,u); h=0*t
    ip=lambda x,s: .00055*np.exp(-(x/.0009)**2)*ss(-.25,.25,np.cos(s*1300)); h=h+(ip(pd+.0040,q[0]+q[1])+ip(ky+.0040,q[0]+q[1])-.0007*np.exp(-(pd/.0010)**2)+.0011*ss(.0012,-.0012,ky))*on
    h=h+.00035*(noise3(p,300,3)-.5)*(t<.004)+.00030*np.cos(t*2600)*ss(.0325,.034,t)*(t<.085)*0+ip(t-.0345,a*.045)+ip(t-.0830,a*.055)
    h=h+.0004*(np.cos((a*.046)*1500)*np.cos((t-.018)*1500))*(np.abs(t-.018)<.0115); return h
with ThreadPoolExecutor(4) as ex:
    par=lambda g,p: np.concatenate(list(ex.map(g,np.array_split(p,16)))); e_=.00045; gh=np.stack([par(yuk,p+np.eye(3)[i]*e_)-par(yuk,p-np.eye(3)[i]*e_) for i in range(3)],-1)/(2*e_)
gh-=G0*(gh*G0).sum(1,keepdims=True); wn=nrm(G0-gh*.9); T_('kabartma')
TL=tan(V,f,uv); tt,bb=cer(ti,ln,TL); ts=np.stack([(wn*tt).sum(1),(wn*bb).sum(1),np.maximum((wn*ln).sum(1),.05)],-1)
bos=~ok; bos&=N.distance_transform_edt(~ok)<9; dd,j=N.distance_transform_edt(~ok,return_indices=True); du=N.distance_transform_edt(~dolu); yaz_=(dd<9)&((du>4)|(dd<=1)|(dd<du)); T_('kenar')
def yaz(ad,val,**k):
    im=np.array(Image.open(K0+ad+'.webp').convert('RGB')).astype('f4'); s2=im.shape[0]!=S; im=np.array(Image.fromarray(im.astype('u1')).resize((S,S),Image.BILINEAR)).astype('f4') if s2 else im
    o=np.zeros((S,S,3),'f4'); o[yy,xx]=val; o=o[j[0],j[1]]; im[yaz_]=o[yaz_]; im=Image.fromarray(np.clip(im+.5,0,255).astype('u1')); im=im.resize((S//2,S//2),Image.BOX) if s2 else im; im.save(K1+ad+'.webp',**{'quality':92,'method':4,**k}); return ad
c1=lambda x: np.clip(x,0,1); L=[('g_n',ts*127.5+128,dict(quality=93)),('g_bolge',np.tile([0.,0.,255.],(len(p),1)),dict(lossless=True)),('g_golge',np.stack([gl*127.5,pz*255,128+0*gl],-1),{})]
def sf(ad,r,g,b=1.): g=c1(g+0*t); r=c1(r+0*t)*(1-g); bb_=b0*b; bb_=np.where(r>.5,np.maximum(bb_,.78),bb_); r=np.where(ic,0,r); g=np.where(ic,0,g); L.append((ad,np.stack([r*255,g*255,c1(bb_*.5)*255],-1),{}))
sf('g_serit',0,0); sf('g_duz',0,0)
zg=np.abs(((aci*4.5/np.pi)%1)-.5)*2; sf('g_zikzak',np.max([A(.0072,np.abs(t-.059-.011*(zg-.5)*2))*kon,kay,agz],0),0)
sf('g_blok',np.max([par_*1.,np.where(bap,A(.030,q[1]),0),agz],0),0)
sf('g_capraz',np.max([KN,FY,tk,agz],0),0)
h=noise3(p,30,3); sf('g_topo',np.max([lines(h,.25,.030)*(1-kay)*(1-avuc*.6),tk,agz],0),0)
h1,h2=noise3(p,88,9),noise3(p,88,40); sf('g_kamuflaj',ss(.40,.43,h1)*(1-kay),ss(.60,.63,h2)*(1-kay))
hd,hr=hucre3(p-(lo+hi)/2,420,4); hc=(hr<.15+.75*np.clip((t-.034)/.050,0,1))*kon*ss(.0008,.0016,hd); ks=np.max([A(.0022,np.abs(ky+.0045))*(q[2]>.018)*(t<.004),A(.0020,np.abs(q[1]+.0315+0*t))*FY],0); x1,x2=q[0]+q[1],q[0]-q[1]; kr=.55+1.1*((np.sin(x1*1150)>0)^(np.sin(x2*1150)>0)); kb=np.where(((KN>.5)|(FY>.5)|(sirtp>.5))&(ks<.5),kr,1.); sf('g_hucre',np.max([hc,ks,tk,agz],0),0,kb*(1-.4*np.exp(-(hd/.0011)**2)*kon))
bd,br=hucre3(p-(lo+hi)/2,150,19); tj=ss(.034,-.020,t+.0); sf('g_buz',np.maximum(tj*(1-kay),agz),np.exp(-(bd/.0010)**2)*(.35+.65*tj)*(1-kay)*(1-.5*avuc),.86+.30*br)
T_('desenler')
with ThreadPoolExecutor(4) as ex: print(list(ex.map(lambda a: yaz(a[0],a[1],**a[2]),L)))
T_('bitti')
