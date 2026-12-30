# taranmış kaya yüzü -> az üçgenli yüz + çıkıntılarında duran kar; doku 1024'lük kare
import sys; sys.path.insert(0,'/tmp/bl'); from ort import *
a,hedef,ES,KO,S=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]),float(sys.argv[4]),int(sys.argv[5]); s=bos()
H=yukle(a); mod(H,'WELD',merge_threshold=.0005); print(a,tri(H))
L=kopya(H,'low'); azalt(L,hedef)
for p in L.data.polygons: p.use_smooth=True
# kar: yukarı bakan yüzler kalınlaşır, birleşir, yumuşar
K=kopya(H,'kar'); mod(K,'DECIMATE',ratio=min(1,90000/tri(K)))
bm=bmesh.new(); bm.from_mesh(K.data); bm.normal_update()
bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.normal.z<ES+0.2*noise.noise(f.calc_center_median()*0.5)],context='FACES')
# küçük adacıklar atılır
bm.faces.ensure_lookup_table(); gor=set(); sil=[]
for f in bm.faces:
    if f in gor: continue
    ad=[f]; gor.add(f); i=0
    while i<len(ad):
        for e in ad[i].edges:
            for g in e.link_faces:
                if g not in gor: gor.add(g); ad.append(g)
        i+=1
    if sum(x.calc_area() for x in ad)<KO*KO*16: sil+=ad
bmesh.ops.delete(bm,geom=sil,context='FACES'); bm.to_mesh(K.data); bm.free()
mod(K,'SOLIDIFY',thickness=KO*1.6,offset=0.0); mod(K,'REMESH',mode='VOXEL',voxel_size=KO*0.3); mod(K,'SMOOTH',factor=0.6,iterations=7); mod(K,'DISPLACE',strength=KO*0.25,mid_level=0)
for p in K.data.polygons: p.use_smooth=True
K.data.materials.clear(); K.data.materials.append(duz_mat('kar',(.86,.9,.97,1)))
print('low',tri(L),'kar',tri(K))
# pişirme
D,N,A,M=resim('d',S,S),resim('n',S,S,True),resim('a',S,S,True),resim('m',S,S,True)
lm=L.data.materials[0].copy(); L.data.materials[0]=lm
R=max(L.dimensions)
ex=KO*2.2; mx=KO*5
pisir('DIFFUSE',L,[H,K],D,ex,mx); pisir('NORMAL',L,[H,K],N,ex,mx)
L.visible_diffuse=L.visible_shadow=False; s.world.light_settings.distance=R*.3; pisir('AO',L,[H,K],A,ex,mx,samples=24); L.visible_diffuse=L.visible_shadow=True
def isik(m,v):
    n=m.node_tree; e=n.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(v,v,v,1); o=[x for x in n.nodes if x.type=='OUTPUT_MATERIAL'][0]; n.links.new(e.outputs[0],o.inputs[0])
for m in H.data.materials: isik(m,0)
isik(K.data.materials[0],1); pisir('EMIT',L,[H,K],M,ex,mx)
for im,k in ((D,'d'),(N,'n'),(A,'a'),(M,'m')): kaydet(im,f'/tmp/bl/out/{a}_{k}.png')
import json; me=L.data; me.calc_loop_triangles(); uv=me.uv_layers.active.data
np.savez(f'/tmp/bl/out/{a}.npz',v=np.array([v.co[:] for v in me.vertices],'f4'),nr=np.array([v.normal[:] for v in me.vertices],'f4'),t=np.array([t.vertices[:] for t in me.loop_triangles],'i4'),tl=np.array([t.loops[:] for t in me.loop_triangles],'i4'),uv=np.array([u.uv[:] for u in uv],'f4'))
nt=lm.node_tree
for n in list(nt.nodes): nt.nodes.remove(n)
o=nt.nodes.new('ShaderNodeOutputMaterial'); b=nt.nodes.new('ShaderNodeBsdfPrincipled'); t=nt.nodes.new('ShaderNodeTexImage'); t.image=D; tn=nt.nodes.new('ShaderNodeTexImage'); tn.image=N; nm=nt.nodes.new('ShaderNodeNormalMap'); b.inputs['Roughness'].default_value=.9
nt.links.new(t.outputs[0],b.inputs['Base Color']); nt.links.new(tn.outputs[0],nm.inputs['Color']); nt.links.new(nm.outputs[0],b.inputs['Normal']); nt.links.new(b.outputs[0],o.inputs[0])
bpy.data.objects.remove(H); bpy.data.objects.remove(K); bpy.ops.wm.save_as_mainfile(filepath=f'/tmp/bl/out/{a}.blend')
cek(f'/tmp/bl/out/{a}_on.png',[L])
cek(f'/tmp/bl/out/{a}_yan.png',[L],yon=(.8,-1,.35))
