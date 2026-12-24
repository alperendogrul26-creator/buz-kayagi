# kayak eldiveni: batonu kavrayan yumruk + bilek kayışı + konç, işaretli uzaklık alanından; sol el, sağ el aynası
import sys; sys.path[:0]=['/tmp/k/oy','/tmp/k']; from bot import *; import el; from iskelet import J
H=np.array(J['LeftHand'])-[0,.034,0]; AX=nrm(np.array(J['LeftForeArm'])-[0,.034,0]-H); G=el.tutus(1); PP=-el.YON[1]; AA=H-G; AA=nrm(AA-PP*(AA@PP)); XX=np.cross(AA,PP); XX*=np.sign(XX[0]); R3=np.stack([PP,AA,XX],1)
E1=nrm(np.cross(AX,[0,0,1.])); E1*=np.sign(E1[0]); E2=np.cross(AX,E1); E2*=np.sign(E2[2]); RF=.0170
def loc(x,y,z): q=np.stack([x-G[0],y-G[1],z-G[2]],-1); r=np.stack([x-H[0],y-H[1],z-H[2]],-1); return (q@PP,q@AA,q@XX),(r@AX,r@E1-.013,r@E2)
def kap(p,a,b,ra,rb):
    a,b=np.array(a,float),np.array(b,float); d=b-a; t=np.clip(sum((p[i]-a[i])*d[i] for i in range(3))/(d@d),0,1); return np.sqrt(sum((p[i]-a[i]-t*d[i])**2 for i in range(3)))-(ra+(rb-ra)*t),t
FP=[-.0445,-.0150,.0150,.0440]; YOL=[(.034,.037),(-.018,.040),(-.039,.014),(-.034,-.018),(-.008,-.037)]; KIS=[.93,1.,1.02,.97]
def parmak(q,i):
    p0=FP[i]; k=KIS[i]; o=None
    for j in range(4):
        a=(p0*(1.0 if j<2 else .97),YOL[j][0]*k if YOL[j][0]<0 else YOL[j][0],YOL[j][1]*k); b=(p0*(1.0 if j<1 else .97),YOL[j+1][0]*k if YOL[j+1][0]<0 else YOL[j+1][0],YOL[j+1][1]*k); d,_=kap(q,a,b,RF-.0004*j,RF-.0004*(j+1)); 
        if j==0: # parmak sırtı yastığı
            t=np.clip((q[1]-b[1])/(a[1]-b[1]),0,1); d=d-.0034*ss(.10,.22,t)*ss(.92,.80,t)*ss(.012,.022,q[2])*ss(.0150,.0110,np.abs(q[0]-p0))
        o=d if o is None else smin(o,d,.005)
    for (a,x) in ((YOL[1][0]*k,YOL[1][1]*k),(YOL[2][0]*k,YOL[2][1]*k)): u=(q[1]-a)*.6-(q[2]-x)*.8 if a>-.03 else (q[1]-a)*.85+(q[2]-x)*.5; o=o+.0016*G_(u,.0018)*(q[2]>0)
    return o
def el_(x,y,z):
    q,w=loc(x,y,z); f=None
    for i in range(4): d=parmak(q,i); f=d if f is None else smin(f,d,.0028)
    s=box((q[0],q[1],q[2]),(-.001,.055,.013),(.056,.036,.0265),.022); s=smin(s,box(q,(.004,.040,-.020),(.040,.030,.016),.015),.014)
    # elin üstü: yastık ve dikiş çizgileri
    pd=smax(smax(np.abs(q[0])-.044,np.abs(q[1]-.050)-.024,.010),-q[2],.002); s=s-.0036*ss(.0025,-.0015,pd)*(q[2]>.02); s=s+.0012*G_(pd+.010,.0013)*(q[2]>.02)
    o=smin(s,f,.0065)
    b=None
    for a,c,ra,rb in (((.026,.074,-.014),(.054,.040,-.034),.0245,.0210),((.054,.040,-.034),(.053,.008,-.049),.0208,.0190),((.053,.008,-.049),(.032,-.020,-.050),.0190,.0168)): d,_=kap(q,a,c,ra,rb); b=d if b is None else smin(b,d,.006)
    b=b+.0014*G_(q[1]-.010,.0018)*(q[2]<-.03); o=smin(o,b,.0045)
    t,u,v=w; kl=(sel(u,v,np.interp(t,[-.02,.02,.05,.10],[.040,.0445,.0525,.0625]),np.interp(t,[-.02,.02,.05,.10],[.041,.0465,.0585,.0705]),2.2)-1)*.045
    kl=smax(smax(kl,-.030-t,.012),t-.098,.004); kl=kl-.0008*np.cos(t*430)*ss(.040,.048,t)*ss(.090,.082,t); kl=kl-.0030*G_(t-.0925,.0045)
    o=smin(o,kl,.016); by=(sel(u,v,.0445,.0465,2.2)-1)*.045
    ky=smax(smax(by-.0062,np.abs(t-.018)-.0125,.0018),-.03-t,.002); o=np.minimum(o,ky); tk=smax(smax(by-.0098,np.abs(t-.018)-.0100,.002),np.maximum(-u+.012,np.abs(v+.004)-.020),.003); return np.minimum(o,tk)
def ic_(x,y,z): # konçun ağzı oyuk
    q,(t,u,v)=loc(x,y,z); k=(sel(u,v,np.interp(t,[0,.05,.10],[.040,.049,.0585]),np.interp(t,[0,.05,.10],[.042,.055,.0665]),2.2)-1)*.045; return np.maximum(k,.052-t)
tum=lambda x,y,z: smax(el_(x,y,z),-ic_(x,y,z),.0015)
lo=np.minimum(G,H)-[.150,.090,.120]; hi=np.maximum(G,H)+[.090,.150,.080]
if __name__=='__main__':
    import time; t0=time.time(); hz=len(sys.argv)>1 and sys.argv[1]=='hizli'
    V,F,n=mesh_(tum,lo,hi,.0024 if hz else .0013,9000); print('ağ',len(F),round(time.time()-t0,1)); m=trimesh.Trimesh(V,F,vertex_normals=n,process=False); np.savez('eldiven.npz',V=V,F=F,n=n); m.export('oy/eldiven_ham.glb')
