# donmuş şelale: taranmış kayanın yüzünden aşağı süzülen, çıkıntılardan sarkan buz. Kayayla aynı yere konur (aynı merkez).
# kullanım: selale.py <ad> <kaya parçası> <tohum> <üçgen> <doku> <x:en:tepe oranı,...>
import sys,random,time; sys.path.insert(0,'/tmp/bl'); from ort import *
from mathutils.bvhtree import BVHTree
ad,kaya,tohum,hedef,S=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]); SN=int(sys.argv[7]); yerler=[tuple(map(float,q.split(':'))) for q in sys.argv[6].split(',')]
s=bos(); random.seed(tohum); R=random.random; t0=time.time(); sure=lambda k:print(k,round(time.time()-t0,1),flush=True)
z=np.load(f'/tmp/bl/out/{kaya}.npz'); KV,KT=z['v'],z['t']; bv=BVHTree.FromPolygons([Vector(v) for v in KV.tolist()],KT.tolist())
lo,hi=KV.min(0),KV.max(0); mer=np.array([(lo[0]+hi[0])/2,lo[2],-(lo[1]+hi[1])/2]) # paket.py ile aynı merkez (Y yukarı)
def yuz(x,zz):
    p,_,_,_=bv.ray_cast(Vector((x,-30,zz)),Vector((0,1,0))); return p.y if p else None
def tepe(x):
    k=float(hi[2])
    while k>0 and yuz(x,k) is None: k-=.1
    return k
V=[];F=[];K=10; GOV=[]; SAR=[] # GOV: gövde borularının yüzleri, SAR: sarkıt yolları
def tup(yol,gov=True): # yol: [(x,y,z,r)] boyunca boru
    b=len(V); f=R()*9
    for i,(x,y,zz,r) in enumerate(yol):
        for k in range(K):
            a=k/K*math.tau; rr=r*(1+.20*noise.noise((math.cos(a)*1.6+x,math.sin(a)*1.6+f,zz*.35))); V.append((x+math.cos(a)*rr,y+math.sin(a)*rr,zz))
    n=len(yol)
    for i in range(n-1):
        for k in range(K): q=b+i*K; F.append((q+k,q+K+k,q+K+(k+1)%K,q+(k+1)%K))
    F.append(tuple(range(b,b+K))); F.append(tuple(range(b+(n-1)*K,b+n*K))[::-1])
    if gov: GOV.extend(range(len(F)-(n-1)*K-2,len(F)))
    else: SAR.append(yol)
def aks(x0,z0,z1,r,sark=False,ong=0.,dis=0.,dip=1.5): # yukarıdan aşağı: yüzeyi izler, çıkıntıdan sonra serbest düşer. sark: ucu sivri
    yol=[]; f=R()*50; zz=z0; y=None; L=max(.2,z0-z1); dz=.13
    while zz>=z1-1e-6:
        t=(z0-zz)/L; x=x0+.16*noise.noise((f,zz*.45,0))*min(1,(z0-zz)); ys=yuz(x,max(.05,zz)); 
        if ys is None: ys=y if y is not None else 0
        if y is None: y=ys-r*.2-ong
        else: y=min(ys-r*(.1+dis*.4)-dis*.25,y+(.0 if sark else .42)*dz)
        if sark: rr=r*(1-t)**.75*(1+.12*math.sin(zz*7+f)*(1-t))+.012; rr*=min(1,.55+t*6)
        else: rr=r*(1+.16*noise.noise((f,zz*.7,3)))*min(1,.7+t*L*.6); rr*=1+(dip-1)*max(0,1-(zz-z1)/1.1)**2
        yol.append((x,y,zz,max(.012,rr))); zz-=dz
    if yol and not sark: x,y,zz,rr=yol[0]; yol=[(x,y+.75,zz+.10,rr*.8),(x,y+.42,zz+.13,rr*.95),(x,y+.14,zz+.09,rr)]+yol # kayanın üstünden kıvrılarak gelir
    if len(yol)>2: tup(yol,not sark)
    return yol
