# Kayılmış pist dokusu (kendi üretimimiz): kayak olukları, kazınmış yerler, kırık kar. Kenarları birbirine eklenir.
# python3 tools/pist_iz.py → public/assets/pist_iz.jpg
# R: enine eğim, G: boyuna eğim (0.5 = düz), B: yükseklik (çukur koyu, sırt açık). En 8 m (pist enine), boy 32 m (iniş yönü).
import os, numpy as np
from PIL import Image
N = 1024; EN, BOY = 8.0, 32.0; PX, PY = EN / N, BOY / N; r = np.random.default_rng(11)
fx, fy = np.fft.fftfreq(N, PX)[None], np.fft.fftfreq(N, PY)[:, None]
def yumusat(a, sx, sy): return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * np.pi ** 2 * ((fx * sx) ** 2 + (fy * sy) ** 2))).real
def leke(sx, sy):  # yumuşak, tekrarlanabilir gürültü (0 ortalama, 1 sapma)
    a = yumusat(r.standard_normal((N, N)), sx, sy); return (a - a.mean()) / a.std()
X = np.arange(N) * PX; Y = np.arange(N) * PY; H = np.zeros((N, N)); gev = np.zeros((N, N))
def oluk(u0, v0, boy, egim, kiv, en, derin, dudak, cift):
    # iniş yönünde uzayan, kıvrılan ve uçlarda silinen kayak izi; yanlarında kalkmış kar
    n = int(boy / PY); v = (np.arange(n) / max(1, n - 1) - .5) * boy; t = np.clip(np.minimum(v + boy / 2, boy / 2 - v) / (boy * .22), 0, 1); t = t * t * (3 - 2 * t)
    for k in cift:
        u = u0 + k + egim * v + kiv * v * v; j = (np.round((v0 + v) / PY).astype(int)) % N
        d = (X[None] - u[:, None] + EN * 50.5) % EN - EN / 2; g = np.exp(-(d / en) ** 2); s = np.sign(kiv) if kiv else 1
        lip = np.exp(-((d - s * en * 1.9) / (en * .95)) ** 2) + .45 * np.exp(-((d + s * en * 1.8) / (en * .8)) ** 2)
        np.add.at(H, j, (-derin * g + dudak * lip) * t[:, None]); np.add.at(gev, j, lip * t[:, None])
def ucgen(a, b): return r.uniform(a, b)
# uzun, sakin izler
for _ in range(34): oluk(ucgen(0, EN), ucgen(0, BOY), ucgen(12, 26), r.normal(0, .035), r.normal(0, .0022), ucgen(.022, .04), ucgen(.008, .018), ucgen(.004, .009), (0, ucgen(.22, .42)))
# viraj kesen, derin izler
for _ in range(26): oluk(ucgen(0, EN), ucgen(0, BOY), ucgen(6, 13), r.normal(0, .16), r.choice([-1, 1]) * ucgen(.008, .022), ucgen(.03, .06), ucgen(.014, .03), ucgen(.008, .018), (0, ucgen(.25, .5)))
# kazınmış yerler: kenarla sıyrılmış, düz ve alçak; bir yanına yığılmış kar
kaz = np.zeros((N, N))
for _ in range(11):
    u0, v0, en, boy, eg = ucgen(0, EN), ucgen(0, BOY), ucgen(.35, .8), ucgen(2.2, 5), r.normal(0, .14); dv = (Y[:, None] - v0 + BOY * 1.5) % BOY - BOY / 2; du = (X[None] - u0 - eg * dv + EN * 50.5) % EN - EN / 2
    m = np.clip(1.25 - np.sqrt((du / en) ** 2 + (dv / boy) ** 2), 0, .25) * 4; kaz = np.maximum(kaz, m); H += .012 * np.exp(-((du - en * 1.15 * np.sign(eg)) / .13) ** 2 - (dv / boy) ** 2)
iri = leke(.35, 1.8); ince = leke(.03, .22); cizik = leke(.012, 1.1)
H = H * (1 - .75 * kaz) - .010 * kaz + .0032 * cizik * (.35 + kaz) + .010 * iri + .0028 * ince * (1 - kaz)
# kırık kar taneleri: izlerin yanında kümelenir
kume = np.clip(yumusat(gev, .12, .3) * 1.6 + .5 * leke(.5, 1.4) - .1, 0, 1); top = np.clip(leke(.022, .035) - 1.15, 0, 2); H += .012 * top * kume * (1 - .8 * kaz)
gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * PX); gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * PY)
B = H - yumusat(H, .5, 1.2); B = .62 + B / .05 - .16 * kaz
im = np.stack([.5 + gx / 1.6, .5 + gy / 1.0, B], -1)
o = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'pist_iz.jpg')
Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).save(o, quality=86, subsampling=0, optimize=True); print(os.path.getsize(o) // 1024, 'KB', 'eğim', gx.std().round(3), gy.std().round(3), 'yük', H.std().round(4))
