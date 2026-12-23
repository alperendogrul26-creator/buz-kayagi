// Başlangıç kapısı (alüminyum kafes + baskılı alın + çıkış kulübesi), bitiş kapısı (levha kaplı kuleler), süre ekranı,
// bitiş çizgisi, bayraklar, konfeti ve reklam panoları. Düşük seviye world.js/resort.js'teki sade hâli kullanır.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit } from './kit.js';
import { drawText, flake3D, plate, text3D, textWidth } from './lettering.js';
import { canvas, clothMaterial, paintedMerge } from './gear.js';
import { lowMem } from './assets.js';
import { firWind } from './fir.js';
import { vnoise } from './tracks.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
const F = (w, px) => `${w} ${px}px system-ui, "Segoe UI", Roboto, sans-serif`;
const fit = (c, text, weight, px, max) => { do { c.font = F(weight, px); px *= 0.95; } while (c.measureText(text).width > max && px > 8); };

// ---- küçük çizimler: kar tanesi, dağ, damalı şerit ----
function flake(c, x, y, r, color) {
  c.save(); c.translate(x, y); c.strokeStyle = color; c.lineWidth = r * 0.13; c.lineCap = 'round';
  for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, r); for (const k of [0.45, 0.72]) { c.moveTo(0, r * k); c.lineTo(r * 0.24, r * (k + 0.2)); c.moveTo(0, r * k); c.lineTo(-r * 0.24, r * (k + 0.2)); } c.stroke(); }
  c.restore();
}
function peaks(c, x, y, w, h, a, b) {
  c.fillStyle = a; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * 0.32, y - h); c.lineTo(x + w * 0.5, y - h * 0.55); c.lineTo(x + w * 0.68, y - h * 0.82); c.lineTo(x + w, y); c.closePath(); c.fill();
  c.fillStyle = b; c.beginPath(); c.moveTo(x + w * 0.32, y - h); c.lineTo(x + w * 0.21, y - h * 0.66); c.lineTo(x + w * 0.29, y - h * 0.72); c.lineTo(x + w * 0.34, y - h * 0.6); c.lineTo(x + w * 0.42, y - h * 0.74); c.closePath(); c.fill();
}
// ---- yere oturan şerit: kara püskürtülmüş boya gibi, kenarı aşınmış ----
function lineOnSnow(g, track, hAt, A, d, len, draw, name) {
  const S = track.samples, s = S[Math.min(track.N - 1, Math.round(d / 2))], W = track.half * 2, NX = 44, NZ = 5, P = [], U = [], I = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const lx = (i / NX - 0.5) * W, lz = (j / NZ - 0.5) * len, x = s.x + s.nx * lx + s.tx * lz, z = s.z + s.nz * lx + s.tz * lz; P.push(x, hAt(x, z) + 0.05, z); U.push(i / NX, j / NZ); }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals();
  const T = canvas(1024, 64, (c, w, h) => {
    draw(c, w, h);
    const im = c.getImageData(0, 0, w, h), a = im.data; // kar taneleri boyanın arasından görünür
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(1, Math.min(y, h - 1 - y) / 7 + 0.25 * vnoise(x * 0.09, y * 0.4)), n = vnoise(x * 0.35, y * 0.7) * 0.6 + vnoise(x * 0.06, y * 0.12 + 9) * 0.55; a[(y * w + x) * 4 + 3] = 255 * Math.max(0, Math.min(1, e * (1.12 - n * 0.42))) * (a[(y * w + x) * 4 + 3] / 255); }
    c.putImageData(im, 0, 0);
  });
  const mat = new THREE.MeshStandardMaterial({ map: T, roughness: 0.85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.name = name; m.renderOrder = 1; g.add(m);
}

// kare kesitli alüminyum kafes kiriş (a → b), genişlik t: yuvarlak boylar, çaprazlar, her bölmede çerçeve, 3 m'de bir bağlantı bileziği
function truss(kit, a, b, t, col, seg = 0.95, r = 0.05, key = 'alu') {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(), n = Math.max(1, Math.round(L / seg)), vert = Math.abs(D.y) > Math.abs(D.x);
  D.divideScalar(L); const u = vert ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), w = new THREE.Vector3(0, 0, 1), C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const P = (f, k) => { const c = C4[k % 4], p = A.clone().addScaledVector(D, f * L).addScaledVector(u, c[0] * t / 2).addScaledVector(w, c[1] * t / 2); return [p.x, p.y, p.z]; };
  const tube = (p0, p1, rr, sg) => { const d = V.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), l = d.length(), g = new THREE.CylinderGeometry(rr, rr, l, sg, 1, true); g.applyQuaternion(q.setFromUnitVectors(UP, d.divideScalar(l))); kit.add(key, g, col, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2); };
  for (let k = 0; k < 4; k++) tube(P(0, k), P(1, k), r, 8);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { kit.bar(key, P(i / n, i % 2 ? k : k + 1), P((i + 1) / n, i % 2 ? k + 1 : k), r * 0.8, col); if (i && i % 3) kit.bar(key, P(i / n, k), P(i / n, k + 1), r * 0.8, col); }
  for (let i = 3; i < n; i += 3) for (let k = 0; k < 4; k++) { const p0 = P(i / n - 0.09 / L, k), p1 = P(i / n + 0.09 / L, k); tube(p0, p1, r * 1.7, 8); kit.bar(key, P(i / n, k), P(i / n, k + 1), r * 1.5, col); }
}

