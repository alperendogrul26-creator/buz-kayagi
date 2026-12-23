// Başlangıç: kayak krostaki gibi üstü kapalı çıkış yapısı. İçinde yan yana kulvarlar, her kulvarın önünde "başla" ile
// öne devrilen kapak, ışıklı tavan; dışında baskılı duvarlar, karlı çatı ve BAŞLANGIÇ alnı.
// Yalnız görüntü: kayakçıların yeri tracks.js'teki START'tan gelir. Geri sayımdaki iç kamera world.js render'da.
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
const Z0 = -5.4, Z1 = 2.95; // yapının arka ve ön ucu; geri sayımda kamera da içeride kalır
export const START_X = START.lane * START.lanes / 2 + 0.35; // yan duvarın ortası
const slant = (u0, u1, y0, y1) => [[u0 + y0 * SL, y0], [u1 + y0 * SL, y0], [u1 + y1 * SL, y1], [u0 + y1 * SL, y1]];

export function buildStart(g, track, hAt, A, updaters, hi) {
  const { half } = track, name = (track.map.resort || track.map.name).toLocaleUpperCase('tr'), place = placer(track, hAt), p = place(track.startD - START.back);
  const L = START.lane, X = START_X, N = START.lanes, HX = X + 0.24;
  // yapı pistin yan eğimine paralel durur (dikmeler dik kalır): tavan, kapak sırası ve zemin birbirine koşut görünür
  const roll = (p.gy(X, 0) - p.gy(-X, 0)) / (2 * X), G = (x, z) => p.gy(x, z) - roll * x;
  const frame = (yaw, x = p.s.x, z = p.s.z) => { const k = new Kit().at(x, p.y0, z, yaw), a = yaw === p.yaw ? roll : -roll; k.M.multiply(new THREE.Matrix4().set(1, 0, 0, 0, a, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)); return k; };
  const kit = frame(p.yaw), back = (geo, x, y, z) => kit.add('print', geo, null, x, y, z, 0, Math.PI, 0);
  let t0 = -1e9, dz = 0; for (let x = -X; x <= X; x += 0.8) { t0 = Math.max(t0, G(x, 0)); dz += (G(x, Z1) - G(x, Z0)) / (Z1 - Z0) / (Math.floor(2 * X / 0.8) + 1); }
  const cs = dz * 0.5, yc = (z) => t0 + 4.2 + cs * z; // iç tavan: yamacın yarısı kadar öne eğik
  const zc = Z1 - 0.4, yl = yc(zc) - 0.42, y0 = yl + 0.34, y1 = y0 + 1.6, yb = yc(Z0) + 0.55, yt = (z) => yb + (y1 - yb) * (z - Z0) / (Z1 - Z0); // yl: çıkış ağzının üstü; yt: dış çatı çizgisi

  // ---- kulvar araları: baskılı ayırma levhası, tutamaklı iki dikme ----
  for (let k = 0; k <= N; k++) {
    const x = (k - N / 2) * L, y = G(x, ZG), e = k === 0 ? 1 : k === N ? -1 : 0, w = (L - GATE_W) / 2 - 0.06, u0 = e > 0 ? 0 : -w, u1 = e < 0 ? 0 : w;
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
      if (hi) for (let r = 0; r < 4; r++) kit.cyl('paint', 0.057, 0.057, 0.022, 9, px, y + 1.06 + r * 0.12, ZG - 0.5, 0x7d0f17);
      kit.cyl('print', 0.052, 0.052, 0.66, 9, px, y + 1.26, ZG - 0.5, 0xd8202c).cyl('print', 0.062, 0.062, 0.05, 9, px, y + 1.6, ZG - 0.5, 0x14171c);
    }
  }

  // ---- yan duvarlar: dışı mavi baskılı, içi açık renk; altı yamacı izler, önü minderli ----
  for (const sd of [-1, 1]) {
    const x = sd * X, gz = (z) => G(x, z), n = 7, T = 0.44, w = (Z1 - Z0) / n;
    for (const f of [-1, 1]) { // f: duvarın baktığı yan; levha düzleminde u = -f·z
      const out = f === sd, put = (geo) => kit.add('print', geo, null, x, 0, 0, 0, f * Math.PI / 2, 0);
      const P = (a, b, lo, hi2) => { const q = [[-f * a, lo(a)], [-f * b, lo(b)], [-f * b, hi2(b)], [-f * a, hi2(a)]]; return f > 0 ? q.reverse() : q; }, up = (h) => (z) => gz(z) + h;
      for (let i = 0; i < n; i++) {
        const a = Z0 + w * i + 0.008, b = a + w - 0.016;
        if (out) put(plate(P(a, b, up(-0.3), yt), T / 2 - 0.05, 0.05, COL.dark, COL.main, 0x14171c));
        else { put(plate(P(a, b, up(-0.3), up(1.12)), T / 2 - 0.05, 0.07, COL.dark, COL.main, 0x14171c)); put(plate(P(a, b, up(1.13), up(1.24)), T / 2 - 0.05, 0.06, COL.acc)); }
      }
      if (!out) { // açık renk üst yarı, kaburga dikmeleri ve kupa adı
        innerWall(kit, x + f * (T / 2), gz, yc); for (const z of [-3.5, -1.5, 0.5]) kit.box('alu', 0.1, yc(z) - gz(z) - 1.2, 0.1, x + f * (T / 2 + 0.03), (yc(z) + gz(z) + 1.2) / 2, z, ALU);
        if (hi) put(text3D('BUZ KAYAĞI KUPASI', 0.3, 0.03, COL.word0, COL.word1, COL.wordS, { u: f * 2.5, y: gz(-2.5) + 2.35, z0: T / 2 - 0.02, bevel: 0.01 }).applyMatrix4(new THREE.Matrix4().makeScale(0.5, 0.5, 1).setPosition(f * 1.25, (gz(-2.5) + 2.35) / 2, 0)));
        continue;
      }
      const zm = (Z0 + Z1) / 2, m = gz(zm), h = yt(zm) - m, u = (z) => -f * z, cap = Math.min(0.72, 0.72 * 4.6 / textWidth(name, 0.72));
      for (const [o, ww, c] of [[-0.42, 0.42, 0xffffff], [0.2, 0.14, COL.acc]]) { const uu = u(Z1 - 1.0) + o - (y1 * SL) * 0.5; put(plate(slant(uu, uu + ww, gz(Z1 - 1) + 0.9, Math.min(yt(Z1), yt(Z1 - 2)) - 0.02), T / 2, 0.02, c)); }
      put(flake3D(0.62, 0.05, 0xffffff, 0x9aa5b4, { u: u(zm) - 2.5, y: m + h * 0.56, z0: T / 2 })); put(text3D(name, cap, 0.05, 0xe9eef5, 0xffffff, COL.side, { u: u(zm) - 1.65, y: m + h * 0.56 - cap / 2, z0: T / 2, align: 'left' }));
    }
    const yf = gz(Z1), yr = gz(Z0);
    kit.box('print', T - 0.02, y1 - yf + 0.5, 0.1, x, (y1 + yf - 0.5) / 2, Z1, 0xf2f4f7).box('print', T - 0.02, yb - yr + 0.5, 0.1, x, (yb + yr - 0.5) / 2, Z0, 0xf2f4f7);
    kit.box('alu', T + 0.1, y1 - yf + 0.6, 0.08, x, (y1 + yf - 0.4) / 2, Z1 + 0.06, ALU).box('alu', T + 0.1, yb - yr + 0.6, 0.08, x, (yb + yr - 0.4) / 2, Z0 - 0.06, ALU);
    padding(kit, x, yf, 1.0, 0.55, 0x1a58c4, 0x1a58c4, Z1 + 0.1);
  }

  // ---- alın: yokuş aşağı BAŞLANGIÇ yazısı; içeride çıkış ağzının üstünde kulvar numaraları ----
  const cap = 1.0, zb = zc - 0.28;
  kit.box('paint', HX * 2, y1 - yl, 0.56, 0, (yl + y1) / 2, zc, COL.acc2).box('glow', X * 2 - 0.6, 0.04, 0.05, 0, yl - 0.01, zc - 0.08, COL.glow).box('paint', HX * 2 + 0.06, 0.12, 0.7, 0, y1 + 0.05, zc, 0x22262d);
  for (let i = 0; i < N; i++) { // 1 numara soldadır
    const x = (N / 2 - 0.5 - i) * L;
    back(plate([[-L / 2 + 0.012, yl], [L / 2 - 0.012, yl], [L / 2 - 0.012, yl + 0.5], [-L / 2 + 0.012, yl + 0.5]], 0, 0.05, COL.dark, COL.main, 0x14171c), x, 0, zb);
    back(plate(slant(-0.34, 0.34, 0, 0.4), 0.05, 0.04, ...WHITE), x, yl + 0.03, zb);
    back(text3D(String(i + 1), 0.29, 0.03, COL.word0, COL.word1, COL.wordS, { y: 0.055, z0: 0.09, u: 0.0, bevel: 0.01 }), x, yl + 0.03, zb);
    for (const e of [-1, 1]) kit.box('paint', 1.02, 0.3, 0.05, x + e * 0.98, yl + 0.23, zb - 0.07, 0x0d1016); // lamba kutusu
    if (hi) for (const e of [-1, 0, 1]) for (const s of [-1, 1]) kit.add('paint', new THREE.CylinderGeometry(0.125, 0.125, 0.13, 10, 1, true, Math.PI, Math.PI).rotateX(Math.PI / 2), 0x0d1016, x + s * 0.98 + e * 0.31, yl + 0.23, zb - 0.15); // siperlik
  }
  { const [fx, fz] = p.W(0, zc), k2 = frame(p.yaw + Math.PI, fx, fz); crestCore(k2, textWidth('BAŞLANGIÇ', cap, 0.03) / 2 + 0.7, y0, y1, 0.2, 0x14171c);
    k2.box('print', HX * 2, y0 - yl + 0.04, 0.1, 0, (yl + y0) / 2 - 0.02, -0.28, COL.acc2);
    sign(k2, { HX, y0, y1, z0: 0.3, K: COL, word: 'BAŞLANGIÇ', wordCap: cap, name, back: false }); for (const [k, v] of Object.entries(k2.parts)) (kit.parts[k] ||= []).push(...v); }

  // tonozların ön ağzını kapatan alın içi: aynı kumaş
  back(plate([[-X, yl + 0.5], [X, yl + 0.5], [X, yl + 1.12], [-X, yl + 1.12]], 0, 0.03, COL.main, 0x0f3da6, COL.acc2), 0, 0, zb);

  // ---- iç tavan: kulvar başına bir tonoz (gergin lacivert kumaş), aralarında ışık şeritli alüminyum kaburgalar ----
  const zi0 = Z0 + 0.15, zi1 = zb - 0.02, rx = Math.atan(-cs), along = (key, w, h, x, dy, col, a = zi0, b = zi1) => kit.box(key, w, h, Math.hypot(b - a, (b - a) * cs), x, yc((a + b) / 2) + dy, (a + b) / 2, col, rx);
  kit.add('lit', vaults(yc, zi0, zi1, hi), null);
  for (let k = 0; k <= N; k++) {
    const x = (k - N / 2) * L; along('alu', 0.2, 0.16, x, -0.01, ALU);
    if (k && k < N) along('glow', 0.12, 0.03, x, -0.1, 0xffffff, zi0 + 0.1, zi1 - 0.1);
  }
  for (const z of hi ? [-3.5, -1.5, 0.5] : [-1.5]) for (let i = 0; i < N; i++) { // kumaşı geren kavisli borular
    const pts = []; for (let j = 0; j <= 12; j++) { const u = 0.49 * Math.sin((j / 12 - 0.5) * Math.PI); pts.push(new THREE.Vector3((i - N / 2 + 0.5 + u) * L, yc(z) + arch(u) - 0.035, z)); }
    kit.add('alu', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), hi ? 22 : 12, 0.034, 6), ALU);
  }
  if (hi) for (let i = 0; i < 74; i++) { // çıkış ağzının ön kenarından sarkan buz saçakları: kümeler hâlinde
    const u = (i + 0.7 * vnoise(i * 1.7, 4)) / 74, x = (u - 0.5) * (X * 2 - 1), h = vnoise(x * 0.8 + 5, 2) ** 2 * 0.62 * (0.4 + 0.6 * vnoise(i * 3.1, 8)); if (h > 0.05) kit.add('ice', new THREE.ConeGeometry(0.018 + h * 0.06, h, 6, 1, true), 0xe4f2ff, x, yl - h / 2 + 0.02, zc + 0.2, Math.PI);
  }

  // ---- dış çatı: karlı örtü ve arka alın (arkası açık: kayakçılar oradan girer) ----
  kit.box('print', HX * 2, 0.62, 0.2, 0, yb - 0.24, Z0 + 0.05, COL.main).box('alu', HX * 2, 0.09, 0.28, 0, yb - 0.56, Z0 + 0.05, ALU).box('alu', HX * 2, 0.07, 0.28, 0, yb + 0.08, Z0 + 0.05, ALU);
  const sheet = (lift, wob) => {
    const NX = N * 4, NZ = 7, P = [], I = [];
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const u = i / NX, v = j / NZ, x = (u - 0.5) * (HX * 2 + 0.3), z = Z0 + 0.05 + (zc - 0.1 - Z0) * v, edge = Math.min(1, Math.min(u, 1 - u) * NX * 0.7, Math.min(v, 1 - v) * NZ + 0.15); P.push(x, yt(z) - 0.02 + edge * (lift + wob * vnoise(x * 0.7 + 3, z * 0.9)), z); }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setIndex(I); o.computeVertexNormals(); return o;
  };
  kit.add('paint', sheet(0, 0), 0xf4f7fb).add('snow', sheet(0.14, 0.42), 0xf6f9ff);
  for (const m of kit.build(A, 'baslangicKapi')) g.add(m);

  sideBoards(g, p, A, half, name, hi);
  laneLines(g, p, hAt);
  startHut(g, track, place(track.startD - 5), A, track.map.liftSide || 1);
  floorLight(g, p, hAt);
  const drop = gates(g, p, A, updaters, hi), lamps = startLamps(g, frame(p.yaw), yl + 0.23, zb - 0.1);
  return { count: lamps, open: () => { drop(); lamps(0); } };
}

