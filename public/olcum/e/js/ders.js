// Oynanan ders: ilk bölümde her hareket, yeri gelince ağır çekimde bir cümleyle öğretilir. Tuşlar öğrenildikçe açılır.
// Yalnız tek oyuncuda çalışır (ağır çekim yarış saatini de yavaşlatır, main.js frame).
import { cev } from './dil.js';

const $ = (id) => document.getElementById(id);
// hazir: ders ne zaman açılır; oldu: hareket yapıldı mı; yer: parmağın gösterdiği öğe
const ADIM = [
  { id: 'don', yazi: (b) => (b ? 'Dönmek için yan tuşlara basılı tut' : 'Dönmek için telefonu direksiyon gibi çevir'), yer: (b) => (b ? 'rightBtn' : null), hazir: (S) => S.t > 1.2, oldu: (S, d) => (d.don = (d.don || 0) + (Math.abs(S.st.steer) > 0.3 ? S.dt : 0)) > 0.5 },
  { id: 'drift', yazi: () => 'Dönerken ekrana basılı tut: drift', yer: () => 'orta', hazir: (S) => S.t > 5.5 && S.st.speed > 12 && S.viraj > 0.16, oldu: (S, d) => (d.drift = (d.drift || 0) + (S.st.drifting ? S.dt : 0)) > 0.45 },
  { id: 'zipla', yazi: () => 'Zıplamak için bu tuşa bas', yer: () => 'jumpBtn', ac: 'jumpBtn', hazir: (S) => S.t > 11, oldu: (S) => S.olay.has('jump') },
  { id: 'boost', yazi: () => 'Halka doldu: BOOST tuşuna bas', yer: () => 'boostBtn', ac: 'boostBtn', hazir: (S) => S.t > 17, once: (S) => { S.st.bar = 1; }, oldu: (S) => S.olay.has('boost') },
  { id: 'guc', yazi: () => 'Güç aldın: kullanmak için bas', yer: () => 'itemBtn', ac: 'itemBtn', hazir: (S) => !!S.st.item, oldu: (S) => S.olay.has('itemBoost') || S.olay.has('ghost') || S.olay.has('fire') },
];
const YAVAS = 0.3, YAVAS_SURE = 4, EN_COK = 9; // ağır çekim en çok 4 sn, ipucu en çok 9 sn durur

export class Ders {
  constructor(tus) {
    this.tus = tus; this.kalan = [...ADIM]; this.simdi = null; this.d = {}; this.olay = new Set(); this.k = 1; this.ara = 0;
    $('hud').classList.add('dersli');
    for (const a of ADIM) if (a.ac) $(a.ac).classList.add('dersGizli');
    $('dersGec').onclick = () => this.kapat();
  }
  bildir(ad) { this.olay.add(ad); }
  // gerçek geçen süreyle çağrılır; oyunun akış hızını döndürür (1: normal)
  adim(dt, st, t, viraj) {
    if (this.bitti) return 1;
    const S = { st, t, dt, viraj, olay: this.olay };
    if (st.finished) { this.kapat(); return 1; }
    if (this.simdi) {
      this.sure += dt;
      if (this.simdi.oldu(S, this.d)) { this.goster(null); this.ara = 1.2; } else if (this.sure > EN_COK) { this.goster(null); this.ara = 2; }
    } else if ((this.ara -= dt) <= 0 && t > 0 && !st.crashT && !st.air) {
      const i = this.kalan.findIndex((a) => a.hazir(S));
      if (i >= 0) { const a = this.kalan.splice(i, 1)[0]; if (a.once) a.once(S); this.olay.clear(); this.goster(a); }
    }
    this.olay.clear();
    const hedef = this.simdi && this.sure < YAVAS_SURE ? YAVAS : 1;
    this.k += (hedef - this.k) * Math.min(1, dt * 7);
    if (!this.simdi && !this.kalan.length) this.kapat();
    return this.k > 0.97 ? 1 : this.k;
  }
  goster(a) {
    this.simdi = a; this.sure = 0;
    const el = $('ders'); el.classList.toggle('hidden', !a);
    for (const x of document.querySelectorAll('.dersIsik')) x.classList.remove('dersIsik');
    if (!a) return;
    $('dersYazi').textContent = cev(a.yazi(this.tus));
    if (a.ac) $(a.ac).classList.remove('dersGizli');
    const yer = a.yer(this.tus), h = yer && yer !== 'orta' ? $(yer) : null, p = el.querySelector('.dParmak');
    p.className = 'dParmak' + (a.id === 'don' && !this.tus ? ' egim' : '');
    p.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-${a.id === 'don' && !this.tus ? 'phone' : 'parmak'}"/></svg>`;
    if (h) { h.classList.add('dersIsik'); const r = h.getBoundingClientRect(); p.style.left = `${r.left + r.width / 2}px`; p.style.top = `${r.top + r.height / 2}px`; } else { p.style.left = '50%'; p.style.top = '56%'; }
  }
  kapat() {
    if (this.bitti) return; this.bitti = true; this.goster(null);
    $('hud').classList.remove('dersli');
    for (const a of ADIM) if (a.ac) $(a.ac).classList.remove('dersGizli');
  }
}
