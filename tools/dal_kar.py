# Karlı ladin dalı dokusunda sert beyaz lekeleri yumuşatır, yeşili canlandırır (fir_branch.py'nin çıktısı üstünde çalışır).
# python3 tools/dal_kar.py <girdi.webp> public/assets/fir_branch.webp
import sys, numpy as np
from PIL import Image
KAR, KARK, YESIL, BUL = (222, 232, 246), .75, (.74, 1.02, .86), 5
im = np.asarray(Image.open(sys.argv[1]).convert('RGBA'), np.float32); r, g, b, a = [im[..., i] for i in range(4)]; al = a / 255
s = al * np.clip((np.minimum(r, b) - 60) / 90, 0, 1)
def kutu(v):  # (2*BUL+1)² ortalama, kenarda son piksel
    for e in (0, 1):
        p = np.pad(v, [(BUL + 1, BUL) if i == e else (0, 0) for i in range(2)], 'edge'); c = np.cumsum(p, e, np.float64); n = 2 * BUL + 1
        v = (np.take(c, range(n, c.shape[e]), e) - np.take(c, range(0, c.shape[e] - n), e)) / n
    return v
S, K = kutu(kutu(s)), kutu(kutu(al)); l = .3 * r + .59 * g + .11 * b
k = np.minimum(1, S / np.maximum(.05, K) * 1.15) * KARK * (.55 + .45 * np.minimum(1, s)); y = np.where(s > .5, 50, l * 1.05)
o = [q + (KAR[i] - q) * k for i, q in enumerate((y * YESIL[0], y * 1.18 * YESIL[1], y * .72 * YESIL[2]))]
Image.fromarray(np.clip(np.dstack(o + [a]) + .5, 0, 255).astype(np.uint8)).save(sys.argv[2], quality=90, alpha_quality=95, method=6, exact=True)
