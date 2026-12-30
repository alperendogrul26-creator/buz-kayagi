// Manzara, ışık ve hava (Orta/Yüksek): kabartmalı sıradağlar, karlı orta plan dağları, vadi sisi, alçak bulutlar,
// sırtlardan savrulan kar, büyük ölçekli güneş/gölge, güneş huzmesi ve kar yağışı.
// Hareketlerin hepsi gölgelendiricide; Düşük seviye world.js'teki sade hâli kullanır.
import { bitir } from './adim.js';
import * as THREE from 'three';
import { firWind } from './fir.js';
import { vnoise } from './tracks.js';

const TAU = Math.PI * 2, V = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export const WIND = new THREE.Vector2(0.82, 0.57); // rüzgârın yönü (bütün haritalarda aynı)
const ridged = (x, z, o = 5) => { let s = 0, a = 0.54, f = 1; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(vnoise(x * f, z * f) * 2 - 1); s += n * n * a; f *= 2.07; a *= 0.5; } return s; };

// ---------------- vadi sisi ----------------
// Kameradan aşağıda kalan yerler daha puslu: three.js sis hesabına yükseklik payı eklenir.
// Değer ortak nesnedir; 0 iken (Düşük) sonuç eskisiyle aynıdır.
export const fogValley = { x: 0, y: 0 };
THREE.ShaderChunk.fog_pars_vertex = THREE.ShaderChunk.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\n uniform vec2 fogValley;');
THREE.ShaderChunk.fog_vertex = THREE.ShaderChunk.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z * (1.0 + fogValley.x * (1.0 - smoothstep(-75.0, -5.0, dot(viewMatrix[1].xyz, mvPosition.xyz)))); { float fg = max(dot(normalize(mvPosition.xyz), mat3(viewMatrix) * fogYon), 0.0); fg *= fg; vFogG = fg * fg * fg; }');
// güneşe doğru bakınca havadaki pus parlar (kamera ışığa dönünce film gibi süt beyazı ışık); renk 0 iken eski görüntü
export const fogGunes = { x: 0, y: 0, z: 0 }, fogYon = { x: 0, y: 1, z: 0 }; // düz nesne: three.js malzeme başına kopyalamasın
THREE.ShaderChunk.fog_pars_vertex += '\n#ifdef USE_FOG\n varying float vFogG; uniform vec3 fogYon;\n#endif\n';
THREE.ShaderChunk.fog_pars_fragment += '\n#ifdef USE_FOG\n varying float vFogG; uniform vec3 fogGunes;\n#endif\n';
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('mix( gl_FragColor.rgb, fogColor, fogFactor )', 'mix( gl_FragColor.rgb, fogColor + fogGunes * vFogG, fogFactor )');
for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms && s.uniforms.fogDensity) { s.uniforms.fogValley = { value: fogValley }; s.uniforms.fogGunes = { value: fogGunes }; s.uniforms.fogYon = { value: fogYon }; }

// ---------------- ortak gürültü dokusu (yinelenir) ----------------
// R: yumuşak bulut, G: ince ayrıntı, B: rüzgâr yönünde uzamış çizgi
let _noise = null;
export const noiseTex = () => _noise || bitir(noiseSteps());
export function* noiseSteps() {
  if (_noise) return _noise;
  const S = 256, d = new Uint8Array(S * S * 4), per = (x, y, f, sx = 1, sy = 1, o = 0) => { // köşeleri birleşen gürültü
    const fx = f * sx, fy = f * sy, u = x / S * fx, v = y / S * fy, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = (p, r) => vnoise(((p % fx) + fx) % fx + o * 97 + 0.0, ((r % fy) + fy) % fy + o * 31);
    const su = a * a * (3 - 2 * a), sv = b * b * (3 - 2 * b); return (h(i, j) * (1 - su) + h(i + 1, j) * su) * (1 - sv) + (h(i, j + 1) * (1 - su) + h(i + 1, j + 1) * su) * sv;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!x && y % 16 === 0) yield;
    let r = 0, g = 0, b = 0, a = 0.5; for (let o = 0; o < 5; o++) { r += per(x, y, 4 << o, 1, 1, o) * a; g += per(x, y, 16 << Math.min(o, 3), 1, 1, o + 9) * a; b += per(x, y, 4 << o, 1, 4, o + 17) * a; a *= 0.5; }
    const k = (y * S + x) * 4; d[k] = Math.max(0, Math.min(255, (r - 0.5) * 1.7 * 255 + 128)); d[k + 1] = Math.max(0, Math.min(255, (g - 0.5) * 1.9 * 255 + 128)); d[k + 2] = Math.max(0, Math.min(255, (b - 0.5) * 1.9 * 255 + 128)); d[k + 3] = 255;
  }
  _noise = new THREE.DataTexture(d, S, S); _noise.wrapS = _noise.wrapT = THREE.RepeatWrapping; _noise.magFilter = THREE.LinearFilter; _noise.minFilter = THREE.LinearMipmapLinearFilter; _noise.generateMipmaps = true; _noise.anisotropy = 4; _noise.needsUpdate = true;
  return _noise;
}

