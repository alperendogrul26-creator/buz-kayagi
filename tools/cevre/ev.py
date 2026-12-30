# dağ evi, küçük kulübe ve odun yığını: gerçek taş ve ahşap dokularıyla (Poly Haven, CC0) ayrıntılı model -> az üçgenli ağ + atlas
# kullanım: ev.py dagevi|kulube|odunluk <üçgen> <en> <boy>
import sys,random; sys.path.insert(0,'/tmp/bl'); from ort import *; from mathutils import Matrix, Euler
ad,SW,SH=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); s=bos(); random.seed(7); R=random.random; HI=[]; LO=[]; CAM=[]; KARL=[]
def mat(ad,tex=None,renk=(1,1,1),olcek=2.0,nor=1.0,doy=1.0):
    m=bpy.data.materials.new(ad); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.85; m['olcek']=olcek
    if not tex: b.inputs['Base Color'].default_value=(*renk,1); return m
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f'/tmp/ph/tex/{tex}_diff.jpg'); h=nt.nodes.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value=doy
    x=nt.nodes.new('ShaderNodeVectorMath'); x.operation='MULTIPLY'; x.inputs[1].default_value=renk; nt.links.new(t.outputs[0],h.inputs['Color']); nt.links.new(h.outputs[0],x.inputs[0]); nt.links.new(x.outputs[0],b.inputs['Base Color'])
    n=nt.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(f'/tmp/ph/tex/{tex}_nor_gl.jpg'); n.image.colorspace_settings.name='Non-Color'; k=nt.nodes.new('ShaderNodeNormalMap'); k.inputs['Strength'].default_value=nor; nt.links.new(n.outputs[0],k.inputs['Color']); nt.links.new(k.outputs[0],b.inputs['Normal']); return m
TAS=mat('tas','rustic_stone_wall_02',(.92,.9,.92),2.6,1.3,.7); KUTUK=mat('kutuk','weathered_plank_siding',(2.6,1.85,1.35),2.3,1.4,1.5); TAHTA=mat('tahta','wood_shutter',(.95,.8,.72),1.7,1.2,.85); KOYU=mat('koyu','weathered_brown_planks',(.95,.72,.58),2.2,1.2,1.2)
KABUK=mat('kabuk','pine_bark',(1.2,1.0,.92),1.1,1.6,.9); KAR=mat('kar',None,(.93,.955,1.)); BEYAZ=mat('beyaz',None,(.72,.68,.6)); CAMM=mat('cam',None,(.035,.055,.08)); KEPENK=mat('kepenk','wood_shutter',(.50,.13,.11),1.3,1.1,.6); KESIK=mat('kesik','halka',(1,1,1),1.,0.); BUZ=mat('buz',None,(.72,.86,.96)); DEMIR=mat('demir',None,(.05,.05,.055))
def uvle(o,yatay=False): # yüz yönüne göre metre ölçekli kaplama; yatay: damar yatay uzansın
    me=o.data; u=me.uv_layers.get('doku') or me.uv_layers.new(name='doku'); k0=R()*7,R()*7
    for p in me.polygons:
        n=p.normal; a=max(range(3),key=lambda i:abs(n[i])); ol=o.material_slots[p.material_index].material.get('olcek',2.) if o.material_slots else 2.
        for li in p.loop_indices:
            c=me.vertices[me.loops[li].vertex_index].co; q=((c.y,c.z),(c.x,c.z),(c.x,c.y))[a]; q=(q[1],q[0]) if yatay else q; u.data[li].uv=(q[0]/ol+k0[0],q[1]/ol+k0[1])
def ekle(bm,m,hi,yer=(0,0,0),rot=(0,0,0),yatay=False,duz=True):
    me=bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new('p',me); s.collection.objects.link(o); me.materials.append(m); uvle(o,yatay)
    me.transform(Matrix.Translation(yer)@Euler(rot).to_matrix().to_4x4())
    for p in me.polygons: p.use_smooth=duz
    (HI if hi else LO).append(o); return o
