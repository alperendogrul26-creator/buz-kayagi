# Kayakçı eşyalarının üretimi

`public/assets/takim/` içindeki paketleri ve dokuları üreten betikler. Oyun çalışırken kullanılmazlar.

- `iskelet.py`, `agirlik.py`: gövdenin kemikleri ve kemik ağırlıkları
- `govde2.py`: gövdenin yarış için hafif hali ve normal haritası
- `desen.py`: mont, pantolon ve bot desen sayfaları, dikiş gölgeleri; `kayis3.py`, `kayak3.py`: gözlük kayışı ve kayak desenleri (hiçbirinde yazı yok)
- `govde3.py`: desenleri hafif gövdeye aktarır, kumaş kıvrımı gölgesini pişirir (ayarlar `kiv.json`), göğüsteki eski kabartma harfleri siler
- `eldiven.py`: eldivenin modeli; `eldoku.py`: eski elleri gövdeden çıkarır, eldiveni boşalan doku alanına yerleştirir; `elboya.py`: 8 desen, gölge, dikiş kabartması
- `parca.py`, `sar.py`: eşyaları kemiğe bağlar, `kayakci.bin` (yarış) ve `kayakci_yakin.bin` (mağaza) paketlerini yazar
- `hafif.py`: az üçgenli haller
- `sayfa.py`: desen sayfalarının son hali (`t/` tam, `t1/` yarım boy)
- `kr.cjs`, `kr.py`: mağazanın küçük resimleri, oyunun kendi modelinden çizilir
- `glb.py`: ortak GLB okuyucu

Gövde ve bot 31 Ara 2026'da `foto/` klasöründeki betiklerle yenilendi (bkz. `foto/OKU.md`); aşağıdaki sıra öbür eşyalar ve eski gövde içindir.

Sıra: `desen.py` → `govde3.py` → `eldiven.py` → `eldoku.py` → `elboya.py` → `parca.py h` ve `parca.py y` → `sayfa.py` → `kr.cjs` → `kr.py`

Betiklerin içindeki `/tmp/k` ve `/home/user/g` yolları üretimin yapıldığı makineye aittir (`desen.py` orada
`/tmp/k/govde3.py`, `govde3.py` ise `/tmp/k/oy/govde3.py` adıyla durur); kaynak modeller proje dosyalarında
`buz-kayagi/aksesuar/` altındadır. Yeniden üretmeden önce yolları kendi klasörüne göre değiştir.
Eşya listesi `public/js/esya.js`, oyundaki okuyucu `public/js/takim.js` dosyasındadır.
