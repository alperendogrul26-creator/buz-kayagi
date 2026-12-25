// Buz Sandığı: içinden sahip olunmayan bir eşya çıkar. Geliştirme aşamasında bedava, gerçek para hiçbir yerde yok.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ESYA, YUVALAR, SEVIYE, VARSAYILAN, bul } from './esya.js';
import { saveProfile } from './profile.js';
import { createEsya } from './takim.js';
import { cev } from './dil.js';

export const ORAN = [55, 30, 12, 3]; // Sıradan, Nadir, Epik, Efsanevi (yüzde)
const GARANTI = 10;                  // en geç bu kadar sandıkta bir Epik ya da Efsanevi
const EK = { kask: 'Kask', gozluk: 'Gözlük', maske: 'Maske', mont: 'Mont', pantolon: 'Pantolon', eldiven: 'Eldiven', bot: 'Bot', kayak: 'Kayak', baton: 'Baton' };

export const tamAd = (y, e) => (y === 'kask' && e.sekil === 'bere' || e.ad.endsWith(EK[y]) ? cev(e.ad) : `${cev(e.ad)} ${cev(EK[y])}`);
const kalanlar = (k) => YUVALAR.flatMap((y) => ESYA[y].items.filter((e) => VARSAYILAN[y] !== e.id && !k.cikan.includes(y + ':' + e.id)).map((e) => ({ y, e })));
// Seviye oranla seçilir; o seviyede eşya kalmadıysa oran kalan seviyelere paylaşılır
export function cek(kutu, rnd = Math.random) {
  const K = kalanlar(kutu); if (!K.length) return null;
  const iyi = kutu.sayac >= GARANTI - 1 && K.some((q) => q.e.sev >= 2);
  const w = ORAN.map((o, s) => (iyi && s < 2 ? 0 : K.some((q) => q.e.sev === s) ? o : 0));
  let r = rnd() * w.reduce((a, b) => a + b, 0), s = 0; while (s < 3 && (r -= w[s]) >= 0) s++;
  while (!w[s]) s--;
  const L = K.filter((q) => q.e.sev === s), q = L[Math.floor(rnd() * L.length)];
  kutu.cikan.push(q.y + ':' + q.e.id); kutu.sayac = s >= 2 ? 0 : kutu.sayac + 1;
  return q;
}