for cx,w,ust in yerler:
    n=int(w*5.2)
    for i in range(n): # gövde: dipten tepeye birleşen sütunlar, ortada kalın kenarda ince
        u=(i+.5)/n*2-1+(R()-.5)*.25; x=cx+u*w/2; tp=tepe(x)*ust*(1-.30*abs(u)**2.2-.10*R()); r=(.10+.24*R()**1.6)*(1-.4*abs(u)); 
        if tp<.8: continue
        aks(x,tp,-.35 if abs(u)<.8 or R()<.5 else tp*(.2+.3*R()),r,dis=R()*.8,dip=1.5+R()*.9)
    kat=[.93,.70,.50,.30]; 
    for kt in kat: # her basamakta avize gibi sarkan buzlar
        for i in range(int(w*(9 if kt>.4 else 6))):
            u=R()*2-1; x=cx+u*w*.54; tp=tepe(x)*ust; zz=tp*(kt+(R()-.5)*.16+.05*math.sin(x*2.1+kt*9))*(1-.12*u*u); u2=(.5+2.3*R()**1.7)*(1.2-.5*abs(u)); 
            if zz<.8: continue
            aks(x,zz,max(.05,zz-u2),.035+.10*R()**1.5,True,ong=.12+.30*R())
    for i in range(int(w*1.1)): # dipte yükselen dikitler ve buz tümsekleri
        x=cx+(R()*2-1)*w*.36; h=.4+R()*.8; y=yuz(x,.5); 
        if y is None: continue
        y-=.2+R()*.35; r=.22+.18*R(); tup([(x+.05*R(),y,h*(1-k/8)-.35*(k/8),max(.02,r*(k/8)**.7)) for k in range(9)])
sure('ip')
me=bpy.data.meshes.new('h'); me.from_pydata(V,[],F); H=bpy.data.objects.new('high',me); s.collection.objects.link(H)
mod(H,'REMESH',mode='VOXEL',voxel_size=.042); mod(H,'SMOOTH',factor=.5,iterations=2); sure(f'voksel {tri(H)}')
n=len(H.data.vertices); v=np.empty(n*3,'f4'); H.data.vertices.foreach_get('co',v); v=v.reshape(-1,3); nr=np.empty(n*3,'f4'); H.data.vertices.foreach_get('normal',nr); nr=nr.reshape(-1,3)
d=np.array([(abs(noise.noise((p[0]*3.4,p[1]*3.4,p[2]*.28)))-.22)*.15+noise.noise((p[0]*8,p[1]*8,p[2]*.6))*.028+noise.noise((p[0]*2.4,p[1]*2.4,p[2]*2.6))*.02 for p in v.tolist()],'f4'); H.data.vertices.foreach_set('co',(v+nr*d[:,None]).ravel()); H.data.update(); m=duz_mat('buz'); H.data.materials.append(m)
for p in H.data.polygons: p.use_smooth=True
sure('kabartı')
def adalar(bm,esik): # tek başına kalan kırıntılar
    bm.faces.ensure_lookup_table(); gor=set(); s2=[]
    for f in bm.faces:
        if f in gor: continue
        a=[f]; gor.add(f); i=0
        while i<len(a):
            for e in a[i].edges:
                for g in e.link_faces:
                    if g not in gor: gor.add(g); a.append(g)
            i+=1
        if sum(x.calc_area() for x in a)<esik: s2+=a
    bmesh.ops.delete(bm,geom=s2,context='FACES')
bm=bmesh.new(); bm.from_mesh(H.data); adalar(bm,2.2); bm.to_mesh(H.data); bm.free()
# oyundaki ağ: gövdenin aralıkları kapanmış, yumuşatılmış hâli + en iri sarkıtlar tek tek (ince ayrıntı kabartı haritasında)
gm=bpy.data.meshes.new('l'); gm.from_pydata(V,[],[F[i] for i in GOV]); L=bpy.data.objects.new('low',gm); s.collection.objects.link(L); mod(L,'REMESH',mode='VOXEL',voxel_size=.07); mod(L,'DISPLACE',strength=.13,mid_level=0); mod(L,'REMESH',mode='VOXEL',voxel_size=.11); mod(L,'DISPLACE',strength=-.10,mid_level=0); mod(L,'SMOOTH',factor=.5,iterations=5)
bm=bmesh.new(); bm.from_mesh(L.data); bm.normal_update(); sil=[]
for f in bm.faces: # arkada ve kayanın içinde kalan yüzler atılır
    c=f.calc_center_median(); 
    if f.normal.y>.5 or c.z<-.3: sil.append(f); continue
    y=yuz(c.x,c.z)
    if y is not None and c.y>y+.10: sil.append(f)
bmesh.ops.delete(bm,geom=sil,context='FACES')
adalar(bm,.8); bm.to_mesh(L.data); bm.free(); azalt(L,hedef-SN*14); L.data.materials.clear(); L.data.materials.append(duz_mat('g')); L.data.materials.append(duz_mat('s'))
SAR.sort(key=lambda y:-(y[0][2]-y[-1][2])*max(q[3] for q in y)); bm=bmesh.new(); bm.from_mesh(L.data)
for y in SAR[:SN]:
    r0=max(q[3] for q in y); R3=[]
    for t2 in (0,.12,.55): q=y[int(t2*(len(y)-1))]; r=r0*1.12*(.7 if t2==0 else 1-t2*.62); R3.append([bm.verts.new((q[0]+r*math.sin(a),q[1]-r*math.cos(a),q[2])) for a in (-1.75,-.6,.6,1.75)])
    q=y[-1]; uc=bm.verts.new((q[0],q[1],q[2]-.03))
    for a,b in zip(R3,R3[1:]):
        for k in range(3): bm.faces.new((a[k],b[k],b[k+1],a[k+1])).material_index=1
    for k in range(3): bm.faces.new((R3[-1][k],uc,R3[-1][k+1])).material_index=1
