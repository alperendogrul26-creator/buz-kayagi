// Başlangıç: Dünya Kupası kayak kros yarışlarındaki gibi fanlarla şişirilen, üstü kapalı çıkış yapısı. İçinde yan yana
// kulvarlar ve her kulvarın önünde "başla" ile öne devrilen kapak var; yazılar kumaşın kıvrımına baskı.
// Yalnız görüntü: kayakçıların yeri tracks.js'teki START'tan gelir. Geri sayımdaki iç kamera world.js render'da.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, kitMaterials } from './kit.js';
import { flake3D, flakeFlat, plate, polyFlat, text3D, textFlat, textWidth } from './lettering.js';
import { Air, arch, puff, range, ringAt } from './air.js';
import { placer } from './gates.js';
import { canvas } from './gear.js';
import { START, vnoise } from './tracks.js';
import { tabela } from './dil.js';

const COL = { main: 0x1a66dc, dark: 0x0b338c, acc: 0xffb31a, navy: 0x0a2a72, word0: 0x0b3a9c, word1: 0x1554cc, wordS: 0x071f57, side: 0x8fa3c4 };
const WHITE = [0xd3dbe6, 0xffffff, 0x9aa5b4], ALU = 0xc4ccd4, SL = 0.21; // SL: yazıyla aynı eğim
const GATE_W = 2.0, GATE_H = 0.8, ZG = 2.15; // kapak ölçüsü ve kayakçının ne kadar önünde durduğu
const Z0 = -5.4, Z1 = 2.95; // yapının arka ve ön ucu; geri sayımda kamera da içeride kalır
export const START_X = START.lane * START.lanes / 2 + 0.35; // yan duvarın ortası
const slant = (u0, u1, y0, y1) => [[u0 + y0 * SL, y0], [u1 + y0 * SL, y0], [u1 + y1 * SL, y1], [u0 + y1 * SL, y1]];

