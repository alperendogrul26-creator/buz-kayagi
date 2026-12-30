# En iyi bakış noktasını arar: önünde uzak ve yüksek dağ, yakınında engel yok
import sys, math, numpy as np, numba as nb
from scipy import ndimage as nd
from pano import AYAR
@nb.njit(parallel=True, fastmath=True)
def ara(H, m, goz, pts):
    n, w = H.shape; R = np.zeros((len(pts), 72, 2), np.float32)
    for k in nb.prange(len(pts)):
        y0, x0 = pts[k]; h0 = H[y0, x0] + goz
        for a in range(72):
            s = math.sin(a * math.pi / 36); c = -math.cos(a * math.pi / 36); yk = -1.0; uz = -1.0; d = 300.0
            while d < 15000:
                X = int(x0 + s * d / m); Y = int(y0 + c * d / m)
                if X < 0 or Y < 0 or X >= w or Y >= n: break
                e = (H[Y, X] - h0) / d
                if d < 3200: yk = max(yk, e)
                else: uz = max(uz, e)
                d += m
            R[k, a, 0] = yk; R[k, a, 1] = uz
    return R
for ad in sys.argv[1:]:
    P = AYAR[ad]; H = np.load(ad + '.npy'); t = np.percentile(H, 5); H = (t + (nd.gaussian_filter(H, 1) - t) * P['ab']).astype(np.float32)[::2, ::2]; m = P['m'] * 2; n = H.shape[0]; q = int(n * .24)
    pts = np.array([(y, x) for y in range(q, n - q, 5) for x in range(q, n - q, 5)]); en = []
    for goz in (150., 350., 600.):
        D = np.degrees(np.arctan(ara(H, m, goz, pts))); yk, uz = D[..., 0], D[..., 1]
        for b in range(0, 72, 2):
            i = [(b + j) % 72 for j in range(-10, 11)]; U = np.minimum(uz[:, i], 16); s = U.mean(1) + U.max(1) * .6 + U.std(1) * .8 + .15 * np.minimum(uz, 8).mean(1) - 1.6 * np.maximum(yk[:, i] + 1.5, 0).mean(1) - .8 * np.maximum(yk + 1, 0).mean(1) - goz / 400
            k = int(s.argmax()); en.append((float(s[k]), goz, b * 5, tuple(int(v) * 2 for v in pts[k]), float(U[k].max()), float(U[k].mean()), float(yk[k].max())))
    en.sort(reverse=True); print(ad, *[('%.1f goz %d B0 %d nokta %s tepe %.1f ort %.1f yakın %.1f' % e) for e in en[:3]], sep='\n  ')
