# kar parçaları: rüzgâr yontması saçak, kesme kar bloğu duvarı, kürenmiş topak yığını -> az üçgenli ağ + kabartı ve gölgede kalma haritası
# kullanım: kar.py sacak|sacak2|blok|topak <üçgen> <en> <boy> [resim]
import sys,random; sys.path.insert(0,'/tmp/bl'); from ort import *
ad,hedef,SW,SH=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]); s=bos(); random.seed(sum(map(ord,ad))); R=random.random; g=lambda *a:noise.noise(a)
def nesne(bm,ad): me=bpy.data.meshes.new(ad); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(ad,me); s.collection.objects.link(o); return o
def pur(o,f): # köşeleri normal yönünde oynat
    n=len(o.data.vertices); c=np.empty(n*3,'f4'); m=np.empty(n*3,'f4'); o.data.vertices.foreach_get('co',c); o.data.vertices.foreach_get('normal',m); c=c.reshape(-1,3); m=m.reshape(-1,3); d=np.array([f(Vector(q)) for q in c],'f4'); o.data.vertices.foreach_set('co',(c+m*d[:,None]).ravel()); o.data.update()
low=None
if ad.startswith('sacak'):
    W,HH,t0=(17,5.2,3.1) if ad=='sacak' else (11,6.6,9.4); NX,NS=int(W*22),190; bm=bmesh.new(); V=[]
    for i in range(NX+1):
        x=-W/2+W*i/NX; uc=max(0,1-(abs(x)/(W/2))**3.2); h=HH*uc**.75*(.80+.34*g(x*.17,t0,0)+.13*g(x*.55,t0,3)); tas=(.9+.9*g(x*.23,t0,7))*uc+.25*g(x*.8,t0,5)*uc; row=[]
        for k in range(NS+1):
            u=k/NS
            if u<.42: a=u/.42; y=-3.6*(1-a)**1.5*max(.2,uc)-.35; z=h*.90*a**1.25                      # içbükey ön yüz
            elif u<.56: a=(u-.42)/.14; y=-.35-tas*math.sin(a*math.pi*.5)*1.0; z=h*(.90-.045*math.sin(a*math.pi)*tas) # saçağın altı
            elif u<.64: a=(u-.56)/.08; an=-math.pi/2+a*math.pi; y=-.35-tas-.22*math.cos(an)*uc; z=h*.90+h*.05*(1+math.sin(an)) # yuvarlak dudak
            else: a=(u-.64)/.36; y=-.35-tas+(6.2+tas)*a; z=h*(1.0-.62*a**1.35)+.06*h*math.sin(a*3)
            row.append(bm.verts.new((x+.35*g(x*.4,z*.5,t0),y,z-.35)))
        V.append(row)
    for i in range(NX):
        for k in range(NS): bm.faces.new((V[i][k],V[i+1][k],V[i+1][k+1],V[i][k+1]))
    H=nesne(bm,'high')
    def d(c):
        kat=abs((c.z*1.9+.5*g(c.x*.18,c.z*.3,1)+.25*g(c.x*.9,2,c.z))%1-.5)*2; on=1 if c.y<-.3 else .25
        sas=g(c.x*.35+c.z*.5,c.y*.8,c.z*1.7+t0)                                                   # rüzgâr olukları
        return on*(.07*min(1,max(0,(kat-.72)/.28))*-1)+.16*sas+.07*abs(g(c.x*.8,c.y*2.4,c.z*2.6))+.025*g(c.x*4,c.y*4,c.z*6)
    pur(H,d); front=True
elif ad=='blok':
    W=9.7; L=[]; BW,BH,D=1.62,.80,1.15
    for j in range(-1,4):
        x=-W/2+(BW/2 if j%2 else 0)
        while x<W/2-.1:
            w=min(BW,W/2-x) if x+BW>W/2 else BW
            if not (j==3 and R()<.30) and w>.4:
                bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bw,bh,bd=w-.035-R()*.03,BH-.03-R()*.02,D*(.94+R()*.12)
                for v in bm.verts: v.co=Vector((v.co.x*bw,v.co.y*bd,v.co.z*bh))
                bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=11,use_grid_fill=True); o=nesne(bm,'b'); o.location=(x+w/2,(R()-.5)*.13,(j+.5)*BH); o.rotation_euler=((R()-.5)*.03,(R()-.5)*.03,(R()-.5)*.05); L.append(o)
            x+=w
    sec(*L); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); 
    low=[kopya(o,'l') for o in L]; bpy.ops.object.select_all(action='DESELECT')
    TON=[duz_mat(f't{i}',(*c,1)) for i,c in enumerate(((.80,.86,.96),(.86,.91,.98),(.92,.95,1.),(.96,.975,1.),(.74,.82,.94)))]
    for o in L:
        o.data.materials.append(random.choice(TON)); f=R()*50; sec(o); mod(o,'SMOOTH',factor=.5,iterations=9 if R()<.5 else 5)
        kes=1 if R()<.5 else 0
        pur(o,lambda c:.030*g(c.x*1.6+f,c.y*2,c.z*2)+.016*g(c.x*7,c.y*7+f,c.z*7)-(.02*max(0,math.sin((c.x*(.5 if kes else 1)+c.z)*17+f+2*g(c.x,c.z,f))) if c.y<0 else 0))
    sec(*L); bpy.ops.object.join(); H=bpy.context.view_layer.objects.active
    bm=bmesh.new() # oyundaki ağ: blok başına bir kutu (arka ve iç yüzler yok)
    for l in low:
        P=[v.co for v in l.data.vertices]; lo=[min(p[i] for p in P) for i in range(3)]; hi=[max(p[i] for p in P) for i in range(3)]; q=[[bm.verts.new((x,y,z)) for x in (lo[0],hi[0])] for y in (lo[1],hi[1]) for z in (lo[2],hi[2])]  # (y0z0,y0z1,y1z0,y1z1)
        bm.faces.new((q[0][0],q[0][1],q[1][1],q[1][0])); bm.faces.new((q[1][0],q[1][1],q[3][1],q[3][0]))
        if lo[2]>1.5 or lo[0]<-W/2+.2: bm.faces.new((q[2][0],q[0][0],q[1][0],q[3][0]))
        if lo[2]>1.5 or hi[0]>W/2-.2: bm.faces.new((q[0][1],q[2][1],q[3][1],q[1][1]))
        bpy.data.objects.remove(l)
    low=nesne(bm,'low'); front=False
