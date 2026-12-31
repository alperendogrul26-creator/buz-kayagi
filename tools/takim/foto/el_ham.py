# ham sol eldiven: kapalı ağ
import numpy as np,trimesh,pymeshlab as ml
s=trimesh.load('/mnt/project-files/buz-kayagi/kayakci-lisans/kayakci-trellis2-ham.glb',process=False); m=list(s.geometry.values())[0]
V=np.asarray(m.vertices); F=np.asarray(m.faces); P=np.c_[-V[:,0],V[:,1]+.50072,-V[:,2]]*1.85; Q,i=np.unique(np.round(P,6),axis=0,return_inverse=True); T=i.ravel()[F]
for s_ in (1,-1):
    k=((Q[T][:,:,0]*s_>.25)&(Q[T][:,:,1]<1.14)&(Q[T][:,:,1]>.75)).all(1); t=trimesh.Trimesh(Q,T[k],process=False); t.remove_unreferenced_vertices(); d=np.linalg.norm(np.ptp(t.vertices,axis=0))
    ms=ml.MeshSet(); ms.add_mesh(ml.Mesh(vertex_matrix=np.asarray(t.vertices,float),face_matrix=np.asarray(t.faces,np.int32))); ms.generate_alpha_wrap(alpha=ml.PercentageValue(.004/d*100),offset=ml.PercentageValue(.0006/d*100)); c=ms.current_mesh(); print(s_,c.face_number()); np.savez(f'/root/w/f/el_ham{s_}.npz',V=c.vertex_matrix(),F=c.face_matrix())
