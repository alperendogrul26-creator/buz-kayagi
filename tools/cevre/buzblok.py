# kopmuş buz blokları: düz kırık yüzlü iri parçalar, kenarları erimiş, üstü karlı. buzblok.py <ad> <tohum> <üçgen> <doku> <engel|kule>
import sys,random; sys.path.insert(0,'/tmp/bl'); from ort import *; from mathutils import Matrix, Euler
ad,tohum,hedef,S,tur=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),sys.argv[5]; s=bos(); random.seed(tohum); R=random.random; P=[]
def parca(yer,b,rot,n=11): # dışbükey kırık parça
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=2)
    for i in range(n):
        d=Vector((R()*2-1,R()*2-1,(R()*2-1)*.75)).normalized(); r=bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=d*(.80+.24*R()),plane_no=d,clear_outer=True); e=[g for g in r['geom_cut'] if isinstance(g,bmesh.types.BMEdge)]
        if e: bmesh.ops.contextual_create(bm,geom=e)
    bmesh.ops.triangulate(bm,faces=bm.faces[:]); me=bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); me.transform(Matrix.Translation(yer)@Euler(rot).to_matrix().to_4x4()@Matrix.Diagonal((*b,1))); o=bpy.data.objects.new('p',me); s.collection.objects.link(o); P.append(o)
if tur=='engel': # pistteki engel: ~2 m en, 1 m boy
    parca((0,0,.42),(.78,.66,.66),(.25*(R()-.5),.35*(R()-.5),R()*6)); parca((.62,-.25,.16),(.46,.42,.42),(.5*(R()-.5),.6*(R()-.5),R()*6)); parca((-.60,.22,.14),(.44,.50,.38),(.6*(R()-.5),.5*(R()-.5),R()*6))
    for i in range(4): a=R()*6.28; q=.12+.12*R(); parca((math.cos(a)*(.86+.15*R()),math.sin(a)*(.8+.15*R()),.04),(q*1.2,q,q),(R()*3,R()*3,R()*6),7)
    VX,DIS,EX,MX=.022,.024,.06,.16
else: # yamaçtaki buz kulesi: 3-4 yarık blok, ~5 m en, 6 m boy
    for i in range(5): x=(i-2)*1.0+(R()-.5)*.3; h=(3.1-abs(i-1.7)*.75)*(.9+.2*R()); parca((x,(R()-.5)*.9,h*.86),(.78+.2*R(),.95+.35*R(),h),(.10*(R()-.5),.16*(R()-.5),(R()-.5)*.7),9)
    for i in range(5): a=R()*6.28; q=.35+.35*R(); parca((math.cos(a)*(2.3+.5*R()),math.sin(a)*(1.3+.5*R()),.12),(q*1.2,q,q),(R()*.6,R()*.6,R()*6),8)
    VX,DIS,EX,MX=.055,.06,.14,.38
sec(*P); bpy.ops.object.join(); H=bpy.context.view_layer.objects.active; mod(H,'REMESH',mode='VOXEL',voxel_size=VX); mod(H,'SMOOTH',factor=.5,iterations=5)
# üstteki kar: yukarı bakan yüzler kalınlaşır
K=kopya(H,'kar'); bm=bmesh.new(); bm.from_mesh(K.data); bm.normal_update(); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.normal.z<(1.0 if tur=='engel' else .74)+.35*noise.noise(f.calc_center_median()*(2.2 if tur=='engel' else .9))],context='FACES'); bm.to_mesh(K.data); bm.free(); KO=VX*3.2
mod(K,'SOLIDIFY',thickness=KO*1.5,offset=.2); mod(K,'REMESH',mode='VOXEL',voxel_size=VX*1.1); mod(K,'SMOOTH',factor=.6,iterations=9); mod(K,'DISPLACE',strength=KO*.3,mid_level=0)
n=len(H.data.vertices); v=np.empty(n*3,'f4'); H.data.vertices.foreach_get('co',v); v=v.reshape(-1,3); nr=np.empty(n*3,'f4'); H.data.vertices.foreach_get('normal',nr); nr=nr.reshape(-1,3); O=2.6 if tur=='engel' else 1.05
def oyuk(p): # erimenin bıraktığı küçük çukurlar + ince pürüz
    d,_=noise.voronoi(Vector(p)*O*1.7); return (min(1.,d[0]*1.5)-.5)*1.0+noise.noise(Vector(p)*O*5)*.22
