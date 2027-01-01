// Adsız oyun kaydı: hangi bölüm kaçıncı denemede geçildi, yarış nerede bırakıldı, hangi telefonda hata ya da kasma oldu.
// Oyuncuya numara verilmez; ad, konum, reklam kimliği gönderilmez. Ayarlar'dan kapatılır (settings.kayit).
// Yarış sürerken ağa hiçbir şey gitmez: olaylar telefonda birikir, menüde, sonuç ekranında ya da oyun arka plana geçince yollanır.
// Sunucu tarafı: sunucu/kayit (sorgular: sunucu/rapor.sql).
import { dil } from './dil.js';
import { KOD, SAYFA, onarimNotu } from './surum.js';

const ADRES = 'https://wfkuyeevlnknvjkfqoqf.supabase.co/functions/v1/kayit'; // boş olursa hiçbir şey birikmez ve gönderilmez
const KEY = 'buzkayagi_kayit', EN_COK = 80, GUN = 864e5;
const adres = () => window.__kayitAdres || ADRES;
const oku = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const D = oku(); D.k ||= []; D.dene ||= {};
let Y = null; // süren yarış
let acik = () => true, hazir = false, gidiyor = false, basladi = performance.now(), yarisSay = 0;
const yaz = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* dolu ya da kapalı */ } };
const gunNo = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / GUN); };