// Kapı alnı: iki yüzü de okunan, 2,4 m'lik baskılı levhalar, ortada eğik beyaz taç ve kabartma yazılar.
// u bakan kişinin sağına, y yukarı; levhalar gövdenin önünde (z0) durur.
function sign(kit, o) {
  const { HX, y0, y1, z0, K: C, word, name } = o, H = y1 - y0, sl = 0.21; // sl: yazıyla aynı eğim
  const wordCap = o.wordCap, ww = textWidth(word, wordCap, 0.03), cw = ww / 2 + 0.95, cy0 = y0 - 0.32, cy1 = y1 + 0.42;
  const slant = (u0, u1, a, b) => [[u0 + (a - y0) * sl, a], [u1 + (a - y0) * sl, a], [u1 + (b - y0) * sl, b], [u0 + (b - y0) * sl, b]];
  const parts = [];
  // zemin levhaları: aralarında ince derz, tonları çok az farklı
  const n = Math.round(HX * 2 / 2.4), pw = HX * 2 / n;
  for (let i = 0; i < n; i++) { const u = -HX + i * pw, k = 0.95 + 0.1 * vnoise(i * 3.7, 2), c = (h) => new THREE.Color(h).multiplyScalar(k); parts.push(plate([[u + 0.012, y0], [u + pw - 0.012, y0], [u + pw - 0.012, y1], [u + 0.012, y1]], z0, 0.05, c(C.dark), c(C.main), 0x14171c)); }
  const z1 = z0 + 0.1;
  // uçlar: damalı ya da çapraz şeritler, taca doğru incelen vurgu şeritleri
  const eW = Math.min(2.6, HX * 0.13);
  if (o.checks) { const s = H / 5; for (const e of [-1, 1]) for (let i = 0; i * s < eW - 0.01; i++) for (let j = 0; j < 5; j++) { const u = e < 0 ? -HX + i * s : HX - (i + 1) * s; parts.push(plate([[u, y0 + j * s], [u + s, y0 + j * s], [u + s, y0 + (j + 1) * s], [u, y0 + (j + 1) * s]], z0 + 0.05, 0.02, (i + j) % 2 ? 0x101216 : 0xf6f7f9)); } }
  else for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const u = e * (HX - 0.75 - i * 0.62) - 0.2; parts.push(plate(slant(u - H * sl / 2, u + 0.34 - H * sl / 2, y0, y1), z0 + 0.05, 0.03, C.acc2, C.acc2)); }
  for (const e of [-1, 1]) for (const [d, w, c] of [[0.42, 0.26, 0xf4f6f9], [0.95, 0.12, C.acc]]) { const u = e * (cw + d) - w / 2 - H * sl / 2; parts.push(plate(slant(u, u + w, y0, y1), z0 + 0.05, 0.04, c)); }
  // taç: kalın beyaz levha, koyu çerçeve, altında ışık şeridi
  parts.push(plate(slant(-cw - H * sl / 2 - 0.09, cw - H * sl / 2 + 0.09, cy0 - 0.09, cy1 + 0.09), z0, 0.2, C.frame, C.frame, C.frame));
  parts.push(plate(slant(-cw - H * sl / 2, cw - H * sl / 2, cy0, cy1), z0 + 0.2, 0.07, 0xd3dbe6, 0xffffff, 0x9aa5b4));
  parts.push(plate(slant(-cw - H * sl / 2, cw - H * sl / 2, cy0, cy0 + 0.16), z0 + 0.27, 0.03, C.acc, C.acc, C.acc));
  parts.push(text3D(word, wordCap, 0.2, C.word0, C.word1, C.wordS, { y: (cy0 + 0.16 + cy1 - wordCap * (1 + (o.dot ? 0.28 : 0) - 0.26)) / 2, z0: z0 + 0.26, track: 0.03, bevel: 0.05, u: -0.06 }));
  // yanlar: solda amblem ve pist adı, sağda kupa adı
  const free = HX - eW - cw - 2.3, mid = cw + 1.55 + free / 2, yc = (y0 + y1) / 2;
  { const fr = Math.min(0.78, H * 0.33), avail = free - fr * 2 - 0.5; let cap = Math.min(1.24, H * 0.5); cap = Math.min(cap, cap * avail / textWidth(name, cap)); const tw = textWidth(name, cap), L = fr * 2 + 0.45 + tw, u0 = -mid - L / 2;
    parts.push(flake3D(fr, 0.09, 0xffffff, 0x9aa5b4, { u: u0 + fr, y: yc, z0: z1 - 0.05 }), text3D(name, cap, 0.12, 0xe9eef5, 0xffffff, C.side, { u: u0 + fr * 2 + 0.45, y: yc - cap / 2, z0: z1 - 0.05, align: 'left' })); }
  { let cap = Math.min(0.84, H * 0.33); cap = Math.min(cap, cap * (free - 0.3) / textWidth('BUZ KAYAĞI', cap)); const w = textWidth('BUZ KAYAĞI', cap), cap2 = cap * 0.94, g = cap * 0.4, hh = cap + g + cap2, w2 = textWidth('KUPASI', cap2);
    parts.push(text3D('BUZ KAYAĞI', cap, 0.1, 0xe9eef5, 0xffffff, C.side, { u: mid - w / 2 - 0.15 + (cap2 + g) * sl, y: yc + hh / 2 - cap, z0: z1 - 0.05, align: 'left' }), text3D('KUPASI', cap2, 0.1, C.acc, C.acc, C.side, { u: mid - w / 2, y: yc - hh / 2, z0: z1 - 0.05, align: 'left' }));
    for (const k of [0.24, 0.58]) { const a = yc - hh / 2 + cap2 * k, u = mid - w / 2 + w2 + 0.3; if (w - w2 > 0.9) parts.push(plate([[u + cap2 * k * sl, a], [mid + w / 2 + cap2 * k * sl, a], [mid + w / 2 + cap2 * (k + 0.15) * sl, a + cap2 * 0.15], [u + cap2 * (k + 0.15) * sl, a + cap2 * 0.15]], z1 - 0.05, 0.05, k < 0.4 ? C.acc : 0xffffff)); } }
  for (const g of parts) for (const ry of o.back ? [Math.PI, 0] : [Math.PI]) kit.add('print', g, null, 0, 0, 0, 0, ry, 0);
  // çerçeve profilleri ve alt ışık şeridi (tacın iki yanında)
  for (const f of o.back ? [-1, 1] : [-1]) {
    for (const y of [y0 - 0.05, y1 + 0.05]) kit.box('alu', HX * 2, 0.12, 0.16, 0, y, f * (z0 + 0.04), 0xc4ccd4);
    for (const e of [-1, 1]) kit.box('glow', HX - cw - 0.7, 0.05, 0.06, e * (HX + cw + 0.3) / 2, y0 - 0.14, f * (z0 + 0.05), C.glow);
  }
  // tacın üstü ve alnın üstü karlı
  kit.snowSlab(cw * 2 - 0.2, z0 * 2 + 0.4, 0.26, -(cy1 - y0 - H / 2) * sl, cy1 + 0.07, 0, 5);
  for (const e of [-1, 1]) kit.snowSlab(HX - cw - 0.8, z0 * 2 + 0.1, 0.24, e * (HX + cw + 0.5) / 2, y1 + 0.1, 0, 9 + e);
}
// tacın arkasını dolduran gövde
const crestCore = (kit, cw, y0, y1, z0, col) => kit.box('paint', cw * 2, y1 - y0 + 0.62, z0 * 2, 0, (y0 + y1) / 2 + 0.05, 0, col);

