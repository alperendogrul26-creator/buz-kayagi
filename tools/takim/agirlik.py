import sys; sys.path.insert(0,'/tmp/k/oy'); import bpy,numpy as np; from iskelet import *; from mathutils import Vector
z=np.load('/tmp/k/oy/govde2.npz'); Q,i=np.unique(np.round(z['P'],6),axis=0,return_inverse=True); G=i.ravel()[z['F']]; G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]; Q=Q+[0,.034,0]
bpy.ops.wm.read_factory_settings(use_empty=True); B=lambda p: Vector((p[0],-p[2],p[1]))
me=bpy.data.meshes.new('b'); me.from_pydata([B(q) for q in Q],[],G.tolist()); o=bpy.data.objects.new('b',me); bpy.context.collection.objects.link(o)
ar=bpy.data.armatures.new('a'); ao=bpy.data.objects.new('a',ar); bpy.context.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
son={'Head':(.003,1.85,.01)}; [son.update({s+'Hand':(sg*.375,.90,.07),s+'ToeBase':tuple(ky(sg,(0,.03,.14)))}) for sg,s in ((1,'Left'),(-1,'Right'))]
for k in AD: e=ar.edit_bones.new(k); e.head=B(J[k]); e.tail=B(J[UC[k]] if UC[k] else son[k])
for k in AD:
    if PAR[k]: ar.edit_bones[k].parent=ar.edit_bones[PAR[k]]
bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
W=np.zeros((len(Q),len(AD))); gi={g.index:AD.index(g.name) for g in o.vertex_groups}
for v in me.vertices:
    for g in v.groups: W[v.index,gi[g.group]]=g.weight
print('ağırlıksız',(W.sum(1)<.01).sum(),'/',len(Q)); np.savez('/tmp/k/oy/agirlik.npz',Q=Q,W=W)
for k,a in zip(AD,W.sum(0)): print(k,round(a),end=' ')
