// Eşya listesi: dokuz yuva, her eşya her kayakçıya takılır ve en çok üç renk bölümü ayrı ayrı boyanır.
// Burada yalnız veri var; eşyaların kayakçıya giydirilmesi takim.js'te.

const B = (id, ad, sev, o) => ({ id, ad, sev, ...o });
// sev: 0 Sıradan, 1 Nadir, 2 Epik, 3 Efsanevi · c: varsayılan renkler · ch: gösterilecek renk bölümleri
export const ESYA = {
  kask: { ad: 'Kask', items: [
    B('klasik', 'Klasik', 0, { sekil: 'yaris', m: 'yaris', c: ['#1d212a', '#12141a', '#a5161a'], ch: ['Ana', 'Şerit', 'İnce şerit'], mat: 1 }),
    B('duz', 'Düz', 0, { sekil: 'yaris', m: 'duz', c: ['#e9edf2'], ch: ['Ana'], mat: 1 }),
    B('bere', 'Ponponlu Bere', 0, { sekil: 'bere', m: 'bere', top: ['ponpon'], c: ['#c8384a', '#f4efe6', '#f4efe6'], ch: ['Ana', 'Bant ve ponpon', 'Çizgi'] }),
    B('yarisci', 'Yarışçı', 1, { sekil: 'yaris', m: 'yaris', top: ['bar'], c: ['#f3f5f7', '#c8102e', '#0c2c84'], ch: ['Ana', 'Arka ve koruma', 'Çizgi'] }),
    B('zirve', 'Zirve', 1, { sekil: 'yaris', m: 'ruzgar', c: ['#0f5f6e', '#bdf3ec', '#f5f7f9'], ch: ['Ana', 'Hatlar', 'Orta şerit'] }),
    B('kamuflaj', 'Kamuflaj', 1, { sekil: 'yaris', m: 'kamuflaj', c: ['#5b6a50', '#2f3a2c', '#b3a985'], ch: ['Ana', 'Leke 1', 'Leke 2'], mat: 1 }),
    B('kartanesi', 'Kar Taneli Bere', 1, { sekil: 'bere', m: 'norvec', top: ['ponpon'], c: ['#1f3c73', '#f4f6fa', '#f4f6fa'], ch: ['Ana', 'Bant ve ponpon', 'Desen'] }),
    B('karbon', 'Karbon', 2, { sekil: 'yaris', m: 'karbon', c: ['#3a3e46', '#ff7a00'], ch: ['Karbon', 'Çizgi'], metal: .25 }),
    B('simsek', 'Şimşek', 2, { sekil: 'yaris', m: 'simsek', c: ['#1b1d24', '#ffd21f', '#ffffff'], ch: ['Ana', 'Şimşek', 'Kenar'] }),
    B('mohawk', 'Mohawk', 2, { sekil: 'yaris', m: 'duz', top: ['mohawk'], c: ['#23262d', '#ff2f6d'], ch: ['Ana', 'Mohawk'], mat: 1 }),
    B('tamyuz', 'Tam Yüz', 2, { sekil: 'tam', m: 'duztam', top: ['cene'], c: ['#2447a8', '#f3f5f7'], ch: ['Ana', 'Çene şeridi'] }),
    B('ayi', 'Kutup Ayısı', 2, { sekil: 'pelus', m: 'pelus', top: ['ayi'], c: ['#f4f6f8', '#e9a3b0'], ch: ['Tüy', 'Kulak içi'] }),
    B('tilki', 'Tilki', 2, { sekil: 'pelus', m: 'pelus', top: ['tilki'], c: ['#e8722a', '#fff0dc'], ch: ['Tüy', 'Kulak içi'] }),
    B('alev', 'Alev', 3, { sekil: 'tam', m: 'alev', top: ['cene'], c: ['#17181c', '#ff5a1f', '#ffd23c'], ch: ['Ana', 'Alev dışı', 'Alev içi'], isik: .35 }),
    B('buz', 'Buz Kristali', 3, { sekil: 'yaris', m: 'buz', top: ['kristal'], c: ['#06245a', '#4fb4ea', '#eafaff'], ch: ['Alt', 'Üst ve kristal', 'Çatlak'], isik: .6 }),
  ] },
  gozluk: { ad: 'Gözlük', items: [
    B('klasik', 'Klasik', 0, { sekil: 'klasik', k: 'serit', c: ['#15171b', 'alev', '#15171b'] }),
    B('damali', 'Damalı', 0, { sekil: 'klasik', k: 'kare', c: ['#f0f2f4', 'ayna', '#15171b'] }),
    B('yarisci', 'Yarışçı', 1, { sekil: 'klasik', k: 'serit', c: ['#f0f2f4', 'buz', '#c8102e'] }),
    B('capraz', 'Çapraz', 1, { sekil: 'klasik', k: 'capraz', c: ['#101113', 'altin', '#ff7a00'] }),
    B('panorama', 'Panorama', 2, { sekil: 'genis', k: 'duz', c: ['#dff4ff', 'mor', '#0b2a5c'] }),
    B('neon', 'Neon', 2, { sekil: 'genis', k: 'zikzak', c: ['#15171b', 'yesil', '#c6ff3b'] }),
    B('retro', 'Retro', 2, { sekil: 'retro', k: 'duz', c: ['#7a4a2a', 'altin', '#4a2c18'] }),
    B('kasif', 'Kâşif', 3, { sekil: 'retro', k: 'serit', c: ['#c9a24a', 'siyah', '#1d4030'], metal: 1 }),
  ].map((i) => ({ ...i, ch: ['Çerçeve', 'Cam', 'Kayış'] })) },
  maske: { ad: 'Maske', items: [
    B('duz', 'Düz', 0, { m: 'duz', c: ['#15181f'], ch: ['Ana'] }),
    B('serit', 'Şeritli', 0, { m: 'serit', c: ['#0c2c84', '#c8102e', '#f3f5f7'], ch: ['Ana', 'Şerit', 'İnce çizgi'] }),
    B('zikzak', 'Zikzak', 0, { m: 'zikzak', c: ['#7c2f8f', '#ffd9f2', '#ff8fc7'], ch: ['Ana', 'Zikzak', 'İnce çizgi'] }),
    B('dag', 'Dağlar', 1, { m: 'dag', c: ['#0b2a5c', '#2b7fc4', '#eaf6ff'], ch: ['Gökyüzü', 'Arka dağ', 'Ön dağ'] }),
    B('kar', 'Kar Tanesi', 1, { m: 'kar', c: ['#2b6fc0', '#ffffff'], ch: ['Ana', 'Kar tanesi'] }),
    B('kamuflaj', 'Kamuflaj', 1, { m: 'kamuflaj', c: ['#5b6a50', '#2f3a2c', '#b3a985'], ch: ['Ana', 'Leke 1', 'Leke 2'] }),
    B('zirve', 'Zirve', 1, { m: 'topo', c: ['#0f5f6e', '#bdf3ec'], ch: ['Ana', 'Hatlar'] }),
    B('disli', 'Köpek Balığı', 2, { m: 'dis', c: ['#5c6f86', '#ffffff', '#8e1022'], ch: ['Ana', 'Dişler', 'Ağız'] }),
  ] },
  mont: { ad: 'Mont', items: [
    B('duz', 'Düz', 0, { m: 'duz', c: ['#c8102e', '#f3f5f7', '#f3f5f7'], ch: ['Ana', 'Yaka içi', 'Fermuar ve yazı'] }),
    B('klasik', 'Klasik', 0, { m: 'serit', c: ['#232938', '#a5161a', '#d3d6dc'], ch: ['Ana', 'Şerit', 'İnce çizgi'] }),
    B('blok', 'Renk Bloğu', 0, { m: 'blok', c: ['#f0b429', '#1c2b4d', '#f3f5f7'], ch: ['Ana', 'Omuz', 'Kol ucu'] }),
    B('yarisci', 'Yarışçı', 1, { m: 'capraz', c: ['#0a2a80', '#eef1f5', '#d3122e'], ch: ['Alt', 'Üst', 'Şerit'] }),
    B('zikzak', 'Zikzak', 1, { m: 'zikzak', c: ['#6d2a86', '#ff9ad0', '#fff1fa'], ch: ['Ana', 'Kalın zikzak', 'İnce zikzak'] }),
    B('zirve', 'Zirve', 1, { m: 'topo', c: ['#0d5866', '#8fe3d8', '#ffffff'], ch: ['Ana', 'Hatlar', 'Fermuar ve yazı'] }),
    B('kamuflaj', 'Kamuflaj', 1, { m: 'kamuflaj', c: ['#66755a', '#36422f', '#bdb28c'], ch: ['Ana', 'Leke 1', 'Leke 2'] }),
    B('karbon', 'Karbon', 2, { m: 'hucre', c: ['#22252b', '#ff7a00', '#ff7a00'], ch: ['Ana', 'Hücre', 'Fermuar ve yazı'] }),
    B('buz', 'Buz Kristali', 3, { m: 'buz', c: ['#0a2f74', '#8fdcf7', '#eafaff'], ch: ['Alt', 'Üst', 'Çatlak'], isik: .32 }),
  ] },
  pantolon: { ad: 'Pantolon', items: [
    B('duz', 'Düz', 0, { m: 'duz', c: ['#23272f'], ch: ['Ana'] }),
    B('klasik', 'Klasik', 0, { m: 'serit', c: ['#232938', '#a5161a', '#d3d6dc'], ch: ['Ana', 'Yan şerit', 'İnce çizgi'] }),
    B('blok', 'Renk Bloğu', 0, { m: 'blok', c: ['#1c2b4d', '#f0b429', '#f3f5f7'], ch: ['Ana', 'Alt', 'Çizgi'] }),
    B('yarisci', 'Yarışçı', 1, { m: 'capraz', c: ['#0a2a80', '#eef1f5', '#d3122e'], ch: ['Ana', 'Kenar', 'Yan şerit'] }),
    B('zikzak', 'Zikzak', 1, { m: 'zikzak', c: ['#2c2140', '#ff9ad0', '#fff1fa'], ch: ['Ana', 'Kalın zikzak', 'İnce zikzak'] }),
    B('zirve', 'Zirve', 1, { m: 'topo', c: ['#123a44', '#8fe3d8'], ch: ['Ana', 'Hatlar'] }),
    B('kamuflaj', 'Kamuflaj', 1, { m: 'kamuflaj', c: ['#66755a', '#36422f', '#bdb28c'], ch: ['Ana', 'Leke 1', 'Leke 2'] }),
    B('karbon', 'Karbon', 2, { m: 'hucre', c: ['#22252b', '#ff7a00'], ch: ['Ana', 'Hücre'] }),
    B('buz', 'Buz Kristali', 3, { m: 'buz', c: ['#0a2a68', '#3d8fd0', '#dff6ff'], ch: ['Ana', 'Geçiş', 'Çatlak'], isik: .3 }),
  ] },
  eldiven: { ad: 'Eldiven', items: [
    B('duz', 'Düz', 0, { m: 'serit', c: ['#15171c', '#4b5059', '#a5161a'], ch: ['Ana', 'Koruma', 'Çizgi'] }),
    B('bantli', 'Bantlı', 0, { m: 'zikzak', c: ['#c8102e', '#f3f5f7'], ch: ['Ana', 'Bant'] }),
    B('parmak', 'Renkli Parmak', 0, { m: 'blok', c: ['#1c2b4d', '#f0b429'], ch: ['Ana', 'Parmaklar'] }),
    B('koruma', 'Korumalı', 1, { m: 'capraz', c: ['#14181f', '#d3122e'], ch: ['Ana', 'Koruma'] }),
    B('zirve', 'Zirve', 1, { m: 'topo', c: ['#0f5f6e', '#bdf3ec'], ch: ['Ana', 'Hatlar'] }),
    B('kamuflaj', 'Kamuflaj', 1, { m: 'kamuflaj', c: ['#5b6a50', '#2f3a2c', '#b3a985'], ch: ['Ana', 'Leke 1', 'Leke 2'] }),
    B('karbon', 'Karbon', 2, { m: 'hucre', c: ['#2a2d33', '#ff7a00'], ch: ['Ana', 'Hücre'] }),
    B('buz', 'Buz Kristali', 3, { m: 'buz', c: ['#0a2f74', '#8fdcf7', '#eafaff'], ch: ['Bilek', 'Parmaklar', 'Çatlak'], isik: .3 }),
  ] },
  bot: { ad: 'Bot', items: [
    B('duz', 'Düz', 0, { m: 'ikirenk', c: ['#1a1c22', '#8c1216', '#8a9099'], ch: ['Kabuk', null, 'Tokalar'] }),
    B('ikirenk', 'İki Renk', 0, { m: 'ikirenk', c: ['#f1f3f6', '#1b2a52', '#c4cad3'], ch: ['Kabuk', 'Bilek', 'Tokalar'] }),
    B('yarisci', 'Yarışçı', 1, { m: 'serit', c: ['#0a2a80', '#eef1f5', '#d3122e'], ch: ['Kabuk', 'Şerit', 'Tokalar'] }),
    B('kamuflaj', 'Kamuflaj', 1, { m: 'kamuflaj', c: ['#66755a', '#2f3a29', '#bdb28c'], ch: ['Kabuk', 'Leke', 'Tokalar'] }),
    B('zirve', 'Zirve', 1, { m: 'topo', c: ['#0f5f6e', '#bdf3ec', '#d9dee6'], ch: ['Kabuk', 'Hatlar', 'Tokalar'] }),
    B('karbon', 'Karbon', 2, { m: 'hucre', c: ['#2a2d34', '#ff7a00', '#8d949e'], ch: ['Kabuk', 'Hücre', 'Tokalar'] }),
    B('alev', 'Alev', 2, { m: 'alev', c: ['#17181c', '#ff5a1f', '#ffd23c'], ch: ['Kabuk', 'Alev', 'Tokalar'] }),
    B('buz', 'Buz Kristali', 3, { m: 'buz', c: ['#0a3a86', '#9fe0f8', '#eafaff'], ch: ['Alt', 'Üst', 'Çatlak ve tokalar'], isik: .3 }),
  ] },
  kayak: { ad: 'Kayak', items: [
    B('duz', 'Düz', 0, { sekil: 'yaris', m: 'duz', c: ['#15181e', '#15181e', '#f3f5f7'], ch: ['Ana', 'Yan', 'Yazı ve bağlama'] }),
    B('slalom', 'Slalom', 0, { sekil: 'yaris', m: 'serit', c: ['#14171e', '#a5161a', '#565b65'], ch: ['Ana', 'Şerit', 'Çizgi ve bağlama'] }),
    B('yarisci', 'Yarışçı', 1, { sekil: 'yaris', m: 'yaris', c: ['#eef1f5', '#0a2a80', '#d3122e'], ch: ['Ana', 'Uçlar', 'Yazı ve bağlama'] }),
    B('zikzak', 'Zikzak', 1, { sekil: 'cift', m: 'zikzak', c: ['#6d2a86', '#ff9ad0', '#fff1fa'], ch: ['Ana', 'Kalın zikzak', 'İnce zikzak'] }),
    B('zirve', 'Zirve', 1, { sekil: 'genis', m: 'topo', c: ['#0d5866', '#8fe3d8', '#ffffff'], ch: ['Ana', 'Hatlar', 'Yazı ve bağlama'] }),
    B('kamuflaj', 'Kamuflaj', 1, { sekil: 'genis', m: 'kamuflaj', c: ['#66755a', '#36422f', '#d6cba4'], ch: ['Ana', 'Leke 1', 'Leke 2'] }),
    B('karbon', 'Karbon', 2, { sekil: 'genis', m: 'hucre', c: ['#22252b', '#ff7a00', '#ffffff'], ch: ['Ana', 'Hücre', 'Yazı ve bağlama'] }),
    B('alev', 'Alev', 3, { sekil: 'cift', m: 'alev', c: ['#17181c', '#ff5a1f', '#ffd23c'], ch: ['Ana', 'Alev dışı', 'Alev içi'], isik: .35 }),
    B('buz', 'Buz Kristali', 3, { sekil: 'genis', m: 'buz', c: ['#0a2f74', '#8fdcf7', '#eafaff'], ch: ['Arka', 'Uç', 'Çatlak'], isik: .5 }),
  ] },
  baton: { ad: 'Baton', items: [
    B('duz', 'Düz', 0, { sekil: 'duz', m: 'duz', c: ['#33363d', '#a5161a', '#15181e'] }),
    B('bant', 'Bantlı', 0, { sekil: 'duz', m: 'bant', c: ['#f3f5f7', '#c8102e', '#15181e'] }),
    B('sarmal', 'Sarmal', 1, { sekil: 'duz', m: 'sarmal', c: ['#17181c', '#ff7a00', '#ff7a00'] }),
    B('yarisci', 'Yarışçı', 1, { sekil: 'kivrik', m: 'duz', c: ['#0a2a80', '#d3122e', '#d3122e'] }),
    B('yarisbant', 'Yarış Bantlı', 2, { sekil: 'kivrik', m: 'bant', c: ['#17181c', '#ffd21f', '#ffd21f'] }),
    B('buz', 'Buz Sarmalı', 3, { sekil: 'kivrik', m: 'sarmal', c: ['#0a2f74', '#8fdcf7', '#eafaff'] }),
  ].map((i) => ({ ...i, ch: ['Gövde', 'Desen', 'Tutma yeri'] })) },
};
export const SEVIYE = [['Sıradan', '#aeb9ca'], ['Nadir', '#6db1ff'], ['Epik', '#b48cff'], ['Efsanevi', '#ffd166']];
export const CAM = { alev: ['Alev', '#7a1420', '#e2541c', '#ffc23a'], altin: ['Altın', '#4a2206', '#c98212', '#ffe27a'], buz: ['Buz', '#0a2a86', '#1a7fe0', '#59e0ff'], mor: ['Mor', '#0b1c6b', '#5a3df0', '#3ff0ff'], pembe: ['Pembe', '#5a0f58', '#e23a9a', '#ffb38a'], yesil: ['Yeşil', '#06352b', '#0f9d6b', '#c8ff5a'], ayna: ['Ayna', '#3c4654', '#93a1b5', '#eef4fb'], siyah: ['Siyah', '#0a0b0e', '#1c2027', '#3c4552'] };
export const bul = (s, id) => ESYA[s].items.find((i) => i.id === id) || ESYA[s].items[0];

