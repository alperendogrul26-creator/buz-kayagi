# baton: gerçek tutma yeri (8_baton.glb), kod ile sepet ve metal uç -> bg*, bk*, bm*, bs_* ; pg, pn sayfaları.  python baton.py <takim klasörü>
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *
OUT=sys.argv[1]; ESKI=sys.argv[2]; GL='/root/w/u3/m/8_baton.glb'   # ESKI: a006a44'teki takim klasörü (gövde borusu oradan alınır, yeniden çalıştırınca kısalmasın)
pk1,pk0=paket(ESKI+'kayakci_yakin.bin'),paket(ESKI+'kayakci.bin')
NY,NA=512,256; Y0,Y1=-.112,.103; ys=np.linspace(Y0,Y1-.0004,NY); an=np.linspace(0,2*np.pi,NA,endpoint=False); yy,aa=np.meshgrid(ys,an,indexing='ij'); KIL=-.036   # altı dokuma kılıf, üstü kauçuk
# resimdeki tutma yeri: mantar başlı kauçuk, sarmal oluklar, altta dokuma kılıf
pr=np.array([(-.112,.0088),(-.1105,.0128),(-.107,.0140),(-.103,.0136),(-.098,.0143),(-.070,.0148),(-.045,.0145),(-.040,.0139),(-.0368,.0143),(-.0355,.0138),(-.034,.0150),(-.020,.0156),(.000,.0158),(.020,.0152),(.040,.0146),(.056,.0146),(.066,.0158),(.074,.0185),(.081,.0222),(.088,.0243),(.094,.0236),(.099,.0196),(.102,.0115),(.103,.0010)])
from scipy.interpolate import PchipInterpolator
rb=PchipInterpolator(pr[:,0],pr[:,1])(yy); bas_=ss(.060,.088,yy); ov=1+bas_*(.13*np.cos(2*aa)); rb=rb*ov*(1-.035*np.cos(2*aa)*(1-bas_))
sar=lambda f0: (lambda t: np.exp(-(((yy-(.022+f0))-.0165*np.sin(aa*.5+.4)*np.sign(np.cos(aa*.0)))/.0011)**2)*0+np.exp(-((((aa/(2*np.pi)*.034+f0-yy)+.017)%.2-.0)/.0012)**2))(0)
oluk=np.maximum(np.exp(-(((yy-(-.004+.030*aa/(2*np.pi))))/.0011)**2),np.exp(-(((yy-(.012+.030*aa/(2*np.pi))))/.0011)**2))*ss(0,.5,aa)*ss(2*np.pi,2*np.pi-.5,aa); Rn=rb-.0011*oluk*(yy>KIL+.004)
im=np.asarray(Image.open('/root/w/u3/r/baton.png').convert('L')).astype('f4'); np.save('/tmp/baton_im.npy',im)
def sap(ny,na,olc):
    i=np.linspace(0,NY-1,ny) if ny>30 else np.interp([-.112,-.109,-.104,-.07,-.038,-.034,.0,.045,.066,.076,.086,.094,.100,.1026],ys,np.arange(NY)); ny=len(i); a=np.linspace(0,NA,na+1); r=N.map_coordinates(np.c_[Rn,Rn[:,:1]],np.meshgrid(i,a,indexing='ij'),order=1,mode='nearest'); r=r*olc
    y=np.interp(i,np.arange(NY),ys)[:,None]*np.ones(na+1); w=a/NA*2*np.pi; P=np.stack([r*np.sin(w),y,r*np.cos(w)],-1).reshape(-1,3); n=na+1; G=np.vstack([np.vstack([np.c_[k*n+np.arange(na),k*n+np.arange(na)+1,k*n+np.arange(na)+n],np.c_[k*n+np.arange(na)+1,k*n+np.arange(na)+n+1,k*n+np.arange(na)+n]]) for k in range(ny-1)])
    U=np.c_[np.repeat(i/(NY-1)*.93+.005,n),np.tile(a/NA,ny)]; P=np.vstack([P,[[0,Y1+.0006,0]]]); U=np.vstack([U,[[.94,.5]]]); b=(ny-1)*n; G=np.vstack([G,np.c_[b+np.arange(na),b+np.arange(na)+1,np.full(na,len(P)-1)]])
    if (np.cross(P[G[:,1]]-P[G[:,0]],P[G[:,2]]-P[G[:,0]])*(P[G].mean(1)*[1,0,1])).sum()<0: G=G[:,::-1]
    nn=vnorm(P,G); k0=np.arange(ny)*n; q=nrm(nn[k0]+nn[k0+na]); nn[k0]=nn[k0+na]=q; return P,nn,U,G
