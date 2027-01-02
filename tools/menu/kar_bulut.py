#!/usr/bin/env python3
"""Ana ekrandaki kayarak duruşun kar bulutu: kayak kenarından kameraya savrulan toz kar, parçacık hesabıyla önceden üretilir.
Çıktı: public/assets/kar_bulut.webp (gri, 8 sütunlu 256'lık kareler): 6 sıra yoğunluk, 6 sıra ışık, son sıra cama yapışan kar (2 kare) ve ince doku (1 kare).
public/js/karbulut.js bunu aynı kameradan geri yansıtır; KARE, GEN, SIK ve yol (V, YOL, CAM_*) iki dosyada aynı olmalı.
  pip install numba scipy; python3 tools/menu/kar_bulut.py     (1,5 dk), sonra tools/surum.py"""
import os, sys, numpy as np, numba as nb, time
from PIL import Image
N, CAM_R, CAM_A, CAM_Y = int(float(sys.argv[1])) if len(sys.argv) > 1 else 500000, 3.0, 0.16, 0.5
rng = np.random.default_rng(7)
# ---- kaynak: u anındaki kayak yeri (world.js _menuDurus ile aynı yol), kayaklar yana dönük
V, YOL = 15.0, 7.5
u = rng.beta(2.5, 2.0, N).astype(np.float32) * 0.94 + 0.03           # doğuş anı (sn, frenin başından)
sx = (rng.random(N) * 2 - 1) * 1.15
kz = -YOL * (1 - u) ** 2
# öbekler: kenar boyunca ve zamanda değişen kar parçaları; aynı öbekten çıkan taneler birlikte gider, parmak parmak saçak yapar
ox = np.floor((sx + 1.2) / 0.085).astype(int); ot = np.floor(u / 0.022).astype(int)
T = rng.random((64, 64, 6)); o = T[ox % 64, ot % 64]
O2 = T[(np.floor((sx + 1.2 + 0.25 * np.sin(u * 40)) / 0.31).astype(int) + 20) % 64, (np.floor(u / 0.075).astype(int) + 30) % 64]; W = (0.12 + 2.2 * o[:, 0] ** 3) * (0.25 + 1.6 * O2[:, 0] ** 2)                                        # öbeğin ağırlığı
cls = rng.random(N); iri = cls < 0.16                                 # iri: topak, havada az yavaşlar
hiz = V * (1 - u); guc = 0.6 * hiz + 7.0
yuk = np.radians(6 + 40 * np.clip(0.45 * o[:, 1] + 0.3 * O2[:, 1] + 0.25 * rng.random(N), 0, 1) ** 1.25)
sp = guc * (0.55 + 0.75 * np.clip(0.4 * o[:, 2] + 0.35 * O2[:, 2] + 0.25 * rng.random(N), 0, 1)) * np.where(iri, 1.05, 1.0)
yan = 0.34 * sx + 0.22 * (o[:, 3] - 0.5) + rng.normal(0, 0.06, N)
p = np.stack([sx, np.full(N, 0.03), kz + 0.12], 1).astype(np.float32)
v = np.stack([sp * np.cos(yuk) * np.sin(yan), sp * np.sin(yuk), sp * np.cos(yuk) * np.cos(yan)], 1).astype(np.float32)
v += rng.normal(0, 0.16, (N, 3)).astype(np.float32)
k = np.where(iri, rng.uniform(0.25, 0.7, N), rng.uniform(0.9, 2.1, N)).astype(np.float32)   # hava direnci
g = np.where(iri, 9.8, rng.uniform(1.2, 3.4, N)).astype(np.float32)                         # toz kar havada asılı kalır
# ---- türbülans: sapmasız (divergence-free) Fourier kipleri
M = 40; kk = rng.normal(0, 1, (M, 3)); kk /= np.linalg.norm(kk, axis=1)[:, None]; lam = np.exp(rng.uniform(np.log(0.28), np.log(2.2), M)); kw = (2 * np.pi / lam)[:, None] * kk
am = np.cross(kk, rng.normal(0, 1, (M, 3))); am /= np.linalg.norm(am, axis=1)[:, None]; am *= (lam ** 0.55)[:, None] * 0.62; ph = rng.uniform(0, 6.28, M); om = rng.normal(0, 2.2, M)
kw, am, ph, om = [a.astype(np.float32) for a in (kw, am, ph, om)]
@nb.njit(parallel=True, fastmath=True)
def adim(p, v, u, k, g, t, dt, kw, am, ph, om):
    for i in nb.prange(len(p)):
        a = t - u[i]
        if a < 0: continue
        h = min(dt, a); wx = wy = wz = 0.0
        for m in range(len(ph)):
            c = np.cos(kw[m, 0] * p[i, 0] + kw[m, 1] * p[i, 1] + kw[m, 2] * p[i, 2] + ph[m] + om[m] * t); wx += am[m, 0] * c; wy += am[m, 1] * c; wz += am[m, 2] * c
        s = min(1.0, a * 3.0); wx *= s; wy = wy * s; wz = wz * s + 0.9 * s   # hafif esinti kameraya doğru
        e = 1 - np.exp(-k[i] * h)
        v[i, 0] += (wx * 1.5 - v[i, 0]) * e; v[i, 1] += (wy * 1.5 - g[i] / k[i] - v[i, 1]) * e; v[i, 2] += (wz * 1.5 - v[i, 2]) * e
        for d in range(3): p[i, d] += v[i, d] * h
        if p[i, 1] < 0.01: p[i, 1] = 0.01; v[i, 0] *= 0.4; v[i, 2] *= 0.4; v[i, 1] = 0