def kut(sx,sy,sz,yok=''): # yok: çıkarılacak yüzler (x X y Y z Z; küçük eksi taraf)
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); 
    for v in bm.verts: v.co=Vector((v.co.x*sx,v.co.y*sy,v.co.z*sz))
    bm.normal_update(); sil=[f for f in bm.faces if any((k.lower()==' xyz'[i+1] and f.normal[i]*(1 if k.isupper() else -1)>.9) for k in yok for i in range(3))]; bmesh.ops.delete(bm,geom=sil,context='FACES'); return bm
def kutu(m,b,yer,rot=(0,0,0),yok='',yatay=False,pah=.025,kar=False,alt=True,ust=True): # az üçgenli kutu + pahlı ayrıntılı kutu
    if alt: ekle(kut(*b,yok),m,False,yer,rot,yatay,False)
    if not ust: return
    bm=kut(*b); p=min(pah,min(b)*.3); bmesh.ops.bevel(bm,geom=bm.edges[:]+bm.verts[:],offset=p,segments=2,affect='EDGES',profile=.6); o=ekle(bm,m,True,yer,rot,yatay)
    if kar:
        o.data.materials.append(KAR)
        for f in o.data.polygons:
            if f.normal.z>.55: f.material_index=1
    return o
def silindir(m,r,u,yer,rot,n=8,hi=True,lo=True,kes=KESIK,cap=True):
    for h in ([True] if hi else [])+([False] if lo else []):
        bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=cap,segments=28 if h else n,radius1=r,radius2=r*.94,depth=u); f=R()*9
        if h:
            bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if abs(e.verts[0].co.z-e.verts[1].co.z)>u*.5],cuts=10)
            for v in bm.verts: k=1+.05*noise.noise((v.co.x*3+f,v.co.y*3,v.co.z*.9)); v.co.x*=k; v.co.y*=k
        me=bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new('s',me); s.collection.objects.link(o); me.materials.append(m); me.materials.append(kes); ul=me.uv_layers.new(name='doku'); ol=m.get('olcek',1.); k0=R()*5
        for p in me.polygons:
            uc=abs(p.normal.z)>.8; p.material_index=1 if uc else 0; p.use_smooth=not uc
            aa=[math.atan2(me.vertices[me.loops[i].vertex_index].co.y,me.vertices[me.loops[i].vertex_index].co.x) for i in p.loop_indices]
            for i,a in zip(p.loop_indices,aa):
                if max(aa)-min(aa)>math.pi and a<0: a+=math.tau
                c=me.vertices[me.loops[i].vertex_index].co; ul.data[i].uv=(c.x/r/2+.5,c.y/r/2+.5) if uc else (a*r/ol*1.0+k0,c.z/ol)
        me.transform(Matrix.Translation(yer)@Euler(rot).to_matrix().to_4x4()); (HI if h else LO).append(o)
def karla(kutular,hedef,vox=.07,gur=.10,yumus=6): # kar örtüsü: yuvarlatılmış yığın
    L=[]
    for b,yer,rot in kutular:
        bm=kut(*b); bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=3,use_grid_fill=True); me=bpy.data.meshes.new('k'); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new('k',me); s.collection.objects.link(o); o.location=yer; o.rotation_euler=rot; L.append(o)
    sec(*L); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); 
    if len(L)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; mod(o,'REMESH',mode='VOXEL',voxel_size=vox); mod(o,'SMOOTH',factor=.5,iterations=yumus)
    for v in o.data.vertices:
        c=v.co; v.co=c+v.normal*(noise.noise(c*.9)*gur+noise.noise(c*2.7)*gur*.35)
    mod(o,'SMOOTH',factor=.5,iterations=2); o.data.materials.clear(); o.data.materials.append(KAR); 
    for p in o.data.polygons: p.use_smooth=True
    l=kopya(o,'kl'); azalt(l,hedef); HI.append(o); LO.append(l); uvle(o); KARL.append(l); return o
