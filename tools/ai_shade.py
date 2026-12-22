# Yapay zekâ kayakçı dokusundan renkten bağımsız "kıvrım gölgesi" ve kabartma (normal) haritası çıkarır.
# Renk lekeleri (lacivert/kırmızı/beyaz parçalar) atılır, yalnız kumaş kıvrımları kalır; oyunda kıyafet
# tek temiz renkle boyanıp bu gölge ile çarpılır.  Kullanım: python3 ai_shade.py base.jpg out_dir
import sys, numpy as np, cv2
src, out = sys.argv[1], sys.argv[2]
im = cv2.imread(src).astype(np.float32) / 255.0
im = cv2.bilateralFilter(im, 7, 0.06, 5)              # JPEG blok gürültüsünü yumuşat, kenarları koru
b, g, r = im[..., 0], im[..., 1], im[..., 2]
lum = 0.0722 * b + 0.7152 * g + 0.2126 * r + 1e-4
mx = im.max(2); mn = im.min(2); sat = (mx - mn) / (mx + 1e-4)
# renk kümeleri: kırmızı, beyaz/açık, koyu lacivert/siyah, diğer
red = ((sat > 0.45) & (r > g * 1.8) & (r > b * 1.4)).astype(np.float32)
white = ((lum > 0.45) & (sat < 0.25)).astype(np.float32)
other = np.clip(1 - red - white, 0, 1)
shade = np.zeros_like(lum)
S = 18
for m in (red, white, other):
    num = cv2.GaussianBlur(lum * m, (0, 0), S); den = cv2.GaussianBlur(m, (0, 0), S) + 1e-4
    mean = num / den
    shade += m * (lum / np.maximum(mean, 1e-3))
shade = np.clip(shade, 0.35, 1.6)
# küme sınırlarında kalan ince çizgileri yumuşat
edge = cv2.GaussianBlur(np.abs(cv2.Laplacian(red + white, cv2.CV_32F)), (0, 0), 2)
shade = shade * (1 - np.clip(edge * 2, 0, 1)) + cv2.GaussianBlur(shade, (0, 0), 4) * np.clip(edge * 2, 0, 1)
shade = cv2.GaussianBlur(shade, (0, 0), 0.8)
N = 1024
sh = cv2.resize(shade, (N, N), interpolation=cv2.INTER_AREA)
def clean(m, minA):
    # boya sıçraması gibi kırıntıları at, kenarları düzelt, yumuşak geçiş ver
    m = (m > 0.5).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    keep = np.zeros(n, np.uint8); keep[1:] = st[1:, 4] >= minA
    m = keep[lab].astype(np.float32)
    m = cv2.GaussianBlur(m, (0, 0), 3)
    return np.clip((m - 0.5) * 2.2 + 0.5, 0, 1)
accent = cv2.resize(clean(red, 1800), (N, N), interpolation=cv2.INTER_AREA)
whiteC = cv2.resize(clean(white, 900), (N, N), interpolation=cv2.INTER_AREA)
rgb = np.dstack([whiteC, accent, sh / 1.6])  # BGR yazılır: R=gölge, G=vurgu, B=beyaz şerit
cv2.imwrite(f'{out}/skier_shade.png', np.clip(rgb * 255, 0, 255).astype(np.uint8))
# kabartma: gölgeden yükseklik (aydınlık = kabarık), Sobel ile normal
h = cv2.GaussianBlur(sh, (0, 0), 1.6)
dx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3); dy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3)
k = 1.4
n = np.dstack([-dx * k, dy * k, np.ones_like(h)])
n /= np.linalg.norm(n, axis=2, keepdims=True)
nm = ((n * 0.5 + 0.5) * 255).astype(np.uint8)
cv2.imwrite(f'{out}/skier_nor.jpg', nm[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 90])
print('ok', sh.min(), sh.max(), sh.mean())
