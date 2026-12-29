// Oyuncu profili: altın, satın alınan aksesuarlar, renkler, stickerlar ve tek oyunculu ilerleme.
// Telefonda (localStorage) saklanır.
import { VARSAYILAN, YUVALAR, rastgele } from './esya.js';
const KEY = 'buzkayagi_profile';

const DEFAULT = {
  gold: 150,
  stickers: [],      // satın alınan sticker id'leri
  applied: {},       // "helmet" | "skis" -> [sticker id, ...] (en fazla 3)
  gard: { equip: { ...VARSAYILAN }, renk: {} }, // parçalı kayakçı: yuva -> eşya, "yuva:eşya" -> [renk, renk, renk]
  kutu: { cikan: [], sayac: 0 },                // sandıktan çıkanlar ve son Epik'ten beri açılan sandık
  levels: {},        // bölüm id -> { done: true, best: … }
  stats: { tricks: 0, coins: 0, wins: 0 },
};

export function loadProfile() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { p = null; }
  const d = JSON.parse(JSON.stringify(DEFAULT));
  if (!p) return d;
  for (const k of Object.keys(d)) if (p[k] === undefined) p[k] = d[k];
  for (const k of ['owned', 'equip', 'colors', 'ownedColors']) delete p[k]; // eski mağazanın kayıtları
  return p;
}
export function saveProfile(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* dolu */ } }

export const STICKERS = [
  { id: 'flag', e: '🇹🇷', name: 'Türk Bayrağı', price: 40 },
  { id: 'star', e: '⭐', name: 'Yıldız', price: 30 },
  { id: 'fire', e: '🔥', name: 'Alev', price: 50 },
  { id: 'bolt', e: '⚡', name: 'Şimşek', price: 50 },
  { id: 'skull', e: '💀', name: 'Kurukafa', price: 70 },
  { id: 'snow', e: '❄️', name: 'Kar Tanesi', price: 30 },
  { id: 'eagle', e: '🦅', name: 'Kartal', price: 80 },
  { id: 'wolf', e: '🐺', name: 'Kurt', price: 80 },
  { id: 'crown', e: '👑', name: 'Taç', price: 120 },
  { id: 'heart', e: '❤️', name: 'Kalp', price: 30 },
  { id: 'rocket', e: '🚀', name: 'Roket', price: 90 },
  { id: 'mtn', e: '🏔️', name: 'Dağ', price: 40 },
];

// Diğer oyunculara gönderilen kısa görünüm bilgisi
export function lookOf(p) {
  const L = { g: Object.fromEntries(YUVALAR.map((y) => { const id = p.gard.equip[y], c = p.gard.renk[y + ':' + id]; return [y, c ? { id, c } : { id }]; })) };
  L.stickers = { helmet: (p.applied.helmet || []).map((s) => STICKERS.find((x) => x.id === s)?.e).filter(Boolean), skis: (p.applied.skis || []).map((s) => STICKERS.find((x) => x.id === s)?.e).filter(Boolean) };
  return L;
}

// Yarış sonu ödülü (sıra 1'den başlar)
export function placeReward(place, total) {
  if (total <= 1) return 20;
  return [0, 120, 70, 40][place] ?? 15;
}

// Botlar için rastgele (ama her bot için sabit) görünüm
export function randomLook(seed) {
  let h = 0; for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
  const L = { g: rastgele(seed) };
  const st = () => (r() < 0.5 ? [STICKERS[Math.floor(r() * STICKERS.length)].e] : []);
  L.stickers = { helmet: st(), skis: st() };
  return L;
}
