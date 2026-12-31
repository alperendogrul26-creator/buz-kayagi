# gerçek kask modeli (kutup.npz) -> h_yaris, t_yaris (toka, kenar), s_yaris, gl/gf/gh_klasik, hn_/hr_yaris, yeni hm_* sayfaları, cam ışığı 'cl'
# python kask3.py <takim klasörü>
import sys; sys.path.insert(0,'/root/w/u'); sys.path.insert(0,'/root/w/k'); import numpy as np,json,trimesh,cv2,time
from PIL import Image; from scipy import ndimage as N; from maske import R,I,W,H,ALT,UK,AK,k as KX,ss; from kutup import paket,nrm
import hafif; hafif.YOL='/tmp/hfk_'
OUT=sys.argv[1]; ESKI='/root/d/public/assets/takim/'; q=np.load('/root/w/k/kutup.npz'); C,K=q['C'],float(q['K']); t0=time.time(); T_=lambda *a: print(round(time.time()-t0,1),*a,flush=True)
vv,uu=np.mgrid[0:H,0:W]; TH=(vv[:,0]+.5)/H/K; bos=R<=0
def duz(A,w,s):  # kutba göre eşit genişlikte yumuşatma, ağırlıklı
    B=A*w; D=w.astype(float)
    def g(X):
        Y=np.empty_like(X,dtype=float)
        for i in range(H): Y[i]=N.gaussian_filter1d(X[i],min(s/max(np.sin(TH[i]),.02),400),mode='wrap')
        return N.gaussian_filter1d(Y,s,axis=0,mode='nearest')
    d=g(D); return g(B)/np.maximum(d,1e-6),d
Ig=N.gaussian_filter(I,(1,1,0)); mx,mn=Ig.max(-1),Ig.min(-1); cam=((mx>60)&(mx-mn>45))
yer=(uu>470*KX)&(uu<863*KX)&(vv>310*KX)&(vv<490*KX); cc=cam&yer; cc=cv2.morphologyEx(cc.astype('u1'),cv2.MORPH_CLOSE,np.ones((61,61),'u1')); n,l=cv2.connectedComponents(cc); cc=l==np.argmax([0]+[(l==i).sum() for i in range(1,n)])
# camın koyu yansıma şeritlerini de içine al: her satırda dış sınırlar arası, burun çentiği hariç
top=np.full(W,9999); bot=np.zeros(W); xs=np.nonzero(cc.any(0))[0]
for x in xs: y=np.nonzero(cc[:,x])[0]; top[x],bot[x]=y[0],y[-1]
x0,x1=xs[0],xs[-1]; X=np.arange(x0,x1+1); tp=N.median_filter(top[X].astype(float),41); bt=N.median_filter(bot[X].astype(float),15); LM=np.zeros((H,W),bool)
for x,a,b in zip(X,tp,bt): LM[int(a):int(b)+1,x]=True
sd=lambda M: N.distance_transform_edt(M)-N.distance_transform_edt(~M); LS=N.gaussian_filter(sd(LM),9); print('cam',x0/W,x1/W,tp.min()/H,bt.max()/H)
CER=13.  # çerçeve payı (piksel)
bant=np.minimum(vv-UK[None],AK[None]-vv); xk=np.minimum(uu,W-1-uu)
kayis_ham=(bant>-9)&(xk>180*KX)&(xk<492*KX)|((xk>180*KX)&(xk<256*KX)&(vv>370*KX)&(vv<466*KX)); goz=LS>-26
goz|=(uu>480*KX)&(uu<853*KX)&(vv>420*KX)&(vv<505*KX)&(LS>-60)
w=(~bos)&~goz&~kayis_ham
ince,_=duz(R,(~bos)*1.,1.1); A=np.where(w,R,0.); W0=w*1.
kaba,d=duz(R,W0,4.5); f,_=duz(R,W0,60); e=np.where((d>.25)&~kayis_ham&~goz,kaba,f)
for s in (40,25,14,9,6,6,6): g,_=duz(e,np.ones((H,W)),s); e=np.where(kayis_ham|goz|(d<=.25),g,e)
TAB,_=duz(e,np.ones((H,W)),2.); g,_=duz(np.where(vv<ALT[None]-6,e,0),(vv<ALT[None]-6)*1.,16); m_=ss(8,40,ALT[None]-vv); TAB=TAB*(1-m_)+g*m_; T_('taban')
def konum(R_,u,v):   # u,v piksel (kesirli) -> konum
    r=N.map_coordinates(np.c_[R_,R_[:,:2]],[np.clip(v-.5,0,H-1),np.mod(u-.5,W)],order=1,mode='nearest'); th=v/H/K; ph=(u/W-.5)*2*np.pi; return C+r[...,None]*np.stack([np.sin(th)*np.sin(ph),np.cos(th),np.sin(th)*np.cos(ph)],-1)
