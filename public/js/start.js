// Başlangıç: kayak krostaki gibi yan yana kulvarlar, her kulvarın önünde "başla" ile öne devrilen kapak,
// üstte karlı bir çatı ve baskılı alın. Yalnız görüntü: kayakçıların yeri tracks.js'teki START'tan gelir.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, kitMaterials } from './kit.js';
import { flake3D, plate, text3D, textWidth } from './lettering.js';
import { crestCore, padding, placer, sign } from './gates.js';
import { canvas } from './gear.js';
import { START, vnoise } from './tracks.js';

const COL = { main: 0x1a66dc, dark: 0x0b338c, acc: 0xffb31a, acc2: 0x0a2a72, frame: 0x0a2358, word0: 0x0b3a9c, word1: 0x1554cc, wordS: 0x071f57, side: 0x8fa3c4, glow: 0xbfe0ff };
const WHITE = [0xd3dbe6, 0xffffff, 0x9aa5b4], ALU = 0xc4ccd4, SL = 0.21; // SL: yazıyla aynı eğim
const GATE_W = 2.0, GATE_H = 0.8, ZG = 2.15; // kapak ölçüsü ve kayakçının ne kadar önünde durduğu
const Z0 = -2.5, Z1 = 2.95; // yapının arka ve ön ucu
export const START_X = START.lane * START.lanes / 2 + 0.35; // yan duvarın ortası
const slant = (u0, u1, y0, y1) => [[u0 + y0 * SL, y0], [u1 + y0 * SL, y0], [u1 + y1 * SL, y1], [u0 + y1 * SL, y1]];

