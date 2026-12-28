#!/usr/bin/env python3
"""Oyunun ses dosyalarını üretir: public/assets/ses/*.mp3

Kullanım: python3 tools/ses.py <kaynak klasörü>
Kaynak klasöründe npm'den açılmış iki CC0 paket durur:
  gse/  game-sound-effects 0.2.6 (Kenney, OpenGameArt, Freesound; sesler CC0 1.0)
  fm/   @fastmotion/sfx 0.7.0 (sesler CC0 1.0)
Müzik burada notalardan üretilir, hazır kayıt kullanılmaz.
Döngüler başa ve sona taşan payla yazılır (PAY): mp3'ün baştaki sessizliği ek yerini bozmaz.
"""
import subprocess, sys, os, glob
import numpy as np
SR = 44100; PAY = 0.2
K = sys.argv[1]; CIK = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'ses'); os.makedirs(CIK, exist_ok=True)
rng = np.random.default_rng(7)

def oku(ad, hiz=1.0):
    y = [p for p in glob.glob(f'{K}/gse/package/public/sounds/*/{ad}.mp3') + glob.glob(f'{K}/fm/**/{ad}.flac', recursive=True)][0]
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', y, '-f', 'f32le', '-ac', '1', '-ar', str(int(SR / hiz)), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).astype(np.float64)
def suz(x, lo=0, hi=1e9, eg=0.25):  # yumuşak kenarlı bant süzgeci
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-6; g = np.ones_like(f)
    if lo > 0: g *= 1 / (1 + (lo / f) ** (1 / eg))
    if hi < 1e8: g *= 1 / (1 + (f / hi) ** (1 / eg))
    return np.fft.irfft(F * g, len(x))
def tepe(x, v=0.8): return x / (np.abs(x).max() + 1e-9) * v
def rms(x, v): return x / (np.sqrt((x ** 2).mean()) + 1e-9) * v
def zarf(x, a=0.003, r=0.05):
    n = len(x); e = np.ones(n); A = max(1, int(a * SR)); R = max(1, min(n, int(r * SR)))
    e[:A] = np.linspace(0, 1, A); e[-R:] *= np.linspace(1, 0, R) ** 2; return x * e
def kat(*L):  # (ses, kazanç, gecikme)
    n = max(len(s) + int(d * SR) for s, g, d in L); o = np.zeros(n)
    for s, g, d in L: i = int(d * SR); o[i:i + len(s)] += tepe(s, 1) * g
    return o
def yaz(ad, x, kbps=80, dongu=False):
    x = np.asarray(x)
    if dongu: p = int(PAY * SR); x = np.concatenate([x[-p:], x, x[:p]])
    x = np.clip(np.tanh(x * 1.05) if np.abs(x).max() > 0.95 else x, -0.98, 0.98); ch = 1 if x.ndim == 1 else 2
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{CIK}/{ad}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
def dongule(x, L, gecis=0.6):  # uçları birbirine geçirerek döngü
    n = int(L * SR); g = int(gecis * SR); a = x[:n + g].copy(); w = np.sin(np.linspace(0, np.pi / 2, g))
    o = a[:n].copy(); o[:g] = a[:g] * w + a[n:n + g] * np.cos(np.linspace(0, np.pi / 2, g)); return o
def taneli(kay, L, adet, boy, hiz=(0.8, 1.3)):  # gerçek kayıtların kısa parçalarından kesintisiz doku (dairesel)
    n = int(L * SR); o = np.zeros(n)
    for _ in range(int(adet * L)):
        s = kay[rng.integers(len(kay))]; b = int((boy[0] + rng.random() * (boy[1] - boy[0])) * SR); h = hiz[0] + rng.random() * (hiz[1] - hiz[0]); m = int(b * h) + 2
        if len(s) <= m: continue
        i = rng.integers(len(s) - m); p = np.interp(np.arange(b) * h, np.arange(m), s[i:i + m]) * np.hanning(b)
        o[(rng.integers(n) + np.arange(b)) % n] += p * (0.5 + rng.random() * 0.7)
    return o

