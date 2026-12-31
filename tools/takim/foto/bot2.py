# gerçek bot modeli (TRELLIS çıktısı) -> oyunun bot parçası, 8 desen sayfası, kabartma ve yüzey sayfası, paketler
# python bot2.py <bot.glb> <takim klasörü>     (doku2.py'den SONRA: o paketleri eski bottan yeniden yazar)
import sys; sys.path.insert(0,'/root/w/u'); import numpy as np, json, trimesh, xatlas, pymeshlab as ml, time
from PIL import Image
from scipy import ndimage as N
from scipy.spatial import cKDTree
import hafif; hafif.YOL='/tmp/hfb_'
t0=time.time(); T_=lambda *a: print(round(time.time()-t0,1),*a,flush=True)
GLB,OUT=sys.argv[1],sys.argv[2]; ESKI='/root/d/public/assets/takim/'; S=1024
nrm=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9); ss=lambda a,b,x: (lambda q: q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
def ras(uv,F,S):
    T=uv[F]*S; e1=T[:,1]-T[:,0]; e2=T[:,2]-T[:,0]; ar=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0])/2; k=np.ceil(ar*4+6).astype(int); id=np.repeat(np.arange(len(F)),k); r=np.random.default_rng(1).random((len(id),2)); fl=r.sum(1)>1; r[fl]=1-r[fl]; b=np.c_[1-r.sum(1),r]
    ix=np.clip((T[id]*b[...,None]).sum(1).astype(int),0,S-1); tid=np.full((S,S),-1); tid[ix[:,1],ix[:,0]]=id; ok=tid>=0; yy,xx=np.nonzero(ok); t=tid[yy,xx]; c=np.c_[xx+.5,yy+.5]-T[t,0]; det=e1[t,0]*e2[t,1]-e1[t,1]*e2[t,0]; det=np.where(np.abs(det)<1e-12,1e-12,det)
    u=np.clip((c[:,0]*e2[t,1]-c[:,1]*e2[t,0])/det,-.4,1.4); v=np.clip((e1[t,0]*c[:,1]-e1[t,1]*c[:,0])/det,-.4,1.4); return yy,xx,t,np.c_[1-u-v,u,v]
def tan(P,F,uv):
    E1=P[F[:,1]]-P[F[:,0]]; E2=P[F[:,2]]-P[F[:,0]]; U1=uv[F[:,1]]-uv[F[:,0]]; U2=uv[F[:,2]]-uv[F[:,0]]; dt=U1[:,0]*U2[:,1]-U1[:,1]*U2[:,0]; dt=np.where(np.abs(dt)<1e-14,1e-14,dt); return (E1*U2[:,1:]-E2*U1[:,1:])/dt[:,None],(E2*U1[:,:1]-E1*U2[:,:1])/dt[:,None]
def cer(tid,N_,TB): tt=nrm(TB[0][tid]-N_*(TB[0][tid]*N_).sum(1,keepdims=True)); bb=np.cross(N_,tt); return tt,bb*np.sign((bb*TB[1][tid]).sum(1,keepdims=True))
def paket(f):
    B=open(f,'rb').read(); n=int.from_bytes(B[:4],'little'); return B,n,json.loads(B[4:4+n])
