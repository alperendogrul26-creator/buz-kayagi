# Gerçek yükseklik verisi: AWS'deki açık "terrain tiles" (Türkiye: NASA/USGS SRTM). Çıktı: yer.npy (metre), hücre boyu m
import sys, io, math, urllib.request, concurrent.futures as cf, numpy as np
from PIL import Image
YER = { # ad: enlem, boylam (bakış noktası), yarıçap km
 'buzul': (38.5480, 35.5560, 22), 'zirve': (39.8380, 41.2900, 24), 'yilan': (40.1080, 29.1500, 22), 'kartal': (40.6050, 31.7950, 24),
 'orman': (40.3000, 42.6000, 24), 'park': (37.8250, 35.0600, 24), 'kanyon': (37.5300, 43.9600, 22), 'firtina': (40.8750, 41.1200, 22) }
Z = 12
def al(z, x, y):
    for k in range(4):
        try: return np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=30).read())).convert('RGB')).astype(np.float32)
        except Exception as e: s = e
    raise s
for ad in sys.argv[1:] or YER:
    la, lo, R = YER[ad]; n = 2 ** Z
    m = 156543.034 * math.cos(math.radians(la)) / n                      # piksel başına metre
    px = (lo + 180) / 360 * n * 256; py = (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n * 256
    r = R * 1000 / m; x0, x1, y0, y1 = [int(v // 256) for v in (px - r, px + r, py - r, py + r)]
    J = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    H = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
    with cf.ThreadPoolExecutor(16) as ex:
        for (x, y), t in zip(J, ex.map(lambda q: al(Z, *q), J)): H[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
    cx, cy = px - x0 * 256, py - y0 * 256; k = int(r)
    H = H[int(cy) - k:int(cy) + k, int(cx) - k:int(cx) + k]
    np.save(ad + '.npy', H); print(ad, H.shape, round(m, 1), 'm', H.min(), H.max(), 'orta', H[k, k])