// ---------------- sıradağlar (gökyüzü gibi kamerayla gelir) ----------------
let _ranges = null;
function rangeGeos() {
  if (_ranges) return _ranges;
  const L = [ // R: uzaklık, h: zirve yüksekliği, d: eteğin öne uzanması, hz: pus
    { R: 1370, base: -190, h: [190, 430], d: 60, hz: 0.5, s: 5.1, f: 3.4, p: 1.5, rows: 10 },
    { R: 1330, base: -220, h: [95, 320], d: 130, hz: 0.32, s: 41.7, f: 4.4, p: 1.6, rows: 18 },
    { R: 1265, base: -230, h: [15, 215], d: 170, hz: 0.16, s: 83.3, f: 5.4, p: 1.75, rows: 22 },
  ];
  const SEG = 520;
  return (_ranges = L.map((l) => {
    const P = new Float32Array((SEG + 1) * (l.rows + 1) * 3), I = [], HF = new Float32Array((SEG + 1) * (l.rows + 1) * 2), top = [];
    for (let i = 0; i <= SEG; i++) { const a = (i % SEG) / SEG * TAU; top.push(l.h[0] + (l.h[1] - l.h[0]) * Math.min(1.1, Math.pow(ridged(Math.cos(a) * l.f + l.s, Math.sin(a) * l.f + l.s, 5) * 0.95 + 0.22 * vnoise(Math.cos(a) * l.f * 1.4 + l.s + 7, Math.sin(a) * l.f * 1.4 + 3), l.p))); }
    for (let i = 0; i <= SEG; i++) for (let j = 0; j <= l.rows; j++) {
      const a = (i % SEG) / SEG * TAU, v = j / l.rows, w = v * (1 - v) * 4, c = Math.cos(a), s = Math.sin(a), H = top[i] - l.base;
      // sırttan inen kaburgalar: aşağı indikçe genişleyen yan sırtlar ve kuloarlar
      const wa = a + (vnoise(c * 9 + l.s, s * 9 + v * 2.2) - 0.5) * 0.16 * (1 - v), rb = ridged(Math.cos(wa) * 17 + l.s, Math.sin(wa) * 17 + v * 0.5, 4) - 0.42, k = (j * (SEG + 1) + i);
      const y = l.base + H * Math.pow(v, 1.12) + w * rb * H * 0.3, r = l.R - (1 - v) * l.d - w * rb * l.d * 0.75;
      P[k * 3] = c * r; P[k * 3 + 1] = y; P[k * 3 + 2] = s * r; HF[k * 2] = (y + 60) / 420; HF[k * 2 + 1] = a / TAU;
    }
    for (let j = 0; j < l.rows; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + SEG + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aH', new THREE.BufferAttribute(HF, 2)); g.setIndex(I); g.computeVertexNormals();
    { const n = g.attributes.normal; for (let j = 0; j <= l.rows; j++) { const a = j * (SEG + 1), b = a + SEG; for (const f of ['X', 'Y', 'Z']) { const m = (n['get' + f](a) + n['get' + f](b)) / 2; n['set' + f](a, m); n['set' + f](b, m); } } } // dikiş yeri
    return { g, hz: l.hz };
  }));
}
// tek başına yükselen sönmüş yanardağ (Erciyes): pistin baktığı yönde, sıradağların önünde
let _koni = null;
function koniGeo() {
  if (_koni) return _koni;
  const NA = 72, NR = 26, P = [], F = [], I = [];
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
    const a = (i % NA) / NA * TAU, t = j / NR, c = Math.cos(a), s = Math.sin(a), wa = a + (vnoise(c * 3 + 5, s * 3 + t * 2) - 0.5) * 0.35 * t;
    const sirt = ridged(Math.cos(wa) * 3.4 + 9, Math.sin(wa) * 3.4 + 9, 4) - 0.45, r = 690 * t * (1 + sirt * 0.3), y = -120 + 390 * Math.pow(1 - t, 1.5) + sirt * 210 * Math.min(1, t * 3) * (1.1 - t);
    P.push(c * r + 45 * (1 - t), y, s * r + 1130); F.push((y + 70) / 330, a / TAU);
  }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(F, 2)); g.setIndex(I); g.computeVertexNormals();
  return (_koni = { g, hz: 0.04, koni: true });
}
// Uzak dağların manzarası: gerçek yükseklik verisinden önceden çizilmiş 360 derecelik şerit (-13..12 derece), tek çizim
export function buildUfuk(uni, tex) {
  const P = [], U = [], I = [], NA = 64, NR = 6;
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) { const u = i / NA, b = (u - 0.5) * TAU, e = (-13 + 25 * j / NR) * Math.PI / 180; P.push(-Math.sin(b) * Math.cos(e) * 1200, Math.sin(e) * 1200, Math.cos(b) * Math.cos(e) * 1200); U.push(u, j / NR); }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...uni, uT: { value: tex } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99998; }',
    fragmentShader: `uniform sampler2D uT; varying vec2 vU; void main(){ vec4 t = texture2D(uT, vU); gl_FragColor = vec4(t.rgb * 1.6, t.a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }` }));
  m.renderOrder = 3; m.frustumCulled = false; m.name = 'ufukDagi'; return m;
}

