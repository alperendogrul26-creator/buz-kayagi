// Hız ve rüzgâr çizgileri: ekranın kenarlarında ince çizgiler, tek çizim çağrısı.
// Eskiden ekranı kaplayan, maskeli iki HTML katmanıydı; telefon bu katmanları her karede tam çözünürlükte
// ayrıca birleştiriyordu (rüzgâr koridorunda kare hızı düşüyordu). Burada yalnız çizgilerin kendi pikselleri boyanır.
import * as THREE from 'three';

const HIZ = 52, RUZ = 16, DILIM = 12;

export class Cizgiler {
  constructor() {
    const A = [], I = [];
    // hız çizgileri: ortadan dışa ışınlar; iç uçta görünmez, dışa doğru belirir (üç durak: iç, orta, dış)
    for (let i = 0; i < HIZ; i++) { const b = A.length / 4; for (let s = 0; s < 3; s++) A.push(0, i, s, -1, 0, i, s, 1); for (let s = 0; s < 2; s++) { const k = b + s * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    // rüzgâr çizgileri: hafif yatık dik çizgiler; kenarda belirgin, ortada görünmez
    for (let i = 0; i < RUZ; i++) { const b = A.length / 4; for (let s = 0; s <= DILIM; s++) A.push(1, i, s / DILIM, -1, 1, i, s / DILIM, 1); for (let s = 0; s < DILIM; s++) { const k = b + s * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(A.length / 4 * 3), 3)); geo.setIndex(I);
    this.uni = { uEk: { value: new THREE.Vector2(800, 400) }, uG: { value: new THREE.Vector4(0, 0, 0, 1) }, uP: { value: new THREE.Vector2(0, 0) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uni, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `attribute vec4 aA; uniform vec2 uEk; uniform vec4 uG; uniform vec2 uP; varying vec3 vA; varying float vT;
        void main(){ vec2 p; float a, k;
          if (aA.x < 0.5) {
            vec2 c = uEk * vec2(0.5, 0.43); float R = length(uEk * vec2(0.7, 0.77));
            float r = (aA.z < 0.5 ? 0.28 : aA.z < 1.5 ? 0.62 : 1.0) * R, th = (aA.y + 0.5) * ${(Math.PI * 2 / HIZ).toFixed(6)} + uG.z + aA.w * 0.0061 * (1.0 + 2.0 * uP.x + uG.y * 1.4);
            // rüzgâr koridoru: iki ışından biri sürekli dışa akar (uG.y); girişte hepsi bir an parlayıp dışa savrulur (uP.x 1'den 0'a iner)
            float hh = fract(aA.y * 0.618), f = fract(uP.y * 1.5 + hh * 3.0), tek = step(0.5, fract(aA.y * 0.5 + 0.25)), g = uP.x * sqrt(uP.x);
            float ak = uG.y * tek;
            p = c + r * (uG.w + (1.0 - uP.x) * 0.1 * step(0.001, uP.x) + ak * (f * 0.3 - 0.08)) * vec2(sin(th), -cos(th));
            a = step(0.5, aA.z) * (uG.x * 0.55 * (1.0 - ak * 0.6) + g * (0.55 + 0.45 * hh) + ak * 0.72 * sin(f * 3.1416)); k = 1.75; vT = max(g, ak);
          } else {
            vec2 d = vec2(0.9848, 0.1736), n = vec2(-0.1736, 0.9848); float len = uEk.x * d.x + uEk.y * d.y, t = 48.0 + 120.0 * aA.y;
            vec2 q = uEk * 0.5 + d * (t - len * 0.5) + n * (aA.z * 2.0 - 1.0) * length(uEk) * 0.5;
            a = clamp((length((q - uEk * 0.5) / (uEk * 0.7071)) - 0.35) / 0.4, 0.0, 1.0) * (0.22 + 0.25 * uP.x) * uG.y * step(t, len + 4.0); vT = 0.0;
            p = q + d * aA.w * 2.0; k = 2.0;
          }
          vA = vec3(a, aA.w, k);
          gl_Position = vec4(p.x / uEk.x * 2.0 - 1.0, 1.0 - p.y / uEk.y * 2.0, 0.0, 1.0); }`,
      fragmentShader: `varying vec3 vA; varying float vT; void main(){ gl_FragColor = vec4(mix(vec3(1.0), vec3(0.66, 0.92, 1.0), vT * 0.7), vA.x * clamp((1.0 - abs(vA.y)) * vA.z, 0.0, 1.0)); }`,
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera();
    this.hiz = 0; this.ruzH = 0; this.ruz = 0; this.p = 0;
  }

  // rüzgâr koridoruna girildi: yarım saniyelik parlama
  giris() { this.p = 1; this.ruz = Math.max(this.ruz, 0.6); }

  // hiz: hız çizgilerinin gücü (0-1), ruzgar: rüzgâr koridoru ya da boost açık mı
  ayar(hiz, ruzgar) { this.hiz = hiz; this.ruzH = ruzgar ? 1 : 0; }

  ciz(R, dt, t, w, h) {
    this.ruz += Math.max(-dt / 0.3, Math.min(dt / 0.3, this.ruzH - this.ruz));
    this.p = Math.max(0, this.p - dt / 0.65);
    if (this.hiz < 0.004 && this.ruz < 0.004 && this.p <= 0) return;
    this.uni.uP.value.set(this.p, t % 1000);
    this.uni.uEk.value.set(w, h);
    this.uni.uG.value.set(this.hiz, this.ruz * (0.875 + 0.125 * Math.sin(t * 8.976)), Math.sin(t * 1.7) * 0.0436, 1.02 + Math.sin(t * 9) * 0.015);
    const ac = R.autoClear; R.autoClear = false; R.setRenderTarget(null); R.render(this.scene, this.cam); R.autoClear = ac;
  }
}
