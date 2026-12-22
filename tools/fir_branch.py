# Poly Haven fir_tree_01 (CC0) dal dokusundan karlı ladin dalı atlası üretir.
# Girdi: twig_diff/alpha 1k jpg. Çıktı: public/assets/fir_branch.png (RGBA, 2 dal varyantı üst üste)
import sys, numpy as np, cv2
src = sys.argv[1]; out = sys.argv[2]
D = cv2.imread(f'{src}/fir_tree_01_twig_diff_1k.jpg').astype(np.float32)
A = cv2.imread(f'{src}/fir_tree_01_twig_alpha_1k.jpg', 0).astype(np.float32) / 255
TW = [(664, 37, 300, 345), (190, 44, 253, 279), (309, 406, 355, 378), (646, 459, 338, 325), (502, 262, 148, 151)]
rng = np.random.default_rng(7)
W, H = 1024, 512

def twig(i):
    x, y, w, h = TW[i]
    al = A[y:y+h, x:x+w].copy()
    # yalnız en büyük parça (atlastaki komşu kırıntılar girmesin)
    n, lab, st, _ = cv2.connectedComponentsWithStats(cv2.dilate((al > 0.3).astype(np.uint8), np.ones((7, 7), np.uint8)))
    k = 1 + int(np.argmax(st[1:, 4])); al *= (lab == k)
    return D[y:y+h, x:x+w].copy(), al

def paste(cr, ca, im, al, cx, cy, ang, sc, tint):
    h, w = al.shape
    # twig ucu yukarıda, sapı altta: sap noktası (w/2, h) dal üzerinde (cx, cy)
    M = cv2.getRotationMatrix2D((w / 2, h), ang, sc)
    M[0, 2] += cx - w / 2; M[1, 2] += cy - h
    t = cv2.warpAffine(im * tint, M, (W, H // 2), flags=cv2.INTER_AREA)
    ta = cv2.warpAffine(al, M, (W, H // 2), flags=cv2.INTER_AREA)
    cr[:] = cr * (1 - ta[..., None]) + t * ta[..., None]
    ca[:] = np.maximum(ca, ta)

def branch(seed):
    r = np.random.default_rng(seed)
    cr = np.zeros((H // 2, W, 3), np.float32); ca = np.zeros((H // 2, W), np.float32)
    y0 = 128
    # dal sapı (hafif sarkık)
    xs = np.linspace(8, W - 40, 60)
    ys = y0 + ((xs - 8) / (W - 48)) ** 2 * 26
    for k in range(len(xs) - 1):
        th = int(10 - 7 * k / len(xs))
        cv2.line(cr, (int(xs[k]), int(ys[k])), (int(xs[k+1]), int(ys[k+1])), (38, 52, 66), th)
        cv2.line(ca, (int(xs[k]), int(ys[k])), (int(xs[k+1]), int(ys[k+1])), 1.0, th)
    # dal boyunca iki yana açılan dalcıklar, uca doğru küçülür; sonda uç dalcığı
    n = 26
    for k in range(n):
        f = (k + 0.5) / n
        x = 40 + f * (W - 150); y = y0 + f ** 2 * 26
        side = 1 if k % 2 else -1
        ang = -90 + side * (48 + r.uniform(-12, 12))      # uca doğru (sağa) ve yukarı/aşağı açılı
        sc = (0.5 - f * 0.18) * r.uniform(0.85, 1.1)
        tint = np.array([r.uniform(0.8, 1.0)] * 3, np.float32) * (0.75 + 0.35 * f)
        paste(cr, ca, *twig(r.integers(0, 4)), x, y, ang, sc, tint)
    paste(cr, ca, *twig(0), W - 110, y0 + 26, -90, 0.42, np.float32([1.0, 1.0, 1.0]))
    # kar: üst yüzeye oturan yumuşak beyaz katman (alfanın üst kenarı, yukarı doğru kalınlaşmış)
    m = (ca > 0.5).astype(np.uint8)
    # kaba siluet (iğneler kapatılmış): kar yalnız bunun üst kenarında, kümeler halinde birikir
    coarse = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
    coarse = cv2.erode(coarse, np.ones((5, 5), np.uint8))
    shifted = np.zeros_like(coarse); shifted[22:] = coarse[:-22]
    band = ((coarse == 1) & (shifted == 0)).astype(np.float32)
    blob = cv2.GaussianBlur((r.random((H // 2, W)) > 0.45).astype(np.float32), (0, 0), 7)
    snow = cv2.GaussianBlur(band, (0, 0), 2.5) * np.clip(blob * 2.2 - 0.25, 0, 1)
    snow = np.clip(snow * 1.6, 0, 1) * np.clip(cv2.dilate(ca, np.ones((5, 5), np.uint8)) * 1.2, 0, 1)
    sc_col = np.array([250, 246, 240], np.float32)  # BGR, hafif mavi gölge değil: güneşte kar
    cr = cr * (1 - snow[..., None]) + sc_col * snow[..., None]
    return cr, ca

rows = [branch(11), branch(23)]
rgb = np.concatenate([r[0] for r in rows], 0); a = np.concatenate([r[1] for r in rows], 0)
# kenar taşması: alfa dışındaki renkleri komşuyla doldur (mipmap'te koyu hale olmasın)
fill = cv2.inpaint(np.clip(rgb, 0, 255).astype(np.uint8), (a < 0.2).astype(np.uint8), 3, cv2.INPAINT_TELEA)
rgba = np.dstack([fill, np.clip(a * 255, 0, 255).astype(np.uint8)])
cv2.imwrite(out, cv2.resize(rgba, (W // 2, H // 2), interpolation=cv2.INTER_AREA) if '--half' in sys.argv else rgba)
