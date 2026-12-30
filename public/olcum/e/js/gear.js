// Pist donanımı (Orta/Yüksek): kardan rampalar, file çit ve güvenlik ağı, kara işlenmiş boya,
// viraj levhaları, bayraklar, altınlar ve güç kutuları. Düşük seviye world.js'teki sade hâli kullanır.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { vnoise } from './tracks.js';
import { firWind } from './fir.js';
import { uFilm, yeni } from './features.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);

export function canvas(w, h, draw, srgb = true, repeat = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// parçaları köşe rengiyle birleştirir: [geometri, renk, sallanma?]
export function paintedMerge(list) {
  return mergeGeometries(list.map(([geo, col, sway]) => {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(col), C = new Float32Array(n * 3), W = new Float32Array(n);
    for (let i = 0; i < n; i++) { C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; W[i] = sway ? sway(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : 0; }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal);
    o.setAttribute('color', new THREE.BufferAttribute(C, 3)); o.setAttribute('aW', new THREE.BufferAttribute(W, 1));
    return o;
  }));
}

// kumaş: aW ağırlığı kadar rüzgârda dalgalanır (köşe gölgelendiricisinde, yükü yok denecek kadar az)
export function clothMaterial(mat, amp = 0.16, freq = 5, along = 'x') { // along: kumaşın direkten uzaklaştığı eksen
  const out = along === 'x' ? 'z' : 'x', f = freq.toFixed(1);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = firWind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aW; uniform float uWind;
        float clothP(vec3 p){ float ph = p.${along} * 3.6 + p.y * 1.3;
          #ifdef USE_INSTANCING
            ph += instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
          #endif
          return ph; }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        objectNormal.${along} += cos(uWind * ${f} - clothP(position)) * 0.7 * min(1.0, aW); objectNormal = normalize(objectNormal);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float ph = clothP(position); transformed.${out} += aW * ${amp.toFixed(3)} * (sin(uWind * ${f} - ph) + 0.45 * sin(uWind * ${(freq * 1.9).toFixed(1)} - ph * 1.7)); }`);
  };
  mat.customProgramCacheKey = () => `kumas${amp}_${freq}_${along}`;
  return mat;
}

// dokular sonradan yüklenirse giydir
function whenReady(A, mat, set) {
  const f = () => { if (!A.snowDiff) return; set(mat); mat.needsUpdate = true; };
  if (A.snowDiff) f(); else if (A.promise) A.promise.then(f);
}

// ---------------- kara işlenmiş boya ----------------
// Boya karın dokusunu ve ışığını alır, kenarı püskürtülmüş gibi düzensizdir. aE: kenarda 0, içte 1.
class Paint {
  constructor(hAt) { this.h = hAt; this.P = []; this.E = []; this.C = []; this.I = []; this.U = []; }
  v(x, y, z, e, c) { this.P.push(x, y, z); this.U.push(x / 6, z / 6); this.E.push(e); this.C.push(c.r, c.g, c.b); return this.P.length / 3 - 1; }
  // rows: her satırda soldan sağa noktalar [x,y,z,kenar]
  band(rows, c) {
    let prev = null;
    for (const r of rows) {
      const ids = r.map((p) => this.v(p[0], p[1], p[2], p[3], c));
      if (prev) for (let j = 0; j < ids.length - 1; j++) this.I.push(prev[j], ids[j], prev[j + 1], prev[j + 1], ids[j], ids[j + 1]);
      prev = ids;
    }
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('aE', new THREE.Float32BufferAttribute(this.E, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    // bütün üçgenler yukarı baksın
    const P = this.P, I = this.I;
    for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; if ((P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]) < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
    g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = -1; m.name = 'boya';
    return m;
  }
}

export function paintMaterial(A) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  whenReady(A, mat, (m) => { m.map = A.snowDiff; m.normalMap = A.snowNor; });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFilm = uFilm;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aE; varying float vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = aE;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vE; uniform float uFilm;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef USE_MAP
          // boya karın girintilerine daha çok işler; kenarda taneli biter
          float g1 = texture2D(normalMap, vMapUv * 2.3).x - 0.5, g2 = texture2D(normalMap, vMapUv * 0.37 + 0.2).y - 0.5;
          float eX = vE + g1 * 0.55 + g2 * 0.35;
          diffuseColor.a = smoothstep(0.12, 0.42, eX) * clamp(0.9 + g1 * 0.5 + g2 * 0.4, 0.0, 1.0);
          diffuseColor.rgb *= 1.0 + g1 * 0.7;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.42, 0.46), uFilm); diffuseColor.a *= 1.0 - uFilm * (0.1 + 0.5 * clamp(0.45 - g2 * 1.6 - g1, 0.0, 1.0)); // püskürtülmüş kar boyası: koyu, yer yer seyrek
        #endif`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * (0.3 - uFilm * 0.24);'); // gölgede de okunur kalsın
  };
  mat.customProgramCacheKey = () => 'karBoya';
  return mat;
}

const BLUE = new THREE.Color(0x2f7cf0), ORANGE = new THREE.Color(0xff5a10);

// çitin piste bakan yanında yığılan kar: [pist kenarından uzaklık, en çok yükseklik (m), ton]. Kar yığını ve üstündeki mavi boya aynı sayıları kullanır
export const CIT_KARI = [[-2.6, -0.03, 0.9], [-1.7, 0.07, 0.86], [-1.1, 0.2, 1.02], [-0.6, 0.27, 1.04], [-0.1, 0.27, 0.98], [0.4, 0.38, 0.9]];
export function citKari(i, side, j) {
  const [, y] = CIT_KARI[j]; // boyunca yer yer kabarır, yer yer neredeyse kaybolur; üstü topak topak
  return y <= 0 ? y : y * (0.3 + 0.95 * vnoise(i * 0.31, side * 5.9)) * (0.72 + 0.56 * vnoise(i * 1.3 + j * 7.7, side * 3.3 + j * 2.1));
}

