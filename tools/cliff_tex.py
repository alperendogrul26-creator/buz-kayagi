# Uçurum dokusu: Poly Haven cliff_side (CC0) -> soğuk gri alp kayası, 1024 px
# Kullanım: python3 -I tools/cliff_tex.py <cliff_side_diff.jpg> <cliff_side_nor.jpg> <çıkış klasörü>
import sys
from PIL import Image, ImageEnhance, ImageOps
d, n, out = sys.argv[1], sys.argv[2], sys.argv[3]
im = Image.open(d).convert('RGB').resize((1024, 1024), Image.LANCZOS)
g = ImageOps.grayscale(im)
g = ImageOps.autocontrast(g, cutoff=1)
gray = Image.merge('RGB', [g.point(lambda v: v * 0.93), g.point(lambda v: v * 0.96), g])
im = Image.blend(gray, im, 0.22)  # hafif sıcak ton kalsın
im = ImageEnhance.Brightness(im).enhance(0.95)
im.save(f'{out}/cliff_diff.jpg', quality=84)
Image.open(n).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(f'{out}/cliff_nor.jpg', quality=88)
