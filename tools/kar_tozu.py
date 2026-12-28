#!/usr/bin/env python3
"""Savrulan kar atlası (public/assets/kar_tozu.webp): 4x2 kare. Üst sıra yumuşak kenarlı toz, alt sıra ince tane kümeleri.

Her toz öbeği 3B yoğunluk olarak kurulur ve ışık üç yönden (sağ, üst, sol) hacmin içinden geçirilir:
R = sağdan, G = üstten, B = soldan gelen ışıkta görünen parlaklık, A = örtücülük.
Oyunda (js/kar.js) güneşin yönüne göre bu üç kanal karıştırılır; öbek düz beyaz leke değil, hacimli görünür.
Tane kümesinde A her tanenin kendi örtücülüğüdür: oyunda eşik yükseldikçe taneler birer birer kaybolur.
"""
import numpy as np
from PIL import Image
N, S = 128, 256  # hacim çözünürlüğü, atlas karesi
rng = np.random.default_rng(7)
f = np.fft.fftfreq(N)
K = np.sqrt(f[:, None, None] ** 2 + f[None, :, None] ** 2 + np.fft.rfftfreq(N)[None, None, :] ** 2).astype(np.float32)
K[0, 0, 0] = 1


def noise(p, lo=0.0):
    w = np.fft.rfftn(rng.standard_normal((N, N, N), dtype=np.float32)) * K ** -p
    w[K < lo] = 0
    n = np.fft.irfftn(w, s=(N, N, N), axes=(0, 1, 2)).astype(np.float32)
    return n / n.std()


y, x, z = np.meshgrid(*[np.linspace(-1, 1, N, dtype=np.float32)] * 3, indexing='ij')  # y aşağı artar
atlas = np.zeros((2 * S, 4 * S, 4), np.uint8)
for k in range(4):
    # gövde: birkaç kardan topak; büyük dalga topak biçimini, ince dalga un ufak kenarı verir
    body = np.full((N, N, N), -9, np.float32)
    for _ in range(7):
        a, r = rng.uniform(0, 6.283), rng.uniform(0, 0.42)
        c = (np.sin(a) * r * 0.8 + 0.05, np.cos(a) * r, rng.uniform(-0.25, 0.25))
        R = rng.uniform(0.26, 0.46)
        body = np.maximum(body, 1 - np.sqrt((y - c[0]) ** 2 + (x - c[1]) ** 2 + (z - c[2]) ** 2) / R)
    d = body * 1.0 + noise(2.3, 0.012) * 0.42 + noise(1.3, 0.06) * 0.12
    edge = np.clip((1 - np.sqrt(x * x + y * y + z * z)) / 0.6, 0, 1); edge = edge * edge * (3 - 2 * edge)
    dens = np.clip(d + 0.25, 0, 1.2) * edge
    ds = 2.0 / N
    ab = 4.6  # ışığın sönmesi
    lr = np.exp(-ab * ds * np.cumsum(dens[:, ::-1], 1)[:, ::-1]); ll = np.exp(-ab * ds * np.cumsum(dens, 1)); lt = np.exp(-ab * ds * np.cumsum(dens, 0))
    tr = np.exp(-3.6 * ds * np.cumsum(dens, 2)); al = 1 - np.exp(-3.6 * ds * dens); w = np.concatenate([np.ones((N, N, 1), np.float32), tr[:, :, :-1]], 2) * al
    A = 1 - tr[:, :, -1]; W = np.maximum(w.sum(2), 1e-4)
    im = np.stack([(w * q).sum(2) / W for q in (lr, lt, ll)] + [A], 2)
    # örtücülüğün sıfır olduğu yerde renk komşudan taşsın (kenarda koyu çizgi olmasın)
    im[..., :3] = np.where(A[..., None] > 0.02, im[..., :3], im[..., :3][A > 0.02].mean(0))
    t = Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).resize((S, S), Image.LANCZOS)
    atlas[(k // 4) * S:(k // 4 + 1) * S, (k % 4) * S:(k % 4 + 1) * S] = np.array(t)
py, px = np.mgrid[0:S, 0:S].astype(np.float32)
for k in range(4):
    A = np.zeros((S, S), np.float32); L = np.full((S, S), 0.8, np.float32)
    for _ in range(620):  # ortası sık, kenarı seyrek; çoğu çok ince, birkaçı iri
        r, a = abs(rng.normal(0, 0.45)), rng.uniform(0, 6.283)
        if r > 0.92: continue
        cx, cy, R = S / 2 * (1 + np.cos(a) * r), S / 2 * (1 + np.sin(a) * r), 1.3 + 2.8 * rng.random() ** 4
        q = np.clip(1.25 - np.hypot(px - cx, py - cy) / R, 0, 1) * rng.uniform(0.55, 1)
        L[q > A] = rng.uniform(0.6, 1); A = np.maximum(A, q)
    atlas[S:, k * S:(k + 1) * S] = (np.stack([L, L, L, A], 2) * 255).astype(np.uint8)
Image.fromarray(atlas).save('public/assets/kar_tozu.webp', quality=84, exact=True, method=6)
