import { REAL_ROUTES } from './realroutes.js';
import { bitir } from './adim.js';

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
    kivrim: { a: 11, l: 230 }, half: 22, slope: 0.24, obstacles: 0.35,
    pts: chaikin(REAL_ROUTES.kartal, 3), // gerçek pistin şekli (OpenStreetMap)
    vadi: { a: 0.2, b: 0.0016, c: 0, d: 0, sirt: 34 },
    theme: { skyTop: 0x2f7fe0, sky: 0xa9d6ff, fog: 0xd7ecff, mountains: 0x7f9dbd, forest: 2.1 },
  },
  {
    id: 'orman',
    name: 'Sarıkamış · 7 No',
    resort: 'Sarıkamış', difficulty: 'red', pisteNo: 7, liftSide: -1, liftColor: 0xd23b2b,
    desc: 'Sarıkamış 7 Numaralı Pist\'in gerçek şekli, sarıçam ormanında.',
    kivrim: { a: 13, l: 210 }, half: 17, slope: 0.25, obstacles: 0.65,
    pts: chaikin(REAL_ROUTES.orman, 3), // gerçek pistin şekli (OpenStreetMap)
    vadi: { a: 0.12, b: 0.0009, c: 0, d: 0, sirt: 16 },
    theme: { skyTop: 0x3a78c2, sky: 0x9cc6e8, fog: 0xcfe2f2, mountains: 0x6f8fae, forest: 2.9 },
  },
  {
    id: 'zirve',
    name: 'Palandöken · Kapıkaya',
    resort: 'Palandöken', difficulty: 'black', pisteNo: 'K', liftSide: 1, liftColor: 0xf2a81d,
    desc: 'Erzurum Palandöken Kapıkaya pistinin gerçek şekli: dik ve keskin dönüşlü.',
    kivrim: { a: 13, l: 210 }, half: 22, slope: 0.32, obstacles: 0.45,
    pts: chaikin(REAL_ROUTES.zirve, 3), // gerçek pistin şekli (OpenStreetMap)
    vadi: { a: 0.1, b: 0.001, c: 0.24, d: 0.0024, sirt: 60 },
    theme: { skyTop: 0xd2557a, sky: 0xffc9a8, fog: 0xf6dccb, mountains: 0x7d6f8a, forest: 0.35 },
  },
  {
    id: 'yilan',
    name: 'Uludağ · Kuşaklıkaya',
    resort: 'Uludağ', difficulty: 'black', pisteNo: 'KK', liftSide: -1, liftColor: 0x2aa36b,
    desc: 'Bursa Uludağ Kuşaklıkaya pistinin gerçek şekli: dik ve hızlı uzun kavisler.',
    half: 17, slope: 0.27, obstacles: 0.5,
    pts: chaikin(REAL_ROUTES.yilan, 3), // gerçek pistin şekli (OpenStreetMap)
    theme: { skyTop: 0x050b20, sky: 0x101c3c, fog: 0x15233f, mountains: 0x1c2a48, forest: 1.1 },
  },
  {
    id: 'buzul',
    name: 'Erciyes · 1 No',
    resort: 'Erciyes', difficulty: 'black', pisteNo: 1, liftSide: 1, liftColor: 0x7b3fe4,
    desc: 'Kayseri Erciyes 1 Numaralı Pist\'in gerçek şekli: uzun, dar ve engelli.',
    kivrim: { a: 11, l: 190 }, half: 18, slope: 0.3, obstacles: 0.8,
    pts: chaikin(REAL_ROUTES.buzul, 3), // gerçek pistin şekli (OpenStreetMap)
    vadi: { a: 0.08, b: 0.0007, c: 0, d: 0, sirt: 12 },
    gol: true, // bitişin altında donmuş göl
    theme: { skyTop: 0x0f4a6e, sky: 0x8fd3e8, fog: 0xc4e9f2, mountains: 0x557f99, forest: 0.06 },
  },
];

