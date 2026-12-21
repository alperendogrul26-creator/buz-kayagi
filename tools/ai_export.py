import bpy
bpy.ops.wm.open_mainfile(filepath="/tmp/hy/rigged.blend")
for i in bpy.data.images:
    print(i.name,i.size[:]); i.scale(1024,1024)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath="/tmp/hy/skier_ai.glb",export_format='GLB',use_selection=True,export_skins=True,export_animations=False,export_image_format='JPEG',export_jpeg_quality=85)