// ayağı saran çarpma minderi: üst üste iki kat, yuvarlak köşeli, beyaz kuşaklı
function padding(kit, x, y, w, d, c0, c1) {
  const r = 0.22, s = new THREE.Shape(), a = w / 2, b = d / 2;
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  for (const [k, c] of [[0, c0], [1, c1]]) kit.add('print', new THREE.ExtrudeGeometry(s, { depth: 0.86, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2, curveSegments: 3 }), c, x, y + 0.08 + k * 1.01 + 0.86, 0, Math.PI / 2);
  for (const k of [0, 1]) kit.box('print', w + 0.18, 0.09, d + 0.18, x, y + 0.5 + k * 1.01, 0, 0xf2f4f7);
  kit.snowSlab(w + 1.1, d + 1.3, 0.42, x, y - 0.12, 0, x + 3);
}

export function buildGates(g, track, hAt, A, updaters, hi) {
  const S = track.samples, N = track.N, { half } = track, name = (track.map.resort || track.map.name).toLocaleUpperCase('tr');
  const at = (d) => S[Math.max(0, Math.min(N - 1, Math.round(d / 2)))];
  const place = (d) => { // yerel eksen: +x pistin solu, +z ileri; y0 orta zemin
    const s = at(d), yaw = Math.atan2(s.tx, s.tz), y0 = hAt(s.x, s.z);
    return { s, yaw, y0, W: (x, z) => [s.x + s.nx * x + s.tx * z, s.z + s.nz * x + s.tz * z], gy: (x, z) => hAt(s.x + s.nx * x + s.tx * z, s.z + s.nz * x + s.tz * z) - y0 };
  };

  // ---- BAŞLANGIÇ: çift kirişli alüminyum kafes, arada gergin baskılı alın ----
  {
    const p = place(track.startD), kit = new Kit().at(p.s.x, p.y0, p.s.z, p.yaw), X = half + 2.0, T = 0.9, y0 = 7.0, y1 = 9.3, AL = 0xc9d0d7;
    const col = { main: 0x1a66dc, dark: 0x0b338c, acc: 0xffb31a, acc2: 0x0a2a72, frame: 0x0a2358, word0: 0x0b3a9c, word1: 0x1554cc, wordS: 0x071f57, side: 0x8fa3c4, glow: 0xbfe0ff }, wordCap = Math.min(1.42, 1.42 * half * 0.62 / textWidth('BAŞLANGIÇ', 1.42));
    for (const sd of [-1, 1]) {
      const y = p.gy(sd * X, 0); truss(kit, [sd * X, y - 0.3, 0], [sd * X, y1 + 1.0, 0], T, AL, 0.95, 0.055);
      for (const yy of [y0 - 0.2, y1 + 1.0]) kit.box('alu', T + 0.16, 0.14, T + 0.16, sd * X, yy, 0, 0xaeb6bf); // köşe plakaları
      kit.box('paint', 2.7, 0.7, 0.95, sd * (X + 0.1), y + 0.15, -1.35, 0x8d9399).box('paint', 2.7, 0.7, 0.95, sd * (X + 0.1), y + 0.15, 1.35, 0x8d9399); // beton ağırlıklar
      for (const z of [-1, 1]) { kit.bar('alu', [sd * (X + 0.4), 5.6, z * 0.4], [sd * (X + 0.9), y + 0.4, z * 1.5], 0.07, AL); kit.box('paint', 0.1, 0.74, 1.0, sd * (X - 0.5), y + 0.16, z * 1.35, 0xf0a818); }
      padding(kit, sd * X, y, T + 0.62, T + 0.62, 0x1a58c4, 0x1a58c4);
      kit.snowSlab(1.2, 1.2, 0.26, sd * X, y1 + 1.06, 0, 7);
      // asılı hoparlör dizisi
      for (let k = 0; k < 4; k++) kit.box('paint', 0.92, 0.32, 0.6, sd * (X - 1.35), y0 - 0.42 - k * 0.34, -0.1 - k * 0.03, 0x16181c, 0.05 + k * 0.09).box('metal', 0.84, 0.26, 0.02, sd * (X - 1.35), y0 - 0.43 - k * 0.34, -0.42 - k * 0.06, 0x3a3f46, 0.05 + k * 0.09);
    }
    const HX = X - T / 2 - 0.05;
    truss(kit, [-X, y1 + 0.62, 0], [X, y1 + 0.62, 0], 0.7, AL, 0.9, 0.045); truss(kit, [-X, y0 + 0.12, 0], [X, y0 + 0.12, 0], 0.4, AL, 0.9, 0.035);
    kit.box('paint', HX * 2, y1 - y0 - 0.1, 0.3, 0, (y0 + y1) / 2, 0, 0x14171c); crestCore(kit, textWidth('BAŞLANGIÇ', wordCap, 0.03) / 2 + 0.7, y0, y1, 0.3, 0x14171c);
    sign(kit, { HX, y0, y1, z0: 0.38, K: col, word: 'BAŞLANGIÇ', wordCap, name, back: hi });
    for (let k = -2; k <= 2; k++) if (k) { const x = k * HX * 0.36; kit.cyl('paint', 0.17, 0.2, 0.4, 10, x, y0 - 0.4, -0.35, 0x14161a, 0.6).cyl('glow', 0.15, 0.15, 0.03, 12, x, y0 - 0.57, -0.47, 0xfff1d0, 0.6); } // sahne ışıkları
    for (const m of kit.build(A, 'baslangicKapi')) g.add(m);
    lineOnSnow(g, track, hAt, A, track.startD, 0.9, (c, w, h) => { c.fillStyle = '#c91f2b'; c.fillRect(0, 0, w, h); }, 'baslangicCizgi');
    startHut(g, track, place(track.startD - 5), A, track.map.liftSide || 1);
  }

  // ---- BİTİŞ: baskılı levha kaplı iki kule, arada derin alın ve kabartma BİTİŞ ----
  {
    const p = place(track.finishD), X = half + 2.45, kit = new Kit().at(p.s.x, p.y0, p.s.z, p.yaw), y0 = 7.4, y1 = 10.0, top = y1 + 0.95, TD = 1.5, HX = X - 1.0;
    const col = { main: 0xdc1a26, dark: 0x8d0c16, acc: 0xffc02e, acc2: 0xffffff, frame: 0x15181d, word0: 0xb30f1a, word1: 0xe21c28, wordS: 0x5c070d, side: 0xc79a9e, glow: 0xfff0d8 }, wordCap = 1.72;
    for (const sd of [-1, 1]) {
      const y = p.gy(sd * X, 0), xi = -sd; // xi: iç yön
      // kule: içi düz, dışı aşağı doğru genişleyen gövde
      const body = [[-1.0, y - 0.5], [1.55, y - 0.5], [1.0, top], [-1.0, top]].map(([u, yy]) => [u * sd, yy]); if (sd < 0) body.reverse();
      kit.add('print', plate(body, -TD / 2, TD, 0xccd4df, 0xfafbfd, 0x23272e), null, sd * X, 0, 0);
      for (const ry of [Math.PI, 0]) {
        const m = ry ? -1 : 1, F = (poly, z, d, ...c) => { const q2 = poly.map(([u, yy]) => [u * m * sd, yy]); if (m * sd < 0) q2.reverse(); kit.add('print', plate(q2, TD / 2 + z, d, ...c), null, sd * X, 0, 0, 0, ry, 0); };
        const out = (yy) => 1.55 - 0.55 * (yy - y + 0.5) / (top - y + 0.5) - 0.02;
        const h = (y0 - 0.15 - y - 2.1) / 5.4, Y = (v) => y + 2.1 + v * h, band = (a, b, a1, b1, ...c) => F([[-1, Y(a)], [out(Y(b)), Y(b)], [out(Y(b1)), Y(b1)], [-1, Y(a1)]], 0, 0.05, ...c); // zemin yüksekse desen kısalır
        band(0, 0, 1.6, 2.9, col.dark, col.main); band(1.8, 3.1, 2.04, 3.34, 0x15181d); band(2.18, 3.48, 2.28, 3.58, col.acc);
        F([[-1, y0 - 0.15], [out(y0 - 0.15), y0 - 0.15], [out(top), top], [-1, top]], 0, 0.05, 0x15181d, 0x2a2f37); // üst koyu blok
        kit.add('print', flake3D(0.74, 0.08, 0xffffff, 0x9aa5b4, { u: 0.04 * m * sd, y: (y0 - 0.15 + top) / 2, z0: TD / 2 + 0.04 }), null, sd * X, 0, 0, 0, ry, 0);
        kit.box('alu', 0.12, top - y + 0.4, 0.12, sd * (X - 1.0), (top + y - 0.4) / 2, m * (TD / 2 + 0.02), 0xc4ccd4);
      }
      kit.box('glow', 0.05, y0 - y - 2.6, 0.07, sd * (X - 1.03), (y0 + y + 2.2) / 2, 0, col.glow); // iç yüzde dikey ışık
      // alınla kule arasında köşe takviyesi
      const gus = [[0, y0 - 0.1], [0, y0 - 1.7], [1.7, y0 - 0.1]].map(([u, yy]) => [u * xi, yy]); if (xi > 0) gus.reverse(); if (sd > 0) gus.reverse(); if (sd > 0) gus.reverse();
      kit.add('print', plate(gus, -0.45, 0.9, 0x15181d, 0x2a2f37, 0x0e1014), null, sd * (X - 1.0), 0, 0);
      kit.box('alu', 2.2, 0.14, TD + 0.16, sd * X, top + 0.05, 0, 0xaeb6bf).snowSlab(2.2, TD + 0.1, 0.36, sd * X, top + 0.11, 0, 17 + sd);
      padding(kit, sd * (X + 0.2), y, 2.75, TD + 0.5, 0xd01b26, 0xd01b26);
      kit.cyl('paint', 0.05, 0.05, 0.7, 6, sd * X, top + 0.5, 0, 0x2a2f37).cyl('glow', 0.13, 0.13, 0.24, 10, sd * X, top + 0.92, 0, 0xff5a3a);
    }
    kit.box('paint', HX * 2, y1 - y0, 0.9, 0, (y0 + y1) / 2, 0, 0x171a1f).box('paint', HX * 2, 0.16, 1.0, 0, y1 + 0.16, 0, 0x22262d); crestCore(kit, textWidth('BİTİŞ', wordCap, 0.03) / 2 + 0.7, y0, y1, 0.42, 0x14171c);
    sign(kit, { HX, y0, y1, z0: 0.46, K: col, word: 'BİTİŞ', wordCap, name, checks: true, dot: true, back: hi });
    for (let x = -Math.floor(HX / 3) * 3; x <= HX - 1; x += 3) kit.cyl('metal', 0.24, 0.24, 0.05, 14, x, y0 - 0.02, 0, 0x5a616a).cyl('glow', 0.17, 0.17, 0.04, 12, x, y0 - 0.04, 0, 0xfff3dc); // alttan aydınlatma
    for (const m of kit.build(A, 'bitisKapi')) g.add(m);
    lineOnSnow(g, track, hAt, A, track.finishD, 2.6, (c, w, h) => { const n = 4, sz = h / n; for (let i = 0; i * sz < w; i++) for (let j = 0; j < n; j++) { c.fillStyle = (i + j) % 2 ? '#15171b' : '#f3f5f8'; c.fillRect(i * sz, j * sz, sz, sz); } }, 'bitisCizgi');
    finishFlags(g, track, hAt, at, hi);
    return { clock: ledClock(g, place(track.finishD - 15.5), track, A, updaters), celebrate: hi ? confetti(g, p, X, updaters) : confetti(g, p, X, updaters, 0.4) };
  }
}

