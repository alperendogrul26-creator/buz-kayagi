# boyunluk maske: kıvrımlar 3B modelden (7b_maske.glb), oturduğu biçim eski maskeden -> buff, bn, bm_*
# python maske3b.py <takim klasörü> <eski takim klasörü> [model.glb]
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *; from scipy.interpolate import LinearNDInterpolator as LI,NearestNDInterpolator as NI; import os
OUT,ESKI=sys.argv[1:3]; GLB=sys.argv[3] if len(sys.argv)>3 else '/root/w/u3/m/7b_maske.glb'; W,H=1536,768; BOY=.228; CEV=.60
def eski():   # eski maskenin düzgün konum ve ağırlık haritası (97 x 256)
    d=oku(paket(ESKI+'kayakci_yakin.bin'),'buff'); U,P=d['U'],d['P']; w=np.stack([(d['jw']*(d['ji']==b)).sum(1) for b in (3,4,5)],1)/255.; U3=np.vstack([U+[k,0] for k in (-1,0,1)]); D=np.tile(np.c_[P,w],(3,1)); s=(U3[:,0]>-.2)&(U3[:,0]<1.2); g=np.stack(np.meshgrid((np.arange(256)+.5)/256,np.linspace(0,1,97)),-1)
    A=LI(U3[s],D[s])(g); B=NI(U3[s],D[s])(g); A=np.where(np.isnan(A),B,A); return N.gaussian_filter(A,(4,6,0),mode=('nearest','wrap','nearest'))
def acilim(on,nx=1024,ny=512):   # modelin silindir açılımı: R(θ,y), renk; θ=0 burun
    f='/tmp/maske_ac.npz'
    if os.path.exists(f): z=np.load(f); return z['R'],z['Q'],z['Y'],float(z['en'])
    V,F,C=glb(GLB); a=np.radians(on); V=V@np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]]).T; I=Isin(V,F,C)
    Y=np.linspace(V[:,1].max(),V[:,1].min(),ny); s=(V[:,1]>-.1)&(V[:,1]<.2); c=(V[s].min(0)+V[s].max(0))/2; en=np.ptp(V[s][:,0]); print('model',V.min(0).round(3),V.max(0).round(3),'merkez',c.round(3),'en',en)
    ph=((np.arange(nx)+.5)/nx-.5)*2*np.pi; g,y=np.meshgrid(ph,Y); d=np.stack([np.sin(g),0*g,np.cos(g)],-1).reshape(-1,3); o=np.stack([c[0]+2*np.sin(g),y,c[2]+2*np.cos(g)],-1).reshape(-1,3); D,Q,M=I(o,-d); R=np.where(D<0,0,2-D).reshape(ny,nx); Q=Q.reshape(ny,nx,3); np.savez(f,R=R,Q=Q,Y=Y,en=en); return R,Q,Y,en
