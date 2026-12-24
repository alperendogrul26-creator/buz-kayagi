import sys; sys.path.insert(0,'/tmp/k'); from bas import *
U_=lambda m,uv=None: trimesh.Trimesh(m.vertices,m.faces,vertex_normals=m.vertex_normals,visual=trimesh.visual.TextureVisuals(uv=np.zeros((len(m.vertices),2)) if uv is None else uv),process=False)
def sbox(w,h,d,c=(0,0,0),e=.28,rx=0,n=20):
    u,v=np.meshgrid(np.linspace(-np.pi,np.pi,2*n+1),np.linspace(-np.pi/2,np.pi/2,n+1)); q=lambda t,e: np.sign(t)*np.abs(t)**e; P=np.stack([w/2*q(np.cos(v),e)*q(np.cos(u),e),h/2*q(np.sin(v),e),d/2*q(np.cos(v),e)*q(np.sin(u),e)],-1); Nn=nrm(np.stack([q(np.cos(v),2-e)*q(np.cos(u),2-e)/w,q(np.sin(v),2-e)/h,q(np.cos(v),2-e)*q(np.sin(u),2-e)/d],-1)); m=mesh(P,np.zeros(P.shape[:2]+(2,)),'b',Nn=Nn)[1]
    if (m.face_normals*m.triangles_center).sum()<0: m.faces=m.faces[:,::-1]
    if rx: m.apply_transform(trimesh.transformations.rotation_matrix(rx,[1,0,0]))
    m.apply_translation(c); return m
SH={'yaris':dict(L=1.66,fr=.87,w=(.100,.067,.118),tip=(.17,.115),tail=(.05,.012),t=.017),'genis':dict(L=1.80,fr=.95,w=(.128,.108,.138),tip=(.22,.120),tail=(.10,.035),t=.015),'cift':dict(L=1.72,fr=.88,w=(.120,.090,.122),tip=(.18,.110),tail=(.17,.095),t=.015)}
def kayak(k):
    c=SH[k]; n=150; s=np.r_[0,np.sort(np.concatenate([np.linspace(0,1,n-41),np.linspace(0,.02,20),np.linspace(.98,1,20)]))]; z=(s-1)*c['L']+c['fr']; wt,ww,wp=c['w']; mid=(c['L']-c['fr'])/c['L']
    w=np.where(s<mid,ww+(wt-ww)*((mid-s)/mid)**1.8,ww+(wp-ww)*((s-mid)/(1-mid))**1.9); lt,lp=c['tail'][0],c['tip'][0]; ds=s*c['L']; de=(1-s)*c['L']; rt=wt*(.30 if k!='cift' else .62); rp=wp*.62
    w=w*np.sqrt(np.clip(1-(1-np.clip(ds/rt,0,1))**2.4,0,1))*np.sqrt(np.clip(1-(1-np.clip(de/rp,0,1))**2.2,0,1))
    y=c['tip'][1]*np.clip((lp*1.25-de)/(lp*1.25),0,1)**2.1+c['tail'][1]*np.clip((lt*1.25-ds)/(lt*1.25),0,1)**2.1; th=c['t']*(.42+.58*np.clip(1-np.abs((s-mid)/.52)**2.2,0,1)); v=np.linspace(-1,1,13)
    top=np.stack([(w/2)[:,None]*v*.96,(y+th)[:,None]-(.0022*np.abs(v)**5)[None],np.broadcast_to(z[:,None],(len(s),13))],-1); UV=np.stack(np.broadcast_arrays(s[:,None],(v/2+.5)[None]),-1); T_=mesh(top,UV,'t',flip=gnorm(top)[...,1].sum()<0)[1]
    pr=[]; e=top[:,-1]; e0=top[:,0]
    def strip(a,b,ref): P=np.stack([a,b],1); m=mesh(P,np.zeros((len(a),2,2)),'s')[1]; ok=(m.face_normals*ref).sum()>0; m.faces=m.faces if ok else m.faces[:,::-1]; fn=nrm(np.cross(np.gradient(a,axis=0),b-a)); fn=fn if (fn*ref).sum()>0 else -fn; m.vertex_normals=np.repeat(fn,2,0); return m
    bot=lambda sg: np.stack([sg*w/2,y+.0025,z],-1); b0=lambda sg: np.stack([sg*w/2,y,z],-1); X=np.array([1.,0,0])
    side=trimesh.util.concatenate([strip(e,bot(1),X),strip(e0,bot(-1),-X),strip(b0(1),b0(-1),np.array([0,-1.,0]))]); edge_=trimesh.util.concatenate([strip(bot(1),b0(1),X),strip(bot(-1),b0(-1),-X)]); return T_,side,edge_,c['t']