def sarkit(x0,x1,y,z,n,rot=0,ey=0): # saçaktan sarkan buzlar
    for i in range(n):
        t=(i+.2+R()*.6)/n; u=.18+R()**2*.62; x=x0+(x1-x0)*t; bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=False,segments=5,radius1=.012,radius2=.045+u*.03,depth=u); b2=bm.copy(); p=(x,y,z-u/2+.03) if not rot else (y,x,z-u/2+.03)
        ekle(bm,BUZ,True,p); ekle(b2,BUZ,False,p)
def pencere(x,y,z,w,h,yon=0,kepenk=True,bol=2): # yon 0: ön (-Y), 1: sağ (+X), -1: sol, 2: arka
    a={0:0,1:math.pi/2,-1:-math.pi/2,2:math.pi}[yon]; M=lambda px,py,pz:(x+px*math.cos(a)-py*math.sin(a),y+px*math.sin(a)+py*math.cos(a),z+pz); r=(0,0,a)
    kutu(CAMM,(w,.04,h),M(0,-.02,0),r,yok='Y',alt=False)
    for sx in (-1,1): kutu(BEYAZ,(.11,.12,h+.2),M(sx*(w/2+.05),-.05,0),r,yok='Y')
    kutu(BEYAZ,(w+.36,.13,.11),M(0,-.055,h/2+.05),r,yok='Y',kar=True); kutu(BEYAZ,(w+.4,.2,.09),M(0,-.09,-h/2-.05),r,yok='Y',kar=True)
    for i in range(1,bol): kutu(BEYAZ,(.055,.07,h),M(-w/2+w*i/bol,-.04,0),r,alt=False)
    kutu(BEYAZ,(w,.07,.05),M(0,-.04,h*.12),r,alt=False)
    bm=bmesh.new(); vs=[bm.verts.new(c) for c in ((-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2))]; bm.faces.new(vs); ekle(bm,CAMM,False,M(0,-.045,0),r,duz=False)
    for i in range(bol):
        for zz,hh in ((-h/2+.31*h,.62*h),(h/2-.19*h,.38*h)): CAM.append([M(-w/2+w*(i+.5)/bol+dx*(w/bol-.075)/2,-.062,zz+dz*(hh-.07)/2) for dx,dz in ((-1,-1),(1,-1),(1,1),(-1,1))]+[(i/bol,z)])
    if kepenk:
        for sx in (-1,1):
            c=sx*(w/2+.14+w*.26); kutu(KEPENK,(w*.5,.06,h+.08),M(c,-.045,0),r,yok='Y')
            for q in (-.32,.32): kutu(KEPENK,(w*.46,.035,.09),M(c,-.09,q*h),r,alt=False)
def ucgen_duvar(m,W,y0,y1,z0,z1,hi): # çatı altı üçgeni (ön ve arka)
    bm=bmesh.new()
    for y,t in ((y0,1),(y1,0)):
        v=[bm.verts.new(c) for c in ((-W/2,y,z0),(W/2,y,z0),(0,y,z1))]; bm.faces.new(v if t else v[::-1])
    bm.normal_update(); return ekle(bm,m,hi,duz=False)
def kose_kutuk(x,y,z0,z1,u=.34,r=.135): # köşelerde üst üste binen kütük uçları: ayrıntıda tek tek, oyunda tek kutu
    n=int((z1-z0)/(2*r)); sx,sy=math.copysign(1,x),math.copysign(1,y)
    for i in range(n):
        z=z0+r+i*2*r
        if i%2: silindir(KUTUK,r,u*2,(x-sx*.1,y-sy*r*.6,z),(0,math.pi/2,0),lo=False)
        else: silindir(KUTUK,r,u*2,(x-sx*r*.6,y-sy*.1,z),(math.pi/2,0,0),lo=False)
    e=r*1.9; h=z1-z0; ekle(kut(u+.06,e,h,'zZ'+('x' if sx>0 else 'X')),KUTUK,False,(x+sx*(u*.5-.14),y-sy*r*.6,(z0+z1)/2),duz=False); ekle(kut(e,u+.06,h,'zZ'+('y' if sy>0 else 'Y')),KUTUK,False,(x-sx*r*.6,y+sy*(u*.5-.14),(z0+z1)/2),duz=False)
