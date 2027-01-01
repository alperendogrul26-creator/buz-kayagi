#!/usr/bin/env python3
"""Yayın denetimi: sayfa (index.html) ile kod (js/) birbirini tutuyor mu? Uyuşmazlıkta 1 ile çıkar, yayın iş akışı durur.
Damgalanmış klasörde çalışır (pages.yml):    python3 tools/denetim.py public
Damgasız çalışma kopyasında da denenebilir; o zaman bütün damgalar boş olmalıdır."""
import glob, os, re, sys
K = sys.argv[1]; H = []
oku = lambda y: open(os.path.join(K, y), encoding='utf-8').read()
sayfa = oku('index.html'); J = {os.path.basename(f): oku('js/' + os.path.basename(f)) for f in sorted(glob.glob(K + '/js/*.js'))}
damga = (re.search(r'src="js/main\.js(?:\?v=(\w+))?"', sayfa) or [None, None])[1]
# 1. sayfanın çağırdığı dosyalar: hepsi var ve aynı damgayı taşıyor
for ad, v in re.findall(r'(?:src|href)="(js/[\w.]+\.js|style\.css)(?:\?v=(\w+))?"', sayfa):
    if (v or None) != damga: H.append(f'index.html: {ad} damgası {v or "yok"}, main.js damgası {damga or "yok"}')
    if not os.path.exists(os.path.join(K, ad)): H.append(f'index.html: {ad} dosyası yok')
# 2. kodun çağırdığı dosyalar
onden = set(re.findall(r'rel="modulepreload" href="js/([\w.]+\.js)', sayfa))
for ad, s in J.items():
    yer = lambda m: f'js/{ad}:{s.count(chr(10), 0, m.start()) + 1}'
    for m in re.finditer(r"""(from|import)(\s*\(?\s*)['"]\./([\w.]+\.js)(?:\?v=(\w+))?['"]([^)\n]*)""", s):
        if m[3] not in J: H.append(f'{yer(m)}: {m[3]} dosyası yok')
        if '(' in m[2]:
            if 'EK' not in m[5]: H.append(f"{yer(m)}: sonradan çağrılan {m[3]} damgasız; import('./{m[3]}' + EK) yaz (js/surum.js)")
        else:
            if m[4] != damga: H.append(f'{yer(m)}: {m[3]} damgası {m[4] or "yok"}, main.js damgası {damga or "yok"}')
            if m[3] not in onden: H.append(f'{yer(m)}: {m[3]} index.html modulepreload listesinde yok')
# 3. açılış koruması (js/surum.js)
ilk = re.search(r'^import .*', J.get('main.js', ''), re.M)
if 'surum.js' in J or (ilk and 'surum.js' in ilk[0]):
    if not ilk or './surum.js' not in ilk[0]: H.append('js/main.js: ilk import surum.js olmalı')
    if re.search(r'^import ', J.get('surum.js', ''), re.M): H.append('js/surum.js: hiçbir şey import etmemeli')
    if 'window.__surum' not in sayfa: H.append('index.html: açılış koruması betiği yok')
# 4. kodun doğrudan kullandığı öğe sayfada var mı; kodun kendi kurdukları sayılmaz
tum = '\n'.join(J.values()); var = set(re.findall(r'\bid="([\w-]+)"', sayfa + tum)) | set(re.findall(r"\.id = '([\w-]+)'", tum))
yok = sorted(set(re.findall(r"(?:\$|getElementById)\('([\w-]+)'\)\.", tum)) - var)
if yok: H.append('kodun kullandığı ama sayfada olmayan öğe: ' + ', '.join(yok))
print('\n'.join(f'{K}: {x}' for x in H) if H else f'{K}: sayfa ile kod uyumlu (damga {damga or "yok"}, {len(J)} dosya)')
sys.exit(1 if H else 0)
