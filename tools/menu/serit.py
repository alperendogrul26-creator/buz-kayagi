#!/usr/bin/env python3
"""Bölüm haritasının dağ görüntüleri: oyunun içinden çekilmiş kare görüntüden (1800x1800) üç boy üretir.
  python3 tools/menu/serit.py <görüntü klasörü>     klasörde <harita>.png olur (kartal, park, orman, zirve, kanyon, yilan, firtina, buzul)
_d: telefon dikken kapalı şerit, _y: yatayken kapalı şerit, _b: açık dağın büyük görüntüsü. Sonra tools/surum.py çalıştırılır."""
import os, sys
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])), '..', '..', 'public', 'assets', 'seritler'); os.makedirs(D, exist_ok=True)
ORTA = dict(kartal=.5, park=.5, orman=.5, zirve=.5, kanyon=.5, yilan=.42, firtina=.3, buzul=.56)  # dar görüntünün yatay ortası
UST = dict(kartal=.13, park=.14, orman=.17, zirve=.05, kanyon=.2, yilan=.28, firtina=.13, buzul=.12)  # şeridin başladığı yer
top = 0
for ad, x in ORTA.items():
    im = Image.open(os.path.join(sys.argv[1], ad + '.png')).convert('RGB'); W = im.width
    def yaz(kutu, boy, ek, q):
        global top; p = os.path.join(D, f'{ad}_{ek}.webp'); im.crop(tuple(round(v * W) for v in kutu)).resize(boy, Image.LANCZOS).save(p, quality=q, method=6); top += os.path.getsize(p); return os.path.getsize(p) // 1024
    u = UST[ad]; d = yaz((0, u, 1, u + .3), (960, 288), 'd', 66); w = .36; x0 = min(1 - w, max(0, x - w / 2)); y = yaz((x0, .02, x0 + w, .02 + w * 1.9), (400, 760), 'y', 64); b = yaz((0, 0, 1, 1), (1080, 1080), 'b', 66)
    print(ad, 'd', d, 'y', y, 'b', b, 'KB')
print('toplam', top // 1024, 'KB')
