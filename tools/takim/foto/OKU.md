# Fotoğraf kumaşlı kayakçı ve gerçek bot (31 Ara 2026)

Kayakçının gövdesi (mont + pantolon) ham TRELLIS-2 modelinden, kumaşı kaynak fotoğraflardan gelir; renkler boyanabilir kalır.
Girdiler proje dosyalarında `buz-kayagi/kayakci-lisans/`: `kayakci-trellis2-ham.glb` (MIT), `kayakci-arkaplansiz.png` (ön),
`kayakci-arkadan-canva.png` (arka, Canva'da önden resme bakılarak üretildi), `bot-canva.png` ve ondan üretilen bot modeli.

Sıra (hepsi aynı klasörde çalışır, yollar üretim makinesine aittir):
1. `ham.py` ham modelin ön ve arka görüntüsü, yoğun nokta örneği
2. `hiza.py` ön fotoğrafı, `hiza_arka.py <resim>` arka resmi modelin görüntüsüne esnetip oturtur
3. `govde.py` ham modelden mont + pantolon ağı (mağaza 26 bin, yarış 11,4 bin üçgen)
4. `el_ham.py` ham modelin elini kapalı ağ yapar; `eldiven3.py` parmakları baton çevresine kapatır (`el3.npz`), sağ el solun aynası; `doku3.py <takim klasörü>` atlas, `g_n`, `g_golge`, `g_bolge`, `g_serit`, iki paket, fotoğraf kumaşlı eldiven (beyaz koruma 2., kırmızı ayrıntı 3. renk)
5. `desen3.py <takim klasörü>` öbür 8 gövde desenini eski sayfalardan yeni atlasa taşır, eldiven desenlerini çizer
6. `bot2.py <bot.glb> <takim klasörü>` botu ayağa oturtur; `tm_*` (8 desen), `tn` (kabartma), `tr` (R toka = metal, G pürüz); paketlerden eski toka, taban ve bant parçalarını çıkarır. `doku3.py` her çalıştığında yeniden çalıştırılmalı.
7. `kutup.py` kask modelini (`kask-model-alpi.glb`, TRELLIS, MIT) kutup haritasına açar; `maske.py` kabuk, kayış ve cam sınırlarını tutar; `kask3.py <takim klasörü>` kask, toka, kayış, cam ve çerçeve parçalarını, `hn_yaris`, `hr_yaris` (R parlak, G pürüz, B boyanmayan kumaş), 7 `hm_*` desenini ve cam yansıması `cl`yi yazar. Bütün havalandırmalı kasklar artık bu biçimi (`yaris`) kullanır.
`hepsi.sh <takim klasörü>` 4-7. adımları sırayla çalıştırır (yaklaşık 90 sn).
8. `../kr.cjs` + `../kr.py` mağaza küçük resimleri (`KOK=<public> node kr.cjs PORT yuva,yuva`; sayfası `../t.html`, gölgesiz çizer)

`trellis.py` resimden model üretir (topluluk TRELLIS sayfası, giriş yapmadan kota vermeyebilir); `gor.py` bir GLB'yi dört yönden çizer.
Oyun tarafı: `takim.js` (film pozunda renk koyulaştırma `uFilm`, kumaş kenar ışığı, botun yüzey sayfası), `esya.js` (varsayılan renkler, oyuncu renginin kumaş tonu), `film.js`.

## Kalan eşyalar: tam yüz kask, bere, pelüş, gözlükler, maske, baton (`uc-boyut/`)

Resim ve 3B model bulut makinesinde, ekran kartı olmadan üretilir: `resim.py` FLUX.2-klein-4B (Apache 2.0) ile resim, `uret3b.py` TRELLIS-image-large (MIT) ile model.
Ahşap/deri/kumaş ölçü dokuları Poly Haven (CC0). Kaynak resimler ve modeller proje dosyalarında `buz-kayagi/gercekci-kayakci/uretim-3b/`.
- `tam.py` tam yüz kask (model), `gozluk.py` panorama ve retro gözlük (resme bakılarak kodla), `kayis.py` gözlük kayışı, `bere.py` örgü bere ve ip ponpon,
  `tuy.py` + `tuysayfa.py` + `pelus.py` kürk kasklar, `baton.py` baton, `mohawk.py` ibik, `maske3b.py` boyunluk maske (model kıvrımları).
- `hepsi3b.sh` hepsini sırayla çalıştırır; `kask3.py` yeniden çalışırsa ardından `mohawk.py` çalışmalı (aynı sayfanın alt şeridini yazar).
- `el_yaris.py` yarış eldivenini yakın eldivenden deliksiz sadeleştirir (`doku3.py` çalışınca yeniden çalıştır).
- `dolgun.py <takim klasörü>/ <dolgunlaşmamış takim klasörü>/` en son çalışır: omuzu, göğsü ve sırtı inceltip kas gibi duran kabarıkları düzler, beli düşürür (bol mont), eldiveni biraz büyütür, kol ağzının içini kapatır. Üçüncü sayı incelme oranı: 0 denemedeki gövde, 1 Alpi'ye fazla ince gelen hâl; varsayılan 0,35. Omuzu 55 cm olan dolgun hâl ise fazla yapılı gelmişti. Kaynağı caee738'deki paketler; aynı paketin üstünde iki kez çalıştırma.
- `bas.cjs` tek eşyalı yakın görüntüyü birkaç saniyede verir.
- Yarış ağlarında `sade()` açık ve ince parçaları bozar (sivri cam, tırtıklı çerçeve): onun yerine düzgün şerit (`halka`) ya da seyrek ızgara kullan.
