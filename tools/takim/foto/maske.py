import numpy as np,cv2
from scipy import ndimage as N
q=np.load('/root/w/k/kutup.npz'); R,I=q['R'],q['I']; H,W=R.shape; ss=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
k=2048/1333.; bos=R<=0; dolu=~bos
Jb=N.distance_transform_edt(bos&(np.arange(H)[:,None]>250)==False,return_distances=False,return_indices=True)
yari=lambda pts: np.array(pts,float)*k
def egri(sol,sag=None):  # (x,y) noktaları -> her u için v; sağ taraf ayna
    s=yari(sol); d=s if sag is None else yari(sag); x=np.arange(W); y=np.interp(x,s[:,0],s[:,1]); 
    if sag is None: ys=np.interp(W-1-x,s[:,0],s[:,1])
    else: ys=np.interp(x,d[:,0],d[:,1])
    return np.where(x<W/2,y,ys)
ALT=egri([(0,592),(48,590),(80,589),(110,594),(150,584),(190,584),(225,588),(255,587),(268,576),(280,545),(290,518),(303,504),(325,494),(360,488),(400,482),(440,478),(462,462),(480,452),(492,470),(666,470)],[(666,470),(842,470),(853,452),(872,462),(884,478),(905,482),(950,487),(1010,492),(1030,500),(1043,518),(1055,548),(1070,578),(1082,587),(1110,588),(1145,584),(1185,584),(1220,592),(1255,588),(1285,590),(1333,592)])   # kabuk alt kenarı
UK=egri([(0,372),(185,370),(235,368),(285,364),(330,360),(478,357)]); AK=egri([(0,430),(185,434),(235,438),(270,438),(310,432),(360,428),(420,432),(478,440)])  # kayış üst, alt
if __name__=='__main__':
    g=np.clip(N.gaussian_filter(I,1)*2.2,0,255).copy(); r0=N.gaussian_filter(np.where(bos,0,R),6)/np.maximum(N.gaussian_filter(dolu*1.,6),1e-3); e=np.clip((N.gaussian_filter(np.where(bos,r0,R),1.2)-r0)/.004*.5+.5,0,1)*255
    A=np.stack([np.repeat(e[...,None],3,2),g]).astype('u1').copy()
    for a in A:
        for c,col in ((ALT,(255,0,0)),(UK,(0,255,0)),(AK,(0,160,255))): cv2.polylines(a,[np.c_[np.arange(W),c].astype(np.int32)],False,col,2)
    cv2.imwrite('/tmp/gy/z.png',np.vstack([A[0][480:960],A[1][480:960]])[...,::-1])
