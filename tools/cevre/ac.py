# dikey akan biçimler için doku açılımı: yüzler ön / sol / sağ bakışa ayrılır, her ada kendi bakışından düz izdüşümle açılır,
# üst üste binen yerler ayrı adaya geçer. Çizgiler dokuda da dikey kalır, yan yüzlerde uzama olmaz.
from ort import *
from collections import deque
def ac(L,hucre=.035,pay=.0025):
    me=L.data; bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bm.normal_update(); n=len(bm.faces)
    D=[Vector((0,-1,0)),Vector((-.92,-.39,0)),Vector((.92,-.39,0)),Vector((0,-.35,.94)),Vector((0,-.35,-.94))]; EK=[.32,0,0,-.12,-.3]
    sab=[f.material_index==1 for f in bm.faces]
    kom=[[g.index for e in f.edges for g in e.link_faces if g is not f] for f in bm.faces]; sk=[[f.normal.dot(d)+e for d,e in zip(D,EK)] for f in bm.faces]; al=[f.calc_area() for f in bm.faces]; et=[max(range(5),key=lambda k:s[k]) for s in sk]
    for _ in range(8):
        y=et[:]
        for i in range(n):
            if sab[i]: y[i]=0; continue
            p=[sk[i][k]*1.1 if sk[i][k]-EK[k]>.28 else -9 for k in range(5)]
            for j in kom[i]: p[et[j]]+=.55
            y[i]=max(range(5),key=lambda k:p[k])
        et=y
    def eks(k): d=D[k]; r=Vector((0,0,1)) if abs(d.z)<.5 else Vector((0,1,0)); u=r.cross(d).normalized(); return -u if False else u,d.cross(r.cross(d).normalized())
    E=[eks(k) for k in range(5)]
    def iz(i,k): return [(l.vert.co.dot(E[k][0]),l.vert.co.dot(E[k][1])) for l in bm.faces[i].loops]
    def hc(i,k):
        a,b,c=iz(i,k)[:3]; cx,cy=(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3; m=max(math.dist(a,b),math.dist(b,c),math.dist(a,c)); q=max(2,int(m/hucre)); S=set()
        for u in range(q+1):
            for v in range(q+1-u): w=q-u-v; x=(a[0]*u+b[0]*v+c[0]*w)/q; y=(a[1]*u+b[1]*v+c[1]*w)/q; S.add((round((cx+(x-cx)*.86)/hucre),round((cy+(y-cy)*.86)/hucre)))
        return S
    ada=[-1]*n; A=[]
    ver=[{v.index for v in f.verts} for f in bm.faces]
    def sig(i,a):
        G=a['g']; 
        for h in hc(i,a['k']):
            for j in G.get(h,()):
                if not ver[i]&ver[j]: return False
        return True
    def koy(i,a,no):
        ada[i]=no; a['f'].append(i)
        for h in hc(i,a['k']): a['g'].setdefault(h,[]).append(i)
    for i0 in sorted(range(n),key=lambda i:-al[i]):
        if ada[i0]>=0: continue
        a={'k':et[i0],'g':{},'f':[]}; A.append(a); no=len(A)-1; koy(i0,a,no); q=deque([i0])
        while q:
            i=q.popleft()
            for j in kom[i]:
                if ada[j]<0 and et[j]==a['k'] and sig(j,a): koy(j,a,no); q.append(j)
    for _ in range(4): # kırıntı adalar komşuya katılır
        for no,a in enumerate(A):
            if not 0<len(a['f'])<=5: continue
            for i in a['f'][:]:
                for b in sorted({ada[j] for j in kom[i]}-{no},key=lambda b:-len(A[b]['f'])):
                    if len(A[b]['f'])>len(a['f']) and bm.faces[i].normal.dot(D[A[b]['k']])>.12 and sig(i,A[b]): a['f'].remove(i); koy(i,A[b],b); break
    bm.free(); u=me.uv_layers.new(name='uv'); me.uv_layers.active=u; bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); ul=bm.loops.layers.uv['uv']; dolu=[a for a in A if a['f']]
    for no,a in enumerate(dolu):
        for i in a['f']:
            for l in bm.faces[i].loops: l[ul].uv=(l.vert.co.dot(E[a['k']][0])+no*60,l.vert.co.dot(E[a['k']][1]))
    bm.to_mesh(me); bm.free(); sec(L); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=False,margin=pay); bpy.ops.object.mode_set(mode='OBJECT')
    print('ada',len(dolu),'yüz',n,flush=True)