function startHut(g, track, p, A, sd) { // çıkış kulübesi: üstü karlı küçük ahşap kabin, önü açık, içinde bank ve duvarda kayaklar
  const x = sd * (track.half + 5.2), [wx, wz] = p.W(x, 0), y = p.y0 + Math.max(p.gy(x - 1.6, 0), p.gy(x + 1.6, 0), p.gy(x, 1.8)) - 0.1, kit = new Kit().at(wx, y, wz, p.yaw - Math.sign(x) * Math.PI / 2), D = 0x5a4130, T = 0xd9ba95;
  kit.box('stone', 4.6, 4, 3.4, 0, -1.85, 0, 0xc6c9cc).box('wood', 4.4, 0.14, 3.2, 0, 0.2, 0, 0xa58c72);
  kit.box('wood', 4.4, 2.6, 0.12, 0, 1.55, -1.54, T).box('wood', 0.12, 2.6, 3.1, -2.14, 1.55, 0, T).box('wood', 0.12, 2.6, 3.1, 2.14, 1.55, 0, T).box('wood', 1.1, 2.6, 0.12, -1.6, 1.55, 1.5, T).box('wood', 1.1, 2.6, 0.12, 1.6, 1.55, 1.5, T).box('wood', 2.2, 0.5, 0.12, 0, 2.6, 1.5, T);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box('wood', 0.2, 2.75, 0.2, sx * 2.16, 1.55, sz * 1.54, D);
  for (const s of [-1, 1]) kit.box('wood', 0.16, 2.1, 0.18, s * 1.06, 1.25, 1.52, D);
  kit.box('wood', 5.3, 0.14, 4.5, 0, 3.05, 0.15, D, 0.12).snowSlab(5.4, 4.6, 0.6, 0, 3.12, 0.15, 13, 0.12);
  for (let i = 0; i < 11; i++) { const L = 0.18 + 0.45 * vnoise(i * 2.3, 5); kit.add('ice', new THREE.ConeGeometry(0.03 + L * 0.05, L, 5, 1, true), 0xdff0ff, -2.4 + i * 0.48, 2.74 - L / 2, 2.38, Math.PI); }
  kit.box('glow', 0.9, 0.34, 0.05, 0, 2.62, 1.58, 0xffcf8a).box('wood', 2.6, 0.1, 0.45, 0, 0.72, -1.2, 0xb98d62).box('glow', 0.18, 0.18, 0.18, 0, 2.65, 0, 0xffd79a);
  [0xd22a2a, 0x2456c4, 0xe8b020, 0x1c8a6a].forEach((c, i) => { for (const k of [0, 0.12]) kit.box('paint', 0.09, 1.75, 0.03, 2.25, 1.15, -1.0 + i * 0.5 + k, c, 0, Math.PI / 2, 0.1); });
  for (const m of kit.build(A, 'cikisKulubesi')) g.add(m);
}

