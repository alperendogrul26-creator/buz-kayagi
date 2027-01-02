// Çizim temposu: telefon gereksiz yere ısınmasın diye sahne, ekranın her yenilenişinde değil gerektiği kadar çizilir.
// Kareler ekran yenilenişinin tam katlarında atlanır (120 Hz'de ikide bir, 90 Hz'de ikide bir = 45); arada bir
// atlansaydı kareler eşit aralıklı olmaz, görüntü titrek dururdu. Fizik kare hızından bağımsızdır, oyunun hızı değişmez.
import { acik } from './features.js';

const YARIS = 60, MENU = 30, NORMAL = 1000 / 60, HIZLAR = [30, 60, 75, 90, 120, 144, 165];
const OTUZ = 1000 / 30, DIZI = 8, ARA = 10000, EN_ARA = 60000;

export class Tempo {
  constructor() {
    this.ekranMs = NORMAL; // ekranın iki yenilenişi arasındaki süre (ölçülür)
    this.son = -1e9;       // son çizilen kare
    this.onceki = 0; this.araliklar = []; this.aday = 0;
    this.cizilen = 0;
    // 30 karelik ekran (_yokla): kesinleşti mi, art arda kaç kare 33 ms sürdü, kaçıncı boş yenileniş, sıradaki yoklama
    this.otuz = false; this.dizi = 0; this.bos = 0; this.sonra = 0; this.ara = ARA;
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

  // Ekran 30 kareye inebilir (iPhone'un Düşük Güç Modu böyle yapar). O zaman görüntüyü küçültmek hiçbir şey kazandırmaz, yalnız
  // bulandırır. Ama 60'lık ekranda çizimi 17-33 ms süren telefon da her ikinci yenilenişi yakalar: kare araları ikisinde de
  // 33 ms'dir, bakarak ayrılmaz. Ayırmak için bir yenileniş boş geçilir: çizilecek bir şey yokken de 33 ms bekleniyorsa yavaş
  // olan ekrandır, hemen geliyorsa telefondur. 30 demek için art arda iki boş yenileniş istenir (ilkinde önceki kare hâlâ
  // çiziliyor olabilir). Karar 10 sn sonra, sonra seyrekleşerek (en çok dakikada bir) tek yenilenişle yeniden sınanır:
  // yanlış karar ya da değişen ekran takılı kalmasın. 60 kareyi tutturan telefonda hiç çalışmaz.
  _yokla(now, ms) {
    const uzun = ms > 29 && ms < 38;
    if (this.bos) { // son yenileniş boştu, ms onun süresi
      if (uzun && !this.otuz && this.bos < 2) { this.bos++; return true; }
      this.bos = 0;
      if (!uzun && ms > 25) { this.sonra = now + 1000; return false; } // araya başka bir donma girdi: birazdan yeniden
      if (uzun !== this.otuz) { this.otuz = uzun; this.ekranMs = uzun ? OTUZ : ms; this.araliklar = []; this.aday = 0; this.ara = ARA; }
      this.sonra = now + this.ara; this.ara = Math.min(EN_ARA, this.ara * 2);
      return false;
    }
    this.dizi = uzun ? this.dizi + 1 : 0;
    if (this.dizi < DIZI || now < this.sonra || !acik('otuz')) return false;
    this.dizi = 0; this.bos = 1;
    return true;
  }

  // Bu yenilenişte çizilsin mi? menu: 30 kare yeter; yuksek: oyuncu sınırı kaldırdı.
  // Beklenen kare aralığı this.kareMs'e yazılır (world._adaptRes bilinçli yavaşlığı takılma sanmasın).
  ciz(now, menu, yuksek) {
    const ms = now - this.onceki; this._olc(now);
    if (this.otuz && this.ekranMs < 25) this.otuz = false; // ekran yeniden hızlandı
    const bosGec = this._yokla(now, ms), kat = menu ? this._kat(MENU) : yuksek ? 1 : this._kat(YARIS);
    this.kareMs = kat > 1 ? Math.max(NORMAL, kat * this.ekranMs) : this.otuz ? OTUZ : NORMAL;
    if (bosGec) return false;
    if (kat > 1 && now - this.son < (kat - 0.4) * this.ekranMs) return false;
    this.son = now; this.cizilen++;
    return true;
  }
}