def normal(R_,u,v,h=3.):
    v=np.maximum(v,h+1); du=h/np.maximum(np.sin(v/H/K),.05); a=konum(R_,u+du,v)-konum(R_,u-du,v); b=konum(R_,u,v+h)-konum(R_,u,v-h); return nrm(np.cross(b,a)),nrm(a),nrm(b)
o_=lambda R_,u,v: normal(R_,u,v)
n0,_,_=normal(TAB,np.array([W/2.]),np.array([100.])); YON=np.sign(n0[0]@np.array([0,1,0])); print('yön',YON)
def kes(V,G,d):
    V=list(V); d=list(d); out=[]; E={}
    def ar(a,b):
        q=(min(a,b),max(a,b))
        if q not in E: t=d[a]/(d[a]-d[b]); V.append(np.asarray(V[a])*(1-t)+np.asarray(V[b])*t); d.append(0.); E[q]=len(V)-1
        return E[q]
    for f in G:
        s=[d[i]>=0 for i in f]; c=sum(s)
        if c==3: out.append(list(f))
        elif c:
            i=s.index(c==1); a,b,e=f[i],f[(i+1)%3],f[(i+2)%3]; p,r=ar(a,b),ar(a,e); out+=[[a,p,r]] if c==1 else [[p,b,e],[p,e,r]]
    return np.array(V),np.array(out)
def yama(F_,adim,R_,ek=0.,etek=0.,uv=None,al=(0,W,0,H),kesim=True):   # F_: kalan yerde artı olan alan
    us=np.linspace(al[0],al[1],max(3,int((al[1]-al[0])/adim)+1)); vs=np.linspace(max(al[2],.6),al[3],max(3,int((al[3]-al[2])/adim)+1)); g=np.stack(np.meshgrid(us,vs),-1).reshape(-1,2); nx=len(us); a=(np.arange(len(vs)-1)[:,None]*nx+np.arange(nx-1)).ravel(); G=np.r_[np.c_[a,a+nx,a+1],np.c_[a+1,a+nx,a+nx+1]]
    f=lambda q: N.map_coordinates(F_,[np.clip(q[:,1]-.5,0,H-1),np.clip(q[:,0]-.5,0,W-1)],order=1,mode='nearest'); d=f(g); d=np.where(np.abs(d)<.05,.05,d); Q,G=kes(g,G,d); k_=np.unique(G,return_inverse=True); Q=Q[k_[0]]; G=k_[1].reshape(-1,3)
    P=konum(R_,Q[:,0],Q[:,1]); nn,_,_=normal(R_,Q[:,0],Q[:,1]); nn=nn*YON; P=P+nn*(ek if np.isscalar(ek) else N.map_coordinates(ek,[Q[:,1]-.5,Q[:,0]-.5],order=1,mode='nearest')[:,None]); fn=np.cross(P[G[:,1]]-P[G[:,0]],P[G[:,2]]-P[G[:,0]]); ters=(fn*nn[G[:,0]]).sum(1).sum()<0; G=G[:,::-1] if ters else G
    if etek:   # kenarları içeri kıvır (kalınlık)
        e=np.sort(np.vstack([G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]]),1); ko,sy=np.unique(e,axis=0,return_counts=True); S=set(map(tuple,ko[sy==1])); es=[(x,y) for t in G for x,y in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0])) if (min(x,y),max(x,y)) in S and not (al[1]-al[0]>=W and (min(Q[x,0],Q[y,0])<.01 and max(Q[x,0],Q[y,0])<.01 or min(Q[x,0],Q[y,0])>W-.01)) and min(Q[x,1],Q[y,1])>2]
        if es:
            es=np.array(es); kk=np.unique(es); ix={a:i for i,a in enumerate(kk)}; n0=len(P); ort=nrm(C-P[kk]); a0=P[kk]; a1=a0+ort*etek; tb=np.zeros((len(kk),3)); cn=np.zeros(len(kk))
            fnk=np.cross(P[es[:,1]]-P[es[:,0]],-nn[es[:,0]]); fnk=nrm(fnk)
            for (x,y),fk in zip(es,fnk): tb[ix[x]]+=fk; tb[ix[y]]+=fk
            tb=-nrm(tb); m=len(kk); P=np.vstack([P,a0,a1]); nn=np.vstack([nn,tb,tb]); Q=np.vstack([Q,Q[kk],Q[kk]]); add=[]
            for x,y in es: i,j=n0+ix[x],n0+ix[y]; add+=[[j,i,i+m],[j,i+m,j+m]]
            G=np.vstack([G,add])
    U=np.c_[Q[:,0]/W,Q[:,1]/H] if uv is None else uv(Q); return P,nn,U,G
