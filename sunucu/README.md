# Adsız oyun kaydı (sunucu)

Supabase projesi `ski-cross` (Frankfurt, ücretsiz plan). Oyun tarafı: `public/js/istatistik.js`, ayar: Ayarlar > Gizlilik.

- `kayit.sql`: tablolar ve yazma işlevi. `zamanla.sql`: 180 günden eski kayıtlar her gece silinir. `rapor.sql`: raporlar (`rapor` şeması, dışarıya kapalı).
- `kayit/index.ts`: kayıtları alan uç işlev (`verify_jwt` kapalı, girişsiz).
- Oyuncu numarası, ad ve IP adresi tutulmaz. Yeni bir bilgi eklenirse hem `kayit_yaz` içindeki izinli listeye hem gizlilik metnine (index.html, ingilizce.js, gizlilik.html) yazılmalı.
- Ücretsiz plan bir hafta hiç kullanılmazsa projeyi uyutur; oyun o sırada çalışır, kayıtlar telefonda bekler (en çok 80).

Raporlar: `select * from rapor.bolum;` (bölüm bölüm bırakma), `rapor.gorev` (görevin kaçta kaldığı), `rapor.cikis`, `rapor.gun` (ertesi gün dönenler), `rapor.akicilik`, `rapor.hata`.

# Günlük yarış ve dünya sıralaması

Oyun tarafı: `public/js/siralama.js` (ekran ve istekler), `gunluk.js` (günün pisti ve ödüller), `iz.js` (koşu izi). Adsız kayıtla bağı yoktur.

- `sira.sql`: tablolar (`oyuncu`, `kosu`, `derece`) ve yalnız uç işlevin çağırabildiği `sira_*` işlevleri; her gece 03:25 (UTC) `sira_temizle`.
- `sira/index.ts`: uç işlev (`verify_jwt` kapalı). `ad.js` takma adı, `denet.js` koşunun izini denetler. Pisti oyunun kendi dosyalarından (`tracks.js`, `gunluk.js`, `levels.js` ve onların çağırdıkları; `dil.js` artık `surum.js`'i de ister) kurar: **pist üretimi ya da günün kuralları değişince uç işlev de yeniden yüklenmeli**, yoksa oyuncular "yeni sürüm var" yanıtı alır.
- Bir hileciyi gizlemek: `update public.oyuncu set engel = true where ad = '…';`
- Hile sınırları (`denet.js` SINIR, m/sn, pistin hız çarpanına bölünmüş): bilgisayar sürücünün 8 günlük en iyi koşularında 0,5 sn'lik en yüksek hız 65-70, 3 sn'lik 62-68, 15 sn'lik 49-57, ortalama 46-52 çıktı. Yüzde 15 hızlandırılmış koşularda 0,5 sn'lik değer 77-81. Sınırlar 76, 72, 66 ve 61. Oyun hızını biraz artıran ya da oyunu bilgisayara oynatan birini bu denetim yakalamaz.

# Meydan okuma

Oyun tarafı: `public/js/meydan.js`. Link: `…/#m` + 8 harfli kod.

- `meydan.sql` (`sira.sql`'den sonra kurulur): `meydan` (kod, pist, süre, iz), `meydan_kosu` (deneyenlerin en iyi süresi), `sira_meydan*` işlevleri; her gece 30 günden eskiler silinir. Uç işlev aynı: `sira/index.ts` (`meydanAc`, `meydan`, `meydanBitir`, `meydanlar`).
- Pist günlük yarışın günü ya da bir bölümdür; uç işlev bölümün pistini de `levels.js`'ten kurar. **Bölümlerin haritası, hızı ya da engelleri değişirse uç işlev yeniden yüklenmeli.** Eski meydan okumalar o zaman "pist değişti" der.
- 25 bölümün hepsinde bilgisayar sürücünün koşusu denetimden geçti (0,5 sn'lik en yüksek hız 48-70).
- Oyuncu başına günde 30 meydan okuma, link başına 200 deneyen.

# Arkadaşlar

Oyun tarafı: `public/js/arkadas.js`. Arkadaş linki: `…/#a` + 6 harfli arkadaş kodu.

- `arkadas.sql` (`meydan.sql`'den sonra kurulur): `kart` (arkadaş kodu, gizli haber kanalı, açık mı), `arkadas` (karşılıklı iki satır ya da engel), `mesaj` (hazır söz numarası, meydan okuma kodu, oda kodu), `sira_ark*` işlevleri. Mesajlar 30 gün, çağrılar 1 gün sonra silinir. `sira_meydanlar` işlevini yenisiyle değiştirir (arkadaştan gelen meydan okumalar da listede).
- Uç işlev aynı: `sira/index.ts` (`ark`, `arkGit`, `arkEkle`, `arkCikar`, `arkYolla`, `arkSohbet`).
- Haber: bir şey gelince `realtime.send` ile oyuncunun gizli kanalına (`ark-` + uuid) boş ileti gider, oyun da listesini `ark` ile ister. Realtime ayarlarında "Allow public access" açık olmalı; kapalıysa oyun listeyi 20 saniyede bir ister. Yarış sürerken bağlantı kapalıdır.
- Arkadaşlık yalnız kodu bilen ekleyince kurulur. Odada "Ekle" tuşu, isteyenin kodunu odanın içinden (sunucusuz) karşıdakine yollar; o kabul ederse eklenir.
- Sınırlar: 100 arkadaş, dakikada 15 ve günde 300 mesaj, günde 30 yanlış kod.
- Hazır sözlerin sırası (`arkadas.js` SOZ) değişmez, yenisi sona eklenir.
