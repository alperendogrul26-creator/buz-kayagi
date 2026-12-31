# ham modelin gövdesi + fotoğraf kumaşı -> oyun sayfaları (yeni atlas) ve paketler. python doku2.py <takim klasörü>
import sys; sys.path.insert(0,'/root/w/u'); import numpy as np, json, cv2, trimesh, xatlas, time, os
from PIL import Image
from scipy import ndimage as N
from scipy.spatial import cKDTree
import hafif; hafif.YOL='/tmp/hf2_'
t0=time.time(); T_=lambda *a: print(round(time.time()-t0,1),*a,flush=True)
OUT=sys.argv[1]; ESKI='/root/d/public/assets/takim/'; S=2048
nrm=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9); ss=lambda a,b,x: (lambda q: q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
def ras(uv,F,S):
    T=uv[F]*S; e1=T[:,1]-T[:,0]; e2=T[:,2]-T[:,0]; ar=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0])/2; k=np.ceil(ar*4+6).astype(int); id=np.repeat(np.arange(len(F)),k); r=np.random.default_rng(1).random((len(id),2)); w=r.sum(1)>1; r[w]=1-r[w]; b=np.c_[1-r.sum(1),r]
    ix=np.clip((T[id]*b[...,None]).sum(1).astype(int),0,S-1); tid=np.full((S,S),-1); tid[ix[:,1],ix[:,0]]=id; ok=tid>=0; yy,xx=np.nonzero(ok); t=tid[yy,xx]; c=np.c_[xx+.5,yy+.5]-T[t,0]; det=e1[t,0]*e2[t,1]-e1[t,1]*e2[t,0]; det=np.where(np.abs(det)<1e-9,1e-9,det)
    u=np.clip((c[:,0]*e2[t,1]-c[:,1]*e2[t,0])/det,-.4,1.4); v=np.clip((e1[t,0]*c[:,1]-e1[t,1]*c[:,0])/det,-.4,1.4); return yy,xx,t,np.c_[1-u-v,u,v]
def tan(P,F,uv):
    E1=P[F[:,1]]-P[F[:,0]]; E2=P[F[:,2]]-P[F[:,0]]; U1=uv[F[:,1]]-uv[F[:,0]]; U2=uv[F[:,2]]-uv[F[:,0]]; dt=U1[:,0]*U2[:,1]-U1[:,1]*U2[:,0]; dt=np.where(np.abs(dt)<1e-14,1e-14,dt); return (E1*U2[:,1:]-E2*U1[:,1:])/dt[:,None],(E2*U1[:,:1]-E1*U2[:,:1])/dt[:,None]
def cer(tid,N_,TB): tt=nrm(TB[0][tid]-N_*(TB[0][tid]*N_).sum(1,keepdims=True)); bb=np.cross(N_,tt); return tt,bb*np.sign((bb*TB[1][tid]).sum(1,keepdims=True))