sade=lambda p,n: p if len(p[3])<=n else (lambda m:(np.asarray(m.vertices),nrm(np.asarray(m.vertex_normals)),np.asarray(m.visual.uv),np.asarray(m.faces)))(hafif.sade(trimesh.Trimesh(p[0],p[3],vertex_normals=p[1],visual=trimesh.visual.TextureVisuals(uv=p[2]),process=False),n,.4))
topla=lambda L: (np.vstack([p[0] for p in L]),np.vstack([p[1] for p in L]),np.vstack([p[2] for p in L]),np.vstack([p[3]+sum(len(x[0]) for x in L[:i]) for i,p in enumerate(L)]))
# --- parçalar ---
acik=np.where(bos&(vv>300),1,0); acik=N.binary_opening(acik.astype(bool),iterations=8); AS=N.gaussian_filter(sd(acik|(LS>-CER-1.5)|((uu>492*KX)&(uu<841*KX)&(vv>440*KX))),4)
SON=.905*H; KF=np.minimum(-AS,SON-vv); KF=np.minimum(KF,40); RK=TAB
h=yama(KF,6,RK,etek=.007); T_('kask',len(h[3]))
sY,sL=sade(h,15500),sade(h,3500)
cR=np.where(LM,1.,0.); RC,_=duz(R,((LS>4)&~bos)*1.,7); RG=RC.copy()
for s in (30,16,9): g,_=duz(np.where(LS>0,RC,RG),(LS>-40)*1.,s); RG=np.where(LS>2,RC,g)
RG,_=duz(RG,(LS>-90)*1.,4); al=(x0-46,x1+46,tp.min()-46,bt.max()+60); ux=(x0-2,x1-x0+4); vy=(tp.min()-2,bt.max()-tp.min()+4)
cuv=lambda Q: np.clip(np.c_[(Q[:,0]-ux[0])/ux[1],(Q[:,1]-vy[0])/vy[1]],0,1)
gl=yama(LS+1.5,5,RG,ek=.0008,uv=cuv,al=al); sf=lambda Q: np.zeros((len(Q),2))
# çerçeve: cam kenarı boyunca yuvarlak kesitli bilezik
pr=np.clip((-LS-(-1.5))/(CER+1.5),0,1); ek=.0008+.0022*np.sqrt(np.clip(1-(2*pr-1)**2,0,1))-.0012*pr
gf=yama(np.minimum(-(LS+0)+1.5,LS+CER),3,RG,ek=ek+.0010,etek=.009,uv=sf,al=al)
yan=[]
for x_,y_ in ((x0-CER-34,x0-CER+6),(x1+CER-6,x1+CER+34)):
    f=np.minimum(np.minimum(uu-x_,y_-uu),np.minimum(vv-(UK[None]-5),(AK[None]+7)-vv)); yan.append((f,(x_-6,y_+6,330*KX,470*KX)))
