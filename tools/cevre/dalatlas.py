import numpy as np
from PIL import Image
from paket import doldur
W,H=1024,512; O=np.zeros((H*3,W,4),'f4')
for i in range(3):
    a=np.asarray(Image.open(f'/tmp/bl/dal/dal{i}.png').convert('RGBA'),'f4')/255; A=a[...,3:]; pm=a[...,:3]*A
    a2=pm.reshape(H,2,W,2,3).mean((1,3)); al=A.reshape(H,2,W,2,1).mean((1,3)); c=a2/np.maximum(al,1e-4); c=doldur(np.where(al>.25,c,0),(al[...,0]>.25).astype('f4')); O[i*H:(i+1)*H]=np.concatenate([c,np.clip(al*1.25,0,1)],-1)
kr=np.clip((O[...,0]-.38)/.25,0,1)[...,None]; O[...,:3]*=1+(np.array([.62,.55,.5],'f4')*(1-kr)); O[...,:3]=np.clip(O[...,:3],0,1); Image.fromarray((O*255).astype('u1'),'RGBA').save('/tmp/bl/out/dallar.webp',quality=84,method=6,exact=True)
import os; print(os.path.getsize('/tmp/bl/out/dallar.webp')//1024)