// pist kenar çizgileri + yön okları
export function buildPaint(track, hAt, mat, yigin = false) {
  const { samples, N, half } = track, out = [];
  for (const side of [-1, 1]) {
    const pt = new Paint(hAt), rows = [];
    let lx = null, lz = null;
    for (let i = 0; i < N; i++) {
      const s = samples[i], cx = s.x + s.nx * side * (half - 0.25), cz = s.z + s.nz * side * (half - 0.25);
      if (lx !== null && (cx - lx) * s.tx + (cz - lz) * s.tz < 0.5) continue;
      lx = cx; lz = cz;
      if (yigin) { // yığının köşeleriyle aynı yerde: boya kabarık karın üstüne püskürtülmüş gibi durur
        rows.push([1, 2, 3].map((j) => { const o = side * CIT_KARI[j][0], x = s.x + s.nx * (side * half + o), z = s.z + s.nz * (side * half + o); return [x, hAt(x, z) + citKari(i, side, j) + 0.06, z, j === 2 ? 1 : 0]; }));
      } else rows.push([-0.52, -0.2, 0.2, 0.52].map((o, j) => { const x = cx + s.nx * o, z = cz + s.nz * o; return [x, hAt(x, z) + 0.17, z, j === 0 || j === 3 ? 0 : 1]; }));
    }
    pt.band(rows, BLUE); out.push(pt.mesh(mat));
  }
  // oklar: iki kollu, yüzeye oturur; 40'lık öbekler (görüş dışı öbek çizilmez)
  const spots = [];
  const onRamp = (s) => track.rampAt && [-3, 0, 3].some((l) => [-1, 1.5, 4].some((f) => track.rampAt(s.x + s.nx * l + s.tx * f, s.z + s.nz * l + s.tz * f) > 0.02)); // rampanın kendi okları var
  for (let d = track.startD + 14; d < track.finishD - 6; d += 18) { const s = samples[Math.min(N - 1, Math.round(d / 2))]; if (!onRamp(s)) spots.push(s); }
  for (let o = 0; o < spots.length; o += 40) {
    const pt = new Paint(hAt);
    for (const s of spots.slice(o, o + 40)) for (const sd of [-1, 1]) {
      const rows = [];
      for (let k = 0; k <= 4; k++) { // uçtan kola
        const a = k / 4, lat = sd * (a * 1.7 - 0.02), mid = 2.5 * (1 - a) + 0.1; // dar ve ileri uzun: yatık bakışta geniş şerit değil, ok gibi görünür
        rows.push([-0.62, -0.34, 0.34, 0.62].map((w, j) => { const f = mid + w * (1 - a * 0.25), x = s.x + s.nx * lat + s.tx * f, z = s.z + s.nz * lat + s.tz * f; return [x, hAt(x, z) + 0.17, z, j === 0 || j === 3 ? 0 : k === 4 ? 0.1 : 0.55]; }));
      }
      pt.band(rows, BLUE);
    }
    out.push(pt.mesh(mat));
  }
  return out;
}

