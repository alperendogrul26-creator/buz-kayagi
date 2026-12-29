// Şişme yapı kiti: hava dolu tüpler, dikişli kumaş hücreler ve kumaşın kıvrımına uyan baskılar.
// Her yüzey f(a, b) → [x, y, z, u, v] ile tarif edilir; u hücrenin eni (0 ve 1 dikiş), v metre/2.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas } from './gear.js';
import { firWind } from './fir.js';
import { lowMem } from './assets.js';

function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// Dikişten içeri doğru sönen gerilme kırışıkları; v yönünde kesintisiz tekrar eder. Bir tuvalden hem kabartma hem gölge haritası çıkar.
function fabricMaps() {
  const W = lowMem() ? 128 : 256, H = W * 2, h = new Float32Array(W * H), r = rnd(4711), tau = Math.PI * 2;
  for (let i = 0; i < 150; i++) {
    const right = i % 2, v0 = r() * H, len = (0.07 + 0.3 * r() * r()) * W, w = (0.004 + 0.011 * r()) * H, amp = (0.4 + 0.6 * r()) * (r() < 0.75 ? 1 : -0.7), sl = (r() - 0.5) * 0.35;
    for (let x = 0; x < Math.min(W, len * 2.4); x++) { const e = Math.exp(-((x / len) ** 2)) * amp * Math.min(1, 0.35 + x / 5), vc = v0 + sl * x, ww = w * (1 + x / len * 0.8); for (let y = Math.floor(vc - ww * 3); y <= vc + ww * 3; y++) h[(((y % H) + H) % H) * W + (right ? W - 1 - x : x)] += e * Math.exp(-(((y - vc) / ww) ** 2)); }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) h[y * W + x] += 0.16 * Math.sin(y / H * tau * 3 + Math.sin(x / W * 5) * 1.4) * Math.sin(x / W * Math.PI);
  const at = (x, y) => h[(((y % H) + H) % H) * W + Math.max(0, Math.min(W - 1, x))], k = W / 256;
  const nor = canvas(W, H, (c) => { const im = c.createImageData(W, H), d = im.data; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const gx = (at(x + 1, y) - at(x - 1, y)) * 2.1 * k, gy = (at(x, y + 1) - at(x, y - 1)) * 2.1 * k, l = 1 / Math.hypot(gx, gy, 1), i = (y * W + x) * 4; d[i] = 127.5 + 127.5 * -gx * l; d[i + 1] = 127.5 + 127.5 * gy * l; d[i + 2] = 127.5 + 127.5 * l; d[i + 3] = 255; } c.putImageData(im, 0, 0); }, false, true);
  const map = canvas(W, H, (c) => { const im = c.createImageData(W, H), d = im.data; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const e = Math.min(x, W - 1 - x) / W, s = 1 - 0.42 * Math.exp(-((e / 0.03) ** 2)) - (e > 0.026 && e < 0.036 && (y / H * 128) % 1 < 0.62 ? 0.2 : 0), v = 255 * Math.max(0, Math.min(1, s * (0.95 + 0.07 * at(x, y)))), i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } c.putImageData(im, 0, 0); }, true, true);
  return { nor, map };
}
// glow: ince kumaştan geçen gün ışığı (iç yüzde güçlü). Kumaş rüzgârda hafifçe soluk alır; dikişler yerinde kalır.
function materials(A) {
  if (A.air) return A.air;
  const { nor, map } = fabricMaps(), make = (glow, key) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nor, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.47 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uAirT = firWind;
      sh.vertexShader = 'uniform float uAirT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normal * 0.02 * uv.x * (1.0 - uv.x) * 4.0 * sin(uAirT * 1.7 + position.x * 0.9 + position.y * 1.3 + position.z * 0.7);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = diffuseColor.rgb * ${glow};`);
    };
    m.customProgramCacheKey = () => key; return m;
  };
  return A.air = { out: make('0.13', 'sismeDis'), in: make('0.5', 'sismeIc') };
}

// dairesel yay kesitli hücre: w eninde, ortasında d kadar kabarık; t 0..1
export function puff(t, w, d) { const R = (w * w / 4 + d * d) / (2 * d), x = (t - 0.5) * w; return Math.sqrt(Math.max(0, R * R - x * x)) - (R - d); }
export const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

