# pişmiş parçaları tek atlasta toplar: <ad>_d.webp (renk), <ad>_n.webp (kabartı) ve <ad>.bin (ağlar)
import numpy as np, json, struct, sys, os
from PIL import Image, ImageFilter
BENEK={'mountainside':11,'namaqualand_cliff_02':6}
O='/tmp/bl/out/'
def rd(a,k): return np.asarray(Image.open(f'{O}{a}_{k}.png').convert('RGB'),'f4')/255
def kaya_renk(a):
    d,ao,m=rd(a,'d'),rd(a,'a')[...,:1],rd(a,'m')[...,:1]
    if BENEK.get(a): b=np.asarray(Image.fromarray((m[...,0]*255).astype('u1')).filter(ImageFilter.GaussianBlur(BENEK[a])),'f4')/255; m=m*np.clip((b-.38)/.22,0,1)[...,None] # küçük kar benekleri silinir, büyük yamalar kalır
    l=(d@np.array([.3,.59,.11],'f4'))[...,None]; ort=l[(m[...,0]<.1)&(d.sum(-1)>.02)].mean()
    c=l+(d-l)*.32; c=c/ort*.40; c=.40+(c-.40)*1.12          # nötr gri, haritanın rengi oyunda verilir
    c=c*(0.28+0.72*np.clip(ao*1.15,0,1)**1.15); k=np.array([.93,.955,1.],'f4')*(.62+.38*np.clip(ao*1.1,0,1))
    return np.clip(np.minimum(c,.60)*(1-m)+k*m,0,1)
def gurultu(x,y,seed=0): # 0-1 değer gürültüsü
    xi,yi=np.floor(x).astype(int),np.floor(y).astype(int); fx,fy=x-xi,y-yi; fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy); T=np.random.default_rng(seed).random(4096)
    h=lambda i,j:T[(i*131+j*1777)%4096]; return (h(xi,yi)*(1-fx)+h(xi+1,yi)*fx)*(1-fy)+(h(xi,yi+1)*(1-fx)+h(xi+1,yi+1)*fx)*fy
def buz_renk(a): # donmuş şelale: ince ve öne çıkan yer süt beyazı, kalın ve gömük yer mavi; akış yönünde ince çizgiler
    p=np.load(f'{O}{a}_p.npy'); ao=rd(a,'a')[...,0]; ic=rd(a,'i')[...,0]; x,nz,z=(p[...,0]-.5)*24,p[...,1]*2-1,(p[...,2]-.1)*12
    q=ic[ic>.01]; ic=np.clip((ic-np.percentile(q,6))/(np.percentile(q,96)-np.percentile(q,6)+1e-6),0,1); ak=np.clip(ao*1.15,0,1)
    cz=gurultu(x*7,z*.4,1)*.45+gurultu(x*21,z*.8,2)*.35+gurultu(x*2.1,z*.22,3)*.5-.65; kb=gurultu(x*9,z*7,5)
    t=np.clip(.30+.34*ic+.34*(ak-.6)+.62*cz,0,1)[...,None]; A,B,C=(np.array(c,'f4') for c in ((.15,.39,.54),(.50,.76,.875),(.89,.955,.985)))
    c=np.where(t<.45,A+(B-A)*t/.45,B+(C-B)*(t-.45)/.55); c=c*(np.array([.22,.42,.56],'f4')+np.array([.78,.58,.44],'f4')*ak[...,None]**.8)
    fr=np.clip((nz-.60+.5*(kb-.5))/.2,0,1)[...,None]; return np.clip(c*(1-fr)+np.array([.93,.955,1.],'f4')*(.72+.28*ak[...,None])*fr,0,1)
