# paket parçalarını renkli çizer: python pgor.py <takim> <yakin|yaris> çıktı.png "ad:renk,ad:renk" "ay/ax;ay/ax" [boy]
import sys; sys.path[:0]=['/root/w/kod3d']; from yuzey import *; from isin import ciz
T,k,o,ad,yon=sys.argv[1:6]; S=int(sys.argv[6]) if len(sys.argv)>6 else 500; pk=paket(T+('kayakci_yakin.bin' if k=='yakin' else 'kayakci.bin')); V=[];F=[];C=[];n=0
for a in ad.split(','):
    a,r=a.split(':'); q=oku(pk,a); V.append(q['P']); F.append(q['F']+n); n+=len(q['P']); C.append(np.tile([int(r[i:i+2],16) for i in (0,2,4)]+[255],(len(q['P']),1))); print(a,len(q['F']),q['P'].min(0).round(3),q['P'].max(0).round(3))
m=trimesh.Trimesh(np.vstack(V),np.vstack(F),vertex_colors=np.vstack(C).astype('u1'),process=False); A=ciz(m,[tuple(float(x) for x in y.split('/')) for y in yon.split(';')],S); Image.fromarray((A[:S].clip(0,1)*255).astype('u1')).save(o)