// bitiş düzlüğünde yüksek direkli bayraklar
function finishFlags(g, track, hAt, at, hi) {
  const pole = new THREE.CylinderGeometry(0.045, 0.065, 7.4, 7).translate(0, 3.6, 0), cloth = new THREE.PlaneGeometry(2.1, 1.35, 10, 4).translate(1.1, 6.45, 0), ball = new THREE.IcosahedronGeometry(0.1, 1).translate(0, 7.35, 0), base = new THREE.CylinderGeometry(0.35, 0.5, 0.35, 8).translate(0, 0.05, 0);
  const geo = paintedMerge([[pole, 0xe4e7ea], [ball, 0xf2c335], [base, 0xf4f8ff], [cloth, 0xffffff, (x) => x * 0.55]]), c = geo.attributes.color, w = geo.attributes.aW, T = new Float32Array(c.count); for (let i = 0; i < c.count; i++) T[i] = w.getX(i) > 0 || (c.getX(i) === 1 && c.getY(i) === 1) ? 1 : 0;
  const L = []; for (let d = track.finishD - 48; d < track.finishD - 3; d += 9) for (const sd of [-1, 1]) L.push([d, sd]);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }); if (hi) clothMaterial(mat, 0.26, 5);
  const byCol = [[0xd8202c, 0], [0xf5f6f8, 1], [0x1e5fd0, 2]];
  for (const [col, k] of byCol) {
    const list = L.filter((_, i) => (Math.floor(i / 2) + (i % 2)) % 3 === k); if (!list.length) continue;
    const gg = geo.clone(), cc = gg.attributes.color, cl = new THREE.Color(col); for (let i = 0; i < cc.count; i++) if (T[i]) cc.setXYZ(i, cl.r, cl.g, cl.b);
    const im = new THREE.InstancedMesh(gg, mat, list.length);
    list.forEach(([d, sd], i) => { const s = at(d), lat = sd * (track.half + 1.5), x = s.x + s.nx * lat, z = s.z + s.nz * lat; q.setFromAxisAngle(UP, Math.atan2(s.tx, s.tz) + 0.35); im.setMatrixAt(i, m4.compose(V.set(x, hAt(x, z) - 0.15, z), q, S1)); });
    im.castShadow = true; im.name = 'bitisBayrak'; im.computeBoundingSphere(); im.boundingSphere.radius += 2; g.add(im);
  }
}

