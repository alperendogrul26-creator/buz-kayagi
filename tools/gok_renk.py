# Haritanın kendi gökyüzü: tools/gok altındaki fotoğrafa (Poly Haven, CC0) yukarıdan ufka renk geçişi verir. Bulut ve dağ dokusu altta kalır.
# python3 tools/gok_renk.py → public/assets/sky_<harita>.jpg, _2k.jpg ve _isik.jpg (renklenmemiş küçük kopya: çevre ışığı bundan
# hesaplanır; renkli gökyüzünden hesaplanınca gölgeler çiğ maviye dönüyor)
# Renkler: tepe, orta (yüksekliğin %68'i), ufuk; k: geçişin fotoğrafı ne kadar örttüğü. Ufkun altı düz ufuk rengi (oyunda dağlar kapatır).
import os, numpy as np
from PIL import Image
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets')
HARITA = {
    'kartalkaya': ('horn-koppe_snow', '#1b5cc4', '#3f8fec', '#aed4f8', .85),
    'sarikamis': ('snowy_hillside', '#4f7a9c', '#83aec4', '#cfe2e6', .70),
    'karparki': ('snow_field_puresky', '#1f74dc', '#3f9ef4', '#b4defc', .88),
    'tipi': ('snowy_hillside', '#26344c', '#4a6484', '#8ea4bc', .85),
    'erciyes': ('snowy_field', '#0f74b8', '#38a8dc', '#bce6f6', .80),
}
renk = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
for ad, (foto, tepe, orta, ufuk, k) in HARITA.items():
    for ek, W in (('', 4096), ('_2k', 2048)):
        H = W // 2; im = np.asarray(Image.open(f'{A}/../../tools/gok/{foto}.jpg').convert('RGB').resize((W, H), Image.LANCZOS), np.float32)
        y = (np.arange(H) + .5) / (H / 2); D = [0, .68, .97, 1]
        G = np.stack([np.interp(y, D, [renk(c)[i] for c in (tepe, orta, ufuk, ufuk)]) for i in range(3)], -1)
        a = np.interp(y, D, [k, k, min(1, k + .2), 1])[:, None]; a[H // 2:] = 1
        o = im * (1 - a[:, None]) + G[:, None] * a[:, None]
        o += np.random.default_rng(3).uniform(-.8, .8, (H, W, 1)) * (y < 1)[:, None, None]  # düz geçişte basamak (şerit) görünmesin
        Image.fromarray(np.clip(o + .5, 0, 255).astype(np.uint8)).save(f'{A}/sky_{ad}{ek}.jpg', quality=88, subsampling=0, optimize=True, progressive=True)
        print(ad + ek, os.path.getsize(f'{A}/sky_{ad}{ek}.jpg') // 1024, 'KB')
    Image.open(f'{A}/../../tools/gok/{foto}.jpg').convert('RGB').resize((1024, 512), Image.LANCZOS).save(f'{A}/sky_{ad}_isik.jpg', quality=90, optimize=True)
