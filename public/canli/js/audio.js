// Basit sentezlenmiş ses efektleri (dosya gerektirmez)
export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.wind = null;
  }

  // ses aç/kapa: çalmakta olan sesler de hemen susar
  setEnabled(on) {
    this.enabled = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.02);
  }

  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.6 : 0;
    this.master.connect(this.ctx.destination);
    // sürekli rüzgar / kayma sesi
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 600; filt.Q.value = 0.7;
    const g = this.ctx.createGain(); g.gain.value = 0;
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start();
    this.wind = { filt, g };
  }

  setWind(level, drifting) {
    if (!this.wind) return;
    const t = this.ctx.currentTime;
    const on = this.enabled ? 1 : 0;
    this.wind.g.gain.setTargetAtTime(on * (0.05 + level * 0.12 + (drifting ? 0.12 : 0)), t, 0.1);
    this.wind.filt.frequency.setTargetAtTime(drifting ? 2400 : 400 + level * 900, t, 0.1);
  }

  tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur, freq, vol = 0.4, type = 'lowpass') {
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t); s.stop(t + dur + 0.02);
  }

  play(name) {
    if (!this.ctx || !this.enabled) return;
    switch (name) {
      case 'coin': this.tone(1320, 0.07, 'square', 0.1); this.tone(1760, 0.12, 'square', 0.1, 0, 0.05); break;
      case 'jump': this.noise(0.18, 1800, 0.25, 'bandpass'); this.tone(300, 0.15, 'sine', 0.15, 250); break;
      case 'trick': [660, 880, 1175, 1568].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.2, 0, i * 0.06)); break;
      case 'beep': this.tone(520, 0.18, 'square', 0.15); break;
      case 'go': this.tone(880, 0.45, 'square', 0.18); break;
      case 'drift': this.noise(0.25, 3000, 0.15, 'highpass'); break;
      case 'ready': this.tone(660, 0.12, 'triangle', 0.25); this.tone(990, 0.2, 'triangle', 0.25, 0, 0.1); break;
      case 'boost': this.noise(0.6, 900, 0.45); this.tone(200, 0.5, 'sawtooth', 0.12, 400); break;
      case 'pickup': this.tone(700, 0.1, 'triangle', 0.25); this.tone(1050, 0.15, 'triangle', 0.25, 0, 0.08); this.tone(1400, 0.2, 'triangle', 0.2, 0, 0.16); break;
      case 'bump': this.noise(0.22, 500, 0.6); this.tone(120, 0.2, 'sine', 0.35, -60); break;
      case 'crash': this.noise(0.7, 400, 0.8); this.tone(90, 0.5, 'sine', 0.45, -50); break;
      case 'shoot': this.tone(900, 0.25, 'square', 0.15, -700); break;
      case 'hit': this.noise(0.5, 700, 0.6); this.tone(300, 0.5, 'sawtooth', 0.2, -250); break;
      case 'ghost': this.tone(400, 0.6, 'sine', 0.2, 300); this.tone(600, 0.6, 'sine', 0.12, 300, 0.05); break;
      case 'draft': this.noise(0.5, 1600, 0.2, 'bandpass'); break;
      case 'lap': this.tone(784, 0.15, 'triangle', 0.25); this.tone(1046, 0.25, 'triangle', 0.25, 0, 0.12); break;
      case 'finish': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.25, 0, i * 0.12)); break;
    }
  }
}
