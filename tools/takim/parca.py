# bütün eşyaları oyun paketine çevirir: python parca.py h|y  -> oy/kayakci.bin (yarış) | oy/kayakci_yakin.bin (mağaza)
import sys,json,time; sys.path[:0]=['/tmp/k/oy','/tmp/k']; import numpy as np,trimesh,pymeshlab as ml; from scipy.spatial import cKDTree; from iskelet import *; import hafif,el
t0=time.time(); H=sys.argv[1]=='h'; hafif.YOL='/tmp/k/oy/_'+sys.argv[1]
nrm=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
import glb; yuk=glb.oku
KAF=np.array([.0065,1.751,.018]); BONE=AD+['SkiL','SkiR','PoleL','PoleR']; bi=BONE.index
def tm(p): return trimesh.Trimesh(p[0],p[3],vertex_normals=p[1],visual=trimesh.visual.TextureVisuals(uv=p[2]),process=False)
def az(p,n,uv,sinir=True):   # hafiflet
    if not H or len(p[3])<=n: return p
    if uv: m=hafif.sade(tm(p),n,.4); return np.asarray(m.vertices),np.asarray(m.vertex_normals),np.asarray(m.visual.uv),np.asarray(m.faces)
    Q,i=np.unique(np.round(p[0],6),axis=0,return_inverse=True); G=i.ravel()[p[3]]; G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]; ms=ml.MeshSet(); ms.add_mesh(ml.Mesh(vertex_matrix=Q.astype(float),face_matrix=G.astype(np.int32)))
    ms.meshing_decimation_quadric_edge_collapse(targetfacenum=n,qualitythr=.3,preservenormal=True,preserveboundary=sinir,boundaryweight=1. if sinir else .02,optimalplacement=True,planarquadric=True,planarweight=.001); ms.meshing_remove_unreferenced_vertices(); c=ms.current_mesh(); V,F=c.vertex_matrix(),c.face_matrix()
    # sert kenarda normal ayrılsın: yüz köşesi başına, yüz yönüne uyan ayrıntılı normaller
    fn=nrm(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])); d,j=cKDTree(p[0]).query(V,k=16); C=[];X=[]
    for a in range(3): v=F[:,a]; w=np.exp(-(d[v]/.004)**2)*np.clip((p[1][j[v]]*fn[:,None]).sum(-1)-.2,0,1); s=(p[1][j[v]]*w[...,None]).sum(1); X.append(np.where(np.linalg.norm(s,axis=1,keepdims=True)>1e-4,nrm(s),fn)); C.append(v)
    v=np.stack(C,1).ravel(); X=np.stack(X,1).reshape(-1,3); k,ii,inv=np.unique(np.c_[v,np.round(X*7)].astype(int),axis=0,return_index=True,return_inverse=True); return V[v[ii]],X[ii],np.zeros((len(ii),2)),inv.ravel().reshape(-1,3)
OUT=[]
def ekle(ad,p,bone=None,J_=None,W_=None):
    V,N_,U,F=p; n=len(V); ji=np.zeros((n,4),'u1'); w=np.zeros((n,4),'u1')
    if bone is not None: ji[:,0]=bi(bone); w[:,0]=255
    else:
        k=np.argsort(-W_,axis=1)[:,:4]; q=np.take_along_axis(W_,k,1); q=np.where(q<.02,0,q); q/=q.sum(1,keepdims=True); r=np.round(q*255).astype(int); r[:,0]+=255-r.sum(1); ji=k.astype('u1'); w=r.astype('u1')
    # üçgen sırası: köşe önbelleği için komşuluk sırası
    F=F[np.lexsort((F.max(1),F.min(1)))]; OUT.append((ad,V.astype(float),nrm(N_),U,F,ji,w))
s01=lambda x: (lambda q: q*q*(3-2*q))(np.clip(x,0,1))
def cerceve(sg):
    s='Left' if sg>0 else 'Right'; h=np.array(J[s+'Hand']); g=el.tutus(sg)+[0,.034,0]; y=-el.YON[sg]; a=nrm(np.array(J[s+'ForeArm'])-h); x=nrm(np.cross(y,a)); return h,g,np.stack([y,x,np.cross(y,x)],1)
