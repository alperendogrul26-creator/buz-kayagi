// Pistin hemen yanındaki kaya duvarları: çitin 6-9 m dışında, viraj dışlarında ve düzlüklerde kısa bölümler hâlinde.
// Yalnız görsel (fizik değişmez); her bölüm tek ağ, hepsi aynı malzeme. Dibinde kar yığını, çıkıntılarında ve tepesinde kar durur.
import * as THREE from 'three';
import { vnoise } from './tracks.js';

const rand = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const aci = (a, b) => { let d = Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// bölümler: { side, a, b (örnek numarası), H (boy, m), alcak }. dolu(x, z): ev, tribün gibi yerler. liftYan: teleferiğin geçtiği yan, orada duvar alçak ve ince
export function duvarPlani(track, dolu, liftYan = 0, yogun = 1) {
  const S = track.samples, N = track.N, half = track.half, r = rand(track.map.id.length * 331 + N * 7), out = [];
  const bas = Math.round((track.startD + 70) / 2), son = Math.round((track.finishD - 90) / 2);
  // +1 yan sola mı bakar: sola dönüşte iç yan soldur; iç yana duvar konmaz (virajın devamını kapatır)
  const solda = (s) => s.nx * s.tz - s.nz * s.tx > 0;
  const uygun = (i, side) => {
    const s = S[i], q = S[Math.min(N - 1, i + 14)], p = S[Math.max(0, i - 6)], don = aci(p, q), ic = don * (solda(s) ? side : -side);
    if (ic > 0.14) return false;
    for (const l of side === liftYan ? [5, 9] : [5, 12, 20]) { const o = side * (half + l); if (dolu(s.x + s.nx * o, s.z + s.nz * o)) return false; }
    return true;
  };
  for (const side of [-1, 1]) {
    let i = bas + Math.floor(r() * 30);
    while (i < son) {
      const boy = Math.round((26 + r() * 34) * (yogun > 1 ? 1.5 : 1)); let b = i;
      while (b < Math.min(son, i + boy) && uygun(b, side)) b++;
      if (b - i >= 16) { out.push(side === liftYan ? { side, a: i, b, H: 4.5 + r() * 2, alcak: true } : { side, a: i, b, H: Math.min(24, half * (0.62 + r() * 0.42) + 2) }); i = b + Math.round((24 + r() * 46) / yogun); } else i = b + 3;
    }
  }
  return out;
}

// (x, z) bir duvarın üstünde mi: ağaç ve taşlar oraya konmaz
export function duvarIci(track, plan) {
  const G = track.grid;
  return (x, z) => {
    const i = Math.round((x - G.minX) / G.C), j = Math.round((z - G.minZ) / G.C); if (i < 0 || j < 0 || i >= G.nx || j >= G.nz) return false;
    const k = j * G.nx + i, l = G.YOL[k * 2], n = G.IZ[k], m = Math.abs(l) - track.half;
    return m > 2 && m < 25 && plan.some((p) => p.side * l > 0 && (!p.alcak || m < 12) && n >= p.a - 3 && n <= p.b + 3);
  };
}

// dönen: { kaya, buz } geometrileri (buz yalnız istenirse; donmuş şelale sütunları)
export function duvarKur(track, hAt, p, buzlu = false) {
  const S = track.samples, { side, a, b, H, alcak } = p, half = track.half, n = b - a, ROW = 13, tohum = a * 1.37 + side * 41;
  const V = [], UP = [], sirt = (q) => 1 - Math.abs(vnoise(q, tohum) * 2 - 1);
  let u = 0, lx = null, lz = null; const UU = [];
  for (let k = 0; k <= n; k++) {
    const s = S[a + k], uc = Math.min(1, Math.min(k, n - k) / 7), yuk = uc * uc * (3 - 2 * uc); // uçlarda yere iner
    if (lx !== null) u += Math.hypot(s.x - lx, s.z - lz); lx = s.x; lz = s.z; UU.push(u);
    const h = H * (0.12 + 0.88 * yuk) * (0.72 + 0.5 * vnoise(u * 0.045, tohum + 3)), dip = half + (alcak ? 4.4 : 5.2) + (alcak ? 1 : 2) * vnoise(u * 0.06, tohum + 9) + (1 - yuk) * (alcak ? 1.5 : 4);
    const at = (lat) => [s.x + s.nx * side * lat, s.z + s.nz * side * lat], y0 = hAt(...at(dip));
    const koy = (lat, y, up) => { const [x, z] = at(lat); V.push(x, y, z); UP.push(up); };
    // dipteki kar yığını
    { const [x, z] = at(dip - 3.4); V.push(x, hAt(x, z) - 0.25, z); UP.push(1); }
    const yigin = (0.6 + 1.5 * vnoise(u * 0.11, tohum + 21) * yuk) * (alcak ? 0.6 : 1), bk = alcak ? 0.45 : 1;
    { const [x, z] = at(dip - 1.1); V.push(x, Math.max(hAt(x, z), y0) + yigin * 0.55, z); UP.push(1); }
    // kaya yüzü: iri dikey kırıklar, iki basamak, hafif geriye yatık
    let kt0 = 9;
    for (let j = 0; j < ROW - 6; j++) {
      const v = j / (ROW - 7), kt = Math.floor(v * 3 + vnoise(u * 0.05, tohum + 31) * 1.2), kirik = (sirt(u * 0.085 + kt * 3.1) * 3 + sirt(u * 0.27 + v * 0.8 + kt) * 1.3) * bk + (vnoise(u * 0.8, v * 6 + tohum) - 0.5) * 0.7;
      const geri = v * h * 0.1 + kt * 0.7 * bk - kirik * (0.35 + 0.65 * yuk) + 2.4 * bk;
      koy(dip + geri, y0 + yigin * 0.8 + (h - yigin * 0.8) * v + (vnoise(u * 0.5, j * 5.3 + tohum) - 0.5) * 0.9 * (j ? 1 : 0), j ? (kt > kt0 ? 0.35 + 0.6 * vnoise(u * 0.35, tohum + j) : 0) : 0.8); // basamakta yer yer kar durur
      kt0 = kt;
    }
    // tepe: kar örtülü sırt, geride yamaca iner
    const son = dip + h * 0.1 + 2.6 * bk, g1 = alcak ? 1.6 : 9, g2 = alcak ? 3.6 : 18;
    koy(son + 0.4 * bk, y0 + h + 0.5 * bk, 1); koy(son + 3.2 * bk, y0 + h + 0.7 * bk, 1);
    { const [x, z] = at(son + g1 + (alcak ? 1.2 : 0)), t = hAt(x, z); V.push(x, Math.max(t - 0.3, (y0 + h) * 0.62 + t * 0.38), z); UP.push(1); }
    { const [x, z] = at(son + g2), t = hAt(x, z); V.push(x, t - 0.6, z); UP.push(1); }
  }
  // yüz yüz normal (kırık kaya) ile yumuşak normalin karışımı
  const M = V.length / 3 / (n + 1), I = [];
  for (let k = 0; k < n; k++) for (let j = 0; j < M - 1; j++) { const q = k * M + j, w = q + M; if ((k + j) & 1) I.push(q, q + 1, w, q + 1, w + 1, w); else I.push(q, q + 1, w + 1, q, w + 1, w); }
  { // yüzler dışa (piste ve yukarı) baksın: tepe sırtındaki ilk üçgene bakılır
    const q = (Math.floor(n / 2) * M + M - 4) * 3, w = q + M * 3, e = [V[q + 3] - V[q], V[q + 5] - V[q + 2]], d = [V[w] - V[q], V[w + 2] - V[q + 2]]; // (j+1) x (k+1) düşeyde
    if (e[1] * d[0] - e[0] * d[1] < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  }
  const yum = new THREE.BufferGeometry(); yum.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); yum.setIndex(I); yum.computeVertexNormals();
  const nY = yum.attributes.normal, P = [], NO = [], U = [], A = [], v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), f = new THREE.Vector3();
  for (let i = 0; i < I.length; i += 3) {
    v0.fromArray(V, I[i] * 3); v1.fromArray(V, I[i + 1] * 3); v2.fromArray(V, I[i + 2] * 3); f.crossVectors(v1.clone().sub(v0), v2.clone().sub(v0)).normalize();
    const kar = (UP[I[i]] + UP[I[i + 1]] + UP[I[i + 2]]) / 3;
    for (let c = 0; c < 3; c++) {
      const q = I[i + c], t = kar > 0.7 ? 1 : 0.45; P.push(V[q * 3], V[q * 3 + 1], V[q * 3 + 2]);
      const x = nY.getX(q) * t + f.x * (1 - t), y = nY.getY(q) * t + f.y * (1 - t), z = nY.getZ(q) * t + f.z * (1 - t), l = Math.hypot(x, y, z) || 1; NO.push(x / l, y / l, z / l);
      U.push(UU[Math.floor(q / M)] / 8, V[q * 3 + 1] / 8); A.push(Math.max(UP[q], nY.getY(q) * 1.5 - 0.15)); // kar yumuşak normale göre: üçgen üçgen leke olmasın
    }
  }
  yum.dispose();
  let buz = null;
  if (buzlu && !alcak) buz = buzKur(V, M, n, H, rand(tohum * 77 | 0));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NO, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aUp', new THREE.Float32BufferAttribute(A, 1));
  g.computeBoundingSphere();
  return { kaya: g, buz };
}

