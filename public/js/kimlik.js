// Haritaların kendine has parçaları: gece projektörleri, buz kuleleri, donmuş göl, viraj kapıları.
// Yalnız görüntü; pistin fiziğine dokunmaz. Vadi biçimleri tracks.js'te (map.vadi).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const rng = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

// kaya rengi (çarpan), uzak dağların ışığı (gece kısık), sıradağ boyu, orta dağların sıklığı ve boyu, konik zirve
export const KIMLIK = {
  kartal: { kaya: [1, 1, 1], sira: 0.6, dag: 0.45, dagBoy: 0.55, pus: [0.06, 0.55] },
  orman: { kaya: [1, 0.97, 0.92], sira: 0.42, dag: 0.25, dagBoy: 0.45, pus: [0.3, 0.9] },
  zirve: { kaya: [1.08, 0.94, 0.9], sira: 0.42, dag: 0.8, dagBoy: 0.9, bosYan: 1, pus: [0.02, 0.62] },
  yilan: { kaya: [0.9, 0.95, 1.1], sira: 1, dag: 1, dagBoy: 1, gece: true, pus: [0.03, 0.2] },
  buzul: { kaya: [0.72, 0.9, 1.08], sira: 0.45, dag: 0.12, dagBoy: 0.4, koni: true, buz: true, pus: [0.05, 0.6] },
  park: { kaya: [1, 1, 1], sira: 1.25, dag: 0.5, dagBoy: 0.7 },
  kanyon: { kaya: [1.55, 0.78, 0.55], sira: 0.9, dag: 1, dagBoy: 1 },
  firtina: { kaya: [0.95, 1, 1.05], sira: 1, dag: 1, dagBoy: 1, pus: [0.45, 1.2] },
};
export const kimlik = (track) => KIMLIK[track.map.id] || KIMLIK.kartal;

