# pişmiş parçayı dokusunu bozmadan daha az üçgene indirir; köşe normalleri ilk ağdan alınır (kabartı haritası tutarlı kalır): azalt.py <parça> <üçgen>
import sys; sys.path.insert(0,'/tmp/bl'); from ort import *; from mathutils.kdtree import KDTree
import shutil,os; a,h=sys.argv[1],int(sys.argv[2]); O=f'/tmp/bl/out/{a}'
if not os.path.exists(O+'_tam.npz'): shutil.copy(O+'.npz',O+'_tam.npz')
z=np.load(O+'_tam.npz'); s=bos(); me=bpy.data.meshes.new('m'); me.from_pydata(z['v'].tolist(),[],z['t'].tolist()); u=me.uv_layers.new(name='uv'); UV=z['uv'][z['tl'].ravel()]
assert len(me.loops)==len(UV); u.data.foreach_set('uv',UV.ravel()); o=bpy.data.objects.new('o',me); s.collection.objects.link(o)
kd=KDTree(len(z['v'])); [kd.insert(v,i) for i,v in enumerate(z['v'])]; kd.balance(); print(a,tri(o)); azalt(o,h); me=o.data; me.calc_loop_triangles(); print(tri(o),flush=True)
nr=[]
for v in me.vertices:
    n=Vector((0,0,0)); 
    for c,i,d in kd.find_n(v.co,3): n+=Vector(z['nr'][i])/(d+.01)
    nr.append(n.normalized()[:])
np.savez(O+'.npz',v=np.array([v.co[:] for v in me.vertices],'f4'),nr=np.array(nr,'f4'),t=np.array([t.vertices[:] for t in me.loop_triangles],'i4'),tl=np.array([t.loops[:] for t in me.loop_triangles],'i4'),uv=np.array([q.uv[:] for q in me.uv_layers['uv'].data],'f4'))