# ---------------- doğa ve kayak ----------------
kar = [rms(oku(f'footstep_snow_00{i}')[:int(.33 * SR)], .15) for i in range(5)]
yap = [rms(oku(f'leaves-{i}'), .15) for i in (1, 2, 3)]; tis = [rms(oku(f'{a}'), .15) for a in ('spray-1', 'hiss-2')]
yaz('ruzgar', rms(dongule(suz(oku('wind-4'), 90, 5000), 11, 1.5), .13), 72, True)
yaz('kayma', rms(suz(taneli(kar, 4, 260, (.05, .13), (.6, 1.0)), 250, 5200) + .5 * suz(taneli(tis, 4, 90, (.1, .3)), 1500, 7000), .12), 72, True)
yaz('kazima', rms(suz(taneli(kar, 4, 420, (.03, .09), (.9, 1.6)), 500, 9500) + .7 * suz(taneli(yap + tis, 4, 160, (.05, .16), (.9, 1.4)), 1200, 10000), .15), 80, True)
yaz('kalabalik', rms(dongule(suz(oku('crowd-1'), 120, 7000), 9, 1.5), .13), 64, True)
pat = lambda h=.7: oku('impactSoft_heavy_001', h)
yaz('inis', tepe(zarf(kat((pat(.6), .9, 0), (oku('footstep_snow_002', .7), .8, .005), (oku('footstep_snow_004', .85), .5, .05), (suz(taneli(kar, .5, 500, (.03, .08)), 400, 7000) * np.linspace(1, 0, int(.5 * SR)) ** 2, .45, .02)), r=.2)))
yaz('agac', tepe(zarf(kat((oku('impactWood_heavy_001', .75), 1, 0), (oku('twig_snap-1'), .6, .03), (oku('twig_snap-2'), .5, .12), (oku('leaves-2')[:int(1.1 * SR)], .5, .04), (oku('impactSoft_heavy_003', .6), .7, .01)), r=.4)))
yaz('cit', tepe(zarf(kat((oku('impactPlank_medium_001', .8), .8, 0), (oku('plastic-1')[:int(.7 * SR)], .4, .01), (oku('impactPlate_light_001', .8), .25, .02)), r=.2), .7))
yaz('temas', tepe(zarf(kat((oku('impactPunch_medium_001', .8), .9, 0), (oku('cloth2'), .6, .01), (oku('footstep_snow_001'), .5, .04)), r=.15), .75))
yaz('gecis', tepe(zarf(suz(oku('whoosh-4'), 150, 6000), .02, .3), .7))
yaz('alkis', rms(zarf(oku('applause-1')[:int(6.5 * SR)], .1, 2.2), .14), 72)
yaz('kapak', tepe(zarf(kat((oku('metalLatch'), .8, 0), (oku('mechanical-latch-heavy'), .8, .02), (oku('impactMetal_medium_003', .7), .3, .03)), r=.2)))
# ---------------- oyun ----------------
yaz('altin', tepe(zarf(kat((oku('money-coin-drop')[:int(.45 * SR)], .8, 0), (oku('tone-ding-high')[:int(.4 * SR)], .35, .0)), r=.25), .6))
yaz('zipla', tepe(zarf(kat((oku('swish-medium'), .8, 0), (oku('footstep_snow_000', 1.2), .5, 0)), r=.1), .6))
yaz('takla', tepe(zarf(kat((oku('whoosh-medium-soft'), .6, 0), (oku('notification-success-sparkle'), .7, .05)), r=.3), .6))
yaz('hazir', tepe(zarf(oku('notification-success-pluck'), r=.2), .6)); yaz('al', tepe(zarf(oku('notification-success-bubble'), r=.2), .65))
yaz('turbo', tepe(zarf(kat((oku('whoosh-fast-hard'), .9, 0), (oku('boom-hit-soft'), .7, .03), (oku('spray-1')[:int(.5 * SR)], .35, .03)), r=.3)))
yaz('nitro', tepe(zarf(kat((oku('whoosh-slow-hard'), .9, 0), (oku('boom-hit-strong'), .9, .05), (oku('wind-3', 1.3), .5, .05)), r=.5)))
yaz('hayalet', tepe(zarf(kat((oku('reverse-whoosh-medium-soft'), .8, 0), (oku('sting-airy-short'), .5, .2)), r=.4), .6))
yaz('atis', tepe(zarf(kat((oku('arrow-1'), .8, 0), (oku('whoosh-fast-medium'), .7, 0)), r=.15), .7)); yaz('vurus', tepe(zarf(kat((oku('impactPunch_heavy_001', .8), 1, 0), (oku('ice-2'), .5, .02)), r=.2)))
yaz('koridor', tepe(zarf(oku('whoosh-slow-soft'), .05, .4), .6)); yaz('bip', tepe(zarf(kat((oku('tone-ding-low')[:int(.35 * SR)], .8, 0), (oku('click-snap-medium'), .4, 0)), r=.2), .6))
yaz('basla', tepe(zarf(kat((oku('tone-ding-high'), .6, 0), (oku('boom-hit-medium'), .8, 0), (oku('whoosh-medium-hard'), .5, .02)), r=.4)))
yaz('bitis', tepe(zarf(kat((oku('sting-bright-long'), .8, 0), (oku('celebration-confetti'), .5, .1)), r=.8), .75)); yaz('kayip', tepe(zarf(oku('notification-failure-minor'), r=.3), .55))
yaz('yildiz', tepe(zarf(kat((oku('notification-success-chime'), .8, 0), (oku('impactBell_heavy_001', 1.4)[:int(.8 * SR)], .25, 0)), r=.4), .65)); yaz('rekor', tepe(zarf(oku('notification-success-fanfare'), r=.5), .7))
yaz('kasa', tepe(zarf(oku('money-coins-pour'), r=.3), .55)); yaz('tik', tepe(zarf(oku('click-tap-soft'), r=.05), .5)); yaz('sec', tepe(zarf(oku('click-latch-soft'), r=.05), .55))

