// Tek oyunculu bölümler: her birinin haritası, rakipleri ve görevi var.
// Görev türleri: race (ilk N'de bitir), tricks (N hareket), hits (N isabet), coins (N altın),
// time (süre altında bitir), clean (kazasız bitir), turbo (N drift turbosu), trickGold (taklalardan N altın)
import { MAPS, bendRoute, registerVariant } from './tracks.js';
import { cev } from './dil.js';

const L = (id, chap, name, base, over, bots, mission, reward) => ({ id, chap, name, base, over, bots, mission, reward });

export const LEVELS = [
  // 1. Bölüm: Kartalkaya — tanışma
  L('k1', 'Kartalkaya', 'İlk İniş', 'kartal', {}, 3, { type: 'race', n: 3 }, 60),
  L('k2', 'Kartalkaya', 'Altın Avcısı', 'kartal', { coinGap: 35 }, 2, { type: 'coins', n: 60 }, 80),
  L('k3', 'Kartalkaya', 'İlk Taklalar', 'kartal', { ramps: 7.5, bigRamps: 0.5 }, 2, { type: 'tricks', n: 5 }, 90),
  L('k4', 'Kartalkaya', 'Kartal Kupası', 'kartal', {}, 5, { type: 'race', n: 1 }, 120),
  // 2. Bölüm: Kar Parkı — serbest stil
  L('p1', 'Kar Parkı', 'Park Isınması', 'park', { ramps: 7.5 }, 2, { type: 'tricks', n: 8 }, 110),
  L('p2', 'Kar Parkı', '15 Takla', 'park', { ramps: 10, bigRamps: 0.8 }, 3, { type: 'tricks', n: 15 }, 180),
  L('p3', 'Kar Parkı', 'Büyük Hava', 'park', { ramps: 9, bigRamps: 1 }, 2, { type: 'trickGold', n: 150 }, 200),
  L('p4', 'Kar Parkı', 'Altın Yağmuru', 'park', { coinGap: 28 }, 3, { type: 'coins', n: 140 }, 170),
  // 3. Bölüm: Sarıkamış — atış
  L('s1', 'Sarıkamış', 'Nişancı', 'orman', { items: ['bullet'], boxGap: 45 }, 5, { type: 'hits', n: 5 }, 140),
  L('s2', 'Sarıkamış', 'Keskin Nişancı', 'orman', { items: ['bullet'], boxGap: 35 }, 7, { type: 'hits', n: 10 }, 220),
  L('s3', 'Sarıkamış', 'Orman Kupası', 'orman', {}, 6, { type: 'race', n: 1 }, 180),
  // 4. Bölüm: Palandöken — drift
  L('z1', 'Palandöken', 'Drift Ustası', 'zirve', {}, 3, { type: 'turbo', n: 4 }, 160),
  L('z2', 'Palandöken', 'Kazasız İniş', 'zirve', {}, 3, { type: 'clean' }, 190),
  L('z3', 'Palandöken', 'Zamana Karşı', 'zirve', {}, 0, { type: 'time', n: 52 }, 200),
  // 5. Bölüm: Gün Batımı Kanyonu
  L('c1', 'Gün Batımı Kanyonu', 'Kanyon Turu', 'kanyon', {}, 3, { type: 'race', n: 3 }, 180),
  L('c2', 'Gün Batımı Kanyonu', 'Yassı Kayalar', 'kanyon', { rockShare: 0.85 }, 2, { type: 'clean' }, 230),
  L('c3', 'Gün Batımı Kanyonu', 'Kanyon Nişancısı', 'kanyon', { items: ['bullet', 'speed'], boxGap: 40 }, 6, { type: 'hits', n: 6 }, 240),
  // 6. Bölüm: Uludağ
  L('u1', 'Uludağ', 'Uludağ Taklaları', 'yilan', { ramps: 9, bigRamps: 0.7 }, 3, { type: 'tricks', n: 10 }, 220),
  L('u2', 'Uludağ', 'Hız Rekoru', 'yilan', {}, 0, { type: 'time', n: 48 }, 250),
  L('u3', 'Uludağ', 'Uludağ Kupası', 'yilan', {}, 7, { type: 'race', n: 1 }, 280),
  // 7. Bölüm: Tipi Vadisi
  L('t1', 'Tipi Vadisi', 'Tipide Altın', 'firtina', { coinGap: 30 }, 4, { type: 'coins', n: 120 }, 260),
  L('t2', 'Tipi Vadisi', 'Vadi Akrobatı', 'firtina', { ramps: 6.5, bigRamps: 0.9 }, 4, { type: 'trickGold', n: 230 }, 300),
  // 8. Bölüm: Erciyes — final
  L('e1', 'Erciyes', 'Uzun Yol', 'buzul', {}, 5, { type: 'race', n: 3 }, 300),
  L('e2', 'Erciyes', 'Usta Turbo', 'buzul', {}, 4, { type: 'turbo', n: 8 }, 320),
  L('e3', 'Erciyes', 'Büyük Final', 'buzul', { ramps: 2.5 }, 7, { type: 'race', n: 1 }, 500),
];