R2=np.maximum(TAB,np.where((uu>x0-CER-60)&(uu<x1+CER+60),ince,0)); R2=np.where(goz|kayis_ham,R2,TAB); R2,_=duz(R2,np.ones((H,W)),3)
gh=topla([yama(f,4,R2,ek=.0032,etek=.006,uv=sf,al=a) for f,a in yan])
# kayış: kaskın çevresinde bant; toka ayrı
KB=np.minimum(np.minimum(vv-UK[None],AK[None]-vv),np.where((uu>x0-CER-24)&(uu<x1+CER+24),-9.,30.)); suv=lambda Q: np.c_[Q[:,0]/W,np.clip((Q[:,1]-np.interp(Q[:,0],np.arange(W),UK))/(np.interp(Q[:,0],np.arange(W),AK)-np.interp(Q[:,0],np.arange(W),UK)),0,1)]
kb=yama(KB,6,TAB,ek=.0022,etek=.0024,uv=suv,al=(0,W,340*KX,460*KX))
kbL=yama(np.minimum(np.minimum(vv-UK[None],AK[None]-vv),np.where((uu>x0-CER-24)&(uu<x1+CER+24),-9.,30.)),22,TAB,ek=.0030,uv=suv,al=(0,W,340*KX,460*KX)); print('yarış kayışı',len(kbL[3]))
tk=[]
for a,b in ((191,243),(1333-243,1333-191)):
    f=np.minimum(np.minimum(uu-a*KX,b*KX-uu),np.minimum(vv-(UK[None]-5),(AK[None]+6)-vv)); ic=np.minimum(np.minimum(uu-(a+13)*KX,(b-13)*KX-uu),np.minimum(vv-(UK[None]+7),(AK[None]-6)-vv)); tk.append(yama(np.minimum(f,-ic),6,TAB,ek=.0050,etek=.005,uv=sf,al=(a*KX-5,b*KX+5,350*KX,460*KX)))
tk=topla(tk); T_('parçalar',*[len(x[3]) for x in (gl,gf,gh,kb,tk)])
def cizgi(n):
    LY=N.gaussian_filter(LS,3); c=max(cv2.findContours((LY>0).astype('u1'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=len)[:,0].astype(float)+.5; c=N.gaussian_filter1d(c,5,axis=0,mode='wrap'); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.vstack([c,c[:1]]),axis=0),axis=1))]; t=np.linspace(0,L[-1],n+1)[:-1]; return LY,np.stack([np.interp(t,L,np.r_[c[:,i],c[0,i]]) for i in (0,1)],-1)
def camL(n,ad=(26.,24.)):   # yarış camı: kenarı çerçeveyle aynı noktalardan geçer
    from scipy.spatial import Delaunay
    LY,q=cizgi(n); g=np.stack(np.meshgrid(np.arange(x0,x1,ad[0]),np.arange(tp.min(),bt.max(),ad[1])),-1).reshape(-1,2); o=lambda Q: N.map_coordinates(LY,[Q[:,1],Q[:,0]],order=1); Q=np.vstack([q,g[o(g)>ad[0]*.42]]); G=Delaunay(Q).simplices; G=G[o(Q[G].mean(1))>.6]; P=konum(RG,Q[:,0],Q[:,1]); r=P-C; r/=np.linalg.norm(r,axis=1,keepdims=True); P=P+r*.0008
    fn=np.cross(P[G[:,1]]-P[G[:,0]],P[G[:,2]]-P[G[:,0]]); te=(fn*r[G[:,0]]).sum(1)<0; G[te]=G[te][:,::-1]; ii=o(Q)*0+1; nn,_,_=normal(duz(np.where(LS>4,RG,0),(LS>4)*1.,16)[0],np.clip(Q[:,0],x0+12,x1-12),Q[:,1],12.); nn=nn*np.sign((nn*r).sum(1))[:,None]; return P,nn,cuv(Q),G
