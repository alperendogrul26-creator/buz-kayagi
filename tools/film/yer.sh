# Uzak dağlar: dem.py (yükseklik verisi, NASA/USGS SRTM, AWS terrain tiles) -> ara.py (bakış noktası arar) -> pano.py -> bas.py; gökyüzü: gok.py (Poly Haven puresky HDR, CC0). Hepsi /tmp/dag içinde çalıştırılır.
# gökyüzü + manzara boyama + oyuna kopyalama
cd /tmp/dag; v/bin/python gok.py && (ls *_g.npy | sed 's/_g.npy//' | xargs -P 4 -I{} v/bin/python bas.py {} {}.png tam); A=/home/user/buz-kayagi/public/assets
for a in buzul park kartal orman zirve yilan kanyon firtina; do cp $a.webp $A/ufuk_$a.webp; done; cp sky_f_*.jpg $A/
python3 - <<'P'
import json
p='/home/user/buz-kayagi/public/assets/sky_info.json'; J=json.load(open(p)); G=json.load(open('/tmp/dag/gok.json'))
for a,g in G.items(): J['f_'+a]=dict(sun=g['sun'],sunPeak=2000,horizon='#c8d2dc',isik=1,pus=g['pus'],hale=g['hale'])
open(p,'w').write(json.dumps(J,indent=1))
P