const ua = navigator.userAgent, elma = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iPad' : null;
const cihaz = elma || (/Android/.test(ua) ? 'Android' : 'Bilgisayar');
// iOS 26'dan beri "OS" sayısı sabit kalıyor, gerçek sürüm "Version"da yazıyor
const sistem = () => { const m = elma ? /Version\/(\d+)/.exec(ua) || /OS (\d+)_/.exec(ua) : /Android (\d+)/.exec(ua); return m ? `${elma ? 'iOS' : 'Android'} ${m[1]}` : ''; };
const yer = () => (window.Capacitor ? 'uygulama' : /\/deneme\//.test(location.pathname) ? 'deneme' : /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname) ? 'yerel' : 'canli');
const surum = () => new URL(import.meta.url).searchParams.get('v') || '';
const kapali = () => !adres() || (yer() === 'yerel' && !window.__kayitAdres) || !acik();

// tur: olay adı, v: küçük sayılar ve kısa yazılar
export function kaydet(tur, v = {}) {
  if (kapali()) return;
  D.k.push({ t: Date.now(), tur, ...v }); if (D.k.length > EN_COK) D.k.splice(0, D.k.length - EN_COK);
  yaz();
}
const kimlik = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)));
// parti numarası yalnız aynı gönderimin iki kez yazılmasını önler, her gönderimde değişir
function paket() {
  if (!D.p) { D.p = { id: kimlik(), n: Math.min(40, D.k.length) }; yaz(); }
  const simdi = Date.now(), e = Math.min(screen.width, screen.height), b = Math.max(screen.width, screen.height);
  return JSON.stringify({ id: D.p.id, v: surum(), yer: yer(), cihaz, os: sistem(), ekran: `${e}x${b}@${Math.round(devicePixelRatio * 10) / 10}`, dil: dil(), eski: !!D.eski,
    o: D.k.slice(0, D.p.n).map(({ t, ...x }) => ({ ...x, once: Math.max(0, Math.round((simdi - t) / 1000)) })) });
}
const gitti = () => { D.k.splice(0, D.p.n); D.p = null; yaz(); };
export async function gonder() {
  if (gidiyor || !hazir || Y || kapali() || !D.k.length || navigator.onLine === false) return; // Y: yarış sürüyor
  gidiyor = true;
  try {
    const r = await fetch(adres(), { method: 'POST', body: paket(), headers: { 'content-type': 'text/plain' }, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.ok || r.status === 400) { gitti(); gidiyor = false; if (D.k.length) setTimeout(gonder, 400); return; } // 400: sunucu bu partiyi hiç almayacak
  } catch (e) { /* internet yok: sonraki sefere kalır */ }
  gidiyor = false;
}

// ---------------- yarış ----------------
// cesit: 'bolum' | 'oda' | 'hizli'; b: bölüm kimliği; h: harita; gecik: bölüm daha önce geçilmişti
export function yarisBasla({ cesit, b = '', h = '', kisi = 1, gecik = false, ders = false, kontrol = '' }) {
  const dene = b ? (D.dene[b] = (D.dene[b] || 0) + 1) : 0;
  Y = { cesit, b, h, dene, kisi, ...(gecik && { gecik: 1 }), ...(ders && { ders: 1 }), kontrol }; yarisSay++;
  D.yerde = b || h; kaydet('basla', Y);
}
export function yarisBitti(v) { if (!Y) return; const y = Y; Y = null; D.yerde = ''; D.yarim = null; D.son = [y.b || y.h, v.ok ?? -1]; kaydet('bitti', { ...y, ...v }); }
// nasil: 'cik' | 'tekrar' | 'koptu'
export function yarisBirak(nasil, v) { if (!Y) return; const y = Y; Y = null; D.yerde = ''; D.yarim = null; D.son = [y.b || y.h, 0]; kaydet('birak', { ...y, ...v, nasil }); }

// ---------------- hata ----------------
const gorulen = new Set();
export function hata(m) {
  const x = String(m).replace(/https?:\/\/[^\s)]+\//g, '').replace(/\?[^\s:)]*/g, '').slice(0, 160);
  if (gorulen.size >= 8 || gorulen.has(x)) return; gorulen.add(x); // oturumda her hata bir kez, en çok 8 ayrı hata
  // hatanın olduğu sürüm (gönderme anında oyun yenilenmiş olabilir); sayfa ile kod ayrıysa ikisi de
  const sur = KOD || SAYFA ? ` [${SAYFA === KOD ? KOD : `${SAYFA || '?'}+${KOD || '?'}`}]` : '';
  kaydet('hata', { m: x.slice(0, 160 - sur.length) + sur, nerede: document.body.dataset.ekran || '', b: Y ? Y.b || Y.h : '' });
}

addEventListener('error', (e) => { if (e.message) hata(`${e.message} ${(e.filename || '').split('/').pop()}:${e.lineno}`); });
addEventListener('unhandledrejection', (e) => hata((e.reason && e.reason.message) || e.reason));

// ---------------- açılış ve kapanış ----------------
// izin: ayar açık mı; durum: yarış yarıdayken { yuzde, … } döndürür; cokme: önceki oturum beklenmedik bitti
export function istatistikKur({ izin, durum, ekran, cokme, eskiOyuncu }) {
  acik = izin;
  const on = onarimNotu();
  if (kapali()) { if (D.k.length) { D.k = []; D.p = null; yaz(); } }
  else {
    const g = gunNo(), ilk = D.ilk == null;
    if (ilk) { D.ilk = g; D.eski = !!eskiOyuncu; }
    if (cokme) kaydet('cokme', { b: D.yerde || '', nerede: D.ekran || '' });
    if (D.yarim) kaydet('birak', { ...D.yarim, nasil: 'kapat' }); // yarış yarıdayken çıkıldı ve geri dönülmedi
    kaydet('acilis', { ...(ilk && { ilk: 1 }), gun: g - D.ilk, ...(D.sonGun !== g && { gunilk: 1 }), uyg: navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ? 1 : 0 });
    if (on) kaydet('hata', { t: on.t, m: on.m, nerede: 'acilis' }); // açılışta onarılan sürüm uyuşmazlığı
    D.sonGun = g; D.yarim = null; D.yerde = ''; yaz();
  }
  document.addEventListener('visibilitychange', () => {
    if (kapali()) return;
    if (document.visibilityState !== 'hidden') { if (D.yarim) { D.yarim = null; yaz(); } return; } // geri dönüldü: yarış sürüyor
    const d = Y ? durum() : {}; D.ekran = ekran(); D.yarim = Y ? { ...Y, ...d } : null;
    // son: en son oynanan bölüm ve görevi yapıldı mı (oyuncunun nerede bıraktığı buradan okunur)
    kaydet('cikis', { ekran: D.ekran, sn: Math.round((performance.now() - basladi) / 1000), yaris: yarisSay, acildi: hazir || yarisSay ? 1 : 0, ...(Y ? { b: Y.b || Y.h, dene: Y.dene, yuzde: d.yuzde, gt: d.gt, gv: d.gv, gh: d.gh } : D.son ? { son: D.son[0], sonOk: D.son[1] } : {}) });
    // sayfa her an kapanabilir: tarayıcı gönderimi kendisi sürdürür
    if (!gidiyor && D.k.length && navigator.sendBeacon) { try { if (navigator.sendBeacon(adres(), paket())) gitti(); } catch (e) { /* sonraki açılışta */ } }
  });
}
// ana ekran hazır olunca (ms: açılış süresi); ilk gönderim açılışı yavaşlatmasın
export function istatistikHazir(ms) {
  if (hazir) return; hazir = true;
  const a = ms && !kapali() && D.k.findLast((x) => x.tur === 'acilis'); if (a) { a.sure = Math.round(ms / 100) / 10; yaz(); }
  setTimeout(gonder, 2500);
}
// ayar kapanınca bekleyen kayıtlar silinir
export function istatistikAyar() { if (kapali()) { D.k = []; D.p = null; D.yarim = null; yaz(); } }