export function buildRanges(uni, seed, pus = [0.13, 0.4], kim = {}, yon = 0) { // pus: ufuk pusunun başlayıp bittiği yükseklik (tipide göğü de kaplar)
  const grp = new THREE.Group(), tail = '\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n';
  const turn = new THREE.Group(); turn.rotation.y = seed * 1.7; grp.add(turn);
  uni.uAmb ||= { value: 1 }; uni.uKaya ||= { value: new THREE.Vector3(...(kim.kaya || [1, 1, 1])) };
  (kim.ufuk ? [] : [...rangeGeos(), ...(kim.koni ? [koniGeo()] : [])]).forEach((r, li) => {
    const m = new THREE.Mesh(r.g, new THREE.ShaderMaterial({
      uniforms: { ...uni, uN: { value: noiseTex() }, uHaze: { value: r.hz } }, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 aH; varying vec3 vN; varying vec2 vH; void main(){ vN = mat3(modelMatrix) * normal; vH = aH; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uHz, uSunC, uSun, uKaya; uniform sampler2D uN; uniform float uHaze, uAmb; varying vec3 vN; varying vec2 vH;
        void main(){ vec3 n = normalize(vN); vec3 t = texture2D(uN, vec2(vH.y * 52.0, vH.x * 1.9)).rgb, t2 = texture2D(uN, vec2(vH.y * 15.0 + 0.3, vH.x * 1.1)).rgb, t3 = texture2D(uN, vec2(vH.y * 118.0 + vH.x * 2.3, vH.x * 8.5 - vH.y * 21.0)).rgb;
          n = normalize(n + vec3(t.g - 0.5, (t2.r - 0.5) * 0.4, t.r - 0.5) * 0.34 + (t3 - 0.5) * vec3(0.42, 0.2, 0.42));
          float snow = smoothstep(0.36, 0.52, n.y * 0.95 + vH.x * 0.2 + (t.g - 0.5) * 0.34 + (t2.g - 0.5) * 0.3 + (t3.r - 0.5) * 0.5);
          vec3 alb = mix(mix(vec3(0.2, 0.205, 0.22), vec3(0.36, 0.355, 0.36), t3.g) * uKaya, vec3(0.9, 0.93, 0.98), snow);
          float dl = max(dot(n, normalize(uSun)), 0.0);
          vec3 c = alb * (uSunC * dl * 1.05 + vec3(0.45, 0.51, 0.62) * uAmb * (0.62 + 0.38 * n.y));
          float h = uHaze + (1.0 - uHaze) * (1.0 - smoothstep(-0.12, 0.5, vH.x)) * 0.92;       // etekler sise gömülür
          gl_FragColor = vec4(mix(c, uHz, clamp(h, 0.0, 1.0)), 1.0);${tail} }`,
    }));
    m.renderOrder = 5 - li; m.frustumCulled = false; m.name = 'siradag'; if (r.koni) { m.rotation.y = yon; m.renderOrder = 5; grp.add(m); } else { m.scale.y = kim.sira || 1; turn.add(m); }
  });
  // fotoğraf gökyüzünün yer kısmı sıradağların arkasında pusa karışır
  const hz = new THREE.Mesh(new THREE.CylinderGeometry(1330, 1330, 1330 * pus[1] + 230, 48, 1, true).translate(0, (1330 * pus[1] - 170) / 2, 0), new THREE.ShaderMaterial({ uniforms: uni, side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: 'varying float vY; void main(){ vY = position.y / 1330.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: `uniform vec3 uHz; varying float vY; void main(){ gl_FragColor = vec4(uHz, 1.0 - smoothstep(${pus[0].toFixed(2)}, ${pus[1].toFixed(2)}, vY));${tail} }` }));
  hz.renderOrder = 2; hz.frustumCulled = false; hz.name = 'ufukPusu'; grp.add(hz);
  // sis denizi: ufkun altını tamamen kapatır (fotoğraf gökyüzünün yer kısmı görünmez), üstü bulut gibi dalgalı
  const P = [], E = [], I = [], NA = 72, el = [-1.5, -0.5, -0.12, -0.03, 0.02, 0.07, 0.12, 0.17];
  for (const e of el) for (let i = 0; i <= NA; i++) { const a = i / NA * TAU; P.push(Math.cos(a) * Math.cos(e) * 1060, Math.sin(e) * 1060, Math.sin(a) * Math.cos(e) * 1060); E.push(e, a / TAU); }
  for (let j = 0; j < el.length - 1; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('aE', new THREE.Float32BufferAttribute(E, 2)); fg.setIndex(I);
  const sea = new THREE.Mesh(fg, new THREE.ShaderMaterial({
    uniforms: { ...uni, uN: { value: noiseTex() }, uWind: firWind }, side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
    vertexShader: 'attribute vec2 aE; varying vec2 vE; void main(){ vE = aE; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uHz, uSunC; uniform sampler2D uN; uniform float uWind; varying vec2 vE;
      void main(){ float n = texture2D(uN, vec2(vE.y * 5.0 + uWind * 0.0011, vE.x * 1.3 + 0.2)).r, n2 = texture2D(uN, vec2(vE.y * 13.0 - uWind * 0.0017, vE.x * 3.1)).r;
        float top = ${kim.ufuk ? '-0.19' : '-0.022'} + (n - 0.42) * 0.15 + (n2 - 0.5) * 0.045, a = 1.0 - smoothstep(top - 0.035, top + 0.03, vE.x);
        a = max(a, (1.0 - smoothstep(${kim.ufuk ? '-0.2, -0.03' : '-0.04, 0.11'}, vE.x)) * 0.4);                                              // bulutun üstünde ince pus
        vec3 c = mix(uHz, uHz * 0.86 + uSunC * 0.17, smoothstep(top - 0.06, top + 0.01, vE.x));
        gl_FragColor = vec4(c, a);${tail} }`,
  }));
  sea.renderOrder = 6; sea.frustumCulled = false; sea.name = 'sisDenizi'; grp.add(sea);
  return grp;
}

// ---------------- orta plan dağları ----------------
let _peaks = null;
function peakGeos() {
  if (_peaks) return _peaks;
  const NA = 84, NR = 26;
  return (_peaks = [3.1, 17.7, 29.3].map((o) => {
    const P = [], I = [];
    for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
      const a = (i % NA) / NA * TAU, t = Math.pow(j / NR, 1.15), c = Math.cos(a), s = Math.sin(a);
      // birkaç ana sırt zirveden iner, aralarında kuloarlar; tepe hafif yana kaymış
      const wa = a + (vnoise(c * 2 + o, s * 2 + t * 2.4) - 0.5) * 0.9 * t, main = ridged(Math.cos(wa) * 1.6 + o, Math.sin(wa) * 1.6 + o, 4), fine = ridged(c * t * 7 + o * 2, s * t * 7 + o, 4);
      const y = 1 - 2.05 * Math.pow(t, 0.86) + (main - 0.45) * 0.95 * Math.min(1, t * 2.2) * (1.15 - t * 0.6) + (fine - 0.45) * 0.24 * Math.min(1, t * 5);
      P.push(c * t * 1.55 + 0.12 * (1 - t), y, s * t * 1.55);
    }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const n = g.attributes.normal; for (let j = 0; j <= NR; j++) { const a = j * (NA + 1), b = a + NA; for (const f of ['X', 'Y', 'Z']) { const m = j ? (n['get' + f](a) + n['get' + f](b)) / 2 : f === 'Y' ? 1 : 0; n['set' + f](a, m); n['set' + f](b, m); } }
    return g;
  }));
}
function peakMaterial(A, uni) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.cliffMap = { value: A.cliffDiff }; sh.uniforms.uN = { value: noiseTex() }; sh.uniforms.uHz = uni.uHz; sh.uniforms.uKaya = uni.uKaya; sh.uniforms.uAmb = uni.uAmb;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw; varying vec3 vPn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vec4 pw = instanceMatrix * vec4(transformed, 1.0); vPw = (modelMatrix * pw).xyz; { mat3 im = mat3(instanceMatrix); vec3 tn = normal / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])); vPn = normalize(im * tn); }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw; varying vec3 vPn; uniform sampler2D cliffMap; uniform sampler2D uN; uniform vec3 uHz, uKaya; uniform float uAmb;')
      .replace('#include <map_fragment>', `
        vec3 nP = normalize(vPn); vec3 nz1 = texture2D(uN, vPw.xz * 0.0016).rgb, nz2 = texture2D(uN, (vPw.xz + vPw.y * vec2(0.7, 0.4)) * 0.0075).rgb;
        vec2 cu = (abs(nP.x) > abs(nP.z) ? vPw.zy : vPw.xy) + (nz1.rg - 0.5) * 46.0;       // eğri büğrü katman: doku tekrarı görünmez
        vec3 rk = texture2D(cliffMap, cu * 0.0062).rgb * (0.55 + 0.9 * texture2D(cliffMap, cu * 0.023 + 0.37).g) * (0.8 + 0.5 * nz1.r);
        float sn = smoothstep(0.0, 0.18, nP.y - 0.5 + (nz2.g - 0.5) * 0.4 + (nz1.r - 0.5) * 0.22 - (rk.g - 0.35) * 0.3);
        diffuseColor.rgb = mix(rk * uKaya * 1.15, vec3(0.9, 0.935, 0.985), sn) * uAmb;`)
      .replace('#include <fog_fragment>', `
        { float fd = vFogDepth * fogDensity * 0.55; gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-fd * fd)); }
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHz, 0.96 * (1.0 - smoothstep(-120.0, 25.0, vPw.y - cameraPosition.y)));  // etekler vadi sisinde kaybolur`);
  };
  mat.customProgramCacheKey = () => 'ortaDag';
  return mat;
}
// spots: [{x, z, top, w}] ; top: zirve kotu
export function buildPeaks(g, track, A, uni, kim = {}) {
  const S = track.samples, N = track.N, rnd = (() => { let s = track.map.id.length * 733 + N; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; })(), L = [];
  const clear = (x, z, r) => { for (let t = 0; t < N; t += 6) if ((S[t].x - x) ** 2 + (S[t].z - z) ** 2 < r * r) return false; return true; };
  for (let k = 0; k < 22; k++) { // pistin iki yanında, vadi duvarlarının arkasında
    const s = S[Math.floor((k + 0.5) / 22 * N)], sd = k % 2 ? 1 : -1, lat = sd * (560 + rnd() * 330), x = s.x + s.nx * lat, z = s.z + s.nz * lat;
    if (kim.bosYan && sd === kim.bosYan) continue; // açık yan: vadi ve sis denizi görünür
    if (kim.dag < 1 && vnoise(k * 5.3, 2.7) > kim.dag) continue;
    if (clear(x, z, 480)) L.push({ x, z, top: -s.d * track.slope + (210 + rnd() * 190) * (kim.dagBoy || 1), w: 230 + rnd() * 120 });
  }
  for (const [e, dir] of [[S[N - 1], 1], [S[0], -1]]) if (!kim.koni) { // vadinin iki ucu: ortası açık, yanlara doğru yükselen zirveler
    const a0 = Math.atan2(e.tx * dir, e.tz * dir), y = -e.d * track.slope;
    for (const [da, d, h] of [[-0.98, 620, 230], [-0.62, 800, 200], [-0.3, 940, 205], [0.04, 1010, 140], [0.34, 900, 225], [0.66, 760, 215], [1.0, 640, 260]]) { const a = a0 + da + (rnd() - 0.5) * 0.12, x = e.x + Math.sin(a) * d, z = e.z + Math.cos(a) * d; if (clear(x, z, 430)) L.push({ x, z, top: y + h * (kim.dagBoy || 1) * (0.8 + rnd() * 0.45) - (dir < 0 ? -40 : 0), w: 260 + rnd() * 130 }); }
  }
  const mat = peakMaterial(A, uni);
  peakGeos().forEach((geo, gi) => {
    const list = L.filter((_, k) => k % 3 === gi); if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, k) => { const hgt = p.w * (0.74 + rnd() * 0.3); q.setFromAxisAngle(UP, rnd() * TAU); im.setMatrixAt(k, m4.compose(V.set(p.x, p.top - hgt, p.z), q, new THREE.Vector3(p.w, hgt, p.w))); });
    im.name = 'ortaDag'; im.computeBoundingSphere(); g.add(im);
  });
  return L;
}