bmesh.ops.triangulate(bm,faces=bm.faces[:]); bm.to_mesh(L.data); bm.free(); sure(f'az {tri(L)}')
from ac import ac; ac(L); sure('açılım')
for p in L.data.polygons: p.use_smooth=True
L.data.materials.clear(); L.data.materials.append(duz_mat('dl'))
km=bpy.data.meshes.new('kaya'); km.from_pydata(KV.tolist(),[],KT.tolist()); KO=bpy.data.objects.new('kaya',km); s.collection.objects.link(KO); km.materials.append(duz_mat('kaya',(.2,.2,.2,1)))
N,A,I,P=resim('n',S,S,True),resim('a',S,S,True),resim('i',S,S,True),resim('p',S,S,True,True); E,M=.16,.42
pisir('NORMAL',L,[H],N,E,M); L.visible_diffuse=L.visible_shadow=False; s.world.light_settings.distance=1.6; pisir('AO',L,[H],A,E,M,samples=20); sure('ao')
nt=m.node_tree; o=[x for x in nt.nodes if x.type=='OUTPUT_MATERIAL'][0]; e=nt.nodes.new('ShaderNodeEmission'); ao=nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.inside=True; ao.only_local=True; ao.inputs['Distance'].default_value=.55; ao.samples=12; nt.links.new(ao.outputs['AO'],e.inputs[0]); nt.links.new(e.outputs[0],o.inputs[0]); pisir('EMIT',L,[H],I,E,M,samples=5); sure('iç')
# konum: x, normal z, z (0-1)
g=nt.nodes.new('ShaderNodeNewGeometry'); vm=nt.nodes.new('ShaderNodeVectorMath'); vm.operation='MULTIPLY_ADD'; vm.inputs[1].default_value=(1/24,1/24,1/12); vm.inputs[2].default_value=(.5,.5,.1); nt.links.new(g.outputs['Position'],vm.inputs[0]); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); s2=nt.nodes.new('ShaderNodeSeparateXYZ'); cb=nt.nodes.new('ShaderNodeCombineXYZ'); mm=nt.nodes.new('ShaderNodeMath'); mm.operation='MULTIPLY_ADD'; mm.inputs[1].default_value=.5; mm.inputs[2].default_value=.5
nt.links.new(vm.outputs[0],sp.inputs[0]); nt.links.new(g.outputs['Normal'],s2.inputs[0]); nt.links.new(s2.outputs[2],mm.inputs[0]); nt.links.new(sp.outputs[0],cb.inputs[0]); nt.links.new(mm.outputs[0],cb.inputs[1]); nt.links.new(sp.outputs[2],cb.inputs[2]); nt.links.new(cb.outputs[0],e.inputs[0]); pisir('EMIT',L,[H],P,E,M,samples=1)
for im,k in ((N,'n'),(A,'a'),(I,'i')): kaydet(im,f'/tmp/bl/out/{ad}_{k}.png')
px=np.empty(S*S*4,'f4'); P.pixels.foreach_get(px); np.save(f'/tmp/bl/out/{ad}_p.npy',px.reshape(S,S,4)[::-1,:,:3])
me=L.data; me.calc_loop_triangles(); uv=me.uv_layers['uv'].data
np.savez(f'/tmp/bl/out/{ad}.npz',mer=mer,v=np.array([v.co[:] for v in me.vertices],'f4'),nr=np.array([v.normal[:] for v in me.vertices],'f4'),t=np.array([t.vertices[:] for t in me.loop_triangles],'i4'),tl=np.array([t.loops[:] for t in me.loop_triangles],'i4'),uv=np.array([u.uv[:] for u in uv],'f4'))
sure('pişti')
nt.links.new(nt.nodes['Principled BSDF'].outputs[0],o.inputs[0]); nt.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.55,.78,.9,1); nt.nodes['Principled BSDF'].inputs['Roughness'].default_value=.25
cek(f'/tmp/bl/{ad}_h.png',[H,KO],yon=(-.3,-1,.1),uz=2.2,w=900,h=560,ornek=16); sure('bitti')
