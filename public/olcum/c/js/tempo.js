// Çizim temposu: telefon gereksiz yere ısınmasın diye sahne, ekranın her yenilenişinde değil gerektiği kadar çizilir.
// Kareler ekran yenilenişinin tam katlarında atlanır (120 Hz'de ikide bir, 90 Hz'de ikide bir = 45); arada bir
// atlansaydı kareler eşit aralıklı olmaz, görüntü titrek dururdu. Fizik kare hızından bağımsızdır, oyunun hızı değişmez.
const YARIS = 60, MENU = 30, NORMAL = 1000 / 60, HIZLAR = [30, 60, 75, 90, 120, 144, 165];

export class Tempo {
  constructor() {
    this.ekranMs = NORMAL; // ekranın iki yenilenişi arasındaki süre (ölçülür)
    this.son = -1e9;       // son çizilen kare
    this.onceki = 0; this.araliklar = []; this.aday = 0;
    this.cizilen = 0;
  }
  // ekrana yazılan değer: ölçüm bilinen bir ekran hızına yakınsa o (iPhone zamanı 1 ms'ye yuvarlar)
  get ekranHz() { const h = 1000 / this.ekranMs; return HIZLAR.find((x) => Math.abs(h / x - 1) < 0.06) || Math.round(h); }
  // yarışta çizilecek kare hızı
  yarisHz(yuksek) { return Math.round(this.ekranHz / (yuksek ? 1 : this._kat(YARIS))); }
  _kat(hedef) { return Math.max(1, Math.round(1000 / this.ekranMs / hedef)); }

  // Oyunun ağır karelerinde aralık uzar; ekranın gerçek hızını kısa aralıklar gösterir (dörtte birlik dilim).
  _olc(now) {
    const ms = now - this.onceki; this.onceki = now;
    if (ms < 3 || ms > 60) return; // üst üste gelen ya da donmadan sonraki kare
    if (this.araliklar.push(ms) < 40) return;
    const a = this.araliklar.sort((x, y) => x - y), q = a.slice(5, 15).reduce((t, x) => t + x, 0) / 10;
    this.araliklar = [];
    // telefon ekranın hızını kendisi de değiştirebilir (pil tasarrufu); tek ölçümle karar değişmez
    if (Math.abs(q / this.ekranMs - 1) < 0.1) { this.aday = 0; return; }
    if (this.aday && Math.abs(q / this.aday - 1) < 0.1) { this.ekranMs = q; this.aday = 0; } else this.aday = q;
  }

  // Bu yenilenişte çizilsin mi? menu: 30 kare yeter; yuksek: oyuncu sınırı kaldırdı.
  // Beklenen kare aralığı this.kareMs'e yazılır (world._adaptRes bilinçli yavaşlığı takılma sanmasın).
  ciz(now, menu, yuksek) {
    this._olc(now);
    const kat = menu ? this._kat(MENU) : yuksek ? 1 : this._kat(YARIS);
    this.kareMs = kat > 1 ? Math.max(NORMAL, kat * this.ekranMs) : NORMAL;
    if (kat > 1 && now - this.son < (kat - 0.4) * this.ekranMs) return false;
    this.son = now; this.cizilen++;
    return true;
  }
}
