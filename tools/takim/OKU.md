# Kayakçı eşyalarının üretimi

`public/assets/takim/` içindeki paketleri ve dokuları üreten betikler. Oyun çalışırken kullanılmazlar.

- `iskelet.py`, `agirlik.py`: gövdenin kemikleri ve kemik ağırlıkları
- `govde2.py`: gövdenin yarış için hafif hali ve normal haritası
- `parca.py`, `sar.py`: eşyaları kemiğe bağlar, atlas bölgelerine yerleştirir
- `hafif.py`: uzaktan görünen kademeler, `kayakci.bin` ve `kayakci_yakin.bin` (mağaza yakın planı)
- `sayfa.py`: desen sayfaları (`t/` 2048, `t1/` yarım boy) ve mağaza küçük resimleri
- `glb.py`: ortak GLB okuyucu

Betiklerin içindeki `/tmp/k` ve `/home/user/g` yolları üretimin yapıldığı makineye aittir; kaynak modeller
proje dosyalarında `buz-kayagi/aksesuar/` altındadır. Yeniden üretmeden önce yolları kendi klasörüne göre değiştir.
Eşya listesi `public/js/esya.js`, oyundaki okuyucu `public/js/takim.js` dosyasındadır.
