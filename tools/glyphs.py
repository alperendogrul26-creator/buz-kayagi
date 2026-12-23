"""Kapı ve pano yazılarının harf çizgileri: Montserrat Black Italic (SIL OFL 1.1) -> public/js/glyphs.js
Kullanım: pip install fonttools uharfbuzz skia-pathops; python tools/glyphs.py Montserrat_900Black_Italic.ttf
Her harf: [ilerleme, [dış çizgi, delik, delik...], ...]; noktalar x,y sırayla, birim 1/1000 em. K: harf çifti yaklaştırmaları."""
import sys, os
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
import pathops, uharfbuzz as hb

SRC = sys.argv[1]
CH = "ABCÇDEFGĞHIİJKLMNOÖPQRSŞTUÜVWXYZ0123456789.:-·&"
TOL = 2.2
f = TTFont(SRC); gs = f.getGlyphSet(); cm = f.getBestCmap()

def quad(p0, p1, p2, out):
    d = max(abs(p0[0] - 2 * p1[0] + p2[0]), abs(p0[1] - 2 * p1[1] + p2[1])) / 4
    n = max(1, min(8, int((d / TOL) ** 0.5 + 0.999)))
    for i in range(1, n + 1):
        t = i / n; a, b, c = (1 - t) ** 2, 2 * t * (1 - t), t * t
        out.append((a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]))

area = lambda P: sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P))) / 2
def inside(p, P):
    r = False
    for i in range(len(P)):
        a, b = P[i], P[i - 1]
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]: r = not r
    return r

G = {}
for ch in CH:
    path = pathops.Path(); gs[cm[ord(ch)]].draw(path.getPen(glyphSet=gs)); path.simplify(fix_winding=True, keep_starting_points=False)
    cs, cur = [], []
    for op, pts in path.segments:
        if op == 'moveTo': cur = [pts[0]]
        elif op == 'lineTo': cur.append(pts[0])
        elif op == 'qCurveTo':
            p0, off, end = cur[-1], list(pts[:-1]), pts[-1]
            for i, o in enumerate(off):
                e = end if i == len(off) - 1 else ((o[0] + off[i + 1][0]) / 2, (o[1] + off[i + 1][1]) / 2)
                quad(p0, o, e, cur); p0 = e
        elif op == 'curveTo': raise SystemExit('kübik eğri beklenmiyordu')
        elif op in ('closePath', 'endPath'):
            P = []
            for p in [(round(x), round(y)) for x, y in cur]:
                if not P or p != P[-1]: P.append(p)
            if P[0] == P[-1]: P.pop()
            if len(P) > 2: cs.append(P)
    depth = [sum(inside(c[0], o) for o in cs if o is not c) for c in cs]
    outer = [c if area(c) > 0 else c[::-1] for c, d in zip(cs, depth) if d % 2 == 0]
    holes = [c if area(c) < 0 else c[::-1] for c, d in zip(cs, depth) if d % 2 == 1]
    G[ch] = [f['hmtx'][cm[ord(ch)]][0]] + [[o] + [h for h in holes if inside(h[0], o)] for o in outer]
G[' '] = [f['hmtx'][cm[32]][0]]

face = hb.Face(hb.Blob.from_file_path(SRC)); font = hb.Font(face); K = {}
for a in CH:
    for b in CH:
        buf = hb.Buffer(); buf.add_str(a + b); buf.guess_segment_properties(); hb.shape(font, buf, {'kern': True, 'liga': False})
        k = buf.glyph_positions[0].x_advance - G[a][0]
        if abs(k) >= 8 and len(buf.glyph_infos) == 2: K[a + b] = k

flat = lambda P: '[' + ','.join(f'{x},{y}' for x, y in P) + ']'
q = lambda s: "'" + s + "'"
body = ',\n'.join(f"  {q(c)}: [{', '.join([str(g[0])] + ['[' + ','.join(flat(P) for P in s) + ']' for s in g[1:]])}]" for c, g in G.items())
out = os.path.join(os.path.dirname(__file__), '..', 'public', 'js', 'glyphs.js')
open(out, 'w').write("// Montserrat Black Italic harf çizgileri (SIL OFL 1.1, vendor/MONTSERRAT-OFL.txt). tools/glyphs.py üretir, elle değiştirme.\n"
    f"export const CAP = {f['OS/2'].sCapHeight};\nexport const G = {{\n{body},\n}};\nexport const K = {{ " + ', '.join(f'{q(k)}: {v}' for k, v in K.items()) + " };\n")
print(len(G), 'harf', len(K), 'çift', os.path.getsize(out) // 1024, 'KB', 'en çok nokta', max(sum(len(P) for s in g[1:] for P in s) for g in G.values()))