def odun_istif(x,y,z,w,h,yon=0,r=.085,der=.42): # duvar dibinde yarılmış odun istifi
    a={0:0,1:math.pi/2,-1:-math.pi/2}[yon]; M=lambda px,py,pz:(x+px*math.cos(a)-py*math.sin(a),y+px*math.sin(a)+py*math.cos(a),z+pz); j=0; zz=r
    kutu(DEMIR,(w-.02,der-.1,h),M(0,0,h/2),(0,0,a),alt=False)
    while zz<h:
        k=-w/2+r+(j%2)*r
        while k<w/2-r*.5: rr=r*(.85+R()*.3); silindir(KABUK,rr,der+R()*.08,M(k,0,zz),(math.pi/2,0,a),lo=False); k+=r*2.02
        zz+=r*1.78; j+=1
    kutu(KESIK,(w,der,h),M(0,0,h/2),(0,0,a),yok='zY',ust=False)
def cati(W,D,zs,zr,sac,on,kal=.18,kar=.5,hedef=420,arka=None):
    arka=on if arka is None else arka; hw=W/2; e=math.atan2(zr-zs,hw); L=(hw+sac)/math.cos(e); uy=D+on+arka; cy=(arka-on)/2; K=[]
    for sx in (-1,1):
        o=lambda t,d:(sx*(t*math.cos(e))+sx*d*math.sin(e),cy,zr-t*math.sin(e)+d*math.cos(e)); r=(0,sx*e,0)
        kutu(KOYU,(L,uy,kal),o(L/2,kal/2),r,yok='Z'+('x' if sx>0 else 'X'))
        K.append(((L+.12,uy+.16,kar),o(L/2+.05,kal+kar*.5-.03),r))
        for yy in (-D/2-on+.05,): kutu(TAHTA,(L+.02,.07,.34),(o(L/2,.02)[0],yy-.05,o(L/2,.02)[2]),r,yok='Y')
        n=int(uy/.55)
        for i in range(n+1): kutu(KOYU,(sac+.2,.13,.15),(*[(o(L-sac/2,-.07))[0]],cy-uy/2+.15+(uy-.3)*i/n,o(L-sac/2,-.07)[2]),r,alt=False)
    K.append(((.9,uy+.12,kar*.9),(0,cy,zr+kal+kar*.42),(0,0,0))); karla(K,hedef)
    for sx in (-1,1): sarkit(cy-uy/2+.2,cy+uy/2-.2,sx*(hw+sac-.02),zs-math.tan(e)*sac+.05,11,1)
    return e