# ---- sanal kamera: oyundakiyle aynı yer; kare köşeye doğru sıkıştırılır ki ortası keskin kalsın
S, GEN, SIK = 256, 1.25, 1.4; R2 = S * 2
cam = np.array([np.sin(CAM_A) * CAM_R, CAM_Y, np.cos(CAM_A) * CAM_R]); hed = np.array([0, 0.95, 0]); F = hed - cam; F /= np.linalg.norm(F); Rr = np.cross(F, [0, 1, 0]); Rr /= np.linalg.norm(Rr); U = np.cross(Rr, F)
gun = np.array([-0.62, 0.6, 0.42]); gun /= np.linalg.norm(gun)     # güneş solda, yukarıda, kamera tarafında: oyunda yer, kayakçının yüzü güneş alacak diye seçilir
def isik(p, w, canli):                                                # güneşe doğru kar kalınlığı: ızgarada biriktir
    a = gun; b = np.cross(a, [0, 1, 0.01]); b /= np.linalg.norm(b); c = np.cross(a, b); q = np.stack([p @ b, p @ c, p @ a], 1); lo = np.array([-4.5, -4.5, -5.5]); dx = 0.09; n = 110
    ij = np.clip(((q - lo) / dx).astype(int), 0, n - 1); G = np.bincount((ij[:, 0] * n + ij[:, 1]) * n + ij[:, 2], weights=w * canli, minlength=n ** 3).reshape(n, n, n) / dx ** 2
    from scipy.ndimage import gaussian_filter; G = gaussian_filter(G, 1.0); C = np.cumsum(G[:, :, ::-1], 2)[:, :, ::-1]; return C[ij[:, 0], ij[:, 1], ij[:, 2]]