// Kademeli zorluk: ilk bölüm yavaş, az engelli ve yumuşak virajlı; her bölümde biraz artar.
// speed: hız çarpanı, obst: engel sıklığı (haritalardaki obstacles ile aynı birim), bend: viraj sertliği,
// bot: en güçlü rakibin gücü (1 = oyuncunun son hızı), t: bölümün sırası (0 ilk .. 1 son), n: rakip sayısı; rakiplerin huyu denge.js'te
const SPEED = [0.8, 1.15], OBST = [0.16, 1.1];
export function levelDifficulty(lv) {
  const no = LEVELS.indexOf(lv), t = no / (LEVELS.length - 1);
  const mix = ([a, b]) => a + (b - a) * t;
  return { speed: mix(SPEED), obst: mix(OBST), bend: mix([0.92, 1.14]), bot: mix([0.86, 0.985]), t, no, n: lv.bots };
}
// Oyuncuya gösterilen tek zorluk değeri (1..10): hız ile engel sıklığının ortalaması
export function levelScore(lv) {
  const df = levelDifficulty(lv);
  const part = (v, [a, b]) => (v - a) / (b - a);
  return 1 + Math.round(9 * (part(df.speed, SPEED) + part(df.obst, OBST)) / 2);
}

// Süre yıldızı (sn): son hızında temiz süren bir oyuncunun derecesinden %3-6 geniş (ilk bölümler daha geniş); pistler değişirse yeniden ölçülür
const SURE = { k1: 61, k2: 58, k3: 57, k4: 56, p1: 59, p2: 60, p3: 59, p4: 57, s1: 53, s2: 53, s3: 51, z1: 49, z2: 51, z3: 49, c1: 45, c2: 43, c3: 49, u1: 45, u2: 42, u3: 42, t1: 48, t2: 48, e1: 76, e2: 78, e3: 74 };
export const hedefSure = (lv) => SURE[lv.id] || 70;

// tek: aynı pist, mermisiz (meydan okumada rakip yoktur)
export function levelMapId(lv, tek = false) {
  const base = MAPS.find((m) => m.id === lv.base), df = levelDifficulty(lv);
  return registerVariant((tek ? 'mt_' : 'lv_') + lv.id, lv.base, {
    ...lv.over, speedK: df.speed, obstacles: df.obst, pts: bendRoute(base.pts, df.bend), seed: 'lv_' + lv.id, mermisiz: tek,
  });
}

export function missionText(m) {
  switch (m.type) {
    case 'race': return m.n === 1 ? cev('Yarışı birinci bitir') : cev('İlk {0}\'te bitir', m.n);
    case 'tricks': return cev('{0} hareket (takla) yap ve bitir', m.n);
    case 'hits': return cev('Rakipleri en az {0} kez vur', m.n);
    case 'coins': return cev('En az {0} altın topla', m.n);
    case 'time': return cev('{0} saniyenin altında bitir', m.n);
    case 'clean': return cev('Hiç kaza yapmadan bitir');
    case 'turbo': return cev('{0} drift turbosu al', m.n);
    case 'trickGold': return cev('Taklalardan {0} altın kazan', m.n);
    default: return '';
  }
}

// Görevdeki ilerleme (HUD için) ve sonuç
export function missionProgress(m, r, st) {
  switch (m.type) {
    case 'tricks': return [r.tricks, m.n];
    case 'hits': return [r.hits, m.n];
    case 'coins': return [r.coinsGot, m.n];
    case 'turbo': return [r.turbos || 0, m.n];
    case 'trickGold': return [r.trickGold, m.n];
    case 'clean': return [r.crashes ? 0 : 1, 1];
    default: return null;
  }
}

export function evalMission(m, r, place, finished, timeMs) {
  if (!finished) return false;
  switch (m.type) {
    case 'race': return place <= m.n;
    case 'time': return timeMs != null && timeMs / 1000 < m.n;
    case 'clean': return !r.crashes;
    default: { const p = missionProgress(m, r); return p ? p[0] >= p[1] : false; }
  }
}