// ---------------- kar rampası ----------------
export function buildRampSet(g, track, A, base, paintMat, flags) {
  const ramps = track.ramps || [];
  if (!ramps.length) return;
  const topMat = new THREE.MeshStandardMaterial({ color: 0xf6f9ff, roughness: 0.88, metalness: 0 });
  whenReady(A, topMat, (m) => { m.map = A.snowDiff; m.normalMap = A.snowNor; });
  // vR: x enine (m), y boyuna (m), z dudağa oran, w yarı genişlik (kar omuzlarında -1: desen yok)
  topMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR; attribute float aSun; varying vec4 vR; varying float vSun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = aR; vSun = aSun;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vR; varying float vSun;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      float rRib = 0.0, rWorn = 0.0, rIz = 0.0, rEgim = 0.0; // kadife, aşınma, kayak izi ve izin kenar eğimi
      if (vR.w > 0.0) {
        float n1 = 0.0, n2 = 0.0;
        #ifdef USE_NORMALMAP
          n1 = texture2D(normalMap, vNormalMapUv * 0.9).x - 0.5; n2 = texture2D(normalMap, vNormalMapUv * 3.1).y - 0.5;
        #endif
        if (vR.y < 0.75 + n1 * 2.6 + n2 * 1.4) discard;                              // rampa piste düzensiz bir kenarla karışır
        float px = fwidth(vR.x);
        rRib = 1.0 - clamp(px * 7.5, 0.0, 1.0);
        rWorn = exp(-vR.x * vR.x / 3.4) * smoothstep(0.5, 4.0, vR.y) * clamp(0.75 + n1 * 1.6, 0.0, 1.0); // en çok geçilen orta şerit
        for (int k = 0; k < 6; k++) {                                                // önceki kayakçıların çift oluklu izleri dudağa doğru toplanır
          float f = float(k), c = (f - 2.5) * 0.92 * (1.0 - 0.5 * vR.z) + sin(vR.y * (0.3 + 0.06 * f) + f * 2.4 + vR.w) * 0.42;
          float d = abs(vR.x - c) - 0.14, a = abs(d), sd = d * (vR.x > c ? 1.0 : -1.0) > 0.0 ? 1.0 : -1.0;
          float w = 0.045 + 0.012 * n2, g = (1.0 - smoothstep(w, w + 0.03 + px, a)) * (0.65 + 0.35 * fract(f * 0.618)) * clamp(1.0 - px * 9.0, 0.25, 1.0);
          rIz = max(rIz, g); rEgim += sd * smoothstep(0.01, w, a) * (1.0 - smoothstep(w, w + 0.05, a));
        }
        diffuseColor.rgb *= 1.0 - 0.1 * mix(0.5, 0.5 + 0.5 * cos(vR.x * 31.416), rRib) * (1.0 - 0.8 * rWorn) - 0.05 * rWorn;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.7, 0.79, 0.92), rIz);
        diffuseColor.rgb *= mix(vec3(0.888, 0.998, 1.05), vec3(1.0), smoothstep(0.05, 0.6, vR.z)); // dipte pistin mavimsi tonuyla başlar
        diffuseColor.rgb *= 1.0 - 0.12 * smoothstep(0.5, 1.0, vR.z);                  // dudağa doğru hafif koyulur: kalkış yeri belli olsun
      } else diffuseColor.rgb *= vec3(0.92, 0.985, 1.03) * mix(vec3(1.0), vec3(0.8, 0.88, 0.97), vR.x);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #ifdef USE_NORMALMAP
      if (vR.w > 0.0) {
        vec3 fN = texture2D(normalMap, vNormalMapUv * 4.3 + 0.17).xyz * 2.0 - 1.0;
        normal = normalize(normal + tbn * vec3(fN.xy * 0.45, 0.0) * smoothstep(18.0, 4.0, length(vViewPosition)));
        vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), r1 = cross(dpy, normal), r2 = cross(normal, dpx);
        vec3 gW = (dFdx(vR.x) * r1 + dFdy(vR.x) * r2) * sign(dot(dpx, r1)); float gl = length(gW);
        if (gl > 1e-6) normal = normalize(normal + gW / gl * (sin(vR.x * 31.416) * 0.34 * rRib * (1.0 - 0.8 * rWorn) - rEgim * 0.55 * rRib));
      }
      #endif`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vSun; reflectedLight.directSpecular *= vSun;');
  };
  topMat.customProgramCacheKey = () => 'rampaUst2';
  // yanlar: kürekle kesilmiş, katman katman sıkışmış kar
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  whenReady(A, wallMat, (m) => { m.map = A.snowDiff; m.normalMap = A.snowNor; });
  wallMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aR; attribute float aSun; varying vec2 vR; varying float vSun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = aR; vSun = aSun;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vR; varying float vSun;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vSun; reflectedLight.directSpecular *= vSun;').replace('#include <map_fragment>', `#include <map_fragment>
      { // vR: x çevre boyunca, y yerden yükseklik (m)
        float n1 = 0.0;
        #ifdef USE_MAP
          n1 = texture2D(normalMap, vMapUv * 0.45).x - 0.5;
        #endif
        float ly = vR.y * 2.4 + n1 * 1.2, lf = abs(fract(ly) - 0.5) * 2.0;
        float layer = smoothstep(0.86, 1.0, lf);                                   // buzlu ince katman çizgisi
        float tone = fract(sin(floor(ly + 0.5) * 12.9) * 43.7);
        float row = floor(vR.y / 0.62), sx = vR.x / 0.5 + row * 0.47 + n1 * 0.5;
        float sc = fract(sx), fadeR = 1.0 - clamp(fwidth(sx) * 1.6, 0.0, 1.0);      // kürek yüzleri
        diffuseColor.rgb *= 1.0 - 0.2 * layer - 0.1 * tone;
        diffuseColor.rgb *= 1.0 + fadeR * ((sc - 0.5) * 0.24 - 0.2 * smoothstep(0.93, 1.0, sc));
      }`);
  };
  wallMat.customProgramCacheKey = () => 'rampaYan';

  const T = { p: [], u: [], r: [], i: [] }, W = { p: [], u: [], r: [], c: [], i: [] }, paint = new Paint(base), feather = [], P2 = yeni('duvar');
  const cTop = new THREE.Color(0xdbe7f7), cLow = new THREE.Color(0x9dbbe2), cc = new THREE.Color();
  for (const rp of ramps) {
    const NU = 20, NV = 6, hw = rp.w / 2, H = (u) => rp.H * Math.pow(Math.max(0, u) / rp.len, 1.7);
    const at = (u, w) => [rp.x0 + rp.dx * u + rp.dz * w, rp.z0 + rp.dz * u - rp.dx * w];
    const P = (u, w, dy = 0.02) => { const [x, z] = at(u, w); return [x, base(x, z) + H(u) + dy, z]; };
    // üst yüzey: fizikle birebir aynı
    const o = T.p.length / 3;
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const u = rp.len * i / NU, w = rp.w * (j / NV - 0.5); T.p.push(...P(u, w)); T.u.push(w / 6, u / 6); T.r.push(w, u, u / rp.len, hw); }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = o + i * (NV + 1) + j, b = a + NV + 1; T.i.push(a, b, a + 1, a + 1, b, b + 1); }
    // kar omuzları: ratrağın iki yana ittiği, elle düzeltilmiş kar sırtı (kayılan yüzeyin dışında)
    if (P2) for (const s of [-1, 1]) { // makineyle yığılıp düzeltilmiş geniş kar eteği: rampanın kenarından piste yumuşakça iner
      const NS = 56, M = 10, b0 = T.p.length / 3, z0 = rp.z0 * 0.7 + s * 9, yum = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      for (let i = 0; i <= NS; i++) {
        const u = 0.2 + (rp.len - 0.2) * i / NS, h = H(u), ac = Math.min(1, u / 3), en = 0.45 + 0.8 * h + (vnoise(u * 0.7 + rp.x0, z0) - 0.4) * 0.5 * ac;
        for (let j = 0; j < M; j++) {
          const t = j / (M - 1), o = -0.12 + t * (en + 0.12), sirt = 0.17 * ac * (0.6 + 0.8 * vnoise(u * 0.9 + rp.z0, z0)) * Math.exp(-(((o - 0.3) / 0.26) ** 2)), k = Math.pow(1 - yum(0.02, 1, Math.pow(t, 0.8)), 1.25); // yandan geçen kayakçı kara gömülmesin diye çabuk iner
          const pt = ((vnoise(u * 1.7 + j * 0.9, z0 + j * 0.6) - 0.5) * 0.2 + (vnoise(u * 4.9 + j * 2.3, z0 + j * 1.9) - 0.5) * 0.09) * Math.min(1, h * 1.6) * Math.sin(Math.PI * Math.min(1, t * 1.05)), [x, z] = at(u, s * (hw + o));
          T.p.push(x, base(x, z) + h * k + sirt + pt + (j ? j === M - 1 ? -0.14 : 0 : -0.03), z); T.u.push(o / 2.1 + s, u / 2.1); T.r.push(0.75 * yum(0.12, 0.6, t) * (1 - yum(0.75, 1, t)) * Math.min(1, h), 0, 0, -1);
        }
      }
      for (let i = 0; i < NS; i++) for (let j = 0; j < M - 1; j++) { const a = b0 + i * M + j, b = a + M; if (s > 0) T.i.push(a, b, a + 1, a + 1, b, b + 1); else T.i.push(a, a + 1, b, b, a + 1, b + 1); }
      const L = b0 + NS * M, e = T.p.length / 3; for (let j = 0; j < M; j++) { const x = T.p[(L + j) * 3], z = T.p[(L + j) * 3 + 2]; T.p.push(x, base(x, z) - 0.25, z); T.u.push(j * 0.2, 0); T.r.push(1, 0, 0, -1); } // arka kesit
      for (let j = 0; j < M - 1; j++) { if (s > 0) T.i.push(L + j, e + j, L + j + 1, L + j + 1, e + j, e + j + 1); else T.i.push(L + j, L + j + 1, e + j, L + j + 1, e + j + 1, e + j); }
    }
    if (!P2) for (const s of [-1, 1]) {
      const NS = 34, OF = [-0.2, 0.0, 0.2, 0.42, 0.64], HT = [-0.02, 0.17, 0.27, 0.2, -0.32], b0 = T.p.length / 3;
      for (let i = 0; i <= NS; i++) {
        const u = 0.5 + (rp.len - 0.55) * i / NS, k = Math.min(1, u / 2.4) * (0.62 + 0.75 * vnoise(u * 1.15 + rp.x0, s * 3 + rp.z0)), sh = (vnoise(u * 0.8 + rp.z0, s * 7) - 0.5) * 0.16;
        for (let j = 0; j < OF.length; j++) { const w = s * (hw + OF[j] + sh * (j ? 1 : 0)), lump = j && j < 4 ? (vnoise(u * 3.1 + j * 1.7, s * 5 + rp.x0) - 0.5) * 0.1 : 0; T.p.push(...P(u, w, HT[j] * k + lump * k + (j === 4 ? -0.1 : 0))); T.u.push(w / 2.4, u / 2.4); T.r.push(w, u, u / rp.len, -1); }
      }
      for (let i = 0; i < NS; i++) for (let j = 0; j < OF.length - 1; j++) { const a = b0 + i * OF.length + j, b = a + OF.length; if (s > 0) T.i.push(a, b, a + 1, a + 1, b, b + 1); else T.i.push(a, a + 1, b, b, a + 1, b + 1); }
      const e = T.p.length / 3; T.p.push(...P(rp.len, s * (hw + 0.2), -0.3)); T.u.push(0, 0); T.r.push(0, 0, 1, -1); // ön uçta kapanır
      const L = b0 + NS * OF.length; for (let j = 0; j < OF.length - 1; j++) { if (s > 0) T.i.push(L + j, e, L + j + 1); else T.i.push(L + j, L + j + 1, e); }
    }
    // çevre: sol yan, arka yüz, sağ yan (dışa doğru yayılan etek)
    const ring = [];
    for (let i = 1; i <= NU; i++) ring.push([rp.len * i / NU, -hw, 0, -1]);
    ring[ring.length - 1] = [rp.len, -hw, 0.7, -0.7];
    for (let j = 1; j < NV * 2; j++) ring.push([rp.len, rp.w * (j / (NV * 2) - 0.5), 1, 0]);
    ring.push([rp.len, hw, 0.7, 0.7]);
    for (let i = NU - 1; i >= 1; i--) ring.push([rp.len * i / NU, hw, 0, 1]);
    if (P2) { ring.length = 0; for (let j = 0; j <= NV * 2; j++) ring.push([rp.len, rp.w * (j / (NV * 2) - 0.5), 1, 0]); } // yanlarda etek var, yalnız arka yüz kalır
    const ROW = 7, ob = W.p.length / 3;
    let per = 0;
    ring.forEach(([u, w, ou, ow], k) => {
      if (k) per += Math.hypot(u - ring[k - 1][0], w - ring[k - 1][1]);
      const h = H(u), side = Math.abs(ow) > 0.6, fl = side ? 0.2 + h * 0.34 : 0.15 + h * 0.12;
      for (let v = 0; v < ROW; v++) {
        const f = v / (ROW - 1), lump = v > 0 && v < ROW - 1 ? (vnoise(per * 0.9 + rp.x0, f * 4 + rp.z0) - 0.5) * 0.34 * Math.min(1, h) : 0;
        const out = fl * Math.pow(f, 1.6) + lump, [x, z] = at(u + ou * out, w + ow * out), gy = base(x, z), y0 = P(u, w)[1];
        const y = v === ROW - 1 ? gy - 0.25 : y0 + (gy - y0) * Math.pow(f, 0.92);
        W.p.push(x, y, z); W.u.push(per / 3, h * (1 - f) / 3); W.r.push(per, h * (1 - f));
        // arka yüzde dudağın altı boyalı; aşağı indikçe gölgeli mavi kar
        if (!side && v === 0) cc.copy(ORANGE); else cc.copy(cTop).lerp(cLow, Math.min(1, f * 1.1));
        W.c.push(cc.r, cc.g, cc.b);
      }
    });
    for (let k = 0; k < ring.length - 1; k++) for (let v = 0; v < ROW - 1; v++) { const a = ob + k * ROW + v, b = a + ROW; W.i.push(a, a + 1, b, b, a + 1, b + 1); }
    // boya: kenar şeritleri, iki ok, dudakta turuncu bant
    for (const s of [-1, 1]) {
      const rows = [];
      for (let i = 0; i <= NU; i++) { const u = 0.9 + (rp.len - 0.9) * i / NU; rows.push((P2 ? [hw - 0.72, hw - 0.5, hw - 0.32, hw - 0.08] : [hw - 0.82, hw - 0.62, hw - 0.3, hw - 0.12]).map((w, j) => [...P(u, s * w, 0.06), j === 0 || j === 3 ? 0 : P2 ? 0.42 : 1])); }
      paint.band(rows, BLUE);
      for (const uc of P2 ? [rp.len * 0.2, rp.len * 0.42] : [rp.len * 0.36, rp.len * 0.64]) {
        const ar = [];
        for (let k = 0; k <= 3; k++) { const a = k / 3; ar.push([-0.55, -0.24, 0.24, 0.55].map((e, j) => [...P(uc + 1.3 * (1 - a) + e, s * a * 1.7, 0.06), j === 0 || j === 3 ? 0 : k === 3 ? 0.15 : P2 ? 0.5 : 1])); }
        paint.band(ar, BLUE);
      }
    }
    const lip = [];
    for (let j = 0; j <= NV * 2; j++) { const w = rp.w * (j / (NV * 2) - 0.5); lip.push((P2 ? [0.95, 0.5, 0.16, 0] : [0.95, 0.65, 0.2, 0]).map((b, k) => [...P(rp.len - b, w, 0.075), k === 0 ? 0 : P2 ? 0.6 : 1])); }
    paint.band(lip, ORANGE);
    if (P2) for (const b of [2.0, 3.1]) { // dudaktan önce püskürtme çizgiler: eğimi uzaktan okutur
      const L = []; for (let j = 0; j <= NV * 2; j++) { const w = (hw - 0.6) * (j / NV - 1); L.push([0.26, 0.09, -0.09, -0.26].map((e, k) => [...P(rp.len - b + e, w, 0.065), k === 0 || k === 3 ? 0 : 0.4])); }
      paint.band(L, BLUE);
    }
    for (const s of [-1, 1]) { const [x, z] = at(rp.len - 0.6, s * (hw + 0.9 + rp.H * 0.34)); feather.push([x, z, Math.atan2(rp.dx, rp.dz), s]); }
  }
  const geo = (D, col) => {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(D.p, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(D.u, 2)); b.setAttribute('aR', new THREE.Float32BufferAttribute(D.r, col ? 2 : 4));
    b.setAttribute('aSun', new THREE.BufferAttribute(new Uint8Array(D.p.length / 3).fill(255), 1, true)); // world._bakeSun doldurur
    if (col) b.setAttribute('color', new THREE.Float32BufferAttribute(D.c, 3));
    b.setIndex(D.i); b.computeVertexNormals(); return b;
  };
  const top = new THREE.Mesh(geo(T), topMat), wall = new THREE.Mesh(geo(W, true), wallMat);
  top.receiveShadow = top.castShadow = true; wall.receiveShadow = true; wall.castShadow = true;
  top.name = wall.name = 'rampa';
  g.add(top, wall, paint.mesh(paintMat));
  // yelken bayraklar (Orta'da kısa ve düz bayrak yerine yok)
  if (flags) {
    const im = new THREE.InstancedMesh(featherGeo(), clothMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 0.13, 4.2), feather.length);
    feather.forEach(([x, z, yaw, s], k) => { q.setFromAxisAngle(UP, yaw - Math.PI / 2); im.setMatrixAt(k, m4.compose(V.set(x, base(x, z) - 0.1, z), q, S1)); im.setColorAt(k, new THREE.Color(s > 0 ? 0xff6a1a : 0x2a78ff)); });
    im.castShadow = true; im.name = 'yelkenBayrak'; g.add(im);
  }
}

// kavisli direkli dikey bayrak; kumaş beyaz (örnek rengiyle boyanır), direk koyu
export function featherGeo() {
  const H = 4.4, W = 0.9, NY = 14, NX = 4, P = [], I = [], bend = (t) => (t < 0.7 ? 0 : Math.pow((t - 0.7) / 0.3, 2) * W * 0.93);
  for (let i = 0; i <= NY; i++) { const t = 0.2 + 0.8 * i / NY, x0 = bend(t), x1 = W * (0.72 + 0.28 * Math.min(1, (t - 0.2) / 0.14)); for (let j = 0; j <= NX; j++) P.push(x0 + (x1 - x0) * j / NX, t * H, 0); }
  for (let i = 0; i < NY; i++) for (let j = 0; j < NX; j++) { const a = i * (NX + 1) + j, b = a + NX + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); c.setIndex(I); c.computeVertexNormals();
  const cloth = c.toNonIndexed(), ca = cloth.attributes.position, wt = new Float32Array(ca.count), cl = new Float32Array(ca.count * 3);
  for (let i = 0; i < ca.count; i++) {
    const t = ca.getY(i) / H; wt[i] = Math.min(1.1, Math.max(0, ca.getX(i) / W) * 1.1);
    const w = (t > 0.36 && t < 0.42) || (t > 0.45 && t < 0.48) ? 2.2 : 1; // enine açık bantlar
    cl[i * 3] = cl[i * 3 + 1] = cl[i * 3 + 2] = w;
  }
  cloth.setAttribute('color', new THREE.BufferAttribute(cl, 3)); cloth.setAttribute('aW', new THREE.BufferAttribute(wt, 1));
  const pole = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.3, 0.72, 0.86, 1].map((t) => new THREE.Vector3(bend(t) - 0.02, t * H, 0))), 10, 0.028, 5);
  return mergeGeometries([cloth, paintedMerge([[pole, 0x222428]])]);
}

// ---------------- çit ----------------
const netAlpha = () => canvas(256, 256, (c, w, h) => { // yalnız alfa: baklava örgü, düğümler, üst ve alt bant
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#fff'; c.lineWidth = 3.6; const n = 9, s = w / n;
  c.beginPath(); for (let i = -n; i <= n * 2; i++) { c.moveTo(i * s, 0); c.lineTo(i * s + h, h); c.moveTo(i * s, 0); c.lineTo(i * s - h, h); } c.stroke();
  c.fillStyle = '#fff'; for (let i = 0; i <= n * 2; i++) for (let j = 0; j <= n * 2; j++) if ((i + j) % 2 === 0) c.fillRect(i * s / 2 - 2.6, j * s / 2 - 2.6, 5.2, 5.2);
  c.fillRect(0, 0, w, 15); c.fillRect(0, h - 11, w, 11);
}, false, true);

function netMaterial(alpha, color, sway, dens = 2.1) {
  const mat = new THREE.MeshStandardMaterial({ color, alphaMap: alpha, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.8, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = firWind; sh.uniforms.uFilm = uFilm;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aW; uniform float uWind; varying float vH;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvH = uv.y;\n${sway ? 'transformed += normal * aW * (sin(uWind * 1.9 - uv.x * 0.9) + 0.5 * sin(uWind * 4.3 - uv.x * 2.1) + 0.4) * 0.085;' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH; uniform float uFilm;')
      .replace('#include <alphamap_fragment>', `
        // uzakta ip tek tek seçilmez, renkli tül gibi görünür: sınır her mesafede okunur
        float na = texture2D(alphaMap, vAlphaMapUv).g;
        float band = smoothstep(0.935, 0.945, fract(vH * 0.9999)) ;
        diffuseColor.a *= clamp(na * ${dens.toFixed(2)}, 0.0, 1.0) * 0.8;
        if (diffuseColor.a < 0.003) discard; // ipler arasındaki boşluk: görünmeyen piksel için ışık hesabı yapılmaz (yakında filenin çoğu boşluk)
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.92, 0.85), band * step(0.5, fract(vAlphaMapUv.x * 2.0)) * 0.85);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.62, 0.8), uFilm);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.3 - uFilm * 0.14);'); // arkadan gelen ışık fileyi aydınlatır
  };
  mat.customProgramCacheKey = () => `file${sway}${dens}`;
  return mat;
}

