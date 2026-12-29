// Kabartma ve baskı harfler: tek yazı tipi (glyphs.js) hem tuvale çizilir hem de kalınlığı olan 3B harfe dönüşür.
// Böylece yazı her telefonda aynı görünür, yakından bakınca da bulanıklaşmaz.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, K, CAP } from './glyphs.js';

// harflerin yerleri; birim: büyük harf yüksekliği = 1
function layout(text, track) {
  const out = []; let x = 0, prev = '';
  for (const ch of text) { const g = G[ch] || G[' ']; x += K[prev + ch] || 0; out.push([g, x / CAP]); x += g[0] + track * CAP; prev = ch; }
  return { out, w: (x - track * CAP) / CAP };
}
export const textWidth = (text, cap, track = 0) => layout(text, track).w * cap;

// tuvale yazı: y taban çizgisi, cap büyük harf yüksekliği (px)
export function drawText(c, text, x, y, cap, align = 'left', track = 0) {
  const L = layout(text, track), x0 = x - (align === 'center' ? L.w / 2 : align === 'right' ? L.w : 0) * cap, k = cap / CAP;
  c.beginPath();
  for (const [g, gx] of L.out) for (let s = 1; s < g.length; s++) for (const P of g[s]) { for (let i = 0; i < P.length; i += 2) c[i ? 'lineTo' : 'moveTo'](x0 + gx * cap + P[i] * k, y - P[i + 1] * k); c.closePath(); }
  c.fill('evenodd');
}

const _c = new THREE.Color(), _d = new THREE.Color(), _e = new THREE.Color();
// yüz rengi alttan üste c0→c1, yan yüzler cs
export function tone(geo, c0, c1, cs) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, C = new Float32Array(P.count * 3);
  let a = 1e9, b = -1e9; for (let i = 0; i < P.count; i++) { a = Math.min(a, P.getY(i)); b = Math.max(b, P.getY(i)); }
  _c.set(c0); _d.set(c1);
  for (let i = 0; i < P.count; i++) { if (Math.abs(N.getZ(i)) > 0.5) _e.copy(_c).lerp(_d, (P.getY(i) - a) / Math.max(1e-6, b - a)); else _e.set(cs); _e.toArray(C, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
}
// düz kenarlı levha: poly [[u,y]...] saat yönünün tersine; z0'dan öne doğru d kalınlık
export function plate(poly, z0, d, c0, c1 = c0, cs = c0) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map((p) => new THREE.Vector2(p[0], p[1]))), { depth: d, bevelEnabled: false });
  return tone(g.translate(0, 0, z0), c0, c1, cs);
}
// kabartma yazı: taban y'de, u ortalı, arkası z0'da, yüzü +z'ye bakar; kenarı pahlı (ışığı yakalar)
export function text3D(text, cap, d, c0, c1, cs, { u = 0, y = 0, z0 = 0, track = 0, align = 'center', bevel = 0.03 } = {}) {
  const L = layout(text, track), k = cap / CAP, list = [], x0 = u - (align === 'center' ? L.w / 2 : align === 'right' ? L.w : 0) * cap, b = Math.min(bevel, cap * 0.035);
  const path = (P, C) => { const o = new C(); for (let i = 0; i < P.length; i += 2) o[i ? 'lineTo' : 'moveTo'](P[i] * k, P[i + 1] * k); o.closePath(); return o; };
  for (const [g, gx] of L.out) {
    if (g.length < 2) continue;
    const shapes = g.slice(1).map((s) => { const o = path(s[0], THREE.Shape); o.holes = s.slice(1).map((h) => path(h, THREE.Path)); return o; });
    list.push(new THREE.ExtrudeGeometry(shapes, { depth: d - b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 1 }).translate(x0 + gx * cap, y, z0));
  }
  return tone(mergeGeometries(list), c0, c1, cs);
}
// yalnız yüzü olan düz yazı ve amblem: kumaşa baskı için (air.js kıvrıma giydirir)
export function textFlat(text, cap, { u = 0, y = 0, track = 0, align = 'center' } = {}) {
  const L = layout(text, track), k = cap / CAP, list = [], x0 = u - (align === 'center' ? L.w / 2 : align === 'right' ? L.w : 0) * cap;
  const path = (P, C) => { const o = new C(); for (let i = 0; i < P.length; i += 2) o[i ? 'lineTo' : 'moveTo'](P[i] * k, P[i + 1] * k); o.closePath(); return o; };
  for (const [g, gx] of L.out) if (g.length > 1) list.push(new THREE.ShapeGeometry(g.slice(1).map((s) => { const o = path(s[0], THREE.Shape); o.holes = s.slice(1).map((h) => path(h, THREE.Path)); return o; }), 1).translate(x0 + gx * cap, y, 0));
  return mergeGeometries(list);
}
export const polyFlat = (poly) => new THREE.ShapeGeometry(new THREE.Shape(poly.map((p) => new THREE.Vector2(p[0], p[1]))));
export function flakeFlat(r, { u = 0, y = 0 } = {}) {
  const t = r * 0.15, L = [], bar = (len, x, yy, a, rot) => L.push(new THREE.PlaneGeometry(t, len).rotateZ(a).translate(x, yy, 0).rotateZ(rot));
  for (let i = 0; i < 6; i++) { const R = i * Math.PI / 3; bar(r, 0, r / 2, 0, R); for (const k of [0.46, 0.74]) for (const s of [-1, 1]) bar(r * 0.3, s * r * 0.1, r * (k + 0.1), -s * 0.8, R); }
  return mergeGeometries(L).translate(u, y, 0);
}
// kar tanesi amblemi
export function flake3D(r, d, col, cs, { u = 0, y = 0, z0 = 0 } = {}) {
  const t = r * 0.15, L = [], bar = (len, x, yy, a, rot) => { const g = new THREE.BoxGeometry(t, len, d); g.rotateZ(a); g.translate(x, yy, 0); g.rotateZ(rot); L.push(g); };
  for (let i = 0; i < 6; i++) { const R = i * Math.PI / 3; bar(r, 0, r / 2, 0, R); for (const k of [0.46, 0.74]) for (const s of [-1, 1]) bar(r * 0.3, s * r * 0.1, r * (k + 0.1), -s * 0.8, R); }
  return tone(mergeGeometries(L).translate(u, y, z0 + d / 2), col, col, cs);
}