// ---------------- gece ----------------
const ARA = 46; // m, projektörler arası (iki yanda sırayla)
export function projektorYerleri(track) {
  const L = [], { samples, N, half } = track;
  for (let d = track.startD - 20, k = 0; d < track.length - 6; d += ARA, k++) {
    const s = samples[Math.max(0, Math.min(N - 1, Math.round(d / 2)))], sd = k % 2 ? 1 : -1;
    L.push({ x: s.x + s.nx * sd * (half + 4.5), z: s.z + s.nz * sd * (half + 4.5), sd, yaw: Math.atan2(-s.nx * sd, -s.nz * sd), px: s.x + s.nx * sd * half * 0.35, pz: s.z + s.nz * sd * half * 0.35 });
  }
  return L;
}
// arazi köşelerinin aldığı ışık: pistte projektör havuzları, dışarısı ay ışığında
export function geceIsigi(track, out) {
  const G = track.grid, L = projektorYerleri(track), R = 34, T = new Float32Array(out.length);
  for (const p of L) {
    const i0 = Math.max(0, Math.floor((p.px - R * 2 - G.minX) / G.C)), i1 = Math.min(G.nx - 1, Math.ceil((p.px + R * 2 - G.minX) / G.C)), j0 = Math.max(0, Math.floor((p.pz - R * 2 - G.minZ) / G.C)), j1 = Math.min(G.nz - 1, Math.ceil((p.pz + R * 2 - G.minZ) / G.C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d2 = (G.minX + i * G.C - p.px) ** 2 + (G.minZ + j * G.C - p.pz) ** 2; T[j * G.nx + i] += Math.exp(-d2 / (R * R * 0.55)); }
  }
  for (let k = 0; k < out.length; k++) { const on = Math.max(0, 1 - Math.max(0, G.LAT[k] - track.half - 2) / 16); out[k] = Math.round(255 * Math.min(1, 0.1 + 0.3 * on + 0.72 * Math.min(1, T[k]) * (0.35 + 0.65 * on))); }
  return out;
}
export function buildProjektor(g, track, hAt, addCells, dotTex) {
  const L = projektorYerleri(track), H = 11;
  const direk = new THREE.CylinderGeometry(0.09, 0.15, H, 7, 1, true).translate(0, H / 2, 0);
  const kol = new THREE.BoxGeometry(2.2, 0.12, 0.12).translate(0, H - 0.1, 0.2);
  const im = [direk, kol].map((geo) => new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x3a4350, roughness: 0.6, metalness: 0.4 }), L.length));
  const kutu = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.42, 0.16).rotateX(0.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.2, 5.6) }), L.length * 3);
  const hale = [];
  L.forEach((p, k) => {
    const y = hAt(p.x, p.z) - 0.2; q.setFromAxisAngle(UP, p.yaw);
    for (const o of im) o.setMatrixAt(k, m4.compose(V.set(p.x, y, p.z), q, S.set(1, 1, 1)));
    for (let j = 0; j < 3; j++) { V.set((j - 1) * 0.78, H + 0.18, 0.34).applyQuaternion(q); kutu.setMatrixAt(k * 3 + j, m4.compose(V.add(S.set(p.x, y, p.z)), q, S.set(1, 1, 1))); }
    hale.push(p.x, y + H + 0.2, p.z);
  });
  for (const o of [...im, kutu]) { o.name = 'projektor'; addCells(g, o); }
  // ışık halesi
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hale, 3));
  const h = new THREE.Points(hg, new THREE.PointsMaterial({ map: dotTex, size: 8, sizeAttenuation: true, color: new THREE.Color(0.75, 0.85, 1.0), transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  h.name = 'hale'; h.renderOrder = 8; g.add(h);
}

// ---------------- buzul ----------------
// Çitin dışında yükselen mavi buz kuleleri: yarılmış, sivri bloklar öbek öbek
export function buildBuz(g, track, hAt, addCells, gol, yalnizGol) {
  if (yalnizGol) { if (gol != null) buildGol(g, track, gol); return; } // buz blokları cevre.js'ten gelir
  const { samples, N, half } = track, r = rng(track.N * 31 + 9);
  const blok = (tohum) => {
    const u = rng(tohum), geo = new THREE.CylinderGeometry(0.45, 1, 1, 6, 3), P = geo.attributes.position;
    const e = [0, 1, 2, 3, 4, 5].map(() => 0.65 + u() * 0.7), sx = (u() - 0.5) * 0.7, sz = (u() - 0.5) * 0.7;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i) + 0.5, z = P.getZ(i), a = Math.round((Math.atan2(z, x) / 6.2832 + 1) * 6) % 6, k = Math.hypot(x, z) > 0.01 ? e[a] : 1; P.setXYZ(i, x * k + sx * y * y, y + (y > 0.9 ? (x * sx + z * sz) * 0.9 : 0), z * k + sz * y * y); }
    const f = geo.toNonIndexed(); f.computeVertexNormals();
    const c = [], F = f.attributes.position, n = f.attributes.normal; for (let i = 0; i < F.count; i++) { const kar = n.getY(i) > 0.55, y = Math.max(0, Math.min(1, F.getY(i))); if (kar) c.push(0.95, 0.98, 1); else c.push(0.2 + 0.4 * y, 0.62 + 0.24 * y, 0.84 + 0.12 * y); }
    f.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return f;
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0, emissive: 0x0b4a66, emissiveIntensity: 0.35 });
  const L = [[], [], []];
  for (let i = 60; i < N - 30; i += 26) {
    if (r() < 0.25) continue;
    const s = samples[i], sd = r() < 0.5 ? -1 : 1, lat = sd * (half + 14 + r() * 34), n = 3 + Math.floor(r() * 5);
    for (let k = 0; k < n; k++) {
      const x = s.x + s.nx * lat + (r() - 0.5) * 20, z = s.z + s.nz * lat + (r() - 0.5) * 20; let b = Infinity; for (let j = Math.max(0, i - 60); j < Math.min(N, i + 60); j += 2) b = Math.min(b, (samples[j].x - x) ** 2 + (samples[j].z - z) ** 2);
      if (Math.sqrt(b) < half + 9) continue;
      L[Math.floor(r() * 3)].push({ x, z, w: 1.2 + r() * 2.2, h: 2 + r() * r() * 7, a: r() * 6.28 });
    }
  }
  L.forEach((l, i) => {
    if (!l.length) return; const im = new THREE.InstancedMesh(blok(i * 977 + 5), mat, l.length);
    l.forEach((o, k) => { q.setFromAxisAngle(UP, o.a); im.setMatrixAt(k, m4.compose(V.set(o.x, hAt(o.x, o.z) - 0.6, o.z), q, S.set(o.w, o.h, o.w))); });
    im.castShadow = im.receiveShadow = true; im.name = 'buzKulesi'; addCells(g, im);
  });
  if (gol != null) buildGol(g, track, gol);
}
// bitişin altındaki donmuş göl: koyu mavi buz, beyaz çatlaklar, kıyıda kar
function buildGol(g, track, y) {
  const c = document.createElement('canvas'), n = 1024; c.width = c.height = n; const x = c.getContext('2d'), r = rng(77);
  const gr = x.createRadialGradient(n / 2, n / 2, n * 0.05, n / 2, n / 2, n * 0.5); gr.addColorStop(0, '#2f7fa6'); gr.addColorStop(0.6, '#4f9fc0'); gr.addColorStop(1, '#a9d4e6'); x.fillStyle = gr; x.fillRect(0, 0, n, n);
  for (let k = 0; k < 130; k++) { x.fillStyle = `rgba(236,246,252,${0.05 + r() * 0.12})`; x.beginPath(); x.ellipse(r() * n, r() * n, 20 + r() * 90, 8 + r() * 34, r() * 3, 0, 7); x.fill(); }
  for (let k = 0; k < 46; k++) { let a = r() * 6.28, px = r() * n, py = r() * n; x.strokeStyle = `rgba(240,250,255,${0.35 + r() * 0.5})`; x.lineWidth = 0.8 + r() * 2.4; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 22; j++) { a += (r() - 0.5) * 0.7; px += Math.cos(a) * 20; py += Math.sin(a) * 20; x.lineTo(px, py); } x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = track.samples[track.N - 1], m = new THREE.Mesh(new THREE.CircleGeometry(230, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.18, metalness: 0.1 }));
  m.position.set(s.x + s.tx * 150, y + 0.35, s.z + s.tz * 150); m.receiveShadow = true; m.name = 'gol'; g.add(m);
}

