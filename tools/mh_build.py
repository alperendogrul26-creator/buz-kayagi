import sys, bpy, addon_utils, importlib
addon_utils.enable("bl_ext.user_default.mpfb", default_set=True)
P="bl_ext.user_default.mpfb.services."
HS=importlib.import_module(P+"humanservice").HumanService
macro={"gender":1.0,"age":0.5,"muscle":0.68,"weight":0.5,"proportions":0.85,"height":0.62,"cupsize":0.5,"firmness":0.5,
 "race":{"asian":0.1,"caucasian":0.8,"african":0.1}}
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bm=HS.create_human(macro_detail_dict=macro)
print("verts",len(bm.data.vertices),"groups",len(bm.vertex_groups))
print(sorted(g.name for g in bm.vertex_groups if not g.name.startswith(("joint-","helper-"))))
HS.set_character_skin(None,bm,skin_type="LAYERED")
print("mats",[m.name for m in bm.data.materials])
rig=HS.add_builtin_rig(bm,"mixamo")
print("bones",[b.name for b in rig.data.bones])
if 0:
    eyes=HS.add_mhclo_asset("/tmp/mh/makehuman/data/eyes/low-poly/low-poly.mhclo",bm,asset_type="Eyes",subdiv_levels=0,material_type="MAKESKIN")
    print("eyes",eyes.name,len(eyes.data.vertices))

print([ (o.name,o.type) for o in bpy.data.objects])
print("shapekeys", bm.data.shape_keys and len(bm.data.shape_keys.key_blocks))
bpy.ops.wm.save_as_mainfile(filepath="/tmp/mhb/human.blend")
