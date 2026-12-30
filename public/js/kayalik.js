// Pist kenarındaki kayalık ve buz duvarları: pişmiş büyük parçalar (parca.js) yan yana dizilir, arkalarını ve aralarını kar yamacı doldurur.
// Yalnız görsel (fizik değişmez). plan: duvar.js duvarPlani bölümleri.
import * as THREE from 'three';
import { vnoise } from './tracks.js';

const rand = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const kis = (v, a, b) => Math.max(a, Math.min(b, v)), yum = (t) => t * t * (3 - 2 * t);

// tur: { liste: [[ad, en, boy, derinlik, en az ölçek, en çok ölçek, sıklık, dik?]...], alcak: aynı } (metre, ölçeksiz)
export function kayalikYeri(track, hAt, p, tur, { boy = 1, agacli = false } = {}) {
  const S = track.samples, half = track.half, { side, a, b, alcak } = p, r = rand(a * 131 + side * 77 + 5), T = a * 1.7 + side * 31, L = tur[alcak ? 'alcak' : 'liste'], top = L.reduce((s, o) => s + o[6], 0);
  const n = b - a, U = [0]; for (let k = 1; k <= n; k++) U.push(U[k - 1] + Math.hypot(S[a + k].x - S[a + k - 1].x, S[a + k].z - S[a + k - 1].z));
  const uz = U[n], yer = (u) => { let k = 0; while (k < n - 1 && U[k + 1] < u) k++; const f = kis((u - U[k]) / (U[k + 1] - U[k]), 0, 1), s = S[a + k], t = S[a + k + 1], m = (q) => s[q] + (t[q] - s[q]) * f; return { x: m('x'), z: m('z'), nx: m('nx'), nz: m('nz') }; };
  const on = (u) => half + (alcak ? 4.8 : 5.8) - (tur.yakin || 0) + (alcak ? 0.8 : 2.2) * vnoise(u * 0.045, T + 9), nokta = (s, l) => [s.x + s.nx * side * l, s.z + s.nz * side * l];
  const parca = []; let u = (alcak ? 2 : 5) + r() * 3, onceki = -1;
  while (u < uz - 4) {
    let i; do { let q = r() * top; i = 0; while (i < L.length - 1 && (q -= L[i][6]) > 0) i++; } while (i === onceki && L.length > 2 && r() < 0.7); onceki = i;
    const [ad, en, h, der, s0, s1, , dik = 1] = L[i], uc = kis(Math.min(u, uz - u) / 22, 0, 1), s = (s0 + (s1 - s0) * r()) * (0.6 + 0.4 * uc) * boy, w = en * s; if (u + w * 0.45 > uz + 4) { if (w < 9) break; u += 6; continue; }
    const c = u + w / 2, y = yer(c), l = on(c) + der * s * 0.42, [x, z] = nokta(y, l - 0.8), yaw = Math.atan2(-side * y.nx, -side * y.nz) + (r() - 0.5) * 0.36;
    const X = Math.cos(yaw), Z = -Math.sin(yaw), g = w * 0.42, [fx, fz] = nokta(y, on(c)), eg = Math.atan((hAt(fx + X * g, fz + Z * g) - hAt(fx - X * g, fz - Z * g)) / (2 * g)) * 0.92, dik1 = kis((hAt(x, z) - hAt(fx, fz)) / (h * s), 0, 0.8), sy = s * dik * (0.92 + r() * 0.16) * (1 + dik1 * 0.7), y0 = Math.min(hAt(fx, fz), hAt(x, z)) - 0.09 * h * sy;
    parca.push({ ad, x, y: y0, z, yaw, eg, yat: -0.04 - r() * 0.05, s, sy, u: c, w, h: h * sy, der: der * s }); u += w * (tur.sik || 0.74) * (0.94 + r() * 0.12);
  }
  // kar yamacı: tepe çizgisi parçaların boyunu izler, arada oluklar kalır
  const V = [], C = [], UV = [], M = 9, bz = (c) => { let e = 0; for (const q of parca) { const d = Math.abs(c - q.u) / (q.w * 0.5); if (d < 1.25) e = Math.max(e, q.h * 0.9 * (1 - yum(kis((d - 0.55) / 0.7, 0, 1)) * 0.4)); } return e; };
  const E = U.map(bz), D = U.map((c) => { let e = 1.5; for (const q of parca) if (Math.abs(c - q.u) < q.w * 0.6) e = Math.max(e, q.der); return e; });
  for (let t = 0; t < 3; t++) for (const A of [E, D]) { const o = A.slice(); for (let k = 0; k <= n; k++) A[k] = (o[Math.max(0, k - 1)] + 2 * o[k] + o[Math.min(n, k + 1)]) / 4; }
  const agac = [];
  for (let k = 0; k <= n; k++) {
    const s = S[a + k], c = U[k], uc = yum(kis(Math.min(k, n - k) / 5, 0, 1)), h = E[k] * uc, l0 = on(c), d = D[k], y0 = hAt(...nokta(s, l0)), dal = vnoise(c * 0.13, T + 3) - 0.5, geri = (alcak ? 4 : 11) + h * 0.7;
    const koy = (l, y, ton) => { const [x, z] = nokta(s, l), t = hAt(x, z), Y = y === null ? t - 0.35 : Math.max(t - 0.35, y); V.push(x, Y, z); C.push(ton, ton * 1.02, ton * 1.06); UV.push(c / 3, l / 3); return Y; };
    koy(l0 - 3.2, null, 0.93); koy(l0 - 1.2 + dal, y0 + (0.25 + 0.5 * vnoise(c * 0.2, T)) * uc, 0.94); koy(l0 + 0.9 + dal, y0 + (0.9 + 0.9 * vnoise(c * 0.16, T + 7)) * uc, 0.9);
    koy(l0 + d * 0.88 + 0.3, y0 + h * 0.34, 0.82); koy(l0 + d * 1.02 + 0.5, y0 + h * 0.8, 0.9); const Yt = koy(l0 + d * 1.2 + 1, y0 + h * (0.97 + 0.08 * dal) + 0.1 * uc, 0.96);
    const l5 = l0 + d * 1.2 + 1 + geri * 0.4, [bx, bz2] = nokta(s, l5), Yb = koy(l5, Math.max(Yt * 0.8 + hAt(bx, bz2) * 0.2, hAt(bx, bz2)), 0.97); koy(l5 + geri * 0.45, (Yb + hAt(...nokta(s, l5 + geri * 0.45))) / 2, 0.96); koy(l5 + geri * 1.1, null, 0.95);
    if (agacli && !alcak && h > 5 && k % 2 === 0 && vnoise(c * 0.05, T + 60) > 0.42) { const f = 0.25 + r() * 0.7, q = V.length - 9; const i5 = V.length - 12, i6 = i5 + 3; agac.push({ x: V[i5] + (V[i6] - V[i5]) * f, y: V[i5 + 1] + (V[i6 + 1] - V[i5 + 1]) * f - 0.4, z: V[i5 + 2] + (V[i6 + 2] - V[i5 + 2]) * f, s: 0.5 + r() * 0.5, rot: r() * 6.28 }); }
  }
  const I = []; for (let k = 0; k < n; k++) for (let j = 0; j < M - 1; j++) { const q = k * M + j, w = q + M; if (side > 0) I.push(q, w, q + 1, q + 1, w, w + 1); else I.push(q, q + 1, w, q + 1, w + 1, w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  { const N = g.attributes.normal; let s = 0; for (let i = 0; i < N.count; i++) s += N.getY(i); if (s < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.setIndex(I); g.computeVertexNormals(); } }
  g.computeBoundingSphere();
  return { geo: g, parca, agac };
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ');
// parçaları türüne göre toplu çizime dizer
export function parcaDiz(liste, T, mat, ad, ekle) {
  const G = new Map(); for (const p of liste) { if (!G.has(p.ad)) G.set(p.ad, []); G.get(p.ad).push(p); }
  for (const [k, L] of G) {
    const im = new THREE.InstancedMesh(T.geo[k], mat, L.length);
    L.forEach((p, i) => im.setMatrixAt(i, m4.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.yat || 0, p.yaw, p.eg || 0)), sc.set(p.s, p.sy || p.s, p.s))));
    im.castShadow = im.receiveShadow = true; im.name = ad; ekle(im);
  }
}
