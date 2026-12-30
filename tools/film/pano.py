# Uzak dağlar: gerçek yükseklik verisinden 360 derecelik manzara (sinemadaki "matte painting" gibi).
# Kullanım: pano.py <ad> [genişlik=8192] -> <ad>_g.npz (ışık, uzaklık, örtme). Işık: güneş + gölge + gök; renk ve pus bas.py'de.
import sys, math, time, numpy as np, numba as nb
from scipy import ndimage as nd
AYAR = { # B0: pistin baktığı pusula yönü; ab: abartı; g: güneş (ileriye göre saat yönü derecesi, yükseklik); goz: yerden yükseklik; agac: orman sınırı m; kar: kayalık eğim eşiği
 'buzul':  dict(m=29.9, B0=262, nokta=(742, 678), ab=1.35, g=(50, 15), goz=1000, yakin=2600.0, agac=0, kar=0.62, oy=1.0),
 'zirve':  dict(m=29.3, B0=150, nokta=(602, 722), ab=1.9, g=(-34, 9), goz=900, agac=0, kar=0.62, oy=1.2),
 'yilan':  dict(m=29.2, B0=160, nokta=(390, 680), ab=1.5, g=(-46, 34), goz=900, agac=1900, kar=0.62, oy=1.0),
 'kartal': dict(m=29.0, B0=145, nokta=(396, 446), ab=2.0, g=(-46, 17), goz=950, agac=1900, kar=0.62, oy=1.2),
 'orman':  dict(m=29.1, B0=60, nokta=(1244, 1164), ab=2.0, g=(44, 17), goz=1000, agac=2700, kar=0.52, oy=0.8),
 'park':   dict(m=30.2, B0=125, nokta=(570, 840), ab=1.2, g=(-58, 24), goz=900, agac=0, kar=0.62, oy=1.0),
 'kanyon': dict(m=30.3, B0=55, nokta=(1028, 668), ab=1.15, g=(36, 10), goz=1100, agac=0, kar=0.7, oy=1.1),
 'firtina': dict(m=28.9, B0=155, nokta=(740, 761), ab=1.15, g=(-40, 22), goz=1100, agac=0, kar=0.64, oy=1.0),
}
@nb.njit(fastmath=True, cache=True)
def hs(x, y, k):
    n = np.uint32(np.uint32(x) * np.uint32(374761393) + np.uint32(y) * np.uint32(668265263) + np.uint32(k) * np.uint32(1274126177))
    n = np.uint32((n ^ (n >> np.uint32(13))) * np.uint32(1103515245)); return ((n ^ (n >> np.uint32(16))) & np.uint32(65535)) / 65535.0
@nb.njit(fastmath=True, cache=True)
def gur(x, y, k): # değer gürültüsü 0..1
    i = math.floor(x); j = math.floor(y); u = x - i; v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
    return (hs(i, j, k) * (1 - u) + hs(i + 1, j, k) * u) * (1 - v) + (hs(i, j + 1, k) * (1 - u) + hs(i + 1, j + 1, k) * u) * v
@nb.njit(parallel=True, fastmath=True, cache=True)
def oluk(H, m, dalga, guc, k): # eğim yönünde inen kuloar ve sırtlar (aşınma gürültüsü): bir oktav
    n, w = H.shape; O = H.copy()
    for y in nb.prange(1, n - 1):
        for x in range(1, w - 1):
            gx = (H[y, x + 1] - H[y, x - 1]) / (2 * m); gy = (H[y + 1, x] - H[y - 1, x]) / (2 * m); s = math.sqrt(gx * gx + gy * gy) + 1e-6
            px = -gy / s; py = gx / s; X = x * m / dalga; Y = y * m / dalga; i0 = math.floor(X); j0 = math.floor(Y); t = 0.0; ww = 0.0
            for j in range(j0 - 1, j0 + 3):
                for i in range(i0 - 1, i0 + 3):
                    dx = X - i - hs(i, j, k); dy = Y - j - hs(i, j, k + 7); e = math.exp(-(dx * dx + dy * dy) * 2.2); q = dx * px + dy * py
                    t += (1 - 2 * abs(math.sin(math.pi * q * 1.15 + hs(i, j, k + 3) * 0.8))) * e; ww += e # sivri sırt
            O[y, x] = H[y, x] + guc * dalga * t / ww * min(1.0, max(0.0, (s - 0.22) * 1.9)) * min(1.25, s)
    return O