// Kurgusal haritalar: (uzunluk m, dönüş derece) parçalarından rota
function pathFrom(segs, step = 30) {
  const pts = [[0, 0]];
  let a = 0, x = 0, z = 0;
  for (const [len, turn] of segs) {
    const n = Math.max(1, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      a += (turn * Math.PI / 180) / n;
      x += Math.sin(a) * (len / n); z += Math.cos(a) * (len / n);
      pts.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
    }
  }
  return pts;
}
MAPS.push(
  {
    id: 'park',
    name: 'Kar Parkı · Freestyle',
    resort: 'Kar Parkı', difficulty: 'blue', pisteNo: 'FP', liftSide: 1, liftColor: 0xff3d6e,
    desc: 'Geniş ve rampalarla dolu serbest stil parkı: takla ve altın cenneti.',
    kivrim: { a: 11, l: 250 }, half: 28, slope: 0.22, obstacles: 0.2, ramps: 5, bigRamps: 0.6, coinGap: 40, rampCurv: 0.03,
    pts: chaikin(pathFrom([[260, 0], [300, 25], [280, -40], [320, 30], [300, -20], [340, 35], [300, -30], [280, 10]]), 3),
    vadi: { a: 0.16, b: 0.0016, c: 0, d: 0, sirt: 40 },
    theme: { skyTop: 0x2a86ff, sky: 0xbfe2ff, fog: 0xe2f1ff, mountains: 0x8aa8c6, forest: 0.45 },
  },
  {
    id: 'kanyon',
    name: 'Gün Batımı Kanyonu',
    resort: 'Kanyon', difficulty: 'black', pisteNo: 'GK', liftSide: -1, liftColor: 0xff7a1a,
    desc: 'Dar ve dik kanyon: zikzak virajlar, sivri kayalar, gün batımı.',
    half: 15, slope: 0.31, obstacles: 0.7, ramps: 1.5, rockShare: 0.7,
    pts: chaikin(pathFrom([[180, 0], [70, 95], [120, 0], [70, -100], [110, 0], [65, 105], [120, 0], [70, -95], [150, 0], [60, 80], [100, 0], [70, -90], [160, 0], [65, 85], [130, 0], [70, -90], [140, 0], [60, 70], [220, 0]], 15), 3),
    vadi: { a: 0.75, b: 0.006, c: 0, d: 0, sirt: 95 },
    theme: { skyTop: 0xd2557a, sky: 0xffc9a8, fog: 0xf6dccb, mountains: 0x7d5f6a, forest: 0.22 },
  },
  {
    id: 'firtina',
    name: 'Tipi Vadisi',
    resort: 'Tipi Vadisi', difficulty: 'red', pisteNo: 'TV', liftSide: 1, liftColor: 0x00b8c4,
    desc: 'Uzun kavisli vadi: buz blokları, rampalar ve bol altın.',
    kivrim: { a: 9, l: 200 }, half: 20, slope: 0.27, obstacles: 0.55, ramps: 2.5, coinGap: 45,
    pts: chaikin(pathFrom([[250, 0], [140, -60], [200, 0], [140, 65], [220, 0], [150, -70], [180, 0], [150, 60], [240, 0], [130, -75], [200, 0], [140, 70], [260, 0]], 20), 3),
    theme: { skyTop: 0x1d4f7a, sky: 0x9fc4dc, fog: 0xd0e2ee, mountains: 0x5a7590, forest: 1.4 },
  },
);

