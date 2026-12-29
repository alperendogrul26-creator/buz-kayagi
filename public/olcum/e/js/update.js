// Kendini güncelleme: ana ekrana eklenen oyun (iOS) eski index.html'i önbellekten açabiliyor.
// Açılışta ve oyuna geri dönünce sunucudaki sürüm damgasına bakılır; farklıysa sayfa yenilenir.
const TRIED = 'buzkayagi_update';
const MIN_GAP = 60000; // geri dönüşlerde en fazla dakikada bir bak
const current = () => new URL(import.meta.url).searchParams.get('v'); // yayın iş akışı ?v=SHA ekler; yerelde yok

async function liveVersion() {
  const r = await fetch(location.pathname, { cache: 'reload' }); // önbelleği atla ve tazele
  if (!r.ok) return null;
  const m = /js\/main\.js\?v=([0-9a-f]+)/.exec(await r.text());
  return m && m[1];
}

// isIdle: oyuncu menüde boşta mı (yarışta, lobide ya da yazı yazarken yenilenmez)
export function watchUpdates(isIdle) {
  const mine = current();
  if (!mine) return;
  let last = -Infinity;
  const check = async () => {
    if (performance.now() - last < MIN_GAP || !isIdle()) return;
    last = performance.now();
    let live = null;
    try { live = await liveVersion(); } catch (e) { return; } // internet yok: eldeki sürümle devam
    if (!live || live === mine || !isIdle()) return;
    try {
      if (sessionStorage.getItem(TRIED) === live) return; // bu sürüm için bir kez yenilendi, döngüye girme
      sessionStorage.setItem(TRIED, live);
    } catch (e) { return; }
    // jenerik oynayıp bittiyse yenilenen sayfada baştan oynamasın
    try { if (!document.getElementById('jenerik')) sessionStorage.setItem('buzkayagi_jenerik', '1'); } catch (e) { /* kayıt kapalı */ }
    try { localStorage.setItem('buzkayagi_boot', '0'); } catch (e) { /* kayıt kapalı */ } // bilerek yenileniyor: çökme koruması (assets.js) bunu çökme saymasın
    location.replace(`${location.pathname}?v=${live}${location.hash}`);
  };
  check();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
}