M=np.load('g_ham.npz'); E=np.load('el3.npz')
at=xatlas.Atlas(); at.add_mesh(M['YV'].astype('f4'),M['YF'].astype('u4'),M['YN'].astype('f4')); at.add_mesh((E['P0']*1.7).astype('f4'),E['F'].astype('u4'),E['N0'].astype('f4'))
co=xatlas.ChartOptions(); co.max_iterations=4; co.max_cost=16.; co.normal_deviation_weight=.35; co.normal_seam_weight=.3; co.roundness_weight=.02; co.straightness_weight=3.; co.use_input_mesh_uvs=True
po=xatlas.PackOptions(); po.resolution=S; po.padding=12; po.bilinear=True; po.blockAlign=False; at.generate(co,po); T_('atlas',at.chart_count,at.width,at.height,at.utilization)
vm,F,U=at[0]; F=F.astype(int); U=U.astype(float); P,Nn=M['YV'][vm],M['YN'][vm]; evm,eF,eU=at[1]; eF=eF.astype(int); eU=eU.astype(float)
yy,xx,t,b=ras(U,F,S); lp=(P[F[t]]*b[...,None]).sum(1); ln=nrm((Nn[F[t]]*np.clip(b,0,1)[...,None]).sum(1)); tt,bb=cer(t,ln,tan(P,F,U))
MO=ss(.9825,.9855,lp[:,1]); PA=1-MO
Z=np.load('ham.npz'); hp,hn,ha=Z['P'],Z['N'],Z['A']; k=np.random.default_rng(1).permutation(len(hp))[:4500000]; kd=cKDTree(hp[k],balanced_tree=False,compact_nodes=False)
d,i=kd.query(lp,k=6,workers=-1); i=k[i]; w=np.exp(-(d/.0022)**2)*(((hn[i]*ln[:,None]).sum(-1)>.15)+1e-4)+1e-12; w/=w.sum(1,keepdims=True); wn=nrm((hn[i]*w[...,None]).sum(1)); ra=(ha[i]*w[...,None]).sum(1); print('hama uzaklık mm',(d[:,0]*1000).mean().round(2),np.percentile(d[:,0]*1000,95).round(1))
PPM=850; W_,H_=1100,1640; px=W_/2+lp[:,0]*PPM; py=H_-20-lp[:,1]*PPM
on=np.load('on_i.npy'); dz=np.where(on>=0,hp[on][...,2],-9.); dz=N.maximum_filter(dz,3); vis=(dz[np.clip(py,0,H_-1).astype(int),np.clip(px,0,W_-1).astype(int)]-lp[:,2]<.022)*ss(.02,.28,ln[:,2])
ft=cv2.imread('foto_hizali.png',-1); al=ft[...,3]>200; al=N.binary_erosion(al,iterations=4); J_=N.distance_transform_edt(~al,return_distances=False,return_indices=True); I=ft[...,:3][...,::-1].astype('f4')[J_[0],J_[1]]
def bolge(I):
    r,g,b_=I[...,0],I[...,1],I[...,2]; red=np.clip((r/np.maximum(np.maximum(g,b_),8)-1.6)/.8,0,1)*ss(45,80,r); wh=ss(105,150,I.min(-1)); return red*(1-wh),wh
R_,W1=bolge(I)
buy=lambda m,s: N.grey_opening(m,footprint=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(s,s)).astype(bool)); pan=buy(np.maximum(R_,W1),9); Rb=np.minimum(buy(R_,7),pan); Wb=np.minimum(W1,pan)   # yalnız büyük paneller (arkaya bunlar geçer)
L=I@np.array([.3,.59,.11],'f4'); L0=30*0+np.array([36,39,52])@np.array([.3,.59,.11]); LR=np.median(L[(R_>.9)]); LW=np.median(L[W1>.9]); print('parlaklık',L0,LR,LW)
ref=np.exp((1-R_-W1)*np.log(L0)+R_*np.log(LR)+W1*np.log(LW)); det=np.clip(L/ref,.3,2.2)
ince=det/np.maximum(N.gaussian_filter(det,5),.2)   # yalnız dokuma, dikiş
al2=lambda A: N.map_coordinates(A,[py-.5,px-.5],order=1,mode='nearest')
fr,fw,fd=al2(R_),al2(W1),al2(det); br,bw,bi_=al2(N.gaussian_filter(Rb,.8)),al2(N.gaussian_filter(Wb,.8)),al2(ince)
# arkadan çekilmiş resim (hiza_arka.py): sırtın kumaşı, dikişi ve panelleri
visb=vis*0; frb=fwb=fdb=vis*0
if os.path.exists('foto_arka_hizali.png'):
    fa=cv2.imread('foto_arka_hizali.png',-1); alb=N.binary_erosion(fa[...,3]>200,iterations=4); Jb=N.distance_transform_edt(~alb,return_distances=False,return_indices=True); Ib=fa[...,:3][...,::-1].astype('f4')[Jb[0],Jb[1]]
    Rb2,Wb2=bolge(Ib); Lb=Ib@np.array([.3,.59,.11],'f4'); kf=np.median(L[(R_<.05)&(W1<.05)&al]); kb=np.median(Lb[(Rb2<.05)&(Wb2<.05)&alb]); Lb=Lb*kf/kb; print('arka poz',kf,kb)
    detb=np.clip(Lb/np.exp((1-Rb2-Wb2)*np.log(L0)+Rb2*np.log(LR)+Wb2*np.log(LW)),.3,2.2); ai=np.load('arka_i.npy'); dzb=N.minimum_filter(np.where(ai>=0,hp[ai][...,2],9.),3); pxb=W_/2-lp[:,0]*PPM
    visb=(lp[:,2]-dzb[np.clip(py,0,H_-1).astype(int),np.clip(pxb,0,W_-1).astype(int)]<.022)*ss(.02,.28,-ln[:,2]); al2b=lambda A: N.map_coordinates(A,[py-.5,pxb-.5],order=1,mode='nearest'); frb,fwb,fdb=al2b(Rb2),al2b(Wb2),al2b(detb)
