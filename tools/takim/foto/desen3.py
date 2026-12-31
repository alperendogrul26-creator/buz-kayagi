# öbür desenleri eski gövde sayfasından yeni atlasa taşır: python desen2.py <takim klasörü>   (önce doku2.py)
import sys, numpy as np, json, trimesh, time
from PIL import Image
from scipy import ndimage as N
from scipy.spatial import cKDTree
from concurrent.futures import ThreadPoolExecutor
OUT=sys.argv[1]; ESKI='/root/d/public/assets/takim/'; S=2048; t0=time.time()
A=np.load('atlas.npz'); yy,xx,lp,ln,MO,ey,ex,eq,eA,eR,jd=[A[k] for k in ('yy','xx','lp','ln','MO','ey','ex','eq','eA','eR','jd')]
B=open(ESKI+'kayakci_yakin.bin','rb').read(); n=int.from_bytes(B[:4],'little'); J=json.loads(B[4:4+n]); m=[m for m in J['parca'] if m['n']=='govde'][0]; o=4+n+m['o']; v=m['v']
OP=np.frombuffer(B,'<u2',v*3,o).reshape(-1,3)/65535*m['b']+m['a']; OU=np.frombuffer(B,'<u2',v*2,o+v*12).reshape(-1,2)/65535*m['d']+m['c']; OF=np.frombuffer(B,'<u2',m['i'],o+v*24).reshape(-1,3).astype(int)
tm=trimesh.Trimesh(OP,OF,process=False); sp,fi=trimesh.sample.sample_surface(tm,2500000,seed=2); bc=trimesh.triangles.points_to_barycentric(tm.triangles[fi],sp); su=(OU[OF[fi]]*bc[...,None]).sum(1); sn=tm.face_normals[fi]
bo=np.array(Image.open(ESKI+'t/g_bolge.webp').convert('RGB')).astype('f4'); h=bo.shape[0]; cls=bo[np.clip((su[:,1]*h).astype(int),0,h-1),np.clip((su[:,0]*h).astype(int),0,h-1)].argmax(1)   # 0 mont 1 pantolon 2 eldiven
uv=np.zeros((len(lp),2))
for c,sec in ((0,MO>.5),(1,MO<=.5)):
    k=np.nonzero(cls==c)[0]; d,i=cKDTree(sp[k]).query(lp[sec],k=4,workers=-1); i=k[i]; w=((sn[i]*ln[sec][:,None]).sum(-1)>.0)*1.+1e-3; w=w/(d+1e-4)**2; j=w.argmax(1); uv[sec]=su[i[np.arange(len(j)),j]]; print(c,sec.sum(),np.percentile(d[:,0],[50,95,99]).round(4),round(time.time()-t0,1),flush=True)
# eldiven desenleri: koruma parçaları fotoğraftan (eA beyaz koruma, eR ayrıntı), desen el uzayında çizilir (eq: el boyunca, el sırtına, enine; metre)
sm=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1)); s_,h_,x_=eq.T; gr=np.random.default_rng(7)
def gur(f,t):  # yumuşak gürültü
    n=48; G=N.gaussian_filter(np.random.default_rng(t).normal(size=(n,)*3),1.0,mode='wrap'); G/=G.std(); return N.map_coordinates(G,[(eq[:,i]/f)%n for i in range(3)],order=1,mode='wrap')
parmak=sm(.108,.112,s_); bilek=sm(.021,.017,s_)
def hucre(b):
    u,v=s_/b,x_/b; r=[(u,v),(u-.5,v-.866)]; D=[]; 
    for a_,c_ in r: D.append(np.hypot(a_-np.round(a_),c_-1.732*np.round(c_/1.732)))
    return sm(.10,.04,np.abs(D[0]-D[1]))
def catlak(b):
    P=np.random.default_rng(5).random((900,3))*[.28,.16,.22]+[-.05,-.09,-.12]; d,_=cKDTree(P).query(eq,k=2); return sm(b,b*.35,d[:,1]-d[:,0])
def eldivenDesen(ad):
    z=eA*0
    if ad=='g_zikzak': return np.maximum(bilek*(1-eR),eA),eR
    if ad=='g_blok': r=np.maximum(parmak*(1-eA),0); return r,eA*.0+eR*(1-r)
    if ad=='g_capraz': return np.maximum(eA,eR),z
    if ad=='g_topo': k=gur(.011,3)*2.2; return np.maximum(sm(.16,.08,np.abs(k-np.round(k)))*(1-eA),eA),z
    if ad=='g_kamuflaj': a,b=gur(.0075,1),gur(.0075,2); g=sm(.55,.62,b); return sm(.1,.17,a)*(1-g),g
    if ad=='g_hucre': return np.maximum(hucre(.0085)*(1-eA),eR),z
    if ad=='g_buz': g=catlak(.0022); return parmak*(1-g),g
    return z,z
def bir(ad):
    I=np.array(Image.open(ESKI+'t/'+ad+'.webp').convert('RGB').resize((S,S),Image.BILINEAR)).astype('f4'); al=lambda u: np.stack([N.map_coordinates(I[...,c],[u[:,1]*S-.5,u[:,0]*S-.5],order=1,mode='nearest') for c in range(3)],-1)
    o=np.zeros((S,S,3),'f4'); r_,g_=eldivenDesen(ad); o[ey,ex]=np.stack([r_*255,g_*255,r_*0+127.5],-1); o[yy,xx]=al(uv); o=o[jd[0],jd[1]]; im=Image.fromarray(np.clip(o+.5,0,255).astype('u1')); im.save(OUT+'t/'+ad+'.webp',quality=93,method=3); im.resize((S//2,S//2),Image.LANCZOS).save(OUT+'t1/'+ad+'.webp',quality=92,method=3); return ad
with ThreadPoolExecutor(4) as ex_: print(list(ex_.map(bir,['g_'+a for a in 'duz blok capraz zikzak topo kamuflaj hucre buz'.split()])),round(time.time()-t0,1))
