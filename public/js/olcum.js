// Akıcılık ölçümü ve hata kaydı. Her yarışta kare süreleri, çözünürlük ve en yavaş anlar toplanır; son yarışların ayrıntısı
// yalnız bu telefonda durur, oyuncu isterse kopyalar. Adsız kayda (istatistik.js) yalnız ortalama kare hızı ve takılma sayısı gider.
import { cev } from './dil.js';
import { kacis } from './simge.js';

const KEY = 'buzkayagi_olcum', EN_COK = 12;
const oku = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const yaz = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* dolu */ } };

// yakalanmayan hatalar (en çok 10 farklı)
function hata(m) {
  const v = oku(), l = v.hata ||= [], x = l.find((h) => h.m === m);
  if (x) { x.n++; x.t = Date.now(); } else { l.push({ m, n: 1, t: Date.now() }); if (l.length > 10) l.shift(); }
  yaz(v);
}
addEventListener('error', (e) => { if (e.message) hata(`${e.message} ${(e.filename || '').split('/').pop().split('?')[0]}:${e.lineno}`.slice(0, 160)); });
addEventListener('unhandledrejection', (e) => hata(String((e.reason && e.reason.message) || e.reason).slice(0, 160)));

let gpu = null;
function kart(r) {
  if (gpu !== null) return gpu;
  try { const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 60); } catch (e) { gpu = ''; }
  return gpu;
}

export class Olcum {
  constructor() { this.y = null; }
  basla(harita) { this.y = { harita, sure: [], pr: [], yavas: [], son: 0 }; }
  // yalnız yarış sürerken, çizilen her karede çağrılır. d: pistteki yer (m)
  kare(now, d, pr, beklenen) {
    const Y = this.y; if (!Y) return;
    const ms = now - Y.son, ilk = !Y.son; Y.son = now;
    if (ilk || ms <= 0 || ms > 3000) return; // telefon arka plandaydı
    Y.sure.push(ms); Y.pr.push(pr);
    if (ms > beklenen * 1.8) { Y.yavas.push([Math.round(ms), Math.round(d)]); if (Y.yavas.length > 60) { Y.yavas.sort((a, b) => b[0] - a[0]); Y.yavas.length = 30; } }
  }
  bitir(world) {
    const o = this.hesap(world); this.y = null;
    if (o) { const v = oku(); (v.yaris ||= []).unshift(o); v.yaris.length = Math.min(v.yaris.length, EN_COK); yaz(v); }
    return o;
  }
  // o ana kadarki özet (yarış yarıda bırakılırsa da okunur)
  hesap(world) {
    const Y = this.y;
    if (!Y || Y.sure.length < 120) return null;
    const S = Y.sure, n = S.length, top = S.reduce((a, b) => a + b, 0), sirali = [...S].sort((a, b) => a - b), kesit = (a) => { const k = a.length; return k ? Math.round(1000 * k / a.reduce((x, y) => x + y, 0)) : 0; };
    // ilk ve son 15 saniyenin hızı: telefon ısındıkça yavaşlıyorsa burada görünür
    let i = 0, t = 0; while (i < n && t < 15000) t += S[i++]; let j = n; t = 0; while (j > 0 && t < 15000) t += S[--j];
    const yavas = [...Y.yavas].sort((a, b) => b[0] - a[0]);
    return { at: Date.now(), harita: Y.harita, kare: Math.round(1000 * n / top), ilk: kesit(S.slice(0, i)), son: kesit(S.slice(j)), enk: Math.round(1000 / sirali[Math.floor(n * 0.99)]), takilma: S.filter((x) => x > 50).length,
      kalite: world.quality, pr: +(Y.pr.reduce((a, b) => a + b, 0) / n).toFixed(2), prSon: +Y.pr[n - 1].toFixed(2), en: Math.round(innerWidth * Y.pr[n - 1]), boy: Math.round(innerHeight * Y.pr[n - 1]), yavas: yavas.slice(0, 3), gpu: kart(world.renderer) };
  }
}

const KAL = { low: 'Düşük', mid: 'Orta', high: 'Yüksek' };
export function olcumHtml() {
  const v = oku(), L = v.yaris || [];
  if (!L.length) return `<p class="bos">${cev('Henüz ölçülmüş yarış yok. Bir yarış bitir, sonucu burada çıkar.')}</p>`;
  return `<div class="oTablo">${L.map((o) => `<div class="oSat"><div><b class="${o.kare >= 55 ? 'iyi' : o.kare >= 40 ? 'orta' : 'kotu'}">${o.kare}</b><small>${cev('kare/sn')}</small></div><div><b>${kacis(o.harita)}</b><small>${cev(KAL[o.kalite])} · ${o.en}×${o.boy}</small></div><div><small>${cev('İlk 15 sn: {0}, son 15 sn: {1}', o.ilk, o.son)}</small><small>${cev('En yavaş an: {0} ms ({1}. metre), takılma: {2}', o.yavas[0] ? o.yavas[0][0] : 0, o.yavas[0] ? o.yavas[0][1] : 0, o.takilma)}</small></div></div>`).join('')}</div>`
    + ((v.hata || []).length ? `<h3>${cev('Hatalar')}</h3>${v.hata.map((h) => `<p class="small">${h.n}× ${kacis(h.m)}</p>`).join('')}` : '');
}
export const olcumMetni = () => { const v = oku(); return JSON.stringify({ tarayici: navigator.userAgent, ekran: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, ...v }); };
