# ❄️ Buz Kayağı Yarışı

Telefondan oynanan 3D kayak yarışı: zirveden aşağı, ağaçların ve kayaların arasından drift yaparak iniş. iPhone ve Android'de tarayıcıdan çalışır, uygulama mağazası gerekmez.
Bilgisayar gerekmez: bir telefon oda kurar, diğerleri oda koduyla katılır.

## Oynama (bilgisayar gerekmez)

1. Herkes oyunun linkini telefonunda açar (Safari / Chrome). İstersen paylaş menüsünden **Ana Ekrana Ekle**: uygulama gibi tam ekran açılır.
2. Biri **Oda Kur**'a basar. Ekranda 4 harfli bir **oda kodu** çıkar (ya da **Davet et** ile link gönderir).
3. Diğerleri kodu yazıp **Odaya Katıl**'a basar. iPhone "hareket ve yön erişimi" isterse **İzin Ver**.
4. Odayı kuran kişi haritayı, tur sayısını, istersen botları seçip **Yarışı Başlat**'a basar.
5. Telefonu **yan tut**. Direksiyon her yarışın geri sayımında otomatik ortalanır (geri sayımda telefonu rahat, düz tut). İstersen ⚙ menüsünden **Direksiyonu ortala**, hassasiyeti ayarla veya yönü ters çevir. Sensör izni verilmezse ekranın üstünde ne yapman gerektiğini söyleyen bir uyarı çıkar.

Telefonlar birbirine doğrudan bağlanır (WebRTC). Odayı bulmak için ücretsiz PeerJS eşleştirme servisi kullanılır; bu yüzden oda kurarken internet gerekir. Aynı Wi-Fi'da olmak en iyisi, ama farklı ağlardan da çoğu zaman bağlanır.

## Linki yayınlama (bir kere)

Oyun tamamen statik: `public/` klasörünü HTTPS veren herhangi bir yere koymak yeterli (GitHub Pages, Netlify, Cloudflare Pages…). HTTPS şart, çünkü telefonun eğim sensörü sadece güvenli bağlantıda çalışıyor.

## İnternetsiz yerel ağ modu (isteğe bağlı)

İnternet yoksa bir bilgisayar sunucu olabilir: Node.js kur, `baslat.bat` / `baslat.command` (ya da `npm install && npm start`). Ekranda yazan `https://192.168.x.x:8443` adresini telefonlardan aç, "Güvenli değil" uyarısını geç (Ayrıntılar > Siteyi ziyaret et). Oda kurma ve katılma aynı.

## Kontroller

| Ne | Nasıl |
|---|---|
| Hızlanma | Otomatik (yokuş aşağı) |
| Direksiyon | Telefonu direksiyon gibi sağa/sola çevir ya da (Ayarlar › Yönlendirme › Tuş) ekrandaki sol/sağ tuşlarına basılı tut |
| Fren | Ekrana basılı tut |
| Drift | Telefonu viraja doğru eğip ekrana bas: drift o yöne başlar. İkinci basış gerekmez; drift eğimle sürer (az eğim geniş yay, çok eğim dar yay). Drift yardımlıdır: yolu virajın çizgisine çeker, çite ve engellere yaklaşınca seni uzaklaştırır; hız kaybetmeden normal dönüşten çok daha dar döner. Driftte çite veya rakibe sürtmek drifti bozmaz. Telefonu düzlediğinde, ters yöne çevirdiğinde, viraj bitip kayma azaldığında ya da hız düştüğünde kendiliğinden ve yumuşakça biter. Kayaklardan mavi → turuncu → mor kıvılcım çıkar; bitince renge göre turbo alırsın. Uygun kayma açısı ve yüksek hızla yapılan kontrollü drift boost halkasını daha hızlı doldurur ("MÜKEMMEL DRİFT"). Bir şeye çarparsan o driftin kazancı gider. |
| Engeller | Ağaçlara ve kayalara hızlı çarparsan hızın kesilir ve kısa bir an sendelersin, sonra yeniden hızlanırsın. Yol iki yandan turuncu çitle ve mavi çizgiyle sınırlı, dışına çıkılamaz. Yerdeki mavi oklar ve sarı viraj levhaları yönü gösterir. |
| Boost | Bar dolunca sağ alttaki **BOOST** |
| Güçler | Rotada tek tek duran simgelerden al (hangisi olduğu üstünde yazar), sol alttaki tuşla kullan: ⚡ 2 sn hız, 👻 hayalet (5 sn kimse sana çarpamaz, ağaç ve kayaların içinden geçersin), 🎯 tek mermi: tuşa basılı tut, joystick gibi sağa sola kaydırıp kırmızı okla nişan al, bırakınca ateş eder (vurduğun döner ve yavaşlar) |
| Rüzgar koridoru | Birinin tam arkasında kal, ekstra hız |
| Çarpışma | Rakibe çarp, dengesini boz ve yavaşlat. Arkadan çarpılan daha çok etkilenir. |

