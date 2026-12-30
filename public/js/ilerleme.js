// Oyuncunun ilerlemesi: bölüm yıldızları ve rekorları, hayalet koşu, günlük görevler, haftalık yol, arkadaş sıralaması.
// Hepsi telefonda saklanır (profile.js); sunucu yoktur.
import { cev } from './dil.js';
import { LEVELS, hedefSure } from './levels.js';

// ---------------- yıldız ve rekor ----------------
// 1: görev, 2: hedef sürenin altında, 4: kazasız
export const YILDIZ = [['Görevi tamamla', 1], ['{0} altında bitir', 2], ['Kaza yapmadan bitir', 4]];
export const yildizMaske = (lv, { bitti, gorev, ms, kaza }) => (bitti ? (gorev ? 1 : 0) | (ms / 1000 < hedefSure(lv) ? 2 : 0) | (kaza ? 0 : 4) : 0);
export const say = (m) => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1);
const kayit = (p, id) => p.levels[id] || {};
// eski kayıtta yalnız done var: görevi yapılmış bölüm bir yıldızla gelir
export const yildizi = (p, id) => { const k = kayit(p, id); return k.y ?? (k.done ? 1 : 0); };
export const toplamYildiz = (p) => LEVELS.reduce((n, l) => n + say(yildizi(p, l.id)), 0);
// Sonraki bölüm: görev yapılınca, bu bölümde iki yıldız olunca ya da DENEME kez yarışınca açılır; kimse bir bölümde kilitli kalmaz.
export const DENEME = 3;
export const gecildi = (p, id) => { const k = kayit(p, id); return !!k.done || say(yildizi(p, id)) >= 2 || (k.d || 0) >= DENEME; };
export const kalanDeneme = (p, id) => (gecildi(p, id) ? 0 : DENEME - (kayit(p, id).d || 0));
export function denemeSay(p, id) { const k = kayit(p, id); if (!k.done) p.levels[id] = { ...k, d: Math.min(DENEME, (k.d || 0) + 1) }; }
// oynanacak sıradaki bölüm: ilk geçilmemiş; hepsi geçildiyse ilk eksik yıldızlı
export function siradakiNo(p) { let i = LEVELS.findIndex((l) => !gecildi(p, l.id)); if (i < 0) i = LEVELS.findIndex((l) => say(yildizi(p, l.id)) < 3); return i < 0 ? LEVELS.length - 1 : i; }
export const rekor = (p, id) => kayit(p, id).ms || null;
export function bolumKaydet(p, lv, maske, ms) {
  const k = kayit(p, lv.id), eski = yildizi(p, lv.id), y = eski | maske, yeniRekor = ms != null && (!k.ms || ms < k.ms);
  p.levels[lv.id] = { ...k, done: !!(k.done || maske & 1), at: Date.now(), y, ms: yeniRekor ? Math.round(ms) : k.ms };
  return { eski, y, yeni: y & ~eski, yeniRekor: yeniRekor && !!k.ms, onceki: k.ms || null };
}

// ---------------- hayalet koşu ----------------
// Kendi en iyi koşunun izi: saniyede 10 nokta, bölüm başına ~5 KB. Pist değişirse (surum) eski iz atılır.
const HK = 'buzkayagi_hayalet_', HZ = 10;
export class HayaletKayit {
  constructor() { this.v = []; this.n = 0; }
  adim(ms, s) { if (ms < this.n * 1000 / HZ) return; this.n++; this.v.push(Math.round(s.x * 10), Math.round(s.z * 10), Math.round((s.y ?? 0) * 10), Math.round(s.heading * 1000), Math.round(s.speed * 10)); }
  sakla(id, imza, ms) {
    try { const a = new Int32Array(this.v), b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); localStorage.setItem(HK + id, JSON.stringify({ imza, ms: Math.round(ms), d: btoa(s) })); } catch (e) { /* yer yok: hayalet saklanmaz */ }
  }
}
// v: beşer beşer x, z, y (x10), yön (x1000), hız (x10)
export function hayaletAc(v, ms) {
  const n = v.length / 5 | 0;
  return { ms, v, an(ms) {
      const f = Math.max(0, ms * HZ / 1000), i = Math.min(n - 1, Math.floor(f)), j = Math.min(n - 1, i + 1), t = Math.min(1, f - i), al = (q) => v[i * 5 + q] + (v[j * 5 + q] - v[i * 5 + q]) * t;
      const h0 = v[i * 5 + 3] / 1000, dh = Math.atan2(Math.sin(v[j * 5 + 3] / 1000 - h0), Math.cos(v[j * 5 + 3] / 1000 - h0));
      return { x: al(0) / 10, z: al(1) / 10, y: al(2) / 10, heading: h0 + dh * t, speed: al(4) / 10, bitti: f > n + 5 };
  } };
}
export function hayaletOku(id, imza) {
  try {
    const k = JSON.parse(localStorage.getItem(HK + id)); if (!k || k.imza !== imza) return null;
    const s = atob(k.d), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return hayaletAc(new Int32Array(b.buffer), k.ms);
  } catch (e) { return null; }
}

