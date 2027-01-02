#!/usr/bin/env python3
"""Ana menüde kayakçı dururken ekrana sıçrayan kar (public/assets/cam_kar.webp): 4x3 kare, cama yapışmış toz kar.
İlk iki sıra tek lekeler. Son sıra ekranı kaplayan kalın parçalar: renk dolu, saydamlık ise karın kalınlığı (50 + 205 x kalınlık);
main.js kalınlığı eşikten geçirip parçayı ince yerinden başlayarak eritir.
Her leke tanelidir: ortası sık, kenara doğru tek tek tanelere dağılır, çarpma yönünde saçılır. Top top pamuk gibi durmasın diye biçim
yuvarlaklardan değil, yoğunluk alanının ince taneli gürültüyle kesilmesinden çıkar.
  python3 tools/menu/cam_kar.py      sonra tools/surum.py"""
import os, sys
import numpy as np
from PIL import Image
S, B = 256, 2
rng = np.random.default_rng(23); n = S * B
f0 = np.sqrt(np.fft.fftfreq(n)[:, None] ** 2 + np.fft.rfftfreq(n)[None] ** 2); fr = f0.copy(); fr[0, 0] = 1
def gurultu(p, lo, hi=9):
    w = np.fft.rfft2(rng.standard_normal((n, n))) * fr ** -p; w[(fr < lo) | (fr > hi)] = 0; q = np.fft.irfft2(w, s=(n, n)); return q / q.std()
