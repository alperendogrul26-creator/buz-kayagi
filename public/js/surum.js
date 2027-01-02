// Açılış koruması: sayfa (index.html) ile kod aynı yayından mı?
// Telefon eski sayfayı saklayıp yeni kodu indirebilir; o zaman kod sayfada olmayan bir düğmeyi arar, oyun yarıda kalır, menü ölü görünür.
// Burada uyuşmazlık görülür ve onarım başlar; oyunu durduran uyum.js'tir. Hiçbir şey import etmez, oyuncunun kaydına dokunmaz.
// dil.js'ten de çağrılır: sayfa dil.js'i ayrıca yüklediği için oyunun bir dosyası inmese de koruma çalışır.
// Damgaları (?v=) yayın iş akışı ekler; yerelde, uygulamada ve sunucuda (sunucu/sira levels.js'i kullanır) damga yoktur, denetim atlanır.
export const EK = new URL(import.meta.url).search; // sonradan çağrılan dosyaların adresine eklenir
export const KOD = new URL(import.meta.url).searchParams.get('v') || '';
const tarayici = typeof document === 'object', betik = tarayici && document.querySelector('script[src^="js/main.js"]');
export const SAYFA = (/\?v=(\w+)/.exec(betik ? betik.getAttribute('src') : '') || [])[1] || '';
export const ayri = !!KOD && KOD !== SAYFA;
const SAY = 'buzkayagi_kurtar', NOT = 'buzkayagi_onarim', EN_COK = 2, OMUR = 600000;
const q = new URLSearchParams(tarayici ? location.search : '');

if (tarayici) {
  let patladi = false; addEventListener('error', () => { patladi = true; }); // oyun açılırken hata verdi; inmeyen dosya bunu tetiklemez
  window.__surum = { KOD, SAYFA, kurtar }; // index.html: bu dosya çalıştı, gerisi burada; bir dosya takılırsa kurtar'ı oradan çağırır
  addEventListener('DOMContentLoaded', () => { // main.js bundan önce biter
    if (!window.__hazir) return kurtar(patladi && !ayri ? 'hata' : 'surum');
    // oyun açıldı: sayaç silinir, adres temizlenir (telefon bu adresi saklayıp günler sonra yeniden açabilir)
    try { sessionStorage.removeItem(SAY); } catch (e) { /* kayıt kapalı */ }
    if (q.has('k')) { q.delete('k'); const s = q.toString(); history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); }
  });
  if (ayri) kurtar('surum');
}

// önceki açılışta ne onarıldı (adsız kayda yazılır, istatistik.js); okununca silinir
export function onarimNotu() {
  try { const n = JSON.parse(localStorage.getItem(NOT)); if (n) localStorage.removeItem(NOT); return n; } catch (e) { return null; }
}

// Yeni sayfa ve bütün kod önbellek atlanarak iner, birbirini tuttuğu görülür, ancak ondan sonra yenilenir. Olmazsa açıklama çıkar.
// neden: 'surum' sayfa ile kod uyuşmuyor ya da kod inmedi, 'hata' oyun açılırken hata verdi
// takili: dosya ne indi ne hata verdi (index.html bekçisi); bu arada gelirse onarımdan vazgeçilir, oyun açılır
export function kurtar(neden, takili) {
  if (window.__kurtariyor) return; window.__kurtariyor = true;
  const geldi = () => { if (!takili || !window.__hazir) return false; window.__kurtariyor = false; const d = document.getElementById('surumPerde'); if (d) d.remove(); return true; };
  // kaçıncı deneme: depo kapalıysa adresteki sayı kullanılır; 10 dakikadan eskisi sayılmaz
  const say = (x) => { const [n, t] = String(x || '').split('.'); return Math.abs(Date.now() - t) < OMUR ? +n || 0 : 0; };
  let n = say(q.get('k')); try { n = Math.max(n, say(sessionStorage.getItem(SAY))); } catch (e) { /* kayıt kapalı */ }
  if (n >= EN_COK) { if (takili) return; return dur(); }
  if (neden === 'surum' && !n) try { localStorage.setItem(NOT, JSON.stringify({ t: Date.now(), m: ayri ? `surum uyusmazligi onarildi [${SAYFA || '?'}+${KOD}]` : `${takili ? 'takilan' : 'inmeyen'} dosya onarildi [${SAYFA}]` })); } catch (e) { /* kayıt kapalı */ }
  basla(2);

  function basla(kalan) {
    perde('Oyun güncelleniyor…', 'Updating the game…', 'Altınların ve ilerlemen duruyor.', 'Your gold and progress are safe.');
    dene(kalan);
  }
  async function dene(kalan) {
    // yavaş internette tek dosyaya değil ilerlemeye bakılır: 40 sn hiçbir dosya bitmezse vazgeçilir
    const c = new AbortController(); let t; const ilerle = () => { clearTimeout(t); t = setTimeout(() => c.abort(), 40000); };
    const al = async (u) => { const r = await fetch(u, { cache: 'reload', signal: c.signal }); if (!r.ok) throw new Error(u); const x = await r.text(); ilerle(); return x; };
    try {
      ilerle();
      const html = await al(location.pathname), m = /src="js\/main\.js(?:\?v=(\w+))?"/.exec(html), v = m && m[1];
      const kodlar = await Promise.all([...new Set(html.match(/(?:js\/[a-z]+\.js|style\.css)\?v=\w+/g))].map(al));
      // her dosyanın çağırdığı damga sayfanınkiyle aynı mı (damgasız sayfa: yerel ya da uygulama)
      if (m && (v || !SAYFA) && kodlar.every((x) => [...x.matchAll(/from '\.\/[a-z]+\.js\?v=(\w+)'/g)].every((y) => y[1] === v))) return git(n + 1, v);
    } catch (e) { if (c.signal.aborted) kalan = 0; /* internet yok ya da yayın yarıda; takılıp kaldıysa yeniden bekletmeden düğme gelir */ } finally { clearTimeout(t); c.abort(); }
    if (kalan) setTimeout(dene, 2500, kalan - 1); else dur();
  }
  function git(k, v) {
    if (geldi()) return;
    try { sessionStorage.setItem(SAY, `${k}.${Date.now()}`); } catch (e) { /* kayıt kapalı */ }
    try { localStorage.setItem('buzkayagi_boot', '0'); } catch (e) { /* kayıt kapalı */ } // bilerek yenileniyor: çökme koruması (assets.js) bunu çökme saymasın
    q.delete('k'); q.delete('v'); const s = q.toString();
    setTimeout(dur, 20000); // yenileme yarıda kalırsa düğme gelsin
    location.replace(`${location.pathname}?${v ? `v=${v}&` : ''}k=${k}.${Date.now()}${s ? '&' + s : ''}${location.hash}`);
  }
  // düğme sayfadan ayrılmadan önce dosyaları yeniden indirir: internet hâlâ yoksa bu ekran kalır
  function dur() {
    if (geldi()) return;
    const yeniden = () => { n = 0; basla(0); };
    if (neden === 'surum') perde('Oyun güncellenemedi', 'The game could not be updated', 'Altınların ve ilerlemen duruyor. İnternetini kontrol edip yeniden dene.', 'Your gold and progress are safe. Check your connection and try again.', yeniden);
    else perde('Oyun açılamadı', 'The game could not start', 'Altınların ve ilerlemen duruyor. Yeniden dene.', 'Your gold and progress are safe. Please try again.', yeniden);
  }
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
