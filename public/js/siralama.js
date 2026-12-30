// Günlük yarış ekranı ve dünya sıralaması. Sunucu tarafı: sunucu/sira.
// Sunucuya yalnız sıralamaya girmek isteyenin takma adı, süresi, koşu izi ve kıyafeti gider. Oyuncuyu telefonda üretilen
// gizli bir anahtar tanıtır; e-posta, gerçek ad ya da telefon bilgisi istenmez. Yarış sürerken ağa hiçbir şey gitmez.
import { gunNo, gunSonu, gunBilgi, gunOdulu, ODUL } from './gunluk.js';
import { izPaketle, izAc } from './iz.js';
import { lookOf, saveProfile } from './profile.js';
import { sureYaz } from './menu.js';
import { cev } from './dil.js';
import { dosya } from './dosya.js';
import { ik, altin, kacis } from './simge.js';

const $ = (id) => document.getElementById(id);
const ADRES = 'https://wfkuyeevlnknvjkfqoqf.supabase.co/functions/v1/sira', KEY = 'buzkayagi_sira';
const yerel = /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname);
export const sorAdres = () => window.__siraAdres || (yerel ? '' : ADRES);
const oku = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
// k: gizli anahtar, ad: takma ad, fark: sunucu saati - telefon saati, L: son sıralama, en: { gun, ms }, bekle: gönderilememiş koşu, al: altını alınan günler
export const D = oku(); D.al ||= {};
export const yaz = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* dolu ya da kapalı */ } };
export const simdi = () => Date.now() + (D.fark || 0);
export const anahtar = () => { if (!D.k) { D.k = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''); yaz(); } return D.k; };

export async function sor(is, v = {}, sure = 9000) {
  if (!sorAdres() || navigator.onLine === false) throw new Error('ag');
  const c = new AbortController(), t = setTimeout(() => c.abort(), sure);
  try {
    const r = await fetch(sorAdres(), { method: 'POST', body: JSON.stringify({ is, ...v }), headers: { 'content-type': 'text/plain' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: c.signal });
    if (!r.ok) throw new Error('ag');
    const j = await r.json(); if (j.an) { D.fark = Math.abs(j.an - Date.now()) > 2000 ? j.an - Date.now() : 0; yaz(); }
    return j;
  } finally { clearTimeout(t); }
}

// ---------------- takma ad ----------------
export const adUygun = (s) => /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,12}[\p{L}\p{N}.]$/u.test(s) && /\p{L}/u.test(s);
const ORNEK = () => { const e = JSON.parse(localStorage.getItem('buzkayagi') || '{}').name || ''; return ['Kayakçı', 'Skier'].includes(e) ? '' : e; };
let adSoz = null;
export function adSor() {
  $('takmaAd').value = D.ad || ORNEK(); $('takmaNot').textContent = ''; $('takmaSor').classList.remove('hidden');
  return new Promise((r) => { adSoz = r; });
}
function adKapat(v) { $('takmaSor').classList.add('hidden'); const f = adSoz; adSoz = null; if (f) f(v); }

// pistin resmi, yeri ve adı
export const pistKarti = (base, ad, alt) => `<div class="gyPist" style="background-color:${TON[base.id]};background-image:linear-gradient(90deg,rgba(6,16,38,.82),rgba(6,16,38,.12) 78%),url(${dosya('harita_' + base.id + '.webp')})"><small>${yer(base)}</small><b>${cev(ad)}</b><span>${alt}</span></div>`;
export const yer = (base) => cev(base.resort === 'Kanyon' ? 'Gün Batımı Kanyonu' : base.resort);
const TON = { kartal: '#5b88b8', park: '#6fa4d2', orman: '#3f6a63', zirve: '#a06a8c', kanyon: '#8a4a52', yilan: '#223a73', firtina: '#5a7590', buzul: '#2f6f8f' };
const kalanYaz = (ms) => { const dk = Math.max(1, Math.ceil(ms / 6e4)), s = Math.floor(dk / 60); return s ? cev('{0} sa {1} dk', s, dk % 60) : cev('{0} dk', dk); };
const yuzde = (sira, toplam) => Math.max(1, Math.ceil(100 * sira / toplam));
export const satir = (no, ad, ms, ben) => `<li class="${ben ? 'ben' : ''}"><span class="rk">${no}</span><span class="nm">${kacis(ad)}${ben ? cev(' (sen)') : ''}</span><span class="t">${sureYaz(ms)}</span></li>`;