def don(prof,na,kap=True,uv=(.985,.5)):   # (r,y) profilini döndür
    prof=np.array(prof,float); prof=prof if (np.diff(prof[:,1])*(prof[1:,0]+prof[:-1,0])).sum()>0 else prof[::-1]; w=np.linspace(0,2*np.pi,na+1);   # dış yüz dışa baksın
    P=np.stack([prof[:,None,0]*np.sin(w),prof[:,None,1]*np.ones(na+1),prof[:,None,0]*np.cos(w)],-1); m,n=len(prof),na+1; G=np.vstack([np.vstack([np.c_[k*n+np.arange(na),k*n+np.arange(na)+1,k*n+np.arange(na)+n],np.c_[k*n+np.arange(na)+1,k*n+np.arange(na)+n+1,k*n+np.arange(na)+n]]) for k in range(m-1)])
    t=np.gradient(prof,axis=0); nn=np.stack([t[:,None,1]*np.sin(w),-t[:,None,0]*np.ones(n),t[:,None,1]*np.cos(w)],-1); P,nn=P.reshape(-1,3),nrm(nn.reshape(-1,3))
    if (np.cross(P[G[:,1]]-P[G[:,0]],P[G[:,2]]-P[G[:,0]])*nn[G[:,0]]).sum()<0: G=G[:,::-1]
    return P,nn,np.tile(uv,(len(P),1)),G
def kol(a,y0,y1,r0,r1,gen,kal):   # göbekten halkaya kol: kutu
    d=np.array([np.sin(a),0,np.cos(a)]); e=np.array([np.cos(a),0,-np.sin(a)]); P=[];Nn=[];G=[]
    A=[d*r0+[0,y0,0],d*r1+[0,y1,0]]; up=nrm(np.cross(e,A[1]-A[0])); up=up*np.sign(up[1])
    k=[A[i]+e*sx*gen*(1 if i==0 else .8)+up*sy*kal for i in (0,1) for sx,sy in ((-1,-1),(1,-1),(1,1),(-1,1))]
    for q in range(4): a_,b_=q,(q+1)%4; f=[k[a_],k[b_],k[4+b_],k[4+a_]]; nn=nrm(np.cross(f[1]-f[0],f[3]-f[0])); nn=nn*np.sign(nn@(np.mean(f,0)-(A[0]+A[1])/2)); n0=len(P); P+=f; Nn+=[nn]*4; t=[[0,1,2],[0,2,3]]; t=t if np.cross(f[1]-f[0],f[2]-f[0])@nn>0 else [[0,2,1],[0,3,2]]; G+=[[n0+i for i in x] for x in t]
    return np.array(P),np.array(Nn),np.tile((.985,.5),(len(P),1)),np.array(G)