export const YUVALAR = Object.keys(ESYA);
export const PALET = ['#ffffff', '#b9c2ce', '#5d6776', '#17191e', '#1b2743', '#0f3fb5', '#2f8fe6', '#8fdcf7', '#0f6f73', '#2fbf71', '#c6ff3b', '#ffd21f', '#ff7a00', '#d3122e', '#7a1230', '#ff5fa8', '#ffc4dd', '#7b3ff2', '#4b2a7a', '#6b3f22', '#c9a24a', '#f4e6cf', '#66755a'];
export const VARSAYILAN = { kask: 'klasik', gozluk: 'klasik', maske: 'duz', mont: 'klasik', pantolon: 'klasik', eldiven: 'duz', bot: 'duz', kayak: 'slalom', baton: 'duz' };
// Oyuncunun menüde seçtiği renk, rengi değiştirilmemiş klasik eşyaların şeridine işler
const OYUNCU_RENGI = { 'kask:klasik': 2, 'mont:klasik': 1, 'pantolon:klasik': 1, 'kayak:slalom': 1, 'bot:duz': 1 };
// Seçilen renk kumaşta ekrandaki kadar parlak durmaz: boyanmış kumaş gibi bir ton koyu
const KUMAS = (h) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.74).toString(16).padStart(2, '0')).join('');
// Hazır takımlar: 'eşya|renk 1|renk 2|renk 3'
export const TAKIMLAR = {
  Klasik: VARSAYILAN,
  Yarışçı: { kask: 'yarisci', gozluk: 'yarisci', maske: 'serit', mont: 'yarisci', pantolon: 'yarisci', eldiven: 'koruma', bot: 'yarisci', kayak: 'yarisci', baton: 'yarisci' },
  Karbon: { kask: 'karbon', gozluk: 'capraz', maske: 'dag|#14161a|#2b2f36|#ff7a00', mont: 'karbon', pantolon: 'karbon', eldiven: 'karbon', bot: 'karbon', kayak: 'karbon', baton: 'sarmal' },
  'Buz Kristali': { kask: 'buz', gozluk: 'panorama', maske: 'dag', mont: 'buz', pantolon: 'buz', eldiven: 'buz', bot: 'buz', kayak: 'buz', baton: 'buz' },
  'Kutup Ayısı': { kask: 'ayi|#f4f6f8|#ff6f9c', gozluk: 'panorama|#f0f2f4|pembe|#ff6f9c', maske: 'kar|#ff6f9c|#ffffff', mont: 'blok|#ffffff|#ff6f9c|#36a3e8', pantolon: 'duz|#36a3e8', eldiven: 'parmak|#ffffff|#ff6f9c', bot: 'ikirenk|#ffffff|#ff6f9c|#c8ccd3', kayak: 'zikzak|#ffffff|#ff6f9c|#36a3e8', baton: 'bant|#ffffff|#ff6f9c|#36a3e8' },
  Alev: { kask: 'alev', gozluk: 'klasik|#17181c|alev|#ff5a1f', maske: 'disli|#17181c|#ffffff|#ff5a1f', mont: 'zikzak|#17181c|#ff5a1f|#ffd23c', pantolon: 'zikzak|#17181c|#ff5a1f|#ffd23c', eldiven: 'koruma|#17181c|#ff5a1f', bot: 'alev', kayak: 'alev', baton: 'sarmal|#17181c|#ff5a1f|#ffd23c' },
};
export const takimAc = (t) => Object.fromEntries(YUVALAR.map((y) => { const [id, ...c] = (t[y] || VARSAYILAN[y]).split('|'); return [y, { id, c: c.length ? c : null }]; }));

