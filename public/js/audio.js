// Oyun sesleri ve müzik. Dosyalar assets/ses/ içindedir, tools/ses.py üretir (kayıtlar CC0, müzik kendimize ait).
// Döngü dosyaları başa ve sona taşan payla yazılır: DONGU gerçek uzunluğu saniyeyle verir, tekrar payın içinden yapılır.
const SURUM = new URL(import.meta.url).search, KOK = 'assets/ses/';
const DONGU = { ruzgar: 11, kayma: 4, kazima: 4, kalabalik: 9, menu: 40, yaris_alt: 32 * 4 * 60 / 132, yaris_ust: 32 * 4 * 60 / 132 };
const PAY = 0.1;
// oyundaki olay -> [dosya, ses düzeyi, hız oynaması (aynı ses üst üste gelince makine gibi duyulmasın)]
const SES = {
  coin: ['altin', 0.42, 0.05], jump: ['zipla', 0.6, 0.06], trick: ['takla', 0.6], beep: ['bip', 0.8], go: ['basla', 0.9], drift: ['temas', 0.25, 0.1],
  ready: ['hazir', 0.5], boost: ['turbo', 0.75], nitro: ['nitro', 0.85], pickup: ['al', 0.7], bump: ['temas', 0.9, 0.08], fence: ['cit', 0.8, 0.08], crash: ['agac', 1],
  land: ['inis', 0.8, 0.08], badland: ['inis', 1, 0.05], shoot: ['atis', 0.8], hit: ['vurus', 0.9], ghost: ['hayalet', 0.7], draft: ['koridor', 0.6], finish: ['bitis', 0.8],
  gates: ['kapak', 0.9], pass: ['gecis', 0.8, 0.1], cheer: ['alkis', 0.7], fail: ['kayip', 0.6], star: ['yildiz', 0.7], record: ['rekor', 0.7], cash: ['kasa', 0.6], tap: ['tik', 0.5], pick: ['sec', 0.6],
};
const sinir = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export class Sfx {
  constructor() {
    this.ctx = null; this.enabled = true;
    this.efekt = 1; this.muzik = 0.7; // 0..1, ayarlardan
    this.tampon = new Map(); this.dongu = {}; this.sade = false; // sade: bellek tasarrufu, üst müzik katmanı yüklenmez
    this.calan = null; this.son = {};
  }

  setEnabled(on) { this.enabled = on; this._ana(); }
  setLevels(efekt, muzik) { this.efekt = efekt; this.muzik = muzik; this._ana(); if (muzik > 0 && this.istenen) this.music(this.istenen); }
  // uygulama arka plana geçince ve duraklatınca ses de durur
  sustur(on) { this.sus = on; if (!this.ctx) return; if (on) this.ctx.suspend(); else this.ctx.resume(); }
  _ana() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, on = this.enabled ? 1 : 0;
    this.efG.gain.setTargetAtTime(on * this.efekt ** 1.5 * 0.9, t, 0.03);
    this.mzG.gain.setTargetAtTime(on * this.muzik ** 1.5 * 0.62, t, 0.05);
  }

  // tarayıcı sese ancak bir dokunuştan sonra izin verir
  unlock() {
    if (this.ctx) { if (!this.sus && this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC({ latencyHint: 'interactive' });
    const lim = c.createDynamicsCompressor(); // çok ses üst üste gelince patlamasın
    lim.threshold.value = -10; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.18;
    lim.connect(c.destination);
    this.efG = c.createGain(); this.mzG = c.createGain(); this.efG.gain.value = this.mzG.gain.value = 0;
    this.kisG = c.createGain(); // müzik, önemli bir sesin altında kısılır
    this.efG.connect(lim); this.mzG.connect(this.kisG); this.kisG.connect(lim);
    this._ana();
    this.hazir = Promise.all([...new Set(Object.values(SES).map((s) => s[0])), 'ruzgar', 'kayma', 'kazima', 'kalabalik'].map((ad) => this._yukle(ad))).then(() => {
      for (const ad of ['ruzgar', 'kayma', 'kazima', 'kalabalik']) this.dongu[ad] = this._dongu(ad, this.efG);
      this.dongu.rakip = this._dongu('kayma', this.efG, true);
    });
    if (this.istenen) this.music(this.istenen);
  }

  async _yukle(ad) {
    if (this.tampon.has(ad)) return this.tampon.get(ad);
    const p = fetch(KOK + ad + '.mp3' + SURUM).then((r) => r.arrayBuffer()).then((b) => new Promise((ok, hata) => this.ctx.decodeAudioData(b, ok, hata))).catch(() => { this.tampon.delete(ad); return null; });
    this.tampon.set(ad, p);
    const b = await p; if (b && this.tampon.get(ad) === p) this.tampon.set(ad, b);
    return b;
  }

  // sürekli çalan ses: suz (alçak geçiren), kazanç ve yön; düzeyi 0'dan başlar
  _dongu(ad, cikis, yon = false, an = 0) {
    const b = this.tampon.get(ad); if (!b || !b.duration) return null;
    const c = this.ctx, src = c.createBufferSource(), suz = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; src.loop = true; src.loopStart = PAY; src.loopEnd = Math.min(b.duration, PAY + DONGU[ad]);
    suz.type = 'lowpass'; suz.frequency.value = 18000; g.gain.value = 0;
    src.connect(suz); suz.connect(g);
    let pan = null;
    if (yon && c.createStereoPanner) { pan = c.createStereoPanner(); g.connect(pan); pan.connect(cikis); } else g.connect(cikis);
    src.start(an, PAY);
    return { src, suz, g, pan };
  }
  _ayar(ad, kazanc, hz, hiz, yon) {
    const d = this.dongu[ad]; if (!d) return;
    // yalnız duyulur bir değişiklik olunca yazılır: her karede onlarca ses ayarı göndermek telefonu boşuna yorar
    const t = this.ctx.currentTime, o = d.son ||= {};
    if (o.k === undefined || Math.abs(kazanc - o.k) > 0.008 || (kazanc === 0 && o.k !== 0)) { o.k = kazanc; d.g.gain.setTargetAtTime(kazanc, t, 0.07); }
    if (hz && !(Math.abs(hz - o.hz) < o.hz * 0.03)) { o.hz = hz; d.suz.frequency.setTargetAtTime(hz, t, 0.08); }
    if (hiz && !(Math.abs(hiz - o.hiz) < 0.008)) { o.hiz = hiz; d.src.playbackRate.setTargetAtTime(hiz, t, 0.08); }
    if (yon !== undefined && d.pan && !(Math.abs(yon - o.yon) < 0.03)) { o.yon = yon; d.pan.pan.setTargetAtTime(yon, t, 0.06); }
  }

  // Kayağın kara değme sesi: hız rüzgârı, dönüş kenar sesini, drift kazımayı artırır; havada kar sesi kesilir.
  // s: { hiz m/s, donus 0..1, drift, hava, bitise m, basla m, rakip: { d, yon } }
  surus(s) {
    if (!this.dongu.ruzgar) return;
    if (!s) { for (const ad of Object.keys(this.dongu)) this._ayar(ad, 0); return; }
    const an = this.ctx.currentTime; if (an - (this._sT || 0) < 0.045) return; this._sT = an; // saniyede ~20 kez yeter
    const v = sinir(s.hiz / 55), yer = s.hava ? 0 : 1, kenar = sinir(s.donus);
    this._ayar('ruzgar', 0.06 + v * v * 0.75 + (s.hava ? 0.12 : 0), 500 + v * 6500, 0.8 + v * 0.45);
    this._ayar('kayma', yer * sinir(s.hiz / 8) * (0.28 + v * 0.3), 1400 + v * 4200 + kenar * 2500, 0.75 + v * 0.45);
    this._ayar('kazima', yer * sinir(s.hiz / 10) * (s.drift ? 0.85 : kenar * kenar * 0.5), s.drift ? 9000 : 3500 + kenar * 4000, 0.8 + v * 0.35);
    this._ayar('kalabalik', Math.max(sinir(1 - s.basla / 90) * 0.4, sinir(1 - s.bitise / 260) ** 1.5 * 0.9));
    const r = s.rakip; this._ayar('rakip', r ? sinir(1 - r.d / 16) ** 1.5 * 0.8 : 0, 3500, 1.12, r ? sinir(r.yon, -0.9, 0.9) : 0);
  }

  // { g: düzey çarpanı, yon: -1 sol .. 1 sağ, hiz }
  play(ad, o = {}) {
    if (!this.ctx || !this.enabled || this.sus || this.efekt <= 0) return;
    const s = SES[ad], b = s && this.tampon.get(s[0]); if (!b || !b.duration) return;
    const c = this.ctx, t = c.currentTime;
    if (t - (this.son[ad] || 0) < 0.035) return; // aynı anda iki kez istenen ses bir kez çalar
    this.son[ad] = t;
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = b; src.playbackRate.value = (o.hiz || 1) * (1 + (Math.random() * 2 - 1) * (s[2] || 0)); g.gain.value = s[1] * (o.g ?? 1);
    src.connect(g);
    if (o.yon && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = sinir(o.yon, -1, 1); g.connect(p); p.connect(this.efG); } else g.connect(this.efG);
    src.start(t);
    if (ad === 'crash' || ad === 'finish' || ad === 'nitro') { const k = this.kisG.gain; k.cancelScheduledValues(t); k.setTargetAtTime(0.45, t, 0.03); k.setTargetAtTime(1, t + 0.5, 0.5); }
  }

  // 'menu' | 'yaris' | null. Yarış müziği iki eş zamanlı katmandır; üst katmanı tempo() açar.
  async music(ad) {
    this.istenen = ad;
    if (!this.ctx || (ad && this.muzik <= 0)) return this._muzikBitir();
    if (this.calan && this.calan.ad === ad) return;
    this._muzikBitir();
    if (!ad) return;
    const L = ad === 'menu' ? ['menu'] : this.sade ? ['yaris_alt'] : ['yaris_alt', 'yaris_ust'];
    for (const k of ['menu', 'yaris_alt', 'yaris_ust']) if (!L.includes(k)) this.tampon.delete(k); // çözülmüş müzik onlarca MB: yalnız çalan parça bellekte
    const B = await Promise.all(L.map((k) => this._yukle(k)));
    if (this.istenen !== ad || (this.calan && this.calan.ad === ad) || !B[0]) return;
    const an = this.ctx.currentTime + 0.06, kat = L.map((k) => this._dongu(k, this.mzG, false, an));
    this.calan = { ad, kat };
    kat[0].g.gain.setTargetAtTime(1, an, ad === 'menu' ? 0.8 : 0.25);
    this._tempo = -1; this.tempo(0);
  }
  _muzikBitir() {
    const m = this.calan; if (!m) return; this.calan = null;
    const t = this.ctx.currentTime;
    for (const k of m.kat) if (k) { k.g.gain.cancelScheduledValues(t); k.g.gain.setTargetAtTime(0, t, 0.22); k.src.stop(t + 1.2); }
  }
  // yarışın heyecanı 0..1: üst katmanın düzeyi ve parlaklığı (nitro, son metreler, öndeyken yükselir)
  tempo(h) {
    const u = this.calan && this.calan.kat[1]; if (!u || Math.abs(h - this._tempo) < 0.04) return;
    this._tempo = h; const t = this.ctx.currentTime;
    u.g.gain.setTargetAtTime(0.22 + h * 0.78, t, 0.5); u.suz.frequency.setTargetAtTime(1600 + h * 14000, t, 0.4);
  }
}