d=np.array([oyuk(p) for p in v.tolist()],'f4')*DIS; H.data.vertices.foreach_set('co',(v+nr*d[:,None]).ravel()); H.data.update()
for o in (H,K):
    for p in o.data.polygons: p.use_smooth=True
    o.data.materials.clear()
mb,mk=duz_mat('buz'),duz_mat('kar'); H.data.materials.append(mb); K.data.materials.append(mk)
L=kopya(H,'low'); k2=kopya(K,'k2'); sec(k2,L); bpy.ops.object.join(); mod(L,'REMESH',mode='VOXEL',voxel_size=VX*1.6); mod(L,'SMOOTH',factor=.5,iterations=2); bm=bmesh.new(); bm.from_mesh(L.data); alt=-.02 if tur=='engel' else -.1; bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_center_median().z<alt],context='FACES'); bm.to_mesh(L.data); bm.free(); azalt(L,hedef); L.data.materials.clear(); L.data.materials.append(duz_mat('dl'))
print(ad,'yüksek',tri(H),tri(K),'az',tri(L),flush=True)
sec(L); u=L.data.uv_layers.new(name='uv'); L.data.uv_layers.active=u; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.2,island_margin=0.0); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=False,margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
for p in L.data.polygons: p.use_smooth=True
N,A,I,M,Q=resim('n',S,S,True),resim('a',S,S,True),resim('i',S,S,True),resim('m',S,S,True),resim('p',S,S,True,True)
pisir('NORMAL',L,[H,K],N,EX,MX); L.visible_diffuse=L.visible_shadow=False; s.world.light_settings.distance=1.0 if tur=='engel' else 2.6; pisir('AO',L,[H,K],A,EX,MX,samples=20)
def isima(m,f):
    nt=m.node_tree; o=[x for x in nt.nodes if x.type=='OUTPUT_MATERIAL'][0]; e=nt.nodes.new('ShaderNodeEmission'); f(nt,e); nt.links.new(e.outputs[0],o.inputs[0])
def ic(nt,e): ao=nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.inside=True; ao.only_local=True; ao.inputs['Distance'].default_value=.45 if tur=='engel' else 1.5; ao.samples=12; nt.links.new(ao.outputs['AO'],e.inputs[0])
def yer(nt,e): # x+y, normal z, z
    g=nt.nodes.new('ShaderNodeNewGeometry'); vm=nt.nodes.new('ShaderNodeVectorMath'); vm.operation='MULTIPLY_ADD'; vm.inputs[1].default_value=(1/24,1/24,1/12); vm.inputs[2].default_value=(.5,.5,.1); nt.links.new(g.outputs['Position'],vm.inputs[0]); nt.links.new(vm.outputs[0],e.inputs[0])
def sabit(k): return lambda nt,e: setattr(e.inputs[0],'default_value',(k,k,k,1))
isima(mb,ic); isima(mk,sabit(1)); pisir('EMIT',L,[H,K],I,EX,MX,samples=5); isima(mb,sabit(0)); pisir('EMIT',L,[H,K],M,EX,MX); isima(mb,yer); isima(mk,yer); pisir('EMIT',L,[H,K],Q,EX,MX)
for im,k in ((N,'n'),(A,'a'),(I,'i'),(M,'m')): kaydet(im,f'/tmp/bl/out/{ad}_{k}.png')
px=np.empty(S*S*4,'f4'); Q.pixels.foreach_get(px); np.save(f'/tmp/bl/out/{ad}_p.npy',px.reshape(S,S,4)[::-1,:,:3])
me=L.data; me.calc_loop_triangles(); uv=me.uv_layers['uv'].data
np.savez(f'/tmp/bl/out/{ad}.npz',v=np.array([v.co[:] for v in me.vertices],'f4'),nr=np.array([v.normal[:] for v in me.vertices],'f4'),t=np.array([t.vertices[:] for t in me.loop_triangles],'i4'),tl=np.array([t.loops[:] for t in me.loop_triangles],'i4'),uv=np.array([u.uv[:] for u in uv],'f4'))
for m,c in ((mb,(.42,.72,.86,1)),(mk,(.93,.95,1,1))): nt=m.node_tree; o=[x for x in nt.nodes if x.type=='OUTPUT_MATERIAL'][0]; b=nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=c; b.inputs['Roughness'].default_value=.2 if m==mb else .9; nt.links.new(b.outputs[0],o.inputs[0])
cek(f'/tmp/bl/{ad}_h.png',[H,K],yon=(-.5,-1,.45),uz=2.3,w=640,h=480,ornek=12); print('bitti',flush=True)
