# Film gökyüzü: Poly Haven "puresky" HDR fotoğrafları (CC0) oyunun okuduğu jpg'ye çevrilir, güneş istenen yöne döndürülür.
# gok.py <ad...> -> sky_f_<ad>.jpg, _2k.jpg, _isik.jpg ve gok.json (güneş yönü, ufuk pusu; bas.py ve sky_info.json bundan okur)
import sys, json, math, os, numpy as np, cv2
from PIL import Image
AD = { # fotoğraf, güneşin yönü (ileriye göre saat yönü derecesi), ortalama parlaklık, renk canlılığı
 'kartal': ('table_mountain_1', -46, .30, .85), 'orman': ('kloofendal_28d_misty', 44, .30, 1.0), 'zirve': ('belfast_sunset', -34, .22, 1.0),
 'kanyon': ('kloppenheim_06', 36, .27, 1.0), 'buzul': ('rustig_koppie', 50, .30, .8), 'park': ('kloofendal_38d_partly_cloudy', -58, .30, 1.15), 'firtina': ('overcast_soil', -40, .40, .8) }
TON = { 'orman': (.93, 1, 1.09), 'park': (.78, .97, 1.25), 'zirve': (.97, .95, 1.1), 'firtina': (.93, 1, 1.1) } # hafif soğuk ton
HDR = os.environ.get('HDR', '/tmp/gok/hdr'); CIK = os.environ.get('CIK', '/tmp/dag')
srgb = lambda s: np.where(s < .0031308, s * 12.92, 1.055 * np.maximum(s, 1e-6) ** (1 / 2.4) - .055)
lum = lambda x: x @ np.array([.2126, .7152, .0722], np.float32)
def yaz(x, yol, W, q): x = cv2.resize(x, (W, W // 2), interpolation=cv2.INTER_AREA) if W != x.shape[1] else x; Image.fromarray((np.clip(srgb(x), 0, 1) * 255 + np.random.default_rng(3).uniform(0, 1, x.shape[:2] + (1,))).clip(0, 255).astype(np.uint8)).save(yol, quality=q, optimize=True, progressive=True); return os.path.getsize(yol) // 1024
J = json.load(open(CIK + '/gok.json')) if os.path.exists(CIK + '/gok.json') else {}
for ad in sys.argv[1:] or AD:
    f, be, ort, can = AD[ad]; h = cv2.imread(f'{HDR}/{f}.hdr', cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32); H, W = h.shape[:2]
    L = cv2.GaussianBlur(lum(h), (0, 0), 6); y, x = np.unravel_index(L[:H // 2].argmax(), (H // 2, W)); el = 90 - (y + .5) / H * 180
    hedef = math.atan2(math.cos(math.radians(be)), -math.sin(math.radians(be))) / (2 * math.pi) + .5; h = np.roll(h, int(round(hedef * W - x)), 1)
    # oyun kamerası göğün yalnız alt 10 derecesini görür: bulutlar ufka doğru sıkıştırılır (8. derecede fotoğrafın 20. derecesi)
    q = 90 - (np.arange(H) + .5) / H * 180; kay = np.where(q > 0, 90 * (np.maximum(q, 0) / 90) ** .62, q); el = 90 * (el / 90) ** (1 / .62)
    h = cv2.remap(h, np.tile(np.arange(W, dtype=np.float32)[None], (H, 1)), np.tile(((90 - kay) / 180 * H - .5).astype(np.float32)[:, None], (1, W)), cv2.INTER_LINEAR)
    e = np.sin(np.radians(90 - (np.arange(H // 2) + .5) / H * 180)); w = (e * np.sqrt(1 - e * e))[:, None]; M = np.minimum(lum(h[:H // 2]), np.percentile(lum(h[:H // 2]), 97)); h *= ort / float((M * w).sum() / (w.sum() * W))
    g = lum(h)[..., None]; h = np.maximum(g + (h - g) * can, 0); k = .55; p = h.max(-1, keepdims=True); h *= np.where(p > k, (k + (1 - k) * (1 - np.exp(-(p - k) / (1 - k) / 1.6))) / np.maximum(p, 1e-6), 1) # parlak bulut patlamaz
    bz = np.clip((p - 1.2) / 3, 0, 1); h = h * (1 - bz) + np.maximum(h, h.max(-1, keepdims=True) * np.array([1, .97, .9], np.float32)) * bz # güneş kursu beyaza döner
    h = h * np.array(TON.get(ad, (1, 1, 1)), np.float32)
    # ufuk pusu: gökyüzünün ufka yakın rengi, yöne göre; ufkun altı aynı pusla dolar
    s = h[int(H * (.5 - 4 / 180)):int(H * (.5 - .7 / 180))].mean(0); s = cv2.GaussianBlur(np.tile(s[None], (3, 3, 1)), (0, 0), W / 26, sigmaY=.1)[1, W:2 * W]
    t = np.clip((np.arange(H) - H * (.5 - .8 / 180)) / (H * 1.2 / 180), 0, 1)[:, None, None]; h = h * (1 - t) + s[None] * t
    u = (np.arange(W) + .5) / W * 2 * math.pi - math.pi; b = np.degrees(np.arctan2(-np.cos(u), np.sin(u))); fark = np.abs((b - be + 180) % 360 - 180)
    ters = s[(np.abs(b) < 60) & (fark > 35)].mean(0); ters = ters * min(1, {'zirve': .30}.get(ad, .5) / float(lum(ters))); gun = s[fark < 12].mean(0); th = math.atan2(math.cos(math.radians(be)), -math.sin(math.radians(be))); r = math.radians(el)
    i = b.argsort(); J[ad] = dict(sun=[round(math.cos(r) * math.cos(th), 3), round(math.sin(r), 3), round(math.cos(r) * math.sin(th), 3)], el=round(el, 1), be=be, pus=[round(float(v), 3) for v in ters], hale=[round(float(v), 3) for v in np.maximum(gun - ters, 0)], ufuk=[[round(float(v), 3) for v in s[i][int((q + .5) * W / 72)]] for q in range(72)])
    e = cv2.resize(h, (1024, 512), interpolation=cv2.INTER_AREA); gr = lum(e)[..., None]; e = gr + (e - gr) * .6; kar = e[200:256].mean((0, 1)) * .55 + e[:256].mean((0, 1)) * .35; e[256:] = e[256:] * .15 + kar * .85 # alt yarı: karın yansıttığı ışık
    print(ad, 'yükseklik %.1f' % el, 'pus', J[ad]['pus'], 'hale', J[ad]['hale'], 'KB', yaz(h, f'{CIK}/sky_f_{ad}.jpg', 4096, 86), yaz(h, f'{CIK}/sky_f_{ad}_2k.jpg', 2048, 84), yaz(e.astype(np.float32), f'{CIK}/sky_f_{ad}_isik.jpg', 1024, 88))
json.dump(J, open(CIK + '/gok.json', 'w'))
