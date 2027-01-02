// Oyun dili: Türkçe metin hem kaynak hem anahtardır, İngilizcesi ingilizce.js'tedir. Yeni bir yazı eklenince
// kodda cev('…') ile yazılır, karşılığı ingilizce.js'e konur; karşılığı olmayan yazı Türkçe kalır.
import {} from './surum.js'; // İLK import kalmalı: sayfa bu dosyayı ayrıca çağırır, açılış koruması buradan da başlar
import { EN, EN_HTML } from './ingilizce.js';

const oku = () => { try { return JSON.parse(localStorage.getItem('buzkayagi') || '{}').lang; } catch (e) { return null; } };
let simdiki = oku() === 'en' ? 'en' : 'tr';
export const dil = () => simdiki;

// cev('En az {0} altın topla', 60)
export function cev(tr, ...p) {
  const s = simdiki === 'en' && Object.hasOwn(EN, tr) ? EN[tr] : tr;
  return p.length ? s.replace(/\{(\d)\}/g, (_, i) => p[i]) : s;
}
export const sayi = (n) => Number(n || 0).toLocaleString(simdiki === 'en' ? 'en-US' : 'tr-TR'); // 1.240 / 1,240
// pistteki tabelalar büyük harflidir; i/İ ve ı/I dile göre değişir
export const tabela = (tr) => cev(tr).toLocaleUpperCase(simdiki);

// Sayfadaki sabit yazılar. İçinde kalın yazı olan uzun metinler data-cev ile işaretlidir ve bütün olarak değişir,
// öbürleri yazı yazı bulunur. Kodun sonradan değiştirdiği yazıya (ör. "Uygulanıyor…") dokunulmaz.
const ESKI = [];
function topla() {
  for (const el of document.querySelectorAll('[data-cev]')) {
    const tr = el.innerHTML;
    ESKI.push(() => { el.innerHTML = simdiki === 'en' ? EN_HTML[el.dataset.cev] || tr : tr; });
  }
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const ham = n.data, tr = ham.trim(), el = n.parentElement;
    if (!Object.hasOwn(EN, tr) || el.closest('script, style, svg, [data-cev], [translate=no]')) continue;
    const tek = el.childNodes.length === 1, node = n; // tek yazılı öğede yazı düğümü kodla yenilenmiş olabilir
    ESKI.push(() => {
      const hedef = tek ? el : node, eski = hedef.textContent.trim();
      if (eski === tr || eski === EN[tr]) hedef.textContent = ham.replace(tr, () => cev(tr));
    });
  }
  for (const ad of ['aria-label', 'title', 'placeholder']) for (const el of document.querySelectorAll(`[${ad}]`)) {
    const tr = el.getAttribute(ad);
    if (Object.hasOwn(EN, tr)) ESKI.push(() => el.setAttribute(ad, cev(tr)));
  }
}
function uygula() { document.documentElement.lang = simdiki; for (const f of ESKI) f(); }
export function dilSec(d) { simdiki = d === 'en' ? 'en' : 'tr'; uygula(); }

if (typeof document !== 'undefined') { topla(); if (simdiki !== 'tr') uygula(); } // sunucu (sunucu/sira) bölüm listesini bu dosyayla birlikte okur, orada sayfa yoktur