export function buildStart(g, track, hAt, A, updaters, hi) {
  const { half } = track, name = (track.map.resort || track.map.name).toLocaleUpperCase('tr'), place = placer(track, hAt), p = place(track.startD - START.back);
  const kit = new Kit().at(p.s.x, p.y0, p.s.z, p.yaw), L = START.lane, X = START_X, back = (geo, x, y, z) => kit.add('print', geo, null, x, y, z, 0, Math.PI, 0);
  let top = -1e9; for (let x = -X; x <= X; x += 0.8) top = Math.max(top, p.gy(x, ZG)); // alın, zeminin en yüksek yerine göre
  const y0 = top + 4.75, y1 = y0 + 1.6; // oyuncunun kamerasında alın geri sayımın üstüne binmeyecek kadar yüksek

  // ---- kulvar araları: baskılı ayırma levhası, tutamaklı iki dikme ----
  for (let k = 0; k <= START.lanes; k++) {
    const x = (k - START.lanes / 2) * L, y = p.gy(x, ZG), e = k === 0 ? 1 : k === START.lanes ? -1 : 0, w = (L - GATE_W) / 2 - 0.06, u0 = e > 0 ? 0 : -w, u1 = e < 0 ? 0 : w;
    const poly = [[u0, y - 0.35], [u1, y - 0.35], [u1, y + 1.12], [u0, y + 1.12]], mid = (u0 + u1) / 2;
    kit.add('print', plate(poly, -0.05, 0.1, ...WHITE), null, x, 0, ZG);
    if (!e) for (const ry of hi ? [Math.PI, 0] : [Math.PI]) {
      kit.add('print', plate([[-w, y + 0.02], [w, y + 0.02], [w, y + 0.2], [-w, y + 0.2]], 0.05, 0.015, COL.dark, COL.main), null, x, 0, ZG, 0, ry, 0);
      kit.add('print', flake3D(0.33, 0.03, COL.main, COL.dark, { y: y + 0.66, z0: 0.05 }), null, x, 0, ZG, 0, ry, 0);
    }
    kit.box('alu', u1 - u0 + 0.08, 0.07, 0.15, x + mid, y + 1.14, ZG, ALU).snowSlab(u1 - u0 + 0.5, 0.75, 0.26, x + mid, y - 0.06, ZG + 0.02, k * 3 + 1);
    for (const s of [-1, 1]) if (s !== -e) { // dikme ve kayakçının tuttuğu kırmızı kol
      const px = x + s * w;
      kit.cyl('alu', 0.055, 0.055, 1.9, 10, px, y + 0.6, ZG, ALU).cyl('print', 0.065, 0.065, 0.05, 10, px, y + 1.57, ZG, 0x14171c);
      kit.bar('alu', [px, y + 1.42, ZG], [px, y + 1.42 + 0.1, ZG - 0.5], 0.055, ALU).bar('alu', [px, y + 0.86, ZG], [px, y + 0.86 + 0.14, ZG - 0.5], 0.055, ALU);
      kit.cyl('print', 0.052, 0.052, 0.66, 9, px, y + 1.26, ZG - 0.5, 0xd8202c).cyl('print', 0.062, 0.062, 0.05, 9, px, y + 1.6, ZG - 0.5, 0x14171c);
    }
  }

  // ---- yan duvarlar: iki yüzü baskılı, önü minderli; altı yamacı izler ----
  for (const sd of [-1, 1]) {
    const x = sd * X, G = (z) => p.gy(x, z), yf = G(Z1), yb = G(Z0), n = 5, T = 0.44;
    for (const f of [-1, 1]) { // f: duvarın baktığı yan; levha düzleminde u = -f·z
      const P = (a, b, c, d) => { const q = [[a, 0], [b, 0], [b, 1], [a, 1]].map(([z, t]) => [-f * z, t ? d(z) : c(z)]); return f > 0 ? q.reverse() : q; }, put = (geo) => kit.add('print', geo, null, x, 0, 0, 0, f * Math.PI / 2, 0);
      const yt = () => y1 + 0.02, base = (z) => G(z) - 0.3;
      for (let i = 0; i < n; i++) { const a = Z0 + (Z1 - Z0) * i / n, b = Z0 + (Z1 - Z0) * (i + 1) / n; put(plate(P(a + 0.008, b - 0.008, base, yt), T / 2 - 0.05, 0.05, COL.dark, COL.main, 0x14171c)); }
      const m = (yf + yb) / 2;
      for (const [o, w, c] of [[-1.5, 0.42, 0xffffff], [-0.88, 0.14, COL.acc]]) put(plate(slant(o, o + w, m + 0.9, y1 - 0.02), T / 2, 0.02, c));
      if (f === sd) put(flake3D(0.86, 0.05, 0xffffff, 0x9aa5b4, { u: 0.95, y: m + 3.0, z0: T / 2 })); // amblem yalnız dış yüzde: kenar kulvardaki oyuncunun yanı sade kalır
    }
    kit.box('print', T - 0.02, y1 - yf + 0.5, 0.1, x, (y1 + yf - 0.5) / 2, Z1, 0xf2f4f7).box('print', T - 0.02, y1 - yb + 0.5, 0.1, x, (y1 + yb - 0.5) / 2, Z0, 0xf2f4f7);
    for (const z of [Z0, Z1]) kit.box('alu', T + 0.1, y1 - G(z) + 0.6, 0.08, x, (y1 + G(z) - 0.4) / 2, z + Math.sign(z) * 0.06, ALU);
    padding(kit, x, yf, 1.0, 0.55, 0x1a58c4, 0x1a58c4, Z1 + 0.1);
  }

  // ---- alın: yokuş aşağı BAŞLANGIÇ yazısı, kayakçı tarafında kulvar numaraları ----
  const HX = X + 0.24, zc = Z1 - 0.4, cap = 1.0;
  kit.box('paint', HX * 2, y1 - y0, 0.56, 0, (y0 + y1) / 2, zc, 0x14171c).box('paint', HX * 2 + 0.06, 0.12, 0.7, 0, y1 + 0.05, zc, 0x22262d);
  for (let i = 0; i < START.lanes; i++) { // 1 numara soldadır
    const x = (START.lanes / 2 - 0.5 - i) * L, zb = zc - 0.28;
    back(plate([[-L / 2 + 0.012, y0], [L / 2 - 0.012, y0], [L / 2 - 0.012, y1], [-L / 2 + 0.012, y1]], 0, 0.05, COL.dark, COL.main, 0x14171c), x, 0, zb);
    back(plate(slant(-0.62, 0.62, 0, 0.86), 0.05, 0.06, ...WHITE), x, y0 + 0.05, zb);
    back(text3D(String(i + 1), 0.6, 0.05, COL.word0, COL.word1, COL.wordS, { y: 0.13, z0: 0.11, u: -0.02 }), x, y0 + 0.05, zb);
    kit.box('glow', L - 0.7, 0.05, 0.07, x, y0 - 0.04, zb + 0.02, COL.glow);
  }
  { const [fx, fz] = p.W(0, zc), k2 = new Kit().at(fx, p.y0, fz, p.yaw + Math.PI); crestCore(k2, textWidth('BAŞLANGIÇ', cap, 0.03) / 2 + 0.7, y0, y1, 0.2, 0x14171c);
    sign(k2, { HX, y0, y1, z0: 0.3, K: COL, word: 'BAŞLANGIÇ', wordCap: cap, name, back: false }); for (const [k, v] of Object.entries(k2.parts)) (kit.parts[k] ||= []).push(...v); }

  // ---- çatı: alından arka kirişe inen gergin beyaz örtü, alüminyum kaburgalar ----
  const yr = y1 - 0.25, zr = Z0 + 0.1;
  kit.box('print', HX * 2, 0.62, 0.2, 0, yr + 0.02, zr, COL.main).box('alu', HX * 2, 0.09, 0.28, 0, yr - 0.3, zr, ALU).box('alu', HX * 2, 0.07, 0.28, 0, yr + 0.34, zr, ALU);
  for (let k = 0; k <= START.lanes; k++) kit.bar('alu', [(k - START.lanes / 2) * L, y1 - 0.12, zc - 0.2], [(k - START.lanes / 2) * L, yr - 0.02, zr], 0.11, ALU);
  const roof = new Kit().at(p.s.x, p.y0, p.s.z, p.yaw), sheet = (lift, wob) => {
    const NX = START.lanes * 4, NZ = 4, P = [], I = [];
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const u = i / NX, v = j / NZ, x = (u - 0.5) * (HX * 2 + 0.3), z = zr + (zc - 0.1 - zr) * v, edge = Math.min(1, Math.min(u, 1 - u) * NX * 0.7, Math.min(v, 1 - v) * NZ + 0.15); P.push(x, yr + (y1 - yr) * v + 0.06 + 0.2 * Math.abs(Math.sin(u * Math.PI * START.lanes)) + edge * (lift + wob * vnoise(x * 0.7 + 3, z * 0.9)), z); }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setIndex(I); o.computeVertexNormals(); return o;
  };
  roof.add('paint', sheet(0, 0), 0xf4f7fb).add('snow', sheet(0.1, 0.34), 0xf6f9ff);
  for (const m of kit.build(A, 'baslangicKapi')) g.add(m);
  for (const m of roof.build(A, 'baslangicCati', false)) g.add(m); // gölge düşürmez: örtü ışığı geçirir, kayakçılar karanlıkta kalmaz

  sideBoards(g, p, A, half, name, hi);
  laneLines(g, p, hAt);
  startHut(g, track, place(track.startD - 5), A, track.map.liftSide || 1);
  return { open: gates(g, p, A, updaters, hi) };
}