// tavan tonozunun kesiti: u kulvarın ortasında 0, kaburgada ±0,5
const arch = (u) => 0.62 * Math.sqrt(Math.max(0, 1 - 4 * u * u * 0.97)) - 0.1;
const NAVY = new THREE.Color(0x163f9e), LAMP = new THREE.Color(0xdfeaff), _k = new THREE.Color();
// kumaş tonozlar: kaburgalardaki ışık şeritlerinin aydınlattığı yer ve ağızdan giren gün ışığı köşe rengine pişer
function vaults(yc, z0, z1, hi) {
  const NX = hi ? 12 : 8, NZ = 9, P = [], C = [], I = [], L = START.lane;
  for (let i = 0; i < START.lanes; i++) for (let j = 0; j <= NZ; j++) for (let k = 0; k <= NX; k++) {
    const u = k / NX - 0.5, v = j / NZ, z = z0 + (z1 - z0) * v, h = arch(u), n = P.length / 3; P.push((i - START.lanes / 2 + 0.5 + u) * L, yc(z) + h, z);
    let e = 0; for (const s of [-0.5, 0.5]) { const d = Math.hypot((u - s) * L, h + 0.1) + 0.22; e += 0.2 / (d * d); }
    const seam = Math.abs(((v * 4.5) % 1) - 0.5) > 0.44 ? 0.86 : 1, lum = (0.2 + Math.min(1.5, e) * 0.85 + 0.3 * v ** 3) * seam;
    _k.copy(NAVY).multiplyScalar(lum).lerp(LAMP, Math.min(0.5, e * 0.16)); C.push(_k.r, _k.g, _k.b);
    if (j < NZ && k < NX) I.push(n, n + 1, n + NX + 1, n + 1, n + NX + 2, n + NX + 1);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); o.setIndex(I); o.computeVertexNormals(); return o;
}
// iç yan duvarın üst yarısı: açık renk levha, tavana doğru aydınlık, köşeye ve arkaya doğru koyulaşır
function innerWall(kit, x, gz, yc) {
  const NZ = 12, NY = 5, P = [], C = [], I = [];
  for (let j = 0; j <= NZ; j++) for (let k = 0; k <= NY; k++) {
    const z = Z0 + 0.1 + (Z1 - 0.7 - Z0) * j / NZ, a = gz(z) + 1.2, t = k / NY, n = P.length / 3; P.push(x, a + (yc(z) - a) * t, z);
    const lum = (0.3 + 0.24 * t + 0.2 * (j / NZ) ** 2) * (k === NY ? 0.8 : 1); C.push(0.86 * lum, 0.92 * lum, lum); if (j < NZ && k < NY) I.push(n, n + 1, n + NY + 1, n + 1, n + NY + 2, n + NY + 1);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); o.setIndex(I); o.computeVertexNormals(); kit.add('lit', o, null);
}
// kulvar numarasının iki yanındaki üçer lamba: 3-2-1 ile kırmızı yanar, "başla" ile hepsi yeşile döner
function startLamps(g, kit, y, z) {
  const M = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: 0x3a0d0a, vertexColors: true }));
  for (let j = 0; j < 3; j++) {
    const list = []; for (let i = 0; i < START.lanes; i++) for (const e of [-1, 1]) list.push(new THREE.SphereGeometry(0.105, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.55).translate((i - START.lanes / 2 + 0.5) * START.lane + e * (0.98 + (e > 0 ? 1 - j : j - 1) * 0.31), y, z));
    const geo = mergeGeometries(list), nz = geo.attributes.normal, C = new Float32Array(nz.count * 3); // mercek: ortası parlak, kenarı koyu
    for (let i = 0; i < nz.count; i++) C.fill(0.42 + 0.85 * Math.max(0, -nz.getZ(i)) ** 2.2, i * 3, i * 3 + 3);
    geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
    const m = new THREE.Mesh(geo.applyMatrix4(kit.M), M[j]); m.name = 'baslangicLamba'; g.add(m);
  }
  return (n) => M.forEach((m, j) => m.color.set(n === 0 ? 0x00f04a : j < 4 - n ? 0xff1a0c : 0x3a0d0a));
}
// ışık şeritlerinin kapalı alandaki kara düşen aydınlığı
function floorLight(g, p, hAt) {
  const NX = START.lanes * 2, NZ = 10, P = [], U = [], I = [], a = Z0 + 0.2, b = Z1 - 0.3, w = START.lane * START.lanes / 2;
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const [x, z] = p.W((i / NX * 2 - 1) * w, a + (b - a) * j / NZ), n = P.length / 3; P.push(x, hAt(x, z) + 0.03, z); U.push(i / NX * START.lanes, j / NZ); if (j < NZ && i < NX) I.push(n, n + NX + 1, n + 1, n + 1, n + NX + 1, n + NX + 2); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
  const map = canvas(64, 64, (c, W, H) => { const im = c.createImageData(W, H), q = im.data; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, u = Math.abs(x / (W - 1) * 2 - 1), v = y / (H - 1); q[i] = q[i + 1] = q[i + 2] = 255; q[i + 3] = 74 * (0.35 + 0.65 * u * u) * Math.min(1, v * 6, (1 - v) * 4); } c.putImageData(im, 0, 0); });
  map.wrapS = THREE.RepeatWrapping;
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, color: 0xe9f2ff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.renderOrder = 1; m.name = 'zeminIsik'; g.add(m);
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

