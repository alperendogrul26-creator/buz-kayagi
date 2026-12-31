# mohawk: kaskın tepesinde dik, sık kıl ibik (gerçek kask ibikleri gibi) -> top_mohawk ; renk hm_duz sayfasının boş alt şeridinden
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *
OUT=sys.argv[1]; CX=.0066; h=oku(paket(OUT+'kayakci_yakin.bin'),'h_yaris'); I=Isin(h['P'],h['F']); O=np.array([CX,1.7747,.0])
def ibik(n,kes,seg):
    r=np.random.default_rng(5); L=[]; ka=.0011*(900/n)**.45
    for k in range(n):
        s=(k+.5)/n; a=np.radians(-52+s*122); x=r.uniform(-1,1)*.0085*(1-.35*abs(2*s-1)**3); d=nrm(np.array([[x*4,np.cos(a),-np.sin(a)]]))[0]; o=O+np.array([x,0,0]); D,_,_=I(o[None]+d*.4,-d[None]); 
        if D[0]<0: continue
        kok=o+d*(.4-D[0]-.002); boy=(.030+.022*np.sin(np.pi*np.clip(s*1.02,0,1))**.7)*r.uniform(.90,1.04)*(1-.10*(x/.0085)**2); eg=np.array([r.normal()*.004+x*.35,r.normal()*.002,-.006+r.normal()*.004]); t=np.linspace(0,1,seg+1); e1=nrm(np.cross(d,[1.,.2,.1])); e2=np.cross(d,e1); w=np.linspace(0,2*np.pi,kes,endpoint=False); c=kok+d*(boy*t[:,None])+eg*t[:,None]**2; yr=ka*(1.15-.35*t); hl=np.cos(w)[:,None]*e1+np.sin(w)[:,None]*e2
        P=(c[:,None]+hl[None]*yr[:,None,None]).reshape(-1,3); yan=np.array([np.sign(x) if abs(x)>.002 else x/.002,0,0]); Nn=nrm((hl[None]*.55+yan*.55+d*(.15+.5*t[:,None,None])).reshape(-1,3)); par=np.repeat(.16+.74*t*r.uniform(.78,1.08),kes); G=[[a_*kes+j,a_*kes+(j+1)%kes,(a_+1)*kes+j] for a_ in range(seg) for j in range(kes)]+[[a_*kes+(j+1)%kes,(a_+1)*kes+(j+1)%kes,(a_+1)*kes+j] for a_ in range(seg) for j in range(kes)]; m=len(P); P=np.vstack([P,[c[-1]+d*ka]]); Nn=np.vstack([Nn,[d]]); par=np.r_[par,par[-1]]; G+=[[seg*kes+j,seg*kes+(j+1)%kes,m] for j in range(kes)]; G=np.array(G); f=np.cross(P[G[:,1]]-P[G[:,0]],P[G[:,2]]-P[G[:,0]]); hq=np.vstack([np.repeat(hl[None],seg+1,0).reshape(-1,3),[d]]); G=G if (f*hq[G[:,0]]).sum()>0 else G[:,::-1]; L.append((P,Nn,np.c_[np.clip(par,.02,.98),np.full(len(P),.975)],G))
    # taban şeridi
    a=np.radians(np.linspace(-55,72,26 if n>300 else 9)); xs=np.linspace(-.011,.011,5); A,X=np.meshgrid(a,xs,indexing='ij'); d=np.stack([X*4,np.cos(A),-np.sin(A)],-1); d=nrm(d); o=O+np.stack([X,0*X,0*X],-1); D,_,_=I((o+d*.4).reshape(-1,3),-d.reshape(-1,3)); R=(.4-D).reshape(A.shape); P=o+d*(R+.0022*(1-(X/.0112)**4)-.0004)[...,None]; b=5; i=(np.arange(len(a)-1)[:,None]*b+np.arange(b-1)).ravel(); G=np.r_[np.c_[i,i+b,i+1],np.c_[i+1,i+b,i+b+1]]; V=P.reshape(-1,3); f=np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]); G=G if (f*d.reshape(-1,3)[G[:,0]]).sum()>0 else G[:,::-1]; L.append((V,vnorm(V,G),np.tile([.05,.975],(len(V),1)),G)); return topla(L)
p1,p0=ibik(900,3,2),ibik(200,3,1); print(len(p1[3]),len(p0[3])); yaz(OUT,{'top_mohawk':(p1,p0)})
for k,(w_,h_) in (('t',(2048,1024)),('t1',(1024,512))):   # sayfaların boş alt şeridi: ibiğin rengi (dipten uca açılır), mat ve düz yüzey
    n=int(h_*.045); g_=((.28+.92*(np.arange(w_)+.5)/w_)*127.5).clip(0,255)
    for ad,d in (('hm_duz',np.stack([0*g_+255,0*g_,g_],-1)),('hr_yaris',np.array([[0,205,0]])),('hn_yaris',np.array([[128,128,255]]))): f=OUT+k+'/'+ad+'.webp'; a=np.asarray(Image.open(f).convert('RGB').resize((w_,h_))).copy(); a[-n:]=d[None]; Image.fromarray(a).save(f,quality=93,method=4)