@nb.njit(parallel=True, fastmath=True, cache=True)
def golge(H, m, sx, sy, tan, yum): # güneşe doğru yürür: 1 aydınlık, 0 gölge
    n, w = H.shape; S = np.ones((n, w), np.float32)
    for y in nb.prange(n):
        for x in range(w):
            h = H[y, x]; d = 1.5; en = 1.0
            while d < 700:
                X = x + sx * d; Y = y + sy * d
                if X < 0 or Y < 0 or X >= w - 1 or Y >= n - 1: break
                i = int(X); j = int(Y); u = X - i; v = Y - j
                z = (H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v
                a = (h + d * m * tan - z) / (d * m * yum) + 0.5
                if a < en:
                    en = a
                    if en <= 0: en = 0.0; break
                d += 1.0 + d * 0.012
            S[y, x] = en
    return S
@nb.njit(parallel=True, fastmath=True, cache=True)
def acik(H, m): # göğün ne kadarı görünüyor (çukurlar koyu)
    n, w = H.shape; S = np.zeros((n, w), np.float32)
    for y in nb.prange(n):
        for x in range(w):
            t = 0.0
            for a in range(8):
                c = math.cos(a * math.pi / 4 + 0.2); s = math.sin(a * math.pi / 4 + 0.2); d = 1.5; en = 0.0
                for q in range(16):
                    X = int(x + c * d); Y = int(y + s * d)
                    if X < 0 or Y < 0 or X >= w or Y >= n: break
                    en = max(en, (H[Y, X] - H[y, x]) / (d * m)); d *= 1.38
                t += 1 - en / math.sqrt(1 + en * en)
            S[y, x] = t / 8
    return S
@nb.njit(parallel=True, fastmath=True, cache=True)
def bak(H, NX, NY, NZ, S, A, m, oy0, ox0, B0, h0, W, Hp, e0, e1, dmin, dmax, agac, kar, sun):
    # sütun sütun ışın: her sütunda alttan yukarı, ufuk yükseldikçe pikselleri doldurur
    n, w = H.shape; out = np.zeros((Hp, W, 6), np.float32) # güneş ışığı, gök ışığı, kaya payı, uzaklık, kaya tonu, ağaç
    for c in nb.prange(W):
        B = B0 + (c + 0.5) / W * 2 * math.pi - math.pi; sx = math.sin(B); sy = -math.cos(B); d = dmin; row = Hp - 1; 
        while d < dmax and row >= 0:
            X = ox0 + sx * d / m; Y = oy0 + sy * d / m
            if X < 2 or Y < 2 or X >= w - 3 or Y >= n - 3: break
            i = int(X); j = int(Y); u = X - i; v = Y - j
            f00 = (1 - u) * (1 - v); f10 = u * (1 - v); f01 = (1 - u) * v; f11 = u * v
            z = H[j, i] * f00 + H[j, i + 1] * f10 + H[j + 1, i] * f01 + H[j + 1, i + 1] * f11
            wx = X * m; wy = Y * m
            nz = NZ[j, i] * f00 + NZ[j, i + 1] * f10 + NZ[j + 1, i] * f01 + NZ[j + 1, i + 1] * f11
            nx = NX[j, i] * f00 + NX[j, i + 1] * f10 + NX[j + 1, i] * f01 + NX[j + 1, i + 1] * f11
            ny = NY[j, i] * f00 + NY[j, i + 1] * f10 + NY[j + 1, i] * f01 + NY[j + 1, i + 1] * f11
            n1 = gur(wx / 37, wy / 37, 1); n2 = gur(wx / 14, wy / 14, 2); n3 = gur(wx / 150, wy / 150, 3)
            ag = 0.0
            if agac > 0:
                ag = (agac + (n3 - 0.5) * 260 - z) / 90 + (gur(wx / 420, wy / 420, 5) - 0.42) * 3.2 + (n1 - 0.5) * 2.2; ag = min(1.0, max(0.0, ag)) * min(1.0, max(0.0, (nz - 0.62) * 8)); z += ag * (4 + 12 * n2)
            z += (1 - nz) * 14 * (n2 - 0.5)
            el = math.atan2(z - h0 - d * d / 14800000.0, d); r = int((e1 - el) / (e1 - e0) * Hp)
            if r < row:
                if r < -1: r = -1
                # küçük ölçekli yüzey: kaya çıkıntıları, rüzgâr izleri
                b1 = gur(wx / 24, wy / 24 + z / 31, 11) - 0.5; b2 = gur(wx / 24 + 9, wy / 24 + z / 31, 12) - 0.5; b3 = gur(wx / 9, wy / 9 + z / 11, 13) - 0.5; b4 = gur(wx / 9 + 5, wy / 9 + z / 11, 14) - 0.5
                ro = nz + (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.2 + (n3 - 0.5) * 0.16; kaya = min(1.0, max(0.0, (kar - ro) / 0.07))
                k2 = (0.16 + 0.62 * kaya); ax = nx + (b1 + b3 * 0.8) * k2; ay = ny + (b2 + b4 * 0.8) * k2; az = nz; L = math.sqrt(ax * ax + ay * ay + az * az)
                s = S[j, i] * f00 + S[j, i + 1] * f10 + S[j + 1, i] * f01 + S[j + 1, i + 1] * f11
                a = A[j, i] * f00 + A[j, i + 1] * f10 + A[j + 1, i] * f01 + A[j + 1, i + 1] * f11
                dl = max(0.0, (ax * sun[0] + ay * sun[1] + az * sun[2]) / L) * s
                ton = 0.55 + 0.5 * gur(wx / 60, z / 13 + wy / 90, 21) + 0.45 * (gur(wx / 17, z / 8 + wy / 20, 22) - 0.5)
                for q in range(row, r, -1):
                    out[q, c, 0] = dl; out[q, c, 1] = a * (0.6 + 0.4 * az / L); out[q, c, 2] = kaya; out[q, c, 3] = d; out[q, c, 4] = ton; out[q, c, 5] = ag * (0.55 + 0.45 * n2)
                row = r
            d += max(4.0, d * 0.0011)
    return out
if __name__ == '__main__':
    ad = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 8192; P = AYAR[ad]; t0 = time.time()
    H = np.load(ad + '.npy'); H = nd.zoom(nd.gaussian_filter(H, 0.7), 2, order=3).astype(np.float32); m = P['m'] / 2; cy, cx = [2 * v for v in P['nokta']]; taban = np.percentile(H, 5)
    H = taban + (H - taban) * P['ab']
    for i, (dal, g) in enumerate([(1300, .11), (620, .14), (290, .15), (135, .12), (62, .08)]): H = oluk(H, np.float32(m), float(dal), g * P['oy'], i * 11 + 3)
    gy, gx = np.gradient(H, m); L = np.sqrt(gx * gx + gy * gy + 1); NX, NY, NZ = (-gx / L).astype(np.float32), (-gy / L).astype(np.float32), (1 / L).astype(np.float32)
    B0 = math.radians(P['B0']); az = B0 + math.radians(P['g'][0]); el = math.radians(P['g'][1]); sun = np.array([math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)])
    S = golge(H, m, math.sin(az), -math.cos(az), math.tan(el), 0.02); A = acik(H, m); h0 = float(H[cy - 4:cy + 5, cx - 4:cx + 5].mean()) + P['goz']
    e0, e1 = math.radians(-13), math.radians(12); Wp, Hp = W * 2, int(round(W * 2 * (e1 - e0) / (2 * math.pi)))
    o = bak(H, NX, NY, NZ, S, A, m, float(cy), float(cx), B0, h0, Wp, Hp, e0, e1, P.get('yakin', 3200.0), 21000.0, float(P['agac']), P['kar'], sun)
    np.save(ad + '_g.npy', o.astype(np.float16)); ys = np.where((o[..., 3] > 0).any(1))[0]; print(ad, o.shape, 'tepe derece %.1f' % (12 - ys[0] / Hp * 25), 'süre %.0f' % (time.time() - t0))
