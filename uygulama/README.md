# Ski Cross iPhone uygulaması

Oyun `../public` klasöründedir; uygulama onu olduğu gibi içine alır, ayrı bir kopya tutulmaz.

## Hazır olanlar
- Xcode projesi (`ios/App/App.xcodeproj`), uygulama simgesi, açılış ekranı, izin açıklamaları, gizlilik bildirimi.
- Titreşim uygulamada çalışır (`@capacitor/haptics`), Safari'de iPhone buna izin vermez.
- Uygulama içinde kendini güncelleme ve "Ana Ekrana Ekle" ipucu kapanır; davet linki web adresini paylaşır.

## Mağazaya çıkarken yapılacaklar
1. Apple geliştirici hesabı (yıllık ücretli) açılır.
2. Bir Mac'te `npm install`, `npm run hazirla`, `npm run ac` çalıştırılır; Xcode'da imza seçilir.
3. `capacitor.config.json` ve Xcode'daki uygulama kimliği (`com.skicross.oyun`) hesaba kaydedilir; alınmışsa değiştirilir.
4. TestFlight ile telefonda denenir.

Proje bu depoda Mac olmadan üretildi, henüz Xcode'da derlenmedi.