def sepet(na,y=-.958):
    halka=lambda r,yy,b,h: don([(r-b,yy+h*.6),(r-b*.3,yy+h),(r+b*.6,yy+h*.8),(r+b,yy),(r+b*.6,yy-h*.8),(r-b*.3,yy-h),(r-b,yy-h*.6),(r-b,yy+h*.6)],na)
    gob=don([(.0085,y+.020),(.0108,y+.0185),(.0118,y+.008),(.0125,y-.006),(.0112,y-.0095),(.0060,y-.0105)],max(10,na//2)); return topla([gob,halka(.0335,y-.003,.0026,.0042)]+[kol(i*2*np.pi/5,y+.004,y-.003,.010,.0325,.0042,.0014) for i in range(5)])
uc=lambda na: don([(.0062,-.967),(.0064,-.9715),(.0052,-.9730),(.0046,-1.004),(.0036,-1.012),(.0008,-1.020)],na)
def saft(pk,ad): q=oku(pk,ad); P=q['P'].copy(); alt=P[:,1]<-.45; P[alt,1]=-.45+(P[alt,1]+.45)*(.520/.570); k=np.clip((-.45-P[:,1])/.52,0,1); 
def saft(pk,ad):
    q=oku(pk,ad); P=q['P'].copy(); y=P[:,1].copy(); alt=y<-.45; P[alt,1]=-.45+(y[alt]+.45)*(.520/.570); k=1-.20*np.clip((-.30-y)/.7,0,1); mx=np.where(np.abs(P[:,0])>.0095,1,0).any(); P[:,[0,2]]*=k[:,None]; return P,q['N'],q['U'],q['F'],q['k']
PAR={}
for i in (0,1):
    kb=oku(pk1,f'bg{i}')['k']; olc=1.0
    PAR[f'bg{i}']=(sap(60,30,olc)+(kb,),sap(15,12,olc)+(kb,)); PAR[f'bk{i}']=(sepet(40)+(kb,),sepet(12)+(kb,)); PAR[f'bm{i}']=(uc(20)+(kb,),uc(7)+(kb,))
    for sk in ('duz','kivrik'): PAR[f'bs_{sk}{i}']=(saft(pk1,f'bs_{sk}{i}'),saft(pk0,f'bs_{sk}{i}'))
# --- sayfa: x boyuna, y çevre
W,H=1024,256; xi=np.clip(((np.arange(W)+.5)/W-.005)/.93,0,1)*(NY-1); ai=(np.arange(H)+.5)/H*NA; g=np.meshgrid(ai,xi,indexing='ij'); f=lambda A: N.map_coordinates(A,[g[1],g[0]],order=1,mode='grid-wrap'); yk=np.interp(xi,np.arange(NY),ys)
im=Image.open('/root/w/u3/r/baton_kirp.png').convert('L'); S_=im.width; k_=np.asarray(im).astype('f4'); print('kılıf resmi',k_.shape)
y0,y1,x0,x1=[int(v*k_.shape[0]/620) for v in (395,565,262,362)]; D=k_[y0:y1,x0:x1]; D=D-N.gaussian_filter(D,25); D/=D.std(); D=np.block([[D,D[:,::-1]],[D[::-1],D[::-1,::-1]]]); mm=128/(620*k_.shape[0]/620)*1.62   # piksel başına mm (gövde 29 mm = 125 px)
mmp=29./(125*k_.shape[0]/620); X=(yk*1000/mmp)%D.shape[0]; Yc=(np.arange(H)/H*91/mmp)%D.shape[1]; do=N.map_coordinates(D,np.meshgrid(X,Yc,indexing='xy'),order=1,mode='grid-wrap')
koyu=np.repeat((ss(KIL+.0006,KIL-.0006,yk)*(yk<.05))[None],H,0); r_=np.random.default_rng(3); puan=N.gaussian_filter(r_.normal(size=(H,W)),1.3,mode='wrap'); puan/=puan.std(); ol=f(oluk)*(yk>KIL+.004)
B=np.where(koyu>.5,np.clip(1+.24*do,.35,1.6),(1+.025*puan)*(1-.45*ol)); B*=1-.45*np.exp(-((yk-KIL)/.0007)**2)[None]; rr=koyu.copy(); son_=int(.96*W); rr[:,son_:]=1; B[:,son_:]=1
webp(OUT,'pg',np.stack([rr*255,0*rr,np.clip(B*127.5,3,255)],-1),92,W,H)
h=np.where(koyu>.5,.00022*do,.00003*puan)-.0006*ol*0; dx=(Y1-Y0)/.93/W; dy=2*np.pi*.0150/H; gx=np.gradient(h,axis=1)/dx; gy=(np.roll(h,-1,0)-np.roll(h,1,0))/(2*dy); n_=nrm(np.stack([-gx,-gy,np.ones_like(h)],-1)); n_[:,int(.945*W):]=[0,0,1]; n_[...,:2]=np.clip(n_[...,:2],-.7,.7); webp(OUT,'pn',n_*127.5+128,92,W,H)
yaz(OUT,PAR)