// öne devrilen kapaklar: üstünde kulvar numarası; yalnız açılırken hareket eder
function gates(g, p, A, updaters, hi) {
  const w = GATE_W / 2, h = GATE_H, c = 0.1, cp = 1.14 / textWidth('BUZ KAYAĞI', 1), L = [];
  const body = plate([[-w + c, 0.02], [w - c, 0.02], [w, 0.02 + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, 0.02 + c]], -0.035, 0.07, COL.dark, COL.main, 0x14171c);
  const art = [plate([[-w + 0.04, 0.09], [w - 0.04, 0.09], [w - 0.04, 0.16], [-w + 0.04, 0.16]], 0.035, 0.012, COL.acc), plate(slant(-w + 0.02, -w + 0.5, 0.21, h - 0.05), 0.035, 0.02, ...WHITE), text3D('BUZ KAYAĞI', cp, 0.03, 0xe9eef5, 0xffffff, COL.side, { u: -w + 0.72, y: 0.48 - cp / 2, z0: 0.035, align: 'left', bevel: 0.01 })];
  for (let i = 0; i < START.lanes; i++) { // 1 numara soldadır
    const no = text3D(String(i + 1), 0.4, 0.03, COL.word0, COL.word1, COL.wordS, { u: -w + 0.35, y: 0.28, z0: 0.055, bevel: 0.01 }), parts = [body];
    for (const f of [...art, no]) { parts.push(f.clone().rotateY(Math.PI)); if (hi) parts.push(f); }
    const m = new THREE.Mesh(mergeGeometries(parts.map((o) => { const q = o.index ? o.toNonIndexed() : o.clone(); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(k)) q.deleteAttribute(k); return q; })), kitMaterials(A).print);
    const x = (START.lanes / 2 - 0.5 - i) * START.lane, [wx, wz] = p.W(x, ZG), e = 0.9, y = p.gy(x, ZG);
    m.position.set(wx, p.y0 + y + 0.03, wz); m.rotation.set(0, p.yaw, Math.atan((p.gy(x + e, ZG) - p.gy(x - e, ZG)) / (2 * e)), 'YZX'); // yan eğime oturur, menteşe ekseninde döner
    m.userData.end = Math.PI / 2 + Math.atan(y - p.gy(x, ZG + 1)); m.name = 'baslangicKapak'; m.castShadow = m.receiveShadow = true; g.add(m); L.push(m);
  }
  let t = -1; const put = (k) => { for (const m of L) m.rotation.x = m.userData.end * k; };
  updaters.push((dt) => {
    if (t < 0) return; t += dt;
    const a = 0.17, b = t - a; // yayla hızlanarak devrilir, kara çarpınca iki kez hafifçe seker
    put(b < 0 ? (t / a) ** 2 : 1 - 0.09 * Math.exp(-b * 9) * Math.abs(Math.sin(b * 15))); if (b > 0.6) { put(1); t = -1; }
  });
  return () => { t = 0; };
}