# ---------------- müzik ----------------
def nota(m): return 440 * 2 ** ((m - 69) / 12)
def test(f, n, det=7, adet=7, ph0=None):  # üst üste binmiş, hafif akortsuz testere dişleri (stereo)
    t = np.arange(n) / SR; L = np.zeros(n); R = np.zeros(n)
    for i in range(adet):
        c = (i / (adet - 1) - .5) * 2 if adet > 1 else 0; ff = f * 2 ** (c * det / 1200); p = rng.random(); x = np.zeros(n); k = 1
        while k * ff < 9000 and k < 40: x += np.sin(2 * np.pi * (k * ff * t + p * k)) / k; k += 1
        pan = .5 + c * .45; L += x * np.cos(pan * np.pi / 2); R += x * np.sin(pan * np.pi / 2)
    return np.stack([L, R], 1) / adet
def alcak(x, fc, q=.0):  # zamana göre değişen alçak geçiren (dilimli)
    B = 2048; n = len(x); o = np.zeros_like(x); w = np.hanning(B * 2)[:, None]; fc = np.broadcast_to(fc, n) if np.ndim(fc) else np.full(n, fc)
    xp = np.concatenate([np.zeros((B, 2)), x, np.zeros((B * 2, 2))]); op = np.zeros_like(xp); f = np.fft.rfftfreq(B * 2, 1 / SR)
    for i in range(0, n + B, B):
        F = fc[min(n - 1, i)]; g = 1 / np.sqrt(1 + (f / F) ** 6) * (1 + q * np.exp(-((f / F - 1) / .18) ** 2)); s = np.fft.irfft(np.fft.rfft(xp[i:i + 2 * B] * w, axis=0) * g[:, None], axis=0); op[i:i + 2 * B] += s
    return op[B:B + n]
def st(x): return np.stack([x, x], 1)
def davul(tur):
    t = np.arange(int(.5 * SR)) / SR
    if tur == 'k': return np.sin(2 * np.pi * (48 * t + 26 * (1 - np.exp(-t * 34)) / 3.4)) * np.exp(-t * 8.5) + .25 * rng.standard_normal(len(t)) * np.exp(-t * 400)
    if tur == 'c': x = suz(rng.standard_normal(len(t)), 900, 7000); e = sum(np.exp(-np.maximum(0, t - d) * (60 if d < .02 else 17)) * (t >= d) for d in (0, .011, .023)); return tepe(x * e, .75)
    if tur == 's': return .5 * np.sin(2 * np.pi * 190 * t) * np.exp(-t * 26) + .6 * suz(rng.standard_normal(len(t)), 1200, 9500) * np.exp(-t * 17)
    if tur == 'h': return suz(rng.standard_normal(len(t)), 7000) * np.exp(-t * 75) * .8
    if tur == 'o': return suz(rng.standard_normal(len(t)), 6500) * np.exp(-t * 14) * .7
    if tur == 'z': t = np.arange(int(2.4 * SR)) / SR; return suz(rng.standard_normal(len(t)), 3500) * np.exp(-t * 2.1)
D = {k: davul(k) for k in 'kcshoz'}
class Parca:
    def __init__(s, bpm, olcu): s.v = 60 / bpm; s.n = int(round(olcu * 4 * s.v * SR)); s.b = np.zeros((s.n, 2))
    def koy(s, x, vurus, g=1.0, pan=0, hedef=None):  # döngü: sona taşan başa sarar
        x = st(x) if x.ndim == 1 else x; b = s.b if hedef is None else hedef; i = int(round(vurus * s.v * SR)); ix = (i + np.arange(len(x))) % s.n
        np.add.at(b, ix, x * g * np.array([1 - max(0, pan), 1 + min(0, pan)]))
    def bos(s): return np.zeros((s.n, 2))
