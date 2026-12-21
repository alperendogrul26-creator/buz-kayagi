import bpy, numpy as np, bmesh
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="/tmp/hy/in.glb")
o=[o for o in bpy.data.objects if o.type=='MESH'][0]
o.name="Body"; o.data.name="Body"
for e in [x for x in bpy.data.objects if x.type=='EMPTY']:
    o.parent=None
bpy.context.view_layer.objects.active=o; o.select_set(True)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
V=np.array([v.co[:] for v in o.data.vertices]); z0=V[:,2].min(); H0=V[:,2].max()-z0
S=1.85/H0
for v in o.data.vertices: v.co=Vector(((v.co.x)*S,(v.co.y)*S,(v.co.z-z0)*S))
o.data.update()
# merge duplicate verts then decimate
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0005); bpy.ops.object.mode_set(mode='OBJECT')
d=o.modifiers.new("dec","DECIMATE"); d.ratio=0.45; bpy.ops.object.modifier_apply(modifier="dec")
print("faces",len(o.data.polygons),"verts",len(o.data.vertices))
H=1.85
def P(x,y,z): return Vector((x*S*0+x, y, z*H))
J={}
J['Hips']=(0,0.01,0.525); J['Spine']=(0,0.01,0.58); J['Spine1']=(0,0.01,0.645); J['Spine2']=(0,0.01,0.71)
J['Neck']=(0,0.02,0.83); J['Head']=(0,0.0,0.865); J['HeadTop_End']=(0,0.0,0.99)
for s,n in((1,'Left'),(-1,'Right')):
    J[n+'Shoulder']=(s*0.04,0.01,0.80); J[n+'Arm']=(s*0.175,0.02,0.79); J[n+'ForeArm']=(s*0.29,0.02,0.675)
    J[n+'Hand']=(s*0.345,0.0,0.565); J[n+'HandEnd']=(s*0.375,-0.02,0.45)
    J[n+'UpLeg']=(s*0.095,0.0,0.50); J[n+'Leg']=(s*0.155,0.02,0.27); J[n+'Foot']=(s*0.165,0.03,0.07)
    J[n+'ToeBase']=(s*0.17,-0.09,0.02); J[n+'Toe_End']=(s*0.17,-0.18,0.02)
# shrink factor: model x-extents measured in original units -> scale
def pos(k):
    x,y,zf=J[k]; return Vector((x*S,y*S,zf*H))
arm=bpy.data.armatures.new("Armature"); ao=bpy.data.objects.new("Armature",arm); bpy.context.collection.objects.link(ao)
bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
chain=[('Hips','Spine',None),('Spine','Spine1','Hips'),('Spine1','Spine2','Spine'),('Spine2','Neck','Spine1'),('Neck','Head','Spine2'),('Head','HeadTop_End','Neck')]
for n in('Left','Right'):
    chain+=[(n+'Shoulder',n+'Arm','Spine2'),(n+'Arm',n+'ForeArm',n+'Shoulder'),(n+'ForeArm',n+'Hand',n+'Arm'),(n+'Hand',n+'HandEnd',n+'ForeArm'),
            (n+'UpLeg',n+'Leg','Hips'),(n+'Leg',n+'Foot',n+'UpLeg'),(n+'Foot',n+'ToeBase',n+'Leg'),(n+'ToeBase',n+'Toe_End',n+'Foot')]
eb={}
for b,t,p in chain:
    e=arm.edit_bones.new("mixamorig:"+b); e.head=pos(b); e.tail=pos(t)
    if b=='Hips': e.tail=pos('Spine')
    eb[b]=e
for b,t,p in chain:
    if p: eb[b].parent=eb[p]; eb[b].use_connect=False
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
zero=sum(1 for v in o.data.vertices if not any(g.weight>0.01 for g in v.groups))
print("unweighted",zero,"of",len(o.data.vertices))
bpy.ops.wm.save_as_mainfile(filepath="/tmp/hy/rigged.blend")