# ham renkten bölge (kapüşon içi gibi fotoğrafın görmediği yerler)
_rx,_rz=lp[:,0]-.0065,lp[:,2]-.018; _rr=np.hypot(_rx,_rz)+1e-6; hr=ss(.15,.45,-(ln[:,0]*_rx+ln[:,2]*_rz)/_rr)*ss(1.50,1.53,lp[:,1])*ss(.21,.17,_rr); yuk=ss(1.47,1.50,lp[:,1])*MO   # kapüşon içi: temiz astar (ham modelin lekeleri yerine)
yan=ss(.0,.05,np.abs(lp[:,0])-.03)
arr=br*(1-yuk)*yan+hr*yuk; arw=bw*(1-yuk)*yan
ax=np.abs(lp[:,0]); gov_=ss(.262,.250,ax+.30*np.clip(1.40-lp[:,1],-.2,0)*0-.16*np.clip(1.36-lp[:,1],0,.4)*0)*MO; sirt=ss(.05,-.25,ln[:,2])*MO*ss(1.485,1.46,lp[:,1]); sa_=((ax-.20)*.185-(lp[:,1]-1.45)*.40)/(.185**2+.40**2); kol_=ss(.20,.215,ax-.10*np.clip(1.32-lp[:,1],-.1,.4))
# sırt: yan panel (kırmızı) + beyaz biye, önden gelen kavisin aynısı; koldaki şerit fotoğraftan gelir
yb=lp[:,1]; kav=.158-.085*np.clip((yb-1.02)/.30,0,1)**1.7+.0*yb; ey_=ax-kav; pn=ss(-.0008,.0008,ey_)*ss(1.352,1.349,yb+.25*np.clip(ax-.10,0,1))*(1-kol_); bi=pn*ss(.0135,.0120,ey_); tr=sirt*(1-kol_)
ro=np.abs(yb-(1.405+.35*ax*ax)); roba=ss(.0042,.0030,ro)*(1-kol_)
arr=arr*(1-tr)+tr*np.maximum(pn*(1-bi),roba); arw=arw*(1-tr)+tr*bi
ro_=visb*(1-vis); frb=frb*(1-tr)+arr*tr; fwb=fwb*(1-tr)+arw*tr; r=vis*fr+ro_*frb+(1-vis-ro_)*arr; g=vis*fw+ro_*fwb+(1-vis-ro_)*arw
kq=np.nonzero(yuk>.01)[0]; ic=ss(.0,.25,-(ln[:,0]*_rx+ln[:,2]*_rz)/_rr)*ss(.205,.185,_rr); K_=cKDTree(lp[kq[::16]]); D_,j_=K_.query(lp[kq],k=40,workers=-1); w_=np.exp(-(D_/.010)**2)*(((ln[kq[::16]][j_]*ln[kq][:,None]).sum(-1)>-.1)+1e-3); hs=np.zeros(len(lp)); hs[kq]=ss(.38,.52,(ic[kq[::16]][j_]*w_).sum(1)/w_.sum(1)); on_f=ss(.05,.07,lp[:,2])*(np.abs(lp[:,0]-.0065)<.035); dis_f=np.maximum(on_f*vis,ro_*(1-hs)); rk=hs+(1-hs)*r*dis_f; r=r*(1-yuk)+yuk*rk; g=g*(1-yuk)
 # pantolon: fotoğraftaki kopuk parçalar yerine kalçadan paçaya kesintisiz yan şerit
sgn=np.sign(lp[:,0]); hy=np.arange(.26,.98,.02); mer=np.zeros((2,len(hy),2))
for q_,s_ in enumerate((-1,1)):
    for w_,h_ in enumerate(hy): k_=(np.abs(P[:,1]-h_)<.018)&(P[:,0]*s_>.0); c_=P[k_]; mer[q_,w_]=[(c_[:,0].min()+c_[:,0].max())/2,(c_[:,2].min()+c_[:,2].max())/2]
    mer[q_]=N.gaussian_filter1d(mer[q_],2,axis=0)