const _c = new THREE.Color();
export class Air {
  constructor(M) { this.M = M; this.list = { out: [], in: [] }; }
  // f'nin (a, b)'deki yeri ve dış yönü; hücre kenarında türev hücrenin içinden alınır
  static frame(f, a, b, lim, s) {
    const e = 0.004, [a0, a1, b0, b1] = lim, p = f(a, b), A0 = f(Math.max(a0, a - e), b), A1 = f(Math.min(a1, a + e), b), B0 = f(a, Math.max(b0, b - e)), B1 = f(a, Math.min(b1, b + e));
    const x1 = A1[0] - A0[0], y1 = A1[1] - A0[1], z1 = A1[2] - A0[2], x2 = B1[0] - B0[0], y2 = B1[1] - B0[1], z2 = B1[2] - B0[2];
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const l = s / (Math.hypot(nx, ny, nz) || 1); return [p, nx * l, ny * l, nz * l];
  }
  _push(side, P, N, U, C, I) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    this.list[side].push(g.applyMatrix4(this.M)); return this;
  }
  // ızgara yüzey: col(a, b) → [r, g, b] (doğrusal) ; s: dış yön işareti
  skin(f, as, bs, col, side = 'out', s = 1) {
    const P = [], N = [], U = [], C = [], I = [], lim = [as[0], as[as.length - 1], bs[0], bs[bs.length - 1]], nb = bs.length;
    for (const a of as) for (const b of bs) { const [p, nx, ny, nz] = Air.frame(f, a, b, lim, s); P.push(p[0], p[1], p[2]); U.push(p[3], p[4]); N.push(nx, ny, nz); C.push(...col(a, b)); }
    for (let i = 0; i < as.length - 1; i++) for (let j = 0; j < nb - 1; j++) { const k = i * nb + j; if (s > 0) I.push(k, k + nb, k + 1, k + 1, k + nb, k + nb + 1); else I.push(k, k + 1, k + nb, k + 1, k + nb + 1, k + nb); }
    return this._push(side, P, N, U, C, I);
  }
  // baskı: düz şekil (a, b düzleminde üçgenler) küçük parçalara bölünüp yüzeye giydirilir
  print(f, geo, color, side = 'out', max = 0.22, lift = 0.014) {
    const g = geo.index ? geo.toNonIndexed() : geo, q = g.attributes.position, T = []; for (let i = 0; i < q.count; i += 3) T.push([q.getX(i), q.getY(i), q.getX(i + 1), q.getY(i + 1), q.getX(i + 2), q.getY(i + 2)]);
    const P = [], N = [], U = [], C = [], I = [], lim = [-1e9, 1e9, -1e9, 1e9]; _c.set(color);
    while (T.length) {
      const t = T.pop(), d = [0, 1, 2].map((i) => Math.hypot(t[i * 2] - t[(i * 2 + 2) % 6], t[i * 2 + 1] - t[(i * 2 + 3) % 6])), i = d.indexOf(Math.max(...d));
      if (d[i] > max) { const a = i * 2, b = (a + 2) % 6, c = (a + 4) % 6, mx = (t[a] + t[b]) / 2, my = (t[a + 1] + t[b + 1]) / 2; T.push([t[a], t[a + 1], mx, my, t[c], t[c + 1]], [mx, my, t[b], t[b + 1], t[c], t[c + 1]]); continue; }
      for (let k = 0; k < 3; k++) { const [p, nx, ny, nz] = Air.frame(f, t[k * 2], t[k * 2 + 1], lim, 1); I.push(P.length / 3); P.push(p[0] + nx * lift, p[1] + ny * lift, p[2] + nz * lift); N.push(nx, ny, nz); U.push(p[3], p[4]); C.push(_c.r, _c.g, _c.b); }
    }
    return this._push(side, P, N, U, C, I);
  }
  build(g, A, name) {
    const M = materials(A);
    for (const side of ['out', 'in']) if (this.list[side].length) { const m = new THREE.Mesh(mergeGeometries(this.list[side]), M[side]); m.name = name; m.castShadow = side === 'out'; m.receiveShadow = true; g.add(m); }
  }
}

// halka dikişli tüp: k kaçıncı bölmede olduğu (kesirli), i verilirse o bölme; [dikişten dikişe 0..1, yarıçap]
export function ringAt(k, i, R, seg) {
  const u = Math.max(0, Math.min(1, k - (i ?? Math.floor(k)))), d = Math.min(u, 1 - u) * seg;
  return [u, R * (1 + 0.025 * Math.sin(u * Math.PI) - 0.085 * Math.exp(-((d / (R * 0.15)) ** 2)))];
}
// kemer tüpü: yerden çıkar, köşeleri yuvarlanır, karşı ayağa iner; dikişler kirişte seg/2 + k·seg'de, bacaklarda yaklaşık 1,4 m'de bir.
// yol(s) → { x, y, nx, ny } merkez çizgisi ve dış yönü; on(φ, s): tüp yüzeyi
export function arch(xc, y0L, y0R, top, rc, R, z, seg) {
  const hL = top - rc - y0L, hR = top - rc - y0R, q = rc * Math.PI / 2, w = 2 * (xc - rc), len = hL + q + w + q + hR, mid = hL + q + w / 2, J = [];
  for (let u = seg / 2; u < w / 2; u += seg) J.push(mid + u), J.unshift(mid - u);
  { const a = J[0], b = len - J[J.length - 1], na = Math.round(a / 1.4), nb = Math.round(b / 1.4), z0 = len - b; for (let i = na - 1; i >= 0; i--) J.unshift(a * i / na); for (let i = 1; i <= nb; i++) J.push(z0 + b * i / nb); }
  const n = J.length - 1, seam = (s) => { let i = 0; while (i < n - 1 && s >= J[i + 1]) i++; return i; };
  const at = (s) => {
    if (s < hL) return [-xc, y0L + s, -1, 0]; s -= hL;
    if (s < q) { const t = s / rc; return [-xc + rc - rc * Math.cos(t), top - rc + rc * Math.sin(t), -Math.cos(t), Math.sin(t)]; } s -= q;
    if (s < w) return [-xc + rc + s, top, 0, 1]; s -= w;
    if (s < q) { const t = s / rc; return [xc - rc + rc * Math.sin(t), top - rc + rc * Math.cos(t), Math.sin(t), Math.cos(t)]; } s -= q;
    return [xc, top - rc - s, 1, 0];
  };
  const surf = (s, phi, i = seam(s)) => { const [x, y, nx, ny] = at(Math.max(0, Math.min(len, s))), l = J[i + 1] - J[i], [u, r] = ringAt((s - J[i]) / l, 0, R, l), c = Math.cos(phi) * r; return [x + nx * c, y + ny * c, z + Math.sin(phi) * r, u, phi * R / 2]; };
  // kirişin üstüne baskı: a = bakanın sağına metre, b = yukarı yay boyu; yön +1 öne, -1 kayakçılara bakan yüz
  const beam = (dir) => (a, b) => surf(hL + q + xc - rc + dir * a, dir * (Math.PI / 2 - b / R));
  return { n, J, surf, beam };
}