FT=[((.1585,.0034),1.8),((-.1936,.0034),-2.0)]; LIFT=.034
def bag():
    t=.017; A=[sbox(.060,.016,.40,(0,t+.006,0),.18)]; B=[sbox(.068,.044,.070,(0,t+.034,.190),.42),sbox(.092,.020,.034,(0,t+.036,.166),.45),sbox(.056,.052,.085,(0,t+.036,-.198),.40),sbox(.040,.016,.072,(0,t+.070,-.222),.40,-.55)]; Cc=[sbox(.030,.012,.040,(0,t+.058,.196),.5),sbox(.026,.030,.016,(0,t+.055,-.158),.5)]; return [trimesh.util.concatenate(q) for q in (A,B,Cc)]
def two(m,uv=True):
    o=[]
    for (x,z),yaw in FT: q=U_(m,m.visual.uv); q.apply_transform(trimesh.transformations.rotation_matrix(np.radians(yaw)*.5,[0,1,0])); q.apply_translation([x,0,z]); o.append(q)
    return trimesh.util.concatenate(o)
import el
def baton(k):
    G=[];S_=[];K=[];M_=[]; L=1.13
    for sg in (1,-1):
        g0=el.tutus(sg)+[0,.034,0]; yn=el.YON[sg]; top=g0-yn*.048; tip=g0+yn*(g0[1]/-yn[1]); s=np.linspace(0,1,90); c=top+(tip-top)*s[:,None]; dr=nrm(tip-top); out=nrm(np.cross(dr,[0,0,1.])*sg)
        if k=='kivrik': c=c+np.array([sg*1.,0,0])*(.030*np.sin(np.clip((s-.12)/.88,0,1)*np.pi)**1.5)[:,None]+np.array([0,0,-1.])*(.022*np.sin(np.clip((s-.12)/.88,0,1)*np.pi)**1.5)[:,None]
        tg=nrm(np.gradient(c,axis=0)); a=nrm(np.cross(tg,[0,0,1.])); b=np.cross(tg,a); t=np.linspace(0,2*np.pi,21); rs=np.where(s<.14,.0088,.0088-.0036*(s-.14)/.86); P=c[:,None]+(a[:,None]*np.cos(t)[None,:,None]+b[:,None]*np.sin(t)[None,:,None])*rs[:,None,None]; S_.append(mesh(P,np.stack(np.broadcast_arrays((t/(2*np.pi))[None],1-s[:,None]),-1),'s',wrapU=True,flip=(gnorm(P)*(P-c[:,None])).sum()<0)[1])
        q=np.linspace(-.055,.155,80); cg=top+dr*q[:,None]*1.; r=.0135+.0016*np.sin(q*170)*((q>.0)&(q<.125))+.0075*np.exp(-((q+.040)/.014)**2)+.0050*np.exp(-((q-.140)/.010)**2); r=r*np.sqrt(np.clip(1-np.clip((-.040-q)/.0155,0,1)**2,0,1))*np.sqrt(np.clip(1-np.clip((q-.146)/.0095,0,1)**2,0,1)); a=nrm(np.cross(dr,[0,0,1.])); b=np.cross(dr,a); P=cg[:,None]+(a*np.cos(t)[None,:,None]+b*np.sin(t)[None,:,None]*1.18)*r[:,None,None]; G.append(mesh(P,np.zeros(P.shape[:2]+(2,)),'g',wrapU=True,flip=(gnorm(P)*(P-cg[:,None])).sum()<0)[1])
        bc=tip+(-dr)*.075; u=np.linspace(0,2*np.pi,97); rr=.036*(1-.20*np.abs(np.cos(u*3))**3); ring=[]
        for rad,yo in ((.12,.012),(.30,.010),(.95,.0005),(1.,-.0012),(.95,-.0030),(.30,.002),(.12,.004)): ring.append(bc-dr*yo+(a*np.cos(u)[:,None]+b*np.sin(u)[:,None])*(rr*rad)[:,None])
        P=np.array(ring); K.append(mesh(P,np.zeros(P.shape[:2]+(2,)),'k',wrapU=True,flip=(gnorm(P)[0]*-dr).sum()<0)[1]); m=trimesh.creation.cone(radius=.0052,height=.030,sections=16); m.apply_transform(trimesh.geometry.align_vectors([0,0,1],dr)); m.apply_translation(tip-dr*.012); M_.append(U_(m))
        # bilek kayışı
        w=np.linspace(0,2*np.pi,61); cc=top+dr*-.012+np.array([-sg*.030,.018,-.030]); e1=np.array([sg*.043,-.010,.020]); e2=np.array([0,.012,.048])*.9; C=cc+e1*np.cos(w)[:,None]+e2*np.sin(w)[:,None]; bn=nrm(np.cross(e1,e2)); P=np.stack([C+bn*q for q in (-.007,.007)]); 
    return {'bs_'+k:trimesh.util.concatenate(S_),'bg':trimesh.util.concatenate(G),'bk':trimesh.util.concatenate(K),'bm':trimesh.util.concatenate(M_)}
