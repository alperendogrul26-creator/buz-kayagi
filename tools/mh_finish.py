import bpy, bmesh, sys
bpy.ops.wm.open_mainfile(filepath="/tmp/mhb/human.blend")
bm=bpy.data.objects["Human"]; rig=bpy.data.objects["Human.rig"]

arm=[m for m in bm.modifiers if m.type=='ARMATURE'][0]; arm.show_viewport=False
dg=bpy.context.evaluated_depsgraph_get()
me=bpy.data.meshes.new_from_object(bm.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg)
old=bm.data; bm.shape_key_clear() if bm.data.shape_keys else None
bm.data=me
for m in list(bm.modifiers):
    if m.type!='ARMATURE': bm.modifiers.remove(m)
arm.show_viewport=True
print("verts after",len(me.vertices))
# bone groups
names={g.index:g.name for g in bm.vertex_groups}
nb=rig.data.bones["mixamorig:Neck"]; hb=rig.data.bones["mixamorig:Head"]
neckZ=nb.head_local.z+0.55*(hb.head_local.z-nb.head_local.z)
print("neckZ",neckZ,nb.head_local.z,hb.head_local.z)
def part(bn):
    b=bn.replace("mixamorig:","")
    if b=="Head" or b=="Neck": return "Skin"
    if "Hand" in b: return "Gloves"
    if "Foot" in b or "Toe" in b: return "Footwear"
    if b in("Hips",) or "UpLeg" in b or b.endswith("Leg"): return "Outfit_Bottom"
    return "Outfit_Top"
bonenames=set(b.name for b in rig.data.bones)
vpart={}
for v in me.vertices:
    acc={}
    for g in v.groups:
        n=names[g.group]
        if n in bonenames: acc[part(n)]=acc.get(part(n),0)+g.weight
    vpart[v.index]=max(acc,key=acc.get) if acc else "Outfit_Top"
# split by face majority
import collections
bpy.context.view_layer.objects.active=bm
mats={}
for p in ["Skin","Gloves","Footwear","Outfit_Top","Outfit_Bottom"]:
    m=bpy.data.materials.new(p); m.use_nodes=True; mats[p]=m; bm.data.materials.append(m)
order=list(mats); off=len(bm.data.materials)-len(order)
for f in me.polygons:
    c=collections.Counter(vpart[i] for i in f.vertices)
    p=c.most_common(1)[0][0]
    cz=f.center.z
    if p in("Skin","Outfit_Top"):
        p="Skin" if (cz>neckZ and abs(f.center.x)<0.13) else ("Outfit_Top" if p=="Skin" else p)
    # neck: head weighted but below jaw -> keep as skin only if all verts skin
    f.material_index=order.index(p)+off
skin=mats["Skin"].node_tree.nodes["Principled BSDF"]
skin.inputs["Base Color"].default_value=(1,1,1,1); vc=mats["Skin"].node_tree.nodes.new("ShaderNodeVertexColor"); vc.layer_name="Col"; mats["Skin"].node_tree.links.new(vc.outputs[0],skin.inputs["Base Color"]); skin.inputs["Roughness"].default_value=0.5

import math, random
from mathutils import Vector
lipg=bm.vertex_groups["lips"].index; earg=bm.vertex_groups["ears"].index
lw={}; ew={}
for v in me.vertices:
    for g in v.groups:
        if g.group==lipg: lw[v.index]=g.weight
        if g.group==earg: ew[v.index]=g.weight
lc=sum((me.vertices[i].co for i in lw),Vector())/len(lw)
headv=[v for v in me.vertices if v.co.z>neckZ and abs(v.co.x)<0.13]
nose=min((v for v in headv if abs(v.co.x)<0.006),key=lambda v:v.co.y).co.copy()
cy=sum(v.co.y for v in headv)/len(headv)
chin=min(v.co.z for v in headv if abs(v.co.x)<0.01 and v.co.y<cy-0.04)
print("lips",lc,"nose",nose,"chin",chin)
ca=me.color_attributes.new("Col",'FLOAT_COLOR','POINT')
def g(d,s): return math.exp(-(d*d)/(2*s*s))
def sm(a,b,x): t=max(0,min(1,(x-a)/(b-a))); return t*t*(3-2*t)
random.seed(3)
for v in me.vertices:
    p=v.co; c=[0.78,0.57,0.47]
    n=random.uniform(-0.02,0.02); c=[x+n for x in c]
    front=sm(cy-0.02,cy-0.07,p.y)
    for sx in(-1,1):
        r=g((Vector((sx*0.042,0,(nose.z+lc.z)/2+0.012))-Vector((p.x,0,p.z))).length,0.022)*front
        c=[c[0]*(1-0.3*r)+0.80*0.3*r,c[1]*(1-0.3*r)+0.46*0.3*r,c[2]*(1-0.3*r)+0.42*0.3*r]
    r=g((p-nose).length,0.012)*0.25
    c=[c[0]*(1-r)+0.80*r,c[1]*(1-r)+0.48*r,c[2]*(1-r)+0.43*r]
    st=front*sm(nose.z-0.004,nose.z-0.018,p.z)*sm(chin-0.035,chin+0.005,p.z)
    st*=0.55+0.45*sm(0.02,0.05,abs(p.x)) if p.z>lc.z+0.008 else 1
    st*=0.62*(0.75+0.25*random.random())
    c=[c[0]*(1-st)+0.34*st,c[1]*(1-st)+0.27*st,c[2]*(1-st)+0.24*st]
    l=lw.get(v.index,0); l=min(1,l*1.2)
    l*=0.6; c=[c[0]*(1-l)+0.68*l,c[1]*(1-l)+0.44*l,c[2]*(1-l)+0.40*l]
    e=ew.get(v.index,0)*0.3
    c=[c[0]*(1-e)+0.80*e,c[1]*(1-e)+0.50*e,c[2]*(1-e)+0.45*e]
    ca.data[v.index].color=(c[0]**2.2,c[1]**2.2,c[2]**2.2,1)
bpy.ops.object.select_all(action='DESELECT'); bm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
for o in list(bpy.data.objects):
    if o.type!='MESH': continue
    p=o.data.materials[o.active_material_index if False else 0].name if len(o.data.materials) else "?"
    # find used material
    used=set(pl.material_index for pl in o.data.polygons); p=o.data.materials[list(used)[0]].name
    o.name=p
    # strip unused slots
    for i in reversed(range(len(o.data.materials))):
        if i not in used: o.data.materials.pop(index=i)
    # drop non-bone vertex groups
    for g in list(o.vertex_groups):
        if g.name not in bonenames: o.vertex_groups.remove(g)
    r={"Outfit_Top":0.6,"Outfit_Bottom":0.55,"Gloves":0.55,"Footwear":0.25,"Skin":1.0}[p]
    d=o.modifiers.new("dec","DECIMATE"); d.ratio=r
    bpy.context.view_layer.objects.active=o
    bpy.ops.object.modifier_move_to_index(modifier="dec",index=0)
    bpy.ops.object.modifier_apply(modifier="dec")
    bpy.ops.object.shade_smooth()
    print(p,len(o.data.vertices),len(o.data.polygons))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath="/tmp/mhb/human.glb",export_format='GLB',use_selection=True,export_skins=True,export_animations=False,export_morph=False,export_apply=False,export_vertex_color='ACTIVE')
bpy.ops.wm.save_as_mainfile(filepath="/tmp/mhb/human_fin.blend")
