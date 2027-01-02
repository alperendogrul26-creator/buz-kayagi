#!/usr/bin/env python3
"""Dosya damgaları: public/assets ve büyük kütüphanelerin içerik özeti (?h=) js/dosya.js'e ve index.html'e yazılır.
sw.js yalnız ?h= taşıyan adresleri telefonda saklar; dosya değişmedikçe yeniden inmez.
Bir görsel, ses ya da kütüphane değişince ÇALIŞTIR:  python3 tools/surum.py
Yayından önce denetle:                              python3 tools/surum.py --kontrol"""
import hashlib, json, os, re, sys
K = os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])), '..', 'public')
if len(sys.argv) > 1 and not sys.argv[-1].startswith('--'): K = sys.argv[-1]
oz = lambda p: hashlib.sha1(open(os.path.join(K, p), 'rb').read()).hexdigest()[:8]
H = {}
for d, _, F in sorted(os.walk(os.path.join(K, 'assets'))):
    for f in sorted(F):
        r = os.path.relpath(os.path.join(d, f), os.path.join(K, 'assets')).replace(os.sep, '/')
        if not re.search(r'\.(woff2|md|txt)$', r) and r != 'paylasim.jpg': H[r] = oz('assets/' + r)
rapier, three = oz('vendor/rapier.mjs'), oz('vendor/three.module.min.js')
js = f"""// tools/surum.py üretir, elle değiştirme. Adresin sonundaki ?h= dosyanın içeriğinin özetidir: dosya değişince adres de değişir,
// değişmeyen dosya telefonda kalır (sw.js) ve sonraki açılışlarda yeniden inmez.
const H = {json.dumps(H, separators=(',', ':'), sort_keys=True)};
export const dosya = (ad) => 'assets/' + ad + (H[ad] ? '?h=' + H[ad] : '');
export const RAPIER_YOL = '../vendor/rapier.mjs?h={rapier}';
"""
p = os.path.join(K, 'index.html'); html = open(p, encoding='utf-8').read()
yeni = re.sub(r'vendor/three\.module\.min\.js(\?h=\w+)?', 'vendor/three.module.min.js?h=' + three, html)
yeni = re.sub(r'(?<![\w/])assets/([\w/.-]+\.(?:webp|png|jpg))(\?h=\w+)?', lambda m: f'assets/{m[1]}?h={H[m[1]]}' if m[1] in H else m[0], yeni)
A = {k: [H.get(f'afis/{k}_{y}.webp', '') for y in ('d', 'y')] + ([H.get(f'afis/{k}_{y}_en.webp', '') for y in ('d', 'y')] if f'afis/{k}_d_en.webp' in H or f'afis/{k}_y_en.webp' in H else []) for k in re.findall(r"^  L\('(\w+)'", open(os.path.join(K, 'js', 'levels.js'), encoding='utf-8').read(), re.M) if f'afis/{k}_d.webp' in H} if os.path.exists(os.path.join(K, 'js', 'levels.js')) else {}
yeni = re.sub(r'/\*afis\*/.*?/\*afis\*/', lambda m: '/*afis*/' + json.dumps(A, separators=(',', ':')) + '/*afis*/', yeni)
d = os.path.join(K, 'js', 'dosya.js'); eski = open(d, encoding='utf-8').read() if os.path.exists(d) else ''
if '--kontrol' in sys.argv:
    ok = eski == js and yeni == html
    print('damgalar güncel' if ok else 'DAMGALAR ESKİ: python3 tools/surum.py çalıştır'); sys.exit(0 if ok else 1)
open(d, 'w', encoding='utf-8').write(js); open(p, 'w', encoding='utf-8').write(yeni)
print(len(H), 'dosya damgalandı')