h0,g0,M0=cerceve(1); h1,g1,M1=cerceve(-1); m=np.array([-1.,1,1]); M0m=M0*m[:,None]; M0m[:,1]*=1; M1f=M1.copy()
# aynada x ekseni ters döner: çerçeveleri aynı yönlü yap
M0m[:,1:]*=np.sign((M0m[:,1:]*M1f[:,1:]).sum(0)); SAG=(g0*m,M1f@M0m.T,g1); print('sağ el dönüşü',np.round(SAG[1],3).tolist(),'bilek farkı mm',np.round(((h0*m-SAG[0])@SAG[1].T+SAG[2]-h1)*1000,1))
# --- gövde
z=np.load('oy/govde4.npz'); p=(z['P'],z['N'],z['uv'],z['F']); p=az(p,11400,True); V=p[0]+[0,.034,0]; a=np.load('oy/agirlik.npz'); d,j=cKDTree(a['Q']).query(V,k=4); w=1/(d+2e-4); W=(a['W'][j]*w[...,None]).sum(1); W=np.c_[W/W.sum(1,keepdims=True),np.zeros((len(V),4))]
for sg,s in ((1,'Left'),(-1,'Right')):
    # yumruk bütünüyle ele, manşet yumuşak geçişle ön kola bağlı
    x=V[:,0]*sg; hb=np.array(J[s+'Hand']); fb=np.array(J[s+'ForeArm']); ax=nrm(hb-fb); t=((V-hb)@ax); kol=(x>.29)&(V[:,1]<1.10); h=s01((t+.030)/.060)*kol; tot=W[:,[bi(s+'Hand'),bi(s+'ForeArm')]].sum(1); W[kol]*=(1-h[kol])[:,None]; W[:,bi(s+'Hand')]+=h
    # paça bütünüyle kaval kemiğine
    b=(V[:,1]<.42)&(x>0); h=s01((.42-V[:,1])/.10)*b; W*=(1-h)[:,None]; W[:,bi(s+'Leg')]+=h
W[:,bi('Head')]*=0.; W/=W.sum(1,keepdims=True); ekle('govde',(V,p[1],p[2],p[3]),W_=W); print('gövde',len(p[3]),len(V))
# --- eldiven: sol el + aynası (aynı doku); avuç ele, konç ön kola
z=np.load('oy/eldiven_uv.npz'); q=az((z['P'],z['N'],z['uv'],z['F']),1000,True)
for sg,s in ((1,'Left'),(-1,'Right')):
    Vq,Nq=q[0].copy(),q[1].copy(); hb=np.array(J['LeftHand']); ax=nrm(hb*0+np.array(J['LeftForeArm'])-hb); t=(Vq+[0,.034,0]-hb)@ax; h=s01((t+.030)/.060); V=Vq+[0,.034,0]
    if sg<0: V=V*[-1,1,1]; Nq=Nq*[-1,1,1]; dz=SAG; V=(V-dz[0])@dz[1].T+dz[2]; Nq=Nq@dz[1].T
    W=np.zeros((len(V),len(BONE))); W[:,bi(s+'ForeArm')]=h; W[:,bi(s+'Hand')]=1-h; ekle('el_'+('0' if sg>0 else '1'),(V,Nq,q[2],q[3] if sg>0 else q[3][:,::-1]),W_=W)
