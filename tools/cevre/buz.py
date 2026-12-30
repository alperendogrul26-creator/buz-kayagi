# donmuş şelale / buz duvarı: dikey sütunlar ve sarkıtlar -> az üçgenli yüz + kabartı, gölgede kalma ve ışık geçirme haritaları
import sys,random; sys.path.insert(0,'/tmp/bl'); from ort import *
ad,W,HH,tohum,hedef,S=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),int(sys.argv[6]); s=bos(); random.seed(tohum); R=random.random
bm=bmesh.new()
def sutun(x,y,z0,z1,r0,r1,eg=0): # aşağıdan yukarı yarıçapı değişen boğumlu sütun
    n=max(6,int((z1-z0)/.35)); ring=[]; f=R()*9
    for i in range(n+1):
        t=i/n; z=z0+(z1-z0)*t; r=(r0+(r1-r0)*t)*(1+.16*math.sin(z*2.3+f)+.1*noise.noise((x*3,y*3,z*1.4))); ox=eg*t+.12*noise.noise((x,z*.6,f)); L=[]
        for k in range(9):
            a=k/9*math.tau; rr=r*(1+.22*noise.noise((math.cos(a)*1.7+x,math.sin(a)*1.7+y,z*.25+f))); L.append(bm.verts.new((x+ox+math.cos(a)*rr,y+math.sin(a)*rr,z)))
        ring.append(L)
    for i in range(n):
        for k in range(9): bm.faces.new((ring[i][k],ring[i][(k+1)%9],ring[i+1][(k+1)%9],ring[i+1][k]))
    bm.faces.new(ring[0][::-1]); bm.faces.new(ring[-1])
def tepe(x): return HH*(.62+.38*noise.noise((x*.22,tohum*1.7,0))+.16*math.cos(x/W*3.0))*(1-.55*max(0,abs(x)/(W/2)-.62)/.38)
x=-W/2
while x<W/2: # arka gövde: iri sütunlar
    h=tepe(x); r=.55+R()*.75; sutun(x,.7+R()*.5,-1,h*(.9+R()*.12),r*1.25,r*.8,(R()-.5)*.5); x+=r*1.05
for i in range(int(W*3.2)): # önde ince sütunlar ve dipten yükselen dikitler
    x=(R()-.5)*W*.97; h=tepe(x); r=.12+R()*.28
    if R()<.6: sutun(x,-.35-R()*.5,-1,h*(.55+R()*.42),r*1.9,r*.75)
    else: sutun(x,-.8-R()*.6,-1,h*(.12+R()*.25),r*2.6,.03)
for i in range(int(W*4)): # tepeden ve çıkıntılardan sarkıtlar
    x=(R()-.5)*W*.96; h=tepe(x); b=h*(.55+R()*.4); u=.6+R()*h*.32; r=.07+R()*.14; sutun(x,-.55-R()*.75,b-u,b,.015,r)
me=bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); H=bpy.data.objects.new('high',me); s.collection.objects.link(H)
mod(H,'REMESH',mode='VOXEL',voxel_size=max(.05,W/300)); mod(H,'SMOOTH',factor=.5,iterations=3)
v=np.empty(len(H.data.vertices)*3,'f4'); H.data.vertices.foreach_get('co',v); v=v.reshape(-1,3); nr=np.empty(len(v)*3,'f4'); H.data.vertices.foreach_get('normal',nr); nr=nr.reshape(-1,3)
d=np.array([noise.noise((p[0]*1.5,p[1]*1.5,p[2]*.22))*.09+noise.noise((p[0]*5,p[1]*5,p[2]*.7))*.035+noise.noise((p[0]*2.2,p[1]*2.2,p[2]*3.1))*.03 for p in v],'f4'); H.data.vertices.foreach_set('co',(v+nr*d[:,None]).ravel()); H.data.update()
m=duz_mat('buz'); H.data.materials.append(m)
for p in H.data.polygons: p.use_smooth=True
# önden bakılan yükseklik alanı: tek parça doku, dikiş yok
from mathutils.bvhtree import BVHTree
bv=BVHTree.FromObject(H,bpy.context.evaluated_depsgraph_get()); st=max(W,HH)/230; nx,nz=int(W*1.12/st),int((HH*1.35+.6)/st); b2=bmesh.new(); G={}
for i in range(nx+1):
    for k in range(nz+1):
        x,z=-W*.56+i*st,-.6+k*st; p,_,_,_=bv.ray_cast(Vector((x,-9,z)),Vector((0,1,0)))
        if p: G[i,k]=b2.verts.new(p)