// ---------------- sahne ----------------
const tuval = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const isilti = (a, b) => tuval(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, a); g.addColorStop(0.35, b); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
function buzDoku(w, h, n, R) { // çatlak buz: renk ve ışıma
  const P = [...Array(n)].map(() => [R() * w, R() * h, R()]), A = new ImageData(w, h), E = new ImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 1e9, b = 1e9, i = 0, j = 0;
    for (let k = 0; k < n; k++) { const d = (P[k][0] - x) ** 2 + (P[k][1] - y) ** 2; if (d < a) { b = a; j = i; a = d; i = k; } else if (d < b) { b = d; j = k; } }
    const L = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]), d = (b - a) / 2 / L * 640 / w, c = Math.exp(-((d / 2.2) ** 2)), g = Math.exp(-((d / 13) ** 2)), s = 0.72 + 0.42 * P[i][2], v = 1 - y / h, o = (y * w + x) * 4;
    A.data.set([(20 + 70 * v) * s * (1 - c) + 235 * c, (92 + 95 * v) * s * (1 - c) + 250 * c, (170 + 60 * v) * s * (1 - c) + 255 * c, 255], o);
    E.data.set([c * 110 + g * 8, c * 205 + g * 62, c * 255 + g * 120, 255], o);
  }
  return [A, E].map((d) => tuval(w, h, (x) => x.putImageData(d, 0, 0)));
}
function pahli(w, h, d, b = 0.025) {
  const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b, q = Math.min(b * 1.2, x, y);
  s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.quadraticCurveTo(x, -y, x, -y + q); s.lineTo(x, y - q); s.quadraticCurveTo(x, y, x - q, y); s.lineTo(-x + q, y); s.quadraticCurveTo(-x, y, -x, y - q); s.lineTo(-x, -y + q); s.quadraticCurveTo(-x, -y, -x + q, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  return g;
}
// Sandık: gövde ve kapak; her biri malzeme başına tek ağ
function sandik(M) {
  const W = 1.3, H = 0.66, D = 0.9, T = 0.115, kur = (f) => {
    const L = {}, ek = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); (L[m] ||= []).push(g); };
    f(ek);
    const G = new THREE.Group();
    for (const m in L) { const o = new THREE.Mesh(mergeGeometries(L[m]), M[m]); o.castShadow = o.receiveShadow = true; G.add(o); }
    return G;
  };
  const kabuk = (ek, h, y0, kapak) => {
    const y = y0 + h / 2, P = Math.PI, pw = W - 2 * T + 0.03, ph = h - 2 * T + 0.05, pd = D - 2 * T + 0.03;
    for (const a of [-1, 1]) for (const b of [-1, 1]) ek(pahli(T, h, T, 0.022), 'metal', a * (W - T) / 2, y, b * (D - T) / 2);
    for (const yy of kapak ? [y0 + T * 0.45, y0 + h - T / 2] : [y0 + T / 2, y0 + h - T * 0.45]) for (const s of [-1, 1]) { ek(pahli(W, T * 0.92, T, 0.022), 'metal', 0, yy, s * (D - T) / 2); ek(pahli(T, T * 0.92, D, 0.022), 'metal', s * (W - T) / 2, yy, 0); }
    for (const s of [-1, 1]) {
      ek(new THREE.PlaneGeometry(pw, ph), 'buz', 0, y, s * (D / 2 - 0.035), 0, s < 0 ? P : 0); ek(new THREE.PlaneGeometry(pd, ph), 'buz', s * (W / 2 - 0.035), y, 0, 0, s * P / 2);
      ek(new THREE.PlaneGeometry(pw, ph), 'koyu', 0, y, s * (D / 2 - 0.045), 0, s > 0 ? P : 0); ek(new THREE.PlaneGeometry(pd, ph), 'koyu', s * (W / 2 - 0.045), y, 0, 0, -s * P / 2);
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const yy = kapak ? y0 + h - 0.075 : y0 + 0.075; ek(pahli(0.17, 0.17, 0.17, 0.03), 'altin', a * (W / 2 - 0.075), yy, b * (D / 2 - 0.075)); ek(new THREE.SphereGeometry(0.018, 14, 10), 'metal', a * (W / 2 - 0.075), yy, b * (D / 2 + 0.01)); }
  };
  const G = new THREE.Group(), K = new THREE.Group();
  G.add(kur((ek) => { kabuk(ek, H, 0, false); ek(new THREE.PlaneGeometry(W - 0.1, D - 0.1), 'koyu', 0, 0.06, 0, -Math.PI / 2); }));
  const I = kur((ek) => {
    kabuk(ek, 0.3, 0.004, true);
    ek(new THREE.PlaneGeometry(W - 2 * T + 0.03, D - 2 * T + 0.03), 'buz', 0, 0.27, 0, -Math.PI / 2); ek(new THREE.PlaneGeometry(W - 2 * T + 0.03, D - 2 * T + 0.03), 'koyu', 0, 0.255, 0, Math.PI / 2);
    for (const s of [-1, 1]) ek(pahli(0.07, 0.05, D * 0.94, 0.018), 'altin', s * 0.33, 0.3, 0);
    const z = D / 2 + 0.005, a6 = (r, t) => { const g = new THREE.CylinderGeometry(r, r, t, 6, 1); g.rotateX(Math.PI / 2); return g; };
    ek(a6(0.155, 0.05), 'plaka', 0, 0.03, z); ek(a6(0.122, 0.06), 'metal', 0, 0.03, z + 0.002);
    for (let i = 0; i < 6; i++) { // kar tanesi
      const a = i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), at = (x, y) => [x * c - y * s, 0.03 + x * s + y * c, z + 0.037];
      ek(new THREE.BoxGeometry(0.012, 0.088, 0.012), 'isik', ...at(0, 0.046), 0, 0, a);
      for (const k of [-1, 1]) ek(new THREE.BoxGeometry(0.01, 0.036, 0.01), 'isik', ...at(k * 0.012, 0.066), 0, 0, a - k * 0.8);
    }
  });
  K.position.set(0, H, -D / 2 + 0.03); I.position.set(0, 0, D / 2 - 0.03); K.add(I); G.add(K); G.rotation.y = -0.48;
  return { G, K };
}
const ZEMIN = [['#0a1738', '#2c63b0', '#0a1530'], ['#141c2c', '#6f87a8', '#0e1420'], ['#07203f', '#1f7fd0', '#06182f'], ['#1b0c3a', '#7a45d8', '#120828'], ['#2a1503', '#a35c0e', '#1a0d02']]; // bekleyiş + dört seviye
const ease = (x, a, b) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const geri = (x, a, b) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))) - 1; return 1 + 2.3 * x * x * x + 1.3 * x * x; }; // hafif taşıp oturan