// pts: {x,z}; H yükseklik; her step noktada bir direk; aradaki noktalar sarkar ve salınır
function netStrip(pts, hAt, H, step, low = 0) {
  const P = [], U = [], W = [], I = [], C = 3;
  let u = 0;
  pts.forEach((pt, k) => {
    if (k) u += Math.hypot(pt.x - pts[k - 1].x, pt.z - pts[k - 1].z);
    const m = Math.sin(Math.PI * (k % step) / step), y = hAt(pt.x, pt.z);
    for (let j = 0; j < C; j++) { const f = j / (C - 1); P.push(pt.x, y + low + (H - m * 0.07 * (H > 2 ? 2.2 : 1)) * f, pt.z); U.push(u / 1.4, f * H / 1.4 > 1.01 ? f * Math.round(H / 1.4) : f); W.push(m * [0.25, 1, 0.45][j] * (H > 2 ? 2 : 1)); }
    if (k < pts.length - 1) for (let j = 0; j < C - 1; j++) { const a = k * C + j, b = a + C; I.push(a, b, a + 1, a + 1, b, b + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

export function buildFences(g, track, hAt, addCells, sway) {
  const { samples, N, half } = track, alpha = netAlpha(), mat = netMaterial(alpha, 0xff6426, sway);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: alpha, alphaTest: 0.35, side: THREE.DoubleSide });
  const posts = [];
  const line = (side, off, from = 0, to = N) => {
    const pts = [];
    for (let i = from; i < to; i++) {
      const s = samples[i], px = s.x + s.nx * side * (half + off), pz = s.z + s.nz * side * (half + off), last = pts[pts.length - 1];
      if (last && (px - last.x) * s.tx + (pz - last.z) * s.tz < 0.6) continue;
      pts.push({ x: px, z: pz, i });
    }
    return pts;
  };
  for (const side of [-1, 1]) {
    const pts = line(side, 0.4);
    pts.forEach((p, k) => { if (k % 3 === 0) posts.push(p); });
    // 240 noktalık (~480 m) parçalar: görüş dışındaki çit çizilmez (90 noktayla karede 23 çizimdi; file çok az üçgen, çizim sayısı pahalı)
    const N = 240;
    for (let k = 0; k < pts.length - 1; k += N) { const m = new THREE.Mesh(netStrip(pts.slice(k, k + N + 1), hAt, 1.4, 3), mat); m.castShadow = true; m.customDepthMaterial = depth; m.renderOrder = 2; m.name = 'cit'; g.add(m); }
  }
  // direk: ince gövde, ucunda turuncu bant, tepede kar, dipte birikmiş kar
  const stem = new THREE.CylinderGeometry(0.042, 0.05, 1.55, 6, 1, true); stem.translate(0, 0.77, 0);
  const tip = new THREE.CylinderGeometry(0.05, 0.05, 0.16, 6, 1, true); tip.translate(0, 1.36, 0);
  const cap = new THREE.SphereGeometry(0.095, 6, 3, 0, 6.2832, 0, 1.7); cap.scale(1, 0.9, 1); cap.translate(0.01, 1.53, 0);
  const pile = new THREE.ConeGeometry(0.34, 0.3, 7, 1, true); pile.translate(0.05, 0.12, 0.03);
  const pm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  const im = new THREE.InstancedMesh(paintedMerge([[stem, 0x2b3445], [tip, 0xff5e14], [cap, 0xf7faff], [pile, 0xf1f6ff]]), pm, posts.length);
  posts.forEach((p, k) => { q.setFromAxisAngle(UP, k * 2.4); im.setMatrixAt(k, m4.compose(V.set(p.x, hAt(p.x, p.z), p.z), q, S1)); });
  im.name = 'citDirek'; im.castShadow = true; addCells(g, im, 125, 220); // 220 metreden uzaktaki direk ekranda çeyrek piksel genişliğinde: çizilmez
  // keskin virajların dışında yüksek güvenlik ağı
  const hiMat = netMaterial(alpha, 0xc4351f, sway, 0.8), runs = [];
  let run = null;
  for (let i = 0; i < N; i++) {
    const s = samples[i], hard = Math.abs(s.curv) > 0.0125 && s.d > track.startD + 20 && s.d < track.finishD - 10, side = s.curv > 0 ? -1 : 1;
    if (hard && run && run.side === side && i - run.b < 14) run.b = i;
    else if (hard) { if (run) runs.push(run); run = { side, a: i, b: i }; }
  }
  if (run) runs.push(run);
  const tall = [];
  for (const r of runs) {
    if (r.b - r.a < 5) continue;
    const pts = line(r.side, 2.6, Math.max(0, r.a - 5), Math.min(N, r.b + 6));
    while (pts.length % 4 !== 1 && pts.length > 5) pts.pop();
    if (pts.length < 5) continue;
    pts.forEach((p, k) => { if (k % 4 === 0) tall.push(p); });
    const m = new THREE.Mesh(netStrip(pts, hAt, 4.2, 4, 0.3), hiMat); m.renderOrder = 1; m.name = 'guvenlikAgi'; g.add(m);
  }
  if (tall.length) {
    const st = new THREE.CylinderGeometry(0.075, 0.095, 4.8, 7, 1, true); st.translate(0, 2.2, 0);
    const hd = new THREE.SphereGeometry(0.15, 7, 3, 0, 6.2832, 0, 1.7); hd.translate(0, 4.6, 0);
    const sl = new THREE.CylinderGeometry(0.2, 0.2, 1.0, 7, 1, true); sl.translate(0, 1.6, 0); // koruma süngeri
    const tm = new THREE.InstancedMesh(paintedMerge([[st, 0x59626e], [hd, 0xf7faff], [sl, 0xf2b51c]]), pm, tall.length);
    tall.forEach((p, k) => tm.setMatrixAt(k, m4.makeTranslation(p.x, hAt(p.x, p.z), p.z)));
    tm.name = 'agDirek'; tm.castShadow = true; addCells(g, tm);
  }
}

// ---------------- viraj levhaları ve bayraklar ----------------
export function buildSigns(g, track, hAt, addCells) {
  const { samples, N, half } = track, signs = { L: [], R: [] };
  let last = -1e9;
  for (let i = 0; i < N; i++) {
    const s = samples[i];
    if (s.d < track.startD + 20 || s.d > track.finishD || Math.abs(s.curv) < 0.011 || s.d - last < 16) continue;
    last = s.d;
    const left = s.curv > 0, side = left ? -1 : 1;
    (left ? signs.L : signs.R).push({ x: s.x + s.nx * side * (half + 1.2), z: s.z + s.nz * side * (half + 1.2), yaw: Math.atan2(-s.tx, -s.tz) });
  }
  const face = (flip) => canvas(256, 176, (c, w, h) => {
    if (flip) { c.translate(w, 0); c.scale(-1, 1); }
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffdc35'); gr.addColorStop(1, '#f3bd0c');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#17181b'; c.lineWidth = 8; c.strokeRect(9, 9, w - 18, h - 18);
    c.fillStyle = '#d81f26';
    for (const ox of [34, 122]) { c.beginPath(); c.moveTo(ox, h / 2); c.lineTo(ox + 58, 28); c.lineTo(ox + 98, 28); c.lineTo(ox + 40, h / 2); c.lineTo(ox + 98, h - 28); c.lineTo(ox + 58, h - 28); c.closePath(); c.fill(); }
    // hava koşullarından yıpranma: çizikler, üst kenarda kırağı, köşe cıvataları
    for (let i = 0; i < 46; i++) { const x = vnoise(i * 3.1, 2) * w, y = vnoise(i * 1.7, 9) * h; c.strokeStyle = `rgba(${i % 2 ? '70,55,10' : '255,250,225'},0.16)`; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 5 + (i % 9), y + (i % 5) - 2); c.stroke(); }
    const fr = c.createLinearGradient(0, 0, 0, 34); fr.addColorStop(0, 'rgba(255,255,255,0.85)'); fr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = fr; c.fillRect(0, 0, w, 34);
    c.fillStyle = '#8d949c'; for (const [x, y] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
  });
  const box = (w, h, d, x, y, z, rx = 0) => { const b = new THREE.BoxGeometry(w, h, d); if (rx) b.rotateX(rx); b.translate(x, y, z); return b; };
  const leg = (x) => { const c = new THREE.CylinderGeometry(0.05, 0.06, 3.5, 7, 1, true); c.translate(x, 1.7, -0.1); return c; };
  const snow = new THREE.CylinderGeometry(0.13, 0.13, 3.28, 7, 6); snow.rotateZ(Math.PI / 2); snow.scale(1, 0.75, 1.1);
  { const p = snow.attributes.position; for (let i = 0; i < p.count; i++) { const n = vnoise(p.getX(i) * 2.2 + 4, 3); p.setY(i, p.getY(i) * (0.5 + n)); } snow.translate(0, 3.54, 0); snow.computeVertexNormals(); }
  const metal = 0xa9b0b8, body = paintedMerge([
    [box(3.24, 0.09, 0.09, 0, 3.5, 0), metal], [box(3.24, 0.09, 0.09, 0, 1.3, 0), metal], [box(0.09, 2.29, 0.09, -1.62, 2.4, 0), metal], [box(0.09, 2.29, 0.09, 1.62, 2.4, 0), metal],
    [box(3.16, 2.12, 0.03, 0, 2.4, -0.01), 0x868e97], [box(2.6, 0.07, 0.06, 0, 2.9, -0.06), 0x6f767f], [box(2.6, 0.07, 0.06, 0, 1.9, -0.06), 0x6f767f],
    [leg(-1.05), 0x7b838c], [leg(1.05), 0x7b838c], [box(0.05, 1.9, 0.05, -1.05, 0.85, -0.52, -0.5), 0x7b838c], [box(0.05, 1.9, 0.05, 1.05, 0.85, -0.52, -0.5), 0x7b838c],
    [snow, 0xf7faff],
  ]);
  const pg = new THREE.PlaneGeometry(3.16, 2.12); pg.translate(0, 2.4, 0.03);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 });
  for (const [k, list] of Object.entries(signs)) {
    if (!list.length) continue;
    const fm = new THREE.MeshStandardMaterial({ map: face(k === 'R'), roughness: 0.42, metalness: 0.1, emissive: 0x3a2f00, emissiveIntensity: 0.8 });
    const a = new THREE.InstancedMesh(pg, fm, list.length), b = new THREE.InstancedMesh(body, bodyMat, list.length);
    list.forEach((p, j) => { q.setFromAxisAngle(UP, p.yaw); m4.compose(V.set(p.x, hAt(p.x, p.z), p.z), q, S1); a.setMatrixAt(j, m4); b.setMatrixAt(j, m4); });
    b.castShadow = true; b.receiveShadow = true; a.name = b.name = 'levha';
    addCells(g, a, 500); addCells(g, b, 500);
  }
  // viraj bayrakları: kumaş, rüzgârda dalgalanır
  const pole = new THREE.CylinderGeometry(0.035, 0.05, 2.75, 6, 1, true); pole.translate(0, 1.35, 0);
  const knob = new THREE.SphereGeometry(0.07, 6, 4); knob.translate(0, 2.76, 0);
  const cl = new THREE.PlaneGeometry(1.15, 0.72, 7, 2); cl.rotateY(-Math.PI / 2); cl.translate(0, 2.3, 0.6);
  const flagGeo = paintedMerge([[pole, 0x4a4f58], [knob, 0xffffff], [cl, 0xffffff, (x, y, z) => Math.max(0, z - 0.04) * 0.95]]);
  const fmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  clothMaterial(fmat, 0.14, 6, 'z');
  const poles = [];
  for (let d = track.startD + 60; d < track.finishD - 20; d += 34) {
    const s = samples[Math.min(N - 1, Math.round(d / 2))];
    for (const side of [-1, 1]) poles.push({ x: s.x + s.nx * side * (half - 0.3), z: s.z + s.nz * side * (half - 0.3), red: Math.round(d / 34) % 2 === 0, yaw: Math.atan2(s.tx, s.tz) });
  }
  const im = new THREE.InstancedMesh(flagGeo, fmat, poles.length), red = new THREE.Color(0xe8262b), blue = new THREE.Color(0x1f62e0);
  poles.forEach((p, k) => { q.setFromAxisAngle(UP, p.yaw + Math.PI); im.setMatrixAt(k, m4.compose(V.set(p.x, hAt(p.x, p.z) - 0.1, p.z), q, S1)); im.setColorAt(k, p.red ? red : blue); });
  im.castShadow = true; im.name = 'virajBayrak'; addCells(g, im, 400);
}

// ---------------- altınlar ----------------
// yükseklik tuvalinden normal haritası
function normalFromCanvas(S, draw, k = 2.2) {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); draw(x, S);
  const d = x.getImageData(0, 0, S, S).data, o = x.createImageData(S, S), H = (i, j) => d[(Math.min(S - 1, Math.max(0, j)) * S + Math.min(S - 1, Math.max(0, i))) * 4] / 255;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const nx = (H(i - 1, j) - H(i + 1, j)) * k, ny = (H(i, j + 1) - H(i, j - 1)) * k, l = Math.hypot(nx, ny, 1), p = (j * S + i) * 4;
    o.data[p] = (nx / l * 0.5 + 0.5) * 255; o.data[p + 1] = (ny / l * 0.5 + 0.5) * 255; o.data[p + 2] = (1 / l * 0.5 + 0.5) * 255; o.data[p + 3] = 255;
  }
  x.putImageData(o, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
// altının yüzü: kar kristali, çevresinde nokta dizisi
function coinArt(c, S, bg, fg) {
  const R = S / 2; c.fillStyle = bg; c.fillRect(0, 0, S, S); c.filter = 'blur(0.7px)';
  c.translate(R, R); c.strokeStyle = c.fillStyle = fg; c.lineCap = 'round';
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; c.beginPath(); c.arc(Math.cos(a) * R * 0.71, Math.sin(a) * R * 0.71, R * 0.028, 0, 7); c.fill(); }
  for (let i = 0; i < 6; i++) { c.save(); c.rotate(i / 6 * 6.2832); c.lineWidth = R * 0.085; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -R * 0.54); c.moveTo(0, -R * 0.33); c.lineTo(R * 0.16, -R * 0.47); c.moveTo(0, -R * 0.33); c.lineTo(-R * 0.16, -R * 0.47); c.moveTo(0, -R * 0.17); c.lineTo(R * 0.11, -R * 0.27); c.moveTo(0, -R * 0.17); c.lineTo(-R * 0.11, -R * 0.27); c.stroke(); c.restore(); }
  c.setTransform(1, 0, 0, 1, 0, 0); c.filter = 'none';
}
// sade: uzaktaki altın için 12 kenarlı, çerçevesi tek halka olan hâli (96 üçgen; tam hâli 384). Tam hâlinin içinde kalır.
export function coinGeometry(sade = false) { // yüzü içeride, kabarık çerçeveli disk
  const SEG = sade ? 12 : 24, P = [], N = [], U = [], I = [], KR = sade ? 0.59 : 0.6, KZ = sade ? 0.04 : 0.045;
  const ring = sade ? [[0.47, 0.04, 0, 1], [0.59, 0.04, 0.6, 0.8]] : [[0.47, 0.045, 0, 1], [0.505, 0.082, -0.35, 0.94], [0.56, 0.082, 0.3, 0.95], [0.6, 0.045, 0.95, 0.3]];
  for (const s of [1, -1]) {
    const o = P.length / 3; P.push(0, 0, KZ * s); N.push(0, 0, s); U.push(0.5, 0.5);
    for (let k = 0; k <= SEG; k++) { const a = k / SEG * 6.2832, x = Math.cos(a), y = Math.sin(a); for (const [r, z, nr, nz] of ring) { P.push(x * r, y * r, z * s); N.push(x * nr, y * nr, nz * s); U.push(0.5 + x * r / 1.2 * s, 0.5 + y * r / 1.2); } }
    const M = ring.length;
    for (let k = 0; k < SEG; k++) { const a = o + 1 + k * M, b = a + M, f = (x, y, z) => (s > 0 ? I.push(x, y, z) : I.push(x, z, y)); f(o, a, b); for (let j = 0; j < M - 1; j++) { f(a + j, a + j + 1, b + j); f(b + j, a + j + 1, b + j + 1); } }
  }
  const e = P.length / 3; // kenar yüzü
  for (let k = 0; k <= SEG; k++) { const a = k / SEG * 6.2832, x = Math.cos(a), y = Math.sin(a); for (const z of [KZ, -KZ]) { P.push(x * KR, y * KR, z); N.push(x, y, 0); U.push(0.02, 0.02); } }
  for (let k = 0; k < SEG; k++) { const a = e + k * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  return g;
}
export function coinMaterial(uT, uBase, ortak) { // ortak: dokuları paylaşılacak öbür altın malzemesi
  const map = ortak ? ortak.map : canvas(256, 256, (c, S) => { coinArt(c, S, '#e0a017', '#fff0a8'); });
  const nor = ortak ? ortak.normalMap : normalFromCanvas(256, (c, S) => coinArt(c, S, '#000', '#fff'));
  const mat = new THREE.MeshStandardMaterial({ map, normalMap: nor, normalScale: new THREE.Vector2(1.1, 1.1), color: 0xffd45e, metalness: 1, roughness: 0.24, emissive: 0xc27a00, emissiveIntensity: 0.62 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT; sh.uniforms.uBase = uBase;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT, uBase; varying vec2 vCn;\nmat3 coinRot(){ float a = uT * 3.0 + (float(gl_InstanceID) + uBase) * 0.37; float c = cos(a), s = sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = coinRot() * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCn = vec2(position.x + position.y, uT * 0.9 + (float(gl_InstanceID) + uBase) * 0.23);\ntransformed = coinRot() * transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCn;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float s = fract(vCn.y) * 4.0 - 1.4; float b = smoothstep(0.16, 0.0, abs(vCn.x - s)); // yüzeyi boydan boya geçen parıltı
          totalEmissiveRadiance += vec3(1.0, 0.86, 0.5) * b * 0.9; }`);
  };
  mat.customProgramCacheKey = () => 'altinHi';
  return mat;
}

// ---------------- güç kutuları ----------------
const ICONS = {
  speed: (c) => { c.beginPath(); c.moveTo(14, -62); c.lineTo(-38, 10); c.lineTo(-6, 10); c.lineTo(-16, 62); c.lineTo(38, -14); c.lineTo(6, -14); c.closePath(); c.fill(); },
  ghost: (c) => { c.beginPath(); c.moveTo(-40, 52); c.lineTo(-40, -8); c.bezierCurveTo(-40, -74, 40, -74, 40, -8); c.lineTo(40, 52); c.quadraticCurveTo(27, 30, 14, 50); c.quadraticCurveTo(0, 32, -14, 50); c.quadraticCurveTo(-27, 30, -40, 52); c.fill(); c.globalCompositeOperation = 'destination-out'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 15, -12, 7.5, 11, 0, 0, 7); c.fill(); } c.globalCompositeOperation = 'source-over'; },
  bullet: (c) => { c.lineWidth = 11; c.beginPath(); c.arc(0, 0, 40, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, 11, 0, 7); c.fill(); c.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; c.moveTo(Math.cos(a) * 26, Math.sin(a) * 26); c.lineTo(Math.cos(a) * 62, Math.sin(a) * 62); } c.stroke(); },
};
export function iconTexture(type, color) {
  // simge ayrı tuvalde beyaz çizilir, sonra parlak renkli cam rozetin üstüne basılır
  const ic = document.createElement('canvas'); ic.width = ic.height = 256; const x = ic.getContext('2d'); x.translate(128, 128); x.scale(0.98, 0.98); x.fillStyle = x.strokeStyle = '#fff'; ICONS[type](x);
  return canvas(256, 256, (c, w) => {
    const R = 100, m = w / 2; c.translate(m, m);
    const gl = c.createRadialGradient(0, 0, R * 0.8, 0, 0, m); gl.addColorStop(0, color); gl.addColorStop(1, color + '00'); c.globalAlpha = 0.55; c.fillStyle = gl; c.beginPath(); c.arc(0, 0, m, 0, 7); c.fill(); c.globalAlpha = 1;
    const gr = c.createLinearGradient(0, -R, 0, R); gr.addColorStop(0, color); gr.addColorStop(1, '#0c1a33'); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    c.lineWidth = 9; c.strokeStyle = 'rgba(255,255,255,0.92)'; c.beginPath(); c.arc(0, 0, R - 4, 0, 7); c.stroke();
    const hi = c.createLinearGradient(0, -R, 0, 0); hi.addColorStop(0, 'rgba(255,255,255,0.55)'); hi.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = hi; c.beginPath(); c.ellipse(0, -R * 0.42, R * 0.72, R * 0.42, 0, 0, 7); c.fill();
    c.shadowColor = color; c.shadowBlur = 18; c.drawImage(ic, -m, -m);
  });
}
const beamTex = () => canvas(4, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#000'); g.addColorStop(0.55, '#4a4a4a'); g.addColorStop(1, '#ffffff'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
const discTex = () => canvas(128, 128, (c, w) => { const m = w / 2, g = c.createRadialGradient(m, m, 0, m, m, m); g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.55, 'rgba(255,255,255,0.28)'); g.addColorStop(0.72, 'rgba(255,255,255,0.85)'); g.addColorStop(0.8, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });

export function boxFactory(ITEM, dotTex) {
  const tor = new THREE.TorusGeometry(1.42, 0.075, 8, 36), tor2 = new THREE.TorusGeometry(1.62, 0.045, 6, 36); tor2.rotateX(1.15);
  const ringGeo = mergeGeometries([tor, tor2]), beamGeo = new THREE.CylinderGeometry(0.25, 0.85, 15, 14, 1, true), discGeo = new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2), bt = beamTex(), dt = discTex(), M = {};
  for (const [type, [, color]] of Object.entries(ITEM)) {
    const col = new THREE.Color(color);
    M[type] = {
      ring: new THREE.MeshStandardMaterial({ color: col, metalness: 0.9, roughness: 0.2, emissive: col, emissiveIntensity: 0.85 }),
      icon: new THREE.SpriteMaterial({ map: iconTexture(type, color), transparent: true, depthWrite: false }),
      glow: new THREE.SpriteMaterial({ map: dotTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45 }),
      beam: new THREE.MeshBasicMaterial({ color: col, map: bt, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
      disc: new THREE.MeshBasicMaterial({ color: col, map: dt, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    };
  }
  return (type) => {
    const m = M[type], grp = new THREE.Group(), ring = new THREE.Mesh(ringGeo, m.ring), icon = new THREE.Sprite(m.icon), glow = new THREE.Sprite(m.glow), beam = new THREE.Mesh(beamGeo, m.beam);
    icon.scale.set(3, 3, 1); glow.scale.set(6.5, 6.5, 1); beam.position.y = 6;
    grp.add(beam, glow, ring, icon);
    return { grp, ring, icon, glow, beam, disc: new THREE.Mesh(discGeo, m.disc) };
  };
}