def blok_renk(a): # kopmuş buzul bloğu: içi derin turkuaz, eğik ince katmanlar, beyaz çatlak yüzeyleri, üstte kar
    p=np.load(f'{O}{a}_p.npy'); ao=rd(a,'a')[...,0]; ic=rd(a,'i')[...,0]; m=rd(a,'m')[...,:1]; x,y,z=(p[...,0]-.5)*24,(p[...,1]-.5)*24,(p[...,2]-.1)*12; k=1. if a.startswith('blok') else .38
    x,y,z=x*k,y*k,z*k; q=ic[(ic>.01)&(m[...,0]<.5)]; ic=np.clip((ic-np.percentile(q,8))/(np.percentile(q,94)-np.percentile(q,8)+1e-6),0,1); ak=np.clip(ao*1.12,0,1)
    u=z*.95+x*.22+y*.16; kat=gurultu(u*9,x*.6+y*.5,1)*.5+gurultu(u*26,x*.9-y*.7,2)*.3+gurultu(x*2.2+z,y*2.2-z*.6,3)*.5-.65
    t=np.clip(.36+.30*ic+.26*(ak-.6)+.60*kat,0,1)[...,None]; A,B,C=(np.array(c,'f4') for c in ((.07,.36,.55),(.36,.72,.87),(.84,.945,.985)))
    c=np.where(t<.5,A+(B-A)*t/.5,B+(C-B)*(t-.5)/.5); c=c*(np.array([.20,.40,.55],'f4')+np.array([.80,.60,.45],'f4')*ak[...,None]**.8)
    for s1,(a1,b1,c1) in enumerate(((1.6,.9,.7),(-.8,1.7,.9),(.5,-1.1,1.6))): # içerideki çatlaklar: ince beyaz çizgi ve çevresinde sütlü iz
        d=np.abs(gurultu(x*a1+y*b1*.8+3*s1,z*c1+y*.7-x*.3,8+s1)-.5); c=c+(np.clip(1-d/.012,0,1)*.22+np.clip(1-d/.06,0,1)*.07)[...,None]
    kr=np.array([.93,.955,1.],'f4')*(.66+.34*ak[...,None]); c=c*np.array([.74,.86,.92],'f4') if a.startswith('blok') else c; return np.clip(np.minimum(c,.97)*(1-m)+kr*m,0,1) # pistteki engel kardan ayrılsın
def ev_renk(a):
    d,ao=rd(a,'d'),rd(a,'a')[...,:1]; b=(d.min(-1,keepdims=True)>.80)*1.; k=np.clip(ao*1.12,0,1)
    return np.clip(d*1.08*(.22+.78*k**1.2)*(1-b)+np.array([.93,.955,1.],'f4')*(.60+.40*k)*b,0,1)
def siper_renk(a): # güneşte ağarmış ahşap, dibindeki kar çevresine karışır
    d,ao=rd(a,'d'),rd(a,'a')[...,:1]; b=(d.min(-1,keepdims=True)>.80)*1.; k=np.clip(ao*1.15,0,1); l=d.mean(-1,keepdims=True); d=l+(d-l)*.72
    return np.clip(d*1.36*(.30+.70*k)*(1-b)+np.array([.95,.965,1.],'f4')*(.80+.20*k)*b,0,1)
def kar_renk(a): # kesme ve yontma kar: oyuklar maviye döner
    ao=np.clip(rd(a,'a')[...,:1]*1.08,0,1); n=rd(a,'n'); o=np.clip((n[...,1:2]-.5)*.35,-.12,.12)
    k=rd(a,'d') if os.path.exists(f'{O}{a}_d.png') else np.array([.93,.955,1.],'f4'); return np.clip(np.array([.50,.64,.86],'f4')*(1-ao**1.5)+k*ao**1.5+o,0,1)
def pencere_resmi(n=256): # ışıklı pencerenin içi: sıcak lamba, perde, arkada koyu oda
    y,x=np.mgrid[0:n,0:n]/(n-1.); g=np.exp(-(((x-.5)/.42)**2+((y-.36)/.5)**2)); c=np.array([1.,.66,.27])*(.30+.85*g[...,None]); per=np.clip((np.abs(x-.5)-.27-.06*np.sin(y*3))/.03,0,1); kv=.78+.22*np.sin(np.abs(x-.5)*150)
    c=c*(1-per[...,None])+np.array([.98,.62,.34])*(.55+.4*g[...,None])*kv[...,None]*per[...,None]; m=(y>.80)&(x>.3)&(x<.7); c[m]*=.55; l=((x-.5)**2+((y-.30)*1.0)**2)<.006; c[l]=[1,.95,.75]; return (np.clip(c,0,1)*255).astype('u1')