def halka(n,sat):   # yarış çerçevesi: camın dış çizgisi boyunca düzgün şerit; sat: (içeri piksel, yükseklik m, içe kıvrılma m)
    LY,q=cizgi(n)
    T=np.roll(q,-1,0)-np.roll(q,1,0); T/=np.linalg.norm(T,axis=1,keepdims=True); O=np.c_[-T[:,1],T[:,0]]; o_=lambda Q: N.map_coordinates(LY,[Q[:,1],Q[:,0]],order=1).mean(); O=O if o_(q+O*4)>o_(q-O*4) else -O; m=len(sat); k=np.array(sat,float); Q=(q[:,None]+O[:,None]*k[None,:,:1]).reshape(-1,2)
    P=konum(RG,Q[:,0],Q[:,1]); r=P-C; r/=np.linalg.norm(r,axis=1,keepdims=True); P=P+r*np.tile(k[:,1]-k[:,2],n)[:,None]; i=np.arange(n); j=(i+1)%n; G=np.vstack([np.vstack([np.c_[i*m+a,j*m+a,i*m+a+1],np.c_[i*m+a+1,j*m+a,j*m+a+1]]) for a in range(m-1)]); fn=np.cross(P[G[:,1]]-P[G[:,0]],P[G[:,2]]-P[G[:,0]])
    if (fn*r[G[:,0]]).sum()<0: G=G[:,::-1]; fn=-fn
    M=np.stack([sum(np.bincount(G[:,a],fn[:,b],minlength=len(P)) for a in range(3)) for b in range(3)],1); return P,nrm(M),np.zeros((len(P),2)),G