cx=np.where(sgn>0,np.interp(lp[:,1],hy,mer[1,:,0]),np.interp(lp[:,1],hy,mer[0,:,0])); cz=np.where(sgn>0,np.interp(lp[:,1],hy,mer[1,:,1]),np.interp(lp[:,1],hy,mer[0,:,1])); dz_=lp[:,2]-cz+.012; dis_=ss(.0,.02,(lp[:,0]-cx)*sgn)
yar=.017+.012*ss(.35,.95,lp[:,1]); se=dis_*ss(yar+.0008,yar-.0008,np.abs(dz_)); bk_=dis_*ss(.0012,.0,np.abs(np.abs(dz_)-yar-.004)-.0028)
inc=np.clip(fr-al2(R_*0+N.maximum_filter(Rb,9)),0,1)*vis; r=r*(1-PA)+PA*np.maximum(se,inc*(1-se)); g=g*(1-PA)+PA*bk_
r=np.clip(r,0,1); g=np.clip(g,0,1); r*=1-g
# ham yüzey çukurluğu: kıvrım dibi koyu, sırtı açık
def cuk(n,s):
    j=np.random.default_rng(s).choice(len(hp),n,replace=False); q=slice(None,None,3); K=cKDTree(hp[j]); D,q2=K.query(lp[q],k=32,workers=-1); v=hp[j][q2]-lp[q][:,None]; w=((hn[j][q2]*wn[q][:,None]).sum(-1)>-.2)*1.; R=np.sqrt((w*D*D).sum(1)/np.maximum(w.sum(1),1)); c=((v*wn[q][:,None]).sum(-1)*w).sum(1)/np.maximum(w.sum(1),1)/np.maximum(R,1e-4); o=np.zeros((S,S),'f4'); m=np.zeros((S,S),'f4'); o[yy[q],xx[q]]=c; m[yy[q],xx[q]]=1; o=N.gaussian_filter(o,1.6)/np.maximum(N.gaussian_filter(m,1.6),1e-3); return o[yy,xx]
