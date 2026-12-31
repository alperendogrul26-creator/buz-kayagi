# kaynak fotoğrafı ham modelin ön görüntüsüne esneterek oturtur -> foto_hizali.png
import numpy as np, cv2
i=np.load('on_i.npy'); Z=np.load('ham.npz'); H,W=i.shape
c=cv2.imread('on_renk.png')[...,::-1].copy(); ok=(i>=0).astype('u1'); full=cv2.morphologyEx(ok,cv2.MORPH_CLOSE,np.ones((7,7),'u1')); c=cv2.inpaint(c,((full>0)&(ok==0)).astype('u1'),3,cv2.INPAINT_TELEA); c=cv2.medianBlur(c,5); c[full==0]=255
f=cv2.imread('/mnt/project-files/buz-kayagi/kayakci-lisans/kayakci-arkaplansiz.png',-1); al=f[...,3]; F=f[...,:3][...,::-1].astype('f4'); a=al[...,None]/255.; F=F*a+255*(1-a)
ys,xs=np.nonzero(al>128); fy0,fy1,fx0,fx1=ys.min(),ys.max(),xs.min(),xs.max(); ys,xs=np.nonzero(full); y0,y1,x0,x1=ys.min(),ys.max(),xs.min(),xs.max(); sy=(y1-y0)/(fy1-fy0); sx=(x1-x0)/(fx1-fx0); print('ölçek',sx,sy)
M=np.array([[sx,0,x0-sx*fx0],[0,sy,y0-sy*fy0]],'f4'); G=cv2.warpAffine(F,M,(W,H),flags=cv2.INTER_CUBIC,borderValue=(255,255,255)); Gm=cv2.warpAffine(al,M,(W,H))
def oz(I,m):
    I=I.astype('f4'); r,g,b=I[...,0],I[...,1],I[...,2]; mx=I.max(-1); red=np.clip((r-1.5*np.maximum(g,b))/60,0,1); wh=np.clip((I.min(-1)-110)/60,0,1); m=(m>128 if m.max()>1 else m>0).astype('f4'); return m,red*m,wh*m
A,B=oz(c,full),oz(G,Gm); im=lambda q: np.clip(q[0]*90+q[1]*150+q[2]*70*q[0],0,255).astype('u1')
def dis(a,b,fl=None):
    d=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); d.setFinestScale(1); d.setVariationalRefinementAlpha(40.); return d.calc(a,b,fl)
fl=None
for s in (14,7,3): fl=dis(cv2.GaussianBlur(im(A),(0,0),s),cv2.GaussianBlur(im(B),(0,0),s),fl); fl=cv2.GaussianBlur(fl,(0,0),10 if s>3 else 5)
yy,xx=np.mgrid[0:H,0:W].astype('f4'); O=cv2.remap(G,xx+fl[...,0],yy+fl[...,1],cv2.INTER_CUBIC,borderValue=(255,255,255)); print('kayma px',np.abs(fl[full>0]).mean(),np.percentile(np.abs(fl[full>0]),95))
Om=cv2.remap(Gm,xx+fl[...,0],yy+fl[...,1],cv2.INTER_LINEAR); print('örtüşme',((Om>128)&(full>0)).sum()/((Om>128)|(full>0)).sum())
O=np.clip(O,0,255).astype('u1'); cv2.imwrite('foto_hizali.png',np.dstack([O[...,::-1],Om])); cv2.imwrite('on_dolu.png',c[...,::-1])
mix=(O.astype('f4')*.5+c*.5).astype('u1'); cv2.imwrite('hiza.jpg',np.hstack([c,O,mix])[...,::-1])
