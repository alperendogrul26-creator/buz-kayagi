// Kare kaydı: oynarken her karenin süresi bölümlerine ayrılır (oyun mantığı, kayakçılar, çizim hazırlığı, çizim komutları,
// ekran yazıları, kareler arası boşluk). Telefonda hangi bölümün uzadığını görmek için; yalnız deneme sürümünde, istenince açılır.
// Kapalıyken iz() tek bir karşılaştırmadır.
export const K = { on: false };

// bölüm değişir: geçen süre biten bölüme yazılır
export function iz(ad) {
  if (!K.on) return;
  const t = performance.now(); K.S[K.ad] = (K.S[K.ad] || 0) + (t - K.son); K.son = t; K.ad = ad;
}
// çizilen her karenin başında
export function kareBas(now) {
  if (!K.on) return;
  const t = performance.now();
  // yarışa dönüşün ilk saniyeleri sayılmaz: ilk deneme hep olağan oyun olduğu için ona haksızlık olurdu
  if (K.rafSon) { if (K.atla > 0) K.atla--; else { K.S[K.ad] = (K.S[K.ad] || 0) + (t - K.son); K.F.push({ g: now - K.rafSon, b: K.b, r: K.r, v: K.v, t: K.t, k: K.k++, S: K.S }); } }
  K.S = {}; K.b = 0; K.r = 0; K.rafSon = now; K.ad = 'bas'; K.son = t;
  if (K.F.length >= K.n) return bitir();
  // sıradaki deneme: aynı yarışta, aynı dakikada bir özellik kısa süre kapatılır; fark gerçek koşulda görülür
  const o = Math.floor(K.F.length / K.blok), n = K.V.length, v = sira(o, n);
  K.t = Math.floor(o / n);
  if (v !== K.v) { K.V[K.v].kapat && K.V[K.v].kapat(); K.v = v; K.k = 0; K.V[v].ac && K.V[v].ac(); }
}
// Denemelerin sırası her turda değişir: her deneme her turda başka bir denemenin ardından gelir (sıra sabitken olağan oyun
// hep "bekleyerek" denemesinin ardından ölçülüyor, ona haksızlık oluyordu). İlk blok olağan oyundur.
function sira(o, n) {
  const t = Math.floor(o / n), i = o % n, z = i === 0 ? 0 : i % 2 ? (i + 1) / 2 : n - i / 2; // 0 1 5 2 4 3: ardışık farklar hep ayrı
  return (z + t) % n;
}
export function bitir() {
  if (!K.on) return;
  K.on = false; K.V[K.v].kapat && K.V[K.v].kapat();
  const f = K.bitti; K.bitti = null; f && f();
}
// V: [{ ad, ac, kapat }] denemeler (ilki olağan oyun); her biri blok kare sürer, tur kez dönülür
export function baslat(V, blok, tur, bitti) { Object.assign(K, { on: true, F: [], S: {}, b: 0, r: 0, V, blok, n: V.length * blok * tur, v: 0, t: 0, k: 0, atla: Math.min(150, blok * 2), bitti, ad: 'bas', son: performance.now(), rafSon: 0 }); }

