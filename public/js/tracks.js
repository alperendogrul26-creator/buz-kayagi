import { REAL_ROUTES } from './realroutes.js';

// Haritalar: zirveden aşağı inen karlı yamaçlar.
// Rota bir eğriyle tanımlanır; arazi bu rotaya göre aşağı doğru eğimlidir.
// Rotanın dışı yükselen karlı yamaç ve sık ormandır, içinde ağaç/kaya engelleri vardır.

function wave(len, fn, step = 60) {
  const pts = [];
  for (let z = 0; z <= len; z += step) pts.push([fn(z), z]);
  return pts;
}

// Rastgele ama tekrarlanabilir keskin virajlı rota: her parça yön değiştirir, hep aşağı iner.
function zigzag(seed, segs, minLen, maxLen, minTurn, maxTurn, maxAng) {
  const r = rand(seed);
  const pts = [[0, 0], [0, 60]];
  let x = 0, z = 60, ang = 0, side = r() < 0.5 ? -1 : 1;
  for (let i = 0; i < segs; i++) {
    const turn = (minTurn + r() * (maxTurn - minTurn)) * side;
    ang = Math.max(-maxAng, Math.min(maxAng, ang + turn));
    side = -side;
    const len = minLen + r() * (maxLen - minLen);
    x += Math.sin(ang) * len; z += Math.cos(ang) * len;
    pts.push([x, z]);
  }
  pts.push([x + Math.sin(ang) * 40, z + Math.cos(ang) * 120]);
  return chaikin(pts, 3);
}

