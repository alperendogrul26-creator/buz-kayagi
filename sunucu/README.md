# Adsız oyun kaydı (sunucu)

Supabase projesi `ski-cross` (Frankfurt, ücretsiz plan). Oyun tarafı: `public/js/istatistik.js`, ayar: Ayarlar > Gizlilik.

- `kayit.sql`: tablolar ve yazma işlevi. `zamanla.sql`: 180 günden eski kayıtlar her gece silinir. `rapor.sql`: raporlar (`rapor` şeması, dışarıya kapalı).
- `kayit/index.ts`: kayıtları alan uç işlev (`verify_jwt` kapalı, girişsiz).
- Oyuncu numarası, ad ve IP adresi tutulmaz. Yeni bir bilgi eklenirse hem `kayit_yaz` içindeki izinli listeye hem gizlilik metnine (index.html, ingilizce.js, gizlilik.html) yazılmalı.
- Ücretsiz plan bir hafta hiç kullanılmazsa projeyi uyutur; oyun o sırada çalışır, kayıtlar telefonda bekler (en çok 80).

Raporlar: `select * from rapor.bolum;` (bölüm bölüm bırakma), `rapor.gorev` (görevin kaçta kaldığı), `rapor.cikis`, `rapor.gun` (ertesi gün dönenler), `rapor.akicilik`, `rapor.hata`.