// yapının iki yanını çite bağlayan baskılı panolar
function sideBoards(g, p, A, half, name, hi) {
  const kit = new Kit().at(p.s.x, p.y0, p.s.z, p.yaw), a = START_X + 0.5, b = half + 0.1, H = 1.1, z = ZG;
  if (b - a < 0.5) return;
  const n = Math.max(1, Math.round((b - a) / 3.4)), w = (b - a) / n;
  for (const sd of [-1, 1]) for (let i = 0; i < n; i++) {
    const x = sd * (a + (i + 0.5) * w), blue = i % 2 === 0, e = w / 2 - 0.05, ya = p.gy(x - e, z), yb = p.gy(x + e, z), y = (ya + yb) / 2, txt = blue ? name : 'BUZ KAYAĞI KUPASI', r = Math.atan2(yb - ya, 2 * e);
    kit.add('print', plate([[-e, -0.3], [e, -0.3], [e, H], [-e, H]], -0.04, 0.08, ...(blue ? [COL.dark, COL.main, 0x14171c] : WHITE)), null, x, y + 0.1, z, 0, 0, r);
    const cap = Math.min(0.42, 0.42 * (e * 2 - 0.5) / textWidth(txt, 0.42));
    if (w > 1.6) for (const ry of hi ? [Math.PI, 0] : [Math.PI]) kit.add('print', text3D(txt, cap, 0.03, ...(blue ? [0xe9eef5, 0xffffff, COL.side] : [COL.word0, COL.word1, COL.wordS]), { y: H / 2 - cap / 2, z0: 0.04, bevel: 0.01 }), null, x, y + 0.1, z, 0, ry, r);
    kit.box('alu', e * 2 + 0.06, 0.06, 0.13, x, y + 0.1 + H, z, ALU, 0, 0, r).snowSlab(w + 0.2, 0.8, 0.3, x, y - 0.1, z, i * 5 + sd + 2, 0, r);
    for (const s of [-1, 1]) kit.bar('alu', [x + s * e * 0.8, y + 0.9, z], [x + s * e * 0.8, y - 0.1, z - 0.8], 0.05, ALU);
  }
  for (const m of kit.build(A, 'baslangicPano')) g.add(m);
}

// kapakların önünde kulvarları gösteren mavi boya çizgileri: kara püskürtülmüş, uca doğru silinir
function laneLines(g, p, hAt) {
  const P = [], U = [], I = [], N = 14, len = 15, w = 0.11;
  for (let k = 0; k <= START.lanes; k++) for (let j = 0; j <= N; j++) for (const s of [-1, 1]) {
    const [x, z] = p.W((k - START.lanes / 2) * START.lane + s * w, ZG + 0.2 + len * j / N), i = P.length / 3; P.push(x, hAt(x, z) + 0.045, z); U.push((s + 1) / 2, j / N);
    if (j < N && s < 0) I.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals();
  const map = canvas(32, 512, (c, W, H) => { const im = c.createImageData(W, H), a = im.data; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, e = Math.min(1, Math.min(x, W - 1 - x) / 7), v = y / H; a[i] = 24; a[i + 1] = 92; a[i + 2] = 214; a[i + 3] = 235 * e * Math.min(1, v * 1.6) * (0.62 + 0.38 * vnoise(x * 0.3, y * 0.22)); } c.putImageData(im, 0, 0); });
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.85, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })); m.receiveShadow = true; m.renderOrder = 1; m.name = 'kulvarCizgi'; g.add(m);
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