def adsr(n, a, d, su, r):
    t = np.arange(n) / SR; T = n / SR; e = np.minimum(1, t / max(a, 1e-4)) * (su + (1 - su) * np.exp(-t / max(d, 1e-4))); return e * np.clip((T - t) / r, 0, 1)
def yanki(x, gec, geri=.42, n=5, hi=4500):
    o = np.zeros_like(x)
    for k in range(1, n + 1): y = np.roll(x, int(k * gec * SR), 0) * geri ** k; o += y[:, ::-1] if k % 2 else y
    return np.stack([suz(o[:, 0], 300, hi), suz(o[:, 1], 300, hi)], 1)
def oda(x, sure=1.8, hi=6000):  # dairesel yankı
    n = int(sure * SR); t = np.arange(n) / SR; o = np.zeros_like(x)
    for c in (0, 1): h = suz(rng.standard_normal(n) * np.exp(-t * 6.9 / sure), 200, hi); h /= np.sqrt((h ** 2).sum()); H = np.zeros(len(x)); H[:n] = h; o[:, c] = np.fft.irfft(np.fft.rfft(x[:, c]) * np.fft.rfft(H), len(x))
    return o
def pompa(P, k=.7):  # davulla nefes alan ses
    t = (np.arange(P.n) / SR / P.v) % 1; return (1 - k * np.exp(-t * 5.5))[:, None]
AK = {'Am': (45, [57, 60, 64, 71]), 'F': (41, [57, 60, 65, 67]), 'C': (48, [55, 60, 64, 67]), 'G': (43, [55, 59, 62, 69]), 'Dm': (38, [57, 62, 65, 69]), 'Em': (40, [55, 59, 64, 67])}

def yaris():
    P = Parca(132, 32); alt, ust = P.bos(), P.bos(); duz = ['Am', 'F', 'C', 'G'] * 2 + ['Dm', 'F', 'Am', 'G'] * 2 + ['Am', 'F', 'C', 'G'] * 2 + ['Dm', 'Em', 'F', 'G'] * 2
    akor, bas, lead, arp = P.bos(), P.bos(), P.bos(), P.bos()
    for o in range(32):
        kok, N = AK[duz[o]]; v = o * 4; bl = o // 8
        if bl != 2 or o % 8 >= 4:
            for k in range(4): P.koy(D['k'], v + k, .85, hedef=alt)
        else: P.koy(D['k'], v, .85, hedef=alt); P.koy(D['k'], v + 2.5, .7, hedef=alt)
        for k in (1, 3): P.koy(D['c'], v + k, .42, hedef=alt); P.koy(D['s'], v + k, .22, hedef=alt)
        for k in range(8): P.koy(D['h'], v + k * .5, .13 if k % 2 == 0 else .05, .3, alt)
        for k in range(4): P.koy(D['o'], v + k + .5, .15, -.2, alt)
        if o % 8 == 7:
            for k, g in ((2, .2), (2.5, .26), (3, .32), (3.25, .36), (3.5, .42), (3.75, .5)): P.koy(D['s'], v + k, g, hedef=alt)
        if o % 8 == 0: P.koy(D['z'], v, .28, hedef=alt)
        for k in range(8):  # kesik bas
            if k in (0, 3, 5, 6) or bl == 3:
                n = int(.42 * P.v * SR); f = nota(kok - 12 + (12 if k in (3, 6) else 0)); P.koy(test(f, n, 5, 3) * adsr(n, .004, .12, .5, .03)[:, None] + st(.7 * np.sin(2 * np.pi * f * np.arange(n) / SR) * adsr(n, .004, .3, .8, .03)), v + k * .5, .42, hedef=bas)
        rit = (0, .75, 1.5, 2.5, 3.25) if bl % 2 == 0 else (0, .5, 1.5, 2, 3, 3.5)
        for k in rit:
            n = int(.62 * P.v * SR)
            for m in N: P.koy(test(nota(m), n, 14, 5) * adsr(n, .005, .16, .35, .08)[:, None], v + k, .16, hedef=akor)
        for k in range(16): m = (N + [N[0] + 12, N[2] + 12])[(k * 5 + o) % 6] + 12; n = int(.22 * P.v * SR); P.koy(test(nota(m), n, 4, 2) * adsr(n, .003, .06, .15, .03)[:, None], v + k * .25, .11, .6 if k % 2 else -.6, arp)
    ez = [(0, 76, 1), (1.5, 74, .5), (2, 72, 1), (3, 74, .75), (4, 72, 1.5), (6, 69, 1.5), (8, 67, 1), (9, 72, 1), (10.5, 76, 1.5), (12, 74, 2), (14.5, 71, .5), (15, 72, .5)]
    ez2 = [(0, 77, 1.5), (2, 76, .5), (2.5, 74, 1), (4, 72, 1), (5, 74, .5), (5.5, 76, 1.5), (8, 76, 1), (9, 79, 1), (10, 76, 1.5), (12, 74, 1), (13, 76, .5), (13.5, 74, .5), (14, 71, 1.5)]
    for tk in range(8):
        for v, m, u in (ez if tk // 2 % 2 == 0 else ez2):
            n = int(u * P.v * SR * .95); t = np.arange(n) / SR; vib = nota(m) * (1 + .004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t * 3)); fz = np.cumsum(vib) / SR
            x = sum(np.sin(2 * np.pi * fz * k + k) / k ** 1.25 for k in range(1, 12)); P.koy(x * adsr(n, .012, .3, .7, .06), tk * 16 + v, .13, hedef=lead)
    t = np.arange(P.n) / SR / (P.v * 4); fc = 1700 + 1500 * (.5 - .5 * np.cos(2 * np.pi * t / 8)); akor = alcak(akor, fc, .5); pm = pompa(P)
    alt += akor * pm * .95 + oda(akor * pm, 1.6) * .16 + alcak(bas, 700, .4) * pompa(P, .5) * .9
    ust += lead * .9 + yanki(lead, P.v * .75) * .55 + oda(lead, 2.0) * .22 + alcak(arp, 5200) * 1.0 + yanki(arp, P.v * .75, .35) * .4
    return alt, ust, P
