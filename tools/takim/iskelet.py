# iskelet: eklem yerleri (grup uzayı, kayak tabanı y=0) — hem ağırlık hesabı hem oyun bunu kullanır
import numpy as np
D=np.pi/180
KY={1:((.1600,0,.0034),1.0),-1:((-.1950,0,.0034),-1.0)}   # kayak ekseni: yer, sapma (derece)
def ky(sg,p):
    (x,y,z),a=KY[sg]; a*=D; p=np.asarray(p,float); return np.array([x+p[0]*np.cos(a)+p[2]*np.sin(a),y+p[1],z-p[0]*np.sin(a)+p[2]*np.cos(a)])
J={'Hips':(0,.971,0),'Spine':(0,1.073,-.004),'Spine1':(0,1.193,-.008),'Spine2':(0,1.314,-.012),'Neck':(0,1.560,-.018),'Head':(.003,1.655,.004)}
PAR={'Hips':None,'Spine':'Hips','Spine1':'Spine','Spine2':'Spine1','Neck':'Spine2','Head':'Neck'}
for sg,s in ((1,'Left'),(-1,'Right')):
    J.update({s+'Shoulder':(sg*.04,1.495,-.015),s+'Arm':(sg*.200,1.478,-.030),s+'ForeArm':(sg*.294,1.250,-.045),s+'Hand':(sg*.372,1.019,.012 if sg>0 else .022),
      s+'UpLeg':(sg*.103,.925,.004),s+'Leg':(.156 if sg>0 else -.170,.525,-.016),s+'Foot':tuple(ky(sg,(0,.129,-.05))),s+'ToeBase':tuple(ky(sg,(0,.040,.075)))})
    PAR.update({s+'Shoulder':'Spine2',s+'Arm':s+'Shoulder',s+'ForeArm':s+'Arm',s+'Hand':s+'ForeArm',s+'UpLeg':'Hips',s+'Leg':s+'UpLeg',s+'Foot':s+'Leg',s+'ToeBase':s+'Foot'})
AD=list(J); UC={'Hips':'Spine','Spine':'Spine1','Spine1':'Spine2','Spine2':'Neck','Neck':'Head','LeftToeBase':None,'RightToeBase':None,'Head':None}
for s in ('Left','Right'): UC.update({s+'Shoulder':s+'Arm',s+'Arm':s+'ForeArm',s+'ForeArm':s+'Hand',s+'Hand':None,s+'UpLeg':s+'Leg',s+'Leg':s+'Foot',s+'Foot':s+'ToeBase'})