const ISIN = 14; // deneme değişince ilk kareler sayılmaz (çözünürlük değişimi, gölgenin yeniden çizilmesi)
// r: 40 m içinde görünen rakip sayısı
// b: 1 rüzgâr koridoru, 2 boost, 4 havada, 8 karede birden çok fizik adımı, 16 fizik adımı yok, 32 kopya tamponu yeniden yüklendi (16 KB+)
export function ozet(ek) {
  const F = K.F, n = F.length; if (!n) return null;
  const y = (v) => Math.round(v * 100) / 100, top = (L, f) => L.reduce((s, x) => s + f(x), 0);
  const O0 = F.filter((f) => f.v === 0 && f.k >= ISIN), adlar = [...new Set(F.flatMap((f) => Object.keys(f.S)))];
  const ort = (L) => { const o = { kare: L.length }; if (!L.length) return o; o.ara = y(top(L, (f) => f.g) / L.length); for (const a of adlar) { const v = y(top(L, (f) => f.S[a] || 0) / L.length); if (v >= 0.02) o[a] = v; } return o; };
  const g = O0.map((f) => f.g).sort((a, b) => a - b), m = g.length || 1;
  return { at: Date.now(), ...ek, kare: n,
    ara: { ort: y(top(g, (x) => x) / m), p50: y(g[m >> 1] || 0), p95: y(g[Math.floor(m * 0.95)] || 0), enCok: y(g[m - 1] || 0), gec20: g.filter((x) => x > 20).length, gec30: g.filter((x) => x > 30).length, sayi: g.length },
    olagan: ort(O0), gec: ort(O0.filter((f) => f.g > 20)), zamaninda: ort(O0.filter((f) => f.g <= 20)), koridor: ort(O0.filter((f) => f.b & 1)), boost: ort(O0.filter((f) => f.b & 2)), duz: ort(O0.filter((f) => !(f.b & 3))),
    // denemeler: geciken kare yüzdesi (tur tur) ve ortalama kare arası
    deneme: K.V.map((V, i) => { const L = F.filter((f) => f.v === i && f.k >= ISIN), tur = [];
      for (let t = 0; t * K.blok * K.V.length < n; t++) { const T = L.filter((f) => f.t === t); if (T.length > 10) tur.push(Math.round(100 * T.filter((f) => f.g > 20).length / T.length)); }
      const o = { ad: V.ad, kare: L.length, ara: L.length ? y(top(L, (f) => f.g) / L.length) : 0, gecYuzde: L.length ? Math.round(100 * L.filter((f) => f.g > 20).length / L.length) : 0, kacan: L.length ? Math.round(1000 * L.filter((f) => f.g > 27).length / L.length) / 10 : 0, tur, cagri: L.length ? y(top(L, (f) => top(Object.entries(f.S), ([k, v]) => (k === 'bosta' ? 0 : v))) / L.length) : 0 };
      if (L.length && L.some((f) => f.S['ciz:gpu'] != null)) { const q = L.map((f) => f.S['ciz:gpu'] || 0).sort((a, b) => a - b); o.gpu = { ort: y(top(q, (x) => x) / q.length), p95: y(q[Math.floor(q.length * 0.95)]), enCok: y(q[q.length - 1]) }; }
      return o; }),
    // kopya tamponunun yeniden yüklendiği kareler (bütün denemelerde): o karenin ve bir sonrakinin gecikme oranı, yüklemesiz karelere karşı
    yukleme: (() => { const L = F.filter((f) => f.k >= ISIN), yz = (T) => ({ kare: T.length, gecYuzde: T.length ? Math.round(1000 * T.filter((f) => f.g > 20).length / T.length) / 10 : 0 }), i = new Set(); F.forEach((f, k) => { if (f.b & 32) { i.add(f); if (F[k + 1]) i.add(F[k + 1]); } });
      return { var: yz(L.filter((f) => i.has(f))), yok: yz(L.filter((f) => !i.has(f))) }; })(),
    // görünen rakip sayısına göre (rakiplerin gizlendiği deneme dışındaki bütün kareler): geciken yüzde, kare arası, çağrı içi süre, beklemeli denemede ekran kartı süresi
    rakip: (() => { const L = F.filter((f) => f.k >= ISIN && !K.V[f.v].rakipsiz), o = {};
      for (const [ad, s] of [['yok', (r) => r === 0], ['bir', (r) => r === 1], ['cok', (r) => r >= 2]]) { const T = L.filter((f) => s(f.r)), G = T.filter((f) => f.S['ciz:gpu'] != null);
        o[ad] = { kare: T.length, gecYuzde: T.length ? Math.round(1000 * T.filter((f) => f.g > 20).length / T.length) / 10 : 0, ara: T.length ? y(top(T, (f) => f.g) / T.length) : 0, cagri: T.length ? y(top(T, (f) => top(Object.entries(f.S), ([k, v]) => (k === 'bosta' ? 0 : v))) / T.length) : 0, gpu: G.length ? y(top(G, (f) => f.S['ciz:gpu']) / G.length) : null }; }
      return o; })(),
    // en uzun 8 olağan kare: hangi bölüm uzamış
    uzun: [...O0].sort((a, b) => b.g - a.g).slice(0, 8).map((f) => ({ g: y(f.g), b: f.b, r: f.r, ...Object.fromEntries(Object.entries(f.S).filter(([, v]) => v >= 1).map(([k, v]) => [k, y(v)])) })) };
}
