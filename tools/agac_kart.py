# agacbak.mjs'nin pişirdiği altı görünümü tek kart dokusuna (trees.webp, 6 x 512x1024) dizer; saydam yerlere kenar rengi yayılır ki uzakta açık/koyu hale çıkmasın
import sys, numpy as np
from PIL import Image
def bul(m, r):  # üç kez kutu bulanıklığı (ondalık sayıyla)
    for ax in (0, 1):
        for _ in range(3):
            q = np.pad(m, [(r + 1, r) if i == ax else (0, 0) for i in (0, 1)], mode='edge').cumsum(ax, dtype=np.float64)
            n = q.shape[ax]; m = ((np.take(q, range(2 * r + 1, n), ax) - np.take(q, range(0, n - 2 * r - 1), ax)) / (2 * r + 1)).astype(np.float32)
    return m
src, out = sys.argv[1:3]; A = Image.new('RGBA', (3072, 1024))
for i in range(6):
    x = Image.open(f'{src}{i}.png').convert('RGBA'); a = np.asarray(x).astype(np.float32) / 255
    pm = a.copy(); pm[..., :3] *= a[..., 3:]  # alfa ile çarpılmış küçültme
    ch = [Image.fromarray(pm[..., k]).resize((512, 1024), Image.LANCZOS) for k in range(4)]; p = np.clip(np.stack([np.asarray(c) for c in ch], -1), 0, 1)
    al = p[..., 3]; rgb = np.where(al[..., None] > 0.02, p[..., :3] / np.maximum(al[..., None], 0.02), 0)
    dol, w = rgb * (al[..., None] > 0.3), (al > 0.3).astype(np.float32)
    for r in (2, 6, 18, 60):  # içten dışa yayma
        f = lambda m: bul(m, r)
        bw = f(w); bl = np.stack([f(dol[..., k].astype(np.float32)) for k in range(3)], -1) / np.maximum(bw[..., None], 1e-4)
        yeni = (w < 0.5) & (bw > 0.02); dol[yeni] = bl[yeni]; w[yeni] = 1
    rgb = np.where(al[..., None] > 0.6, rgb, dol)
    A.paste(Image.fromarray((np.clip(np.dstack([rgb, al]), 0, 1) * 255).astype(np.uint8), 'RGBA'), (i * 512, 0))
A.save(out, quality=86, alpha_quality=90, method=6, exact=True); print(A.size)