else:
    L=[]
    for i in range(46):
        r=.12+R()**2*.34; x=(R()+R()-1)*1.9; y=(R()+R()-1)*.75; bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=4,radius=r); o=nesne(bm,'t'); f=R()*60
        for v in o.data.vertices: c=v.co; n=c.normalized(); k=1+.55*g(n.x*1.3+f,n.y*1.3,n.z*1.3)+.12*g(n.x*4,n.y*4+f,n.z*4); v.co=Vector((c.x*k*1.15,c.y*k,c.z*k*.85))
        o.location=(x,y,max(0,.30*(1-(x/1.9)**2)*(1-(y/.75)**2))+r*.25); o.rotation_euler=(R()*3,R()*3,R()*3); L.append(o)
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=40,v_segments=20,radius=1); o=nesne(bm,'z'); o.scale=(2.1,.95,.34); L.append(o)
    sec(*L); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); bpy.ops.object.join(); H=bpy.context.view_layer.objects.active; mod(H,'REMESH',mode='VOXEL',voxel_size=.02); mod(H,'SMOOTH',factor=.5,iterations=2)
    bm=bmesh.new(); bm.from_mesh(H.data); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z<-.12],context='VERTS'); bm.to_mesh(H.data); bm.free(); front=False
if ad!='blok': H.data.materials.clear(); H.data.materials.append(duz_mat('kar',(.9,.9,.9,1)))
for p in H.data.polygons: p.use_smooth=True
if low is None:
    low=kopya(H,'low'); azalt(low,hedef)
    for p in low.data.polygons: p.use_smooth=True
bm=bmesh.new(); bm.from_mesh(low.data); bmesh.ops.triangulate(bm,faces=bm.faces[:]); bm.normal_update(); bm.to_mesh(low.data); bm.free()
low.data.materials.clear(); low.data.materials.append(duz_mat('l')); u=low.data.uv_layers.new(name='uv'); low.data.uv_layers.active=u; print(ad,tri(H),tri(low),flush=True)
sec(low); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=0,correct_aspect=False); bpy.ops.object.mode_set(mode='OBJECT')
if SW!=SH:
    for q in low.data.uv_layers['uv'].data: q.uv=(q.uv[0]*SH/SW,q.uv[1])
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=False,margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
ex={'blok':.09,'topak':.10}.get(ad,.35); N,A=resim('n',SW,SH,True),resim('a',SW,SH,True); pisir('NORMAL',low,[H],N,ex,ex*2.4)
if ad=='blok': Dd=resim('d',SW,SH); pisir('DIFFUSE',low,[H],Dd,ex,ex*2.4); kaydet(Dd,f'/tmp/bl/out/{ad}_d.png')
low.visible_diffuse=low.visible_shadow=False; s.world.light_settings.distance={'blok':.5,'topak':.5}.get(ad,2.2); pisir('AO',low,[H],A,ex,ex*2.4,samples=24)
for im,k in ((N,'n'),(A,'a')): kaydet(im,f'/tmp/bl/out/{ad}_{k}.png')
me=low.data; me.calc_loop_triangles(); uv=me.uv_layers['uv'].data; ln=np.empty(len(me.loops)*3,'f4'); me.corner_normals.foreach_get('vector',ln)
np.savez(f'/tmp/bl/out/{ad}.npz',v=np.array([v.co[:] for v in me.vertices],'f4'),ln=ln.reshape(-1,3),t=np.array([t.vertices[:] for t in me.loop_triangles],'i4'),tl=np.array([t.loops[:] for t in me.loop_triangles],'i4'),uv=np.array([q.uv[:] for q in uv],'f4'))
if len(sys.argv)>5: cek(f'/tmp/bl/{ad}_h.png',[H],yon=(-.6,-1,.35),uz=2.4,w=800,h=500,gunes=((1.05,.1,-.9),4))
