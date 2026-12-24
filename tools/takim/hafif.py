# gövde ve botun hafif hâli: UV'yi koruyan sadeleştirme, normaller ayrıntılı yüzeyden
import trimesh,numpy as np,pymeshlab,sys
from PIL import Image
from scipy.spatial import cKDTree
def yuk(f):
    s=trimesh.load(f,process=False); return {n:g for n,g in s.geometry.items()}
def sade(m,hedef,q=.5):
    uv=np.asarray(m.visual.uv); ms=pymeshlab.MeshSet()
    # konumca aynı köşeler birleşsin, uv köşede (wedge) kalsın
    r=np.round(m.vertices,6); u,ix=np.unique(r,axis=0,return_inverse=True); ix=ix.ravel(); F=ix[m.faces]; ok=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])
    G=F[ok]; W0=uv[m.faces[ok]].reshape(-1,2); D=globals().get('YOL','/tmp/k/oy/_d'); Image.new('RGB',(64,64)).save(D+'.png'); open(D+'.mtl','w').write('newmtl a\nmap_Kd '+D.split('/')[-1]+'.png\n')
    with open(D+'.obj','w') as f:
        f.write('mtllib '+D.split('/')[-1]+'.mtl\n'+''.join('v %.7f %.7f %.7f\n'%tuple(p) for p in u)+''.join('vt %.7f %.7f\n'%tuple(p) for p in W0)+'usemtl a\n'+''.join('f %d/%d %d/%d %d/%d\n'%(a+1,3*i+1,b+1,3*i+2,c+1,3*i+3) for i,(a,b,c) in enumerate(G)))
    ms.load_new_mesh(D+'.obj')
    ms.meshing_decimation_quadric_edge_collapse_with_texture(targetfacenum=hedef,qualitythr=q,preservenormal=True,extratcoordw=1.,optimalplacement=True,preserveboundary=True,boundaryweight=2.)
    c=ms.current_mesh(); V,F=c.vertex_matrix(),c.face_matrix(); W=c.wedge_tex_coord_matrix().reshape(-1,3,2)
    key=np.c_[F.ravel(),np.round(W.reshape(-1,2)*8192)].astype(int); k,i,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); V2=V[k[:,0]]; U2=W.reshape(-1,2)[i]; F2=inv.ravel().reshape(-1,3)
    # normal: ayrıntılı yüzeyin en yakın noktasından (yön uyumlu)
    d,j=cKDTree(m.vertices).query(V2,k=6); vn=np.asarray(m.vertex_normals); fn=np.zeros_like(V2); n0=np.cross(V2[F2[:,1]]-V2[F2[:,0]],V2[F2[:,2]]-V2[F2[:,0]]); [np.add.at(fn,F2[:,a],n0) for a in range(3)]; pos,pi=np.unique(np.round(V2,6),axis=0,return_inverse=True); pi=pi.ravel(); acc=np.zeros_like(pos); np.add.at(acc,pi,fn); fn=acc[pi]; fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-9
    w=(1/(d+1e-4))*np.clip((vn[j]*fn[:,None]).sum(-1),0,1); N=(vn[j]*w[...,None]).sum(1); l=np.linalg.norm(N,axis=1,keepdims=True); N=np.where(l>1e-3,N/np.maximum(l,1e-6),fn)
    return trimesh.Trimesh(V2,F2,vertex_normals=N,visual=trimesh.visual.TextureVisuals(uv=U2),process=False)
if __name__=='__main__':
    m=yuk('gd/govde.glb')['govde']
    for t in (22000,15000):
        h=sade(m,t); print(t,len(h.faces),len(h.vertices)); s=trimesh.Scene(); s.add_geometry(h,geom_name='govde',node_name='govde'); s.export(f'oy/govde_{t}.glb')