def desen():
    KW,KH=2048,128; u,v=np.meshgrid(np.linspace(0,1,KW),np.linspace(-1,1,KH)); z=0*u; P=np.stack([u*1.7,v*.05,0*u],-1); f=ImageFont.truetype(FONT,92)
    def txt(t,at,sc=1.): i=Image.new('L',(KW,KH),0); d=ImageDraw.Draw(i); [d.text((x*KW-d.textlength(t,font=f)/2,KH/2),t,font=f,fill=255,anchor='lm') for x in at]; return np.array(i)/255.
    def sv(n,r,g,b=1.): g=clo(g); r=clo(r)*(1-g); Image.fromarray((np.clip(np.stack([r+z,g+z,(b+z)*.5],-1),0,1)*255+.5).astype('u1')).save(OUT+f'km_{n}.webp',quality=92)
    T1=T2=0*u; B_=lambda a,b,e=.0008: ss(a-e,a+e,u)*(1-ss(b-e,b+e,u)); q=u+.030*v
    sv('duz',0,T1); sv('serit',(np.abs(v)<.42)*1.,np.maximum((np.abs(np.abs(v)-.60)<.09)*1.,T1))
    dd=lambda a,b: ss(a-.0008,a+.0008,q)*(1-ss(b-.0008,b+.0008,q)); r=dd(.83,1.2)+dd(-.2,.16); g=dd(.805,.822)+dd(.170,.187)+dd(.795,.798)+dd(.194,.197); sv('yaris',r,np.maximum(g,T2))
    zz=np.abs((u*17)%1-.5)*4-1; sv('zikzak',(np.abs(v-zz*.55)<.26)*1.,np.maximum((np.abs(v-zz*.55+.52)<.10)*1.,T1))
    h=noise3(P,75,3); sv('topo',lines(h,.38,.04),T1); h2=noise3(P,70,33); sv('kamuflaj',ss(.28,.33,noise3(P,70,1)),np.maximum(ss(.6,.65,h2),T1*1.))
    r0=np.random.default_rng(6); n=260; pt=np.c_[r0.random(n)*1.7,(r0.random(n)-.5)*.13]; dd2,ii=cKDTree(pt).query(P[...,:2].reshape(-1,2),k=2,workers=2); L=np.linalg.norm(pt[ii[:,0]]-pt[ii[:,1]],axis=1); d=((dd2[:,1]**2-dd2[:,0]**2)/(2*L)).reshape(u.shape); c=r0.random(n)[ii[:,0]].reshape(u.shape); sv('buz',clo((u-.25)/.6),np.maximum(np.exp(-(d/.0012)**2),T1),.78+.42*c); o=(c<np.clip((np.abs(u-.5)-.14)/.30,0,1)*.9)*1.; sv('hucre',o,T1,np.where(o>0,.66+.5*((c*7)%1),.7+.7*c)*(1-.4*np.exp(-(d/.0010)**2)))
    fl=1.25*(np.abs(u-.52)/.48)**1.0-.62+.30*noise3(P*np.array([.55,1.6,1]),120,4)*.6; sv('alev',ss(.20,.24,fl),np.maximum(ss(.52,.56,fl),T1))
    SW,SH_=64,1024; u,v=np.meshgrid(np.linspace(0,1,SW),np.linspace(0,1,SH_)); z=0*u
    def s2(n,r): Image.fromarray((np.stack([r+z,z,z+.5],-1)*255+.5).astype('u1')).save(OUT+f'pm_{n}.webp',quality=92)
    s2('duz',(v>.84)*1.); s2('sarmal',(((u+v*13)%1)<.38)*1.); s2('bant',((v*9%1)<.35)*1.)
if __name__=='__main__': desen()
