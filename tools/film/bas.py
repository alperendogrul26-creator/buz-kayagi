# pano.py çıktısını boyar: kar/kaya/ağaç rengi, güneş ve gök ışığı, uzaklık pusu. bas.py <ad> <çıktı.png> [genişlik]
import sys, math, json, os, numpy as np
from PIL import Image
from pano import AYAR
def hx(h): c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255; return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
RENK = { # gun: güneş rengi x güç, gok: gök ışığı, pus: ufuk pusu, hale: güneş yönündeki pus, uz: görüş km, kaya: kaya rengi
 'buzul': dict(gun=hx(0xffecd2) * 1.5, gok=np.array([.20, .27, .36]), pus=hx(0xaec6d2), hale=np.array([.40, .34, .25]), uz=19, kaya=(.105, .10, .10)),
 'zirve': dict(gun=hx(0xff9d58) * 1.7, gok=np.array([.20, .22, .33]), pus=hx(0xe0a583), hale=np.array([.7, .34, .13]), uz=30, kaya=(.13, .10, .085)),
 'yilan': dict(gun=hx(0x9db4e6) * .30, gok=np.array([.035, .05, .085]), pus=hx(0x18233a), hale=np.zeros(3), uz=16, kaya=(.08, .08, .09)),
 'kartal': dict(gun=hx(0xffecd2) * 1.55, gok=np.array([.19, .27, .40]), pus=hx(0xa9bfd4), hale=np.array([.42, .33, .22]), uz=16, kaya=(.11, .10, .095)),
 'orman': dict(gun=hx(0xfff0dc) * 1.2, gok=np.array([.22, .27, .33]), pus=hx(0xaab6bc), hale=np.array([.34, .28, .2]), uz=11, kaya=(.10, .095, .09)),
 'park': dict(gun=hx(0xfff3e2) * 1.55, gok=np.array([.19, .27, .40]), pus=hx(0xa6c2dc), hale=np.array([.36, .31, .24]), uz=22, kaya=(.15, .13, .115)),
 'kanyon': dict(gun=hx(0xffa562) * 1.7, gok=np.array([.20, .22, .33]), pus=hx(0xd79a78), hale=np.array([.66, .34, .14]), uz=16, kaya=(.17, .085, .055)),
 'firtina': dict(gun=hx(0xe6ebf2) * .45, gok=np.array([.32, .36, .42]), pus=hx(0x8b98a4), hale=np.array([.1, .1, .1]), uz=7, kaya=(.07, .072, .08)),
}
def boya(ad):
    o = np.load(ad + '_g.npy').astype(np.float32); R, P = RENK[ad], AYAR[ad]; gun, gok, kaya, d, ton, ag = [o[..., i:i + 1] for i in range(6)]
    kar = np.array([.88, .90, .93]); alb = kar * (1 - kaya) + np.array(R['kaya']) * ton * 1.25 * kaya; alb = alb * (1 - ag) + np.array([.045, .062, .05]) * ag
    c = alb * (gun * R['gun'] * 1.05 + gok ** 1.5 * R['gok'] * 1.7 + .06 * R['gun'] * gok)
    h, w = o.shape[:2]; be = np.radians((np.arange(w) + .5) / w * 360 - 180)[None, :, None]; el = np.radians(12 - (np.arange(h) + .5) / h * 25)[:, None, None]; sa, se = map(math.radians, P['g'])
    mu = np.clip(np.cos(el) * math.cos(se) * np.cos(be - sa) + np.sin(el) * math.sin(se), 0, 1); GJ = json.load(open('gok.json')) if os.path.exists('gok.json') else {}; pus = R['pus'] + R['hale'] * mu ** 6
    if ad in GJ: u = np.array(GJ[ad]['ufuk']); q = (np.arange(w) + .5) / w * 72 - .5; pus = np.stack([np.interp(q, np.arange(-1, 73), np.r_[u[-1, k], u[:, k], u[0, k]]) for k in range(3)], -1)[None] * {'zirve': .7}.get(ad, 1) # pus, gökyüzünün o yöndeki ufuk rengi
    T = np.exp(-(np.maximum(d - 900, 0) / 1000 / R['uz']) ** 1.0 * np.array([.85, .97, 1.12])); c = c * T + pus * (1 - T); a = (d > 0).astype(np.float32)
    return c * a, a
def kucult(x, k=2): h, w = x.shape[0] // k, x.shape[1] // k; return x[:h * k, :w * k].reshape(h, k, w, k, -1).mean((1, 3))
if __name__ == '__main__':
    ad, yol = sys.argv[1:3]; c, a = boya(ad); c, a = kucult(c), kucult(a); c = c / np.maximum(a, 1e-4)
    # boş piksellere altındaki dağın rengi yazılır: kenarda renk saçağı olmaz
    dolu = a[..., 0] > .02; ilk = np.where(dolu.any(0), dolu.argmax(0), a.shape[0] - 1); y = np.maximum(np.arange(a.shape[0])[:, None], ilk[None]); c = c[y, np.arange(a.shape[1])[None]]
    s = np.clip(c / 1.6, 0, 1); s = np.where(s < .0031308, s * 12.92, 1.055 * s ** (1 / 2.4) - .055)
    im = Image.fromarray((np.dstack([s, a]) * 255 + .5).astype(np.uint8), 'RGBA'); im.save(yol); im.save(yol.replace('.png', '.webp'), quality=82, alpha_quality=90, method=6, exact=True)
    # bakmak için: ton eşlemeli, gök rengi üstünde ortadaki 120 derece
    g = 1 - np.exp(-c * 1.5); g = g ** (1 / 2.2) * a + (1 - a) * np.array([.62, .72, .84]); w = g.shape[1]; Image.fromarray((g[:, w // 3:2 * w // 3] if len(sys.argv) < 4 else g).__mul__(255).clip(0, 255).astype(np.uint8)).save(yol.replace('.png', '_b.jpg'), quality=88); sys.exit()
    ((g[:, w // 3:2 * w // 3] * 255).clip(0, 255).astype(np.uint8)).save(yol.replace('.png', '_b.jpg'), quality=88)
