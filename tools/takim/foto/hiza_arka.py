# arkadan çekilmiş resmi ham modelin arka görüntüsüne (siluetten) esneterek oturtur: python hiza_arka.py <resim> -> foto_arka_hizali.png
import sys, numpy as np, cv2
from scipy import ndimage as N
i=np.load('arka_i.npy'); H,W=i.shape; ok=(i>=0).astype('u1'); full=cv2.morphologyEx(ok,cv2.MORPH_CLOSE,np.ones((7,7),'u1'))
f=cv2.imread(sys.argv[1],-1)
if f.shape[0]<900: f=cv2.resize(f,None,fx=6,fy=6,interpolation=cv2.INTER_CUBIC)
F=f[...,:3][...,::-1].astype('f4'); bg=(F.min(-1)>236).astype('u1'); lab,n=N.label(bg); kenar=np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]]); bos=np.isin(lab,kenar[kenar>0])
bos|=N.binary_dilation(bos,iterations=2)&(F.min(-1)>215); al=(~bos).astype('u1')*255; al=cv2.morphologyEx(al,cv2.MORPH_OPEN,np.ones((5,5),'u1'))
# ham modelde baş yok sayılmaz: iki silueti de boy ve ene göre oturt
ys,xs=np.nonzero(al>128); fy0,fy1,fx0,fx1=ys.min(),ys.max(),xs.min(),xs.max(); ys,xs=np.nonzero(full); y0,y1,x0,x1=ys.min(),ys.max(),xs.min(),xs.max(); sy=(y1-y0)/(fy1-fy0); sx=(x1-x0)/(fx1-fx0); print('ölçek',sx,sy)
M=np.array([[sx,0,x0-sx*fx0],[0,sy,y0-sy*fy0]],'f4'); G=cv2.warpAffine(F,M,(W,H),flags=cv2.INTER_CUBIC,borderValue=(255,255,255)); Gm=cv2.warpAffine(al,M,(W,H))
sdf=lambda m: np.clip(cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(1-m,cv2.DIST_L2,5),-40,40)
A=(sdf(full)*3+128).astype('u1'); B=(sdf((Gm>128).astype('u1'))*3+128).astype('u1')
def dis(a,b,fl=None):
    d=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); d.setFinestScale(1); d.setVariationalRefinementAlpha(40.); return d.calc(a,b,fl)
fl=None
for s in (14,7,3): fl=dis(cv2.GaussianBlur(A,(0,0),s),cv2.GaussianBlur(B,(0,0),s),fl); fl=cv2.GaussianBlur(fl,(0,0),12 if s>3 else 6)
yy,xx=np.mgrid[0:H,0:W].astype('f4'); O=cv2.remap(G,xx+fl[...,0],yy+fl[...,1],cv2.INTER_CUBIC,borderValue=(255,255,255)); Om=cv2.remap(Gm,xx+fl[...,0],yy+fl[...,1],cv2.INTER_LINEAR)
print('kayma px',np.abs(fl[full>0]).mean(),np.percentile(np.abs(fl[full>0]),95),'örtüşme',((Om>128)&(full>0)).sum()/((Om>128)|(full>0)).sum())
O=np.clip(O,0,255).astype('u1'); cv2.imwrite('foto_arka_hizali.png',np.dstack([O[...,::-1],Om]))
c=cv2.imread('arka_sekil.png')[...,::-1]; mix=(O.astype('f4')*.5+c*.5).astype('u1'); cv2.imwrite('hiza_arka.jpg',cv2.resize(np.hstack([c,O,mix])[...,::-1],None,fx=.6,fy=.6))