const RENK = /^#[0-9a-f]{6}$/i;
// Ağdan ya da kayıttan gelen görünüm: bilinmeyen eşya ve bozuk renk varsayılana döner.
// Dönüş: yuva -> { e: eşya, c: [renk, renk, renk] }
export function gorunum(g, oyuncu) {
  const o = {};
  for (const y of YUVALAR) {
    const s = g && typeof g === 'object' && g[y] || {}, e = bul(y, typeof s.id === 'string' ? s.id : VARSAYILAN[y]);
    const ham = Array.isArray(s.c) ? s.c : [], c = [0, 1, 2].map((i) => {
      if (y === 'gozluk' && i === 1) return Object.hasOwn(CAM, ham[i]) ? ham[i] : e.c[i];
      return RENK.test(ham[i]) ? ham[i] : e.c[i] || null;
    });
    const k = OYUNCU_RENGI[y + ':' + e.id];
    if (k !== undefined && !RENK.test(ham[k]) && RENK.test(oyuncu)) c[k] = KUMAS(oyuncu);
    if (c[1] === null) c[1] = y === 'bot' ? c[0] : ham[1] || c[0];
    if (c[2] === null) c[2] = c[1];
    o[y] = { e, c };
  }
  return o;
}

// Rakipler için rastgele ama her rakipte sabit görünüm. Desen sayısı bilerek az: yarış öncesi inen dosya küçük kalsın.
const RAKIP = {
  kask: ['klasik', 'klasik', 'duz', 'yarisci', 'bere', 'simsek', 'zirve', 'karbon'], gozluk: ['klasik', 'yarisci', 'panorama', 'capraz'], maske: ['duz', 'duz', 'serit', 'dag'],
  ust: [['klasik', 'klasik'], ['duz', 'duz'], ['blok', 'blok'], ['yarisci', 'yarisci'], ['klasik', 'duz'], ['blok', 'duz'], ['zikzak', 'duz']],
  eldiven: ['duz', 'koruma', 'parmak'], bot: ['duz', 'ikirenk', 'yarisci'], kayak: ['duz', 'slalom', 'yarisci'], baton: ['duz', 'bant'],
};
const UCLU = [['#1b2743', '#e23a35', '#e9ecf1'], ['#0f3fb5', '#ffd21f', '#ffffff'], ['#0f6f73', '#c6ff3b', '#f4f6fa'], ['#17191e', '#ff7a00', '#e9ecf1'], ['#7b3ff2', '#ffc4dd', '#ffffff'], ['#d3122e', '#17191e', '#ffffff'], ['#f3f5f7', '#2f8fe6', '#17191e'], ['#2fbf71', '#17191e', '#f3f5f7'], ['#ffd21f', '#1b2743', '#ffffff'], ['#8fdcf7', '#1b2743', '#ffffff']];
export function rastgele(tohum) {
  let h = 0; for (const ch of String(tohum)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; }, sec = (l) => l[Math.floor(r() * l.length)];
  r(); r();
  const [a, b, c] = sec(UCLU), [mont, pantolon] = sec(RAKIP.ust), koyu = r() < 0.5 ? '#17191e' : a, tek = pantolon === 'duz';
  return {
    mont: { id: mont, c: [a, b, c] }, pantolon: { id: pantolon, c: tek ? [koyu, b, c] : [a, b, c] },
    kask: { id: sec(RAKIP.kask), c: r() < 0.7 ? [a, b, c] : null }, gozluk: { id: sec(RAKIP.gozluk), c: ['#17191e', sec(Object.keys(CAM)), b] }, maske: { id: sec(RAKIP.maske), c: [r() < 0.5 ? a : b, c, b] },
    eldiven: { id: sec(RAKIP.eldiven), c: [koyu, b, c] }, bot: { id: sec(RAKIP.bot), c: [r() < 0.5 ? b : koyu, a, '#c4cad3'] }, kayak: { id: sec(RAKIP.kayak), c: [a, b, c] }, baton: { id: sec(RAKIP.baton), c: ['#c9ced6', b, '#17191e'] },
  };
}
