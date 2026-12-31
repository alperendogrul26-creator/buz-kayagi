# kürk fotoğrafından dikişsiz kafa kürkü: tutamlar tepeden aşağı, kiremit gibi üst üste serilir -> /tmp/tuy.npz (L parlaklık, Y tel yüksekliği)
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *
def yap(W=2048,H=1024,K=.3745,R=.125,n=850,boy=.056,tohum=3,akis=None):
    a=np.asarray(Image.open('/root/w/u3/r/kurk.png').convert('L')).astype('f4')/255; a=a-N.gaussian_filter(a,130,mode='reflect'); sd_=a.std(); a=a/sd_
    g=N.gaussian_filter(a,1.5); gx,gy=np.gradient(g,axis=1),np.gradient(g,axis=0); s=34; J=[N.gaussian_filter(x,s) for x in (gx*gx,gx*gy,gy*gy)]; yon=.5*np.arctan2(2*J[1],J[0]-J[2])+np.pi/2   # tel yönü
    r=np.random.default_rng(tohum); vv,uu=np.mgrid[0:H,0:W]; TH=(vv[:,0]+.5)/H/K; PX=1024/.125   # fotoğraf 12,5 cm
    L=np.zeros((H,W),'f4'); Y=np.zeros((H,W),'f4'); P=[]
    while len(P)<n:
        th=np.arccos(1-r.random()*(1-np.cos(1/K))) ; P.append((th,r.random()*2*np.pi))
    P=sorted(P,key=lambda p:-p[0]); P=[(t,f) for t,f in P]
    for q in ((2.62,.3),(2.62,2.3),(2.62,4.4)): P.insert(0,q)
    yb=boy/R; 
    for th0,f0 in P:
        e=np.array([np.sin(th0)*np.sin(f0),np.cos(th0),np.sin(th0)*np.cos(f0)]); do=np.array([np.cos(f0),0,-np.sin(f0)]); gu=np.array([np.cos(th0)*np.sin(f0),-np.sin(th0),np.cos(th0)*np.cos(f0)])
        t0,t1=max(th0-1.15*yb,0),th0+1.4*yb; v0,v1=int(t0*K*H),min(int(t1*K*H)+1,H); 
        if v1-v0<4: continue
        yarı=np.pi if th0<yb*1.3 else min(np.pi,1.5*yb/np.sin(max(th0-yb*.6,.05))); uc=(f0/(2*np.pi)+.5)*W; ug=min(int(yarı/(2*np.pi)*W)+1,W//2); us=np.arange(int(uc)-ug,int(uc)+ug); ph=((us+.5)/W-.5)*2*np.pi; tt=TH[v0:v1][:,None]
        D=np.stack([np.sin(tt)*np.sin(ph),np.cos(tt)*np.ones_like(ph),np.sin(tt)*np.cos(ph)],-1); x=(D@do)*R; y=(D@gu)*R; on_=(D@e)>.3
        cy,cx=r.integers(230,794,2); al=yon[cy,cx]; al=al if np.sin(al)>0 else al+np.pi; al+=r.normal()*.16+(0 if akis is None else akis(th0,f0)); c_,s_=np.cos(al),np.sin(al); ol=r.uniform(.8,1.15)*PX; bx=x*(-1 if r.random()<.0 else 1)
        # y ekseni (aşağı) fotoğraftaki tel yönüne
        X=cx+(y*c_+bx*s_)*ol; Yp=cy+(y*s_-bx*c_)*ol; z=N.map_coordinates(a,[Yp,X],order=1,mode='mirror'); yy=y/boy; xx=x/(boy*.62); m=1-(np.abs(xx)**2.2+np.where(yy>0,yy/.95,-yy/.75)**2.0); al_=ss(-.10,.32,m+.16*z)*on_
        kok=ss(-.75,-.1,yy); zz=z*(.55+.45*kok)-.55*(1-kok); ui=np.mod(us,W); L[v0:v1,ui]=L[v0:v1,ui]*(1-al_)+al_*zz; Y[v0:v1,ui]=Y[v0:v1,ui]*(1-al_)+al_*np.clip(.45+.22*z+.30*np.clip(yy,-1,1),0,1)
    return L,Y
if __name__=='__main__':
    L,Y=yap(); np.savez('/tmp/tuy.npz',L=L,Y=Y); print(L.mean(),L.std(),Y.mean(),Y.std()); o=np.vstack([L*45+150,Y*255]).clip(0,255).astype('u1'); cv2.imwrite('/tmp/gy/z.png',cv2.resize(o,(1400,1400),interpolation=cv2.INTER_AREA))