// Tek oyunculu bölümler için harita türevleri ("kartal@L3" gibi): aynı rota, farklı ayarlar
const VARIANTS = new Map();
export function registerVariant(key, baseId, over) {
  const base = MAPS.find((m) => m.id === baseId) || MAPS[0];
  VARIANTS.set(key, { ...base, ...over, seed: over.seed || key });
  return key;
}
// Yarış ayarı: kurucunun seçtiği hız ve engel miktarı. Aynı ayar her telefonda aynı pisti üretir.
export const SPEEDS = [{ id: 'rahat', name: 'Rahat', k: 0.8 }, { id: 'normal', name: 'Normal', k: 1 }, { id: 'hizli', name: 'Hızlı', k: 1.15 }];
export const OBSTACLES = [{ id: 'az', name: 'Az', k: 0.45 }, { id: 'normal', name: 'Normal', k: 1 }, { id: 'cok', name: 'Çok', k: 1.5 }];
const pick = (list, id) => list.find((x) => x.id === id) || list.find((x) => x.id === 'normal');
export function tuneMap(map, speed, obst) {
  return { ...map, speedK: (map.speedK || 1) * pick(SPEEDS, speed).k, obstacles: map.obstacles * pick(OBSTACLES, obst).k };
}
// Rotanın virajlarını sertleştirir (k > 1) ya da yumuşatır (k < 1): uzunluk aynı kalır,
// her parçanın yönü rotanın ortalama yönüne göre k oranında açılır.
export function bendRoute(pts, k) {
  const segs = [];
  let a = 0, sum = 0, total = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1], len = Math.hypot(dx, dz);
    let da = Math.atan2(dx, dz) - a;
    da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2; // yön sürekli kalsın
    a += da;
    segs.push([a, len]); sum += a * len; total += len;
  }
  const mean = sum / total;
  let [x, z] = pts[0];
  const out = [[x, z]];
  for (const [h, len] of segs) { const b = mean + (h - mean) * k; x += Math.sin(b) * len; z += Math.cos(b) * len; out.push([x, z]); }
  return out;
}
export function getMap(id) { return VARIANTS.get(id) || MAPS.find((m) => m.id === id) || MAPS[0]; }
function hashStr(t) { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }
function seedC(map, k) { return map.seed ? (hashStr(map.seed + k) % 997) + 1 : map.id.charCodeAt(k); }

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Düz giden yerlere geniş S virajları ekler; zaten kıvrılan yerlere, çıkışa ve bitişe dokunmaz. kv: { a: genlik m, l: dalga boyu m }
function kivir(S, kv, STEP) {
  const n = S.length, yon = [], top = [0];
  for (let i = 0; i < n; i++) { const a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; yon.push([(b.x - a.x) / l, (b.z - a.z) / l]); }
  for (let i = 0; i < n; i++) { const a = yon[Math.max(0, i - 4)], b = yon[Math.min(n - 1, i + 4)]; top.push(top[i] + Math.min(0.03, Math.abs(Math.asin(Math.max(-1, Math.min(1, a[0] * b[1] - a[1] * b[0]))) / 16))); }
  const yum = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, W = 45;
  const P = S.map((s, i) => {
    const a = Math.max(0, i - W), b = Math.min(n, i + W), c = (top[b] - top[a]) / (b - a), d = i * STEP;
    const k = yum((d - 110) / 120) * yum(((n - 1) * STEP - 150 - d) / 120) * (1 - yum((c - 0.003) / 0.007));
    const o = kv.a * k * Math.sin((d - 110) / kv.l * 6.2832);
    return { x: s.x + yon[i][1] * o, z: s.z - yon[i][0] * o };
  });
  const out = [P[0]]; let acc = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], seg = Math.hypot(b.x - a.x, b.z - a.z); let st = 0;
    while (acc + seg - st >= STEP) { st += STEP - acc; const t = st / seg; out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }); acc = 0; }
    acc += seg - st;
  }
  return out;
}

// Başlangıç dizilimi: herkes aynı çizgide, kendi kapağının arkasında (kayak kros düzeni). Ortadaki kulvarlar önce dolar.
export const START = { back: 8, lane: 3.2, lanes: 8 };
export const startLat = (grid) => ((grid % 2 ? 1 : -1) * (Math.floor((grid % START.lanes) / 2) + 0.5)) * START.lane;