// ışıklı süre ekranı: yarış süresini gösterir (yalnız yakındayken, saniyede 10 kez çizilir)
function ledClock(g, p, track, A, updaters) {
  const sd = -(track.map.liftSide || 1), x = sd * (track.half + 3.4), [wx, wz] = p.W(x, 0), gy = p.gy(x, 0), Y = Math.max(gy, -1) + 5.1, yaw = p.yaw + Math.PI - sd * 0.32, kit = new Kit().at(wx, p.y0, wz, yaw), w = 5.0, h = 1.7;
  kit.box('paint', w + 0.24, h + 0.24, 0.34, 0, Y, -0.2, 0x16181d).snowSlab(w + 0.2, 0.4, 0.2, 0, Y + h / 2 + 0.11, -0.2, 5);
  for (const s of [-1, 1]) { truss(kit, [s * 1.9, gy - 1.5, -0.45], [s * 1.9, Y + h / 2, -0.45], 0.3, 0xa9b2bb, 0.6); kit.bar('metal', [s * 1.9, Y - 0.6, -0.6], [s * 1.9, gy - 0.2, -2.6], 0.06, 0xa9b2bb); }
  for (const m of kit.build(A, 'sureEkrani')) g.add(m);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 174; const c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  const grid = document.createElement('canvas'); grid.width = 512; grid.height = 174; { const k = grid.getContext('2d'); k.fillStyle = 'rgba(0,0,0,.42)'; for (let i = 0; i < 512; i += 5) k.fillRect(i, 0, 1.4, 174); for (let i = 0; i < 174; i += 5) k.fillRect(0, i, 512, 1.4); } // LED noktaları
  let last = ''; const st = { ms: 0 };
  const draw = (txt) => { last = txt; c.fillStyle = '#06080b'; c.fillRect(0, 0, 512, 174); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffb020'; c.font = '900 118px ui-monospace, Menlo, Consolas, monospace'; c.fillText(txt, 256, 104); c.fillStyle = '#59d0ff'; drawText(c, 'SÜRE', 256, 32, 18, 'center', 0.15); c.drawImage(grid, 0, 0); t.needsUpdate = true; };
  draw('0:00.0');
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(wx, p.y0 + Y, wz); m.rotation.y = yaw; m.name = 'sureEkrani'; g.add(m);
  updaters.push((dt, time, cam) => { if (!cam || (cam.x - wx) ** 2 + (cam.z - wz) ** 2 > 150 * 150) return; const ds = Math.floor(st.ms / 100), txt = `${Math.floor(ds / 600)}:${String(Math.floor(ds / 10) % 60).padStart(2, '0')}.${ds % 10}`; if (txt !== last) draw(txt); });
  return st;
}

// bitişte iki yandan fırlayan kâğıt konfeti: hareket gölgelendiricide, bitince hiç çizilmez
function confetti(g, p, X, updaters, k = 1) {
  const n = Math.round(560 * k), geo = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4), C = new Float32Array(n * 3), cs = [0xe8262b, 0xf6c21c, 0x1f7be0, 0xf5f6f8, 0x18a85c, 0xff7a1a].map((c) => new THREE.Color(c));
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < n; i++) { a.set([Math.random(), Math.random(), Math.random(), i % 2 ? 1 : -1], i * 4); cs[i % 6].toArray(C, i * 3); }
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); geo.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3));
  const mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uX: { value: X } }, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aS; attribute vec3 aC; uniform float uT, uX; varying vec3 vC; varying float vL;
      void main(){ float t = max(0.0, uT - aS.y * 0.5), dr = (1.0 - exp(-1.6 * t)) / 1.6; float sp = 10.0 + aS.x * 24.0;
        vec3 c = vec3(aS.w * (uX - 0.6), 1.2, 0.0); vec3 v = vec3(-aS.w * (0.45 + aS.z * 0.5), 0.95 + aS.y * 0.4, (aS.z - 0.5) * 0.9 + 0.35) * sp; c += v * dr; c.y -= 1.9 * (t - dr) ; c.x += sin(t * 3.0 + aS.x * 20.0) * 0.35;
        float a1 = t * (5.0 + aS.x * 7.0) + aS.y * 6.0, a2 = t * (3.0 + aS.z * 6.0); vec3 q = position * vec3(0.22, 0.13, 1.0); q.yz = mat2(cos(a1), sin(a1), -sin(a1), cos(a1)) * q.yz; q.xz = mat2(cos(a2), sin(a2), -sin(a2), cos(a2)) * q.xz;
        vC = aC; vL = 0.62 + 0.45 * abs(cos(a1)); gl_Position = projectionMatrix * modelViewMatrix * vec4(c + q * step(0.001, t), 1.0); }`,
    fragmentShader: 'varying vec3 vC; varying float vL; void main(){ gl_FragColor = vec4(vC * vL, 1.0);\n #include <colorspace_fragment>\n }' });
  const m = new THREE.Mesh(geo, mat); m.position.set(p.s.x, p.y0, p.s.z); m.rotation.y = p.yaw; m.frustumCulled = false; m.visible = false; m.name = 'konfeti'; g.add(m);
  updaters.push((dt) => { if (!m.visible) return; mat.uniforms.uT.value += dt; if (mat.uniforms.uT.value > 7) m.visible = false; });
  return () => { mat.uniforms.uT.value = 0; m.visible = true; };
}

// ---------------- reklam panoları ----------------
// Çit filesinin önünde, alüminyum çerçeveye gerilmiş vinil: hafif bombeli ve kırışık, köşelerinde bağlama halkası, üstünde kar. İsimler oyuna özel, gerçek marka değil.
export function buildBoards(g, track, hAt, A) {
  const name = (track.map.resort || track.map.name).toLocaleUpperCase('tr'), { half } = track, S = track.samples;
  const at = (d) => { const u = Math.max(0, Math.min(track.N - 1.001, d / 2)), i = Math.floor(u), f = u - i, a = S[i], b = S[i + 1], o = {}; for (const k of ['x', 'z', 'nx', 'nz', 'tx', 'tz']) o[k] = a[k] + (b[k] - a[k]) * f; return o; };
  const B = [[name, '#c81f2b', '#8f1019', 'peaks'], ['BUZ KAYAĞI KUPASI', '#123a8c', '#0a2459', 'flake'], ['TOZKAR KAYAK', '#f2f4f6', '#d8dde2', 'peaks', '#14171c', '#e2541b'], ['KAR TANESİ KAFE', '#0e6d64', '#08433d', 'flake'], ['DAĞ KURTARMA 112', '#ef8a12', '#c9650a', 'cross'], ['BEYAZ ÇİZGİ KAYAK OKULU', '#23272e', '#0f1115', 'stripe', '#ffffff', '#3fb4ff']];
  const n = B.length, map = canvas(lowMem() ? 512 : 1024, (lowMem() ? 128 : 256) * n, (c, W, H) => {
    const k = W / 1024; c.scale(k, k);
    B.forEach(([t, c1, c2, art, ink = '#fff', ac = 'rgba(255,255,255,.9)'], i) => {
      c.save(); c.translate(0, i * 256); c.beginPath(); c.rect(0, 0, 1024, 256); c.clip();
      const gr = c.createLinearGradient(0, 0, 1024, 256); gr.addColorStop(0, c1); gr.addColorStop(1, c2); c.fillStyle = gr; c.fillRect(0, 0, 1024, 256);
      c.fillStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.moveTo(620, 0); c.lineTo(820, 0); c.lineTo(660, 256); c.lineTo(460, 256); c.fill();
      if (art === 'peaks') peaks(c, 34, 200, 210, 140, ac, ink === '#fff' ? c2 : '#fff'); else if (art === 'flake') flake(c, 138, 128, 82, ac);
      else if (art === 'cross') { c.fillStyle = '#fff'; c.beginPath(); c.arc(138, 128, 84, 0, 7); c.fill(); c.fillStyle = '#c8201f'; c.fillRect(114, 72, 48, 112); c.fillRect(82, 104, 112, 48); }
      else { c.strokeStyle = ac; c.lineWidth = 22; for (const o of [0, 44, 88]) { c.beginPath(); c.moveTo(46 + o, 206); c.quadraticCurveTo(80 + o, 120, 140 + o, 50); c.stroke(); } }
      c.fillStyle = ink;
      const parts = t.length > 14 && t.includes(' ') ? (() => { const w = t.split(' '), h = Math.ceil(w.length / 2); return [w.slice(0, h).join(' '), w.slice(h).join(' ')]; })() : [t];
      const cap = Math.min(parts.length > 1 ? 74 : 92, ...parts.map((s) => 690 / textWidth(s, 1)));
      parts.forEach((s, j) => drawText(c, s, 284, parts.length > 1 ? 114 + j * 98 : 128 + cap / 2, cap));
      c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, 0, 1024, 5); c.fillRect(0, 251, 1024, 5);
      c.fillStyle = 'rgba(225,228,232,.95)'; for (let x = 18; x < 1024; x += 141) for (const y of [15, 241]) { c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); }
      c.restore();
    });
  });
  const vinyl = new THREE.MeshStandardMaterial({ map, roughness: 0.38, side: THREE.DoubleSide }), W = 4.1, HH = 1.0, NX = 14, NY = 4, tilt = -0.12;
  const spots = []; for (const [d0, d1] of [[track.finishD - 118, track.finishD - 4], [track.startD + 6, track.startD + 62]]) for (const sd of [-1, 1]) { 
    // aralık çit boyunca ölçülür: virajın iç yanında panolar üst üste binmez
    let k = sd > 0 ? 0 : 3, yol = 9, px = null, pz = 0;
    for (let d = d0; d < d1; d += 0.25) { const s = at(d), x = s.x + s.nx * sd * (half + 0.2), z = s.z + s.nz * sd * (half + 0.2); if (px !== null) yol += Math.hypot(x - px, z - pz); px = x; pz = z; if (yol >= 4.7) { spots.push([d, sd, k++ % n]); yol = 0; } }
  }
  // uzun pano dizisi 40 m'lik parçalar hâlinde tek ağ
  const groups = new Map(); spots.forEach((p) => { const k = Math.floor(p[0] / 40) + ':' + p[1]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
  for (const list of groups.values()) {
    const P = [], U = [], I = [], kit = new Kit();
    for (const [d, sd, art] of list) {
      const s = at(d), lat = sd * (half + 0.2), X = s.x + s.nx * lat, Z = s.z + s.nz * lat, yaw = Math.atan2(s.tx, s.tz) - sd * Math.PI / 2, cx = Math.cos(yaw), sx = Math.sin(yaw);
      const wp = (lx, ly, lz) => { const x = X + cx * lx + sx * lz, z = Z - sx * lx + cx * lz; return [x, hAt(X + cx * lx, Z - sx * lx) + ly, z]; }; // pano zeminin eğimini izler
      const o = P.length / 3, ph = d * 1.7;
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
        const u = i / NX, v = j / NY, e = Math.sin(Math.PI * u) * Math.sin(Math.PI * v), wr = 0.05 * e + 0.018 * Math.sin(u * 23 + v * 9 + ph) * (0.35 + Math.abs(v - 0.5)) + 0.02 * (vnoise(u * 7 + ph, v * 4) - 0.5);
        P.push(...wp((u - 0.5) * W, 0.22 + v * HH, tilt * v + wr)); U.push(u, 1 - (art + 1 - v) / n);
      }
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = o + j * (NX + 1) + i, b = a + NX + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
      const C = 0xc3cad1, hw = W / 2 + 0.05, tz = tilt - 0.02, y1 = 0.22 + HH + 0.04;
      for (const e of [-1, 0, 1]) { kit.bar('metal', wp(e * hw, -0.15, 0), wp(e * hw, y1, tz), 0.05, C); if (e) kit.bar('metal', wp(e * hw, y1 - 0.15, tz), wp(e * hw, 0, -0.62), 0.035, C); }
      kit.bar('metal', wp(-hw, y1, tz), wp(hw, y1, tz), 0.05, C).bar('metal', wp(-hw, 0.18, -0.02), wp(hw, 0.18, -0.02), 0.045, C);
      const a = wp(-hw, y1, tz), b = wp(hw, y1, tz), g1 = new THREE.CapsuleGeometry(0.075, W * 0.94, 2, 6); // çerçevenin üstünde ince kar
      g1.scale(1.25, 1, 0.9); g1.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize())); kit.add('snow', g1, 0xf6f9ff, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.06, (a[2] + b[2]) / 2);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, vinyl); m.castShadow = m.receiveShadow = true; m.name = 'reklamPano'; g.add(m);
    for (const f of kit.build(A, 'panoCerceve', false)) g.add(f);
  }
}
