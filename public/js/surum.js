// Açılış koruması: sayfa (index.html) ile kod aynı yayından mı?
// Telefon eski sayfayı saklayıp yeni kodu indirebilir; o zaman kod sayfada olmayan bir düğmeyi arar, oyun yarıda kalır, menü ölü görünür.
// Bu dosya main.js'in İLK importu kalmalı ve hiçbir şey import etmemeli: uyuşmazlıkta burada hata fırlatılır, oyunun öbür dosyaları
// hiç çalışmaz, oyuncunun kaydına dokunulmaz. Damgaları (?v=) yayın iş akışı ekler; yerelde ve uygulamada damga yoktur, denetim atlanır.
export const EK = new URL(import.meta.url).search; // sonradan çağrılan dosyaların adresine eklenir
export const KOD = new URL(import.meta.url).searchParams.get('v') || '';
const betik = document.querySelector('script[src^="js/main.js"]');
export const SAYFA = (/\?v=(\w+)/.exec(betik ? betik.getAttribute('src') : '') || [])[1] || '';
const SAY = 'buzkayagi_kurtar', NOT = 'buzkayagi_onarim', EN_COK = 2, OMUR = 600000;
const q = new URLSearchParams(location.search);

window.__surum = { KOD, SAYFA }; // index.html: bu dosya çalıştı, gerisi burada
addEventListener('DOMContentLoaded', () => { // main.js bundan önce biter
  if (!window.__hazir) return kurtar(KOD && KOD !== SAYFA ? 'surum' : 'hata');
  // oyun açıldı: sayaç silinir, adres temizlenir (telefon bu adresi saklayıp günler sonra yeniden açabilir)
  try { sessionStorage.removeItem(SAY); } catch (e) { /* kayıt kapalı */ }
  if (q.has('k')) { q.delete('k'); const s = q.toString(); history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); }
});
if (KOD && KOD !== SAYFA) { kurtar('surum'); throw new Error(`surum uyusmuyor: sayfa ${SAYFA || 'damgasiz'}, kod ${KOD}`); }

// önceki açılışta ne onarıldı (adsız kayda yazılır, istatistik.js); okununca silinir
export function onarimNotu() {
  try { const n = JSON.parse(localStorage.getItem(NOT)); if (n) localStorage.removeItem(NOT); return n; } catch (e) { return null; }
}

// Yeni sayfa ve bütün kod önbellek atlanarak iner, birbirini tuttuğu görülür, ancak ondan sonra yenilenir. Olmazsa açıklama çıkar.
// neden: 'surum' sayfa ile kod uyuşmuyor ya da kod inmedi, 'hata' oyun açılırken hata verdi
export function kurtar(neden) {
  if (window.__kurtariyor) return; window.__kurtariyor = true;
  // kaçıncı deneme: depo kapalıysa adresteki sayı kullanılır; 10 dakikadan eskisi sayılmaz
  const say = (x) => { const [n, t] = String(x || '').split('.'); return Math.abs(Date.now() - t) < OMUR ? +n || 0 : 0; };
  let n = say(q.get('k')); try { n = Math.max(n, say(sessionStorage.getItem(SAY))); } catch (e) { /* kayıt kapalı */ }
  if (n >= EN_COK) return dur();
  perde('Oyun güncelleniyor…', 'Updating the game…', 'Altınların ve ilerlemen duruyor.', 'Your gold and progress are safe.');
  try { sessionStorage.setItem(SAY, `${n + 1}.${Date.now()}`); } catch (e) { /* kayıt kapalı */ }
  try { localStorage.setItem('buzkayagi_boot', '0'); } catch (e) { /* kayıt kapalı */ } // bilerek yenileniyor: çökme koruması (assets.js) bunu çökme saymasın
  if (neden === 'surum' && !n) try { localStorage.setItem(NOT, JSON.stringify({ t: Date.now(), m: `surum uyusmazligi onarildi [${SAYFA || '?'}+${KOD || '?'}]` })); } catch (e) { /* kayıt kapalı */ }

  const al = async (u) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
    try { const r = await fetch(u, { cache: 'reload', signal: c.signal }); if (!r.ok) throw new Error(u); return await r.text(); } finally { clearTimeout(t); }
  };
  const tut = (metin, v) => [...metin.matchAll(/from '\.\/[a-z]+\.js\?v=(\w+)'/g)].every((x) => x[1] === v);
  const dene = async (kalan) => {
    try {
      const html = await al(location.pathname), v = (/src="js\/main\.js\?v=(\w+)"/.exec(html) || [])[1];
      const kodlar = v ? await Promise.all([...new Set(html.match(/(?:js\/[a-z]+\.js|style\.css)\?v=\w+/g))].map(al)) : [];
      if (v && kodlar.every((x) => tut(x, v))) return git(n + 1, v);
    } catch (e) { /* internet yok ya da yayın yarıda */ }
    if (kalan) setTimeout(dene, 2500, kalan - 1); else dur();
  };
  function git(k, v) {
    q.delete('k'); q.delete('v'); const s = q.toString();
    location.replace(`${location.pathname}?${v ? `v=${v}&` : ''}k=${k}.${Date.now()}${s ? '&' + s : ''}${location.hash}`);
  }
  function dur() {
    const yeniden = () => { try { sessionStorage.removeItem(SAY); } catch (e) { /* kayıt kapalı */ } git(0, q.get('v')); };
    if (neden === 'surum') perde('Oyun güncellenemedi', 'The game could not be updated', 'Altınların ve ilerlemen duruyor. İnternetini kontrol edip yeniden dene.', 'Your gold and progress are safe. Check your connection and try again.', yeniden);
    else perde('Oyun açılamadı', 'The game could not start', 'Altınların ve ilerlemen duruyor. Yeniden dene.', 'Your gold and progress are safe. Please try again.', yeniden);
  }
  dene(2);
}

// style.css ve dil.js de eski ya da eksik olabilir: görünüm ve iki dil burada
function perde(tr, en, trAlt, enAlt, yeniden) {
  let ing = false; try { ing = JSON.parse(localStorage.getItem('buzkayagi')).lang === 'en'; } catch (e) { /* kayıt yok: Türkçe */ }
  const d = document.getElementById('surumPerde') || document.createElement('div'); d.id = 'surumPerde'; d.setAttribute('role', 'alert');
  d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0a1a3a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;text-align:center;font:600 18px system-ui';
  const koy = (ad, yazi, css) => { const e = document.createElement(ad); e.textContent = yazi; e.style.cssText = css; d.append(e); return e; };
  d.textContent = ''; koy('b', ing ? en : tr, 'font-size:24px'); koy('span', ing ? enAlt : trAlt, 'max-width:34em');
  if (yeniden) koy('button', ing ? 'Try again' : 'Yeniden dene', 'font:800 20px system-ui;padding:12px 34px;border:0;border-radius:10px;background:#e4002b;color:#fff').onclick = yeniden;
  document.body.append(d);
}
