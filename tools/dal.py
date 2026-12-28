#!/usr/bin/env python3
# Ladin dalı kartı: 1024x512, iki farklı dal (üst/alt yarı), sık iğneli, üst yanı ince karla örtülü.
# Çıktı: public/assets/fir_branch.webp . Kullanım: python3 tools/dal.py
import math, random, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W, H, S = 1024, 256, 3
random.seed(11)

def dal(tohum):
    R = random.Random(tohum)
    renk = Image.new('RGB', (W * S, H * S), (38, 52, 30)); mask = Image.new('L', renk.size, 0)
    dr, dm = ImageDraw.Draw(renk), ImageDraw.Draw(mask)
    def igne(x, y, a, L, k):  # iğne: incelen kısa çizgi
        x2, y2 = x + math.cos(a) * L, y + math.sin(a) * L
        t = R.random(); c = tuple(int(v) for v in (26 + 40 * t * k, 44 + 52 * t * k, 26 + 18 * t * k)); w = int(2.3 * S)
        dr.line([x, y, x2, y2], fill=c, width=w); dm.line([x, y, x2, y2], fill=255, width=w)
    def surgun(x0, y0, a, L, k, der):  # sürgün: çevresi iğne dolu ince dal
        n = max(5, int(L / (2.1 * S))); x, y = x0, y0; eg = R.uniform(-0.25, 0.25) / n
        P = []
        for i in range(n):
            f = i / n; a += eg; x += math.cos(a) * L / n; y += math.sin(a) * L / n; P.append((x, y))
            uz = (9.5 - 4 * f) * S * R.uniform(0.75, 1.15)
            for sg in (-1, 1): igne(x, y, a + sg * R.uniform(0.5, 0.95), uz, k)
            if i % 2 == 0: igne(x, y, a + R.uniform(-0.3, 0.3), uz * 0.9, k * 1.15)
        dr.line([(x0, y0)] + P, fill=(62, 46, 34), width=int(1.6 * S)); dm.line([(x0, y0)] + P, fill=255, width=int(2 * S))
        return P
    cy = H * S * 0.5; n = 46; ana = []
    for i in range(n + 1):
        f = i / n; ana.append(((0.005 + 0.95 * f) * W * S, cy + math.sin(f * 2.2 + tohum) * 7 * S + f * f * 12 * S))
    # önce arkadakiler (koyu), sonra öndekiler (açık)
    for kat, k in ((0, 0.45), (1, 0.8), (2, 1.05)):
        for i in range(2, n):
            if (i + kat) % 3 == 0 and kat < 2 and i > 6: continue
            f = i / n; x, y = ana[i]
            for sg in (-1, 1):
                L = (H * 0.5 * S * 0.96) * (1 - f) ** 0.62 * (0.35 + 0.65 * min(1, f * 7)) * R.uniform(0.72, 1.0) / math.sin(0.95)
                a = sg * R.uniform(0.72, 1.05)
                P = surgun(x, y, a, L, k, 1)
                for j in range(len(P) // 4, len(P) - 3, max(3, len(P) // 5)):  # yan sürgünler
                    if R.random() < 0.75: surgun(*P[j], a - sg * R.uniform(0.4, 0.75) if R.random() < 0.6 else a + sg * R.uniform(0.35, 0.6), L * R.uniform(0.2, 0.34), k, 2)
    surgun(*ana[-3], 0.0, 0.075 * W * S, 1.0, 1)
    for i in range(n): w = int((5.5 - 4 * i / n) * S); dr.line([ana[i], ana[i + 1]], fill=(70, 52, 40), width=w); dm.line([ana[i], ana[i + 1]], fill=255, width=w)
    # kar: iğnelerin üstüne düşmüş ince örtü. Dalın üst yanında toplanır, kümeler hâlinde; iğne dokusu altından okunur
    yg = np.random.default_rng(tohum)
    def lekeli(w, h):  # yumuşak gürültü
        return np.asarray(Image.fromarray((yg.random((h, w)) * 255).astype(np.uint8)).resize(renk.size, Image.BICUBIC)).astype(np.float32) / 255
    n1 = lekeli(26, 9) * 0.6 + lekeli(80, 24) * 0.4
    ust = np.clip(0.62 - (np.arange(H * S) - cy) / (H * S * 0.42), 0, 1.25)[:, None]  # yukarısı karlı, altı yeşil
    c = np.asarray(renk).astype(np.float32); ac = np.clip((c[..., 1] - 44) / 50, 0, 1)
    k = np.clip((n1 * ust + ac * 0.16 - 0.44) / 0.2, 0, 1)[..., None] * 0.93
    c = c * (1 - k) + np.array([232, 240, 251], np.float32) * (0.84 + 0.18 * ac[..., None]) * k
    m = np.asarray(mask).astype(np.float32) / 255
    # renk, kesiğin dışına taşırılır ki kenarda koyu/açık çerçeve oluşmasın
    a = Image.fromarray((m * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)
    pm = Image.fromarray(np.clip(c * m[..., None], 0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)
    A = np.asarray(a).astype(np.float32)[..., None] / 255; C = np.asarray(pm).astype(np.float32)
    bp, ba = C.copy(), A.copy(); out = np.where(A > 0.02, C / np.maximum(A, 0.02), 0); dolu = A[..., 0] > 0.3
    for r in (2, 5, 12, 30):
        p2 = np.asarray(Image.fromarray(np.clip(C, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32); a2 = np.asarray(Image.fromarray((A[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)[..., None] / 255
        y = (~dolu) & (a2[..., 0] > 0.03); out[y] = (p2 / np.maximum(a2, 0.03))[y]; dolu |= y
    return np.dstack([np.clip(out, 0, 255), A * 255]).astype(np.uint8)

im = Image.fromarray(np.vstack([dal(3), dal(8)]), 'RGBA')
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'fir_branch.webp')
im.save(d, quality=88, method=4, exact=True); print(im.size, os.path.getsize(d))
