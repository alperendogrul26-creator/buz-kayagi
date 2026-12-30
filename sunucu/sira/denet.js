// Hile denetimi: koşunun izi o günün pistinde gerçekten kayılmış olabilir mi? Dönen: null (olur) ya da neden (yazı).
// Oyunda en yüksek hız 46 m/sn, güçle 1,45 katıdır (sim.js); eğimle ölçülen en yüksek değer 70. Sınırlar bunun biraz üstünde:
// dürüst oyuncu takılmasın, ışınlanan ve oyunun izin verdiğinden hızlı giden geçemesin (ölçüm: README.md).
import { locate, trackSteps, getMap } from '../../public/js/tracks.js';
import { gunHaritasi } from '../../public/js/gunluk.js';
import { LEVELS, levelMapId } from '../../public/js/levels.js';

// no: gün numarası (sayı) ya da bölüm kimliği ('k1'); bilinmeyen bölümde null
export function pistKur(no) {
  const lv = typeof no === 'string' ? LEVELS.find((l) => l.id === no) : null; if (typeof no === 'string' && !lv) return null;
  const it = trackSteps({ ...getMap(lv ? levelMapId(lv) : gunHaritasi(no)), yalin: true }); let r; do r = it.next(); while (!r.done);
  return r.value;
}
export const SINIR = { ani: 76, sn3: 72, sn15: 66, ort: 61, yan: 6, agac: 6 }; // m/sn: 0,5 sn, 3 sn ve 15 sn'lik en yüksek ortalama hız, bütün koşunun ortalaması; pist dışına taşma (m), içinden geçilen ağaç
export function olc(v, ms, t) {
  const n = v.length / 5 | 0, K = t.speedK || 1, x = (i) => v[i * 5] / 10, z = (i) => v[i * 5 + 1] / 10, D = new Float64Array(n);
  let h = 0, yan = 0, geri = 0, agac = 0, son = null;
  for (let i = 0; i < n; i++) {
    const l = locate(t, x(i), z(i), h); h = l.i; D[i] = l.d; yan = Math.max(yan, Math.abs(l.lat) - t.half);
    if (i) geri = Math.max(geri, D[i - 1] - D[i]);
    for (const o of t.obstacles) if (!o.rock && o !== son && (o.x - x(i)) ** 2 + (o.z - z(i)) ** 2 < (o.r * 0.6) ** 2) { agac++; son = o; }
  }
  const enc = (w) => { let m = 0; for (let i = w; i < n; i++) { let u = 0; for (let k = i - w; k < i; k++) u += Math.hypot(x(k + 1) - x(k), z(k + 1) - z(k)); m = Math.max(m, u / w * 10); } return m / K; };
  return { n, eksik: ms / 100 - n, bas: D[0] - t.startD, son: t.finishD - D[n - 1], yan, geri, agac, ani: enc(5), sn3: enc(30), sn15: enc(Math.min(150, n - 1)), ort: (t.finishD - t.startD) / (ms / 1000) / K };
}
export function denetle(v, ms, t) {
  if (!v || !Number.isInteger(ms) || ms < 15000 || ms > 600000 || v.length < 500) return 'bicim';
  const o = olc(v, ms, t);
  if (o.eksik < -4 || o.eksik > 25) return 'uzunluk ' + o.eksik.toFixed(1);
  if (Math.abs(o.bas) > 12 || o.son > 15 || o.son < -3) return `uclar ${o.bas.toFixed(1)} ${o.son.toFixed(1)}`;
  if (o.yan > SINIR.yan) return 'yan ' + o.yan.toFixed(1);
  if (o.agac > SINIR.agac) return 'agac ' + o.agac;
  for (const k of ['ani', 'sn3', 'sn15', 'ort']) if (o[k] > SINIR[k]) return `${k} ${o[k].toFixed(1)}`;
  return null;
}
