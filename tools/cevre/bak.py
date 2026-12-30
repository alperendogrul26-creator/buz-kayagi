import bpy,sys,math,os
from mathutils import Vector
a=sys.argv[1]; bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f'/tmp/ph/{a}/{a}.gltf')
M=[o for o in bpy.data.objects if o.type=='MESH']
lo=Vector((1e9,)*3); hi=Vector((-1e9,)*3); n=0
for o in M:
    n+=len(o.data.polygons)
    for c in o.bound_box:
        w=o.matrix_world@Vector(c); lo=Vector(map(min,lo,w)); hi=Vector(map(max,hi,w))
c=(lo+hi)/2; R=(hi-lo).length/2
s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=12; s.cycles.use_denoising=False; s.render.resolution_x=480; s.render.resolution_y=360
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.75,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
l=bpy.data.objects.new('g',bpy.data.lights.new('g','SUN')); l.data.energy=4; l.rotation_euler=(.8,.3,.5); s.collection.objects.link(l)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera=cam
print(a,n,[round(x,1) for x in lo],[round(x,1) for x in hi],[o.name for o in M])
for i,(x,y) in enumerate([(0,-1),(1,0),(0,1),(-1,0)]):
    cam.location=c+Vector((x,y,.25)).normalized()*R*2.6; cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler(); s.render.filepath=f'/tmp/bl/{a}_{i}.png'; bpy.ops.render.render(write_still=True)
