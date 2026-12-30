# karlı ladin dalı: iğneleri ve kar öbekleri gerçek 3B, tepeden (dik) çekilir -> dal kartı dokusu (renk + saydamlık)
import sys,random; sys.path.insert(0,'/tmp/bl'); from ort import *
from mathutils import Matrix
no,tohum,karli=int(sys.argv[1]),int(sys.argv[2]),float(sys.argv[3]); cam=len(sys.argv)>4 and sys.argv[4]=='cam'; s=bos(); random.seed(tohum); R=random.random
V=[];F=[];Cc=[]; dal=[] # iğneler tek ağ; dal: kar için noktalar
def igne(p,y,L,w,renk):
    yan=y.cross(Vector((R()-.5,R()-.5,R()-.5))).normalized()*w; b=len(V); V.extend([p-yan,p+yan,p+y*L+yan*.25,p+y*L-yan*.25]); F.append((b,b+1,b+2,b+3)); Cc.append(renk)
def filiz(p,d,uz,sik,il,kalin): # d yönünde ince dal ve etrafındaki iğneler
    n=max(2,int(uz*sik)); u=Vector((0,0,1)); yn=d.cross(u).normalized(); q=p.copy(); e=d.copy()
    for i in range(n):
        t=i/n; e=(e+Vector((0,0,-.010 if not cam else .012))).normalized(); q=q+e*uz/n; dal.append((q.copy(),kalin*(1-.4*t)))
        for k in range(6 if not cam else 6):
            a=(R()*2-1)*(1.9 if not cam else 3.1); y=(yn*math.sin(a)*1.0+u*math.cos(a)*.55+e*(.75 if not cam else .95)).normalized(); g=.55+.45*R(); renk=(.045*g+.012*t,.125*g*(1+.35*t),.048*g) if not cam else (.075*g,.150*g,.060*g)
            igne(q,y,il*(.8+.4*R())*(1-.25*t),il*(.062 if not cam else .045),renk)
    return q
# ana sap boyunca karşılıklı yan dallar
def ana(t): return Vector((t,0.0,-.10*t*t))
gen=.30 if not cam else .26; t=.05
while t<.985:
    for sd in (-1,1):
        L=gen*math.sin(min(1,(t+.10)*2.6)*math.pi/2)*(1-t)**.62*(.78+.44*R())*1.12+.025; a=math.radians(56-16*t+12*(R()-.5)); d=Vector((math.cos(a),sd*math.sin(a),-.10-.12*R())).normalized(); p=ana(t+.012*R()); u=filiz(p,d,L,95,.030 if not cam else .055,.017)
        if L>.07: # ikincil filizler
            for f in (.30,.48,.66,.82):
                for s2 in (-1,1):
                    if R()<.88: b=math.radians(42+12*R())*s2; c,ss=math.cos(b),math.sin(b); d2=Vector((d.x*c-d.y*ss,d.x*ss+d.y*c,d.z-.08)).normalized(); filiz(p+(u-p)*f,d2,L*.42*(1.1-f)*(.8+.5*R()),105,.026 if not cam else .05,.012)
    t+=.040*(.85+.3*R())
filiz(Vector((0,0,0)),Vector((1,0,-.05)).normalized(),1.0,120,.028 if not cam else .055,.02)
me=bpy.data.meshes.new('i'); me.from_pydata(V,[],F); O=bpy.data.objects.new('igne',me); s.collection.objects.link(O); at=me.color_attributes.new('c','FLOAT_COLOR','FACE') if False else me.color_attributes.new('c','FLOAT_COLOR','CORNER')
at.data.foreach_set('color',np.repeat(np.array([c+(1,) for c in Cc],'f4'),4,0).ravel()); m=duz_mat('yes'); O.data.materials.append(m); nt=m.node_tree; vc=nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name='c'; nt.links.new(vc.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color'])
# sap
cu=bpy.data.curves.new('sap','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.008; sp=cu.splines.new('POLY'); sp.points.add(20)
for i in range(21): sp.points[i].co=(*ana(i/20),1); sp.points[i].radius=1.3-i/20
S=bpy.data.objects.new('sap',cu); s.collection.objects.link(S); cu.materials.append(duz_mat('sap',(.10,.065,.04,1)))
# kar öbekleri: dalların üstünde, gürültüye göre öbek öbek
bm=bmesh.new(); 
for (p,k) in dal:
    nn=noise.noise((p.x*5+tohum,p.y*7,0))*.75+noise.noise((p.x*17,p.y*19,tohum))*.25
    if nn+karli>R()*.35+.25: 
        r=k*(.55+1.1*max(0,nn+.25))*(.8+.45*R()); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=r,matrix=Matrix.Translation(p+Vector((0,0,.010+r*.35)))@Matrix.Diagonal((1.25,1.25,.8,1)))
me=bpy.data.meshes.new('k'); bm.to_mesh(me); bm.free(); K=bpy.data.objects.new('kar',me); s.collection.objects.link(K); mod(K,'REMESH',mode='VOXEL',voxel_size=.0036); mod(K,'SMOOTH',factor=.5,iterations=3)
bm=bmesh.new(); bm.from_mesh(K.data); gor=set(); sil=[]
for f in bm.faces:
    if f in gor: continue
    ad=[f]; gor.add(f); i=0
    while i<len(ad):
        for e in ad[i].edges:
            for g in e.link_faces:
                if g not in gor: gor.add(g); ad.append(g)
        i+=1
    if len(ad)<900: sil+=ad
bmesh.ops.delete(bm,geom=sil,context='FACES')
for v in bm.verts: v.co+=v.normal*(noise.noise(v.co*42)*.0055+noise.noise(v.co*95)*.003)
bm.to_mesh(K.data); bm.free()
for p in K.data.polygons: p.use_smooth=True
K.data.materials.append(duz_mat('kar',(.86,.90,.97,1))); print('dal',len(F),len(K.data.polygons))
# dik çekim: yalnız gök ışığı ve hafif tepe ışığı, renk ayarı yok
s.view_settings.view_transform='Standard'; s.render.film_transparent=True; bg=s.world.node_tree.nodes['Background']; bg.inputs[0].default_value=(.86,.93,1,1); bg.inputs[1].default_value=.95
l=bpy.data.objects.new('g',bpy.data.lights.new('g','SUN')); l.data.energy=.55; l.data.angle=1.2; l.rotation_euler=(.35,.2,0); s.collection.objects.link(l)
c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera=c; c.data.type='ORTHO'; c.data.ortho_scale=1.06; c.location=(.505,0,3); c.data.clip_end=10
s.render.resolution_x=2048; s.render.resolution_y=1024 ; s.cycles.samples=20; s.render.image_settings.color_mode='RGBA'; s.render.filepath=f'/tmp/bl/dal/dal{no}.png'; bpy.ops.render.render(write_still=True)