def menu():
    P = Parca(96, 16); duz = ['F', 'Am', 'C', 'G', 'F', 'Am', 'Dm', 'G'] * 2; o_ = P.bos(); ped, plk, bas = P.bos(), P.bos(), P.bos()
    for o in range(16):
        kok, N = AK[duz[o]]; v = o * 4; n = int(4.4 * P.v * SR)
        for m in N: P.koy(test(nota(m), n, 11, 5) * adsr(n, .5, 3, .8, .6)[:, None], v, .16, hedef=ped)
        for k, s in enumerate([0, 2, 1, 3, 2, 1, 3, 2]):
            if (o * 8 + k) % 7 == 5: continue
            f = nota(N[s] + 12); n = int(1.1 * SR); t = np.arange(n) / SR; P.koy((np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t * 9) * np.sin(2 * np.pi * f * 2 * t)) + .2 * np.sin(2 * np.pi * f * 3 * t) * np.exp(-t * 12)) * np.exp(-t * 4.2), v + k * .5, .15 + .04 * (k % 2 == 0), .4 if k % 2 else -.4, plk)
        for k, u in ((0, 1.4), (1.5, .4), (2.5, 1.3)): n = int(u * P.v * SR); t = np.arange(n) / SR; f = nota(kok - 12); P.koy((np.sin(2 * np.pi * f * t) + .3 * np.sin(4 * np.pi * f * t)) * adsr(n, .01, .5, .7, .08), v + k, .34, hedef=bas)
        P.koy(D['k'], v, .55); P.koy(D['k'], v + 2.5, .42)
        for k in (1, 3): P.koy(D['c'], v + k, .2)
        for k in range(8): P.koy(D['h'], v + k * .5 + (.04 if k % 2 else 0), .06 if k % 2 == 0 else .035, .3)
    t = np.arange(P.n) / SR / (P.v * 4); ped = alcak(ped, 1100 + 700 * np.sin(2 * np.pi * t / 8), .2)
    return P.b + ped * pompa(P, .3) * .9 + oda(ped, 2.5) * .25 + plk + yanki(plk, P.v * .75) * .5 + oda(plk, 2.2) * .3 + bas
a, u, P = yaris(); k = .9 / np.abs(a + u * .8).max() * 1.7
yaz('yaris_alt', np.tanh(a * k) * .72, 96, True); yaz('yaris_ust', np.tanh(u * k * .8) * .72, 80, True); print('yaris', P.n / SR)
m = menu(); yaz('menu', np.tanh(m / np.abs(m).max() * 1.5) * .7, 96, True); print('menu', len(m) / SR)