// duvarın üstünden sarkan buz sütunları: 1-2 öbek, her öbekte 6-10 iç içe geçmiş sütun; uçları sivri, dipleri kar yığınında
function buzKur(V, M, n, H, r) {
  const P = [], C = [], I = [], al = (k, j) => { const q = (Math.max(0, Math.min(n, k)) * M + 2 + j) * 3; return [V[q], V[q + 1], V[q + 2]]; };
  const obek = n > 36 ? 2 : 1;
  for (let o = 0; o < obek; o++) {
    const orta = n * (obek === 1 ? 0.35 + r() * 0.3 : 0.27 + o * 0.42 + r() * 0.06), say = 6 + Math.floor(r() * 5), gen = 2.6 + r() * 2.2;
    for (let c = 0; c < say; c++) {
      const kf = orta + (c / (say - 1) - 0.5) * gen, k = Math.floor(kf), f = kf - k, uz = 1 - Math.abs(c / (say - 1) - 0.5) * 1.1, alt = r() < 0.55 ? 0 : 0.15 + r() * 0.45, R = 0.35 + r() * 0.5 * uz + 0.15, bas = P.length / 3;
      const nokta = (v) => { const jj = Math.min(5.999, v * 6), j = Math.floor(jj), t = jj - j, A = al(k, j), B = al(k + 1, j), D = al(k, j + 1), E = al(k + 1, j + 1); return [0, 1, 2].map((i) => (A[i] * (1 - f) + B[i] * f) * (1 - t) + (D[i] * (1 - f) + E[i] * f) * t); };
      // piste doğru yön: dipteki kar noktasından kayaya bakan yönün tersi
      const q = k * M * 3, dx = V[q] - V[q + 9], dz = V[q + 2] - V[q + 11], dl = Math.hypot(dx, dz) || 1, KAT = 6;
      for (let h = 0; h <= KAT; h++) {
        const v = 1 - (h / KAT) * (1 - alt), p = nokta(v), ince = alt ? 1 - Math.pow(h / KAT, 1.6) * 0.95 : 0.8 + 0.5 * Math.pow(h / KAT, 3), rr = R * ince * (0.85 + r() * 0.3) * (h ? 1 : 0.6), ton = 0.55 + 0.45 * (1 - h / KAT) * (0.7 + r() * 0.3);
        for (let s = 0; s < 6; s++) { const t = s / 6 * 6.2832; P.push(p[0] + dx / dl * 0.5 + Math.cos(t) * rr, p[1] + (h ? 0 : 0.3), p[2] + dz / dl * 0.5 + Math.sin(t) * rr); C.push(0.3 + 0.55 * ton, 0.62 + 0.34 * ton, 0.95 + 0.05 * ton); }
        if (h) for (let s = 0; s < 6; s++) { const x = bas + (h - 1) * 6 + s, y = bas + (h - 1) * 6 + (s + 1) % 6; I.push(x, y, x + 6, y, y + 6, x + 6); }
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