C=[cuk(200000,1),cuk(50000,2)]; print([np.percentile(c,[5,50,95]).round(3) for c in C]); C=[c-np.median(c) for c in C]; cv=.55*C[0]/.12+.6*C[1]/.15; sh=np.where(cv>0,1/(1+.55*np.clip(cv,0,2)),1-.28*np.clip(cv,-1.5,0))
rg=np.random.default_rng(3); dok=N.gaussian_filter(rg.normal(size=(S,S)),.8); dok=(dok/dok.std())[yy,xx]
dk=lambda d,w=.0016: np.exp(-(d/w)**2)
dik=np.clip(tr*(dk(np.abs(ro-.0065))+dk(np.abs(ey_-.0145))*pn+dk(np.abs(ey_+.0015))*pn+dk(ax)*ss(1.40,1.39,yb)*.7)+PA*(1-vis)*(dk(np.abs(ln[:,2]))*0),0,1)
arka=1.12*sh*(1+.06*dok)*(1-.38*dik); on_=fd**.85*(1-.35*(1-np.clip(sh,.6,1.2))); onb=fdb**.85*(1-.35*(1-np.clip(sh,.6,1.2))); g_=vis*on_+ro_*onb+(1-vis-ro_)*arka
pur=np.clip(.84-.05*np.clip(cv,-1,1)-.06*g+.02*dok,.6,.95)
# eldiven: ham modelin eli (baton tutar hâli eldiven3.py), kumaşı fotoğraflardan; bütün hesap ham duruşta
ey,ex,et_,eb=ras(eU,eF,S); EP=E['P0'][evm]; EN=E['N0'][evm]; ep=(EP[eF[et_]]*eb[...,None]).sum(1); eln=nrm((EN[eF[et_]]*np.clip(eb,0,1)[...,None]).sum(1)); e1,b1=cer(et_,eln,tan(EP,eF,eU))
kel=np.nonzero((hp[:,0]>.24)&(hp[:,1]<1.12)&(hp[:,1]>.75))[0]; d_,i_=cKDTree(hp[kel]).query(ep,k=6,workers=-1); i_=kel[i_]; w_=np.exp(-(d_/.0016)**2)*(((hn[i_]*eln[:,None]).sum(-1)>.2)+1e-4)+1e-12; w_/=w_.sum(1,keepdims=True); ewn=nrm((hn[i_]*w_[...,None]).sum(1)); ewn=np.where(((ewn*eln).sum(1)>.2)[:,None],ewn,eln)
epx,epy=W_/2+ep[:,0]*PPM,H_-20-ep[:,1]*PPM; ipy,ipx=np.clip(epy,0,H_-1).astype(int),np.clip(epx,0,W_-1).astype(int); epb=W_/2-ep[:,0]*PPM; ipb=np.clip(epb,0,W_-1).astype(int)
ev1=(dz[ipy,ipx]-ep[:,2]<.010)*ss(.10,.38,eln[:,2]); ev2=(ep[:,2]-dzb[ipy,ipb]<.010)*ss(.10,.38,-eln[:,2]); ek_=lambda A,X: N.map_coordinates(A,[epy-.5,X-.5],order=1,mode='nearest')
Le1,Le2=ek_(L,epx),ek_(Lb,epb); er1,ew1,er2,ew2=ek_(R_,epx),ek_(W1,epx),ek_(Rb2,epb),ek_(Wb2,epb); k1,k2=np.median(Le1[(ev1>.8)&(er1+ew1<.05)]),np.median(Le2[(ev2>.8)&(er2+ew2<.05)]); print('eldiven deri',k1,k2)
fo=lambda Lx,rx,wx,k0: np.clip(Lx/np.exp((1-rx-wx)*np.log(k0)+rx*np.log(LR)+wx*np.log(LW)),.35,2.6)
def ecuk(n,s):
    j=kel[np.random.default_rng(s).choice(len(kel),n,replace=False)]; D,q2=cKDTree(hp[j]).query(ep,k=32,workers=-1); v=hp[j][q2]-ep[:,None]; w=((hn[j][q2]*ewn[:,None]).sum(-1)>-.2)*1.; R=np.sqrt((w*D*D).sum(1)/np.maximum(w.sum(1),1)); c=((v*ewn[:,None]).sum(-1)*w).sum(1)/np.maximum(w.sum(1),1)/np.maximum(R,1e-4); return c-np.median(c)