export function* buildStart(g, track, hAt, A, updaters, hi) {
  const { half } = track, name = tabela(track.map.resort || track.map.name), place = placer(track, hAt), p = place(track.startD - START.back);
  const L = START.lane, X = START_X, N = START.lanes;
  // yapı pistin yan eğimine paralel durur (dikmeler dik kalır): tavan, kapak sırası ve zemin birbirine koşut görünür
  const roll = (p.gy(X, 0) - p.gy(-X, 0)) / (2 * X), G = (x, z) => p.gy(x, z) - roll * x;
  const kit = new Kit().at(p.s.x, p.y0, p.s.z, p.yaw); kit.M.multiply(new THREE.Matrix4().set(1, 0, 0, 0, roll, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1));
  const M = kit.M.clone();
  let t0 = -1e9, dz = 0; for (let x = -X; x <= X; x += 0.8) { t0 = Math.max(t0, G(x, 0)); dz += (G(x, Z1) - G(x, Z0)) / (Z1 - Z0) / (Math.floor(2 * X / 0.8) + 1); }
  const ymid = (z) => t0 + 4.55 + dz * 0.5 * z; // çatı hücrelerinin orta yüzeyi: yamacın yarısı kadar öne eğik

  // ---- kulvar araları: baskılı ayırma levhası, tutamaklı iki dikme ----
  for (let k = 0; k <= N; k++) {
    const x = (k - N / 2) * L, y = G(x, ZG), e = k === 0 ? 1 : k === N ? -1 : 0, w = (L - GATE_W) / 2 - 0.06, u0 = e > 0 ? 0 : -w, u1 = e < 0 ? 0 : w;
    const poly = [[u0, y - 0.35], [u1, y - 0.35], [u1, y + 1.12], [u0, y + 1.12]], mid = (u0 + u1) / 2;
    kit.add('print', plate(poly, -0.05, 0.1, ...WHITE), null, x, 0, ZG);
    if (!e) for (const ry of [Math.PI, 0]) {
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

  yield;
  const lampAt = yield* tent(g, kit, new Air(M), { A, G, ymid, name, hi });
  yield;
  for (const m of kit.build(A, 'baslangicKapi')) g.add(m);
  yield;
  sideBoards(g, p, A, half, name);
  yield;
  laneLines(g, p, hAt);
  startHut(g, track, place(track.startD - 5), A, track.map.liftSide || 1);
  const drop = gates(g, p, A, updaters), lamps = startLamps(g, M, ...lampAt);
  return { count: lamps, open: () => { drop(); lamps(0); } };
}

const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const BLUE = lin(0x1b62d8), NAVY = lin(COL.navy), SNOW = lin(0xeef3fa), ROOF = lin(0x2a6be0);
const arc = (n, a = 0, b = 1) => range(0, 1, n).map((t) => a + (b - a) * (0.5 - 0.5 * Math.cos(t * Math.PI))); // kenarlarda sık örnek

// ---- şişme yapı: önde ve arkada kemer tüp, arada boylamasına hava hücreli çatı, dikey hücreli yan duvarlar, önde yastık tabela ----
function* tent(g, kit, air, { A, G, ymid, name, hi }) {
  const X = START_X, N = START.lanes, L = START.lane, R = 0.46, RR = 0.42, zf = Z1 - R - 0.04, zr = Z0 + RR, q = hi ? 1 : 0.6, k = (n) => Math.max(4, Math.round(n * q));
  const half = (from) => range(from, from + Math.PI, k(16)), ring = hi ? [0, 0.04, 0.12, 0.3, 0.5, 0.7, 0.88, 0.96, 1] : [0, 0.06, 0.3, 0.7, 0.94, 1];
  const cap = (a, b, r) => { const d = Math.max(0, 1 - Math.min(a, b) / r); return Math.sqrt(Math.max(0.0004, 1 - d * d)); }; // yastık gibi kapanan uç
  // kemerler: ayak dibi lacivert, omuzda beyaz bölme; içe bakan yarısı ışığı geçirir
  const front = arch(X, G(-X, zf) - 0.4, G(X, zf) - 0.4, ymid(zf), 0.62, R, zf, L / 2), rear = arch(X, G(-X, zr) - 0.4, G(X, zr) - 0.4, ymid(zr), 0.62, RR, zr, L / 2);
  for (const [a, inner] of [[front, -Math.PI], [rear, 0]]) {
    for (let i = 0; i < a.n; i++) { // her bölme ayrı yüzey: renk dikişte keskin değişir
      const e = Math.min(i, a.n - 1 - i), c = e < 1 ? NAVY : e === 2 ? SNOW : BLUE, f = (t, ph) => a.surf(a.J[i] + t * (a.J[i + 1] - a.J[i]), ph, i);
      air.skin(f, ring, half(inner), () => mul(c, 0.8), 'in', -1).skin(f, ring, half(inner + Math.PI), () => c, 'out', -1);
    }
  }
  yield;
  // çatı: kulvar başına iki hücre; alttan bakınca ortası gün ışığıyla parlar, dikişler koyu kalır
  const w = L / 2, D = 0.31, UP = 0.37, ya = (z) => ymid(z) + UP, e0 = zr - 0.12, e1 = zf - 0.06, zs = [...arc(k(6), e0, e0 + 1).slice(0, -1), ...range(e0 + 1, e1 - 1, k(8)), ...arc(k(6), e1 - 1, e1).slice(1)], nc = N * 2;
  for (let i = 0; i < nc; i++) {
    const x0 = (i - nc / 2) * w, f = (o) => (t, z) => [x0 + t * w, ya(z) + o * puff(t, w, D) * cap(z - e0, e1 - z, 0.42), z, t, z / 2];
    air.skin(f(-1), arc(k(12)), zs, (t, z) => mul(ROOF, (0.3 + 0.85 * Math.sin(t * Math.PI) ** 1.2) * (0.8 + 0.34 * (z - zr) / (zf - zr))), 'in').skin(f(1), arc(k(10)), zs, () => BLUE, 'out', -1);
  }
  // yan duvarlar ve üstlerindeki saçak tüpü
  const za = zr + 0.36, ze = zf - 0.4, n = 7, cw = (ze - za) / n;
  for (const sd of [-1, 1]) {
    const face = (o, i) => (a, y) => { const c = i ?? Math.max(0, Math.min(n - 1, Math.floor((a - za) / cw))), t = Math.max(0, Math.min(1, (a - za) / cw - c)); return [sd * X + o * puff(t, cw, 0.2), y, a, t, y / 2]; };
    for (let i = 0; i < n; i++) {
      const c0 = za + i * cw, as = arc(k(8), c0, c0 + cw), lo = G(sd * X, c0 + cw / 2) - 0.4, hiY = ymid(c0 + cw / 2) + 0.1, ys = range(lo, hiY, k(7));
      air.skin(face(sd, i), as, ys, () => BLUE, 'out', -sd);
      air.skin(face(-sd, i), as, ys, (a, y) => { const v = (y - lo) / (hiY - lo); return mul(SNOW, (0.3 + 0.36 * v) * (0.42 + 0.58 * Math.sin((a - c0) / cw * Math.PI) ** 0.6)); }, 'in', sd);
    }
    const m = Math.round((zf - zr) / 1.45), len = (zf - zr) / m, RE = 0.45, inn = sd * Math.PI / 2;
    for (let i = 0; i < m; i++) { const eave = (t, ph) => { const z = zr + (i + t) * len, [u, r0] = ringAt(i + t, i, RE, len), rr = r0 * cap(z - zr, zf - z, 0.35); return [sd * (X - 0.22) + rr * Math.cos(ph), ymid(z) - 0.02 + rr * Math.sin(ph), z, u, ph * RE / 2]; }; air.skin(eave, ring, half(inn), () => mul(BLUE, 0.8), 'in', -1).skin(eave, ring, half(inn + Math.PI), () => BLUE, 'out', -1); }
    // dış yüzde amblem ve pist adı; bakan için sağ yön: +x duvarında -z, -x duvarında +z
    const zm = (za + ze) / 2, ch = Math.min(0.72, 0.72 * 4.2 / textWidth(name, 0.72)), ym = (G(sd * X, zm) + ymid(zm)) / 2 + 0.25, wall = (a, b) => face(sd)(zm - sd * a, b);
    const tw = textWidth(name, ch), u0 = -(tw + 1.5) / 2; air.print(wall, flakeFlat(0.56, { u: u0 + 0.56, y: ym }), 0xffffff, 'out', 0.16, 0.03).print(wall, textFlat(name, ch, { u: u0 + 1.5, y: ym - ch / 2, align: 'left' }), 0xffffff, 'out', 0.16, 0.03);
    kit.snowSlab(1.25, ze - za + 1.2, 0.42, sd * X, G(sd * X, zm) - 0.16, zm, 21 + sd, Math.atan((G(sd * X, za) - G(sd * X, ze)) / (ze - za)));
    for (const z of [zf, zr]) kit.snowSlab(1.7, 1.6, 0.4, sd * X, G(sd * X, z) - 0.14, z, z + sd);
  }
  // ön kemer: yokuş aşağı bakan yüzde kupa ve pist adı; kayakçıya bakan yüzde kulvar numaraları (1 soldadır)
  const bf = front.beam(1), bb = front.beam(-1), yb = ymid(zf), cp = 0.36;
  for (const [u, t] of [[-8.6, name], [0, tabela('BUZ KAYAĞI KUPASI')], [8.6, name]]) { const tw = textWidth(t, cp), a = u - (tw + 0.72) / 2; air.print(bf, flakeFlat(0.25, { u: a + 0.25 }), 0xffffff, 'out', 0.12).print(bf, textFlat(t, cp, { u: a + 0.72, y: -cp / 2, align: 'left' }), 0xffffff, 'out', 0.12); }
  for (let i = 0; i < N; i++) {
    const u = (i - N / 2 + 0.5) * L, y = -0.1;
    air.print(bb, polyFlat(slant(u - 0.36, u + 0.36, y - 0.24, y + 0.24)), 0xffffff, 'in', 0.12).print(bb, textFlat(String(i + 1), 0.33, { u: u - 0.01, y: y - 0.165 }), COL.word1, 'in', 0.1, 0.022);
    for (const e of [-1, 1]) { // lamba kutusu, kemere kayışla bağlı
      const x = u + e * 0.98; kit.box('paint', 1.02, 0.3, 0.09, x, yb + 0.03, zf - R - 0.03, 0x0d1016);
      if (hi) for (const o of [-1, 0, 1]) kit.add('paint', new THREE.CylinderGeometry(0.125, 0.125, 0.1, 10, 1, true, Math.PI, Math.PI).rotateX(Math.PI / 2), 0x0d1016, x + o * 0.31, yb + 0.03, zf - R - 0.12); // siperlik
    }
  }
  // yastık tabela: mavi tüp çerçevenin içinde kabarık beyaz gövde, üstünde BAŞLANGIÇ
  { const wc = 1.06, W = textWidth(tabela('BAŞLANGIÇ'), wc, 0.02) + 1.5, H = 1.86, rt = 0.2, rc = 0.42, y = yb + R + H / 2 + 0.02, T = (a, b) => 0.36 * Math.sqrt(Math.max(0, 1 - Math.abs(2 * a / W) ** 7) * Math.max(0, 1 - Math.abs(2 * b / H) ** 2.4)), f = (o) => (a, b) => [o * a, y + b, zf + o * T(a, b), b / H + 0.5, a / 2];
    const as = [...arc(k(10), -W / 2, -W / 2 + 1.6), ...range(-W / 2 + 1.6, W / 2 - 1.6, k(14)).slice(1, -1), ...arc(k(10), W / 2 - 1.6, W / 2)], bs = arc(k(14), -H / 2, H / 2), shade = (a, b) => mul(SNOW, 0.62 + 0.38 * Math.min(1, T(a, b) / 0.26));
    air.skin(f(1), as, bs, shade).skin(f(-1), as, bs, shade);
    air.print(f(1), textFlat(tabela('BAŞLANGIÇ'), wc, { y: -wc / 2 + 0.06, track: 0.02 }), COL.word1).print(f(1), polyFlat(slant(-W / 2 + 0.75, W / 2 - 0.75, -H / 2 + 0.2, -H / 2 + 0.31)), COL.acc).print(f(-1), flakeFlat(0.55), COL.word1);
    // çerçeve: köşeleri yuvarlak kapalı halka
    const sx = W / 2 - rc, sy = H / 2 - rc, qa = rc * Math.PI / 2, sides = [[sx, H / 2, -1, 0], [-W / 2, sy, 0, -1], [-sx, -H / 2, 1, 0], [W / 2, -sy, 0, 1]], P = 2 * (2 * sx + 2 * sy) + 4 * qa, m = Math.round(P / 0.95), ang = [Math.PI / 2, Math.PI, 1.5 * Math.PI, 0];
    const path = (l) => { l = ((l % P) + P) % P; for (let i = 0; i < 4; i++) { const w2 = i % 2 ? 2 * sy : 2 * sx, [x0, yy, dx, dy] = sides[i]; if (l < w2) return [x0 + dx * l, yy + dy * l, ang[i]]; l -= w2; if (l < qa) { const t = ang[i] + l / rc, cx = [-sx, -sx, sx, sx][i], cy = [sy, -sy, -sy, sy][i]; return [cx + rc * Math.cos(t), cy + rc * Math.sin(t), t]; } l -= qa; } return [sx, H / 2, ang[0]]; };
    for (let i = 0; i < m; i++) air.skin((s, ph) => { const [x, yy, t] = path((i + s) / m * P), [u, rr] = ringAt(i + s, i, rt, P / m), o = Math.cos(ph) * rr; return [x + Math.cos(t) * o, y + yy + Math.sin(t) * o, zf + Math.sin(ph) * rr, u, ph * rt / 2]; }, ring, range(0, Math.PI * 2, k(14)), () => BLUE);
    for (const x of [-W * 0.36, 0, W * 0.36]) for (const e of [-1, 1]) kit.bar('paint', [x, y - H / 2 + 0.04, zf + e * 0.21], e > 0 ? [x, yb + 0.26, zf + 0.42] : [x, yb + 0.5, zf - 0.3], 0.06, 0x14171c); // tabelayı kemere bağlayan kayış
  }
  // hücrelerin arasına dolmuş kar: tüp sırtları karın içinden görünür
  { const NX = nc * (hi ? 9 : 5), NZ = hi ? 14 : 8, P = [], I = []; for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = (i / NX - 0.5) * (X * 2 - 0.3), z = zr + 0.3 + (zf - zr - 0.6) * j / NZ, e = Math.min(1, j / NZ * 6, (NZ - j) / NZ * 6); P.push(x, ya(z) + 0.08 + e * (0.09 + 0.24 * vnoise(x * 0.5 + 9, z * 0.6)), z); if (j < NZ && i < NX) { const a = j * (NX + 1) + i, b = a + NX + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setIndex(I); o.computeVertexNormals(); kit.add('snow', o, 0xf6f9ff); }
  // gergi kayışları: tüpten kara çakılı kazığa
  for (const sd of [-1, 1]) for (const [z, dzz, h] of [[zf + 0.1, 1.5, 0.1], [zr - 0.1, -1.3, 0.1]]) {
    const a = [sd * (X + 0.36), ymid(z) + h, z], bx = sd * (X + 1.45), bz = z + dzz, b = [bx, G(bx, bz) + 0.12, bz], at = (t) => a.map((v, i) => v + (b[i] - v) * t);
    kit.bar('paint', a, b, 0.045, 0xf0a818); { const c = at(0.72), d = at(0.79); kit.bar('metal', c, d, 0.11, 0x9aa3ad); }
    kit.cyl('metal', 0.03, 0.03, 0.5, 6, bx, b[1] - 0.02, bz, 0x8a939c).snowSlab(0.9, 0.9, 0.3, bx, b[1] - 0.3, bz, z + sd * 3);
  }
  // üç fan: ikisi arka ayaklarda, biri yan duvarın ortasında; kumaş hortumla yapıya bağlı
  for (const [sd, z] of [[-1, zr + 0.5], [1, zr + 0.5], [1, ze - 1.0]]) {
    const x = sd * (X + 1.0), y = G(x, z); kit.box('paint', 0.62, 0.08, 0.7, x, y + 0.08, z, 0x22262d).cyl('paint', 0.34, 0.34, 0.46, 18, x, y + 0.48, z, 0xe8641c, Math.PI / 2).box('paint', 0.4, 0.3, 0.4, x - sd * 0.24, y + 0.3, z, 0xe8641c);
    for (const e of [-1, 1]) { kit.cyl('paint', 0.27, 0.27, 0.02, 18, x, y + 0.48, z + e * 0.24, 0x14171c, Math.PI / 2); for (const rr of [0.1, 0.18, 0.26]) kit.add('metal', new THREE.TorusGeometry(rr, 0.01, 4, 18), 0xb9c1c9, x, y + 0.48, z + e * 0.26); }
    kit.cyl('paint', 0.17, 0.24, 0.6, 12, x - sd * 0.6, y + 0.36, z, 0x1a58c4, 0, 0, sd * Math.PI / 2).bar('paint', [x, y + 0.08, z - 0.3], [x + sd * 0.4, y - 0.05, z - 1.4], 0.035, 0x14171c);
  }
  air.build(g, A, 'baslangicSisme');
  return [yb + 0.03, zf - R - 0.085];
}
// kulvar numarasının iki yanındaki üçer lamba: 3-2-1 ile kırmızı yanar, "başla" ile hepsi yeşile döner
function startLamps(g, M4, y, z) {
  const M = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: 0x3a0d0a, vertexColors: true }));
  for (let j = 0; j < 3; j++) {
    const list = []; for (let i = 0; i < START.lanes; i++) for (const e of [-1, 1]) list.push(new THREE.SphereGeometry(0.105, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.55).translate((i - START.lanes / 2 + 0.5) * START.lane + e * (0.98 + (e > 0 ? 1 - j : j - 1) * 0.31), y, z));
    const geo = mergeGeometries(list), nz = geo.attributes.normal, C = new Float32Array(nz.count * 3); // mercek: ortası parlak, kenarı koyu
    for (let i = 0; i < nz.count; i++) C.fill(0.42 + 0.85 * Math.max(0, -nz.getZ(i)) ** 2.2, i * 3, i * 3 + 3);
    geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
    const m = new THREE.Mesh(geo.applyMatrix4(M4), M[j]); m.name = 'baslangicLamba'; g.add(m);
  }
  return (n) => M.forEach((m, j) => m.color.set(n === 0 ? 0x00f04a : j < 4 - n ? 0xff1a0c : 0x3a0d0a));
}
// öne devrilen kapaklar: üstünde kulvar numarası; yalnız açılırken hareket eder
function gates(g, p, A, updaters) {
  const w = GATE_W / 2, h = GATE_H, c = 0.1, cp = 1.14 / textWidth(tabela('BUZ KAYAĞI'), 1), L = [];
  const body = plate([[-w + c, 0.02], [w - c, 0.02], [w, 0.02 + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, 0.02 + c]], -0.035, 0.07, COL.dark, COL.main, 0x14171c);
  const art = [plate([[-w + 0.04, 0.09], [w - 0.04, 0.09], [w - 0.04, 0.16], [-w + 0.04, 0.16]], 0.035, 0.012, COL.acc), plate(slant(-w + 0.02, -w + 0.5, 0.21, h - 0.05), 0.035, 0.02, ...WHITE), text3D(tabela('BUZ KAYAĞI'), cp, 0.03, 0xe9eef5, 0xffffff, COL.side, { u: -w + 0.72, y: 0.48 - cp / 2, z0: 0.035, align: 'left', bevel: 0.01 })];
  for (let i = 0; i < START.lanes; i++) { // 1 numara soldadır
    const no = text3D(String(i + 1), 0.4, 0.03, COL.word0, COL.word1, COL.wordS, { u: -w + 0.35, y: 0.28, z0: 0.055, bevel: 0.01 }), parts = [body];
    for (const f of [...art, no]) { parts.push(f.clone().rotateY(Math.PI), f); }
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
function sideBoards(g, p, A, half, name) {
  const kit = new Kit().at(p.s.x, p.y0, p.s.z, p.yaw), a = START_X + 0.5, b = half + 0.1, H = 1.1, z = ZG;
  if (b - a < 0.5) return;
  const n = Math.max(1, Math.round((b - a) / 3.4)), w = (b - a) / n;
  for (const sd of [-1, 1]) for (let i = 0; i < n; i++) {
    const x = sd * (a + (i + 0.5) * w), blue = i % 2 === 0, e = w / 2 - 0.05, ya = p.gy(x - e, z), yb = p.gy(x + e, z), y = (ya + yb) / 2, txt = blue ? name : tabela('BUZ KAYAĞI KUPASI'), r = Math.atan2(yb - ya, 2 * e);
    kit.add('print', plate([[-e, -0.3], [e, -0.3], [e, H], [-e, H]], -0.04, 0.08, ...(blue ? [COL.dark, COL.main, 0x14171c] : WHITE)), null, x, y + 0.1, z, 0, 0, r);
    const cap = Math.min(0.42, 0.42 * (e * 2 - 0.5) / textWidth(txt, 0.42));
    if (w > 1.6) for (const ry of [Math.PI, 0]) kit.add('print', text3D(txt, cap, 0.03, ...(blue ? [0xe9eef5, 0xffffff, COL.side] : [COL.word0, COL.word1, COL.wordS]), { y: H / 2 - cap / 2, z0: 0.04, bevel: 0.01 }), null, x, y + 0.1, z, 0, ry, r);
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