gfL=halka(72,[(4,.0004,0),(1,.0030,0),(-CER*.35,.0042,0),(-CER*.95,.0024,0),(-CER,.0,.0090)]); glL=camL(72); gfY=halka(260,[(5,.0004,0),(2.2,.0011,0),(1.2,.0026,0),(-CER*.10,.0036,0),(-CER*.28,.0043,0),(-CER*.50,.0044,0),(-CER*.72,.0039,0),(-CER*.90,.0028,0),(-CER,.0012,0),(-CER,.0,.0090)]); glY=camL(260,(11.,10.)); print('yarış çerçevesi',len(gfL[3]),len(glL[3]))
PAR={'h_yaris':(sY,sL),'t_yaris':(tk,sade(tk,300)),'s_yaris':(sade(kb,2600),kbL),'gl_klasik':(glY,glL),'gf_klasik':(gfY,gfL),'gh_klasik':(sade(gh,900),sade(gh,200))}
if __name__=='__main__':
    # --- sayfalar ---
    u,v=uu+.5,vv+.5; nb,tt,_=normal(TAB,u,v); nb=nb*YON; dol=np.where((~bos)&~goz&~kayis_ham,ince,TAB); dt=ss(.36*H,.42*H,vv); dol=TAB+(dol-TAB)*dt; ay=np.where(np.abs(dol-TAB)>.012,0,dol-TAB); pd_=ss(-6,2,vv-ALT[None]); ay=ay*pd_+(1-pd_)*(lambda z: np.sign(z)*np.maximum(np.abs(z)-.00040,0)*np.maximum(ss(.50*H,.55*H,vv),N.gaussian_filter((((xk<205*KX)&(vv>280*KX)&(vv<352*KX)&(xk>115*KX))|((xk<112*KX)&(vv>332*KX)&(vv<386*KX)&(xk>24*KX)))*1.,4)))(N.gaussian_filter(ay,2.6,mode=('nearest','wrap'))); 
    DM=np.zeros((H,W),'u1')   # hava delikleri: kaynak resimdeki yerlerinde düzgün kenarlı
    for pl_ in ([(1180,165),(1190,135),(1215,108),(1250,97),(1283,103),(1296,125),(1290,150),(1268,163),(1225,168)],[(1207,235),(1215,216),(1265,210),(1322,212),(1318,230),(1290,245),(1250,250)],[(1338,158),(1332,120),(1345,90),(1370,82),(1410,108),(1452,145),(1400,152)],[(906,392),(908,312),(925,292),(990,285),(1025,310),(1052,355),(1060,392)]):
        q_=np.array(pl_,float); q_=np.c_[(q_[:,0]-819.2)/1.6,399.5+q_[:,1]/2]; cv2.fillPoly(DM,[np.round(q_*16).astype(np.int32)],1,cv2.LINE_8,4)
    DM=np.maximum(DM,DM[:,::-1]); DS=sd(N.gaussian_filter(DM*1.,3)>.5); DV=ss(-1.2,1.2,DS); dol=TAB+N.gaussian_filter(ay*(1-ss(-9,-3,DS)),1.0,mode=('nearest','wrap'))-.0016*ss(-2.5,2.5,DS); nf,_,_=normal(dol,u,v,1.6); nf=nf*YON; tt=nrm(tt-nb*(tt*nb).sum(-1,keepdims=True)); bb=np.cross(nb,tt); bi=konum(TAB,u,v+2)-konum(TAB,u,v-2); bb=bb*np.sign((bb*bi).sum(-1,keepdims=True)); g=.85
    ts=np.stack([(nf*tt).sum(-1)*g,(nf*bb).sum(-1)*g,np.maximum((nf*nb).sum(-1),.1)],-1); ts=nrm(ts)
    pad=ss(-2.5,2.5,vv-ALT[None]); L=Ig@np.array([.3,.59,.11]); Ld=np.where(L>0,L,0); yl=N.gaussian_filter(Ld,30); 
    kum=np.clip((L+4)/(N.gaussian_filter(Ld*pad,45)/np.maximum(N.gaussian_filter(pad,45),.05)+4),.35,1.7)
    hv=((xk<200*KX)&(vv>285*KX)&(vv<352*KX)&(xk>120*KX))|((xk<110*KX)&(vv>335*KX)&(vv<383*KX)&(xk>28*KX)); hvs=N.gaussian_filter(hv*1.,3); del_=ss(.62,.30,(L+2)/(N.gaussian_filter(Ld,22)+2))*hvs*(1-pad); del_=DV*(1-pad)
    cizgi=np.clip(1-.5*np.clip((TAB-dol)/.0010,0,1)*(1-DV),.5,1)*(1-.88*del_)
    dip=np.exp(-np.maximum(vv-ALT[None],0)/9.)*pad
    webp=lambda ad,a,q,yari: (lambda im:(im.resize((W//yari,H//yari),Image.LANCZOS).save(OUT+'t/'+ad+'.webp',quality=q,method=4),im.resize((W//yari//2,H//yari//2),Image.LANCZOS).save(OUT+'t1/'+ad+'.webp',quality=q,method=4)))(Image.fromarray(np.clip(a+.5,0,255).astype('u1')))
    webp('hn_yaris',ts*127.5+128,93,1); webp('hr_yaris',np.stack([(1-pad)*(1-del_)*255,(.42+.42*pad)*255,pad*255],-1),94,1)
    def eski(ad): a=np.array(Image.open(ESKI+'t/hm_'+ad+'.webp').convert('RGB')).astype('f4'); return a
    orn=eski('yaris'); sak=(orn[...,2]<60); sak=N.binary_dilation(sak,iterations=14); jj=N.distance_transform_edt(sak,return_distances=False,return_indices=True)
    th=TH[:,None]; ph=(uu+.5)/W*2*np.pi; x,y=th*np.cos(ph)*.13/.0030,th*np.sin(ph)*.13/.0030; a=(np.floor(x)+np.floor(y))%4; fx,fy=x%1,y%1; yat=a<2; wv=np.where(yat,.78+.42*np.sin(np.pi*fy),.50+.40*np.sin(np.pi*fx)); wv=wv*ss(0,.12,np.minimum(np.minimum(fx,1-fx),np.minimum(fy,1-fy))+.06)
    for ad in ('yaris','simsek','duz','ruzgar','kamuflaj','karbon','buz'):
        a=eski(ad); 
        if ad in('karbon','ruzgar','duz','buz','kamuflaj'):   # eski havalandırma çizgileri
            s2=N.binary_dilation(a[...,2]<40,iterations=12) if ad!='karbon' else N.binary_dilation(N.gaussian_filter(a[...,2],6)<22,iterations=26); j2=N.distance_transform_edt(s2,return_distances=False,return_indices=True)
        else: j2=jj
        rg_=a[j2[0],j2[1]][...,:2]
        if ad=='karbon': c_=np.zeros((H,W)); cv2.polylines(c_:=np.zeros((H,W,3),'u1'),[np.c_[np.arange(W),np.where(True,ALT-22,0)].astype(np.int32)],False,(255,0,0),7,cv2.LINE_AA); rg_=c_[...,:2].astype('f4')*(1-pad)[...,None]
        B=(wv if ad=='karbon' else 1.)*cizgi; B=B*(1-pad)+pad*kum*(1-.6*dip); rg_=np.where(((ad=='yaris')&((uu<.008*W)|(uu>.992*W)))[...,None],rg_[:,[int(.012*W)]],rg_); rg2=rg_*(1-np.maximum(pad,del_))[...,None]; webp('hm_'+ad,np.concatenate([rg2,np.clip(B*127.5,3,255)[...,None]],-1),92,1)
    # cam: stüdyo yansıması (parlaklık), her cam rengine uyar
    cx=np.linspace(ux[0]+3,ux[0]+ux[1]-3,512); cy=np.linspace(vy[0]+2,vy[0]+vy[1]-2,128); gx,gy=np.meshgrid(cx,cy); jl=N.distance_transform_edt(LS<4,return_distances=False,return_indices=True); L2=L[jl[0],jl[1]]; pl=N.gaussian_filter(N.map_coordinates(L2,[gy,gx],order=1),(3,3)); print('cam parlaklık',np.percentile(pl,[2,50,98]).round(1)); Image.fromarray(np.clip(pl/np.percentile(pl,98)*255,0,255).astype('u1')).convert('RGB').save(OUT+'t/cl.webp',quality=92); Image.open(OUT+'t/cl.webp').resize((256,64)).save(OUT+'t1/cl.webp',quality=92); T_('sayfalar')
    def kodla(ad,V,Nn,U,F):
        n=len(V); a,b=V.min(0),np.maximum(np.ptp(V,axis=0),1e-6); c,d=U.min(0),np.maximum(np.ptp(U,axis=0),1e-6); qq=np.round((V-a)/b*65535).astype('<u2').tobytes()+np.round(np.clip(nrm(Nn),-1,1)*32767).astype('<i2').tobytes()+np.round((U-c)/d*65535).astype('<u2').tobytes(); F=F[np.lexsort((F.max(1),F.min(1)))]; qq+=F.astype('<u2').tobytes(); qq+=b'\0'*(-len(qq)%4); r6=lambda x:[round(float(v),6) for v in x]; return dict(n=ad,v=n,i=int(F.size),k=5,a=r6(a),b=r6(b),c=r6(c),d=r6(d)),qq
    for dosya,i in (('kayakci.bin',1),('kayakci_yakin.bin',0)):
        B,n,Jm=paket(OUT+dosya); base=4+n; meta=[]; buf=b''
        for m_ in Jm['parca']:
            ad=m_['n']; v_=m_['v']; boy=v_*16+(v_*8 if m_['k']<0 else 0)+m_['i']*2; boy+=-boy%4; qq=B[base+m_['o']:base+m_['o']+boy]
            if ad in('h_vent','t_vent','l_vent','s_vent'): continue
            if ad in PAR: m_,qq=kodla(ad,*PAR[ad][i]); print(ad,m_['v'],m_['i']//3)
            m_=dict(m_); m_['o']=len(buf); meta.append(m_); buf+=qq
        js=json.dumps(dict(Jm,parca=meta),separators=(',',':')).encode(); js+=b' '*(-len(js)%4); open(OUT+dosya,'wb').write(np.array([len(js)],'<u4').tobytes()+js+buf); T_(dosya,len(js)+len(buf))