ec=.6*ecuk(60000,1)/.12+.6*ecuk(15000,2)/.15; esh=np.where(ec>0,1/(1+.8*np.clip(ec,0,2)),1-.30*np.clip(ec,-1.5,0)); eb1=ev1; eb2=ev2*(1-ev1); eb0=1-eb1-eb2
deri=N.gaussian_filter(rg.normal(size=(S,S)),1.1); deri=(deri/deri.std())[ey,ex]; esade=esh*(1+.07*deri)
est=eb1*fo(Le1,er1,ew1,k1)**.8*(.6+.4*esh)+eb2*fo(Le2,er2,ew2,k2)**.8*(.6+.4*esh)+eb0*esade
eD=np.array([.1,-1,.1])/np.sqrt(1.02); eB=np.array([1,0,.3]); eB=nrm(eB-eD*(eB@eD)); eAa=np.cross(eB,eD); eq=(ep-np.array([.375,1.02,.012]))@np.stack([eD,eB,eAa],1)   # el boyunca, el sırtına, enine
kal=lambda m: np.clip(m,0,1)
eA=kal(eb1*ew1+eb2*ew2)*ss(-.031,-.026,eq[:,0]); eR=kal(eb1*er1+eb2*er2)*(1-eA)*ss(-.031,-.026,eq[:,0])
epur=np.clip(.52+.10*eA+.10*np.clip(ec,-1,1)+.05*deri,.32,.8); ebl=np.stack([np.clip(est*127.5,18,255),epur*255,epur*0+127.5],-1)
esr=np.stack([eA*255,eR*255,eA*0+127.5],-1); esu=np.zeros((len(ey),2))
ok=np.zeros((S,S),bool); ok[yy,xx]=True; ok[ey,ex]=True; jd=N.distance_transform_edt(~ok,return_distances=False,return_indices=True)
def yaz(ad,v,ev,kayipsiz=False):
    o=np.zeros((S,S,3),'f4'); o[ey,ex]=ev; o[yy,xx]=v; o=o[jd[0],jd[1]]; im=Image.fromarray(np.clip(o+.5,0,255).astype('u1'))
    if kayipsiz: im.resize((1024,1024),Image.BILINEAR).save(OUT+'t/'+ad+'.webp',lossless=True); im.resize((512,512),Image.BILINEAR).save(OUT+'t1/'+ad+'.webp',lossless=True); return
    im.save(OUT+'t/'+ad+'.webp',quality=93,method=3); im.resize((S//2,S//2),Image.LANCZOS).save(OUT+'t1/'+ad+'.webp',quality=92,method=3)
wn=np.where(((wn*ln).sum(1)>.12)[:,None],wn,ln); ts=np.stack([(wn*tt).sum(1),(wn*bb).sum(1),(wn*ln).sum(1)],-1)
es=np.stack([(ewn*e1).sum(1),(ewn*b1).sum(1),(ewn*eln).sum(1)],-1)
yaz('g_n',ts*127.5+128,es*127.5+128); yaz('g_bolge',np.stack([MO,PA,MO*0],-1)*255,np.array([0,0,255.])[None].repeat(len(ey),0),True)
yaz('g_golge',np.stack([np.clip(g_*127.5,20,255),pur*255,pur*0+127.5],-1),ebl); yaz('g_serit',np.stack([r*255,g*255,r*0+127.5],-1),esr); T_('sayfalar')
# ağırlık: eski gövdeden
def paketOku(f,ad):
    B=open(ESKI+f,'rb').read(); n=int.from_bytes(B[:4],'little'); J=json.loads(B[4:4+n]); m=[m for m in J['parca'] if m['n']==ad][0]; o=4+n+m['o']; v=m['v']; q=lambda t,c,k,o_: np.frombuffer(B,t,c*k,o+o_).reshape(-1,k)
    return q('<u2',v,3,0)/65535*m['b']+m['a'], q('<i2',v,3,v*6)/32767., q('u1',v,4,v*16), q('u1',v,4,v*20)/255.
OP,ON,ji,jw=paketOku('kayakci_yakin.bin','govde'); WO=np.zeros((len(OP),32)); np.put_along_axis(WO,ji.astype(int),jw,1) if False else [np.add.at(WO,(np.arange(len(OP)),ji[:,c].astype(int)),jw[:,c]) for c in range(4)]
def agirlik(V,Nn,F):
    d,j=cKDTree(OP).query(V,k=8); w=(((ON[j]*Nn[:,None]).sum(-1)>-.1)+1e-3)/(d+4e-3)**2; W=(WO[j]*w[...,None]).sum(1); W/=W.sum(1,keepdims=True); A=trimesh.Trimesh(V,F,process=False).vertex_neighbors
    for _ in range(5): W=np.array([(W[i]*2+W[a].sum(0))/(2+len(a)) if len(a) else W[i] for i,a in enumerate(A)])
    return W/W.sum(1,keepdims=True)
WY=agirlik(M['YV'],M['YN'],M['YF'])[vm]; m=hafif.sade(trimesh.Trimesh(P,F,vertex_normals=Nn,visual=trimesh.visual.TextureVisuals(uv=U),process=False),11400,.4); LV=np.asarray(m.vertices); d_,j_=cKDTree(P).query(LV,k=3); w=1/(d_+1e-4); WL=(WY[j_]*w[...,None]).sum(1); WL/=WL.sum(1,keepdims=True)
G=dict(Y=(P,Nn,U,F,WY),L=(LV,np.asarray(m.vertex_normals),np.asarray(m.visual.uv),np.asarray(m.faces),WL)); T_('ağ',len(F),len(P),len(m.faces),len(LV)); el_vm,el_F,el_uv=evm,eF,eU
Em=hafif.sade(trimesh.Trimesh(E['P0'][evm],eF,vertex_normals=EN,visual=trimesh.visual.TextureVisuals(uv=eU),process=False),1300,.4)
def kodla(ad,V,Nn,U,F,W=None,kemik=None):
    n=len(V); assert n<65536,(ad,n); a,b=V.min(0),np.maximum(np.ptp(V,axis=0),1e-6); c,d=U.min(0),np.maximum(np.ptp(U,axis=0),1e-6)
    q=np.round((V-a)/b*65535).astype('<u2').tobytes()+np.round(np.clip(nrm(Nn),-1,1)*32767).astype('<i2').tobytes()+np.round((U-c)/d*65535).astype('<u2').tobytes()
    if kemik is None:
        Wf=W; k=np.argsort(-Wf,axis=1)[:,:4]; w=np.take_along_axis(Wf,k,1); w=np.where(w<.02,0,w); w/=w.sum(1,keepdims=True); r=np.round(w*255).astype(int); r[:,0]+=255-r.sum(1); q+=k.astype('u1').tobytes()+r.astype('u1').tobytes()
    F=F[np.lexsort((F.max(1),F.min(1)))]; q+=F.astype('<u2').tobytes(); q+=b'\0'*(-len(q)%4); r6=lambda x:[round(float(v),6) for v in x]
    return dict(n=ad,v=n,i=int(F.size),k=-1 if kemik is None else kemik,a=r6(a),b=r6(b),c=r6(c),d=r6(d)),q
def yuzNo(uv,F):
    T_=uv[F]*S; e1=T_[:,1]-T_[:,0]; e2=T_[:,2]-T_[:,0]; ar=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0])/2; kk=np.ceil(ar*4+6).astype(int); id=np.repeat(np.arange(len(F)),kk); r=np.random.default_rng(1).random((len(id),2)); w=r.sum(1)>1; r[w]=1-r[w]; b=np.c_[1-r.sum(1),r]; ix=np.clip((T_[id]*b[...,None]).sum(1).astype(int),0,S-1); tid=np.full((S,S),-1); tid[ix[:,1],ix[:,0]]=id; j=N.distance_transform_edt(tid<0,return_distances=False,return_indices=True); return tid[j[0],j[1]]