export function createSiralama({ profile, sfx, basla, uyar, cuzdan, ekranda, sigdir }) {
  let L = D.L && D.L.gun === gunNo(simdi()) ? D.L : null, sekme = 'bugun', durum = '', tik = 0;
  const gun = () => gunNo(simdi());
  const enIyi = () => { const b = L && L.gun === gun() && L.ben ? L.ben.ms : Infinity, y = D.en && D.en.gun === gun() ? D.en.ms : Infinity, m = Math.min(b, y); return m === Infinity ? null : m; };
  // gün sonu altınları: sunucu yalnız sırayı söyler, altın telefonda verilir ve bir kez alınır
  const oduller = () => ((L && L.odul) || []).filter((o) => !D.al[o.gun]).map((o) => ({ ...o, altin: gunOdulu(o.sira, o.toplam) }));

  // bekleyen koşu (yarış bitince internet yoktu) gönderilir
  async function bekleyen() {
    const b = D.bekle; if (!b || !D.ad) return;
    if (b.gun < gun() - 1) { D.bekle = null; yaz(); return; }
    try { await sor('bitir', { ...b, k: anahtar(), ad: D.ad }, 15000); D.bekle = null; yaz(); } catch (e) { /* sonraki açılışta */ }
  }
  async function yenile() {
    durum = L ? '' : 'bekle'; ciz();
    try { await bekleyen(); const j = await sor('liste', { k: D.k || '' }); L = D.L = j; if (j.ad) D.ad = j.ad; yaz(); durum = ''; } catch (e) { durum = 'yok'; }
    if (ekranda() === 'gunYaris') ciz(); rozet();
  }
  // menüdeki işaret: alınacak ödül varsa sayısı, bugün yarışılmadıysa "Yeni"
  function rozet() { const n = oduller().length, e = $('gyRozet'); e.textContent = n || cev('Yeni'); e.classList.toggle('hidden', !n && enIyi() != null); }

  function ciz() {
    const g = gunBilgi(gun()), b = L && L.gun === gun() ? L : null, en = enIyi(), od = oduller();
    $('gyKalan').textContent = kalanYaz(gunSonu(simdi()));
    $('gySol').innerHTML = `${od.map((o) => `<div class="gyOdul"><div>${ik('kupa')}<span>${cev(o.gun === gun() - 1 ? 'Dün {0}. oldun' : 'Önceki yarışta {0}. oldun', o.sira)}</span></div><button class="big oynaB" data-al="${o.gun}">${ik('altin')}<span>+${o.altin}</span></button></div>`).join('')}
      ${pistKarti(g.base, g.tur.ad, cev(g.tur.ne))}
      <div class="istat gySay"><div>${ik('sure')}<b>${en ? sureYaz(en) : '-'}</b><small>${cev('En iyi süren')}</small></div><div>${ik('kupa')}<b>${b && b.ben ? cev('{0}.', b.ben.sira) : '-'}</b><small>${b && b.ben ? (b.toplam >= 20 ? cev('En iyi %{0}', yuzde(b.ben.sira, b.toplam)) : cev('{0} kişi içinde', b.toplam)) : cev('Sıran')}</small></div><div>${ik('bayrak')}<b>${b && b.ilk[0] ? sureYaz(b.ilk[0][1]) : '-'}</b><small>${cev('Birincinin süresi')}</small></div></div>
      <button id="gyBasla" class="big oynaB">${ik('oyna')}<span>${cev(en ? 'Tekrar yarış' : 'Yarışa başla')}</span></button>
      <p class="small gyAd">${D.ad ? `${cev('Takma adın')}: <b>${kacis(D.ad)}</b> <button id="gyAdBtn" class="ghostBtn">${cev('Değiştir')}</button>` : cev('Herkese aynı pist. İstediğin kadar dene, en iyi süren sayılır.')}</p>`;
    for (const x of $('gySol').querySelectorAll('[data-al]')) x.onclick = () => { const o = od.find((q) => q.gun === +x.dataset.al); if (!o || D.al[o.gun]) return; D.al[o.gun] = 1; for (const q of Object.keys(D.al)) if (+q < gun() - 30) delete D.al[q]; yaz(); profile.gold += o.altin; saveProfile(profile); cuzdan(); sfx.play('cash'); ciz(); rozet(); };
    $('gyBasla').onclick = () => { sfx.play('pick'); basla(); };
    if (D.ad) $('gyAdBtn').onclick = async () => { sfx.play('tap'); if (await adSor()) { if (L) for (const q of L.ilk) if (q[2]) q[0] = D.ad; ciz(); } };
    for (const x of $('gySeg').children) { const on = x.dataset.v === sekme; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }
    const S = sekme === 'dun' ? L && L.dun : sekme === 'odul' ? null : b;
    if (sekme === 'odul') $('gyListe').innerHTML = `<p class="small">${cev('Gün bitince sırana göre altın gelir. Yarış her gece yarısı değişir.')}</p>${ODUL.map(([ad, n]) => `<div class="gSat"><div>${cev(ad)}</div>${altin(n)}</div>`).join('')}`;
    else $('gyListe').innerHTML = S && S.ilk.length ? `<ol class="results gy">${S.ilk.map((x, i) => satir(i + 1, x[0], x[1], x[2])).join('')}</ol>${S.ben && S.ben.sira > S.ilk.length ? `<ol class="results gy alt">${satir(S.ben.sira, D.ad || '', S.ben.ms, 1)}</ol>` : ''}`
      : `<p class="bos">${cev(durum === 'bekle' ? 'Sıralama geliyor…' : durum === 'yok' && !S ? 'Sıralamaya bağlanılamadı. İnternetsiz de yarışabilirsin, ama süren sıralamaya girmez.' : sekme === 'dun' ? 'Dün yarışan olmadı.' : 'Bugün henüz kimse yarışmadı. İlk süreyi sen yap.')}</p>`;
  }
  function ac() { sekme = 'bugun'; ciz(); yenile(); clearInterval(tik); tik = setInterval(() => { if (ekranda() !== 'gunYaris') { clearInterval(tik); return; } const k = kalanYaz(gunSonu(simdi())); if ($('gyKalan').textContent !== k) { $('gyKalan').textContent = k; if (L && L.gun !== gun()) yenile(); } }, 5000); }
  $('gySeg').onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (!v || v === sekme) return; sfx.play('tap'); sekme = v; ciz(); };

  $('takmaForm').onsubmit = async (e) => {
    e.preventDefault(); const ad = $('takmaAd').value.trim().replace(/\s+/g, ' '), b = $('takmaTamam'); if (b.disabled) return;
    if (!adUygun(ad)) { $('takmaNot').textContent = cev('3 ile 14 harf arası bir ad yaz.'); return; }
    b.disabled = true; $('takmaNot').textContent = '';
    try { const j = await sor('ad', { k: anahtar(), ad }); if (j.hata) $('takmaNot').textContent = cev('Bu ad kullanılamıyor, başka bir ad yaz.'); else { D.ad = j.ad; yaz(); adKapat(j.ad); } } catch (x) { $('takmaNot').textContent = cev('Bağlantı kurulamadı. İnternetini kontrol et.'); }
    b.disabled = false;
  };
  $('takmaVaz').onclick = () => adKapat(null);
  $('takmaAd').oninput = () => { $('takmaNot').textContent = ''; };

  // ---------------- yarış ----------------
  // Başlama bileti: sunucu yarışın başladığı anı yazar, süre o andan bugüne geçen zamandan uzun olamaz. Birincinin izi de birlikte gelir.
  async function bilet(lv) {
    try {
      const o = D.lider && D.lider.gun === lv.gun ? D.lider : null, j = await sor('basla', { k: D.k || '', gun: lv.gun, lider: o ? o.no : '' }, 6000);
      if (j.hata) return;
      lv.kosu = j.kosu;
      if (!j.lider) D.lider = null; else D.lider = { ...(o && o.no === j.lider.no ? o : {}), ...j.lider, gun: lv.gun };
      yaz();
    } catch (e) { /* internet yok: yarışılır, süre sıralamaya girmez */ }
  }
  // yanında kayacak hayalet: günün birincisi (birinci sensen kendi en iyi koşun)
  function lider(lv) { const o = D.lider; if (!o || o.gun !== lv.gun || o.ben || !o.iz) return null; const v = izAc(o.iz); return v ? { ad: o.ad, ms: o.ms, look: o.look, v } : null; }

  let son = null; // sonuç ekranındaki koşu
  const not = (h) => { $('gyNot').innerHTML = h; };
  function sonucCiz(j) {
    const s = son;
    if (j.hata) { not(`<p class="kotu">${ik('kapat')}<span>${cev(j.hata === 'surum' ? 'Oyunun yeni sürümü var. Oyunu kapatıp açınca sıralamaya girebilirsin.' : j.hata === 'gun' ? 'Bu yarışın günü bitti, süren sıralamaya girmedi.' : 'Bu süre sıralamaya alınmadı.')}</span></p>`); sigdir(); return; }
    const y = j.toplam >= 20 ? cev(', en iyi %{0}', yuzde(j.sira, j.toplam)) : '';
    not(`<p class="rekor">${ik('kupa')}<span>${cev('Bugün dünyada {0}. sıradasın', j.sira)}${y}</span></p>${j.sira > 1 ? `<p class="fark">${ik('bayrak')}<span>${cev('Birinciyle fark: {0} sn', ((s.ms - j.birinci) / 1000).toFixed(2))}</span></p>` : ''}`);
    $('resultList').className = 'results gy'; $('resultList').innerHTML = j.cevre.map((x) => satir(...x)).join('');
    if (L && L.gun === s.gun) { L.ben = { sira: j.sira, ms: j.ms }; L.toplam = j.toplam; }
    sigdir(); rozet();
  }
  async function gonder() {
    const s = son; if (!s) return;
    if (!s.kosu) { not(`<p class="kotu">${ik('kapat')}<span>${cev('Yarış başlarken internet yoktu, bu süre sıralamaya girmez.')}</span></p>`); sigdir(); return; }
    if (!D.ad) {
      not(`<button id="gyGir" class="big">${ik('kupa')}<span>${cev('Sıralamaya gir')}</span></button>`); sigdir();
      $('gyGir').onclick = async () => { sfx.play('tap'); if (await adSor()) gonder(); }; return;
    }
    not(`<p class="fark">${ik('kupa')}<span>${cev('Sıran hesaplanıyor…')}</span></p>`); sigdir();
    const { kosu, gun: g, ms, imza, iz, look } = s, p = { kosu, gun: g, ms, imza, iz, look };
    try { const j = await sor('bitir', { ...p, k: anahtar(), ad: D.ad }, 15000); D.bekle = null; yaz(); if (son === s) sonucCiz(j); }
    catch (e) { if (!D.bekle || D.bekle.gun !== g || ms < D.bekle.ms) { D.bekle = p; yaz(); } if (son === s) { not(`<p class="fark">${ik('sure')}<span>${cev('Bağlantı yok. Süren saklandı, internet gelince sıralamaya girer.')}</span></p>`); sigdir(); } }
  }
  // yarış bitti: v koşu izi (HayaletKayit.v). Döner: bugünkü önceki en iyi süre
  function bitti(lv, ms, v, imza) {
    const once = enIyi(); ms = Math.round(ms);
    if (once == null || ms < once) { D.en = { gun: lv.gun, ms }; yaz(); }
    son = { kosu: lv.kosu, gun: lv.gun, ms, imza, iz: izPaketle(v), look: lookOf(profile) }; lv.kosu = null;
    return once;
  }
  const kapat = () => { son = null; };

  async function sil() {
    try { const j = await sor('sil', { k: D.k || '' }); if (j.hata) throw 0; for (const k of Object.keys(D)) delete D[k]; D.al = {}; yaz(); L = null; rozet(); return true; } catch (e) { return false; }
  }
  rozet();
  return { ac, bilet, lider, bitti, gonder, kapat, sil, rozet, gun, kayitli: () => !!D.ad, acilis: () => { if (D.ad) yenile(); } };
}