from scipy.ndimage import gaussian_filter, zoom
def ciz(p, v, t, yog, ag):
    yas = t - u; ok = yas > 0; sh = rng.random(N) * 0.022; P = p - v * sh[:, None]  # perde açıklığı: hareket bulanıklığı
    d = P - cam; z = d @ F; ok &= z > 0.12; x = d @ Rr / np.maximum(z, 0.01); y = d @ U / np.maximum(z, 0.01); ok &= (abs(x) < GEN * 1.3) & (abs(y) < GEN * 1.3)
    sn = np.exp(-np.maximum(0, yas - 0.75) * 1.5) * np.clip((z - 0.12) / 0.25, 0, 1)   # zamanla dağılır
    ts = isik(p, yog * W * sn, ok | (yas > 0)); L = 0.3 + 0.38 * np.exp(-ts * 0.16) + 0.32 * np.exp(-ts * 0.9)
    yar = np.where(iri, 0.012 + 0.016 * o[:, 4], 0.014 + 0.17 * (1 - np.exp(-np.maximum(yas, 0) * 1.3)))   # öbeğin yarıçapı (m)
    f = lambda s: np.sign(s) * np.abs(s) * (1 + SIK) / (1 + SIK * np.abs(s)); X = (f(x / GEN) * 0.5 + 0.5) * R2; Y = (0.5 - f(y / GEN) * 0.5) * R2; J = (1 + SIK) / (1 + SIK * np.hypot(x, y) / GEN) ** 2
    rp = yar / np.maximum(z, 0.01) * R2 / (2 * GEN) * J; lev = np.clip(np.round(np.log2(np.maximum(rp, 0.8))), 0, 6).astype(int); kal = W * yog * sn / (yar ** 2)  # öbeğin ortasındaki kalınlık
    dl = np.clip(((z - 0.1) / 0.5).astype(int), 0, 13); A = np.ones((R2, R2)); C = np.zeros((R2, R2))
    for s in range(14):
        ta = np.zeros((R2, R2)); tl = np.zeros((R2, R2)); m = ok & (dl == s)
        if not m.any(): continue
        for l in range(7):
            q = m & (lev == l)
            if not q.any(): continue
            n = R2 >> l; i = (Y[q] / 2 ** l).astype(int) + 4; j = (X[q] / 2 ** l).astype(int) + 4; w = n + 8; g2 = (i >= 0) & (j >= 0) & (i < w) & (j < w); b = i[g2] * w + j[g2]; a = (rp[q] ** 2 / 4.0 ** l * kal[q])[g2]
            ga = gaussian_filter(np.bincount(b, a, w * w).reshape(w, w), 1.0); gl = gaussian_filter(np.bincount(b, a * L[q][g2], w * w).reshape(w, w), 1.0)
            if l: ga, gl = [zoom(h, 2 ** l, order=1, grid_mode=True, mode='nearest')[4 * 2 ** l:4 * 2 ** l + R2, 4 * 2 ** l:4 * 2 ** l + R2] for h in (ga, gl)]
            else: ga, gl = ga[4:-4, 4:-4], gl[4:-4, 4:-4]
            ta += ga; tl += gl
        al = 1 - np.exp(-ta); C += A * al * tl / np.maximum(ta, 1e-6); A *= 1 - al
    a = 1 - A; return a, C / np.maximum(a, 1e-4)
# ---- cama yapışan kar ve ince doku
def gurultu(h, w, p, lo, hi=9):
    fr = np.sqrt(np.fft.fftfreq(h)[:, None] ** 2 + np.fft.rfftfreq(w)[None] ** 2); f = fr.copy(); f[0, 0] = 1; q = np.fft.rfft2(rng.standard_normal((h, w))) * f ** -p; q[(fr < lo) | (fr > hi)] = 0; q = np.fft.irfft2(q, s=(h, w)); return q / q.std()