def elpaket(ad,h,Sk):
    sol=ad=='el_0'; Vp=E['P' if sol else 'PR'][evm]; Fp=eF if sol else eF[:,::-1]; Wt=E['W'][evm]; Np=np.asarray(trimesh.Trimesh(E['P' if sol else 'PR'],E['F'] if sol else E['F'][:,::-1],process=False).vertex_normals)[evm]; U_=eU
    if h=='L': d_,j_=cKDTree(np.c_[EP,eU*.3]).query(np.c_[np.asarray(Em.vertices),np.asarray(Em.visual.uv)*.3],k=1); Vp,Np,Wt,U_=Vp[j_],Np[j_],Wt[j_],np.asarray(Em.visual.uv); Fp=np.asarray(Em.faces); Fp=Fp if sol else Fp[:,::-1]
    W=np.zeros((len(Vp),len(Sk['ad']))); q='Left' if sol else 'Right'; W[:,Sk['ad'].index(q+'Hand')]=Wt; W[:,Sk['ad'].index(q+'ForeArm')]=1-Wt; return kodla(ad,Vp,Np,U_,Fp,W=W)
for dosya,h in (('kayakci.bin','L'),('kayakci_yakin.bin','Y')):
    B=open(ESKI+dosya,'rb').read(); n=int.from_bytes(B[:4],'little'); Jm=json.loads(B[4:4+n]); base=4+n; meta=[];buf=b''
    for m_ in Jm['parca']:
        ad=m_['n']; v=m_['v']; boy=v*16+(v*8 if m_['k']<0 else 0)+m_['i']*2; boy+=-boy%4; q=B[base+m_['o']:base+m_['o']+boy]
        if ad=='govde': V_,N_,U_,F_,W_=G[h]; m_,q=kodla('govde',V_,N_,U_,F_,W=W_)
        if ad in('el_0','el_1'): m_,q=elpaket(ad,h,Jm['iskelet']); print(ad,m_['v'],m_['i']//3)
        m_=dict(m_); m_['o']=len(buf); meta.append(m_); buf+=q
    js=json.dumps(dict(Jm,parca=meta),separators=(',',':')).encode(); js+=b' '*(-len(js)%4); open(OUT+dosya,'wb').write(np.array([len(js)],'<u4').tobytes()+js+buf); T_(dosya,len(js)+len(buf))
np.savez('atlas.npz',yy=yy,xx=xx,lp=lp.astype('f4'),ln=ln.astype('f4'),MO=MO.astype('f4'),ey=ey,ex=ex,eq=eq.astype('f4'),eA=eA.astype('f4'),eR=eR.astype('f4'),jd=jd.astype('i2'))
