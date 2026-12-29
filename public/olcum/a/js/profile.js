// Oyuncu profili: altın, satın alınan aksesuarlar, renkler, stickerlar ve tek oyunculu ilerleme.
// Telefonda (localStorage) saklanır.
import { VARSAYILAN, YUVALAR, rastgele } from './esya.js';
const KEY = 'buzkayagi_profile';

const DEFAULT = {
  gold: 150,
  owned: { helmet: ['classic'], goggles: ['std'], gloves: ['basic'], jacket: ['puffer'], skis: ['allm'] },
  equip: { helmet: 'classic', goggles: 'std', gloves: 'basic', jacket: 'puffer', skis: 'allm' },
  colors: {},        // "helmet:classic" -> '#rrggbb'
  ownedColors: {},   // "helmet:classic" -> ['#..', ...]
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
  for (const k of Object.keys(d.owned)) { if (!p.owned[k]) p.owned[k] = d.owned[k]; if (!p.equip[k]) p.equip[k] = d.equip[k]; }
  return p;
}
export function saveProfile(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* dolu */ } }

// ---------------- Mağaza ----------------
// Her parça bir kategori içinde; fiyat altın. sticker: üstüne sticker yapıştırılabilir mi.
export const SHOP = {
  helmet: {
    name: 'Kask', sticker: true, items: [
      { id: 'classic', name: 'Klasik Kask', price: 0, color: null },
      { id: 'pro', name: 'Yarış Kaskı (vizörlü)', price: 220 },
      { id: 'ear', name: 'Kulaklıklı Kask', price: 160 },
      { id: 'carbon', name: 'Karbon Kask', price: 480, color: '#20242b' },
      { id: 'gold', name: 'Altın Kask', price: 1200, color: '#e0b63a' },
    ],
  },
  goggles: {
    name: 'Gözlük', sticker: false, items: [
      { id: 'std', name: 'Turuncu Ayna Gözlük', price: 0, lens: '#ffa21f' },
      { id: 'blue', name: 'Mavi Ayna Gözlük', price: 120, lens: '#2a8cff' },
      { id: 'purple', name: 'Mor Iridyum', price: 180, lens: '#a64dff' },
      { id: 'green', name: 'Yeşil Iridyum', price: 180, lens: '#27d07a' },
      { id: 'big', name: 'Dev Maske (gümüş)', price: 350, lens: '#d9e3ee', big: true },
    ],
  },
  gloves: {
    name: 'Eldiven', sticker: false, items: [
      { id: 'basic', name: 'Siyah Eldiven', price: 0, color: '#15171c' },
      { id: 'mitten', name: 'Lapa Eldiven', price: 90, color: '#c23a3a', mitten: true },
      { id: 'race', name: 'Yarış Eldiveni', price: 160, color: '#f2f2f2' },
      { id: 'heated', name: 'Isıtmalı Eldiven', price: 260, color: '#ff7a1a' },
    ],
  },
  jacket: {
    name: 'Mont', sticker: false, items: [
      { id: 'puffer', name: 'Şişme Mont', price: 0 },
      { id: 'shell', name: 'İnce Kabuk Mont', price: 200, accent: '#ffffff' },
      { id: 'race', name: 'Yarış Tulumu', price: 420, accent: '#ffd400' },
      { id: 'retro', name: 'Retro 80ler Mont', price: 520, accent: '#ff4fa3' },
      { id: 'camo', name: 'Kar Kamuflaj', price: 650, accent: '#9fb3c8' },
    ],
  },
  skis: {
    name: 'Kayak', sticker: true, items: [
      { id: 'allm', name: 'Her Arazi Kayağı', price: 0 },
      { id: 'race', name: 'Yarış Kayağı', price: 300, color: '#e63946' },
      { id: 'twin', name: 'Freestyle Twin-tip', price: 380, color: '#1fd1b2' },
      { id: 'powder', name: 'Toz Kar Kayağı (geniş)', price: 450, color: '#f4a100', wide: true },
      { id: 'neon', name: 'Neon Kayak', price: 700, color: '#b6ff3b', glow: true },
    ],
  },
};

export const COLOR_PRICE = 60; // bir parçaya yeni renk
export const PALETTE = ['#e63946', '#1d7bf2', '#2bb673', '#f4a100', '#9b5de5', '#ff6fb5', '#00b8c4', '#ff7a1a', '#ffffff', '#20242b', '#e0b63a', '#7fd3ff'];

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

export function itemOf(cat, id) { return SHOP[cat].items.find((i) => i.id === id) || SHOP[cat].items[0]; }

// Diğer oyunculara gönderilen kısa görünüm bilgisi
export function lookOf(p) {
  const L = {};
  for (const c of Object.keys(SHOP)) {
    const id = p.equip[c];
    L[c] = { id, color: p.colors[c + ':' + id] || null };
  }
  L.g = Object.fromEntries(YUVALAR.map((y) => { const id = p.gard.equip[y], c = p.gard.renk[y + ':' + id]; return [y, c ? { id, c } : { id }]; }));
  L.jacketAccent = itemOf('jacket', p.equip.jacket).accent || '#ebebeb';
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
  const L = {};
  for (const c of Object.keys(SHOP)) {
    const it = SHOP[c].items[Math.floor(r() * SHOP[c].items.length)];
    L[c] = { id: it.id, color: r() < 0.4 ? PALETTE[Math.floor(r() * PALETTE.length)] : null };
  }
  L.jacketAccent = itemOf('jacket', L.jacket.id).accent || '#ebebeb';
  L.g = rastgele(seed);
  const st = () => (r() < 0.5 ? [STICKERS[Math.floor(r() * STICKERS.length)].e] : []);
  L.stickers = { helmet: st(), skis: st() };
  return L;
}