print('eldiven',len(q[3]),len(q[0]))
# --- bot: alt kabuk ayağa, bilek kaval kemiğine
for ad,p in yuk('gd/bot.glb').items():
    n={'bt_k':3600,'bt_t':1700,'bt_s':500,'bt_b':240}[ad]
    for sg,s in ((1,'Left'),(-1,'Right')):
        F=p[3][p[0][p[3]].mean(1)[:,0]*sg>0]; u,i=np.unique(F,return_inverse=True); q=az((p[0][u],p[1][u],p[2][u],i.reshape(-1,3)),n//2,ad=='bt_k'); V=q[0]+[0,.034,0]; t=s01((V[:,1]-.105)/.075); W=np.zeros((len(V),len(BONE))); W[:,bi(s+'Leg')]=t; W[:,bi(s+'Foot')]=1-t; ekle(ad+('0' if sg>0 else '1'),(V,*q[1:]),W_=W)
# --- baş
BG=dict(h=3600,t=560,s2=700,l=360,s=420,gf=1200,gl=420,gh=160,buff=1700,bar=420,barm=260,c=1500,ear=460,earin=200,top=1300,core=500)
for ad,p in yuk('gd/bas_h.glb').items():
    if ad=='top_ponpon': continue   # ponpon oyunda tüylü küre olarak kurulur
    k=ad.split('_')[0]; tx=k in('h','s','buff','c','gl') or ad=='top_kristal'; q=az(p,900 if ad=='top_ponpon' else BG[k],tx) if ad!='top_kristal' else p; V=q[0]+KAF
    if ad=='buff': y=q[0][:,1]; t=s01((y+.205)/.085); W=np.zeros((len(V),len(BONE))); W[:,bi('Head')]=t; b=s01((y+.255)/.05); W[:,bi('Neck')]=(1-t)*b; W[:,bi('Spine2')]=(1-t)*(1-b); ekle(ad,(V,*q[1:]),W_=W)
    elif ad=='core': ekle(ad,(V,*q[1:]),W_=(lambda t:np.stack([t*(i==bi('Head'))+(1-t)*(i==bi('Neck')) for i in range(len(BONE))],1))(s01((q[0][:,1]+.10)/.06)))
    else: ekle(ad,(V,*q[1:]),bone='Head')
# --- kayak (kayak uzayı) ve baton (baton uzayı: tutuş merkezi 0, uç -y)
KG=dict(kt=560,ks=260,ke=200,kp=160,kg=1100,kc=500)
FTk=[((.1585,0,.0034),.9,'SkiL'),((-.1936,0,.0034),-1.0,'SkiR')]
for ad,p in yuk('gd/kayak.glb').items():
    k=ad.split('_')[0]
    for q_,((x,_,zz),yaw,b) in enumerate(FTk):
        sg=1-2*q_; F=p[3][p[0][p[3]].mean(1)[:,0]*sg>0]; u,i=np.unique(F,return_inverse=True); V,N_,U,F=p[0][u],p[1][u],p[2][u],i.reshape(-1,3)
        if k in KG:
            c,s=np.cos(yaw*D),np.sin(yaw*D); R=np.array([[c,0,-s],[0,1,0],[s,0,c]]).T; V=(V-[x,0,zz])@R; N_=N_@R; ekle(ad+str(q_),az((V,N_,U,F),KG[k],k=='kt',k not in('ks','ke')),bone=b)
        else:
            g=el.tutus(sg)+[0,.034,0]; Y=-el.YON[sg]; Z=nrm(np.cross([sg*1.,0,0],Y)*sg); X=np.cross(Y,Z); R=np.stack([X,Y,Z],1); V=(V-g)@R; N_=N_@R; y=V[:,1]; L=-y.min(); 
            # boy: tutuştan uca 1,02 m; tutma yeri ve sepet kendi boyunda kalır
            HED=1.02; kay=L-HED; V[:,1]=y+kay*s01((-.12-y)/.5) if k!='bs' else np.where(y<-.12,-.12+(y+.12)*(HED-.12)/(L-.12),y); q=az((V,N_,U,F),{'bs':320,'bg':420,'bk':260,'bm':40}[k],k=='bs'); ekle(ad+str(q_),q,bone='PoleL' if sg>0 else 'PoleR')
# --- paket
meta=[];buf=b''
for ad,V,N_,U,F,ji,w in OUT:
    n=len(V); assert n<65536; a,b=V.min(0),np.maximum(np.ptp(V,axis=0),1e-6); c,d=U.min(0),np.maximum(np.ptp(U,axis=0),1e-6); q=np.round((V-a)/b*65535).astype('<u2').tobytes()+np.round(np.clip(N_,-1,1)*32767).astype('<i2').tobytes()+np.round((U-c)/d*65535).astype('<u2').tobytes()
    tek=(w[:,0]==255).all() and (ji[:,0]==ji[0,0]).all()
    if not tek: q+=ji.tobytes()+w.tobytes()
    q+=F.astype('<u2').tobytes(); q+=b'\0'*(-len(q)%4); r=lambda x:[round(float(v),6) for v in x]
    meta.append(dict(n=ad,v=n,i=int(F.size),k=int(ji[0,0]) if tek else -1,a=r(a),b=r(b),c=r(c),d=r(d),o=len(buf))); buf+=q
H1=1 # el kemiği: +Z baton ucuna, +Y ön kol yönüne yakın
hq={}; grip=[]
for sg,s in ((1,'Left'),(-1,'Right')):
    Z=el.YON[sg]; ax=nrm(np.array(J[s+'Hand'])-np.array(J[s+'ForeArm'])); Y=nrm(ax-Z*(ax@Z)); X=np.cross(Y,Z); M=np.stack([X,Y,Z],1); g=M.T@(el.tutus(sg)+[0,.034,0]-np.array(J[s+'Hand'])); grip.append(g*[sg,1,1]); T=np.eye(4); T[:3,:3]=M; q=trimesh.transformations.quaternion_from_matrix(T); hq[s+'Hand']=[round(float(v),6) for v in (q[1],q[2],q[3],q[0])]
print('tutuş',np.round(grip,4)); sk=dict(ad=AD,par=[AD.index(PAR[k]) if PAR[k] else -1 for k in AD],yer=[[round(float(v),5) for v in J[k]] for k in AD],q=hq,grip=[round(float(v),4) for v in np.mean(grip,0)],ayak=.129,kafa=[round(float(v),5) for v in KAF-np.array(J['Head'])])
js=json.dumps(dict(iskelet=sk,parca=meta),separators=(',',':')).encode(); js+=b' '*(-len(js)%4); O='oy/kayakci'+('' if H else '_yakin')+'.bin'; open(O,'wb').write(np.array([len(js)],'<u4').tobytes()+js+buf); print(O,len(js)+len(buf),'üçgen',sum(len(o[4]) for o in OUT),round(time.time()-t0,1))
for o in OUT: print(o[0],len(o[4]),len(o[1]),end=' | ')