def oku(pk,ad):
    B,n,J=pk; m=[m for m in J['parca'] if m['n']==ad][0]; o=4+n+m['o']; v=m['v']; q=lambda t,c,k,o_: np.frombuffer(B,t,c*k,o+o_).reshape(-1,k)
    return dict(P=q('<u2',v,3,0)/65535*m['b']+m['a'],U=q('<u2',v,2,v*12)/65535*m['d']+m['c'],ji=q('u1',v,4,v*16).astype(int),jw=q('u1',v,4,v*20)/255.,F=q('<u2',m['i']//3,3,v*24).astype(int))
EP=paket(ESKI+'kayakci_yakin.bin'); E0,E1=oku(EP,'bt_k0'),oku(EP,'bt_k1')
# 1) ham model: yön (burun +z), ölçü (taban 30 cm), sol ayağın yerine
g=list(trimesh.load(GLB,force='scene').geometry.values())[0]; V=np.asarray(g.vertices); s=.30/np.ptp(V[:,0]); Q=np.c_[-V[:,2],V[:,1],V[:,0]]*s; Q-=[Q[:,0].mean()*0+(Q[:,0].min()+Q[:,0].max())/2,Q[:,1].min(),Q[:,2].min()]
def yerles(Q):
    Q=Q*[.118/.137,.86,1.]+[.1595,.03,-.146]; t=ss(.13,.24,Q[:,1])[:,None]; z2=-.054+(Q[:,2]+.034)*.80; Q=Q.copy(); Q[:,2:]=Q[:,2:]*(1-t)+z2[:,None]*t; return Q   # konç paçanın içine sığsın
HV=yerles(Q); H=trimesh.Trimesh(HV,g.faces,process=False); hp,hf=trimesh.sample.sample_surface(H,1500000,seed=1); bc=trimesh.triangles.points_to_barycentric(H.triangles[hf],hp); hn=nrm((np.asarray(H.vertex_normals)[g.faces[hf]]*bc[...,None]).sum(1)); hn=np.where(((hn*H.face_normals[hf]).sum(1)>.2)[:,None],hn,H.face_normals[hf])
uv=(np.asarray(g.visual.uv)[g.faces[hf]]*bc[...,None]).sum(1); TX=np.array(g.visual.material.baseColorTexture.convert('RGB')).astype('f4'); th,tw=TX.shape[:2]; ha=TX[np.clip(((1-uv[:,1])*th).astype(int),0,th-1),np.clip((uv[:,0]*tw).astype(int),0,tw-1)]
# 2) temiz kabuk: sarma + sadeleştirme
d=np.linalg.norm(np.ptp(HV,axis=0)); ms=ml.MeshSet(); ms.add_mesh(ml.Mesh(vertex_matrix=HV.astype('f8'),face_matrix=np.asarray(g.faces).astype(np.int32))); ms.generate_alpha_wrap(alpha=ml.PercentageValue(.004/d*100),offset=ml.PercentageValue(.0006/d*100)); T_('sarma',ms.current_mesh().face_number())
ms.meshing_decimation_quadric_edge_collapse(targetfacenum=14000,qualitythr=.4,preservenormal=True,optimalplacement=True,planarquadric=True,planarweight=.002); ms.meshing_remove_unreferenced_vertices(); c=ms.current_mesh(); YV,YF=c.vertex_matrix().copy(),c.face_matrix().copy().astype(int); YN=np.asarray(trimesh.Trimesh(YV,YF,process=False).vertex_normals)
at=xatlas.Atlas(); at.add_mesh(YV.astype('f4'),YF.astype('u4'),YN.astype('f4')); co=xatlas.ChartOptions(); co.max_iterations=4; co.max_cost=8.; po=xatlas.PackOptions(); po.resolution=S; po.padding=5; po.bilinear=True; po.blockAlign=False; at.generate(co,po); vm,F,U=at[0]; F=F.astype(int); U=U.astype(float); P,Nn=YV[vm],YN[vm]; T_('atlas',at.chart_count,at.utilization,len(F),len(P))
# 3) pişirme: renk ve kabartma ham modelden
yy,xx,t,b=ras(U,F,S); lp=(P[F[t]]*b[...,None]).sum(1); ln=nrm((Nn[F[t]]*np.clip(b,0,1)[...,None]).sum(1)); tt,bb=cer(t,ln,tan(P,F,U))
kd=cKDTree(hp); dd,i=kd.query(lp,k=5,workers=-1); w=np.exp(-(dd/.0012)**2)*(((hn[i]*ln[:,None]).sum(-1)>.1)+1e-4)+1e-12; w/=w.sum(1,keepdims=True); wn=nrm((hn[i]*w[...,None]).sum(1)); ra=(ha[i]*w[...,None]).sum(1); wn=np.where(((wn*ln).sum(1)>.1)[:,None],wn,ln); T_('pişirme',np.percentile(dd[:,0],[50,99]).round(4))
r_,g_,b_=ra[:,0],ra[:,1],ra[:,2]; L=ra@np.array([.3,.59,.11]); mx=ra.max(1); mn=ra.min(1)
kir=np.clip((r_/np.maximum(np.maximum(g_,b_),6)-1.5)/.7,0,1)*ss(28,50,r_); tok=ss(95,135,mn)*(1-kir); y=lp[:,1]; ust=y.max()
taban=ss(.050,.044,y); ic=ss(.262,.270,y)*(1-tok)*(1-kir)     # taban lastiği, iç çorap ve üst bant: hep koyu
Ls,Lk,Lt=[np.median(L[m_]) for m_ in ((kir<.05)&(tok<.05)&(taban<.5)&(ic<.5),kir>.9,tok>.9)]; print('parlaklık',Ls,Lk,Lt)
par=np.clip((L+10)/(np.exp((1-kir-tok)*np.log(Ls)+kir*np.log(Lk)+tok*np.log(Lt))+10),.25,2.4)**.75; par=par*(1-.62*np.maximum(taban,ic)); par=np.where(tok>.5,np.clip(par,.55,1.5),par)
ok=np.zeros((S,S),bool); ok[yy,xx]=True; jd=N.distance_transform_edt(~ok,return_distances=False,return_indices=True)
def yaz(ad,v,q=92):
    o=np.zeros((S,S,3),'f4'); o[yy,xx]=v; o=o[jd[0],jd[1]]; im=Image.fromarray(np.clip(o+.5,0,255).astype('u1')); im.save(OUT+'t/'+ad+'.webp',quality=q,method=4); im.resize((S//2,S//2),Image.LANCZOS).save(OUT+'t1/'+ad+'.webp',quality=q,method=4)
ts=np.stack([(wn*tt).sum(1),(wn*bb).sum(1),(wn*ln).sum(1)],-1); yaz('tn',ts*127.5+128,94)
puruz=.40+.45*np.maximum(taban,ic)+.03*np.clip(par-1,-1,1); yaz('tr',np.stack([tok*255,np.clip(puruz,0,1)*255,tok*0],-1))
# 4) desenler: düz ve iki renk doğrudan; öbürleri eski botun sayfasından, yüzeydeki en yakın noktayla
em=trimesh.Trimesh(E0['P'],E0['F'],process=False); sp,fi=trimesh.sample.sample_surface(em,600000,seed=2); eb=trimesh.triangles.points_to_barycentric(em.triangles[fi],sp); su=(E0['U'][E0['F'][fi]]*eb[...,None]).sum(1); _,j=cKDTree(sp).query(lp,workers=-1); eu=su[j]
B_=np.clip(par*127.5,8,255)
for ad in 'duz ikirenk alev buz hucre kamuflaj serit topo'.split():
    if ad=='duz': r=kir*0
    elif ad=='ikirenk': r=kir
    else:
        I=np.array(Image.open(ESKI+'t/tm_'+ad+'.webp').convert('RGB')).astype('f4'); h_=I.shape[0]; al=lambda c: N.map_coordinates(I[...,c],[eu[:,1]*h_-.5,eu[:,0]*h_-.5],order=1,mode='nearest'); r=al(0)/255; go=al(1)/255
    gg=tok if ad in('duz','ikirenk') else np.maximum(tok,go*(1-tok)); r=r*(1-tok)*(1-np.maximum(taban,ic)); yaz('tm_'+ad,np.stack([r*255,gg*255,B_],-1))
T_('sayfalar')
# 5) ağırlık eski bottan; yarış için az üçgenli hâl; sağ ayak ayna
def agirlik(V,E):
    d_,j=cKDTree(E['P']).query(V,k=4); w=1/(d_+2e-3)**2; W=np.zeros((len(V),32)); 
    for c in range(4):
        for q in range(4): np.add.at(W,(np.arange(len(V)),E['ji'][j[:,c],q]),E['jw'][j[:,c],q]*w[:,c])
    return W/W.sum(1,keepdims=True)
m=hafif.sade(trimesh.Trimesh(P,F,vertex_normals=Nn,visual=trimesh.visual.TextureVisuals(uv=U),process=False),2600,.4); LV,LN,LU,LF=np.asarray(m.vertices),np.asarray(m.vertex_normals),np.asarray(m.visual.uv),np.asarray(m.faces); T_('ağ',len(F),len(P),len(LF),len(LV))
def ayna(V,Nn,F): return V*[-1,1,1]+[.1595-.1945,0,0],Nn*[-1,1,1],F[:,::-1]
def kodla(ad,V,Nn,U,F,W):
    n=len(V); assert n<65536; a,b=V.min(0),np.maximum(np.ptp(V,axis=0),1e-6); c,d=U.min(0),np.maximum(np.ptp(U,axis=0),1e-6)
    q=np.round((V-a)/b*65535).astype('<u2').tobytes()+np.round(np.clip(nrm(Nn),-1,1)*32767).astype('<i2').tobytes()+np.round((U-c)/d*65535).astype('<u2').tobytes()
    k=np.argsort(-W,axis=1)[:,:4]; w=np.take_along_axis(W,k,1); w=np.where(w<.02,0,w); w/=w.sum(1,keepdims=True); r=np.round(w*255).astype(int); r[:,0]+=255-r.sum(1); q+=k.astype('u1').tobytes()+r.astype('u1').tobytes()
    F=F[np.lexsort((F.max(1),F.min(1)))]; q+=F.astype('<u2').tobytes(); q+=b'\0'*(-len(q)%4); r6=lambda x:[round(float(v),6) for v in x]
    return dict(n=ad,v=n,i=int(F.size),k=-1,a=r6(a),b=r6(b),c=r6(c),d=r6(d)),q
for dosya,(V_,N_,U_,F_) in (('kayakci.bin',(LV,LN,LU,LF)),('kayakci_yakin.bin',(P,Nn,U,F))):
    B,n,Jm=paket(OUT+dosya); base=4+n; meta=[]; buf=b''; V1,N1,F1=ayna(V_,N_,F_)
    for m_ in Jm['parca']:
        ad=m_['n']; v=m_['v']; boy=v*16+(v*8 if m_['k']<0 else 0)+m_['i']*2; boy+=-boy%4; q=B[base+m_['o']:base+m_['o']+boy]
        if ad[:4] in('bt_t','bt_s','bt_b'): continue
        if ad=='bt_k0': m_,q=kodla(ad,V_,N_,U_,F_,agirlik(V_,E0))
        if ad=='bt_k1': m_,q=kodla(ad,V1,N1,U_,F1,agirlik(V1,E1))
        m_=dict(m_); m_['o']=len(buf); meta.append(m_); buf+=q
    js=json.dumps(dict(Jm,parca=meta),separators=(',',':')).encode(); js+=b' '*(-len(js)%4); open(OUT+dosya,'wb').write(np.array([len(js)],'<u4').tobytes()+js+buf); T_(dosya,len(js)+len(buf))