def baca(x,y,z0,z1,b=.75): kutu(TAS,(b,b,z1-z0),(x,y,(z0+z1)/2),yok='z'); kutu(TAS,(b+.16,b+.16,.14),(x,y,z1),yok='z'); karla([((b+.1,b+.1,.34),(x,y,z1+.2),(0,0,0))],44,.05,.05,5)
if ad=='dagevi':
    W,D,z1,z2,zr=7.6,6.6,1.95,4.45,7.05
    kutu(TAS,(W,D,z1+1.6),(0,0,(z1-1.6)/2),yok='zZ',pah=.08); kutu(KOYU,(W+.26,D+.26,.2),(0,0,z1+.03),yok='z',yatay=True,kar=True)
    kutu(KUTUK,(W-.1,D-.1,z2-z1),(0,0,(z1+z2)/2),yok='zZ',pah=.02)
    for sx in (-1,1):
        for sy in (-1,1): kose_kutuk(sx*(W/2-.02),sy*(D/2-.02),z1+.12,z2)
    for h in (0,1): ucgen_duvar(TAHTA,W-.1,-D/2+.05,D/2-.05,z2,zr-.04,h)
    kutu(KOYU,(W+.2,.2,.24),(0,-D/2,z2),yok='Y',kar=True)
    for x,z in ((-W/2+.1,z2-.02),(W/2-.1,z2-.02),(0,zr-.28),(-W/4,(z2+zr)/2-.15),(W/4,(z2+zr)/2-.15)): kutu(KOYU,(.26,1.5,.28),(x,-D/2-.65,z),yok='Y',yatay=True)
    cati(W,D,z2+.1,zr,1.0,1.55,kar=.62,arka=.7)
    # balkon
    by=-D/2-.62; kutu(KOYU,(W+.1,1.3,.16),(0,by,z1+.16),yok='Y',yatay=True); 
    for x in (-3.3,-1.15,1.15,3.3): kutu(KOYU,(.2,1.25,.24),(x,by+.02,z1-.05),yok='YZ',yatay=True)
    for x in (-3.72,3.72): kutu(KOYU,(.17,.17,2.6),(x,-D/2-1.2,z1+1.4),yok='zZ')
    ekle(kut(W+.02,.09,.86,'z'),TAHTA,False,(0,-D/2-1.22,z1+.72),duz=False); n=34
    for i in range(n): kutu(TAHTA,((W-.2)/n-.055,.05,.8),(-W/2+.12+(W-.24)*(i+.5)/n,-D/2-1.22,z1+.7),alt=False,pah=.012)
    kutu(DEMIR,(W-.1,.02,.8),(0,-D/2-1.19,z1+.7),alt=False)
    for sx in (-1,1): ekle(kut(.09,1.2,.86,'zY'),TAHTA,False,(sx*(W/2-.03),-D/2-.62,z1+.72),duz=False); [kutu(TAHTA,(.05,.15,.8),(sx*(W/2-.03),-D/2-1.1+i*.2,z1+.7),alt=False,pah=.012) for i in range(6)]
    kutu(KOYU,(W+.2,.2,.1),(0,-D/2-1.22,z1+1.16),yok='z',yatay=True); karla([((W+.1,.24,.2),(0,-D/2-1.22,z1+1.27),(0,0,0))],60,.05,.05,4)
    for x in (-2.35,2.35): pencere(x,-D/2+.05,z1+1.42,1.05,1.25)
    kutu(BEYAZ,(1.32,.12,2.16),(0,-D/2+.02,z1+1.2),yok='Y'); kutu(CAMM,(1.02,.04,1.9),(0,-D/2-.045,z1+1.14),alt=False); kutu(BEYAZ,(.07,.06,1.9),(0,-D/2-.07,z1+1.14),alt=False)
    for sx in (-1,1):
        for zz,hh in ((z1+.72,.98),(z1+1.66,.78)): CAM.append([(sx*.27+dx*.2,-D/2-.085,zz+dz*hh/2) for dx,dz in ((-1,-1),(1,-1),(1,1),(-1,1))]+[(.5,2)])
    pencere(0,-D/2+.05,z2+1.12,.95,.95,kepenk=False)
    for sd in (1,-1):
        for y in (-1.6,1.5): pencere(sd*(W/2-.05),y,z1+1.42,1.0,1.15,sd)
    # taş kat: kapı, küçük pencereler, odun istifi
    kutu(KOYU,(1.35,.14,2.0),(-1.3,-D/2-.02,.72),yok='Yz'); kutu(TAHTA,(1.08,.1,1.85),(-1.3,-D/2-.08,.68),alt=False); kutu(DEMIR,(.05,.06,.16),(-.9,-D/2-.16,.7),alt=False)
    pencere(-3.0,-D/2,.95,.7,.7,kepenk=False); odun_istif(1.7,-D/2-.24,-.3,3.1,1.55); karla([((3.1,.5,.16),(1.7,-D/2-.26,1.3),(0,0,0))],40,.05,.05,4)
    baca(1.9,1.2,4.8,8.0)