if __name__=='__main__':
    R,Q,Y,en=acilim(float(os.environ.get('ON','17')))
    if os.environ.get('BAK'): Image.fromarray(np.vstack([(R/R.max()*255).astype('u1'),Q.mean(2).clip(0,255).astype('u1')])).save('/tmp/gy/z.png'); print(Y[0],Y[-1],en); raise SystemExit
    # --- kenar çizgileri ve ayrıntı haritası
    ny,nx=R.shape; olc=.177/en; med=cv2.medianBlur(R.astype('f4'),5); L=Q.mean(2)
    r_=np.arange(ny)[:,None]; ust=np.interp(np.arange(nx),[0,150,205,345,480,515,650,820,880,1000,1023],[146,143,149,132,139,136,146,158,157,146,146]); alt=np.interp(np.arange(nx),[0,60,250,300,380,470,560,650,720,770,820,900,1023],[452,441,424,430,462,488,490,484,462,432,424,438,452]); alt=N.gaussian_filter1d(alt,14,mode='wrap'); ust=N.gaussian_filter1d(ust,8,mode='wrap')
    kap=(r_>ust+3)&(r_<alt-4); del_=kap&((R<.6*N.gaussian_filter(R*kap,14,mode=('nearest','wrap'))/np.maximum(N.gaussian_filter(kap*1.,14,mode=('nearest','wrap')),.05))|(R-cv2.medianBlur(R.astype('f4'),5)<-.012)|(cv2.erode(R.astype('f4'),np.ones((3,3)))<.05)); del_=N.binary_dilation(del_,iterations=2)
    w=(kap&~del_)*1.
    def duz(A,sy,sx,w=w): d=N.gaussian_filter(w,(sy,sx),mode=('nearest','wrap')); return N.gaussian_filter(A*w,(sy,sx),mode=('nearest','wrap'))/np.maximum(d,1e-5),d
    def doldur(A):
        E=A
        for q in (30,12,5,2.5): g,d=duz(A,q,q); E=np.where(d>.12,g,E) if q<30 else g
        return np.where(w>0,A,E)
    R1=doldur(R); L1=doldur(L)
    R1=np.where(kap|del_,R1,R1)
    # oyundaki v -> modelin satırı
    v=(np.arange(H)+.5)/H; u=(np.arange(W)+.5)/W; uu,vv=np.meshgrid(u,v); VS=.80; UX=uu*nx-.5; us_=np.interp(UX[0],np.arange(nx),ust); al_=np.interp(UX[0],np.arange(nx),alt); satir=us_+4+(al_-14-us_-4)*np.minimum(vv/VS,1)**.94; al=lambda A,o=1: N.map_coordinates(A,[satir,UX],order=o,mode='grid-wrap')
    Rg,Lg=al(R1)*olc,al(L1); py,px=BOY/H,CEV/W; sg=lambda A,m: N.gaussian_filter(A,(m/py,m/px),mode=('nearest','wrap'))
    kaba=sg(Rg,.030); det=Rg-kaba; det=np.sign(det)*.0125*np.tanh(np.abs(det)/.0125); son=1-ss(VS-.06,VS+.04,vv); det=det*son; det-=det.min()*0; print('kıvrım mm',(np.percentile(det,[1,10,50,90,99])*1000).round(1))
    # boyanın gölgesi: modelin kendi gölgesinden ışık yönü çıkarılır + çukur karartma
    isik=Lg/np.maximum(sg(Lg,.022),1); cuk=np.clip((sg(det,.007)-det)/.0035,-1,1.6); golge=np.clip(1+.85*(isik-1),.45,1.2)*(1-.20*np.maximum(cuk,0)+.05*np.maximum(-cuk,0)); golge=1+(golge-1)*son
    # üst kıvrım dikişi, kumaş tüyü
    r=np.random.default_rng(3); hv=N.gaussian_filter(r.normal(size=(H,W)),(.7,.7),mode='wrap'); hv/=hv.std(); hv2=N.gaussian_filter(r.normal(size=(H,W)),(3.2,1.4),mode='wrap'); hv2/=hv2.std(); m_=vv*BOY*1000; di=lambda m0: np.exp(-((m_-m0)/.42)**2); cz=(np.abs((uu*CEV*1000/2.6)%1-.5)<.33); oluk=np.exp(-((m_-11.8)/1.5)**2)
    hem=.00085*(1-ss(10.2,11.2,m_)); ince=.000045*hv+.00004*hv2-.00055*oluk+hem+.00033*(di(11.0)+di(12.6))*cz
    golge*=1-.30*oluk+.10*(di(11.0)+di(12.6))*cz; golge*=1-.18*np.exp(-m_/1.2)+.035*np.clip(hv2,-2,2)*.6+.03*np.clip(hv,-2,2)*.5
    # --- ağ
    A=eski(); P0,w0=A[...,:3],A[...,3:]; 
    def ag(nu,nvv,ek=1.):
        ug=np.linspace(0,1,nu+1); vg=np.linspace(0,1,nvv+1)**1.05; g=np.stack(np.meshgrid(ug,vg),-1); f=lambda M: np.stack([N.map_coordinates(M[...,k],[g[...,1]*96,(g[...,0]*256-.5)],order=1,mode='grid-wrap') if 0 else N.map_coordinates(np.pad(M[...,k],((0,0),(1,1)),mode='wrap'),[np.clip(g[...,1]*96,0,96),g[...,0]*256+.5],order=1) for k in range(3)],-1)
        P,ww=f(P0),f(w0); cz_=np.stack([P[:,:-1,0].mean(1),P[:,:-1,1].mean(1)*0,P[:,:-1,2].mean(1)],-1)[:,None]; n=P-cz_-[0,1,0]*P; n=nrm(n); dg=N.gaussian_filter(det+hem,(H/nvv*.35,W/nu*.35),mode=('nearest','wrap')); d=N.map_coordinates(np.pad(dg,((0,0),(1,1)),mode='wrap'),[np.clip(g[...,1]*H-.5,0,H-1),g[...,0]*W+.5],order=1); d=np.maximum(d,-.0045); P=P+n*(d*ek)[...,None]
        k1=P[:1]-n[:1]*.0016+[0,.0004,0]; k2=P[:1]-n[:1]*.0042-[0,.0005,0]; k3=P[:1]-n[:1]*.0050-[0,.0070,0]; k4=cz_[:1]*[1,0,1]+(P[:1]-cz_[:1]*[1,0,1])*[.62,1,.62]-[0,.0085,0]; P=np.concatenate([k4,k3,k2,k1,P]); ww=np.concatenate([ww[:1]]*4+[ww]); U=np.concatenate([np.stack([ug,0*ug+a],-1)[None] for a in (.058,.030,.006,.003)]+[g]); m=nu+1; i=(np.arange(len(P)-1)[:,None]*m+np.arange(nu)).ravel(); G=np.r_[np.c_[i,i+m,i+1],np.c_[i+1,i+m,i+m+1]]
        # k4 satırı: içeriyi kapatan kumaş, arkası görünmesin
        V=P.reshape(-1,3); fn=np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]); G=G if (fn*np.concatenate([n[:1]*0]*4+[n]).reshape(-1,3)[G[:,0]]).sum()>0 else G[:,::-1]
        M=vnorm(V,G).reshape(len(P),m,3); e=nrm(M[:,0]+M[:,-1]); M[:,0]=M[:,-1]=e; ww=ww/ww.sum(-1,keepdims=True); jw=np.round(ww*255).astype(int); jw[...,2]+=255-jw.sum(-1); ji=np.broadcast_to([3,4,5,0],(*jw.shape[:2],4)); jw=np.concatenate([jw,0*jw[...,:1]],-1); return (V,M.reshape(-1,3),np.clip(U.reshape(-1,2),0,1),G,ji.reshape(-1,4),jw.reshape(-1,4)),dg
    yak,dgy=ag(112,46); yar,_=ag(36,19); print('üçgen',len(yak[3]),len(yar[3]))
    # kabartma: ağın taşımadığı kısım + kumaş
    kal=(det-N.gaussian_filter(det,(H/46*.45,W/112*.45),mode=('nearest','wrap')))+ince; gx=(np.roll(kal,-1,1)-np.roll(kal,1,1))/(2*px); gy=np.gradient(kal,axis=0)/py; n_=nrm(np.stack([-gx,-gy,np.ones_like(gx)],-1)); webp(OUT,'bn',n_*127.5+128,92,W,H)
    for a in 'duz serit zikzak dag kar kamuflaj topo dis'.split():
        im=np.asarray(Image.open(ESKI+'t/bm_'+a+'.webp').convert('RGB')).astype(float); b=im[...,2]/119.; b=np.where(np.abs(b-1)<.12,1,b) if a in('duz','dag','kar') else np.clip(b,.1,1.0) if a!='dis' else b; im[...,2]=np.clip(np.minimum(b,1.05)*golge*127.5,3,255); webp(OUT,'bm_'+a,im,93,W,H)
    Image.fromarray(np.vstack([np.clip(golge*127,0,255),np.clip(det/.012*127+127,0,255)]).astype('u1')).save('/tmp/gy/golge.png')
    yaz(OUT,{'buff':(yak,yar)})