// ---------------- viraj kapıları ----------------
// Keskin virajların iki yanında, çitin üstünde yükselen kırmızı/mavi ski cross kapı bezleri
export function buildKapilar(g, track, hAt, gece) {
  const { samples, N, half } = track, L = [[], []]; let son = -1e9, k = 0;
  for (let i = 0; i < N; i++) {
    const s = samples[i]; if (s.d < track.startD + 40 || s.d > track.finishD - 40 || Math.abs(s.curv) < 0.008 || s.d - son < 58) continue;
    son = s.d; k++;
    for (const sd of [-1, 1]) L[k % 2].push({ x: s.x + s.nx * sd * (half + 0.9), z: s.z + s.nz * sd * (half + 0.9), a: Math.atan2(-s.tx, -s.tz), sd });
  }
  const boya = (geo, r) => { const c = new THREE.Color(r), n = geo.attributes.position.count, A = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(A, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(A, 3)); return geo; };
  L.forEach((l, ri) => {
    if (!l.length) return;
    const bez = boya(new THREE.PlaneGeometry(1.5, 2.3, 4, 1).translate(0, 3.05, 0), ri ? 0x1f6bff : 0xe4002b), serit = boya(new THREE.PlaneGeometry(1.5, 0.22).translate(0, 2.45, 0.02), 0xffffff);
    const P = bez.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 2.2) * 0.09);
    const direk = (x) => boya(new THREE.CylinderGeometry(0.05, 0.05, 4.3, 6, 1, true).translate(x, 2.1, 0), 0xc9d2e0);
    const geo = mergeGeometries([bez, serit, direk(-0.78), direk(0.78)]), mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: gece ? 0x9aa4b8 : 0xffffff });
    // bütün kapılar tek çizim: bölgelere ayırmaya değmeyecek kadar az üçgen
    const im = new THREE.InstancedMesh(geo, mat, l.length);
    l.forEach((p, j) => { q.setFromAxisAngle(UP, p.a); im.setMatrixAt(j, m4.compose(V.set(p.x, hAt(p.x, p.z), p.z), q, S.set(1, 1, 1))); });
    im.castShadow = true; im.name = 'virajKapisi'; im.computeBoundingSphere(); g.add(im);
  });
}
