# yeni eldiveni gövde dokusuna yerleştirir: eski eller çıkar, eldiven adaları boşalan yere dizilir, desen/gölge/normal boyanır
import sys,time; sys.path[:0]=['/tmp/k/oy','/tmp/k']; from eldiven import *; from bas import noise3,lines; from PIL import Image; import scipy.ndimage as N; from scipy.signal import fftconvolve; from scipy.spatial import cKDTree
t0=time.time(); T_=lambda s: print(round(time.time()-t0,1),s,flush=True); S=2048; K0='oy/t_el0/'; K1='oy/t/'
src=open('oy/govde2.py').read(); exec(src[src.index('def ras('):src.index('\nok,yy,xx')]); exec(src[src.index('def tan('):src.index('TH,TL=')])
W=np.load('oy/govde2.npz'); P,Nb,F,U=W['P'],W['N'],W['F'],W['uv']; t=np.full(len(P),9.)
for sg,s in ((1,'Left'),(-1,'Right')): h=np.array(J[s+'Hand'])-[0,.034,0]; a=nrm(np.array(J[s+'ForeArm'])-[0,.034,0]-h); k=(P[:,0]*sg>.27)&(P[:,1]<1.25); t[k]=(P[k]-h)@a
g=t[F].min(1)<.054; Fk=F[~g]; u,i=np.unique(Fk,return_inverse=True); np.savez('oy/govde4.npz',P=P[u],N=Nb[u],F=i.reshape(-1,3),uv=U[u]); print('gövde',len(F),'->',len(Fk))
dolu=ras(U,Fk,S)[0]
# --- eldivenin adaları
z=dict(np.load('eldiven.npz')); c_=z['V'][z['F']].mean(1); ic=(ic_(*c_.T)<.0012)&(loc(*c_.T)[1][0]<.070)&(loc(*c_.T)[1][0]>.045); z['F']=z['F'][~ic]; print('görünmeyen iç yüz',ic.sum()); at=xatlas.Atlas(); at.add_mesh(z['V'].astype('f4'),z['F'].astype('u4'),z['n'].astype('f4')); co=xatlas.ChartOptions(); co.max_iterations=4; co.max_cost=24.; co.normal_deviation_weight=.45; co.roundness_weight=.02; co.normal_seam_weight=.5; po=xatlas.PackOptions(); po.resolution=1024; po.padding=4; at.generate(co,po); print('ada',at.chart_count); vm,f,uv=at[0]; V,n,f=z['V'][vm],z['n'][vm],f.astype(int); uv=uv.astype(float)*[at.width,at.height]
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
nc,lb=connected_components(coo_matrix((np.ones(len(f)*2),(np.r_[f[:,0],f[:,1]],np.r_[f[:,1],f[:,2]])),shape=(len(V),)*2),directed=False)
e=lambda A,B: A[:,0]*B[:,1]-A[:,1]*B[:,0]; T=uv[f]; ta=np.abs(e(T[:,1]-T[:,0],T[:,2]-T[:,0])).sum()/2; wa=trimesh.Trimesh(V,f,process=False).area; uv=uv*np.sqrt(wa/ta)   # artık metre
fl=lb[f[:,0]]; ada=sorted(range(nc),key=lambda c:-(np.ptp(uv[lb==c],axis=0).prod())); T_(f'{nc} ada, alan {wa:.4f}')
def dene(yog):   # yog: piksel/metre (2048 düzeninde); yarım çözünürlük ızgarasında yerleştir
    H=S//2; boş=~N.binary_dilation(dolu[::2,::2]|dolu[1::2,::2]|dolu[::2,1::2]|dolu[1::2,1::2],iterations=3); boş[:3]=boş[-3:]=False; boş[:,:3]=boş[:,-3:]=False; o=np.zeros_like(uv)
    for c in ada:
        k=lb==c; q=uv[k]; en=None
        for d in range(4):
            r=q@np.array([[0,-1],[1,0]]) if d%2 else q.copy(); r=-r if d>1 else r; r=(r-r.min(0))*yog/2; w,h=np.ceil(r.max(0)).astype(int)+7
            if w>=H or h>=H: continue
            idx=np.full(len(V),-1); idx[k]=np.arange(k.sum()); m=ras((r+3)/max(w,h),idx[f[fl==c]],max(w,h))[0]; m=N.binary_dilation(np.pad(m,1),iterations=2)[1:-1,1:-1][:h,:w]; m=N.binary_closing(m,iterations=2)|m
            s=fftconvolve((~boş).astype('f4'),m[::-1,::-1].astype('f4'),mode='valid')<.5
            if s.any(): y,x=np.nonzero(s); j=(y+x*.3).argmin() if en is None else 0; en=(y[j],x[j],r,m,h,w); break
        if en is None: return None
        y,x,r,m,h,w=en; boş[y:y+h,x:x+w]&=~m; o[k]=(r+3+[x,y])*2/S
    return o
lo_,hi_=300.,2400.; iyi=None
for _ in range(7):
    m_=(lo_+hi_)/2; o=dene(m_)
    if o is None: hi_=m_
    else: lo_,iyi=m_,(m_,o)
yog,uv=iyi; T_(f'yoğunluk {yog:.0f} px/m'); np.savez('oy/eldiven_uv.npz',P=V,N=n,F=f,uv=uv)