for (i,k),v0 in list(G.items()):
    q=[G.get(t) for t in ((i,k),(i+1,k),(i+1,k+1),(i,k+1))]
    if all(q): b2.faces.new(q)
bmesh.ops.delete(b2,geom=[v for v in b2.verts if not v.link_faces],context='VERTS'); me=bpy.data.meshes.new('l'); b2.to_mesh(me); b2.free(); L=bpy.data.objects.new('low',me); s.collection.objects.link(L); L.data.materials.append(duz_mat('dl'))
azalt(L,hedef); X=[v.co for v in L.data.vertices]; x0,x1=min(c.x for c in X),max(c.x for c in X); z0,z1=min(c.z for c in X),max(c.z for c in X); uvl=L.data.uv_layers.new(name='uv')
for lp in L.data.loops: c=L.data.vertices[lp.vertex_index].co; uvl.data[lp.index].uv=(.01+.98*(c.x-x0)/(x1-x0),.01+.98*(c.z-z0)/(z1-z0))
for p in L.data.polygons: p.use_smooth=True
print('buz',tri(H),tri(L))
N,A,I,P=resim('n',S,S,True),resim('a',S,S,True),resim('i',S,S,True),resim('p',S,S,True,True)
pisir('NORMAL',L,[H],N,.25,.6); L.visible_diffuse=L.visible_shadow=False; s.world.light_settings.distance=3; pisir('AO',L,[H],A,.25,.6,samples=24)
# ışık geçirme: yüzeyin içe doğru açıklığı (ince yer açık, kalın yer koyu)
nt=m.node_tree; o=[x for x in nt.nodes if x.type=='OUTPUT_MATERIAL'][0]; e=nt.nodes.new('ShaderNodeEmission'); ao=nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.inside=True; ao.only_local=True; ao.inputs['Distance'].default_value=.9; ao.samples=12; nt.links.new(ao.outputs['AO'],e.inputs[0]); nt.links.new(e.outputs[0],o.inputs[0]); pisir('EMIT',L,[H],I,.25,.6,samples=6)
# konum (boy ve gürültü renge katılsın): x,y,z 0-1
g=nt.nodes.new('ShaderNodeNewGeometry'); vm=nt.nodes.new('ShaderNodeVectorMath'); vm.operation='MULTIPLY_ADD'; vm.inputs[1].default_value=(1/W,.2,1/HH/1.3); vm.inputs[2].default_value=(.5,.5,.1); nt.links.new(g.outputs['Position'],vm.inputs[0]); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); s2=nt.nodes.new('ShaderNodeSeparateXYZ'); cb=nt.nodes.new('ShaderNodeCombineXYZ'); mm=nt.nodes.new('ShaderNodeMath'); mm.operation='MULTIPLY_ADD'; mm.inputs[1].default_value=.5; mm.inputs[2].default_value=.5; nt.links.new(vm.outputs[0],sp.inputs[0]); nt.links.new(g.outputs['Normal'],s2.inputs[0]); nt.links.new(s2.outputs[2],mm.inputs[0]); nt.links.new(sp.outputs[0],cb.inputs[0]); nt.links.new(mm.outputs[0],cb.inputs[1]); nt.links.new(sp.outputs[2],cb.inputs[2]); nt.links.new(cb.outputs[0],e.inputs[0]); pisir('EMIT',L,[H],P,.25,.6,samples=1)
for im,k in ((N,'n'),(A,'a'),(I,'i')): kaydet(im,f'/tmp/bl/out/{ad}_{k}.png')
px=np.empty(S*S*4,'f4'); P.pixels.foreach_get(px); np.save(f'/tmp/bl/out/{ad}_p.npy',px.reshape(S,S,4)[::-1,:,:3])
me=L.data; me.calc_loop_triangles(); uv=me.uv_layers.active.data
np.savez(f'/tmp/bl/out/{ad}.npz',v=np.array([v.co[:] for v in me.vertices],'f4'),nr=np.array([v.normal[:] for v in me.vertices],'f4'),t=np.array([t.vertices[:] for t in me.loop_triangles],'i4'),tl=np.array([t.loops[:] for t in me.loop_triangles],'i4'),uv=np.array([u.uv[:] for u in uv],'f4'))