def camlekesi():  # cama yapışan kar: iri ufak lekelerin kalınlığı, 2 kat büyük çizilip küçültülür
    h, w = S * 2, S * 4; y, x = np.mgrid[0:h, 0:w].astype(float); F = np.zeros((h, w)); top, tane = gurultu(h, w, 1.5, 0.01, 0.12), gurultu(h, w, 0.7, 0.06, 0.3)
    wx, wy = gurultu(h, w, 2.0, 0.004, 0.05), gurultu(h, w, 2.0, 0.004, 0.05)
    def leke(r, g0, sac):  # bir çarpma: düzensiz gövde ve bir yöne saçılan kırıntılar
        cx, cy, yon, uz = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(0, 6.28), rng.uniform(1.0, 1.9); g = int(r * 2.6) + 6; x0, x1, y0, y1 = max(0, int(cx) - g), min(w, int(cx) + g), max(0, int(cy) - g), min(h, int(cy) + g); k = np.s_[y0:y1, x0:x1]
        u, v = (x[k] - cx) * np.cos(yon) + (y[k] - cy) * np.sin(yon), -(x[k] - cx) * np.sin(yon) + (y[k] - cy) * np.cos(yon); d = np.hypot(u / uz + wx[k] * r * 0.5, v + wy[k] * r * 0.5) / r + 0.2 * top[k] + 0.13 * tane[k]
        F[k] = np.maximum(F[k], g0 * np.clip(1.15 - np.abs(d) ** 1.5, 0, 1))
        for _ in range(sac):
            a = yon + rng.normal(0, 0.5); q = r * rng.uniform(1.1, 3.2); px, py, b = int(cx + np.cos(a) * q), int(cy + np.sin(a) * q), rng.uniform(1.2, 4.5)
            if 8 < px < w - 8 and 8 < py < h - 8: kk = np.s_[py - 8:py + 8, px - 8:px + 8]; F[kk] = np.maximum(F[kk], g0 * 0.8 * np.exp(-((x[kk] - px) ** 2 + ((y[kk] - py) * rng.uniform(0.7, 1.5)) ** 2) / b ** 2) * (1 + 0.3 * tane[kk]))
    for _ in range(95): leke(rng.uniform(13, 40), rng.uniform(0.6, 1), 16)
    for _ in range(260): leke(rng.uniform(3.5, 12), rng.uniform(0.45, 0.95), 5)
    F = np.clip(F * (1 + 0.16 * top) + 0.07 * tane * (F > 0.03), 0, 1); return F.reshape(S, 2, S * 2, 2).mean((1, 3))
if __name__ == '__main__':
    KARE = [0.06 + i / 30 for i in range(33)] + [0.06 + 32 / 30 + (i + 1) / 13 for i in range(15)]; t = 0.0; dt = 1 / 120; yog = 105 / N; cik = []; t0 = time.time()
    for hz in KARE:
        while t < hz - 1e-6: h = min(dt, hz - t); t += h; adim(p, v, u, k, g, t, h, kw, am, ph, om)
        a, l = ciz(p, v, t, yog, None); cik.append((a, l)); print(f'{hz:.2f} sn: kapladığı {a.mean():.2f}', f'{time.time() - t0:.0f} s', flush=True)
    a, l = [np.array([c[q] for c in cik], np.float32) for q in (0, 1)]; K = np.zeros((13 * S, 8 * S), np.float32); kucult = lambda m: m.reshape(S, 2, S, 2).mean((1, 3))
    for i in range(48):
        A = kucult(a[i]); w = gaussian_filter(a[i], 14) + 1e-3; L = gaussian_filter(a[i] * l[i], 14) / w; L = kucult(l[i] * np.minimum(1, a[i] * 6) + L * (1 - np.minimum(1, a[i] * 6)))  # saydam yerde ışık komşudan: sıkıştırma kenarı kirletmez
        K[(i // 8) * S:(i // 8 + 1) * S, (i % 8) * S:(i % 8 + 1) * S] = A; K[(6 + i // 8) * S:(7 + i // 8) * S, (i % 8) * S:(i % 8 + 1) * S] = L
    rng = np.random.default_rng(5); K[12 * S:, :2 * S] = camlekesi()
    d = 0.55 * gurultu(S, S, 1.5, 0.008, 0.06) + 0.45 * gurultu(S, S, 1.0, 0.05, 0.3); K[12 * S:, 2 * S:3 * S] = (0.5 + d / d.std() * 0.2).clip(0, 1)
    yol = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'kar_bulut.webp'); Image.fromarray((K * 255).clip(0, 255).astype(np.uint8)).save(yol, quality=62, method=6); print(os.path.getsize(yol) // 1024, 'KB')