// ---------------- alçak bulutlar ----------------
export function buildClouds(g, track, peaks, uni, moving) {
  const n = Math.min(peaks.length, moving ? 16 : 9); if (!n) return;
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const O = [], D = [], S = track.samples;
  for (let k = 0; k < n; k++) {
    const p = peaks[Math.floor(k * peaks.length / n)]; let b = S[0], m = 1e18; for (const s of S) { const d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2; if (d < m) { m = d; b = s; } }
    const f = 1 - p.w * 0.95 / Math.sqrt(m), h = vnoise(k * 3.7, 2);
    O.push(b.x + (p.x - b.x) * f, p.top - p.w * (0.55 + h * 0.35), b.z + (p.z - b.z) * f); D.push(230 + h * 170, 46 + h * 34, vnoise(k * 1.3, 8), 0.5 + 0.35 * vnoise(k * 2.1, 4));
  }
  geo.setAttribute('aO', new THREE.InstancedBufferAttribute(new Float32Array(O), 3)); geo.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(D), 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...uni, uN: { value: noiseTex() }, uWind: firWind, uMove: { value: moving ? 1 : 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `attribute vec3 aO; attribute vec4 aD; uniform float uWind, uMove; varying vec2 vU; varying vec2 vS; varying float vA;
      void main(){ vec3 c = aO; c.xz += vec2(${WIND.x}, ${WIND.y}) * sin(uWind * 0.02 * uMove + aD.z * 6.28) * 70.0; vec3 d = c - cameraPosition; vec2 r = normalize(vec2(d.z, -d.x));
        vec3 w = c + vec3(r.x, 0.0, r.y) * position.x * -aD.x + vec3(0.0, position.y * aD.y, 0.0); vU = position.xy + 0.5; vS = vec2(aD.z * 7.0, aD.z * 3.0);
        vA = aD.w * smoothstep(90.0, 260.0, length(d)); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `uniform vec3 uHz, uSunC; uniform sampler2D uN; uniform float uWind, uMove; varying vec2 vU; varying vec2 vS; varying float vA;
      void main(){ vec2 e = vU * 2.0 - 1.0; float b = max(0.0, 1.0 - e.x * e.x * e.x * e.x) * max(0.0, 1.0 - e.y * e.y); vec2 u = vU * vec2(0.55, 0.2) + vS;
        float n = texture2D(uN, u + vec2(uWind * 0.0016 * uMove, 0.0)).r * 0.65 + texture2D(uN, u * 2.7 - vec2(uWind * 0.0011 * uMove, 0.0)).r * 0.35;
        float a = smoothstep(0.34, 0.85, n * 0.85 + b * 0.62 - 0.32) * smoothstep(0.0, 0.35, b) * vA; if (a < 0.01) discard;
        gl_FragColor = vec4(mix(uHz * 0.93, uHz * 0.8 + uSunC * 0.26, clamp(vU.y * 0.9 + (n - 0.5) * 0.8, 0.0, 1.0)), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 7; m.name = 'alcakBulut'; g.add(m);
}

// ---------------- sırtlardan savrulan kar ----------------
export function buildSpindrift(g, track, hAt, uni, storm) {
  const G = track.grid, C = [], W = G.nx, step = 3;
  for (let j = 6; j < G.nz - 6; j += step) for (let i = 6; i < W - 6; i += step) {
    const k = j * W + i, l = G.LAT[k]; if (l < track.half + 32 || l > track.half + 135) continue;
    const y = G.H[k], a = (G.H[k - 5] + G.H[k + 5]) / 2, b = (G.H[k - 5 * W] + G.H[k + 5 * W]) / 2, e = Math.max(y - a, y - b); if (e > 5) C.push([e, G.minX + i * G.C, G.minZ + j * G.C]);
  }
  C.sort((a, b) => b[0] - a[0]); const L = []; for (const c of C) { if (L.length >= (storm ? 40 : 26)) break; if (L.every((o) => (o[1] - c[1]) ** 2 + (o[2] - c[2]) ** 2 > 75 * 75)) L.push(c); }
  if (!L.length) return;
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 8, 2).translate(0.5, 0, 0)); geo.instanceCount = L.length;
  geo.setAttribute('aO', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap(([e, x, z]) => [x, hAt(x, z) + 1.5, z])), 3));
  geo.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((_, k) => [42 + 38 * vnoise(k * 1.7, 3), 11 + 9 * vnoise(k * 2.3, 6), vnoise(k * 3.1, 9)])), 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...uni, uN: { value: noiseTex() }, uWind: firWind, uK: { value: storm ? 1.5 : 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `attribute vec3 aO, aD; uniform float uWind; varying vec2 vU; varying float vA, vS;
      void main(){ vec3 p = position; float s = p.x, w = aD.y * (0.25 + 0.95 * s), gust = 0.75 + 0.25 * sin(uWind * 0.6 + aD.z * 9.0); vec3 c = aO + vec3(${WIND.x}, 0.0, ${WIND.y}) * s * aD.x;
        c.y += p.y * w + s * (1.0 - s) * 9.0 - s * s * 7.0 + sin(uWind * 1.1 + s * 5.0 + aD.z * 6.0) * s * 1.6; vU = uv; vS = aD.z; float d = length(c - cameraPosition);
        vA = gust * smoothstep(12.0, 45.0, d) * (1.0 - smoothstep(330.0, 520.0, d)); gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.0); }`,
    fragmentShader: `uniform vec3 uHz, uSunC; uniform sampler2D uN; uniform float uWind, uK; varying vec2 vU; varying float vA, vS;
      void main(){ float t = uWind * 0.32; float n = texture2D(uN, vec2(vU.x * 0.7 - t, vU.y * 0.28 + vS)).b, f = texture2D(uN, vec2(vU.x * 1.9 - t * 1.7, vU.y * 0.8 + vS * 2.0)).g;
        float e = 1.0 - abs(vU.y * 2.0 - 1.0), a = smoothstep(0.32, 0.95, n * 0.75 + f * 0.35) * smoothstep(0.0, 0.6, e) * smoothstep(0.0, 0.06, vU.x) * pow(1.0 - vU.x, 1.35) * vA * 0.62 * uK; if (a < 0.008) discard;
        gl_FragColor = vec4(mix(uHz, vec3(1.0), 0.55) * 0.9 + uSunC * 0.1, min(a, 0.8));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 7; m.name = 'savrulanKar'; g.add(m);
}

// fırtına haritası: piste yapışık, rüzgârla akan kar perdeleri (yer tipisi)
// kürsü: perde yerden 22 cm yukarıda aktığı için basamakların ön yüzünü kesiyordu; kürsü dururken çevresinde açılır (x, z, açık mı)
export const kursuYeri = { value: new THREE.Vector3() };
export function buildGroundDrift(g, track, hAt) {
  const S = track.samples, N = track.N, w = track.half + 7, NX = 8, mat = new THREE.ShaderMaterial({
    uniforms: { uN: { value: noiseTex() }, uWind: firWind, uKur: kursuYeri }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    vertexShader: 'varying vec3 vP; varying float vD, vE; attribute float aE; void main(){ vP = position; vE = aE; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform sampler2D uN; uniform float uWind; uniform vec3 uKur; varying vec3 vP; varying float vD, vE;
      void main(){ vec2 a = vec2(${WIND.x}, ${WIND.y}), p = vec2(dot(vP.xz, a), dot(vP.xz, vec2(-a.y, a.x))); vec2 u = vec2(p.x * 0.011 - uWind * 0.17, p.y * 0.05 + sin(p.x * 0.05 + uWind * 0.7) * 0.03);
        float n = texture2D(uN, u).b * 0.65 + texture2D(uN, u * vec2(2.3, 1.7) + 0.4).b * 0.35, k = smoothstep(0.5, 0.82, n) * vE * smoothstep(3.0, 14.0, vD) * (1.0 - smoothstep(75.0, 130.0, vD)) * 0.6 * mix(1.0, smoothstep(3.0, 7.0, distance(vP.xz, uKur.xy)), uKur.z); if (k < 0.01) discard;
        gl_FragColor = vec4(0.96, 0.975, 1.0, k);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  for (let o = 0; o < N - 1; o += 50) {
    const P = [], E = [], I = [], n = Math.min(50, N - 1 - o);
    for (let i = 0; i <= n; i++) { const s = S[o + i]; for (let k = 0; k <= NX; k++) { const u = k / NX, l = (u * 2 - 1) * w, x = s.x + s.nx * l, z = s.z + s.nz * l; P.push(x, hAt(x, z) + 0.22, z); E.push(Math.min(1, Math.min(u, 1 - u) * 6)); } }
    for (let i = 0; i < n; i++) for (let k = 0; k < NX; k++) { const a = i * (NX + 1) + k, b = a + NX + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aE', new THREE.Float32BufferAttribute(E, 1)); geo.setIndex(I);
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 4; m.name = 'yerTipisi'; mat.side = THREE.DoubleSide; mat.forceSinglePass = true; g.add(m);
  }
}

// ---------------- büyük ölçekli güneş ve gölge ----------------
// Vadinin hangi yamacı güneşte, hangisi gölgede: arazi köşelerinden güneşe doğru bakılır (harita açılırken bir kez).
export function bakeSun(track, Y, sunDir, out) {
  const G = track.grid, { nx, nz, C } = G, el = Math.max(0.4, sunDir.y), h = Math.hypot(sunDir.x, sunDir.z) || 1, dx = sunDir.x / h, dz = sunDir.z / h, tan = el / Math.sqrt(1 - el * el), T = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, y0 = Y[k * 3 + 1] + 1.5; let v = 1;
    for (let t = 14; t < 330; t *= 1.24) {
      const a = Math.round(i + dx * t / C), b = Math.round(j + dz * t / C); if (a < 0 || b < 0 || a >= nx || b >= nz) break;
      const c = (y0 + t * tan - Y[(b * nx + a) * 3 + 1]) / (3 + t * 0.09); if (c < v) { v = c; if (v <= -0.3) break; }
    }
    T[k] = Math.max(0, Math.min(1, (v + 0.3) / 1.3));
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { // yumuşak geçiş; pistin kendisi fazla kararmaz
    const k = j * nx + i, a = T[k] * 2 + T[j * nx + Math.max(0, i - 1)] + T[j * nx + Math.min(nx - 1, i + 1)] + T[Math.max(0, j - 1) * nx + i] + T[Math.min(nz - 1, j + 1) * nx + i], on = 1 - Math.min(1, Math.max(0, (G.LAT[k] - track.half - 2) / 16)), v = a / 6;
    out[k] = Math.round(255 * (0.36 + 0.64 * v + (1 - v) * 0.36 * on));
  }
  return out;
}

// ---------------- güneş huzmesi ----------------
export function buildSunRays(sunDir) {
  const c = document.createElement('canvas'), S = 512; c.width = c.height = S; const x = c.getContext('2d'), im = x.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = (i + 0.5) / S * 2 - 1, v = (j + 0.5) / S * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u), cx = Math.cos(a), cy = Math.sin(a);
    const ray = 0.5 * vnoise(cx * 5 + 20, cy * 5 + 20) + 0.32 * vnoise(cx * 13 + 50, cy * 13 + 50) + 0.18 * vnoise(cx * 31 + 90, cy * 31 + 90), fall = Math.max(0, 1 - r);
    const g = Math.pow(fall, 2.2) * (0.22 + 1.25 * Math.pow(Math.max(0, ray - 0.3) / 0.5, 2.2)) * 0.6 + Math.exp(-r * r * 70) * 0.75 + Math.exp(-r * r * 900), k = (j * S + i) * 4;
    im.data[k] = im.data[k + 1] = im.data[k + 2] = Math.min(255, g * 255 * Math.min(1, fall * 6)); im.data[k + 3] = 255;
  }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: t, blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, opacity: 0 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500), mat); m.renderOrder = 20; m.frustumCulled = false; m.visible = false; m.name = 'huzme';
  const dir = new THREE.Vector3(); let vis = 0;
  return { mesh: m, strength: 0, color: mat.color, step(dt, camera, hAt, roof = 0) { // roof: kamera çatı altındaysa güneş görünmez
    camera.getWorldDirection(dir); const p = camera.position, face = Math.max(0, (dir.dot(sunDir) - 0.35) / 0.65);
    let open = 1; if (face > 0) for (let d = 8; d < 420; d *= 1.35) if (hAt(p.x + sunDir.x * d, p.z + sunDir.z * d) > p.y + sunDir.y * d) { open = 0.12; break; } // güneş yamacın arkasında
    vis += (open * (1 - roof) - vis) * Math.min(1, dt * 3); const o = this.strength * vis * face * face; m.visible = o > 0.01; if (!m.visible) return;
    mat.opacity = o; m.position.copy(p).addScaledVector(sunDir, 900); m.quaternion.copy(camera.quaternion);
  } };
}

// ---------------- kar yağışı ----------------
// Yumuşak iri taneler; kutu kamerayla sarılır, hareketin tamamı gölgelendiricide (işlemciye yük yok)
export function buildSnowfall(n, storm) {
  const P = new Float32Array(n * 3), S = new Float32Array(n * 2); for (let i = 0; i < n; i++) { P[i * 3] = Math.random() * 64; P[i * 3 + 1] = Math.random() * 30; P[i * 3 + 2] = Math.random() * 64; S[i * 2] = Math.random(); S[i * 2 + 1] = Math.random(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(S, 2));
  const uni = { uTime: { value: 0 }, uScale: { value: 400 }, uOff: { value: new THREE.Vector3() }, uK: { value: storm ? 1 : 0 }, uIn: { value: 0 } }; // uIn: kamera kapalı başlangıcın içinde
  const mat = new THREE.ShaderMaterial({ uniforms: uni, transparent: true, depthWrite: false,
    vertexShader: `attribute vec2 aS; uniform float uTime, uScale, uK, uIn; uniform vec3 uOff; varying float vA, vR;
      void main(){ float big = aS.x * aS.x, sw = 0.55 + aS.y * 0.8; vec3 B = vec3(64.0, 30.0, 64.0);
        vec3 p = position + uOff * vec3(0.7 + aS.y * 0.6, 0.6 + big * 0.9, 0.7 + aS.y * 0.6) + vec3(sin(uTime * sw + aS.x * 40.0), 0.0, cos(uTime * sw * 0.9 + aS.y * 40.0)) * 0.5;
        vec3 c = cameraPosition - vec3(32.0, 13.0, 32.0); p = mod(p - c, B) + c; vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z;
        float sz = mix(0.036, 0.13, big) * (1.0 + 0.3 * uK); gl_PointSize = clamp(sz * uScale / max(0.35, d), 1.6, 44.0); vR = smoothstep(4.0, 18.0, gl_PointSize);
        vA = smoothstep(0.5, 2.2, d) * (1.0 - smoothstep(20.0, 32.0, d)) * mix(0.75, 1.0, aS.y) * mix(1.0, 0.66, vR) * mix(1.0, smoothstep(6.6, 8.2, d), uIn); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA, vR; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(mix(0.15, 0.0, vR), 1.0, r)); a *= mix(1.0, a, vR) * vA; if (a < 0.012) discard; gl_FragColor = vec4(1.0, 1.0, 1.0, a);
      #include <colorspace_fragment>
    }` });
  const m = new THREE.Points(geo, mat); m.frustumCulled = false; m.renderOrder = 8; m.name = 'karYagisi';
  m.userData.uni = uni;
  m.userData.step = (dt, t, scale) => { // esinti yavaşça değişir; tipide sert ve yatay
    const g = storm ? 1 + 0.35 * Math.sin(t * 0.7) + 0.2 * Math.sin(t * 1.9) : 1, w = storm ? 15 * g : 1.5 + Math.sin(t * 0.13) * 1.1; uni.uTime.value = t; uni.uScale.value = scale;
    uni.uOff.value.x += WIND.x * w * dt; uni.uOff.value.z += WIND.y * w * dt; uni.uOff.value.y -= (storm ? 2.6 : 1.25) * dt;
  };
  return m;
}