bul = lambda a, r: np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * r * f0) ** 2), s=(n, n))
yum = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
y, x = (np.mgrid[0:n, 0:n] / n - 0.5) * 2; atlas = np.zeros((3 * S, 4 * S, 4), np.uint8)
for k in range(8):
    yon = rng.uniform(0, 6.283); iri = k < 5; D = np.zeros((n, n))
    for i in range(5 if iri else 3):  # birkaç çarpma yeri: yöne doğru uzar
        a = yon + rng.normal(0, 0.5); r = rng.uniform(0, 0.34) * (i > 0); cx, cy = np.cos(a) * r, np.sin(a) * r
        u = (x - cx) * np.cos(yon) + (y - cy) * np.sin(yon); v = -(x - cx) * np.sin(yon) + (y - cy) * np.cos(yon); g = rng.uniform(0.2, 0.34) * (1 if iri else 0.62)
        D = np.maximum(D, rng.uniform(0.75, 1) * np.exp(-((u / (g * 1.35)) ** 2 + (v / g) ** 2)))
    for _ in range(34):  # saçılan iri parçalar: kenarları gürültüyle kırılır
        a = yon + rng.normal(0, 0.9); q = 0.12 + 0.72 * rng.random() ** 0.8; g = 0.012 + 0.05 * rng.random() ** 2.5; D = np.maximum(D, rng.uniform(0.6, 0.95) * np.exp(-((x - np.cos(a) * q) ** 2 + (y - np.sin(a) * q) ** 2) / g ** 2))
    aci = np.arctan2(y, x); r = np.hypot(x, y); isin = sum(np.cos(aci * m + rng.uniform(0, 6.283)) * 0.5 ** (m / 9) for m in range(3, 16)) / 3
    alan = D * 2.5 - 0.92 + 0.3 * isin * np.exp(-((r - 0.42) / 0.3) ** 2) + 0.34 * gurultu(1.6, 0.006, 0.05)
    tane = gurultu(0.9, 0.03, 0.15); ince = gurultu(0.0, 0.14, 0.3)
    alan = np.minimum(alan, 1.1) + 0.62 * tane * (0.5 + 0.5 * yum(0.9, -0.3, alan)) + 0.16 * ince
    kenar = 1 - yum(0.8, 0.97, r); A = yum(0.28, 0.95, alan - (1 - kenar) * 3)
    kalin = bul(A, 9); yuk = bul(alan.clip(0, 2), 1.2) * 3.2 + kalin * 16
    gy, gx = np.gradient(yuk); nz = 1 / np.sqrt(gx * gx + gy * gy + 1); isik = (gx * 0.5 + gy * 0.6) * nz + nz * 0.8  # ışık sol üstten
    t = np.clip(0.2 + 0.7 * isik + 0.22 * (kalin - 0.5), 0, 1)[..., None]; A = A * (0.5 + 0.46 * yum(0.15, 0.75, kalin))
    golge, ak = np.array([158, 184, 220.]), np.array([255, 255, 255.])
    im = np.concatenate([golge * (1 - t) + ak * t, A[..., None] * 255], 2); on = np.concatenate([im[..., :3] * im[..., 3:] / 255, im[..., 3:]], 2)
    on = np.stack([bul(on[..., c], 1.1) for c in range(4)], 2); im = np.concatenate([on[..., :3] / np.maximum(on[..., 3:], 1) * 255, on[..., 3:]], 2).clip(0, 255).astype(np.uint8)
    atlas[(k // 4) * S:(k // 4 + 1) * S, (k % 4) * S:(k % 4 + 1) * S] = np.array(Image.fromarray(im).resize((S, S), Image.LANCZOS))
for k in range(4):  # kalın parçalar
    top = gurultu(1.9, 0.006, 0.035); tane = gurultu(1.1, 0.03, 0.14); ince = gurultu(0.2, 0.12, 0.34)
    aci = np.arctan2(y, x); isin = sum(np.cos(aci * m + rng.uniform(0, 6.283)) * 0.6 ** (m / 5) for m in range(2, 15)); isin /= np.abs(isin).max()
    r = np.hypot(x, y) / (0.66 + 0.24 * isin) + 0.1 * top + 0.05 * tane  # çarpma lekesi: kolları ve girintileri olan düzensiz kenar
    F = 1.1 * (1 - np.clip(r, 0, 2) ** 2.1) + 0.15 * top + 0.1 * tane + 0.06 * ince
    for _ in range(60):  # çevreye saçılan parçalar
        a = rng.uniform(0, 6.283); q = 0.5 + 0.42 * rng.random(); g = 0.012 + 0.05 * rng.random() ** 2.5; F = np.maximum(F, rng.uniform(0.3, 0.9) * np.exp(-((x - np.cos(a) * q) ** 2 + (y - np.sin(a) * q) ** 2) / g ** 2) + 0.12 * tane - 0.05)
    F = np.clip(F * yum(0.98, 0.84, np.hypot(x, y)), 0, 1)
    topak = gurultu(1.5, 0.014, 0.05)  # avuç avuç topaklar: kenarı mavi, üstü ak
    yuk = bul(top, 4) * 3 + bul(topak, 2) * 3.4 + bul(tane, 1.4) * 1.5 + ince * 0.75
    gy, gx = np.gradient(yuk); nz = 1 / np.sqrt(gx * gx + gy * gy + 1); isik = (gx * 0.45 + gy * 0.65) * nz + nz * 0.8
    t = np.clip(0.34 + 0.52 * isik + 0.07 * topak + 0.05 * top - 0.34 * yum(0.62, 0.05, F) - 0.1 * (rng.random((n, n)) > 0.9), 0, 1)[..., None]
    im = np.concatenate([np.array([146, 176, 216.]) * (1 - t) + np.array([255, 255, 255.]) * t, 50 + 205 * F[..., None]], 2).clip(0, 255).astype(np.uint8)
    atlas[2 * S:, k * S:(k + 1) * S] = np.array(Image.fromarray(im).resize((S, S), Image.LANCZOS))
yol = os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])), '..', '..', 'public', 'assets', 'cam_kar.webp')
Image.fromarray(atlas).save(yol, quality=60, alpha_quality=60, method=6); print(os.path.getsize(yol) // 1024, 'KB')
