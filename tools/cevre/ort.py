import bpy, bmesh, math, os, numpy as np
from mathutils import Vector, noise
def bos():
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=16; s.cycles.use_denoising=False
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; return s
def sec(*L):
    bpy.ops.object.select_all(action='DESELECT')
    for o in L: o.select_set(True)
    bpy.context.view_layer.objects.active=L[-1]
def yukle(a):
    once=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'/tmp/ph/{a}/{a}.gltf'); M=[o for o in bpy.data.objects if o not in once and o.type=='MESH']
    sec(*M); 
    if len(M)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); o.name=a; return o
def kopya(o,ad):
    k=o.copy(); k.data=o.data.copy(); k.name=ad; bpy.context.scene.collection.objects.link(k); return k
def tri(o): return sum(len(p.vertices)-2 for p in o.data.polygons)
def mod(o,tip,**kw):
    sec(o); m=o.modifiers.new('m',tip)
    for k,v in kw.items(): setattr(m,k,v)
    bpy.ops.object.modifier_apply(modifier='m')
def azalt(o,hedef):
    for _ in range(5):
        c=tri(o)
        if c<=hedef*1.06: break
        mod(o,'DECIMATE',ratio=hedef/c,use_collapse_triangulate=True)
def resim(ad,w,h,veri=False,flo=False):
    im=bpy.data.images.new(ad,w,h,alpha=False,float_buffer=flo); 
    if veri: im.colorspace_settings.name='Non-Color'
    return im
def hedefle(o,im):
    for sl in o.material_slots:
        nt=sl.material.node_tree
        for n in nt.nodes: n.select=False
        n=nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); n.name='BAKE'; n.image=im; n.select=True; nt.nodes.active=n
def pisir(tip,low,high,im,ex=0.05,mx=0.15,samples=1,**kw):
    s=bpy.context.scene; s.cycles.samples=samples; hedefle(low,im); sec(*(high+[low])) if high else sec(low)
    b=s.render.bake; b.use_selected_to_active=bool(high); b.cage_extrusion=ex; b.max_ray_distance=mx; b.margin=6; b.use_clear=False
    if tip=='DIFFUSE': b.use_pass_direct=False; b.use_pass_indirect=False; b.use_pass_color=True
    bpy.ops.object.bake(type=tip,use_selected_to_active=bool(high),cage_extrusion=ex,max_ray_distance=mx,margin=6,use_clear=False,**kw)
def kaydet(im,yol): im.filepath_raw=yol; im.file_format='PNG'; im.save()
def duz_mat(ad,renk=(.5,.5,.5,1)):
    m=bpy.data.materials.new(ad); m.use_nodes=True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=renk; m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.9; return m
def cek(yol,objs,yon=(0,-1,.25),uz=2.4,w=900,h=600,ornek=24,gok=((.55,.72,1,1),.8),gunes=((.9,.15,.5),4)):
    s=bpy.context.scene; bg=s.world.node_tree.nodes['Background']; bg.inputs[0].default_value=gok[0]; bg.inputs[1].default_value=gok[1]
    l=bpy.data.objects.get('gns')
    if not l: l=bpy.data.objects.new('gns',bpy.data.lights.new('gns','SUN')); s.collection.objects.link(l)
    l.data.energy=gunes[1]; l.rotation_euler=gunes[0]
    c=bpy.data.objects.get('kam')
    if not c: c=bpy.data.objects.new('kam',bpy.data.cameras.new('kam')); s.collection.objects.link(c)
    s.camera=c
    for o in bpy.data.objects:
        if o.type=='MESH': o.hide_render=o not in objs
    P=[o.matrix_world@Vector(v) for o in objs for v in o.bound_box]; lo=Vector([min(p[i] for p in P) for i in range(3)]); hi=Vector([max(p[i] for p in P) for i in range(3)]); m=(lo+hi)/2; R=(hi-lo).length/2
    c.location=m+Vector(yon).normalized()*R*uz; c.rotation_euler=(m-c.location).to_track_quat('-Z','Y').to_euler(); c.data.clip_end=1000
    s.cycles.samples=ornek; s.render.resolution_x=w; s.render.resolution_y=h; s.render.filepath=yol; bpy.ops.render.render(write_still=True)
    for o in bpy.data.objects: o.hide_render=False