// Köşe yumuşatma: keskin dirsekleri geniş, alınabilir virajlara çevirir
function chaikin(pts, iter) {
  let p = pts;
  for (let k = 0; k < iter; k++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      q.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}

export const MAPS = [
  {
    id: 'kartal',
    name: 'Kartalkaya · Gezi',
    resort: 'Kartalkaya', difficulty: 'blue', pisteNo: 'G', liftSide: 1, liftColor: 0x2f6fd6,
    desc: 'Bolu Kartalkaya Gezi Pisti\'nin gerçek şekli: uzun kıvrımlar, sonda keskin bir kanca.',
    half: 22, slope: 0.24, obstacles: 0.35,
    pts: chaikin(REAL_ROUTES.kartal, 3), // gerçek pistin şekli (OpenStreetMap)
    theme: { skyTop: 0x2f7fe0, sky: 0xa9d6ff, fog: 0xd7ecff, mountains: 0x7f9dbd, forest: 1 },
  },
  {
    id: 'orman',
    name: 'Sarıkamış · 7 No',
    resort: 'Sarıkamış', difficulty: 'red', pisteNo: 7, liftSide: -1, liftColor: 0xd23b2b,
    desc: 'Sarıkamış 7 Numaralı Pist\'in gerçek şekli, sarıçam ormanında.',
    half: 19, slope: 0.25, obstacles: 0.65,
    pts: chaikin(REAL_ROUTES.orman, 3), // gerçek pistin şekli (OpenStreetMap)
    theme: { skyTop: 0x3a78c2, sky: 0x9cc6e8, fog: 0xcfe2f2, mountains: 0x6f8fae, forest: 1.7 },
  },
  {
    id: 'zirve',
    name: 'Palandöken · Kapıkaya',
    resort: 'Palandöken', difficulty: 'black', pisteNo: 'K', liftSide: 1, liftColor: 0xf2a81d,
    desc: 'Erzurum Palandöken Kapıkaya pistinin gerçek şekli: dik ve keskin dönüşlü.',
    half: 19, slope: 0.32, obstacles: 0.45,
    pts: chaikin(REAL_ROUTES.zirve, 3), // gerçek pistin şekli (OpenStreetMap)
    theme: { skyTop: 0xd2557a, sky: 0xffc9a8, fog: 0xf6dccb, mountains: 0x7d6f8a, forest: 0.8 },
  },
  {
    id: 'yilan',
    name: 'Uludağ · Kuşaklıkaya',
    resort: 'Uludağ', difficulty: 'black', pisteNo: 'KK', liftSide: -1, liftColor: 0x2aa36b,
    desc: 'Bursa Uludağ Kuşaklıkaya pistinin gerçek şekli: dik ve hızlı uzun kavisler.',
    half: 17, slope: 0.27, obstacles: 0.5,
    pts: chaikin(REAL_ROUTES.yilan, 3), // gerçek pistin şekli (OpenStreetMap)
    theme: { skyTop: 0x1d2f6b, sky: 0x6c87b8, fog: 0xa9b8d6, mountains: 0x4d5f86, forest: 1.3 },
  },
  {
    id: 'buzul',
    name: 'Erciyes · 1 No',
    resort: 'Erciyes', difficulty: 'black', pisteNo: 1, liftSide: 1, liftColor: 0x7b3fe4,
    desc: 'Kayseri Erciyes 1 Numaralı Pist\'in gerçek şekli: uzun, dar ve engelli.',
    half: 16, slope: 0.3, obstacles: 0.8,
    pts: chaikin(REAL_ROUTES.buzul, 3), // gerçek pistin şekli (OpenStreetMap)
    theme: { skyTop: 0x0f4a6e, sky: 0x8fd3e8, fog: 0xc4e9f2, mountains: 0x557f99, forest: 1.1 },
  },
];

export function getMap(id) { return MAPS.find((m) => m.id === id) || MAPS[0]; }

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function buildTrack(map) {
  const P = map.pts;
  const n = P.length;
  const get = (i) => {
    if (i < 0) return [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]];
    if (i >= n) return [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]];
    return P[i];
  };
  const dense = [];
  const SUB = 40;
  for (let i = 0; i < n - 1; i++) {
    const p0 = get(i - 1), p1 = P[i], p2 = P[i + 1], p3 = get(i + 2);
    for (let s = 0; s < SUB; s++) {
      const t = s / SUB;
      dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  dense.push(P[n - 1]);
  const STEP = 2;
  const samples = [{ x: dense[0][0], z: dense[0][1] }];
  let acc = 0;
  for (let i = 1; i < dense.length; i++) {
    const a = dense[i - 1], b = dense[i];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let start = 0;
    while (acc + (seg - start) >= STEP) {
      start += STEP - acc;
      const t = start / seg;
      samples.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t });
      acc = 0;
    }
    acc += seg - start;
  }
  const N = samples.length;
  let d = 0;
  for (let i = 0; i < N; i++) {
    const a = samples[Math.max(0, i - 1)], b = samples[Math.min(N - 1, i + 1)], s = samples[i];
    let tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    s.tx = tx; s.tz = tz;
    s.nx = tz; s.nz = -tx; // sol taraf
    s.d = d; s.i = i;
    const nxt = samples[Math.min(N - 1, i + 1)];
    s.len = i < N - 1 ? Math.hypot(nxt.x - s.x, nxt.z - s.z) : STEP;
    d += i < N - 1 ? s.len : 0;
  }
  for (let i = 0; i < N; i++) {
    const a = samples[Math.max(0, i - 3)], b = samples[Math.min(N - 1, i + 3)];
    let da = Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz);
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    samples[i].curv = da / 12;
  }
  const track = {
    map, samples, N, length: d, half: map.half, width: map.half * 2, slope: map.slope,
    startD: 46, finishD: d - 70,
  };

  // ----- güçler: rotanın rastgele yerlerinde tek tek; her birinin türü belli -----
  const ri = rand(map.id.charCodeAt(1) * 977 + N);
  const TYPES = ['speed', 'ghost', 'bullet'];
  const boxes = [];
  for (let dd = 140; dd < d - 140; dd += 70 + ri() * 60) {
    const s = samples[Math.min(N - 1, Math.round(dd / STEP))];
    const lat = (ri() * 2 - 1) * (map.half - 5);
    boxes.push({ i: boxes.length, x: s.x + s.nx * lat, z: s.z + s.nz * lat, d: s.d, type: TYPES[boxes.length % 3], active: true });
  }
  // türleri karıştır
  for (let k = boxes.length - 1; k > 0; k--) { const j = Math.floor(ri() * (k + 1)); const t = boxes[k].type; boxes[k].type = boxes[j].type; boxes[j].type = t; }
  track.boxes = boxes;

  // ----- engeller (ağaç ve kaya) -----
  const r = rand(map.id.charCodeAt(0) * 131 + N);
  const obstacles = [];
  const want = Math.round((track.finishD - 120) / 26 * map.obstacles);
  let tries = 0;
  while (obstacles.length < want && tries < want * 40) {
    tries++;
    const dd = 120 + r() * (track.finishD - 150);
    const s = samples[Math.min(N - 1, Math.round(dd / STEP))];
    const lat = (r() * 2 - 1) * (map.half - 3);
    const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
    if (obstacles.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 11 * 11)) continue;
    if (boxes.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 8 * 8)) continue;
    const rock = r() < 0.3;
    obstacles.push({ x, z, r: rock ? 1.4 + r() * 0.9 : 1.1, rock, s: 0.8 + r() * 0.5, rot: r() * 6.28 });
  }
  track.obstacles = obstacles;
  // hızlı arama için ızgara
  const CELL = 12;
  const grid = new Map();
  obstacles.forEach((o, i) => {
    const k = `${Math.floor(o.x / CELL)},${Math.floor(o.z / CELL)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  track.obstaclesNear = (x, z) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    const out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = grid.get(`${cx + i},${cz + j}`);
      if (l) for (const k of l) out.push(obstacles[k]);
    }
    return out;
  };

  buildHeights(track);
  return track;
}

// ----- arazi yüksekliği -----
// eğim dışındaki kısım: vadi duvarları, tümsekler ve uzakta sarp dağ sırtları
function sideHeight(track, lat, x, z) {
  const ex = Math.max(0, Math.abs(lat) - track.half);
  const bumps = 1.2 * Math.sin(x * 0.045) * Math.sin(z * 0.038) + 0.5 * Math.sin(x * 0.12 + z * 0.09);
  const far = Math.min(1, Math.max(0, (ex - 25) / 90));
  const ridges = far > 0 ? ridged(x * 0.006, z * 0.006) * 70 * far + fbm(x * 0.02, z * 0.02) * 10 * far : 0;
  return ex * 0.28 + ex * ex * 0.0035 + bumps * (0.5 + Math.min(1, ex / 20) * 2.5) + ridges;
}

function hash2(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z);
  const u = x - i, v = z - j;
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return (a + (b - a) * su) * (1 - sv) + (c + (d - c) * su) * sv; // 0..1
}
export function fbm(x, z) {
  let s = 0, a = 0.5, f = 1;
  for (let o = 0; o < 4; o++) { s += (vnoise(x * f, z * f) - 0.5) * a; f *= 2.03; a *= 0.5; }
  return s * 2; // ~ -1..1
}
function ridged(x, z) {
  let s = 0, a = 0.55, f = 1;
  for (let o = 0; o < 4; o++) { const n = 1 - Math.abs(vnoise(x * f, z * f) * 2 - 1); s += n * n * a; f *= 2.1; a *= 0.5; }
  return s; // 0..~1
}

function smoothField(F, nx, nz, passes) {
  const T = new Float32Array(F.length);
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < nz; j++) {
      const r = j * nx;
      for (let i = 0; i < nx; i++) {
        const a = F[r + Math.max(0, i - 1)], b = F[r + i], c = F[r + Math.min(nx - 1, i + 1)];
        T[r + i] = (i === 0 || i === nx - 1) ? b : (a + 2 * b + c) / 4;
      }
    }
    for (let j = 0; j < nz; j++) {
      const r = j * nx, ru = Math.max(0, j - 1) * nx, rd = Math.min(nz - 1, j + 1) * nx;
      for (let i = 0; i < nx; i++) {
        F[r + i] = (j === 0 || j === nz - 1) ? T[r + i] : (T[ru + i] + 2 * T[r + i] + T[rd + i]) / 4;
      }
    }
  }
}

function buildHeights(track) {
  const { samples, N } = track;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of samples) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z); }
  const M = 230;
  minX -= M; maxX += M; minZ -= M; maxZ += M;
  const C = 6;
  const nx = Math.ceil((maxX - minX) / C) + 1, nz = Math.ceil((maxZ - minZ) / C) + 1;
  const H = new Float32Array(nx * nz);
  const LAT = new Float32Array(nx * nz);
  const D = new Float32Array(nx * nz);
  const SIDE = new Float32Array(nx * nz);
  let hint = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = minX + i * C, z = minZ + j * C;
      const loc = locate(track, x, z, hint, true);
      hint = loc.i;
      const dd = loc.s.d + loc.along; // uçların ötesine de eğim devam etsin
      D[j * nx + i] = dd;
      SIDE[j * nx + i] = sideHeight(track, loc.lat, x, z);
      LAT[j * nx + i] = Math.abs(loc.lat);
    }
  }
  // Keskin virajların iç tarafında en yakın rota noktası bir koldan diğerine
  // atlar ve arazide uçurum oluşur. Rota mesafesi alanını yumuşatınca iniş
  // her yerde pürüzsüz olur (düz bölgelerde eğim değişmez).
  smoothField(D, nx, nz, 120);
  for (let k = 0; k < H.length; k++) H[k] = -D[k] * track.slope + SIDE[k];
  track.grid = { minX, minZ, C, nx, nz, H, LAT };
  track.heightAt = (x, z) => {
    let fx = (x - minX) / C, fz = (z - minZ) / C;
    fx = Math.max(0, Math.min(nx - 1.001, fx)); fz = Math.max(0, Math.min(nz - 1.001, fz));
    const i = Math.floor(fx), j = Math.floor(fz);
    const u = fx - i, v = fz - j;
    const a = H[j * nx + i], b = H[j * nx + i + 1], c = H[(j + 1) * nx + i], e = H[(j + 1) * nx + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + e * u) * v;
  };
}

// Bir noktanın rota üzerindeki yeri: en yakın örnek, ileri mesafe, yanal sapma
export function locate(track, x, z, hint = 0, wide = false) {
  const { samples, N } = track;
  let best = -1, bd = Infinity;
  const W = wide ? 12 : 30;
  for (let k = -W; k <= W; k++) {
    const i = hint + k;
    if (i < 0 || i >= N) continue;
    const s = samples[i];
    const dd = (x - s.x) ** 2 + (z - s.z) ** 2;
    if (dd < bd) { bd = dd; best = i; }
  }
  const edge = best === hint - W || best === hint + W;
  if (edge || bd > (track.half * 1.6) ** 2) {
    // kaba tarama + incelt
    for (let i = 0; i < N; i += 6) {
      const s = samples[i];
      const dd = (x - s.x) ** 2 + (z - s.z) ** 2;
      if (dd < bd) { bd = dd; best = i; }
    }
    const c = best;
    for (let i = Math.max(0, c - 6); i <= Math.min(N - 1, c + 6); i++) {
      const s = samples[i];
      const dd = (x - s.x) ** 2 + (z - s.z) ** 2;
      if (dd < bd) { bd = dd; best = i; }
    }
  }
  let s = samples[best];
  let along = (x - s.x) * s.tx + (z - s.z) * s.tz;
  if (along < 0 && best > 0) {
    best -= 1;
    s = samples[best];
    along = (x - s.x) * s.tx + (z - s.z) * s.tz;
  }
  const lat = (x - s.x) * s.nx + (z - s.z) * s.nz;
  const dClamped = s.d + Math.max(0, Math.min(s.len, along));
  return { i: best, along, lat, d: dClamped, s };
}