// ---------------- görevler ----------------
const HAVUZ = [
  { id: 'yaris', m: 'Yarış bitir', n: 3, a: 60 }, { id: 'takla', m: 'Hareket (takla) yap', n: 12, a: 80 }, { id: 'altin', m: 'Pistten altın topla', n: 80, a: 70 },
  { id: 'turbo', m: 'Drift turbosu al', n: 10, a: 90 }, { id: 'isabet', m: 'Rakip vur', n: 5, a: 90 }, { id: 'temiz', m: 'Kazasız yarış bitir', n: 2, a: 100 },
  { id: 'birinci', m: 'Yarış kazan', n: 2, a: 110 }, { id: 'yildiz', m: 'Yeni yıldız kazan', n: 2, a: 100 }, { id: 'nitro', m: 'BOOST kullan', n: 6, a: 70 },
];
export const HAFTA = [{ p: 3, a: 150 }, { p: 6, a: 200 }, { p: 10, a: 300 }, { p: 14, a: 400 }, { p: 18, a: 700 }]; // puan: biten her günlük görev 1
const gunNo = (d = new Date()) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); // telefonun kendi günü
const haftaNo = (g = gunNo()) => Math.floor((g + 3) / 7); // pazartesi başlar
export function gorevler(p) {
  const g = gunNo(), h = haftaNo(g);
  if (!p.gorev || p.gorev.gun !== g) {
    // günün üç görevi: herkeste ve her açılışta aynı olsun diye gün numarasından seçilir
    const L = [...HAVUZ], sec = []; let s = g * 7919 + 13;
    for (let i = 0; i < 3; i++) { s = (s * 1103515245 + 12345) % 2147483648; sec.push(L.splice(s % L.length, 1)[0].id); }
    p.gorev = { gun: g, sec, n: [0, 0, 0], alindi: [false, false, false] };
  }
  if (!p.hafta || p.hafta.no !== h) p.hafta = { no: h, puan: 0, alindi: HAFTA.map(() => false) };
  return p.gorev.sec.map((id, i) => { const q = HAVUZ.find((x) => x.id === id), n = Math.min(q.n, p.gorev.n[i]); return { i, metin: cev(q.m), n, hedef: q.n, altin: q.a, bitti: n >= q.n, alindi: p.gorev.alindi[i] }; });
}
// yarış bitince: { yaris, takla, altin, … }; bitirdiği görevlerin metinlerini döndürür
export function gorevIsle(p, olan) {
  const once = gorevler(p), biten = [];
  p.gorev.sec.forEach((id, i) => { p.gorev.n[i] += olan[id] || 0; });
  for (const q of gorevler(p)) if (q.bitti && !once[q.i].bitti) { biten.push(q.metin); p.hafta.puan++; }
  return biten;
}
export function gorevAl(p, i) { const q = gorevler(p)[i]; if (!q.bitti || q.alindi) return 0; p.gorev.alindi[i] = true; p.gold += q.altin; return q.altin; }
export function haftaAl(p, i) { gorevler(p); if (p.hafta.puan < HAFTA[i].p || p.hafta.alindi[i]) return 0; p.hafta.alindi[i] = true; p.gold += HAFTA[i].a; return HAFTA[i].a; }
export const alinacak = (p) => gorevler(p).filter((q) => q.bitti && !q.alindi).length + HAFTA.filter((h, i) => p.hafta.puan >= h.p && !p.hafta.alindi[i]).length;

// ---------------- arkadaş sıralaması ----------------
// Birlikte yarışılan kişiler bu telefonda tutulur: kaç yarış, kaç galibiyet, puan (birinci 3, ikinci 2, üçüncü 1).
export function arkadasIsle(p, sonuclar) {
  const A = p.arkadas ||= {}, insan = sonuclar.filter((r) => !String(r.pid).startsWith('bot'));
  if (insan.length < 2) return;
  insan.forEach((r, i) => { const k = A[r.name] ||= { y: 0, g: 0, p: 0 }; k.y++; k.at = Date.now(); if (r.time != null) { if (!i) k.g++; k.p += [3, 2, 1][i] || 0; } });
  const ad = Object.keys(A); if (ad.length > 30) { ad.sort((a, b) => A[a].at - A[b].at); delete A[ad[0]]; }
}
export const arkadaslar = (p) => Object.entries(p.arkadas || {}).map(([ad, k]) => ({ ad, ...k })).sort((a, b) => b.p - a.p || b.g - a.g).slice(0, 10);