class Sahne {
  constructor(world) {
    let sd = 7; const R = this.R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const S = this.S = new THREE.Scene(), [ia, ie] = buzDoku(320, 192, 46, R);
    this.world = world; S.environment = world.scene.environment; S.environmentIntensity = 0.85;
    this.kam = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
    const M = { metal: new THREE.MeshPhysicalMaterial({ color: 0x1b2c52, metalness: 0.75, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.12 }), altin: new THREE.MeshStandardMaterial({ color: 0xffb52e, metalness: 1, roughness: 0.22 }), plaka: new THREE.MeshStandardMaterial({ color: 0xffb52e, metalness: 1, roughness: 0.22, flatShading: true }),
      buz: new THREE.MeshPhysicalMaterial({ map: ia, emissiveMap: ie, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.12, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.04 }), koyu: new THREE.MeshStandardMaterial({ color: 0x0a1226, roughness: 0.9 }), isik: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x7fd8ff, emissiveIntensity: 1.4 }) };
    this.M = M; this.kutu = sandik(M); S.add(this.kutu.G);
    const D = this.gunes = new THREE.DirectionalLight(0xfff0dc, 2.4); D.position.set(-1.6, 3, 2.6); D.castShadow = true; D.shadow.mapSize.set(1024, 1024); Object.assign(D.shadow.camera, { left: -1.6, right: 1.6, top: 1.9, bottom: -1.2, near: 0.5, far: 9 }); D.shadow.bias = -0.0006; D.shadow.normalBias = 0.006; S.add(D);
    this.arka = new THREE.DirectionalLight(0x7fc4ff, 2.2); this.arka.position.set(1.5, 1.4, -2.4); S.add(this.arka);
    this.ic = new THREE.PointLight(0xffffff, 0, 4, 1.6); this.ic.position.set(0, 0.72, 0.1); S.add(this.ic);
    const yumusak = tuval(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 10, 64, 64, 63); g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#bbb'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }); yumusak.colorSpace = THREE.NoColorSpace;
    this.yer = new THREE.Mesh(new THREE.CircleGeometry(2.3, 48), new THREE.MeshStandardMaterial({ color: 0xcfe4ff, roughness: 0.95, transparent: true, alphaMap: yumusak })); this.yer.rotation.x = -Math.PI / 2; this.yer.receiveShadow = true; S.add(this.yer);
    const U = this.zemin = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() } };
    const z = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, depthWrite: false, depthTest: false, toneMapped: false, vertexShader: 'varying float y; void main(){ y = uv.y; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'varying float y; uniform vec3 a, b, c; void main(){ vec3 k = y > 0.48 ? mix(b, a, (y - 0.48) / 0.52) : mix(c, b, y / 0.48); gl_FragColor = vec4(k + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - 0.5) / 255.0, 1.0); }' }));
    z.frustumCulled = false; z.renderOrder = -10; S.add(z);
    const isin = tuval(512, 512, (x) => { x.translate(256, 256); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + R() * 0.1, w = 0.035 + R() * 0.05, g = x.createRadialGradient(0, 0, 30, 0, 0, 252); g.addColorStop(0, i % 2 ? '#ffffffbb' : '#ffffff66'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 256, a - w, a + w); x.fill(); } });
    const top = isilti('rgba(255,255,255,1)', 'rgba(255,255,255,.4)'), sp = (t, y, zz) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); o.position.set(0, y, zz); S.add(o); return o; };
    this.isin = sp(isin, 1.1, -1.4); this.hale = sp(top, 0.7, -1.2); this.parla = sp(top, 0.78, 0.3); this.parla.material.depthTest = false; // zemini keserken düz çizgi bırakmasın
    // kar taneleri / kıvılcımlar
    const n = this.n = 170, g = new THREE.BufferGeometry(); this.pp = new Float32Array(n * 3); this.pv = new Float32Array(n * 3); this.pk = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.tane(i, true);
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.pk, 3));
    this.nokta = new THREE.Points(g, new THREE.PointsMaterial({ map: top, size: 0.06, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); this.nokta.frustumCulled = false; S.add(this.nokta);
    this.t = 0; this.faz = 'bekle'; this.sev = 0; this.esya = null; this.renk = new THREE.Color(1, 1, 1); this.k = 0;
    this.koy(0, 1);
  }
  tane(i, ilk) { const R = this.R; this.pp.set([(R() - 0.5) * 3, ilk ? R() * 3.2 - 0.2 : 3, (R() - 0.5) * 2], i * 3); this.pv.set([(R() - 0.5) * 0.06, -0.08 - R() * 0.12, 0], i * 3); const k = 0.25 + R() * 0.75; this.pk.set([k, k, k], i * 3); }
  koy(sira, k) { const Z = ZEMIN[sira], U = this.zemin; for (const [q, h] of [['a', 0], ['b', 1], ['c', 2]]) { const c = new THREE.Color(Z[h]).convertLinearToSRGB(); U[q].value.lerp(c, k); } }
  bekle() { this.faz = 'bekle'; this.t = 0; this.k = 0; this.birak(); }
  birak() { if (this.esya) { this.S.remove(this.esya.kap); this.esya.dispose(); this.esya = null; } }
  ac(sev, esya, uzun) { // uzun: kayak ve baton daha büyük ve önde durur, değeri yana yatma açısı
    this.uzun = uzun;
    this.birak(); this.faz = 'ac'; this.t = 0; this.sev = sev; this.renk.set(SEVIYE[sev][1]); this.patladi = false;
    this.esya = esya; esya.kap = new THREE.Group(); esya.kap.add(esya.group); esya.kap.visible = false; esya.group.traverse((o) => { if (o.isMesh) o.castShadow = true; }); this.S.add(esya.kap);
  }
  gec() { if (this.faz === 'ac' && this.t < 2.3) this.t = 2.3; }
  ciz(dt, bos) {
    const { S, kam, kutu, world } = this, r = world.renderer; this.t += dt; const t = this.t, ac = this.faz === 'ac';
    // titreme, kapak, ışık
    const titre = ac ? ease(t, 0, 0.75) * (1 - ease(t, 0.85, 1.05)) : 0, kap = ac ? geri(t, 0.85, 1.35) : 0, isik = ac ? ease(t, 0.7, 1.05) : 0, sakin = ac ? 0 : Math.sin(t * 1.7);
    kutu.G.rotation.set(Math.sin(t * 47) * 0.018 * titre, -0.48 + Math.sin(t * 61) * 0.028 * titre, Math.sin(t * 53) * 0.03 * titre);
    kutu.G.position.y = Math.abs(Math.sin(t * 26)) * 0.03 * titre; kutu.G.scale.set(1, 1 + 0.02 * titre + 0.004 * sakin, 1);
    kutu.K.rotation.x = -2.1 * kap - 0.03 * titre * Math.abs(Math.sin(t * 40));
    this.koy(ac ? this.sev + 1 : 0, 1 - Math.exp(-dt * (ac && t > 0.7 ? 9 : 5)));
    this.k += (isik - this.k) * (1 - Math.exp(-dt * 14)); const k = this.k, C = this.renk, son = ease(t, 1.4, 2.2);
    this.ic.color.copy(C); this.ic.intensity = 9 * k; this.arka.color.setHex(0x7fc4ff).lerp(C, k); this.gunes.intensity = 2.4 - 0.7 * k; this.yer.material.color.setHex(0xcfe4ff).lerp(C, 0.35 * k);
    this.M.buz.emissiveIntensity = 0.85 + 1.6 * titre + 0.12 * sakin;
    this.isin.material.color.copy(C); this.isin.material.opacity = 0.85 * k; this.isin.material.rotation = t * 0.12; this.isin.scale.setScalar(2 + 3.4 * k); this.isin.position.y = 0.9 + 0.6 * son;
    this.hale.material.color.setHex(0x78b8ff).lerp(C, k); this.hale.material.opacity = 0.55 + 0.25 * k; this.hale.scale.setScalar(4 - 0.8 * k); this.hale.position.y = 0.6 + 0.8 * son;
    const p = ac ? ease(t, 0.8, 0.98) * (1 - ease(t, 1.05, 1.9)) : 0; this.parla.material.color.copy(C).lerp(new THREE.Color(1, 1, 1), 0.6); this.parla.material.opacity = p; this.parla.scale.setScalar(0.6 + (1.7 + 0.5 * this.sev) * p);
    // eşya yükselir, büyür, yavaşça döner
    if (this.esya) { const o = this.esya.kap, y = geri(t, 1.0, 1.75); o.visible = ac && t > 0.98; o.position.set(0, 0.45 + 1.1 * y + 0.025 * Math.sin(t * 1.8) * son, 0.35 * y); o.scale.setScalar(0.12 + 0.94 * Math.max(0, y)); o.rotation.y = 0.5 + Math.sin((t - 1.9) * 0.6) * 0.75 - 5 * (1 - ease(t, 1.0, 2.1));
      if (this.uzun) { const c = ease(t, 1.2, 2.1); o.position.y -= (this.uzun > 0.5 ? 0.12 : 0.27) * c; o.position.z += 0.45 * c; o.scale.multiplyScalar(1 + 0.4 * c); o.rotation.y = Math.sin((t - 1.9) * 0.7) * 0.4 - 5 * (1 - ease(t, 1.0, 2.1)); o.rotation.z = -this.uzun * c; } }
    // taneler
    if (ac && t > 0.9 && !this.patladi) { this.patladi = true; for (let i = 0; i < this.n; i++) { const a = this.R() * 6.283, h = 0.3 + this.R() * 1.1; this.pp.set([0, 0.7, 0.1], i * 3); this.pv.set([Math.cos(a) * h, 1.2 + this.R() * 2.6, Math.sin(a) * h * 0.7], i * 3); this.pk.set([C.r, C.g, C.b].map((q) => (0.4 + 0.6 * this.R()) * (0.5 * q + 0.5)), i * 3); } this.nokta.geometry.attributes.color.needsUpdate = true; }
    for (let i = 0; i < this.n; i++) { const q = i * 3, V = this.pv, P = this.pp; if (this.patladi && ac) { V[q + 1] += (-0.1 - V[q + 1]) * dt * 2.2; V[q] *= 1 - dt * 1.5; V[q + 2] *= 1 - dt * 1.5; } P[q] += V[q] * dt; P[q + 1] += V[q + 1] * dt; P[q + 2] += V[q + 2] * dt; if (P[q + 1] < -0.3) this.tane(i, false); }
    this.nokta.geometry.attributes.position.needsUpdate = true;
    // kamera: panelin kapatmadığı alanın ortası
    const el = r.domElement, cw = el.clientWidth || innerWidth, ch = el.clientHeight || innerHeight, fw = bos.x1 - bos.x0, fh = bos.y1 - bos.y0, T = 2 * Math.tan(13 * Math.PI / 180), h = 1.55 + 1.0 * son, U = Math.max(h * ch / (T * fh), 1.95 * ch / (T * fw)), by = 0.4 + 0.52 * son;
    this.kr = this.kr ? this.kr + (U - this.kr) * (1 - Math.exp(-dt * 10)) : U;
    const mx = (bos.x0 + bos.x1) / 2, my = (bos.y0 + bos.y1) / 2; if (this.mx === undefined) { this.mx = mx; this.my = my; } this.mx += (mx - this.mx) * (1 - Math.exp(-dt * 8)); this.my += (my - this.my) * (1 - Math.exp(-dt * 8));
    kam.aspect = cw / ch; kam.position.set(0, by + this.kr * 0.24, this.kr * 0.97); kam.lookAt(0, by, 0); kam.setViewOffset(cw, ch, cw / 2 - this.mx, ch / 2 - this.my, cw, ch);
    const e = r.toneMappingExposure; r.toneMappingExposure = 1; r.setRenderTarget(null); r.render(S, kam); r.toneMappingExposure = e;
  }
  dispose() {
    this.birak();
    this.S.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const q of ['map', 'emissiveMap', 'alphaMap']) if (o.material[q]) o.material[q].dispose(); o.material.dispose(); } });
    this.gunes.dispose(); this.S.environment = null;
  }
}

