#!/usr/bin/env python3
"""ilk_kare.mjs'in çektiği PNG'leri küçültüp public/assets/afis'e koyar. İngilizce çekim (_en) yalnız pistteki tabela
görüntüyü değiştiriyorsa saklanır, yoksa Türkçe çekim ikisine de yeter. Sonra tools/surum.py çalıştır."""
import glob, os, sys
from PIL import Image, ImageChops
C = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'afis'); os.makedirs(C, exist_ok=True); n = 0
for f in sorted(glob.glob(os.path.join(sys.argv[1], '*_[dy]*.png'))):
    im, h = Image.open(f).convert('RGB'), os.path.join(C, os.path.basename(f)[:-4] + '.webp')
    kucuk = lambda i: i.resize((800, 1739) if '_d' in os.path.basename(f) else (1600, 736), Image.LANCZOS); im = kucuk(im)
    if f.endswith('_en.png'):
        fark = ImageChops.difference(im, kucuk(Image.open(f.replace('_en', '')).convert('RGB'))).convert('L').histogram()
        if sum(fark[40:]) < 300:
            if os.path.exists(h): os.remove(h)
            continue
    for q in range(80, 40, -5):
        im.save(h, quality=q, method=6)
        if os.path.getsize(h) <= 80000: break
    n += os.path.getsize(h)
print(len(os.listdir(C)), 'görüntü', n // 1024, 'KB')
