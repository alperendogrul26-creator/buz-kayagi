# ışın izleyerek dört yönden: isin.py model.glb cikti.png [boy] [ön: 180 ise çevir]
import sys,numpy as np,trimesh; from PIL import Image; from trimesh.ray.ray_pyembree import RayMeshIntersector
def yukle(y):
    m=trimesh.load(y,process=False); return m if hasattr(m,'faces') else list(m.geometry.values())[0]
def ciz(m,yon,S=420,geri=0):
    V,F=np.asarray(m.vertices),np.asarray(m.faces); C=np.asarray(m.visual.vertex_colors)[:,:3]/255. if m.visual.kind=='vertex' else np.full((len(V),3),.6)
    fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); N=np.zeros_like(V)
    for i in range(3): N+=np.stack([np.bincount(F[:,i],fn[:,k],minlength=len(V)) for k in range(3)],1)
    N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12); R_=RayMeshIntersector(m); out=[]; ce=(V.min(0)+V.max(0))/2; b=np.ptp(V,axis=0).max()*1.05
    for ay,ax in yon:
        a,e=np.radians(ay+geri),np.radians(ax); R=np.array([[1,0,0],[0,np.cos(e),-np.sin(e)],[0,np.sin(e),np.cos(e)]])@np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]])
        g=(np.arange(S)+.5)/S-.5; x,y=np.meshgrid(g*b,-g*b); o=np.stack([x,y,np.full_like(x,2)],-1).reshape(-1,3)@R+ce; d=np.tile(np.array([0,0,-1.])@R,(len(o),1))
        loc,ri,ti=R_.intersects_location(o,d,multiple_hits=False); w=trimesh.triangles.points_to_barycentric(V[F[ti]],loc); n=(N[F[ti]]*w[...,None]).sum(1)@R.T; n/=np.linalg.norm(n,axis=1,keepdims=True); c=(C[F[ti]]*w[...,None]).sum(1); l=np.clip(n@np.array([.35,.55,.75]),0,1)*.8+.2
        A=np.full((S*S,3),.92); G=A.copy(); A[ri]=c*(.4+.75*l[:,None]); G[ri]=l[:,None]*.9; out.append(np.vstack([A.reshape(S,S,3),G.reshape(S,S,3)]))
    return np.hstack(out)
if __name__=='__main__':
    S=int(sys.argv[3]) if len(sys.argv)>3 else 420; g=int(sys.argv[4]) if len(sys.argv)>4 else 0
    Image.fromarray((ciz(yukle(sys.argv[1]),((0,0),(40,15),(90,0),(180,0),(0,89)),S,g).clip(0,1)*255).astype('u1')).save(sys.argv[2])