elif ad=='kulube':
    W,D,z1,z2,zr=5.4,4.8,.45,2.75,4.55
    kutu(TAS,(W+.1,D+.1,z1+1.5),(0,0,(z1-1.5)/2),yok='z',pah=.08); kutu(KUTUK,(W-.1,D-.1,z2-z1),(0,0,(z1+z2)/2),yok='zZ',pah=.02)
    for sx in (-1,1):
        for sy in (-1,1): kose_kutuk(sx*(W/2-.02),sy*(D/2-.02),z1,z2)
    for h in (0,1): ucgen_duvar(TAHTA,W-.1,-D/2+.05,D/2-.05,z2,zr-.04,h)
    for x,z in ((-W/2+.1,z2-.02),(W/2-.1,z2-.02),(0,zr-.26)): kutu(KOYU,(.24,1.7,.26),(x,-D/2-.75,z),yok='Y',yatay=True)
    cati(W,D,z2+.1,zr,.75,1.75,kar=.56,hedef=360,arka=.55)
    kutu(KOYU,(W+.1,1.75,.16),(0,-D/2-.85,z1-.02),yok='Y',yatay=True,kar=True)
    for x in (-W/2+.12,W/2-.12): kutu(KOYU,(.2,.2,2.4),(x,-D/2-1.55,z1+1.1),yok='zZ')
    for sx in (-1,1): kutu(KOYU,(1.5,.1,.12),(sx*(W/2-.85),-D/2-1.58,z1+.85),yok='',yatay=True,kar=True); [kutu(KOYU,(.08,.08,.8),(sx*(W/2-.3-i*.32),-D/2-1.58,z1+.42),yok='zZ') for i in range(4)]
    kutu(KOYU,(1.2,.14,2.0),(0,-D/2,z1+1.02),yok='Yz'); kutu(KEPENK,(.95,.1,1.86),(0,-D/2-.05,z1+.98),alt=False); pencere(-1.75,-D/2+.05,z1+1.3,.95,.95); pencere(1.75,-D/2+.05,z1+1.3,.95,.95)
    pencere(0,-D/2+.05,z2+.78,.6,.6,kepenk=False,bol=1); pencere(-W/2+.05,0,z1+1.3,.95,.95,-1)
    odun_istif(W/2+.2,.1,-.2,3.2,1.8,1); karla([((.5,3.2,.18),(W/2+.24,.1,1.68),(0,0,0))],40,.05,.05,4); baca(-1.3,1.0,3.0,5.5,.65)
elif ad=='odunluk':
    n0=[6,5,4,3]; r=.3; U=5.2
    for j,n in enumerate(n0):
        for i in range(n): silindir(KABUK,r*(.9+R()*.14),U*(.94+R()*.1),((i-(n-1)/2)*r*2.04+(R()-.5)*.03,(R()-.5)*.3,r+j*r*1.76),(math.pi/2,0,0),n=9)
    for sx in (-1,1):
        for y in (-1.7,1.7): silindir(KABUK,.09,2.7,(sx*2.0,y,1.0),(0,sx*.06,0),n=6)
    K=[]
    for j,n in enumerate(n0):
        if j<3: 
            for sx in (-1,1): K.append(((.55,U*.95,.2),(sx*((n-1)/2*r*2.04),0,2*r+j*r*1.76+.04),(0,0,0)))
    K.append(((1.75,U*.97,.26),(0,0,4*r*1.76+.24),(0,0,0))); K.append(((1.05,U*.9,.3),(0,0,4*r*1.76+.44),(0,0,0))); karla(K,340,.06,.10,16)
