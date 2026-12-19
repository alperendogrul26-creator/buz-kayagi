// Haritalar: kapalı devre pistler. Kontrol noktalarından Catmull-Rom eğrisi oluşturulur.

function polar(n, rFn, sx = 1, sz = 1) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = rFn(a);
    pts.push([Math.cos(a) * r * sx, Math.sin(a) * r * sz]);
  }
  return pts;
}

export const MAPS = [
  {
    id: 'gol',
    name: 'Buz Gölü',
    desc: 'Geniş, az virajlı, çok hızlı. Isınmak için ideal.',
    width: 26,
    pts: polar(14, (a) => 190 + 18 * Math.sin(2 * a + 0.6), 1, 0.6),
    theme: { sky: 0xa9d6ff, fog: 0xd6ebff, ground: 0xf3f8ff, ice: ['#bfe6ff', '#9fd3f5'], bank: 0xffffff, trees: 120, mountains: 0x8aa7c4 },
  },
  {
    id: 'orman',
    name: 'Çam Ormanı',
    desc: 'Bol virajlı, kıvrım kıvrım. Drift ustalarına.',
    width: 21,
    pts: polar(40, (a) => 170 + 36 * Math.sin(3 * a) + 18 * Math.sin(5 * a + 1.3), 1.1, 0.95),
    theme: { sky: 0x9cc6e8, fog: 0xcfe2f2, ground: 0xeef5fb, ice: ['#c9ecff', '#a6d6f2'], bank: 0xf8fbff, trees: 420, mountains: 0x6f8fae },
  },
  {
    id: 'zirve',
    name: 'Keskin Zirve',
    desc: 'Uzun düzlükler, az ama çok keskin virajlar. Fren şart!',
    width: 20,
    pts: [
      [-220, -125], [-60, -127], [110, -125], [195, -120], [235, -98], [228, -62],
      [100, -38], [66, -10], [100, 16], [215, 40], [245, 70], [228, 102], [190, 112],
      [40, 115], [-120, 117], [-210, 114], [-246, 88], [-236, 52], [-130, 28], [-98, 0], [-130, -24],
      [-235, -54], [-258, -98],
    ],
    theme: { sky: 0xffc9a8, fog: 0xf6dccb, ground: 0xfff6f0, ice: ['#d4ecff', '#b5d9f2'], bank: 0xffffff, trees: 90, mountains: 0x7d6f8a },
  },
  {
    id: 'yilan',
    name: 'Yılan Geçidi',
    desc: 'Dar ve zikzaklı. Her virajda drift, her düzlükte boost.',
    width: 18,
    pts: polar(72, (a) => 185 + 40 * Math.sin(7 * a), 1.15, 1),
    theme: { sky: 0x6c87b8, fog: 0xa9b8d6, ground: 0xe6eef8, ice: ['#b7e3ff', '#8cc6ee'], bank: 0xeef4ff, trees: 260, mountains: 0x4d5f86 },
  },
];

export function getMap(id) { return MAPS.find((m) => m.id === id) || MAPS[0]; }

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Pisti örnekler: her ~2 birimde bir nokta; teğet, normal ve kümülatif mesafe.
export function buildTrack(map) {
  const P = map.pts;
  const n = P.length;
  const dense = [];
  const SUB = 60;
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    for (let s = 0; s < SUB; s++) {
      const t = s / SUB;
      dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  // yay uzunluğuna göre yeniden örnekle
  const STEP = 2;
  const samples = [];
  let acc = 0;
  let total = 0;
  samples.push({ x: dense[0][0], z: dense[0][1] });
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    let seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let start = 0;
    while (acc + (seg - start) >= STEP) {
      const need = STEP - acc;
      start += need;
      const t = start / seg;
      samples.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t });
      acc = 0;
    }
    acc += seg - start;
    total += seg;
  }
  // son nokta başlangıca çok yakınsa at
  const last = samples[samples.length - 1];
  if (Math.hypot(last.x - samples[0].x, last.z - samples[0].z) < STEP * 0.6) samples.pop();
  const N = samples.length;
  let d = 0;
  for (let i = 0; i < N; i++) {
    const a = samples[(i - 1 + N) % N], b = samples[(i + 1) % N], s = samples[i];
    let tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    s.tx = tx; s.tz = tz;
    s.nx = tz; s.nz = -tx; // sol taraf (ileri yönüne bakarken)
    s.d = d;
    s.i = i;
    const nxt = samples[(i + 1) % N];
    s.len = Math.hypot(nxt.x - s.x, nxt.z - s.z);
    d += s.len;
  }
  // eğrilik (görsel/bot için)
  for (let i = 0; i < N; i++) {
    const a = samples[(i - 3 + N) % N], b = samples[(i + 3) % N];
    let da = Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz);
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    samples[i].curv = da / 12;
  }
  const track = { map, samples, N, length: d, width: map.width, half: map.width / 2 };

  // Eşya kutuları: pistin belli noktalarında enine sıralar
  const boxes = [];
  for (const f of [0.2, 0.52, 0.78]) {
    const s = samples[Math.floor(f * N)];
    const cnt = map.width > 22 ? 5 : 4;
    for (let k = 0; k < cnt; k++) {
      const lat = (k - (cnt - 1) / 2) * (map.width * 0.7 / (cnt - 1));
      boxes.push({ i: boxes.length, x: s.x + s.nx * lat, z: s.z + s.nz * lat, active: true });
    }
  }
  track.boxes = boxes;
  return track;
}

// Bir noktanın pist üzerindeki yerini bul (en yakın örnek, ileri mesafe, yanal sapma)
export function locate(track, x, z, hint = 0) {
  const { samples, N } = track;
  let best = -1, bd = Infinity;
  for (let k = -30; k <= 30; k++) {
    const i = (hint + k + N) % N;
    const s = samples[i];
    const dd = (x - s.x) ** 2 + (z - s.z) ** 2;
    if (dd < bd) { bd = dd; best = i; }
  }
  if (bd > (track.width * 1.6) ** 2) {
    for (let i = 0; i < N; i++) {
      const s = samples[i];
      const dd = (x - s.x) ** 2 + (z - s.z) ** 2;
      if (dd < bd) { bd = dd; best = i; }
    }
  }
  let s = samples[best];
  let along = (x - s.x) * s.tx + (z - s.z) * s.tz;
  if (along < 0) {
    best = (best - 1 + N) % N;
    s = samples[best];
    along = (x - s.x) * s.tx + (z - s.z) * s.tz;
  }
  const lat = (x - s.x) * s.nx + (z - s.z) * s.nz;
  return { i: best, along, lat, d: s.d + Math.max(0, Math.min(s.len, along)), s };
}
