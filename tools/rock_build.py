# Poly Haven (CC0) taranmış kayaları telefon için sadeleştirir ve tek GLB'de toplar.
# Kullanım: python3 rock_build.py <kaynak_klasör> <çıktı.glb> isim1 isim2 ...
import sys, bpy, os
src, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]
bpy.ops.wm.read_factory_settings(use_empty=True)
TARGET = 1400
for i, n in enumerate(names):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{src}/{n}/{n}_1k.gltf')
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    for _ in range(4):
        cur = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if cur <= TARGET * 1.1: break
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = TARGET / cur; m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='dec')
    o.name = o.data.name = f'R{i}'
    # dokuları 512'ye küçült
    for mat in o.data.materials:
        mat.name = f'R{i}'
        for nd in mat.node_tree.nodes:
            if nd.type == 'TEX_IMAGE' and nd.image:
                im = nd.image
                if im.size[0] > 512: im.scale(512, 512)
                im.file_format = 'JPEG'
    for p in [x for x in bpy.data.objects if x not in before and x is not o]:
        bpy.data.objects.remove(p)
    print(n, 'tris', tris, '->', sum(len(p.vertices) - 2 for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=80, export_apply=True, export_yup=True)
print(os.path.getsize(out))