Bilgisayarda test için: ← → direksiyon, Boşluk = drift/fren tuşu (yönle birlikte bas = drift, düz giderken basılı tut = fren), Shift/↑ = boost, E = eşya.

## Dil

Ayarlar'ın üstündeki **Türkçe / English** seçimiyle bütün yazılar ve pistteki tabelalar değişir. Kodda yazılar Türkçe durur (`cev('…')`, tabelalarda `tabela('…')`), İngilizce karşılıkları `public/js/ingilizce.js` içindedir; yeni yazı eklenince karşılığı oraya eklenir.

## Haritalar

Haritaların rotaları gerçek pistlerin şeklinden birebir alındı (OpenStreetMap verisi; 2,2 km'den kısa pistler bu uzunluğa büyütüldü). Her birinde ratrakla düzlenmiş pist, telesiyej, dağ evleri ve kafe, kar makineleri, bitişte tribün ve seyirciler var.

- **Kartalkaya · Gezi Pisti (mavi):** uzun kıvrımlar, sonda keskin bir kanca.
- **Sarıkamış · 7 Numaralı Pist (kırmızı):** sarıçam ormanında.
- **Palandöken · Kapıkaya (siyah):** dik ve keskin dönüşlü.
- **Uludağ · Kuşaklıkaya-Üst (siyah):** dik ve hızlı uzun kavisler.
- **Erciyes · 1 Numaralı Pist (siyah):** en uzunu (3,8 km), dar ve engelli.

Pist rotaları © [OpenStreetMap](https://www.openstreetmap.org/copyright) katkıcıları (ODbL).

Yeni harita eklemek kolay: `public/js/tracks.js` içindeki `MAPS` listesine rota noktaları ekle (eğim, genişlik ve engel yoğunluğu ayarlanabilir).

## Bilmen gerekenler

- Odayı kuran telefon oyunun merkezi: o kişi uygulamadan çıkarsa veya ekranı kilitlerse oda kapanır. Botları da o telefon yönetir.
- Biri yarış ortasında düşerse yarış onsuz devam eder. Yeni gelenler bir sonraki yarışa katılır.
- İlk kişi bitiş çizgisini geçtikten sonra diğerlerinin 40 saniyesi var.

## Online (ileride)

Oda kodu sistemi internet üzerinden de çalışıyor. Farklı mobil ağlarda bağlantı sorun çıkarırsa bir TURN sunucusu eklemek gerekebilir. Eşleşme, sıralama gibi şeyler sonra eklenebilir.

## Dosyalar

- `public/js/net.js` – telefonlar arası bağlantı (oda kur / katıl)
- `public/js/room.js` – oda mantığı (yarış akışı, eşya kutuları), odayı kuran telefonda çalışır
- `public/js/update.js` – açılışta ve menüye dönünce yayındaki sürüme bakar, eskiyse sayfayı yeniler (ana ekrana eklenen oyun önbellekte eski kalmasın)
- `server.js` – isteğe bağlı internetsiz yerel sunucu
- `public/js/physics.js` – gerçek fizik ([Rapier](https://rapier.rs) 3B fizik motoru, Apache-2.0): eğimde yerçekimiyle hızlanma, kar sürtünmesi, hava direnci (çömelme, rüzgar koridoru), kayak kenarı tutuşu ve virajda savrulma, drift kayması, çit/ağaç/kayakçı çarpışmaları
- `public/js/sim.js` – oyun kuralları: drift başlatma/kendiliğinden bitirme ve drift kalitesi, boost çubuğu, eşyalar, botlar (fizik motoru yüklenemezse yedek basit hareket)
- `public/js/tracks.js` – haritalar ve pist hesapları
- `public/js/world.js` – 3D görüntü (Three.js): pist, çevre, kayakçılar, efektler, kamera
- `public/js/perf.js` – akıcılık: görünmeyen parçaların çizilmemesi, yarış öncesi hazırlık (yarışta ilk kez görünen şey takılmasın), birleşik son işlem
- `public/js/main.js` – kontroller, ağ, arayüz, yarış döngüsü
- `public/js/audio.js` – ses efektleri

## Görsel kaynaklar

Gerçekçi görseller [Poly Haven](https://polyhaven.com)'ın ücretsiz (CC0) içeriklerinden hazırlandı:
kar ve kaya fotoğraf dokuları (snow_02, rock_face), 360° gökyüzü fotoğrafları (kaynakları tools/gok, renklendiren tools/gok_renk.py: horn-koppe_snow, snowy_hillside,
kiara_8_sunset, snow_field_puresky, snowy_field), kayalık, ahşap ve taş duvar dokuları (weathered_brown_planks, stone_wall), taranmış kaya modeli (rock_07, telefon için sadeleştirildi)
ve genç ladin ağacı modeli (fir_sapling_medium; karlı görünümle dört açıdan çekilip gür ağaç görsellerine dönüştürüldü).
Film görüntüsünün gökyüzü (tools/film/gok.py): Poly Haven puresky HDR'leri (table_mountain_1, kloofendal_28d_misty, belfast_sunset, kloppenheim_06, rustig_koppie, kloofendal_38d_partly_cloudy, overcast_soil). Uzak dağlar (tools/film/pano.py) gerçek yükseklik verisinden çizildi: NASA/USGS SRTM, [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen, AWS) üzerinden.
Kapı ve pano yazıları: [Montserrat](https://github.com/JulietaUla/Montserrat) Black Italic (SIL OFL 1.1, `vendor/MONTSERRAT-OFL.txt`); harf çizgileri `tools/glyphs.py` ile `js/glyphs.js`'e çevrildi.
Kayakçı modeli: three.js örneklerindeki Ready Player Me insan avatarı (readyplayer.me.glb); yarış montu, kask, gözlük, kayak ve batonlarla giydirildi.
**Zorluk:** Çok oyunculu odada kurucu lobide **Hız** (Rahat %80 / Normal / Hızlı %115) ve **Engel** (Az / Normal / Çok) seçer; ayar yarış mesajıyla herkese gider, bütün telefonlar aynı pisti kurar (`tracks.js` `tuneMap`). Tek oyunculuda zorluk bölüm bölüm artar: hız, engel sayısı, viraj sertliği ve rakiplerin gücü (`levels.js` `levelDifficulty`). Bölüm kartındaki tek zorluk göstergesi hız ile engel sıklığının ortalamasıdır (`levelScore`).

**Ayarlar** (ana menü, lobi ya da yarışta ⚙) içinde grafik **Otomatik / Düşük / Orta / Yüksek** seçilip **Uygula** ile anında değiştirilir ve oyun sesi açılıp kapatılır. Otomatik (varsayılan) Yüksek'ten başlar, yarışta akıcılık tutmazsa yarış sonunda bir seviye iner; az bellekli telefonlarda bellek tasarrufu her seviyede ayrıca devrededir.
