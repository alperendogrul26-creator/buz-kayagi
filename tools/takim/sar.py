import sys,time; sys.path.insert(0,'/tmp/k'); import numpy as np,trimesh,pymeshlab as ml
t=time.time(); m=list(trimesh.load('gd/govde.glb',process=False).geometry.values())[0]
Q,i=np.unique(np.round(m.vertices,6),axis=0,return_inverse=True); G=i.ravel()[m.faces]; G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
d=np.linalg.norm(np.ptp(Q,axis=0)); a,o=float(sys.argv[1]),float(sys.argv[2])
ms=ml.MeshSet(); ms.add_mesh(ml.Mesh(vertex_matrix=Q.astype(float),face_matrix=G.astype(np.int32)))
ms.generate_alpha_wrap(alpha=ml.PercentageValue(a/d*100),offset=ml.PercentageValue(o/d*100)); c=ms.current_mesh(); print(c.vertex_number(),c.face_number(),round(time.time()-t,1)); np.savez(sys.argv[3],V=c.vertex_matrix(),F=c.face_matrix())
