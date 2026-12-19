// Haritalar: zirveden aşağı inen karlı yamaçlar.
// Rota bir eğriyle tanımlanır; arazi bu rotaya göre aşağı doğru eğimlidir.
// Rotanın dışı yükselen karlı yamaç ve sık ormandır, içinde ağaç/kaya engelleri vardır.

function wave(len, fn, step = 60) {
  const pts = [];
  for (let z = 0; z <= len; z += step) pts.push([fn(z), z]);
  return pts;
}

export const MAPS = [
  {
    id: 'yamac',
    name: 'Geniş Yamaç',
    desc: 'Geniş, az virajlı, az engelli. Çok hızlı.',
    half: 44, slope: 0.22, obstacles: 0.55,
    pts: wave(2600, (z) => 150 * Math.sin(z / 400) + 30 * Math.sin(z / 190 + 1)),
    theme: { sky: 0x8ec9ff, fog: 0xd7ecff, mountains: 0x7f9dbd, forest: 1 },
  },
  {
    id: 'orman',
    name: 'Çam Ormanı',
    desc: 'Bol virajlı, ağaçların arasından kıvrılarak iniş.',
    half: 36, slope: 0.24, obstacles: 1.25,
    pts: wave(2700, (z) => 80 * Math.sin(z / 150) + 35 * Math.sin(z / 75 + 1.3), 30),
    theme: { sky: 0x9cc6e8, fog: 0xcfe2f2, mountains: 0x6f8fae, forest: 1.6 },
  },
  {
    id: 'zirve',
    name: 'Keskin Zirve',
    desc: 'Uzun dik inişler, az ama çok keskin dönüşler.',
    half: 38, slope: 0.3, obstacles: 0.8,
    pts: [[0, 0], [0, 200], [0, 430], [-60, 480], [-190, 500], [-230, 540], [-215, 600], [-60, 880], [10, 950], [25, 1010],
      [-30, 1350], [-110, 1420], [-200, 1450], [-225, 1500], [-180, 1580], [0, 1880], [90, 1950], [110, 2010], [60, 2300], [40, 2600]],
    theme: { sky: 0xffc9a8, fog: 0xf6dccb, mountains: 0x7d6f8a, forest: 0.8 },
  },
  {
    id: 'yilan',
    name: 'Yılan Geçidi',
    desc: 'Sağa sola zikzak. Her virajda drift, her düzlükte boost.',
    half: 32, slope: 0.26, obstacles: 1.0,
    pts: wave(2500, (z) => 170 * Math.sin(z / 120), 20),
    theme: { sky: 0x6c87b8, fog: 0xa9b8d6, mountains: 0x4d5f86, forest: 1.3 },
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

  // ----- eşya kutuları -----
  const boxes = [];
  const boxRows = [0.16, 0.38, 0.6, 0.82];
  for (const f of boxRows) {
    const s = samples[Math.floor(f * N)];
    const cnt = 5;
    for (let k = 0; k < cnt; k++) {
      const lat = (k - (cnt - 1) / 2) * (map.half * 1.3 / (cnt - 1));
      boxes.push({ i: boxes.length, x: s.x + s.nx * lat, z: s.z + s.nz * lat, d: s.d, active: true });
    }
  }
  track.boxes = boxes;

  // ----- engeller (ağaç ve kaya) -----
  const r = rand(map.id.charCodeAt(0) * 131 + N);
  const obstacles = [];
  const want = Math.round((track.finishD - 120) / 26 * map.obstacles);
  let tries = 0;
  while (obstacles.length < want && tries < want * 40) {
    tries++;
    const dd = 120 + r() * (track.finishD - 150);
    if (boxRows.some((f) => Math.abs(dd - f * d) < 14)) continue;
    const s = samples[Math.min(N - 1, Math.round(dd / STEP))];
    const lat = (r() * 2 - 1) * (map.half - 3);
    const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
    if (obstacles.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 11 * 11)) continue;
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
function baseHeight(track, d, lat, x, z) {
  const ex = Math.max(0, Math.abs(lat) - track.half);
  const bumps = 1.2 * Math.sin(x * 0.045) * Math.sin(z * 0.038) + 0.5 * Math.sin(x * 0.12 + z * 0.09);
  return -d * track.slope + ex * 0.28 + ex * ex * 0.0035 + bumps * (0.5 + Math.min(1, ex / 20) * 2.5);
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
  let hint = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = minX + i * C, z = minZ + j * C;
      const loc = locate(track, x, z, hint, true);
      hint = loc.i;
      const dd = loc.s.d + loc.along; // uçların ötesine de eğim devam etsin
      H[j * nx + i] = baseHeight(track, dd, loc.lat, x, z);
      LAT[j * nx + i] = Math.abs(loc.lat);
    }
  }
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