def doldur(a,dolu): # boş yerler komşu renkle dolar: küçülen dokuda kenarlar kararmasın
    if min(a.shape[:2])<=2: return np.where(dolu[...,None]>0,a,a[dolu>0].mean(0) if (dolu>0).any() else .5)
    h,w=a.shape[0]//2*2,a.shape[1]//2*2; w4=dolu[:h,:w].reshape(h//2,2,w//2,2); t=w4.sum((1,3)); k=(a[:h,:w]*dolu[:h,:w,None]).reshape(h//2,2,w//2,2,-1).sum((1,3))/np.maximum(t,1)[...,None]
    k=doldur(k,(t>0).astype('f4')); b=np.repeat(np.repeat(k,2,0),2,1); b=np.pad(b,((0,a.shape[0]-b.shape[0]),(0,a.shape[1]-b.shape[1]),(0,0)),'edge'); return np.where(dolu[...,None]>0,a,b)
def paketle(ad,yer,renk,W,H,ND=1,cam=None,DD=1):
    D=Image.new('RGB',(W,H)); N=Image.new('RGB',(W,H),(128,128,255)); G=[]
    for a,(x,y,w,h),isim,*ozel in yer:
        boya=ozel[0] if ozel else renk
        dl=((rd(a,'n').sum(-1)>.05)&((rd(a,'d').max(-1)>.03) if os.path.exists(f'{O}{a}_d.png') else True)&(rd(a,'a')[...,0]>.02)).astype('f4'); dl=np.minimum.reduce([np.roll(dl,(i,j),(0,1)) for i in (-2,0,2) for j in (-2,0,2)]); rk=doldur(boya(a),dl); nk=rd(a,'n'); nk[nk.sum(-1)<.05]=[.5,.5,1.]
        D.paste(Image.fromarray((rk*255).astype('u1')).resize((w,h),Image.LANCZOS),(x,y)); N.paste(Image.fromarray((nk*255).astype('u1')).resize((w,h),Image.LANCZOS),(x,y))
        z=np.load(f'{O}{a}.npz'); v,t,tl,uv=(z[k] for k in ('v','t','tl','uv')); kn='ln' in z  # ln: köşe normali (keskin kenarlı evler)
        U=np.round(uv[tl.ravel()],5); NL=np.round(z['ln'][tl.ravel()],2) if kn else z['nr'][t.ravel()]; key=np.concatenate([t.ravel()[:,None].astype('f8'),U]+([NL] if kn else []),1); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
        vi=t.ravel()[ix]; P=v[vi][:,[0,2,1]]*[1,1,-1]; NN=NL[ix][:,[0,2,1]]*[1,1,-1]; u=U[ix]  # Blender Z yukarı -> Y yukarı
        c=(P.min(0)+P.max(0))/2; c[1]=P[:,1].min(); P=P if kn else P-(z['mer'] if 'mer' in z else c)  # evlerin sıfırı zemin düzeyidir
        UV=np.stack([(x+u[:,0]*w)/W,1-(y+(1-u[:,1])*h)/H],1)
        G.append((isim,P.astype('f4'),np.round(NN*127).astype('i1'),UV.astype('f4'),inv.reshape(-1).astype('u2')))
        if cam and 'cam' in z and len(z['cam']): # ışıklı camlar ayrı ağ: hepsi aynı küçük resmi kullanır
            C=z['cam'].reshape(-1,3)[:,[0,2,1]]*[1,1,-1]; k=len(C)//4; n0=np.cross(C[1::4]-C[0::4],C[2::4]-C[0::4]); n0/=np.linalg.norm(n0,axis=1)[:,None]; cx,cy,cs=cam; q=np.array([[0,0],[1,0],[1,1],[0,1]],'f4'); UU=np.concatenate([(q+[i//2%2,i%2])/2 for i in range(k)])
            G.append((isim+'_cam',C.astype('f4'),np.round(np.repeat(n0,4,0)*127).astype('i1'),np.stack([(cx+3+UU[:,0]*(cs-6))/W,1-(cy+3+(1-UU[:,1])*(cs-6))/H],1).astype('f4'),(np.arange(k)[:,None]*4+[0,1,2,0,2,3]).reshape(-1).astype('u2')))
    if cam: D.paste(Image.fromarray(pencere_resmi(cam[2])),cam[:2])
    (D if DD==1 else D.resize((W//DD,H//DD),Image.LANCZOS)).save(f'{O}{ad}_d.webp',quality=88,method=6); (N if ND==1 else N.resize((W//ND,H//ND),Image.LANCZOS)).save(f'{O}{ad}_n.webp',quality=88,method=6)
    bas=[]; veri=b''
    for isim,P,NN,UV,I in G:
        lo,hi=P.min(0),P.max(0); q=np.round((P-lo)/(hi-lo)*65535).astype('u2'); q=np.concatenate([q,np.zeros((len(q),1),'u2')],1); NN=np.concatenate([NN,np.zeros((len(NN),1),'i1')],1); uq=np.round(np.clip(UV,0,1)*65535).astype('u2')
        bas.append(dict(ad=isim,n=len(P),i=len(I),lo=[round(float(x),4) for x in lo],hi=[round(float(x),4) for x in hi],o=len(veri))); veri+=q.tobytes()+NN.tobytes()+uq.tobytes()+I.tobytes(); veri+=b'\0'*(-len(veri)%4)
    j=json.dumps(bas).encode(); j+=b' '*(-len(j)%4); open(f'{O}{ad}.bin','wb').write(struct.pack('<I',len(j))+j+veri)
    print(ad,[(b['ad'],b['n'],b['i']//3,b['lo'],b['hi']) for b in bas],[os.path.getsize(O+ad+s)//1024 for s in ('_d.webp','_n.webp','.bin')])
if __name__=='__main__':
    if 'kar' in sys.argv: paketle('karlar',[('blok',(0,0,1024,768),'blok')],kar_renk,1024,768)
    if 'ev' in sys.argv: paketle('evler',[('dagevi',(0,0,2048,1024),'dagevi'),('kulube',(0,1024,1024,1024),'kulube'),('odunluk',(1024,1024,1024,512),'odunluk'),('siper',(1280,1536,768,512),'siper',siper_renk)],ev_renk,2048,2048,2,(1024,1536,256))
    if 'buz' in sys.argv: paketle('buzul',[('duvarbuz',(0,0,1024,1024),'duvar'),('yarbuz',(1024,0,1024,1024),'yar'),('serak',(2048,0,512,1024),'serak',blok_renk)],buz_renk,2560,1024,2)
    if 'kaya' in sys.argv: paketle('kayalik',[('namaqualand_cliff_02',(0,0,2048,1024),'duvar'),('mountainside',(0,1024,1024,1024),'yar'),('namaqualand_boulder_04',(1024,1024,1024,1024),'tas')],kaya_renk,2048,2048,2)
    if 'tas' in sys.argv: paketle('taslar',[('namaqualand_boulder_04',(0,0,1024,1024),'tas0'),('namaqualand_boulder_03',(1024,0,1024,1024),'tas1'),('boulder05kar',(0,1024,1024,1024),'tas2'),('namaqualand_boulder_05',(1024,1024,1024,1024),'yassi'),('blok1',(0,2048,1024,1024),'buz0',blok_renk),('blok2',(1024,2048,1024,1024),'buz1',blok_renk)],kaya_renk,2048,3072,2,DD=2)
