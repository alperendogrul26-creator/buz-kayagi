import bpy, numpy as np
bpy.ops.wm.open_mainfile(filepath="/tmp/hy/rigged_hq.blend")
o=bpy.data.objects["Body"]; me=o.data
W=np.load('/tmp/hy/W.npy'); P=np.load('/tmp/hy/P.npy')
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
x,y,z=P[:,0],P[:,1],P[:,2]
head=np.clip(W[:,0]*1.6,0,1)
face=ss(1.69,1.665,y)*ss(0.02,0.06,z)*ss(0.1,0.08,np.abs(x))
lens=ss(1.655,1.67,y)*ss(1.785,1.77,y)*ss(0.05,0.08,z)
R=head*(1-face)*(1-lens)*ss(1.625,1.655,y); G=head*lens; B=np.clip(W[:,1]*1.3,0,1)
A=np.clip(1-head-B-np.clip(W[:,2]*1.3,0,1),0,1)
ca=me.color_attributes.new("Region",'FLOAT_COLOR','POINT')
for i in range(len(me.vertices)): ca.data[i].color=(R[i],G[i],B[i],A[i])
me.color_attributes.active_color=ca
for i in bpy.data.images: pass
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath="/tmp/hy/skier_ai_r.glb",export_format='GLB',use_selection=True,export_skins=True,export_animations=False,export_image_format='JPEG',export_jpeg_quality=90,export_vertex_color='ACTIVE',export_all_vertex_colors=False)
print("face verts",(face>0.5).sum(),"lens",(lens>0.5).sum(),"glove",(B>0.5).sum(),"clothes",(A>0.5).sum(),"helmet",(R>0.5).sum())