elif ad=='siper': # çığ siperi: eğik kalaslı ahşap çit, arkasında destekler, dibinde birikmiş kar (ön yüz -Y)
    W,HH=5.2,3.5; eg=.20; M=lambda x,h,d=0:(x,h*math.sin(eg)-d*math.cos(eg),h*math.cos(eg)+d*math.sin(eg)); GR=mat('gri','weathered_brown_planks',(1.55,1.32,1.15),1.9,1.5,.75); KZ=[]
    for x in (-2.05,0,2.05): silindir(KABUK,.13,HH+1.1,M(x,HH/2-.45),(-eg,0,0),n=6); silindir(KABUK,.10,3.3,(x+.16,1.42,1.05),(.72,0,0),n=5)
    for i in range(7):
        h=.42+i*.47; L=W*(.94+.10*R()); e=(R()-.5)*.045; x=(R()-.5)*.22; kutu(GR,(L,.075,.30+.05*R()),M(x,h,.15),(-eg,e,0),pah=.02)
        if R()<.85 or i==6: KZ.append(((L*(.55+.42*R()) if i<6 else L*.98,.17,.10 if i<6 else .22),M(x+(R()-.5)*.5*(i<6),h+.20+.04*(i==6),.15),(0,e,0)))
    for k in KZ: karla([k],26 if k is not KZ[-1] else 60,.035,.045,4)
    karla([((W+.7,1.3,.5),(0,-.1,-.02),(0,0,0)),((W*.8,2.3,.4),(.1,.3,-.12),(.1,.03,0)),((W*.5,1.0,.7),(-1.25,.25,.22),(0,.16,0)),((W*.36,.9,.5),(1.5,.2,.16),(0,-.14,0))],210,.09,.20,22)
elif ad=='istif': pass
# birleştir, aç, pişir
def birlestir(L,ad):
    sec(*L); bpy.ops.object.join(); o=bpy.context.view_layer.objects.active; o.name=ad; return o
H=birlestir(HI,'high'); L=birlestir(LO,'low')
bm=bmesh.new(); bm.from_mesh(L.data); bmesh.ops.triangulate(bm,faces=bm.faces[:]); bm.to_mesh(L.data); bm.free()
print(ad,'yüksek',tri(H),'az',tri(L),'cam',len(CAM),flush=True); sec(L); u=L.data.uv_layers.new(name='uv'); L.data.uv_layers.active=u
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.05,island_margin=0.0,correct_aspect=False)
import numpy as np
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT'); d=L.data.uv_layers['uv'].data
for p in L.data.polygons: # düz kar ve saçak altı az doku ister: yer ahşaba ve taşa kalsın
    mt=L.material_slots[p.material_index].material; k=.42 if mt==KAR else .55 if mt==KOYU and p.normal.z<-.5 else 1.
    for q in p.loop_indices: d[q].uv=(d[q].uv[0]*k*SH/SW,d[q].uv[1]*k)
for i in range(len(L.data.materials)): L.data.materials[i]=duz_mat(f'l{i}')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=False,margin=.0025); bpy.ops.object.mode_set(mode='OBJECT')
N,A,Dd=resim('n',SW,SH,True),resim('a',SW,SH,True),resim('d',SW,SH)
pisir('NORMAL',L,[H],N,.09,.22); pisir('DIFFUSE',L,[H],Dd,.09,.22); L.visible_diffuse=L.visible_shadow=False; L.visible_camera=False; s.world.light_settings.distance=2.2; pisir('AO',L,[H],A,.09,.22,samples=20)
for im,k in ((N,'n'),(A,'a'),(Dd,'d')): kaydet(im,f'/tmp/bl/out/{ad}_{k}.png')
me=L.data; me.calc_loop_triangles(); uv=me.uv_layers['uv'].data; ln=np.empty(len(me.loops)*3,'f4'); me.corner_normals.foreach_get('vector',ln); C=np.array([[*c[:4]] for c in CAM],'f4') if CAM else np.zeros((0,4,3),'f4')
np.savez(f'/tmp/bl/out/{ad}.npz',v=np.array([v.co[:] for v in me.vertices],'f4'),ln=ln.reshape(-1,3),t=np.array([t.vertices[:] for t in me.loop_triangles],'i4'),tl=np.array([t.loops[:] for t in me.loop_triangles],'i4'),uv=np.array([q.uv[:] for q in uv],'f4'),cam=C)
if len(sys.argv)>4: cek(f'/tmp/bl/{ad}_h.png',[H],yon=(-.55,-1,.32),uz=2.5,w=900,h=700)