export const buildTrack = (map) => bitir(trackSteps(map));
export function* trackSteps(map) {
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
  let samples = [{ x: dense[0][0], z: dense[0][1] }];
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
  if (map.kivrim) samples = kivir(samples, map.kivrim, STEP);
  const N = samples.length;
  let d = 0;
  // (kıvrım eklenmişse örnekler aşağıda aynı adımla yeniden dizilmiştir)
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
    speedK: map.speedK || 1, // hız çarpanı (1 = normal)
  };

  // ----- güçler: rotanın rastgele yerlerinde tek tek; her birinin türü belli -----
  const ri = rand(seedC(map, 1) * 977 + N);
  const TYPES = map.items || ['speed', 'ghost', 'bullet'];
  const boxes = [];
  const bg = map.boxGap || 70;
  for (let dd = 140; dd < d - 140; dd += bg + ri() * bg * 0.85) {
    const s = samples[Math.min(N - 1, Math.round(dd / STEP))];
    const lat = (ri() * 2 - 1) * (map.half - 5);
    boxes.push({ i: boxes.length, x: s.x + s.nx * lat, z: s.z + s.nz * lat, d: s.d, type: TYPES[boxes.length % TYPES.length], active: true });
  }
  // türleri karıştır
  for (let k = boxes.length - 1; k > 0; k--) { const j = Math.floor(ri() * (k + 1)); const t = boxes[k].type; boxes[k].type = boxes[j].type; boxes[j].type = t; }
  if (map.mermisiz) for (const b of boxes) if (b.type === 'bullet') b.type = 'ghost'; // tek başına yarışta vurulacak rakip yok
  track.boxes = boxes;

  // ----- karlı rampalar: düz ve iniş alanı açık yerlerde -----
  const rr = rand(seedC(map, 2) * 613 + N * 7);
  const ramps = [];
  const perKm = map.ramps ?? 1.8;
  if (perKm > 0) {
    const gap = 1000 / perKm;
    for (let dd = 220 + rr() * 80; dd < d - 220; dd += gap * (0.75 + rr() * 0.5)) {
      // iniş alanı (ileride ~110 m) fazla kıvrılmasın
      let ok = true, maxC = 0;
      for (let k = -10; k <= 60; k++) {
        const c = Math.abs(samples[Math.min(N - 1, Math.max(0, Math.round(dd / STEP) + k))].curv);
        maxC = Math.max(maxC, c);
      }
      if (maxC > (map.rampCurv ?? 0.02)) {
        // biraz ileride dene
        let found = false;
        for (let sh = 20; sh <= gap * 0.5 && !found; sh += 20) {
          let m2 = 0;
          for (let k = -10; k <= 60; k++) m2 = Math.max(m2, Math.abs(samples[Math.min(N - 1, Math.round((dd + sh) / STEP) + k)].curv));
          if (m2 <= (map.rampCurv ?? 0.02)) { dd += sh; found = true; }
        }
        ok = found;
      }
      if (!ok || dd > d - 220) continue;
      const big = rr() < (map.bigRamps ?? 0.35);
      const len = big ? 14 : 11, H = big ? 3.4 : 2.5, w = big ? 10 : 8.5;
      const lat = (rr() * 2 - 1) * Math.max(0, map.half - w / 2 - 3);
      const iL = Math.min(N - 1, Math.round(dd / STEP));
      const sL = samples[iL];
      // rampanın kendi doğrultusu: dudağın biraz gerisindeki rota yönü
      const sA = samples[Math.max(0, iL - Math.round(len / STEP))];
      let dx = sL.x - sA.x, dz = sL.z - sA.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const lx = sL.x + sL.nx * lat, lz = sL.z + sL.nz * lat; // dudak ortası
      if (boxes.some((b) => (b.x - lx) ** 2 + (b.z - lz) ** 2 < 16 * 16)) continue;
      ramps.push({ i: ramps.length, d: sL.d, lat, x0: lx - dx * len, z0: lz - dz * len, dx, dz, len, H, w, big });
    }
  }
  track.ramps = ramps;
  // rampa yüksekliği (temel araziye eklenir): dudağa doğru dikleşen iç bükey profil, arkası dik
  const RAMP_P = 1.7;
  track.rampAt = (x, z) => {
    for (const rp of ramps) {
      const rx = x - rp.x0, rz = z - rp.z0;
      const u = rx * rp.dx + rz * rp.dz;
      if (u < 0 || u > rp.len) continue;
      const v = rx * rp.dz - rz * rp.dx;
      if (Math.abs(v) > rp.w / 2) continue;
      return rp.H * Math.pow(u / rp.len, RAMP_P);
    }
    return 0;
  };
  track.rampNear = (x, z, pad = 0) => {
    for (const rp of ramps) {
      const rx = x - rp.x0, rz = z - rp.z0;
      const u = rx * rp.dx + rz * rp.dz, v = rx * rp.dz - rz * rp.dx;
      if (u > -pad && u < rp.len + pad && Math.abs(v) < rp.w / 2 + pad) return rp;
    }
    return null;
  };

  // ----- engeller: ağaçlar ve çeşitli kayalar -----
  // kaya türleri: iri granit (kaza), sivri bazalt kule (kaza), buz bloğu (kaza),
  // alçak yassı kaya. Ağaçlar hariç tüm kayaların üstünden zıplayarak geçilebilir.
  const ROCKS = [
    { kind: 'boulder', p: 0.32, r: [1.4, 1.9], h: 1.2 },
    { kind: 'slab', p: 0.34, r: [1.6, 2.1], h: 0.6 },
    { kind: 'spire', p: 0.17, r: [0.8, 1.0], h: 1.45 },
    { kind: 'ice', p: 0.17, r: [1.1, 1.4], h: 1.05 },
  ];
  const r = rand(seedC(map, 0) * 131 + N);
  const obstacles = [];
  const want = Math.round((track.finishD - 120) / 26 * map.obstacles);
  const nearRampZone = (dd, lat) => ramps.some((rp) => dd > rp.d - rp.len - 25 && dd < rp.d + 120 && Math.abs(lat - rp.lat) < rp.w / 2 + 9);
  let tries = 0;
  while (obstacles.length < want && tries < want * 40) {
    tries++;
    const dd = 120 + r() * (track.finishD - 150);
    const s = samples[Math.min(N - 1, Math.round(dd / STEP))];
    const lat = (r() * 2 - 1) * (map.half - 3);
    const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
    if (obstacles.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 11 * 11)) continue;
    if (boxes.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 8 * 8)) continue;
    if (nearRampZone(dd, lat)) continue;
    const rock = r() < (map.rockShare ?? 0.42);
    if (rock) {
      let q = r(), T = ROCKS[0];
      for (const t of ROCKS) { if (q < t.p) { T = t; break; } q -= t.p; }
      obstacles.push({ x, z, r: T.r[0] + r() * (T.r[1] - T.r[0]), rock: true, kind: T.kind, h: T.h, jumpable: true, s: 0.8 + r() * 0.5, rot: r() * 6.28 });
    } else obstacles.push({ x, z, r: 1.1, rock: false, kind: 'tree', h: 7, s: 0.8 + r() * 0.5, rot: r() * 6.28 });
  }
  // ----- ağaç seyreltme: pistteki ağaçlar görüşü kapatıyor ve oyunu zorlaştırıyor -----
  // Peş peşe iki ağaç arasında bölümün zorluğuna göre 125 m (kolay) ile 70 m (zor) boşluk kalır; kayaların yeri değişmez.
  const agacAra = 130 - 60 * Math.min(1, map.obstacles), tumEngel = obstacles.slice();
  const yolu = (o) => o.d ?? (o.d = samples[locate(track, o.x, o.z, 0).i].d);
  { let sonAgac = -1e9; const kalan = new Set();
    for (const o of obstacles.filter((q) => !q.rock).sort((a, b) => yolu(a) - yolu(b))) if (o.d - sonAgac >= agacAra) { kalan.add(o); sonAgac = o.d; }
    for (let i = obstacles.length - 1; i >= 0; i--) if (!obstacles[i].rock && !kalan.has(obstacles[i])) obstacles.splice(i, 1); }
  // ----- boş düzlükler: oyuncu birkaç saniyede bir karar versin -----
  // 60 metreden uzun boş yola sırayla dar geçit, iki yola ayıran ağaç adası ya da slalom konur
  track.kararlar = [];
  if (map.kararlar !== false) {
    const rk = rand(seedC(map, 2) * 271 + N * 5), kolay = map.obstacles < 0.35;
    const ev = [], dolu = (x, z, m) => obstacles.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < m * m) || boxes.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < (m + 1) ** 2) || !!track.rampNear(x, z, 6);
    for (const s of samples) if (Math.abs(s.curv) > 0.012) ev.push(s.d);
    for (const o of tumEngel) ev.push(yolu(o)); // seyreltilen ağaçların yeri yeniden doldurulmaz
    for (const rp of ramps) ev.push(rp.d - rp.len, rp.d + 95); // iniş alanı boş kalır
    ev.push(120, track.finishD - 60); ev.sort((a, b) => a - b);
    const koy = (dd, lat, kaya) => {
      const s = samples[Math.min(N - 1, Math.round(dd / STEP))], x = s.x + s.nx * lat, z = s.z + s.nz * lat;
      if (dolu(x, z, 4.5) || nearRampZone(dd, lat)) return;
      obstacles.push(kaya ? { x, z, r: 1.7, rock: true, kind: 'slab', h: 0.6, jumpable: true, s: 0.9 + rk() * 0.3, rot: rk() * 6.28 } : { x, z, r: 1.1, rock: false, kind: 'tree', h: 7, s: 0.75 + rk() * 0.4, rot: rk() * 6.28 });
    };
    let tur = Math.floor(rk() * 3), son = 0;
    for (let i = 1; i < ev.length; i++) {
      for (let a = Math.max(ev[i - 1], son); ev[i] - a > 60; a = son) {
        const m = a + Math.min(ev[i] - a, kolay ? 190 : 130) / 2, h = map.half; son = m + 28;
        track.kararlar.push({ d: m, tur: tur % 3 });
        if (tur % 3 === 0) { // dar geçit: iki yandan daralan ağaçlar, ortası açık
          const ac = kolay ? 9 : 7, kay = (rk() - 0.5) * h * 0.5;
          for (const sd of [1, -1]) { const l = kay + sd * ac; if (Math.abs(l) < h - 2) koy(m - 8, l, kolay); }
        } else if (tur % 3 === 1) { // ağaç adası: bir yan altın, öbür yan hız
          const kay = (rk() - 0.5) * h * 0.3; koy(m - 8, kay, false); if (!kolay) koy(m + 8, kay + 0.7, false);
        } else { // slalom: sağ, sol, sağ
          const g = Math.min(7, h * 0.4), k0 = rk() < 0.5 ? 1 : -1; for (let q = 0; q < 3; q++) koy(m - 18 + q * 18, (q % 2 ? -k0 : k0) * g * (0.5 + rk() * 0.5), kolay || q !== 1);
        }
        tur++;
      }
    }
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

  if (map.yalin) return track; // sunucu: yalnız rota ve engeller
  yield* buildHeights(track);
  // rampaları araziye ekle (fizik, görüntü ve uçuş hesabı aynı yüksekliği görür)
  const baseH = track.heightAt;
  track.groundAt = baseH;
  if (ramps.length) track.heightAt = (x, z) => baseH(x, z) + track.rampAt(x, z);

  // ----- altınlar: yolda sıra sıra, rampalardan sonra havada yay şeklinde -----
  const coins = [];
  if (map.coins !== false) {
    const rc = rand(seedC(map, 1) * 389 + N * 3);
    const clear = (x, z) => !obstacles.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + 2.2) ** 2) && !track.rampNear(x, z, 1.5);
    const every = map.coinGap ?? 55;
    for (let dd = 90; dd < track.finishD - 40; dd += every * (0.7 + rc() * 0.6)) {
      if (ramps.some((rp) => dd > rp.d - rp.len - 30 && dd < rp.d + 90)) continue;
      const n = 6 + Math.floor(rc() * 6);
      const lat0 = (rc() * 2 - 1) * (map.half - 5);
      const lat1 = Math.max(-(map.half - 4), Math.min(map.half - 4, lat0 + (rc() < 0.5 ? 0 : (rc() * 2 - 1) * 10)));
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1);
        const s = samples[Math.min(N - 1, Math.round((dd + k * 4) / STEP))];
        const lat = lat0 + (lat1 - lat0) * t;
        const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
        if (!clear(x, z)) continue;
        coins.push({ x, z, y: baseH(x, z) + 1.1, air: false });
      }
    }
    // rampanın uçuş yayı (normal hızda ~50 m/s ile atlayışın tahmini yolu)
    for (const rp of ramps) {
      const v = 50 * track.speedK, a = Math.atan(RAMP_P * rp.H / rp.len), gN = 36 * Math.cos(Math.atan(map.slope));
      const lx = rp.x0 + rp.dx * rp.len, lz = rp.z0 + rp.dz * rp.len;
      for (let t = 0.12; t < 1.3; t += 0.11) {
        const along = v * Math.cos(a) * t;
        const hN = rp.H + v * Math.sin(a) * t - 0.5 * gN * t * t;
        if (hN < 1) break;
        const x = lx + rp.dx * along, z = lz + rp.dz * along;
        coins.push({ x, z, y: baseH(x, z) + hN + 0.9, air: true });
      }
    }
  }
  track.coins = coins;
  return track;
}

