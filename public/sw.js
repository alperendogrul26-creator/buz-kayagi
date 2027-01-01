// Telefonda dosya saklama. Yalnız adresinde içerik özeti (?h=) olan dosyalara karışır: bir kez inen görsel, model ve kütüphane
// değişmedikçe yeniden inmez. Sayfa, kod ve öbür her istek tarayıcının olağan yolundan gider (sürüm yenilemesi: js/update.js).
const DEPO = 'ski-dosya-1';
const saklanir = (u) => u.origin === location.origin && u.searchParams.has('h');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
// içerik adresteki özetle aynı mı (tools/surum.py: SHA-1'in ilk 8 hanesi). Yayın değişirken yeni adresle eski dosya gelebilir; o saklanmaz
async function dogru(adres, r) {
  const o = new Uint8Array(await crypto.subtle.digest('SHA-1', await r.clone().arrayBuffer()));
  return [...o.slice(0, 4)].map((x) => x.toString(16).padStart(2, '0')).join('') === new URL(adres).searchParams.get('h');
}
async function koy(c, adres, r) {
  if (!await dogru(adres, r)) return;
  await c.put(adres, r);
  for (const k of await c.keys(adres, { ignoreSearch: true })) if (k.url !== adres) await c.delete(k); // aynı dosyanın eski hâli
}
// bu denetimden önce yanlış saklanmış dosyalar bir kez ayıklanır; doğru olanlar kalır, yeniden inmez. Boş depo "yapıldı" işaretidir
async function ayikla(c) {
  const iz = 'ski-denetim-1 ' + self.registration.scope;
  if (await caches.has(iz)) return;
  for (const k of await c.keys()) { const r = await c.match(k); if (r && !await dogru(k.url, r)) await c.delete(k); }
  await caches.open(iz);
}
self.addEventListener('fetch', (e) => {
  const q = e.request;
  if (q.method !== 'GET' || q.headers.has('range') || !saklanir(new URL(q.url))) return;
  e.respondWith((async () => {
    let c = null;
    try { c = await caches.open(DEPO); const r = await c.match(q.url); if (r) return r; } catch (x) { /* depo kapalı: ağdan */ }
    const r = await fetch(q);
    if (c && r.status === 200) { const k = r.clone(); e.waitUntil(koy(c, q.url, k).catch(() => {})); }
    return r;
  })());
});
// ilk açılışta dosyalar bu betikten önce indi: sayfa listeyi yollar, tarayıcı önbelleğinden depoya alınır
self.addEventListener('message', (e) => {
  const L = (e.data && e.data.sakla) || [];
  e.waitUntil((async () => {
    const c = await caches.open(DEPO);
    for (const u of L) { try { if (!saklanir(new URL(u)) || await c.match(u)) continue; const r = await fetch(u); if (r.status === 200) await koy(c, u, r); } catch (x) { /* sonraki açılışta yeniden denenir */ } }
    await ayikla(c);
  })());
});