// ---------------- ekran ----------------
export function createKutu({ profile, world, sfx, tak }) {
  let el = null, S = null, durum = 'bekle', cikan = null;
  const K = profile.kutu, hepsi = YUVALAR.reduce((n, y) => n + ESYA[y].items.length, 0), acilan = () => hepsi - kalanlar(K).length;
  const ses = (f) => { if (sfx && sfx.ctx && sfx.enabled) f(sfx); };

  function ciz() {
    const q = (s) => el.querySelector(s), son = durum === 'sonuc', bitti = !kalanlar(K).length;
    el.className = 'k-' + durum; el.style.setProperty('--sev', cikan ? SEVIYE[cikan.e.sev][1] : '#fff');
    q('.kSay').textContent = cev('Koleksiyon {0} / {1}', acilan(), hepsi);
    q('.kBas').innerHTML = durum === 'bekle' ? `<h1>${cev('Buz Sandığı')}</h1><p>${cev('İçinden 1 eşya çıkar. Çıkan eşya ikinci kez çıkmaz.')}</p>` : durum === 'ac' ? `<h1 class="kPat">${cev(SEVIYE[cikan.e.sev][0])}!</h1>` : `<em>${cev(SEVIYE[cikan.e.sev][0])}</em><h1>${tamAd(cikan.y, cikan.e)}</h1>`;
    q('.kKart').innerHTML = durum === 'bekle'
      ? `<ul>${SEVIYE.map(([ad, r], i) => `<li><i style="background:${r}"></i>${cev(ad)}<b>${cev('%{0}', ORAN[i])}</b></li>`).join('')}</ul><p>${cev('En geç {0} sandıkta bir Epik ya da Efsanevi çıkar.', GARANTI)}<br><b>${cev('Deneme sürümü: sandıklar bedava, gerçek para yok.')}</b></p>${bitti ? `<button class="k1" data-e="sifir">${cev('Koleksiyonu sıfırla ve baştan dene')}</button>` : `<button class="k1" data-e="ac">${cev('Sandığı aç')}</button>`}`
      : son ? `<button class="k1" data-e="tak">${cev('Hemen tak')}</button><button class="k2" data-e="${bitti ? 'bekle' : 'ac'}">${cev(bitti ? 'Koleksiyon tamam' : 'Bir sandık daha')}</button>` : '';
    for (const b of el.querySelectorAll('[data-e]')) b.onclick = (ev) => { ev.stopPropagation(); is(b.dataset.e); };
  }
  function is(k) {
    if (k === 'kapat') return hide();
    if (k === 'bekle') { durum = 'bekle'; cikan = null; S.bekle(); return ciz(); }
    if (k === 'sifir') { K.cikan = []; K.sayac = 0; saveProfile(profile); return is('bekle'); }
    if (k === 'tak') { const c = cikan; hide(); return tak(c.y, c.e.id); }
    if (k === 'ac' && durum !== 'ac') {
      const A = world.assets.takim; if (!A) return;
      const c = cek(K); if (!c) return ciz();
      saveProfile(profile); cikan = c;
      const esya = createEsya(A, c.y, c.e.id, null); durum = 'ac'; ciz();
      esya.hazir.then(() => { if (!S || cikan !== c) return esya.dispose(); S.ac(c.e.sev, esya, { kayak: 0.95, baton: 0.001 }[c.y]); ses((s) => { s.noise(0.8, 700, 0.25, 'bandpass'); [0, 0.2, 0.4, 0.6].forEach((d, i) => s.tone(160 + i * 40, 0.12, 'triangle', 0.18, 0, d)); }); });
    }
  }
  function kare(dt) {
    const p = el.querySelector('.kKart').getBoundingClientRect(), b = el.querySelector('.kBas').getBoundingClientRect(), dik = innerHeight > innerWidth;
    S.ciz(dt, dik ? { x0: 0, x1: innerWidth, y0: b.bottom, y1: durum === 'ac' ? innerHeight * 0.86 : p.top } : { x0: 0, x1: durum === 'ac' ? innerWidth : Math.max(120, p.left), y0: b.bottom, y1: innerHeight });
    if (durum !== 'ac' || S.faz !== 'ac') return;
    if (S.t > 0.88 && !el.classList.contains('kPatladi')) { el.classList.add('kPatladi'); ses((s) => { s.noise(0.5, 2600, 0.3, 'highpass'); [523, 659, 784, 1046, 1318].slice(0, 2 + cikan.e.sev).forEach((f, i) => s.tone(f, 0.45, 'triangle', 0.22, 0, i * 0.09)); }); }
    if (S.t > 2.3) { durum = 'sonuc'; ciz(); }
  }
  function show() {
    if (!world.assets.takim || el) return;
    el = document.createElement('div'); el.id = 'kutu';
    el.innerHTML = `<div class="kUst"><button data-e="kapat" aria-label="${cev('Kapat')}">✕</button><span class="kSay"></span></div><div class="kBas"></div><div class="kKart"></div>`;
    el.onclick = () => { if (durum === 'ac') S.gec(); };
    document.body.append(el); document.body.classList.add('kutuda'); durum = 'bekle'; cikan = null; S = new Sahne(world); ciz();
    world.sahne = kare; world.assets.takim.yakinYukle();
  }
  function hide() { if (!el) return; world.sahne = null; document.body.classList.remove('kutuda'); el.remove(); el = null; S.dispose(); S = null; cikan = null; durum = 'bekle'; }
  return { show, hide, get open() { return !!el; } };
}