// ----- arazi yüksekliği -----
// eğim dışındaki kısım: vadi duvarları, tümsekler ve uzakta sarp dağ sırtları
// map.vadi: a, b yamacın eğimi ve kavisi; c, d sol yamacı yükseltip sağ yamacı aşağı indirir; sirt uzak sırtların boyu
const VADI = { a: 0.28, b: 0.0035, c: 0, d: 0, sirt: 70 };
// Pistin enine kesiti: ortası hafif çukur, kenara doğru kalkar; virajda dış kenar daha yüksektir. Çıkış ve bitiş düzlüğü düz kalır.
// Fizik ve görüntü aynı yüksekliği görür: kenarda kayakçı hafifçe ortaya akar, viraja yaslanır.
const CANAK = { boy: 0.105, yatis: 2.7, enCok: 0.075, dus: 55 }; // kenar yüksekliği = pist yarı eni x boy; yatış = viraj kavisi x yatis
const yum01 = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function kesit(track) {
  const { samples, N } = track; let c = samples.map((s) => s.curv);
  for (let p = 0; p < 2; p++) { const W = 14, o = c; let t = 0; c = new Array(N); for (let k = -W; k <= W; k++) t += o[Math.max(0, k)]; for (let i = 0; i < N; i++) { c[i] = t / (2 * W + 1); t += o[Math.min(N - 1, i + W + 1)] - o[Math.max(0, i - W)]; } } // 30 m'lik yumuşatma: yatış birden başlamaz
  for (let i = 0; i < N; i++) { const s = samples[i]; s.duz = yum01(track.startD + 12, track.startD + 70, s.d) * (1 - yum01(track.finishD - 85, track.finishD - 25, s.d)); s.yatis = Math.max(-CANAK.enCok, Math.min(CANAK.enCok, c[i] * CANAK.yatis)) * s.duz; s.kavis = c[i]; }
}
function canak(track, s, lat) {
  const h = track.half, q = Math.max(-1, Math.min(1, lat / h)), ex = Math.max(0, Math.abs(lat) - h);
  return CANAK.boy * h * Math.abs(q * q * q) * s.duz - s.yatis * q * h * (1 - yum01(8, CANAK.dus, ex));
}
function sideHeight(track, lat, x, z) {
  const v = track.map.vadi || VADI;
  const ex = Math.max(0, Math.abs(lat) - track.half);
  const bumps = 1.2 * Math.sin(x * 0.045) * Math.sin(z * 0.038) + 0.5 * Math.sin(x * 0.12 + z * 0.09);
  const far = Math.min(1, Math.max(0, (ex - 25) / 90));
  const ridges = far > 0 ? ridged(x * 0.006, z * 0.006) * v.sirt * far + fbm(x * 0.02, z * 0.02) * v.sirt / 7 * far : 0;
  return ex * v.a + ex * ex * v.b + bumps * (0.5 + Math.min(1, ex / 20) * 2.5) + ridges;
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

function* buildHeights(track) {
  const { samples, N } = track;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of samples) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z); }
  const M = 230;
  minX -= M; maxX += M; minZ -= M; maxZ += M;
  const C = 6;
  const nx = Math.ceil((maxX - minX) / C) + 1, nz = Math.ceil((maxZ - minZ) / C) + 1;
  const H = new Float32Array(nx * nz);
  const LAT = new Float32Array(nx * nz);
  const YOL = new Float32Array(nx * nz * 2), IZ = new Uint16Array(nx * nz); // pist üstündeki yer (yana sapma, mesafe) ve en yakın rota örneği: zemin dokusu bunlarla döşenir
  const D = new Float32Array(nx * nz);
  const SIDE = new Float32Array(nx * nz);
  const yan = track.map.vadi && track.map.vadi.c ? new Float32Array(nx * nz) : null; // hangi yamaç: +1 sol, -1 sağ (viraj içlerinde yumuşatılır)
  let hint = 0;
  kesit(track);
  for (let j = 0; j < nz; j++) {
    if (j % 16 === 0) yield;
    for (let i = 0; i < nx; i++) {
      const x = minX + i * C, z = minZ + j * C;
      const loc = locate(track, x, z, hint, true);
      hint = loc.i;
      const dd = loc.s.d + loc.along; // uçların ötesine de eğim devam etsin
      D[j * nx + i] = dd;
      SIDE[j * nx + i] = sideHeight(track, loc.lat, x, z) + canak(track, loc.s, loc.lat);
      YOL[(j * nx + i) * 2] = loc.lat; YOL[(j * nx + i) * 2 + 1] = dd; IZ[j * nx + i] = loc.i;
      LAT[j * nx + i] = Math.abs(loc.lat);
      if (yan) yan[j * nx + i] = loc.lat < 0 ? 1 : -1;
    }
  }
  // Keskin virajların iç tarafında en yakın rota noktası bir koldan diğerine
  // atlar ve arazide uçurum oluşur. Rota mesafesi alanını yumuşatınca iniş
  // her yerde pürüzsüz olur (düz bölgelerde eğim değişmez).
  for (let p = 0; p < 120; p += 10) { yield; smoothField(D, nx, nz, 10); }
  if (yan) {
    for (let p = 0; p < 30; p += 10) { yield; smoothField(yan, nx, nz, 10); }
    const v = track.map.vadi;
    for (let k = 0; k < H.length; k++) { const ex = Math.max(0, LAT[k] - track.half - 3); SIDE[k] += yan[k] * (ex * v.c + ex * ex * v.d); }
  }
  for (let k = 0; k < H.length; k++) H[k] = -D[k] * track.slope + SIDE[k];
  // donmuş göl: bitişten sonra inen arazi gölün düzlüğünde biter
  if (track.map.gol) { const y = track.golY = -(track.length + 34) * track.slope; for (let k = 0; k < H.length; k++) if (H[k] < y) H[k] = y; }
  track.grid = { minX, minZ, C, nx, nz, H, LAT, YOL, IZ };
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
