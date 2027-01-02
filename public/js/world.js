// 3D dünya: pist, çevre, kayakçılar, efektler ve kamera
import * as THREE from 'three';
import { buildSnowPile, firWind, firGoz } from './fir.js';
import { vnoise, fbm, START } from './tracks.js';
import { Assets, SKIES, TREE_KAT, terrainMaterial, mountainMaterial, gfxQuality, addSnowCap, lowMem } from './assets.js';
import { createTakimSkier, iskeletSaat } from './takim.js';
import { TRICKS, trickQuat } from './tricks.js';
const _qI = new THREE.Quaternion(), _fr = new THREE.Frustum(), _pv = new THREE.Matrix4();
import { uFilm, acik, yeni } from './features.js';
import { CIT_KARI, citKari, paintMaterial, buildPaint, buildRampSet, buildFences, buildSigns, coinGeometry, coinMaterial, boxFactory, iconTexture } from './gear.js';
import { planLift, nearLift, buildResort } from './resort.js';
import { resortZones } from './village.js';
import { evleriKur } from './evler.js';
import { buildFinish } from './gates.js';
import { buildStart, START_X } from './start.js';
import { cevrePlani, cevresi, cevreTakimi } from './cevre.js';
import { parcaBirak, kayaMalzeme, buzMalzeme } from './parca.js';
import { KarPuskurtme } from './kar.js';
import { KarBulut, KAR_SURE } from './karbulut.js';
import { Cizgiler } from './cizgi.js';
import { Gosterge } from './gosterge.js';
import { iz, K } from './kayit.js';
import { bitir, parcali, nefes } from './adim.js';
import { kimlik, geceIsigi, buildProjektor, buildBuz, buildKapilar } from './kimlik.js';
import { noiseSteps, fogGunes, fogYon, kursuYeri, fogValley, buildUfuk, buildRanges, buildPeaks, buildClouds, buildSpindrift, buildGroundDrift, bakeSun, buildSunRays, buildSnowfall } from './vista.js';
import { Post, RangeBatch, GearBatch, optimizeSteps, classifyMaterials, warmUp, onGecis, golgeKur, addFarIndex, KutuBatch } from './perf.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tabela } from './dil.js';

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const _v = new THREE.Vector3();

// --- geometri yardımcıları ---
function mergeGeos(list) {
  // list: [{geo, color:(x,y,z,nx,ny,nz)=>[r,g,b]}] -> tek indekssiz geometri
  const P = [], Nn = [], C = [];
  for (const { geo, color } of list) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pa = g.attributes.position, na = g.attributes.normal;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
      const nx = na.getX(i), ny = na.getY(i), nz = na.getZ(i);
      P.push(x, y, z); Nn.push(nx, ny, nz);
      C.push(...color(x, y, z, nx, ny, nz, i));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  out.computeBoundingSphere();
  return out;
}

// gerçekçi ladin: düzensiz, sarkık dal katları, üstlerinde kar
function buildSpruce(seed) {
  const r = rand(seed);
  const parts = [];
  const tiers = 8 + Math.floor(r() * 3);
  const topY = 8.2 + r() * 1.6;
  const gTint = 0.8 + r() * 0.35;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = 1.3 + f * (topY - 2.2);
    const rad = (2.7 - f * 2.35) * (0.9 + r() * 0.2);
    const h = 1.9 - f * 0.7;
    const cone = new THREE.ConeGeometry(rad, h, 11, 2, true);
    const pa = cone.attributes.position;
    const ph = r() * 10;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), yy = pa.getY(i), z = pa.getZ(i);
      const a = Math.atan2(z, x);
      const rim = yy < -h * 0.4;
      const jag = 1 + (vnoise(a * 2.2 + ph, t * 3.1) - 0.5) * 0.5;
      pa.setXYZ(i, x * jag, yy - (rim ? r() * 0.35 : 0), z * jag);
    }
    cone.computeVertexNormals();
    cone.translate(0, y, 0);
    const snowSeed = r() * 50;
    parts.push({ geo: cone, color: (x, yy, z, nx, ny) => {
      const top = (yy - (y - h / 2)) / h; // 0 alt kenar, 1 tepe
      const n = vnoise(Math.atan2(z, x) * 3 + snowSeed, yy * 2);
      const snow = ny > 0.3 && top > 0.35 && n > 0.56 - top * 0.22;
      if (snow) { const w = 0.86 + n * 0.12; return [w * 0.96, w * 0.98, w]; }
      const v = (0.55 + top * 0.45) * gTint;
      return [0.07 * v, 0.17 * v, 0.1 * v];
    } });
  }
  const trunk = new THREE.CylinderGeometry(0.18, 0.32, 2.2, 7); trunk.translate(0, 1.0, 0);
  parts.push({ geo: trunk, color: () => [0.23, 0.15, 0.1] });
  return mergeGeos(parts);
}

// gürültüyle şekillenmiş kaya, üstü karlı
function buildRock(seed) {
  const ico = new THREE.IcosahedronGeometry(1, 2);
  const pa = ico.attributes.position;
  const o = seed * 7.3;
  for (let i = 0; i < pa.count; i++) {
    _v.fromBufferAttribute(pa, i);
    const n = fbm(_v.x * 1.3 + o, _v.z * 1.3 + _v.y * 1.7 - o);
    const k = 1 + n * 0.28;
    pa.setXYZ(i, _v.x * k, Math.max(-0.35, _v.y * k * 0.8), _v.z * k);
  }
  ico.computeVertexNormals();
  return mergeGeos([{ geo: ico, color: (x, y, z, nx, ny) => {
    if (ny > 0.78 && y > 0.25) return [0.93, 0.95, 0.98];
    const v = 0.28 + vnoise(x * 4 + seed, z * 4 + y * 3) * 0.14;
    return [v * 1.05, v, v * 0.95];
  } }]);
}

// uzak dağ: sırtlı, kayalık yamaçlar ve karlı zirve
function buildMountain(seed, rockHex) {
  const geo = new THREE.IcosahedronGeometry(1, 4);
  const pa = geo.attributes.position;
  const o = seed * 13.1;
  for (let i = 0; i < pa.count; i++) {
    _v.fromBufferAttribute(pa, i);
    if (_v.y < 0) { pa.setXYZ(i, _v.x * 1.15, -0.05, _v.z * 1.15); continue; }
    const ang = Math.atan2(_v.z, _v.x);
    const ridge = 1 - Math.abs(vnoise(ang * 2.5 + o, _v.y * 3) * 2 - 1);
    const k = 0.75 + ridge * 0.35 + fbm(_v.x * 3 + o, _v.z * 3 + _v.y * 2) * 0.12;
    pa.setXYZ(i, _v.x * k * (1.1 - _v.y * 0.25), _v.y * (0.85 + ridge * 0.3), _v.z * k * (1.1 - _v.y * 0.25));
  }
  geo.computeVertexNormals();
  const rc = new THREE.Color(rockHex);
  return mergeGeos([{ geo, color: (x, y, z, nx, ny) => {
    const n = vnoise(x * 6 + o, z * 6 + y * 4);
    const snow = (y > 0.25 && ny > 0.42 - y * 0.3 + (n - 0.5) * 0.3) || y > 0.78;
    if (snow) return [0.92, 0.95, 1.0];
    const v = 0.65 + n * 0.5;
    return [rc.r * v, rc.g * v, rc.b * v];
  } }]);
}

// kar yüzeyi için tekrarlanan normal haritası
function* snowNormalTex() {
  const S = 256;
  const H = new Float32Array(S * S);
  const r = rand(11);
  const blob = (cx, cy, rad, amp) => {
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
      const d = (x * x + y * y) / (rad * rad); if (d > 1) continue;
      const px = (Math.round(cx) + x + S) % S, py = (Math.round(cy) + y + S) % S;
      H[py * S + px] += amp * (1 - d) * (1 - d);
    }
  };
  for (let i = 0; i < 220; i++) { if (i % 40 === 0) yield; blob(r() * S, r() * S, 8 + r() * 18, (r() - 0.5) * 2); }
  yield;
  for (let i = 0; i < 1800; i++) blob(r() * S, r() * S, 1 + r() * 2.5, (r() - 0.5) * 0.9);
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d'); const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const hx = H[y * S + (x + 1) % S] - H[y * S + (x - 1 + S) % S];
    const hy = H[((y + 1) % S) * S + x] - H[((y - 1 + S) % S) * S + x];
    const nx = -hx * 1.6, ny = -hy * 1.6, nz = 1; const l = Math.hypot(nx, ny, nz);
    const k = (y * S + x) * 4;
    img.data[k] = (nx / l * 0.5 + 0.5) * 255; img.data[k + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[k + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// Yüksek seviyede 3D ağaçların pist kenarından uzaklığı (m); daha ötesi görsel kart
const FIR_FAR = 30;
const LODD = 85; // Yüksek: 3D ağaç öbeği bu uzaklıktan sonra görsel karta geçer (m)
const RELIEF = 9; // Yüksek: kaya yüzündeki girinti çıkıntının büyüklüğü (m)

// Haritanın havası: uzaktaki pusun rengi (ne kadarı gökyüzü fotoğrafının ufkundan ayrılır) ve pozlama.
// env, gunes, gunesI, gok, gokI: gündüz haritalarının kendi ışığı. Çevre ışığı az, güneş güçlü: gölge ile ışık ayrılır, kar bembeyaz düz durmaz.
// kar: pistteki karın gölgedeki ve güneşteki rengi (doğrusal, ekrandan ölçüldü); savrulan kar aynı tonda olsun diye. Zemin rengi ya da ışık değişirse yeniden ölçülmeli
const HAVA = {
  kartal: { pus: 0x74b0f0, k: 1, isik: 1.24, env: 0.42, gunes: 0xffeccd, gunesI: 4.4, gok: 0x9cc4ff, gokI: 0.16, kar: [0.158, 0.233, 0.35, 0.662, 0.725, 0.769] },
  orman: { pus: 0x93bccb, k: 1, isik: 1.14, env: 0.4, gunes: 0xfff0d6, gunesI: 3.5, gok: 0x8fc0f0, gokI: 0.45, kar: [0.212, 0.277, 0.386, 0.66, 0.735, 0.801] },
  zirve: { pus: 0xffb795, k: 0.6, isik: 1.08, kar: [0.234, 0.317, 0.452, 0.492, 0.431, 0.498] },
  yilan: { pus: 0x1c2b4c, k: 0.7, isik: 1.3, kar: [0.24, 0.29, 0.4, 0.6, 0.66, 0.78] }, // gece
  buzul: { pus: 0x80c8ea, k: 1, isik: 1.1, env: 0.42, gunes: 0xfff1dc, gunesI: 4.1, gok: 0x90d0ff, gokI: 0.16, kar: [0.157, 0.244, 0.362, 0.751, 0.851, 0.936] },
  park: { pus: 0x78befa, k: 1, isik: 1.12, env: 0.3, gunes: 0xfff4e0, gunesI: 3.8, gok: 0x7fb8ff, gokI: 0.6, kar: [0.169, 0.239, 0.367, 0.749, 0.849, 0.953] },
  kanyon: { pus: 0xe88a6a, k: 0.7, isik: 1.08, kar: [0.236, 0.317, 0.447, 0.569, 0.462, 0.506] },
  firtina: { pus: 0x6e88a6, k: 1, isik: 0.98, env: 0.36, gunes: 0xdfe8ff, gunesI: 1.9, gok: 0x86a8d8, gokI: 0.45, kar: [0.19, 0.242, 0.339, 0.301, 0.38, 0.535] },
};

// Film ışığı (features.js 'film'): HAVA'nın yerine geçen ışık ve haritanın film baskısı (perf.js Post.film).
// yuk: güneşin yüksekliği (sinüs), sis: pus yoğunluğu, hale: güneşe bakan pusun parlaması; doy, kon, canli, vin, golge, parlak: renk baskısı
const FILM = {
  kartal: { yuk: 0.29, agac: [0.62, 0.62, 0.68], isik: 2.1, env: 0.55, gunes: 0xffecd2, gunesI: 4.6, gok: 0xa8c0e0, gokI: 0.12, sis: 0.00135, doy: 1.35, kon: 1.24, canli: 0.45, vin: 0.24, golge: [0.95, 1.0, 1.06], parlak: [1.01, 1.0, 0.985] },
  orman: { yuk: 0.29, agac: [0.62, 0.62, 0.64], isik: 1.95, env: 0.6, gunes: 0xfff0dc, gunesI: 3.6, gok: 0xa3b8cc, gokI: 0.3, sis: 0.0019, doy: 1.2, kon: 1.22, canli: 0.5, vin: 0.28, golge: [0.95, 1.01, 1.03], parlak: [1.0, 1.0, 0.99] },
  zirve: { yuk: 0.17, agac: [0.66, 0.52, 0.52], isik: 1.9, env: 0.5, gunes: 0xffae70, gunesI: 3.8, gok: 0x7f9ae0, gokI: 0.55, sis: 0.0011, doy: 1.25, kon: 1.28, canli: 0.4, vin: 0.28, golge: [0.9, 0.98, 1.12], parlak: [1.03, 1.0, 0.95] },
  yilan: { pus: 0x18233a, k: 0.8, dal: [0.5, 0.48, 0.5], agac: [0.3, 0.33, 0.42], isik: 1.9, env: 0.8, gunes: 0xdde6f6, gunesI: 2.4, gok: 0x7488b0, gokI: 0.22, sis: 0.0014, hale: [0, 0, 0], doy: 1.15, kon: 1.24, canli: 0.4, vin: 0.36, golge: [0.92, 0.99, 1.09], parlak: [1.0, 1.0, 0.99] },
  buzul: { yuk: 0.26, agac: [0.62, 0.64, 0.7], isik: 2.0, env: 0.55, gunes: 0xffecd2, gunesI: 4.6, gok: 0x9fbdd6, gokI: 0.12, sis: 0.0013, doy: 1.3, kon: 1.26, canli: 0.5, vin: 0.26, golge: [0.93, 1.0, 1.06], parlak: [1.0, 1.0, 0.995] },
  park: { yuk: 0.41, agac: [0.64, 0.64, 0.68], isik: 1.95, env: 0.5, gunes: 0xfff3e2, gunesI: 4.4, gok: 0x8ab4ee, gokI: 0.25, sis: 0.0011, doy: 1.5, kon: 1.28, canli: 0.42, vin: 0.22, golge: [0.95, 1.0, 1.05], parlak: [1.0, 1.0, 0.99] },
  kanyon: { yuk: 0.19, agac: [0.64, 0.52, 0.52], isik: 2.1, env: 0.7, gunes: 0xffa562, gunesI: 3.9, gok: 0x93a4d0, gokI: 0.2, sis: 0.0014, doy: 1.25, kon: 1.25, canli: 0.42, vin: 0.28, golge: [0.95, 0.98, 1.06], parlak: [1.05, 1.0, 0.92] },
  firtina: { yuk: 0.37, agac: [0.46, 0.48, 0.52], isik: 1.75, env: 0.65, gunes: 0xe6ebf2, gunesI: 1.6, gok: 0x93a6bd, gokI: 0.4, sis: 0.0021, doy: 1.0, kon: 1.24, canli: 0.55, vin: 0.32, golge: [0.95, 1.0, 1.04], parlak: [1.0, 1.0, 0.99] },
};

// Pistin nerede çok kayıldığı: x çok kayılan hat (virajda içe kayar), y virajda kazınmış buz, z dışa savrulup yığılan kar
function asinma(track) {
  const G = track.grid, h = track.half, A = new Uint8Array(G.nx * G.nz * 4), sig = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, B = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let k = 0; k < G.nx * G.nz; k++) {
    if (G.LAT[k] > h + 9) continue;
    const s = track.samples[G.IZ[k]], lat = G.YOL[k * 2], d = G.YOL[k * 2 + 1], v = sig(0.004, 0.016, Math.abs(s.kavis)), yon = Math.sign(s.kavis), hat = (vnoise(d * 0.012, 3.3) - 0.5) * h * 0.8 * (1 - v) + yon * v * h * 0.42;
    const q = (lat - hat) / (h * 0.5), n = vnoise(d * 0.05, lat * 0.16 + 9);
    A[k * 4] = B(Math.exp(-q * q) * (0.7 + 0.5 * n) + 0.18 * n);
    A[k * 4 + 1] = B((0.25 + 0.75 * v) * Math.exp(-(((lat - hat) / (h * 0.3)) ** 2)) * sig(0.35, 0.7, vnoise(d * 0.03 + 40, lat * 0.12)));
    A[k * 4 + 2] = B(Math.max(v * Math.exp(-(((lat + yon * h * 0.45) / (h * 0.32)) ** 2)), 0.55 * sig(h * 0.72, h * 0.95, Math.abs(lat))) * (0.6 + 0.6 * n));
  }
  return A;
}

export class World {
  constructor(canvas) {
    // Orta/Yüksek ekrana yalnız son işlemin düz karesini çizer: tuvalin kendi kenar yumuşatması orada görünmez, yalnız bellek harcar
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: gfxQuality() === 'low', powerPreference: 'high-performance' });
    this.renderer.debug.checkShaderErrors = false; // her program için hata dökümü istemek ilk kullanımı bekletir; hata olursa çizim zaten görünmez
    this._readQuality();
    this.renderer.setPixelRatio(this.maxPR);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = false; // render() çizimden önce bir kez kendisi günceller
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.3, 1400);
    this.skiers = new Map();
    this.boxMeshes = [];
    this.bullets = new Map();
    this.mapGroup = null;
    this.camYaw = 0;
    this.camShake = 0;
    this.camInit = false;
    this.time = 0;

    this.hemi = new THREE.HemisphereLight(0xdff0ff, 0x8fa6c0, 0.45);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.7);
    sun.position.set(60, 100, 40);
    sun.castShadow = true;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.4;
    this.scene.add(sun, sun.target);
    this.sun = sun;
    this._sizeShadow();
    this.sunDir = new THREE.Vector3(0.45, 0.75, 0.35).normalize();

    // gökyüzü kubbesi: tepede koyu mavi, ufukta açık, güneş parıltısı
    this.skyUni = { top: { value: new THREE.Color(0x2f7fe0) }, horizon: { value: new THREE.Color(0xcfe8ff) }, sunDir: { value: this.sunDir } };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.skyUni, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 c = mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.42));
          c = mix(c, horizon * 1.08, exp(-max(h, 0.0) * 14.0) * 0.55);   // ufuk pusu
          if (h < 0.0) c = horizon * (0.96 + h * 0.2);
          float s = max(dot(d, sunDir), 0.0);
          c += vec3(1.0, 0.9, 0.72) * (smoothstep(0.9993, 0.9997, s) * 6.0 + pow(s, 64.0) * 0.6 + pow(s, 6.0) * 0.18);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.sky = sky;
    this.scene.add(sky);

    this.shadowTex = canvasTex(64, 64, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(20,40,70,0.45)');
      gr.addColorStop(1, 'rgba(20,40,70,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, false);
    this.dotTex = canvasTex(32, 32, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.8)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, false);

    this.kurulum = 0;
    this.assets = new Assets(this.renderer);
    this.baseSunI = 2.7;
    this._initComposer();

    this._initParticles();
    this._initSnowfall();
    this.resize();
    window.addEventListener('resize', () => { this._sizeDirty = true; }); // render() uygular
  }

  _readQuality() {
    this.quality = gfxQuality();
    this.lowMem = lowMem();
    const prCap = { low: 1, mid: this.lowMem ? 1.25 : 1.5, high: this.lowMem ? 1.5 : 2 }[this.quality];
    this.maxPR = location.search.includes('lowres') ? 0.4 : Math.min(window.devicePixelRatio || 1, prCap);
    this.minPR = Math.min(this.maxPR, this.quality === 'low' ? 0.6 : 1);
  }
  // Mağazada kayakçı yakından ve durarak görülür: Yüksek'te ekranın kendi çözünürlüğünde çizilir (yarışta en çok 2 kat).
  // Telefon yetişemezse _adaptRes yine kademe kademe düşürür.
  _magazaCoz(acik) {
    this._readQuality();
    if (acik && this.quality === 'high' && !this.lowMem && this.maxPR >= 2) this.maxPR = Math.min(window.devicePixelRatio || 1, 3);
    this._ar = null; this._yeniPR = this.maxPR; // render() başında uygulanır
  }

  _sizeShadow() {
    const s = this.sun.shadow, sc = s.camera, low = this.quality === 'low';
    const SM = { low: 1024, mid: 1536, high: 2048 }[this.quality], SE = low ? 45 : 32;
    s.mapSize.set(SM, SM);
    // gölge haritası derinlik dokusuyla kurulur: yüzeyler gölgeyi 16 yerine 4 okumayla süzer (perf.js); olmazsa three.js kendi haritasını kurar
    try { this.golge = golgeKur(this.renderer, this.scene, this.sun, SM); } catch (e) { console.warn('gölge', e); this.golge = null; }
    if (!this.golge && s.map) { s.map.dispose(); s.map = null; } // yeni boyda yeniden oluşturulur
    this.shadowTexel = 2 * SE / SM; sc.left = -SE; sc.right = SE; sc.top = SE; sc.bottom = -SE; sc.near = 1; sc.far = 300;
    sc.updateProjectionMatrix();
  }

  // son işlem (perf.js): renk ayarı ve hız bulanıklığı orta ve yüksekte; parlama (güneş, buz parıltısı) yalnız yüksekte
  _initComposer() {
    if (this.composer) this.composer.dispose();
    this.composer = this.blur = null;
    if (this.quality !== 'low' && !location.search.includes('nobloom')) {
      this.composer = new Post(this.renderer, this.scene, this.camera, this.quality === 'high'); if (this.filmAyar && yeni('film')) this.composer.film(this.filmAyar);
      this.blur = this.composer.blur;
    }
    this._tonSec();
  }

  // film pozu AgX eğrisine göre ayarlı: yarış içinde Düşük'e geçilirse (son işlem yok) aynı eğri doğrudan uygulanır
  _tonSec() { this.renderer.toneMapping = this.filmAyar && !this.composer ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping; }

  // Grafik seviyesini oyun açıkken değiştirir. Yarışta (inRace) çözünürlük, gölge, efekt, gökyüzü ve kar hemen değişir;
  // haritanın ağaç/kaya sıklığı donma olmasın diye sonraki harita yüklemesinde değişir. Yarış dışında harita da hemen kurulur.
  setQuality(inRace) {
    this._readQuality();
    this._sizeShadow();
    this._initComposer();
    this._initSnowfall();
    this._setPR(this.maxPR);
    this._ar = null; this._perf = null; this._mapT = performance.now(); // gölgelendiriciler yeniden derlenirken takılma sayılmaz
    const A = this.assets;
    if (A.firGeos) A.buildFirs();
    A.dropOldSkies();
    if (!this.track) return;
    if (!inRace) { this.loadTrack(this.track); return; }
    if (this.scene.fog) this.scene.fog.density = (this.quality === 'low' ? 0.0009 : 0.00095) * (this.track.map.id === 'firtina' && yeni('karyagisi') ? 1.5 : 1);
    fogValley.x = yeni('vadisis') ? 0.45 : 0;
    const id = SKIES[this.track.map.id], g = this.mapGroup;
    if (id) A.promise.then(() => A.sky(id)).then((tex) => { if (tex && this.mapGroup === g) this._gokKup(tex); });
  }

  // Temas gölgesi (ortam gölgesi): ağaç ve kayaların dibinde yumuşak koyulaşma.
  // Ekran uzayı AO'nun telefon dostu karşılığı: karla nesnenin birleştiği yer "oturur".
  _buildContactAO(g, track, forest, hAt) {
    this.aoTex ||= canvasTex(64, 64, (c, w2, h2) => {
      const gr = c.createRadialGradient(w2 / 2, h2 / 2, 0, w2 / 2, h2 / 2, w2 / 2);
      gr.addColorStop(0, 'rgba(30,45,70,0.55)'); gr.addColorStop(0.45, 'rgba(30,45,70,0.32)'); gr.addColorStop(1, 'rgba(30,45,70,0)');
      c.fillStyle = gr; c.fillRect(0, 0, w2, h2);
    }, false);
    const items = [], fit = yeni('temas');
    for (const o of track.obstacles) items.push([o.x, o.z, o.rock ? o.r * 3.0 : 4.2]);
    for (const f of forest) if (!f.slope && f.y === undefined) items.push([f.x, f.z, (f.kind === 'young' ? 1.4 : 3.6) * f.s]);
    for (const d of this.decoRocks || []) items.push([d.x, d.z, d.s * 3.2]);
    if (fit) { // yapıların dibi de otursun: evler, telesiyej direkleri, kapı ayakları
      const at = (d) => track.samples[Math.max(0, Math.min(track.N - 1, Math.round(d / 2)))];
      if (yeni('evler')) for (const [d, lat, o] of track._houses || []) { const p = at(d), w = (o.w || 11) + 7, e = (o.d || 9) + 7; items.push([p.x + p.nx * lat, p.z + p.nz * lat, w * 1.25, e * 1.25, Math.atan2(p.tx, p.tz) - Math.PI / 2 * Math.sign(lat)]); }
      if (yeni('teles')) for (const t of (planLift(track).towers || []).slice(1, -1)) items.push([t.x, t.z, 6.5]);
      if (yeni('kapi')) for (const [d, q, w, e] of [[track.startD - START.back - 1.2, START_X, 2.4, 11], [track.finishD, track.half + 1.9, 5, 5]]) for (const sd of [-1, 1]) { const p = at(d); items.push([p.x + p.nx * sd * q, p.z + p.nz * sd * q, w, e, Math.atan2(p.tx, p.tz)]); }
    }
    if (!items.length) return;
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: this.aoTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, fog: true });
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3();
    const nr = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q2 = new THREE.Quaternion();
    items.forEach(([x, z, s, s2 = s, yaw = 0], k) => {
      if (fit) { // yamaçta düz durup yarısı kara gömülmesin: zeminin eğimine yatar
        const e = Math.max(0.6, Math.min(3, s * 0.3)); nr.set(hAt(x - e, z) - hAt(x + e, z), 2 * e, hAt(x, z - e) - hAt(x, z + e)).normalize();
        q.setFromUnitVectors(up, nr); if (yaw) q.multiply(q2.setFromAxisAngle(up, yaw));
      }
      m4.compose(v.set(x, hAt(x, z) + 0.05, z), q, sc.set(s, 1, s2)); im.setMatrixAt(k, m4);
    });
    im.renderOrder = 0;
    g.add(im);
  }

  // Ufukta katman katman sıradağlar: kameraya bağlı (gökyüzü gibi çok uzak), her katman havada biraz daha
  // mavimsi ve soluk (hava perspektifi). Zirveler karlı, sırtlarda güneş/gölge kabartması.
  _buildRanges(g, th) {
    const LAYERS = [
      { R: 1360, base: -260, h: [220, 520], haze: 0.74, seed: 5.1, sharp: 1.6 },
      { R: 1300, base: -240, h: [150, 380], haze: 0.58, seed: 11.7, sharp: 1.9 },
      { R: 1240, base: -230, h: [90, 260], haze: 0.42, seed: 23.3, sharp: 2.2 },
    ];
    const SEG = this.quality === 'low' ? 360 : 640, ROWS = 7;
    this.rangeUni = { uHz: { value: new THREE.Color(th.fog) }, uSunC: { value: new THREE.Color(1, 1, 1) } };
    const grp = new THREE.Group();
    LAYERS.forEach((L, li) => {
      const P = [], C = [], I = [], NRM = [], HZ = [];
      const ridge = (a) => {
        // çok oktavlı sırt + seyrek sivri zirveler
        let h = 0, amp = 1, f = 1;
        for (let o = 0; o < 5; o++) { h += (1 - Math.abs(Math.sin(a * f * 3.1 + L.seed * (o + 1)) * Math.cos(a * f * 1.7 + L.seed))) * amp; amp *= 0.5; f *= 2.3; }
        h = Math.pow(h / 1.9, L.sharp);
        return L.h[0] + (L.h[1] - L.h[0]) * Math.min(1, h);
      };
      for (let i = 0; i <= SEG; i++) {
        const a = (i / SEG) * Math.PI * 2;
        const top = ridge(a);
        // alt kısımlar sırtın yumuşatılmış hali: zirveler yalnız tepede sivri, etekler geniş (perde gibi dik duvar olmasın)
        let smooth = 0; for (let q = -4; q <= 4; q++) smooth += ridge(a + q * 0.012); smooth /= 9;
        const slope = (ridge(a + 0.01) - ridge(a - 0.01)) / (0.02 * L.R); // sırtın yan eğimi: kabartma ışığı için
        for (let j = 0; j < ROWS; j++) {
          const v = j / (ROWS - 1);
          // dağ yüzü: sırttan aşağı düzensiz yarıklar (kar oluğu / kaya kaburgası)
          const prof = smooth + (top - smooth) * Math.pow(v, 1.5);
          const y = L.base + v * prof;
          // kar olukları ve kaya kaburgaları: yalnız renkte, yumuşak (dikey perde çizgisi olmasın)
          const rib = (Math.sin(a * 140 + Math.sin(a * 23 + L.seed) * 2.5) * 0.6 + Math.sin(a * 61 + L.seed * 2) * 0.4) * (1 - v) * 0.5;
          const rr = L.R;
          P.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
          // renk: kar çizgisi zirve yüksekliğine göre, kaburgalarda kaya
          const snowLine = 0.55 + Math.sin(a * 23 + L.seed) * 0.08 - (top - L.h[0]) / (L.h[1] - L.h[0]) * 0.18;
          const isSnow = Math.min(1, Math.max(0, (v - snowLine - rib * 0.3) * 6));
          const lit = 0.78 + Math.max(-0.3, Math.min(0.3, -slope * 1.2 * v + rib * 0.3));
          const rock = [0.36, 0.4, 0.48], snw = [0.94, 0.96, 1.0];
          for (let c = 0; c < 3; c++) C.push((rock[c] + (snw[c] - rock[c]) * isSnow) * lit);
          HZ.push(L.haze * (0.75 + (1 - v) * 0.25));
          NRM.push(-Math.cos(a), 0, -Math.sin(a));
        }
      }
      for (let i = 0; i < SEG; i++) for (let j = 0; j < ROWS - 1; j++) {
        const a0 = i * ROWS + j, b0 = (i + 1) * ROWS + j;
        I.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      geo.setAttribute('aHz', new THREE.Float32BufferAttribute(HZ, 1));
      geo.setIndex(I);
      // pus rengi gökyüzü yüklenince değişir (uHz), güneş rengi zirvelere vurur (uSunC)
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: this.rangeUni, side: THREE.DoubleSide, depthWrite: true, vertexColors: true,
        vertexShader: 'attribute float aHz; varying vec3 vC; varying float vHz; void main(){ vC = color; vHz = aHz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 uHz; uniform vec3 uSunC; varying vec3 vC; varying float vHz;
          void main(){ vec3 c = vC * uSunC; gl_FragColor = vec4(mix(c, uHz, vHz), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      m.renderOrder = 5 - li; m.frustumCulled = false; // arazi/ağaçlardan sonra: önü kapalıysa derinlik testi çizimi keser
      grp.add(m);
    });
    g.add(grp);
    this.ranges = grp;
  }

  // Çit dışında, ratrağın pist kenarına ittiği kar yığınları: dalgalı, kesintili tümsek şerit
  // kayak oluğu kesiti (iz dokusu)
  _groove() {
    if (this.grooveTex) return this.grooveTex;
    this.grooveTex = canvasTex(64, 8, (c, w2, h2) => {
      // oluk kesiti: kenarlarda güneşte parlayan sıkışmış kar, ortada gölgeli yarık
      const g = c.createLinearGradient(0, 0, w2, 0);
      // iz ışık almadığından kenarı parlak beyaz olursa gölgede şerit gibi parlar: iz asıl olarak yarığın mavi gölgesidir
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.14, 'rgba(235,243,255,0.06)');
      g.addColorStop(0.28, 'rgba(120,148,196,0.3)'); g.addColorStop(0.45, 'rgba(78,108,164,0.58)');
      g.addColorStop(0.66, 'rgba(112,142,194,0.34)'); g.addColorStop(0.85, 'rgba(235,243,255,0.06)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w2, h2);
    }, false);
    this.grooveTex.wrapT = THREE.RepeatWrapping;
    return this.grooveTex;
  }

  // Pistte daha önce geçmiş kayakçıların bıraktığı eski izler: kıvrımlı oyma dönüş çiftleri (yalnız görsel)
  _buildOldTracks(g, track) {
    const { samples, N, half } = track;
    const hAt = track.heightAt;
    const r = rand(track.map.id.length * 53 + 11);
    const P = [], U = [];
    const I = [];
    const count = Math.round(N / 45), ALT = 2; // ALT: metrede bir ara nokta; iz kırık değil kavisli görünür
    for (let k = 0; k < count; k++) {
      const i0 = Math.floor(r() * (N - 80)), len = 30 + Math.floor(r() * 90);
      const lam = 26 + r() * 22, amp = lam * (0.06 + r() * 0.06), ph = r() * 6.28, c = (r() - 0.5) * (half - amp - 2) * 1.6;
      let d = 0;
      const base = P.length / 3;
      for (let j = 0; j <= len * ALT; j++) {
        const ji = Math.min(N - 2, i0 + Math.floor(j / ALT)), jf = (j % ALT) / ALT, A0 = samples[ji], B0 = samples[ji + 1], mx = (p) => A0[p] + (B0[p] - A0[p]) * jf;
        const sm = { x: mx('x'), z: mx('z'), tx: mx('tx'), tz: mx('tz'), nx: mx('nx'), nz: mx('nz') };
        const t = j * 2 / ALT;
        const lat = Math.max(-half + 1.5, Math.min(half - 1.5, c + amp * Math.sin(t * 6.2832 / lam + ph)));
        const dl = amp * 6.2832 / lam * Math.cos(t * 6.2832 / lam + ph);
        // izin yönü: rota yönü + yana kayma
        let dx = sm.tx * 2 + sm.nx * dl * 2, dz = sm.tz * 2 + sm.nz * dl * 2;
        const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        const cx = dz, cz = -dx;
        const x = sm.x + sm.nx * lat, z = sm.z + sm.nz * lat;
        if (j > 0) d += 2 / ALT;
        for (const sd of [1, -1]) {
          const ox = x + cx * 0.17 * sd, oz = z + cz * 0.17 * sd;
          P.push(ox + cx * 0.07, hAt(ox, oz) + 0.035, oz + cz * 0.07, ox - cx * 0.07, hAt(ox, oz) + 0.035, oz - cz * 0.07);
          U.push(0, d, 1, d);
        }
        if (j < len * ALT) { const b = base + j * 4; I.push(b, b + 1, b + 4, b + 1, b + 5, b + 4, b + 2, b + 3, b + 6, b + 3, b + 7, b + 6); }
      }
      const L0 = len * 2;
      for (let q = base * 2 + 1; q < U.length; q += 2) U[q] /= L0; // 0..1 boyunca
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    geo.setIndex(I);
    geo.computeBoundingSphere();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this._groove() }, uKur: kursuYeri }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 vUv, vP; varying float vD; void main(){ vUv = uv; vP = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uKur; varying vec2 vUv, vP; varying float vD;
        void main(){ vec4 c = texture2D(uMap, vec2(vUv.x, fract(vUv.y * 40.0) * 0.5));
          c.a *= 0.6 * smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.85, vUv.y) * smoothstep(110.0, 35.0, vD) * mix(1.0, smoothstep(2.8, 4.5, distance(vP, uKur.xy)), uKur.z); // kürsünün önünü kesmesin
          if (c.a < 0.01) discard; gl_FragColor = c;
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.name = 'eskiIzler';
    m.renderOrder = 1;
    g.add(m);
  }

  _buildSnowBanks(g, samples, half, hAt, N) {
    // Orta/Yüksek: çit dibinde rüzgârın biriktirdiği ince kar, piste bakan dik yüzlü ve yuvarlak tepeli yığın;
    // dipte hafif mavimsi gölge (köşe rengi). Düşük: eski sade kesit.
    const hiB = this.quality !== 'low';
    // ilk altı nokta çitin piste bakan yanı: kayakların savurup çite yığdığı kar (yüksekliği citKari; mavi kenar boyası da onun üstüne oturur)
    const IC = hiB ? CIT_KARI.length : 0;
    const OFF = hiB ? [...CIT_KARI.map((c) => c[0]), 0.8, 1.2, 1.7, 2.4, 3.4, 4.8, 6.4] : [0.7, 1.2, 2.0, 3.0, 4.3, 6.2];
    const PRO = hiB ? [...CIT_KARI.map((c) => c[1]), 0.64, 0.92, 1.0, 0.88, 0.54, 0.18, 0] : [0.1, 0.65, 0.97, 1.0, 0.5, 0.0];
    const SH = hiB ? [...CIT_KARI.map((c) => c[2]), 0.9, 0.98, 1.02, 1.02, 1.0, 0.97, 0.97] : null;
    const P = [], U = [], I = [], C = [];
    for (const side of [-1, 1]) {
      const pts = [];
      for (let i = 0; i < N; i++) {
        const sm = samples[i];
        const last = pts[pts.length - 1];
        const px = sm.x + sm.nx * side * (half + 0.4), pz = sm.z + sm.nz * side * (half + 0.4);
        if (last && ((px - last.px) * sm.tx + (pz - last.pz) * sm.tz) < 0.8) continue;
        pts.push({ sm, px, pz, i });
      }
      let u = 0;
      pts.forEach((pt, k) => {
        const sm = pt.sm;
        if (k > 0) u += Math.hypot(pt.px - pts[k - 1].px, pt.pz - pts[k - 1].pz);
        // yükseklik: uzun dalga + kısa düzensizlik, ara ara neredeyse kaybolur (doğal görünsün)
        const hgt = Math.max(0.1, 0.45 + vnoise(u * 0.045, side * 7.3) * 1.0 + vnoise(u * 0.21, side * 3.1) * 0.4 - 0.25);
        const b = P.length / 3;
        OFF.forEach((o, j) => {
          const x = sm.x + sm.nx * side * (half + o), z = sm.z + sm.nz * side * (half + o);
          // tümsekler yığın boyunca biraz düzensiz (kürek ve rüzgâr izi)
          const lump = hiB && j >= IC && j < OFF.length - 1 ? (vnoise(u * 0.6, j * 1.7 + side) - 0.5) * 0.18 * PRO[j] : 0;
          P.push(x, hAt(x, z) + (j < IC ? citKari(pt.i, side, j) : PRO[j] * hgt) + lump + (j === OFF.length - 1 ? -0.05 : 0), z);
          U.push(x / 9, z / 9);
          if (SH) C.push(SH[j] * 0.8, SH[j] * 0.83, SH[j] * 0.87); // tam beyaz güneşte düz görünür, kabartısı seçilmez
        });
        if (k < pts.length - 1) {
          const M = OFF.length;
          for (let j = 0; j < M - 1; j++) {
            const a0 = b + j, a1 = b + j + 1, c0 = a0 + M, c1 = a1 + M;
            if (side > 0) I.push(a0, a1, c0, a1, c1, c0); else I.push(a0, c0, a1, a1, c0, c1);
          }
        }
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    if (SH) geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    geo.setIndex(I);
    geo.computeVertexNormals();
    const A = this.assets;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, vertexColors: !!SH, map: A.snowDiff || null, normalMap: A.snowNor || null, normalScale: new THREE.Vector2(1.2, 1.2) });
    if (!A.snowDiff && A.promise) A.promise.then(() => { mat.map = A.snowDiff || null; mat.normalMap = A.snowNor || null; mat.needsUpdate = true; });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'karYigini';
    mesh.receiveShadow = true; mesh.castShadow = this.quality !== 'low';
    g.add(mesh);
  }

  // Yedek: dokular yüklenemezse kodla çizilen ağaç ve kayalar
  _placeSimpleNature(g, forest, obstTrees, rocks, hAt) {
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    // ----- ağaçlar ve kayalar -----
    if (!this.treeProtos) this.treeProtos = [buildSpruce(3), buildSpruce(8), buildSpruce(21)];
    const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const placeTrees = (spots) => {
      this.treeProtos.forEach((geo, pi) => {
        const list = spots.filter((_, k) => k % 3 === pi);
        if (!list.length) return;
        const im = new THREE.InstancedMesh(geo, treeMat, list.length);
        list.forEach((t, k) => {
          q.setFromAxisAngle(_v.set(0, 1, 0), t.rot);
          m4.compose(_v.set(t.x, (t.y ?? hAt(t.x, t.z)) - 0.3, t.z), q, new THREE.Vector3(t.s, t.s * (0.9 + (k % 5) * 0.06), t.s));
          im.setMatrixAt(k, m4);
        });
        im.castShadow = true;
        g.add(im);
      });
    };
    placeTrees(forest);
    // rota içindeki engel ağaçları
    placeTrees(obstTrees);
    // kayalar
    if (rocks.length) {
      if (!this.rockProtos) this.rockProtos = [buildRock(1), buildRock(2), buildRock(3)];
      const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
      this.rockProtos.forEach((geo, pi) => {
        const list = rocks.filter((_, k) => k % 3 === pi);
        if (!list.length) return;
        const im = new THREE.InstancedMesh(geo, rockMat, list.length);
        list.forEach((o, k) => {
          q.setFromAxisAngle(_v.set(0, 1, 0), o.rot);
          m4.compose(_v.set(o.x, hAt(o.x, o.z) + o.r * 0.2, o.z), q, new THREE.Vector3(o.r * 1.1, o.r * 0.95, o.r * 1.1));
          im.setMatrixAt(k, m4);
        });
        im.castShadow = true; im.receiveShadow = true;
        g.add(im);
      });
    }

  }

  // Gerçek ladin görselleri (çapraz yüzeyler) ve taranmış kaya modeli
  _placeRealNature(g, forest, obstTrees, rocks, hAt) {
    const A = this.assets;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const place = (spots, scaleK, shadow = true, one = -1) => { // one: hepsi tek görselle (tek çizim)
      const out = [];
      A.treeGeos.forEach((geo, pi) => {
        const list = one < 0 ? spots.filter((_, k) => k % 3 === pi) : one === pi ? spots : [];
        if (!list.length) return;
        const im = new THREE.InstancedMesh(geo, A.treeMat, list.length);
        list.forEach((t, k) => {
          q.setFromAxisAngle(_v.set(0, 1, 0), t.rot);
          const s = t.s * scaleK * (one >= 0 ? TREE_KAT[pi] : pi === 2 ? 1.2 : 1); // one: aynı yerdeki 3D ağaçla değişir, boyu tutsun
          sc.set(s, s * (0.92 + (k % 5) * 0.04), s);
          m4.compose(_v.set(t.x, (t.y ?? hAt(t.x, t.z)) - 0.15, t.z), q, sc);
          im.setMatrixAt(k, m4);
        });
        im.castShadow = shadow; im.name = 'agacKart';
        g.add(im); out.push(im);
      });
      return out;
    };
    this.firLod = [];
    // rotaya yakın ağaçlar gerçek 3D ladin (dal kartları + gövde), uzaktakiler hafif görsel kart
    if (A.firGeos) {
      const near = forest.filter((t) => t.near);
      place(forest.filter((t) => !t.near && !t.slope), 1.45);
      const cs = A.treeKinds ? 100 : 70; // Yüksek'te ağaç çok: hücre biraz büyük ki çizim çağrısı artmasın
      // hücrelere bölünür: her parça kendi sınır küresiyle görüş dışındaysa (ve gölge kutusu dışındaysa) hiç çizilmez
      const cells = (spots) => {
        const m = new Map();
        for (const t of spots) { const key = Math.floor(t.x / cs) + ',' + Math.floor(t.z / cs); if (!m.has(key)) m.set(key, []); m.get(key).push(t); }
        return [...m.values()];
      };
      // yamaç ormanı hücre hücre: görüş dışındaki öbek hiç çizilmez, gölge atmaz
      { const m = new Map(); for (const t of forest) if (t.slope) { const key = Math.floor(t.x / 300) + ',' + Math.floor(t.z / 300); if (!m.has(key)) m.set(key, []); m.get(key).push(t); } for (const c of m.values()) place(c, 1.45, false); }
      const tint = new THREE.Color();
      const placeFir = (spots, H, all, lod = false) => cells(spots).forEach((cellSpots, ci) => {
        const hi = [];
        // Yüksek'te her hücre üç ladinin ikisini kullanır (hücreden hücreye değişir): daha az çizim çağrısı
        const geos = A.treeKinds && all.length === 3 ? [all[ci % 3], all[(ci + 1) % 3]] : all;
        geos.forEach((pair, pi) => {
          const list = cellSpots.filter((_, k) => k % geos.length === pi);
          if (!list.length) return;
          const dead = !pair.foliage;
          const parts = dead ? [new THREE.InstancedMesh(pair, A.deadMat, list.length)] : [new THREE.InstancedMesh(pair.foliage, A.fir.foliage, list.length), new THREE.InstancedMesh(pair.trunk, A.fir.trunk, list.length)];
          list.forEach((t, k) => {
            q.setFromAxisAngle(_v.set(0, 1, 0), t.rot);
            const s = t.s * H / 10;
            sc.set(s, s * (0.92 + (k % 5) * 0.04), s);
            m4.compose(_v.set(t.x, (t.y ?? hAt(t.x, t.z)) - 0.2, t.z), q, sc);
            for (const im of parts) im.setMatrixAt(k, m4);
            // Yüksek: her ağaç biraz farklı yeşil (çam daha sıcak), tekrar hissi kalmasın
            if (A.treeKinds && !dead) { const v = ((t.rot * 7.3) % 1), w = t.kind === 'pine' ? 0.1 : 0; parts[0].setColorAt(k, tint.setRGB(0.88 + v * 0.2 + w, 0.92 + v * 0.12 + w * 0.5, 0.86 + v * 0.18 - w)); if (w) parts[1].setColorAt(k, tint.setRGB(1.7, 1.25, 0.95)); else if (A.treeKinds) parts[1].setColorAt(k, tint.setRGB(1, 1, 1)); }
          });
          // yaprak gölgesi (alfa kesmeli ikinci çizim) pahalı: yalnız rota üstündeki ağaçlar gölge atar
          if (!dead) { parts[0].castShadow = H < 12; parts[0].receiveShadow = false; }
          parts[parts.length - 1].castShadow = true;
          for (const im of parts) { im.computeBoundingSphere(); im.name = 'agac3d'; g.add(im); hi.push(im); }
        });
        if (lod) { // çok uzaktaki hücre 3D yerine görsel kartla çizilir (bkz. _stepFirLod)
          const lo = place(cellSpots, H / 10.7, false, ci % 3), c = hi[0].boundingSphere;
          for (const im of lo) im.visible = false;
          this.firLod.push({ x: c.center.x, z: c.center.z, r: c.radius, hi, lo, far: false });
        }
      });
      const K = A.treeKinds, HN = 10.7 * 1.45;
      if (K) {
        const of = (kd) => near.filter((t) => t.kind === kd);
        placeFir(of('fir'), HN, A.firGeos, true);
        placeFir(of('pine'), HN * 0.95, K.pine, true);
        placeFir(of('young'), HN * 0.3, K.young, true);
        placeFir(of('dead'), HN * 0.7, K.dead);
      } else placeFir(near, HN, A.firGeos);
      placeFir(obstTrees, 10.7, A.firGeos);
      this._firCount = near.length + obstTrees.length; this.agacYer = near.concat(obstTrees); // ana menü kayakçının arkası açık rampayı arar
    } else {
      place(forest, 1.45);
      place(obstTrees, 1.0);
    }
    if (rocks.length) {
      // kaya türleri: her biri ayrı renk ve biçim, karla örtülmez (kolay görünsün)
      const T = this.quality !== 'low' && A.taslar, R = !T && A.rocks && A.rocks.length ? A.rocks : null;
      const hiR = this.quality !== 'low';
      if (T) { // taranmış, karı pişmiş kayalar: tür başına renk (yassı kaya sıcak tonda kalır, üstünden atlanır)
        const mk = (...c) => kayaMalzeme(T.T, A.rockDiff, c), [t0, t1, t2, y, b0, b1] = T.geo;
        this.rockT ||= { boulder: [[t0, t1, t2], mk(1.0, 1.04, 1.12)], spire: [[t0, t2], mk(0.62, 0.66, 0.76)], slab: [[y], mk(1.75, 1.22, 0.78)], ice: [[b0, b1], buzMalzeme(T.T)] };
      }
      if (!this.rockKindMats || this.rockKindHi !== hiR) {
        this.rockKindHi = hiR;
        // taranmış kaya dokusu + türün rengi (oyunda ayırt edilsin) + üstte ince kar örtüsü
        const mk = (color, src, o = {}, snow = 0.6, sat = 0.15) => addSnowCap(new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, color, roughness: 0.85, metalness: 0, ...o }), snow, sat, !!R);
        const base = A.rockMat;
        this.rockKindMats = {
          boulder: R ? R.map((r) => mk(hiR ? 0xc2c8d2 : 0xb4bccb, r)) : [mk(0x8c8f98, base)],
          spire: R ? R.map((r) => mk(hiR ? 0x858c9a : 0x6a7080, r, { roughness: 0.7 }, 0.45)) : [mk(0x4b4f5a, base, { roughness: 0.7 })],
          // yassı kaya: Orta/Yüksek'te doğal kumtaşı tonu (yine sıcak renkli, önündeki sarı okla ayırt edilir)
          slab: R ? R.map((r) => (hiR ? mk(0xd8b48e, r, { roughness: 0.9 }, -9, 0.6) : mk(0xd09060, r, { roughness: 0.9 }, 0.35, 1))) : [mk(0xb07a4f, base)],
          // transmission kullanma: buz görünürken three.js bütün sahneyi ikinci kez çizer
          ice: [new THREE.MeshPhysicalMaterial({ color: 0x7fd3ff, roughness: 0.08, metalness: 0, clearcoat: 1, emissive: 0x0b3550, emissiveIntensity: 0.6 })],
        };
      }
      for (const kind of ['boulder', 'spire', 'slab', 'ice']) {
        const all = rocks.filter((o) => (o.kind || 'boulder') === kind);
        if (!all.length) continue;
        const TK = T && this.rockT[kind], mats = TK ? TK[0] : this.rockKindMats[kind];
        for (let vi = 0; vi < mats.length; vi++) {
        const list = all.filter((_, k) => k % mats.length === vi);
        if (!list.length) continue;
        const geo = kind === 'ice' && !TK ? (this.iceGeo ||= new THREE.IcosahedronGeometry(1, 0).translate(0, 0.75, 0)) : TK ? TK[0][vi] : R ? R[vi].geo : A.rockGeo;
        const im = new THREE.InstancedMesh(geo, TK ? TK[1] : mats[vi], list.length);
        list.forEach((o, k) => {
          q.setFromEuler(new THREE.Euler(0, o.rot, (k % 3 - 1) * 0.1));
          // görünen yükseklik çarpışma yüksekliğiyle (o.h) aynı: üstünden atlayınca değmiş gibi görünmesin
          if (!geo.boundingBox) geo.computeBoundingBox();
          const top = geo.boundingBox.max.y, sink = kind === 'slab' ? 0.05 : 0.15;
          const sy = ((o.h || 1) + sink) / top;
          if (kind === 'spire') sc.set(o.r * 1.0, sy, o.r * 1.0);
          else if (kind === 'slab') sc.set(o.r * 1.15, sy, o.r * 1.15);
          else if (kind === 'ice') sc.set(o.r * 1.05, sy, o.r * 1.05);
          else sc.set(o.r * 1.15, sy, o.r * 1.15);
          m4.compose(_v.set(o.x, hAt(o.x, o.z) - sink, o.z), q, sc);
          im.setMatrixAt(k, m4);
        });
        im.castShadow = true; im.receiveShadow = true;
        // pistteki kayalar haritanın tamamında tek ağdı: görüş dışındakiler de hem sahnede hem gölgede çiziliyordu (karede 75 bin üçgen).
        // 40 m'lik öbeklere ayrılır, perf.js bunları tek çizimde yalnız görünenleriyle toplar
        if (kind === 'ice' && !TK) g.add(im); else { im.name = 'engelKaya'; this._addCells(g, im, 40); }
        // yassı kaya: önünde zıplama işareti (sarı ok)
        if (kind === 'slab') {
          const tex = this.jumpTex ||= canvasTex(128, 128, (c, w, h) => {
            c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(255,205,40,0.95)';
            c.beginPath(); c.moveTo(w * 0.5, h * 0.1); c.lineTo(w * 0.9, h * 0.55); c.lineTo(w * 0.65, h * 0.55); c.lineTo(w * 0.65, h * 0.9); c.lineTo(w * 0.35, h * 0.9); c.lineTo(w * 0.35, h * 0.55); c.lineTo(w * 0.1, h * 0.55); c.closePath(); c.fill();
          });
          const mm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
          const arr = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), mm, list.length);
          list.forEach((o, k) => {
            const loc = this.track ? this._trackDir(o.x, o.z) : 0;
            q.setFromAxisAngle(_v.set(0, 1, 0), loc + Math.PI);
            const bx = o.x - Math.sin(loc) * (o.r + 3.5), bz = o.z - Math.cos(loc) * (o.r + 3.5);
            m4.compose(_v.set(bx, hAt(bx, bz) + 0.06, bz), q, sc.set(1, 1, 1));
            arr.setMatrixAt(k, m4);
          });
          g.add(arr);
        }
        }
      }
    }
    if (this.quality !== 'low') this._placeSnowDetails(g, forest, obstTrees, rocks, hAt);
    // dekor: orman içinde yarı gömülü, üstü karla örtülü taranmış kayalar (yalnız görsel, rota dışında)
    const TR = this.quality !== 'low' && A.taslar ? A.taslar.geo.slice(0, 3).map((geo) => ({ geo })) : null; if (TR) this.susMat ||= kayaMalzeme(A.taslar.T, A.rockDiff, [0.9, 0.93, 1.0]);
    if ((TR || A.rocks && A.rocks.length) && this.decoRocks) {
      const R = TR || A.rocks;
      for (const r of R) { addFarIndex(r.geo, 9); r.geo.userData.uzakR = 41; } // uzaktaki kaya dörtte bir üçgenle çizilir (perf.js CullBatch)
      if (!TR) this.decoMats ||= R.map((r) => addSnowCap(new THREE.MeshStandardMaterial({ map: r.map, normalMap: r.normalMap, color: 0x9aa2b0, roughness: 0.9, metalness: 0 }), 0.9, 0.1, true));
      R.forEach((r, vi) => {
        const list = this.decoRocks.filter((_, k) => k % R.length === vi);
        if (!list.length) return;
        const im = new THREE.InstancedMesh(r.geo, TR ? this.susMat : this.decoMats[vi], list.length);
        list.forEach((o, k) => {
          q.setFromEuler(new THREE.Euler((k % 3 - 1) * 0.15, o.rot, (k % 2 - 0.5) * 0.2));
          sc.set(o.s, o.s * (0.6 + (k % 4) * 0.12), o.s);
          m4.compose(_v.set(o.x, hAt(o.x, o.z) - o.s * 0.3, o.z), q, sc);
          im.setMatrixAt(k, m4);
        });
        im.castShadow = false; im.receiveShadow = true; // dipteki yumuşak gölge lekesi yeterli
        im.name = 'susKaya';
        this._addCells(g, im);
      });
    }
    if ((TR || A.rocks && A.rocks.length) && this.cliffRocks && this.cliffRocks.length) {
      const R = TR || A.rocks;
      for (const r of R) { addFarIndex(r.geo, 9); r.geo.userData.uzakR = 41; }
      if (!TR) this.cliffMats ||= R.map((r) => addSnowCap(new THREE.MeshStandardMaterial({ map: r.map, normalMap: r.normalMap, color: 0xb4bac4, roughness: 0.92, metalness: 0 }), 0.85, 0.1, true));
      R.forEach((r, vi) => {
        const list = this.cliffRocks.filter((_, k) => k % R.length === vi);
        if (!list.length) return;
        const im = new THREE.InstancedMesh(r.geo, TR ? this.susMat : this.cliffMats[vi], list.length);
        list.forEach((o, k) => {
          // yamaca yaslanık: biraz eğik, yarısı toprağa gömülü, yatayda geniş
          q.setFromEuler(new THREE.Euler((k % 3 - 1) * 0.3, o.rot, (k % 2 - 0.5) * 0.4));
          sc.set(o.s * 1.3, o.s * (0.7 + (k % 4) * 0.15), o.s);
          m4.compose(_v.set(o.x, hAt(o.x, o.z) - o.s * 0.35, o.z), q, sc);
          im.setMatrixAt(k, m4);
        });
        im.name = 'yamacKaya';
        im.castShadow = false; im.receiveShadow = true;
        this._addCells(g, im);
      });
    }
  }

  // 3D ağaç hücresi kameraya LODD'den uzaksa görsel karta geçer; sınırda gidip gelmesin diye 15 m pay var
  _stepFirLod() {
    const c = this.camera.position;
    for (const [m, gor] of (this.mapGroup && this.mapGroup.userData.yakin) || []) { const s = m.boundingSphere; m.visible = Math.hypot(s.center.x - c.x, s.center.z - c.z) - s.radius < gor; }
    for (const l of this.firLod || []) {
      const d = Math.hypot(l.x - c.x, l.z - c.z) - l.r, far = d > LODD - (l.far ? 15 : 0);
      if (far === l.far) continue;
      l.far = far;
      for (const m of l.hi) m.visible = !far;
      for (const m of l.lo) m.visible = far;
    }
  }

  // yarışçı bitişi geçince konfeti
  celebrate() { if (this.gate) this.gate.celebrate(); }
  startCount(n) { if (this.gate) this.gate.count(n); } // 3-2-1: çıkış lambaları tek tek kırmızı yanar
  openGates() { if (this.gate) this.gate.open(); } // yarış başlayınca kapaklar devrilir

  // Çok kopyalı ağı bölge bölge ayırır: görüş dışındaki bölge hiç çizilmez (görüntü aynı kalır)
  // gor: bu uzaklıktan sonra bir pikselden küçük kalan ince ayrıntı hiç çizilmez
  _addCells(g, im, size = 250, gor = 0) {
    const cells = new Map(), M = im.instanceMatrix.array;
    for (let i = 0; i < im.count; i++) {
      const key = Math.floor(M[i * 16 + 12] / size) + ',' + Math.floor(M[i * 16 + 14] / size);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(i);
    }
    const m = new THREE.Matrix4(), c = new THREE.Color();
    for (const ids of cells.values()) {
      const part = new THREE.InstancedMesh(im.geometry, im.material, ids.length);
      ids.forEach((i, k) => { im.getMatrixAt(i, m); part.setMatrixAt(k, m); if (im.instanceColor) { im.getColorAt(i, c); part.setColorAt(k, c); } });
      part.name = im.name; part.castShadow = im.castShadow; part.receiveShadow = im.receiveShadow;
      part.computeBoundingSphere();
      g.add(part); if (gor) (g.userData.yakin ||= []).push([part, gor]);
    }
    im.dispose();
  }

  // Kayaların ve yakın ağaçların dibinde biriken kar yığını (yokuş yukarı tarafta yüksek), pist kenarında kardan çıkan küçük taş uçları (yalnız görsel)
  _placeSnowDetails(g, forest, obstTrees, rocks, hAt) {
    const A = this.assets, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), sc = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const settle = (x, z, rot) => { // yere yatık yönelim
      n.set(hAt(x - 1, z) - hAt(x + 1, z), 2, hAt(x, z - 1) - hAt(x, z + 1)).normalize();
      return q.setFromUnitVectors(up, n).multiply(qy.setFromAxisAngle(up, rot));
    };
    if (!this.collarMat) {
      const m = this.collarMat = new THREE.MeshStandardMaterial({ map: A.snowDiff, normalMap: A.snowNor, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.9, metalness: 0, vertexColors: true, transparent: true });
      // kenar düz bir çember gibi bitmez: iz dokusunun yüksekliğiyle parça parça dağılır, çukurları mavimsi kalır
      if (A.pistIz) { m.defines = { ...m.defines, KAR_DIBI: 1 }; m.onBeforeCompile = (sh) => {
        sh.uniforms.izMap = { value: A.pistIz };
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D izMap;').replace('#include <color_fragment>', `#include <color_fragment>
          float kd = texture2D( izMap, vMapUv.yx * vec2( 0.9, 0.31 ) ).b * 0.6 + texture2D( izMap, vMapUv * vec2( 1.7, 0.6 ) + 0.37 ).b * 0.4;
          diffuseColor.rgb *= mix( vec3( 0.42, 0.53, 0.68 ), vec3( 0.71, 0.75, 0.81 ), smoothstep( 0.28, 0.66, kd ) );
          diffuseColor.a = smoothstep( 0.0, 0.8, vColor.a * 1.35 - ( 1.0 - smoothstep( 0.3, 0.7, kd ) ) * 0.45 );`);
      }; }
    }
    this.collarGeo ||= buildSnowPile();
    const spots = [];
    // kaya: yığın yüksekliği kayanın dörtte birini geçmez, kahverengi üstü uzaktan seçilsin
    for (const o of rocks) if (o.kind !== 'ice' || (this.quality !== 'low' && A.taslar)) spots.push([o.x, o.z, o.r * 1.02, (o.h || 1) * (o.kind === 'ice' ? 0.45 : 0.6), 0.97]);
    for (const t of obstTrees) spots.push([t.x, t.z, 1.35 * t.s, 1.5 * t.s, 0.97]);
    for (const t of forest) if (t.near && t.off < 18 && t.kind !== 'young') spots.push([t.x, t.z, 1.7 * t.s, 2.1 * t.s, 1]);
    if (spots.length) {
      const im = new THREE.InstancedMesh(this.collarGeo, this.collarMat, spots.length), c = new THREE.Color();
      spots.forEach(([x, z, s, h, tone], k) => {
        settle(x, z, 0); // yığının yüksek yanı yokuş yukarı bakar
        im.setMatrixAt(k, m4.compose(_v.set(x, hAt(x, z), z), settle(x, z, Math.atan2(n.x, n.z)), sc.set(s, h, s)));
        im.setColorAt(k, c.setRGB(tone, tone + (1 - tone) * 0.5, 1)); // pistteki sıkışmış karın hafif mavisi
      });
      im.receiveShadow = true; im.name = 'karHalkasi'; this._addCells(g, im, 125, 150);
    }
    if (!A.rockMat) return;
    const { samples, N, half } = this.track, r = rand(N * 3 + 17);
    if (!this.stoneGeo) {
      const geo = new THREE.IcosahedronGeometry(1, 1), P = geo.attributes.position;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.78 + 0.4 * vnoise(x * 1.7 + 5, y * 1.7 + z * 2.3 + 9); P.setXYZ(i, x * k * 1.25, y * k * 0.8, z * k); }
      geo.computeVertexNormals(); this.stoneGeo = geo;
      this.stoneMat = addSnowCap(new THREE.MeshStandardMaterial({ map: A.rockDiff, color: 0xd8dce4, roughness: 0.95, metalness: 0 }), 0.75, 0.6);
    }
    // öbek öbek: bir merkez çevresinde 2-6 taş, hepsi çitin dışında
    const st = [];
    for (let k = 0; k < Math.round(N / 14); k++) {
      const s = samples[Math.floor(r() * N)], side = r() < 0.5 ? -1 : 1, lat = half + 7 + Math.pow(r(), 1.5) * 16;
      for (let j = 0, m = 2 + Math.floor(r() * 5); j < m; j++) {
        const l = side * (lat + (r() - 0.5) * 3), a = (r() - 0.5) * 4;
        st.push([s.x + s.nx * l + s.tx * a, s.z + s.nz * l + s.tz * a, 0.16 + Math.pow(r(), 2) * 0.55, r() * 6.28]);
      }
    }
    const im = new THREE.InstancedMesh(this.stoneGeo, this.stoneMat, st.length);
    st.forEach(([x, z, s, rot], k) => im.setMatrixAt(k, m4.compose(_v.set(x, hAt(x, z) + s * 0.1, z), settle(x, z, rot), sc.set(s, s, s))));
    im.receiveShadow = true; im.name = 'tasUcu'; this._addCells(g, im, 250, 190);
  }

  _trackDir(x, z) {
    const S = this.track.samples;
    let best = 0, bd = Infinity;
    for (let i = 0; i < S.length; i += 3) { const d = (S[i].x - x) ** 2 + (S[i].z - z) ** 2; if (d < bd) { bd = d; best = i; } }
    return Math.atan2(S[best].tx, S[best].tz);
  }

  _paintMat() { return (this.paintMat ||= paintMaterial(this.assets)); }

  // ---------------- Rampalar ----------------
  _buildRamps(g, track) {
    const A = this.assets;
    const base = track.groundAt || track.heightAt;
    if (yeni('rampa')) { buildRampSet(g, track, A, base, this._paintMat(), this.quality === 'high'); return; }
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf6f9ff, roughness: 0.85, metalness: 0, map: A.snowDiff || null, normalMap: A.snowNor || null });
    // yan duvarlar gölgede kalmış sıkışık kar tonunda (mavimsi): rampa beyaz pistten ayrışır
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x8fb0d6, roughness: 0.95, metalness: 0, map: A.snowDiff || null });
    // park rampası işaretleri: üst kenarlarda mavi boya şeridi, yüzeyde turuncu oklar
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x1f6fff, roughness: 0.6, emissive: 0x05205a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const lipMat = new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.5, emissive: 0x401000 });
    const flagMat = new THREE.MeshStandardMaterial({ color: 0x1d7bf2, roughness: 0.6, side: THREE.DoubleSide });
    // dokular henüz yüklenmediyse yüklenince kar dokusunu giydir
    if (!A.snowDiff && A.promise) A.promise.then(() => {
      snowMat.map = A.snowDiff || null; snowMat.normalMap = A.snowNor || null; sideMat.map = A.snowDiff || null;
      snowMat.needsUpdate = true; sideMat.needsUpdate = true;
    });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5 });
    for (const rp of track.ramps || []) {
      const NU = 20, NV = 6;
      const P = (u, w, top) => {
        const x = rp.x0 + rp.dx * u + rp.dz * w, z = rp.z0 + rp.dz * u - rp.dx * w;
        return [x, base(x, z) + (top ? rp.H * Math.pow(u / rp.len, 1.7) + 0.02 : -0.3), z];
      };
      // üst yüzey
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
        const u = rp.len * i / NU, w = rp.w * (j / NV - 0.5);
        pos.push(...P(u, w, true)); uv.push(w / 6, u / 6);
      }
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
        const a = i * (NV + 1) + j, b = a + NV + 1, c = a + 1, d = b + 1;
        idx.push(a, b, c, c, b, d); // yukarı bakan yüz (önceki sıra yüzeyi ters çeviriyordu: içi görünüyordu)
      }
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      tg.setIndex(idx); tg.computeVertexNormals();
      const top = new THREE.Mesh(tg, snowMat);
      top.receiveShadow = true; top.castShadow = true;
      g.add(top);
      // yanlar ve arka yüz
      const sp = [], si = [];
      const quad = (a, b, c, d) => { const o = sp.length / 3; sp.push(...a, ...b, ...c, ...d); si.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); };
      for (const j of [0, NV]) {
        const w = rp.w * (j / NV - 0.5);
        for (let i = 0; i < NU; i++) {
          const u0 = rp.len * i / NU, u1 = rp.len * (i + 1) / NU;
          quad(P(u0, w, true), P(u0, w, false), P(u1, w, true), P(u1, w, false));
        }
      }
      for (let j = 0; j < NV; j++) {
        const w0 = rp.w * (j / NV - 0.5), w1 = rp.w * ((j + 1) / NV - 0.5);
        quad(P(rp.len, w0, true), P(rp.len, w0, false), P(rp.len, w1, true), P(rp.len, w1, false));
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
      sg.setAttribute('uv', new THREE.Float32BufferAttribute(sp.map((v, k) => (k % 3 === 1 ? 0 : v / 6)).filter((_, k) => k % 3 !== 1), 2));
      sg.setIndex(si); sg.computeVertexNormals();
      const side = new THREE.Mesh(sg, sideMat);
      side.material.side = THREE.DoubleSide;
      g.add(side);
      // üst kenarlarda boya şeridi + ortada iki kalın ok (kalkış yönü)
      {
        const ep = [], ei = [];
        const strip = (w0, w1, u0, u1, n) => {
          const o = ep.length / 3;
          for (let i = 0; i <= n; i++) {
            const u = u0 + (u1 - u0) * i / n;
            const a = P(u, w0, true), b = P(u, w1, true);
            ep.push(a[0], a[1] + 0.03, a[2], b[0], b[1] + 0.03, b[2]);
          }
          for (let i = 0; i < n; i++) { const a = o + i * 2; ei.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
        };
        const hw = rp.w / 2;
        strip(-hw, -hw + 0.35, 0, rp.len, NU); strip(hw - 0.35, hw, 0, rp.len, NU);
        for (const uc of [rp.len * 0.35, rp.len * 0.65]) { // ok: iki kol
          for (const s of [-1, 1]) {
            const o = ep.length / 3;
            const tip = P(uc + 1.1, 0, true), base1 = P(uc - 0.4, s * 1.5, true), base2 = P(uc + 0.1, s * 1.5, true), tip2 = P(uc + 1.6, 0, true);
            ep.push(tip[0], tip[1] + 0.03, tip[2], base1[0], base1[1] + 0.03, base1[2], tip2[0], tip2[1] + 0.03, tip2[2], base2[0], base2[1] + 0.03, base2[2]);
            ei.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
          }
        }
        const eg = new THREE.BufferGeometry();
        eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
        eg.setIndex(ei); eg.computeVertexNormals();
        const em = new THREE.Mesh(eg, edgeMat);
        em.material.side = THREE.DoubleSide;
        g.add(em);
      }
      // dudakta turuncu şerit, iki yanda mavi bayraklı direk
      const lip = new THREE.Mesh(new THREE.BoxGeometry(rp.w, 0.08, 0.35), lipMat);
      const L = P(rp.len - 0.15, 0, true);
      lip.position.set(L[0], L[1] + 0.02, L[2]);
      lip.rotation.y = Math.atan2(rp.dx, rp.dz);
      lip.rotation.x = -Math.atan(1.7 * rp.H / rp.len);
      g.add(lip);
      for (const sgn of [-1, 1]) {
        const b = P(rp.len, sgn * (rp.w / 2 + 0.6), false);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, rp.H + 2.5, 6), poleMat);
        pole.position.set(b[0], b[1] + (rp.H + 2.5) / 2 + 0.3, b[2]);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), flagMat);
        flag.position.set(b[0] - rp.dx * 0.45, b[1] + rp.H + 2.4, b[2] - rp.dz * 0.45);
        flag.rotation.y = Math.atan2(rp.dx, rp.dz) + Math.PI / 2;
        g.add(pole, flag);
      }
    }
  }

  // ---------------- Altınlar ----------------
  _buildCoins(g, track) {
    const coins = track.coins || [];
    this.coinMesh = this.coinsUzak = null;
    if (!coins.length) return;
    const hi = yeni('altin'), uT = { value: 0 }, uBase = { value: 0 };
    const geo = hi ? (this.coinGeo ||= coinGeometry()) : new THREE.CylinderGeometry(0.6, 0.6, 0.14, 22).rotateX(Math.PI / 2);
    const mat = hi ? coinMaterial(uT, uBase) : new THREE.MeshStandardMaterial({ color: 0xffc228, metalness: 0.9, roughness: 0.22, emissive: 0x6a4300, emissiveIntensity: 0.9 });
    if (!hi) mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = uT; sh.uniforms.uBase = uBase;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT, uBase;\nmat3 coinRot(){ float a = uT * 3.0 + (float(gl_InstanceID) + uBase) * 0.37; float c = cos(a), s = sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = coinRot() * objectNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = coinRot() * transformed;');
    };
    const im = new THREE.InstancedMesh(geo, mat, coins.length);
    const m4 = new THREE.Matrix4();
    coins.forEach((c, i) => { m4.makeTranslation(c.x, c.y, c.z); im.setMatrixAt(i, m4); });
    im.castShadow = false;
    g.add(im); im.name = 'altin';
    this.coins = new RangeBatch(im, uBase, 0.8, hi ? 4 : 16); // yakın/uzak ayrımı dörderli öbeklerle: on altılı öbek iki altın dizisini birden kapsıyor
    // 60 metreden uzaktaki altın (ekranda en çok 11 piksel) sade ağla çizilir; yakındakinin tam hâli onun üstünü örter
    this.coinsUzak = null;
    if (hi) {
      const uBase2 = { value: 0 }, lo = new THREE.InstancedMesh(this.coinGeoSade ||= coinGeometry(true), coinMaterial(uT, uBase2, mat), coins.length);
      lo.instanceMatrix.array.set(im.instanceMatrix.array); lo.castShadow = false; lo.name = 'altinUzak'; g.add(lo);
      this.coinsUzak = new RangeBatch(lo, uBase2, 0.8);
    }
    this.coinMesh = im; this.coinT = uT; this.coinData = coins;
  }
  hideCoin(i) {
    if (!this.coinMesh) return;
    const c = this.coinData[i];
    this.coins.hide(i); if (this.coinsUzak) this.coinsUzak.hide(i);
    this.emit(c.x, c.y - this._h(c.x, c.z), c.z, 6, { color: 0xffd24a, speed: 4, up: 3, life: 0.4 });
  }

  // gökyüzü kubbesinden çevre ışığı (fotoğraf yüklenene kadar)
  _updateEnv() {
    if (!this.pmrem) this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const es = new THREE.Scene();
    const sky = this.sky.clone();
    sky.position.set(0, 0, 0);
    es.add(sky);
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(es, 0.04, 1, 3000);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.75;
  }

  // Gökyüzü fotoğrafını küpe çevirir, fotoğrafın ekran kartı kopyasını bırakır. three.js bunu kendisi yapınca küpün altı
  // yüzüne de derinlik tamponu ayırıyor ve gezilen her haritanın gökyüzünü bellekte tutuyordu (harita başına ~270 MB; şimdi 54 MB, tek).
  _gokKup(tex) {
    const boy = Math.min(Math.round(tex.image.height * 0.75), this.renderer.capabilities.maxCubemapSize); // kare merkezinde fotoğrafla aynı sıklık
    if (!this.gokRT || this.gokRT.width !== boy) { if (this.gokRT) this.gokRT.dispose(); this.gokRT = new THREE.WebGLCubeRenderTarget(boy, { depthBuffer: false }); this.gokRT.tex = null; }
    if (this.gokRT.tex !== tex) { this.gokRT.fromEquirectangularTexture(this.renderer, tex); this.gokRT.tex = tex; tex.dispose(); }
    this.scene.background = this.gokRT.texture;
  }

  // Yansıma için küçük kopya: gölgelendirici en parlak yüzeyde bile 256'lık katmandan yukarısını okumaz (4096'lık fotoğraftan 192 MB'lık harita çıkıyordu)
  _gokKucuk(tex) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(tex.image, 0, 0, 1024, 512);
    const t = new THREE.CanvasTexture(c); t.colorSpace = tex.colorSpace; t.mapping = tex.mapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    return t;
  }

  _gokId(id) { return yeni('film') && id !== 'yilan' ? 'f_' + id : SKIES[id]; }
  onIndir(id) { this.assets.onIndir(id, this._gokId(id), yeni('duvar') && yeni('film') ? cevreTakimi(id) : null); }

  // 360° gökyüzü fotoğrafı: arka plan, çevre ışığı, sis rengi ve güneş yönü
  _applySky(track) {
    const id = this._gokId(track.map.id), g = this.mapGroup;
    return this.assets.promise.then(() => (id ? Promise.all([this.assets.sky(id), this.assets.gokIsik(id), yeni('film') ? this.assets.ufuk(track.map.id) : null]) : [null, null, null])).then(async ([tex, isik, ufuk]) => {
      if (this.mapGroup !== g) { if (isik) isik.dispose(); if (ufuk) ufuk.dispose(); return; }
      if (ufuk) { if (this._yavas) { try { await ufuk.image.decode(); } catch (e) { /* çizilirken açılır */ } if (this.mapGroup !== g) { ufuk.dispose(); return; } } this.ranges.add(buildUfuk(this.rangeUni, ufuk)); }
      if (!tex) { await this._mapReady(g); return; }
      const info = (this.assets.skyInfo || {})[id] || {};
      if (!this.pmrem) this.pmrem = new THREE.PMREMGenerator(this.renderer);
      if (this._yavas) { try { await tex.image.decode(); } catch (e) { /* çizilirken açılır */ } if (this.mapGroup !== g) return; }
      this._gokKup(tex); this.scene.backgroundIntensity = 1; this.sky.visible = false;
      const kucuk = isik || this._gokKucuk(tex);
      if (this.envRT) this.envRT.dispose();
      this.envRT = this.pmrem.fromEquirectangular(kucuk);
      kucuk.dispose();
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.9;
      if (info.horizon) {
        this.scene.fog.color.set(info.horizon);
        if (this.rangeUni) this.rangeUni.uHz.value.set(info.horizon);
      }
      if (info.sun) {
        const d = new THREE.Vector3(...info.sun);
        const el = Math.max(0.32, Math.min(0.75, d.y));
        const hz = Math.hypot(d.x, d.z) || 1;
        this.sunDir.set(d.x / hz * Math.sqrt(1 - el * el), el, d.z / hz * Math.sqrt(1 - el * el));
      }
      // bulutlu gökyüzünde güneş zayıf, gölgeler yumuşak
      const strong = (info.sunPeak || 1000) > 1000;
      this.sun.intensity = strong ? this.baseSunI : 0.9;
      this.hemi.intensity = strong ? 0.15 : 0.35;
      // günün saati: alçak güneş (gün batımı) turuncu ve uzun gölgeli; sabah altın; öğlen/bulutlu nötr.
      // gölgeler gökyüzünden mavimsi ışık alır (karda gerçek gölge rengi)
      const mood = info.mood || (d0 => d0 < 0.15 ? 'sunset' : d0 < 0.5 ? 'morning' : 'day')((info.sun || [0, 0.6, 0])[1]);
      const M = {
        sunset: { sun: 0xffa566, hz: 0xffc8a0, sky: 0x9fb4ff, gnd: 0x8a7aa0, el: 0.2, env: 0.55 },
        morning: { sun: 0xffecd0, hz: null, sky: 0xb4d2ff, gnd: 0x8aa0c8, el: null, env: 0.75 },
        gece: { sun: 0xf1f3ff, hz: null, sky: 0x8898bd, gnd: 0x2a3346, el: 0.75, env: 1.1 }, // projektör ışığı tepeden gelir
        day: { sun: 0xffffff, hz: null, sky: 0xdff0ff, gnd: 0x8fa6c0, el: null, env: 0.9 },
      }[strong ? mood : 'day'];
      const gece = this.gece = strong && mood === 'gece'; if (gece) { this.sun.intensity = 2.1; this.hemi.intensity = 0.3; }
      if (this.rangeUni && this.rangeUni.uAmb) this.rangeUni.uAmb.value = gece ? 0.2 : 1;
      this.sun.color.set(M.sun); this.scene.environmentIntensity = M.env;
      // ağaçlar aynı ışıkta aynı tonda dursun: uzaktaki kartlar ışık almaz (rengi burada verilir), 3D dallar gün batımında pas rengine dönmesin
      {
        const dusk = strong && mood === 'sunset', A = this.assets;
        if (A.treeMat) { A.treeMat.color.setRGB(...(gece ? [0.5, 0.56, 0.7] : dusk ? [0.92, 0.78, 0.74] : [1.08, 1.1, 1.14])); if (A.ladin) A.treeMat.color.multiplyScalar(0.7); }
        if (A.fir) A.fir.foliage.color.setRGB(...(dusk ? [0.62, 0.8, 0.82] : gece ? [0.62, 0.62, 0.5] : [0.86, 0.97, 0.95]));
      }
      this.hemi.color.set(M.sky); this.hemi.groundColor.set(M.gnd);
      if (M.el) { const hz2 = Math.hypot(this.sunDir.x, this.sunDir.z) || 1; this.sunDir.set(this.sunDir.x / hz2 * Math.sqrt(1 - M.el * M.el), M.el, this.sunDir.z / hz2 * Math.sqrt(1 - M.el * M.el)); }
      if (M.hz && this.rangeUni) this.rangeUni.uHz.value.lerp(new THREE.Color(M.hz), 0.45);
      const F = this.filmAyar = yeni('film') ? FILM[track.map.id] : null, H = F ? { ...HAVA[track.map.id], ...F } : HAVA[track.map.id];
      uFilm.value = F ? 1 : 0;
      if (F && F.agac) { const A = this.assets; if (A.treeMat) A.treeMat.color.setRGB(...F.agac); if (A.fir) A.fir.foliage.color.setRGB(...(F.dal || [0.84, 0.74, 0.8])); }
      if (F && F.yuk) { const h = Math.hypot(this.sunDir.x, this.sunDir.z) || 1, k = Math.sqrt(1 - F.yuk * F.yuk) / h; this.sunDir.set(this.sunDir.x * k, F.yuk, this.sunDir.z * k); }
      if (this.composer) this.composer.film(F); this._tonSec();
      const hl = F && (F.hale || info.hale); // güneşe bakan pusun parlaması
      Object.assign(fogYon, { x: this.sunDir.x, y: this.sunDir.y, z: this.sunDir.z }); Object.assign(fogGunes, F ? { x: hl[0], y: hl[1], z: hl[2] } : { x: 0, y: 0, z: 0 }); if (F) this.scene.fog.density = F.sis;
      const K = (H || HAVA.kartal).kar; this._karG.setRGB(K[0], K[1], K[2]); this._karI.setRGB(K[3] - K[0], K[4] - K[1], K[5] - K[2]);
      if (H) { // gökyüzü fotoğrafının ufku çoğu haritada gri/kahverengi: pus haritanın kendi havasına çekilir
        this.renderer.toneMappingExposure = H.isik;
        if (H.env) { this.scene.environmentIntensity = H.env; this.sun.color.set(H.gunes); this.sun.intensity = H.gunesI; this.hemi.color.set(H.gok); this.hemi.intensity = H.gokI; }
        const u = this.rangeUni ? this.rangeUni.uHz.value : this.scene.fog.color; if (F && info.pus) u.setRGB(...info.pus); else u.lerp(new THREE.Color(H.pus), H.k); this.scene.fog.color.copy(u);
      }
      if (this.rangeUni) this.rangeUni.uSunC.value.set(M.sun).lerp(new THREE.Color(1, 1, 1), 0.4);
      if (this.rangeUni && this.rangeUni.uSun) { this.scene.fog.color.copy(this.rangeUni.uHz.value); if (!strong) this.rangeUni.uSunC.value.multiplyScalar(0.55); }
      if (gece && this.rangeUni) this.rangeUni.uSunC.value.multiplyScalar(0.16);
      if (this._yavas) await nefes();
      if (this.mapGroup !== g) return;
      this._bakeSun(track, g, strong);
      if (this._yavas) await nefes();
      if (this.mapGroup !== g) return;
      if (yeni('huzme') && this.quality === 'high') { if (!this.rays) { this.rays = buildSunRays(this.sunDir); this.scene.add(this.rays.mesh); } this.rays.strength = strong && !gece && track.map.id !== 'firtina' ? (mood === 'sunset' ? 0.75 : 0.6) : 0; this.rays.color.set(M.sun).lerp(new THREE.Color(1, 1, 1), 0.25); }
      else if (this.rays) { this.rays.strength = 0; this.rays.mesh.visible = false; }
      if (this._yavas) await nefes();
      if (this.mapGroup === g) await this._mapReady(g);
    });
  }

  // haritanın bütün parçaları, gökyüzü ve pişmiş gölge hazır
  async _mapReady(g) {
    if (g.userData.bekle || g.userData.evler) { await Promise.all([g.userData.bekle, evleriKur(g, this.assets, this.gece ? 2.6 : this.track.map.id === 'firtina' ? 1.6 : 0.9)]); if (this.mapGroup !== g) return; } // haritanın pişmiş çevre parçaları
    parcaBirak(this.assets.parcaKul, ['taslar', g.userData.evler && 'evler', g.userData.parca].flat());
    if (this._yavas) {
      const b = await parcali(optimizeSteps(g), () => this.mapGroup !== g, () => 4);
      if (this.mapGroup !== g) return;
      this.batches = b;
    } else this.batches = bitir(optimizeSteps(g));
    this._readyMap = g;
    // yüksek bellekli cihazlarda malzemeleri önceden derle; az bellekte hepsini birden derlemek ani bellek sıçraması yapar.
    // Hedef, yarışta çizilen hedefle aynı olmalı: ekrana göre derlenen program son işlemli çizimde kullanılamaz.
    if (!this.lowMem && !this._yavas) setTimeout(() => {
      if (this.mapGroup !== g || this._warmed === g) return;
      try { this.renderer.setRenderTarget(this.composer ? this.composer.rt : null); this.renderer.compile(this.scene, this.camera); } catch (e) { /* yok */ } finally { this.renderer.setRenderTarget(null); }
    }, 50);
  }

  // Yarış perdesi kapalıyken: her şey (güç efektleri, hayalet, bitişteki seyirciler…) bir kez çizilip hazırlanır.
  // Gökyüzü ya da dokular henüz inmediyse false döner, bir sonraki karede yeniden denenir.
  prepare() {
    const g = this.mapGroup;
    if (this._readyMap !== g || this.assets.kitPending || (this.assets.takim && this.assets.takim.bekleyen)) return false;
    if (this._warmed !== g) {
      this._warmed = g;
      classifyMaterials(g);
      try { this.onGecisDurum = onGecis(g, this.renderer); } catch (e) { console.warn('ön geçiş', e); }
      this._dropGear(); this.gear = new GearBatch(this.scene, this.skiers);
      try { warmUp(this); } catch (e) { console.warn('hazırlık', e); }
      this._mapT = Math.max(this._mapT, performance.now() + 2000);
    }
    return true;
  }

  // ekran kartı verilen işi bitirene kadar bekler (piksel okumak kuyruğu boşaltır); yalnız perde kapalıyken kullanılır
  gpuBekle() { const gl = this.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }

  // yarışın ortasında ilk kez ortaya çıkan efektler: birer örneği hazırlıkta çizilir. Efekt bitince malzemesi silindiği
  // için programı da silinirdi; buradaki örnekler programları elde tutar.
  warmExtras() {
    if (!this.warmGroup) {
      const G = this.warmGroup = new THREE.Group(), s = this.track.samples[0];
      G.visible = false;
      this.fxPickup(s.x, s.z, 0xffffff); this.fxBoost(s.x, s.z, 0, 0xffffff, 3, 30);
      this.addBullet('__hazir', { x: s.x, z: s.z });
      this.updateAim(true, s.x, s.z, 0, true, { x: s.x, z: s.z + 10 }); this.updateAim(false);
      for (const f of this.fx) { this.scene.remove(f.obj); G.add(f.obj); }
      this.fx.length = 0;
      const b = this.bullets.get('__hazir'); this.removeBullet('__hazir'); G.add(b);
      this.pLife.fill(0); this.pT.fill(1); this.kar.sil();
      for (let i = 1; i < this.pPos.length; i += 3) this.pPos[i] = -1000;
      for (const w of this.wind.items) w.t = w.life;
      this.scene.add(G);
    }
    return [this.warmGroup, this.aim.grp, this.kar.mesh, ...(this.rays ? [this.rays.mesh] : [])];
  }

  // yamaçların güneşte ve gölgede kalan yerleri; uzaktaki ağaç kartları da aynı tonda kararır
  _bakeSun(track, g, strong) {
    const B = this._sunBake; if (!B || B.g !== g) return;
    const a = B.tg.attributes.aSun, G = track.grid;
    if (this.gece) geceIsigi(track, a.array); else if (strong) bakeSun(track, B.pos, this.sunDir, a.array); else a.array.fill(255);
    a.needsUpdate = true;
    g.traverse((m) => { // rampalar pistle aynı güneş/gölge tonunu alır
      const b = m.name === 'rampa' && m.geometry.attributes.aSun, P = b && m.geometry.attributes.position; if (!b) return;
      for (let i = 0; i < b.count; i++) {
        const fx = Math.max(0, Math.min(G.nx - 1.001, (P.getX(i) - G.minX) / G.C)), fz = Math.max(0, Math.min(G.nz - 1.001, (P.getZ(i) - G.minZ) / G.C)), x = Math.floor(fx), z = Math.floor(fz), u = fx - x, v = fz - z, k = z * G.nx + x, A = a.array;
        b.array[i] = (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + G.nx] * (1 - u) + A[k + G.nx + 1] * u) * v;
      }
      b.needsUpdate = true;
    });
    if (!strong || !this.assets.treeMat) return;
    const c = new THREE.Color();
    g.traverse((m) => {
      if (!m.isInstancedMesh || m.material !== this.assets.treeMat) return;
      const M = m.instanceMatrix.array;
      for (let i = 0; i < m.count; i++) { const x = Math.round((M[i * 16 + 12] + m.position.x - G.minX) / G.C), z = Math.round((M[i * 16 + 14] + m.position.z - G.minZ) / G.C), v = a.array[Math.max(0, Math.min(G.nz - 1, z)) * G.nx + Math.max(0, Math.min(G.nx - 1, x))] / 255; m.setColorAt(i, c.setRGB(0.5 + 0.5 * v, 0.55 + 0.45 * v, 0.66 + 0.34 * v)); }
      m.instanceColor.needsUpdate = true;
    });
  }

  resize() {
    this._sizeDirty = false; this._tuvalBos = true; // boyut değişince tuval silinir
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.pUni) this.pUni.uScale.value = h * this.renderer.getPixelRatio() / 2;
  }

  // ---------------- Harita ----------------
  // dosyalar inerken yapılabilecek hesaplar (bir kez)
  *onHazirlik() { yield* noiseSteps(); if (!this.snowNormal) this.snowNormal = yield* snowNormalTex(); }

  loadTrack(track) { bitir(this._kur(track)); }

  // Aynı işi ekranı dondurmadan yapar: menüde beklerken arka planda, dokular ve gökyüzü indikten sonra çağrılır.
  // Gölgelendiriciler ve dokular da ekran kartına önceden verilir. Yarıda kesilirse false döner.
  async loadTrackYavas(track, iptal, pace) {
    this.kurulum = 0; // 0..1, yükleme çubuğu için
    const say = function* (g, n, from, to, w) { let i = 0, r; while (!(r = g.next()).done) { w.kurulum = from + (to - from) * Math.min(1, ++i / n); yield; } };
    await parcali(say(this._kur(track, true), 60, 0, 0.5, this), iptal, pace);
    if (iptal()) return false;
    const g = this.mapGroup;
    await this._gok;
    if (iptal()) return false;
    await parcali(say(this._isit(g), 60, 0.5, 0.9, this), iptal, pace);
    if (iptal()) return false;
    // derleme ekran kartı sürücüsünde sürüyor: bitene kadar bekle ki ilk karede takılmasın (en çok 15 sn)
    if (this.renderer.getContext().getExtension('KHR_parallel_shader_compile')) {
      for (let i = 0; i < 300 && !this.renderer.info.programs.every((p) => p.isReady()); i++) { await nefes(50); if (iptal()) return false; }
    }
    for (const t of this._dokular(g)) {
      try { if (t.image && t.image.decode) await t.image.decode(); } catch (e) { /* çizilirken açılır */ }
      if (iptal()) return false;
      this.renderer.initTexture(t);
      await nefes(pace());
      if (iptal()) return false;
    }
    return true;
  }

  // haritadaki malzemelerin gölgelendiricilerini teker teker derler (hedef, yarışta çizilen hedefle aynı olmalı)
  *_isit(g) {
    if (this.lowMem) return; // az bellekte hepsini birden derlemek ani bellek sıçraması yapar
    classifyMaterials(g);
    const R = this.renderer, seen = new Set(), rt = this.composer ? this.composer.rt : null;
    const list = [];
    for (const root of [g, ...this.warmExtras()]) root.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) list.push(o); });
    this.scene.updateMatrixWorld();
    for (const o of list) {
      const mats = [].concat(o.material), key = mats.map((m) => m.uuid).join() + !!o.isInstancedMesh + !!o.instanceColor;
      if (seen.has(key)) continue;
      seen.add(key);
      const kids = o.children; o.children = []; // yalnız bu ağ
      R.setRenderTarget(rt);
      try { R.compile(o, this.camera, this.scene); } catch (e) { /* çizilirken derlenir */ } finally { R.setRenderTarget(null); o.children = kids; }
      yield;
    }
  }

  _dokular(g) {
    const out = new Set(), A = this.assets;
    const ekle = (t) => { if (t && t.isTexture && !t.isRenderTargetTexture && t.image) out.add(t); };
    ekle(this.scene.background); ekle(A.karTozu);
    if (this.quality !== 'low') { ekle(A.cliffDiff); ekle(A.cliffNor); } else { ekle(A.rockDiff); ekle(A.rockNor); }
    g.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'alphaMap']) ekle(m[k]); });
    return out;
  }

  // haritayı bellekten atar (menü yeniden durağan görüntüye döner)
  dropTrack() { this._sil(); this.mapGroup = this.track = null; this.boxMeshes = []; this.kutular = null; this.batches = null; this._readyMap = null; }

  _sil() {
    if (this.mapGroup) {
      this.scene.remove(this.mapGroup);
      this.mapGroup.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.isInstancedMesh) o.dispose();
        if (o.name === 'ufukDagi') o.material.uniforms.uT.value.dispose(); // manzara resmi bellekte birikmesin
        // haritaya özel çizilmiş dokular (pano, çit vb.) bellekte birikmesin; ortak olan varsa kullanılınca yeniden yüklenir
        for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'emissiveMap', 'alphaMap']) if (m[k] && m[k].isCanvasTexture) m[k].dispose();
      });
    }
  }

  // yavas: arka planda parça parça kuruluyor (`yield` ara verilebilecek yerler)
  *_kur(track, yavas = false) {
    this._sil();
    this._readyMap = null; this._yavas = yavas;
    this.track = track;
    this.batches = null;
    let hAt = track.heightAt; // Yüksek'te aşağıda kaya kabartması eklenir (track.visualH)
    track.visualH = null;
    const g = new THREE.Group();
    this.mapGroup = g;
    this.scene.add(g);
    if (yavas) { yield* noiseSteps(); yield; }
    const th = track.map.theme;
    this.scene.background = new THREE.Color(th.fog);
    this.sky.visible = true;
    this.sunDir.set(0.45, 0.75, 0.35).normalize();
    this.sun.intensity = this.baseSunI; this.hemi.intensity = 0.45;
    this.sun.color.set(0xffffff); this.hemi.color.set(0xdff0ff); this.hemi.groundColor.set(0x8fa6c0);
    this.renderer.toneMappingExposure = 1.1;
    // üstel sis: ön plan net, uzak dağlar havanın içinde kaybolur (derinlik hissi)
    this.scene.fog = new THREE.FogExp2(th.fog, this.quality === 'low' ? 0.0009 : 0.00095);
    this.skyUni.top.value.set(th.skyTop || 0x2f7fe0);
    this.skyUni.horizon.value.set(th.fog);
    const { samples, N, half } = track;
    fogValley.x = yeni('vadisis') ? 0.45 : 0;
    if (track.map.id === 'firtina' && yeni('karyagisi')) this.scene.fog.density *= 1.5; // tipide görüş kısalır
    const vista = yeni('manzara'), kim = kimlik(track);
    if (acik('manzara')) { this.rangeUni = { uHz: { value: new THREE.Color(th.fog) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSun: { value: this.sunDir } }; this.ranges = buildRanges(this.rangeUni, track.map.id.length, yeni('film') ? [-0.06, 0.02] : kim.pus, yeni('film') ? { ...kim, ufuk: 1 } : kim, Math.atan2(samples[N - 1].x - samples[0].x, samples[N - 1].z - samples[0].z)); // ormanın gökyüzü fotoğrafında ağaçlı yamaç var: pus daha yüksek
      g.add(this.ranges); }
    else this._buildRanges(g, th);
    if (!this.snow || this.snow.userData.key !== this._snowKey()) this._initSnowfall();

    yield;
    // ----- karlı arazi -----
    const snowTex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
      const r = rand(7);
      for (let i = 0; i < 1600; i++) {
        const v = 222 + Math.floor(r() * 33);
        c.fillStyle = `rgba(${v - 12},${v - 4},${v},0.55)`;
        c.fillRect(r() * w, r() * h, 2 + r() * 5, 1 + r() * 3);
      }
    });
    const G = track.grid;
    const pos = new Float32Array(G.nx * G.nz * 3);
    const uv = new Float32Array(G.nx * G.nz * 2);
    const col = new Float32Array(G.nx * G.nz * 3);
    for (let j = 0; j < G.nz; j++) {
      for (let i = 0; i < G.nx; i++) {
        const k = j * G.nx + i;
        const x = G.minX + i * G.C, z = G.minZ + j * G.C;
        pos[k * 3] = x; pos[k * 3 + 1] = G.H[k]; pos[k * 3 + 2] = z;
        uv[k * 2] = x / 9; uv[k * 2 + 1] = z / 9;
        // rota: hafif mavimsi sıkıştırılmış kar; dışı: bembeyaz toz kar
        const lat = G.LAT[k];
        const onTrack = lat < half ? 1 : lat < half + 6 ? 1 - (lat - half) / 6 : 0;
        // rüzgârın savurduğu kar lekeleri: hafif ton farkı
        const wv = 0.94 + vnoise(x * 0.04, z * 0.04) * 0.06 + vnoise(x * 0.15, z * 0.15) * 0.03;
        col[k * 3] = (1 - onTrack * 0.22) * wv; col[k * 3 + 1] = (1 - onTrack * 0.1) * wv; col[k * 3 + 2] = wv;
      }
    }
    yield;
    const idx = [];
    for (let j = 0; j < G.nz - 1; j++) for (let i = 0; i < G.nx - 1; i++) {
      const a = j * G.nx + i, b = a + 1, c = a + G.nx, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (yeni('film')) { // arazinin uzak köşesi sivri bir tepe gibi göğe uzanıp gerçek dağların önünde durmasın; oradaki kaya ve ağaçlar da birlikte iner
      const ALC = new Float32Array(G.nx * G.nz), duz = track.heightAt;
      for (let k = 0; k < ALC.length; k++) { const u = G.LAT[k] - 260; if (u > 0) pos[k * 3 + 1] -= ALC[k] = u * u * 0.0036; }
      hAt = track.visualH = (x, z) => {
        const u = (x - G.minX) / G.C, v = (z - G.minZ) / G.C, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= G.nx - 1 || j >= G.nz - 1) return duz(x, z);
        const k = j * G.nx + i, a = u - i, b = v - j; return duz(x, z) - (ALC[k] * (1 - a) + ALC[k + 1] * a) * (1 - b) - (ALC[k + G.nx] * (1 - a) + ALC[k + G.nx + 1] * a) * b;
      };
    }
    tg.setIndex(idx);
    tg.computeVertexNormals();
    yield;
    // dik yamaçlarda kaya, kar arasından görünsün (ağırlık doku karışımında kullanılır)
    const rockW = new Float32Array(G.nx * G.nz);
    {
      const nrm = tg.attributes.normal;
      for (let k = 0; k < G.nx * G.nz; k++) {
        if (G.LAT[k] < half + 8) continue;
        const ny = nrm.getY(k);
        const x = pos[k * 3], z = pos[k * 3 + 2];
        const n = vnoise(x * 0.05, z * 0.05);
        rockW[k] = Math.min(1, Math.max(0, (0.88 - ny) / 0.14 + (n - 0.5) * 0.9));
      }
    }
    tg.setAttribute('rockW', new THREE.BufferAttribute(rockW, 1));
    if (this.quality === 'high') {
      // kaya yüzü düz duvar gibi durmasın: sırt ve oyuklar (yalnız görüntü; pist ve çit çevresine dokunmaz, çizim yükü aynı)
      const dY = new Float32Array(rockW.length);
      for (let k = 0; k < rockW.length; k++) {
        const w = Math.min(1, Math.max(0, (rockW[k] - 0.25) / 0.5)) * Math.min(1, Math.max(0, (G.LAT[k] - half - 13) / 12));
        if (w <= 0) continue;
        const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2];
        const ridge = 1 - Math.abs(vnoise(x * 0.085 + y * 0.03 + 11, z * 0.085 + 5) * 2 - 1); // sivri sırtlar
        dY[k] = w * ((ridge - 0.55) * RELIEF + (vnoise(x * 0.21 + 2, z * 0.21 + y * 0.05 + 8) - 0.5) * RELIEF * 0.6);
        pos[k * 3 + 1] = y + dY[k];
      }
      tg.computeVertexNormals();
      // ağaç, kaya, direk ve evler kabartılmış yüzeye otursun (fizik track.heightAt'ı kullanmaya devam eder)
      const base = hAt;
      hAt = track.visualH = (x, z) => {
        const u = (x - G.minX) / G.C, v = (z - G.minZ) / G.C, i = Math.floor(u), j = Math.floor(v);
        if (i < 0 || j < 0 || i >= G.nx - 1 || j >= G.nz - 1) return base(x, z);
        const k = j * G.nx + i, a = u - i, b = v - j;
        return base(x, z) + (dY[k] * (1 - a) + dY[k + 1] * a) * (1 - b) + (dY[k + G.nx] * (1 - a) + dY[k + G.nx + 1] * a) * b;
      };
    }
    yield;
    if (this.quality !== 'low') {
      // yamaç gölgelendiricisinin yavaş gürültüleri (kıvrım, leke, kuloar): piksel yerine burada bir kez
      const nz = new Uint8Array(G.nx * G.nz * 4), B = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
      for (let k = 0; k < G.nx * G.nz; k++) {
        const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2];
        const a = vnoise(x * 0.018 + y * 0.01, z * 0.018 + y * 0.01);
        nz[k * 4] = B(a); nz[k * 4 + 1] = B(vnoise(x * 0.07 + 3.7, z * 0.07 + 3.7));
        nz[k * 4 + 2] = B(vnoise(x * 0.045 + 7.1, z * 0.045 + 7.1)); nz[k * 4 + 3] = B(vnoise((x + z) * 0.06, y * 0.011 + a));
      }
      tg.setAttribute('nz', new THREE.BufferAttribute(nz, 4, true));
    }
    yield;
    const sunOn = yeni('golge'), cloudOn = this.quality === 'high' && yeni('bulut');
    if (sunOn) { tg.setAttribute('aSun', new THREE.BufferAttribute(new Uint8Array(G.nx * G.nz).fill(255), 1, true)); this._sunBake = { tg, pos, g }; } else {
      this._sunBake = null;
      if (kim.gece) { const v = geceIsigi(track, new Uint8Array(G.nx * G.nz)); for (let k = 0; k < v.length; k++) for (let c = 0; c < 3; c++) col[k * 3 + c] *= v[k] / 255; } // Düşük: ışık havuzları köşe renginde
    }
    tg.setAttribute('plat', new THREE.BufferAttribute(new Float32Array(G.LAT), 1));
    if (this.quality !== 'low') { tg.setAttribute('yol', new THREE.BufferAttribute(new Float32Array(G.YOL), 2)); tg.setAttribute('asin', new THREE.BufferAttribute(asinma(track), 4, true)); }
    for (let k = 0; k < uv.length; k++) uv[k] *= 9 / 6; // fotoğraf dokusu: 6 m'de bir tekrar
    if (!this.snowNormal) this.snowNormal = yield* snowNormalTex();
    const fallbackMat = new THREE.MeshStandardMaterial({ map: snowTex, normalMap: this.snowNormal, normalScale: new THREE.Vector2(1.0, 1.0), roughness: 0.78, metalness: 0, vertexColors: true });
    const terrain = new THREE.Mesh(tg, fallbackMat);
    const A = this.assets;
    const useReal = () => {
      if (this.mapGroup !== g || !A.snowDiff) return;
      const secenek = { iz: true, sun: sunOn, cloud: cloudOn && !kim.gece, far: vista, kaya: kim.kaya };
      terrain.material = terrainMaterial(A, this.sunDir, half, this.quality, secenek);
      this._araziYap = (q) => terrainMaterial(A, this.sunDir, half, q, secenek); // "Bu anı ölç": aynı zemin daha yalın gölgelendiriciyle
    };
    if (A.ready) useReal(); else A.promise.then(useReal);
    terrain.receiveShadow = true; terrain.name = 'arazi';
    g.add(terrain);

    yield;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const r = rand(track.map.id.length * 97 + N);

    // ----- ağaçlar ve kayalar -----
    // rota dışındaki orman (iki yanda)
    // çevre ağaçları seyreltilir (kalanların yeri değişmez): pist kenarı ferahlar, ekran kartının işi azalır
    // sık ormanlı haritada daha çok seyrelir; ağaçlar koruluk koruluk durur, aralarında açık kar kalır
    const sik = Math.max(0, Math.min(1, (th.forest - 0.3) / 1.4)), rs = rand(track.map.id.length * 43 + N + 11);
    const cv = yeni('duvar') ? cevresi(track) : {}, OK = cv.orman || 1, SEYREK = { yakin: (0.55 - 0.23 * sik) * OK, uzak: (0.7 - 0.3 * sik) * OK, obek: 0.25 * (1 - sik), yamac: (0.7 - 0.3 * sik) * OK };
    const seyrel = (x, z, oran) => rs() > oran * (0.25 + 1.5 * Math.max(0, Math.min(1, (vnoise(x * 0.017 + 31, z * 0.017 + 7) - 0.32) / 0.3)));
    let forest = [];
    const fCount = Math.round(N / 2.2 * th.forest);
    const lift = planLift(track);
    for (let k = 0; k < fCount; k++) {
      const s = samples[Math.floor(r() * N)];
      const side = r() < 0.5 ? -1 : 1;
      const lat = side * (half + 5 + Math.pow(r(), 1.6) * 110);
      const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
      if (nearLift(lift, x, z, 9)) continue; // telesiyej hattı ağaçsız
      const off = Math.abs(lat) - half;
      forest.push({ x, z, s: 0.8 + r() * 1.1, rot: r() * 6, off, near: off < (this.quality === 'high' ? FIR_FAR : 18) });
    }
    if (this.quality === 'high') {
      const r2 = rand(track.map.id.length * 61 + N + 5); // eski ağaçların yeri değişmesin diye ayrı sayı dizisi
      const distToTrack = (x, z) => { let b = Infinity; for (let i = 0; i < N; i++) { const d = (samples[i].x - x) ** 2 + (samples[i].z - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
      // pist kenarı daha gür: mevcut ağaçların çevresine küçük öbekler (hepsi çitin dışında)
      for (const t of forest.slice()) {
        if (t.off > 34 || r2() > 0.75) continue;
        const seyrek = rs() > SEYREK.obek;
        for (let j = 1 + Math.floor(r2() * 2); j > 0; j--) {
          const a = r2() * 6.28, d = 3 + r2() * 5, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
          const off = distToTrack(x, z) - half;
          if (off > 5 && !nearLift(lift, x, z, 9)) forest.push({ seyrek, x, z, s: 0.55 + r2() * 0.9, rot: r2() * 6, off, near: off < FIR_FAR });
        }
      }
      // tür: çoğu ladin; aralarda çam, genç fidan ve kuru ağaç
      for (const t of forest) if (t.seyrek === undefined) t.seyrek = seyrel(t.x, t.z, t.off < 34 ? SEYREK.yakin : SEYREK.uzak);
      for (const t of forest) {
        const u = r2();
        const cam = cv.cam || 0.2; t.kind = u < 0.82 - cam ? 'fir' : u < 0.82 ? 'pine' : u < 0.97 ? 'young' : 'dead'; // cam: haritanın sarıçam payı
        if (!t.near && (t.kind === 'young' || t.kind === 'dead')) t.kind = 'fir'; // uzakta yalnız görsel kart var
      }
      // yamaç ormanı: karlı yamaçlarda kümeler hâlinde (kayalık ve dik yüzde ağaç yok), ucuz görsel kartlarla
      const nrm = tg.attributes.normal, ok = [];
      for (let k = 0; k < rockW.length; k++) {
        const off = G.LAT[k] - half;
        if (off > 24 && off < 120 && nrm.getY(k) > 0.74 && vnoise(pos[k * 3] * 0.022 + 9, pos[k * 3 + 2] * 0.022 + 4) > 0.5) ok.push(k);
      }
      for (let n = Math.min(ok.length, Math.round(N * 2.4 * th.forest)); n > 0; n--) {
        const k = ok[Math.floor(r2() * ok.length)], x = pos[k * 3] + (r2() - 0.5) * 6, z = pos[k * 3 + 2] + (r2() - 0.5) * 6;
        if (!nearLift(lift, x, z, 9)) forest.push({ x, z, s: 0.6 + r2() * 0.95, rot: r2() * 6, off: G.LAT[k] - half, near: false, kind: 'fir', slope: true, seyrek: seyrel(x, z, SEYREK.yamac) });
      }
    }
    else for (const t of forest) t.seyrek = seyrel(t.x, t.z, t.off < 34 ? SEYREK.yakin : SEYREK.uzak);
    forest = forest.filter((t) => !t.seyrek);
    yield;
    const obstTrees = track.obstacles.filter((o) => !o.rock).map((o) => ({ x: o.x, z: o.z, s: o.s, rot: o.rot }));
    this.decoRocks = [];
    for (let k = 0; k < Math.round(N / (this.quality === 'low' ? 30 : 18)); k++) {
      const s = samples[Math.floor(r() * N)];
      const side = r() < 0.5 ? -1 : 1;
      const lat = side * (half + 7 + Math.pow(r(), 1.4) * 60);
      const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
      if (nearLift(lift, x, z, 6)) continue;
      this.decoRocks.push({ x, z, s: 0.7 + Math.pow(r(), 2) * 2.6, rot: r() * 6 });
    }
    // Yüksek: dik yamaçlardan çıkan iri kaya kütleleri (uçurum çıkıntıları), yalnız görsel ve çitin çok dışında
    this.cliffRocks = [];
    if (this.quality !== 'low') {
      const cand = [];
      for (let k = 0; k < rockW.length; k += 1) if (rockW[k] > 0.8 && G.LAT[k] > half + 22) cand.push(k);
      const want = Math.min(cand.length, Math.round(N / 8));
      for (let n = 0; n < want; n++) {
        const k = cand[Math.floor(r() * cand.length)];
        const x = pos[k * 3] + (r() - 0.5) * 4, z = pos[k * 3 + 2] + (r() - 0.5) * 4;
        if (nearLift(lift, x, z, 12)) continue;
        this.cliffRocks.push({ x, z, s: 3 + Math.pow(r(), 1.8) * 7, rot: r() * 6 });
      }
    }
    let cevreKur = null;
    { // evlerin, tribünün ve istasyonların içinde ağaç ya da taş kalmasın
      const inside = resortZones(track, lift, yeni), keep = (l) => { let n = 0; for (const t of l) if (!inside(t.x, t.z)) l[n++] = t; l.length = n; };
      keep(forest); keep(this.decoRocks);
      // haritanın kendine has kenar parçaları (cevre.js): yerlerindeki ağaç ve taşlar kalkar
      if (this.quality !== 'low' && yeni('duvar')) cevreKur = cevrePlani(track, hAt, (x, z) => inside(x, z) || nearLift(lift, x, z, 6), lift.side || track.map.liftSide || 1, forest, [this.decoRocks, this.cliffRocks]);
    }
    const rocks = track.obstacles.filter((o) => o.rock);
    yield;
    const placeNature = () => {
      if (this.mapGroup !== g) return;
      if (A.treeGeos && A.rockGeo) this._placeRealNature(g, forest, obstTrees, rocks, hAt);
      else this._placeSimpleNature(g, forest, obstTrees, rocks, hAt);
      if (cevreKur) g.userData.bekle = cevreKur(g, A, kim.kaya || [1, 1, 1], (gg, im, sz) => this._addCells(gg, im, sz), this.dotTex);
    };
    if (A.ready) placeNature(); else A.promise.then(placeNature);
    // yeni malzemeleri yarış başlamadan derle (ilk karede takılıp çözünürlüğü düşürmesin)
    this._mapT = performance.now() + 4000; // ölçüm yarışın içinde başlasın: önden çekim (~5 sn) daha hafif, yanıltır
    this._ar = null;
    this._perf = null;
    this._prBasla();
    yield;
    this._buildContactAO(g, track, forest, hAt); yield;
    this._buildSnowBanks(g, samples, half, hAt, N); yield;
    if (this.quality !== 'low') { this._buildOldTracks(g, track); yield; }
    this._buildRamps(g, track); yield;
    this._buildCoins(g, track); yield;

    // ----- pist sınırı: iki yanda turuncu file çit ve direkler -----
    const netTex = canvasTex(64, 64, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,110,20,0.95)'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke();
      c.fillStyle = 'rgba(255,110,20,0.95)'; c.fillRect(0, 0, w, 7); // üst bant
    });
    const fenceMat = new THREE.MeshLambertMaterial({ map: netTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide });
    const hiFence = acik('cit'), hiPaint = yeni('boya'), hiSign = yeni('levha');
    if (hiFence) buildFences(g, track, hAt, (gg, im, sz, gor) => this._addCells(gg, im, sz, gor), this.quality === 'high');
    const postGeo2 = new THREE.CylinderGeometry(0.07, 0.07, 1.6, 5); postGeo2.translate(0, 0.8, 0);
    const postMat2 = new THREE.MeshLambertMaterial({ color: 0x334055 });
    const postSpots = [];
    const FH = 1.4;
    if (!hiFence) for (const side of [-1, 1]) {
      // keskin iç virajlarda geriye katlanan noktaları at
      const pts = [];
      for (let i = 0; i < N; i++) {
        const sm = samples[i];
        const px = sm.x + sm.nx * side * (half + 0.4), pz = sm.z + sm.nz * side * (half + 0.4);
        const last = pts[pts.length - 1];
        if (last) {
          const dx = px - last.x, dz = pz - last.z;
          if (dx * sm.tx + dz * sm.tz < 0.6) continue;
        }
        pts.push({ x: px, z: pz });
      }
      const fp = [], fu = [], fi = [];
      let u = 0;
      pts.forEach((pt, k) => {
        if (k > 0) u += Math.hypot(pt.x - pts[k - 1].x, pt.z - pts[k - 1].z);
        const y = hAt(pt.x, pt.z);
        fp.push(pt.x, y, pt.z, pt.x, y + FH, pt.z);
        fu.push(u / 1.4, 0, u / 1.4, 1);
        if (k < pts.length - 1) { const a2 = k * 2; fi.push(a2, a2 + 2, a2 + 1, a2 + 1, a2 + 2, a2 + 3); }
        if (k % 3 === 0) postSpots.push({ x: pt.x, z: pt.z });
      });
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
      fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
      fg.setIndex(fi);
      fg.computeVertexNormals();
      const fence = new THREE.Mesh(fg, fenceMat);
      fence.castShadow = true;
      g.add(fence);
    }
    if (!hiFence) {
      const posts = new THREE.InstancedMesh(postGeo2, postMat2, postSpots.length);
      postSpots.forEach((pt, k) => { m4.makeTranslation(pt.x, hAt(pt.x, pt.z), pt.z); posts.setMatrixAt(k, m4); });
      g.add(posts);
    }

    yield;
    // ----- yolun kenar çizgileri (karın üstüne boyalı mavi şerit) -----
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x1f6fff, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide, fog: true });
    if (hiPaint) for (const m of buildPaint(track, hAt, this._paintMat(), this.quality !== 'low')) g.add(m);
    else for (const side of [-1, 1]) {
      const lp = [], li = [];
      let n = 0, lastX = null, lastZ = null;
      for (let i = 0; i < N; i++) {
        const sm = samples[i];
        const cx = sm.x + sm.nx * side * (half - 0.25), cz = sm.z + sm.nz * side * (half - 0.25);
        if (lastX !== null && (cx - lastX) * sm.tx + (cz - lastZ) * sm.tz < 0.5) continue;
        lastX = cx; lastZ = cz;
        for (const o of [-0.45, 0.45]) {
          const x = cx + sm.nx * o, z = cz + sm.nz * o;
          lp.push(x, hAt(x, z) + 0.2, z);
        }
        if (n > 0) { const a2 = (n - 1) * 2; li.push(a2, a2 + 2, a2 + 1, a2 + 1, a2 + 2, a2 + 3); }
        n++;
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
      lg.setIndex(li);
      const line = new THREE.Mesh(lg, lineMat);
      line.renderOrder = -1;
      g.add(line);
    }

    yield;
    // ----- yolun ortasında boyalı yön okları (rotayı takip etmeyi kolaylaştırır) -----
    const arShape = new THREE.Shape();
    arShape.moveTo(0, 2.4); arShape.lineTo(2.0, 0); arShape.lineTo(1.1, 0); arShape.lineTo(0, 1.3); arShape.lineTo(-1.1, 0); arShape.lineTo(-2.0, 0); arShape.closePath();
    const arGeo = new THREE.ShapeGeometry(arShape);
    arGeo.rotateX(-Math.PI / 2); // +y -> -z ; ileri yönü +z olsun diye çevir
    arGeo.rotateY(Math.PI);
    const arrows = [];
    if (!hiPaint) for (let d = track.startD + 14; d < track.finishD - 6; d += 18) {
      const sm = samples[Math.min(N - 1, Math.round(d / 2))];
      arrows.push(sm);
    }
    const arMat = new THREE.MeshBasicMaterial({ color: 0x3a80f0, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
    const arIm = new THREE.InstancedMesh(arGeo, arMat, arrows.length);
    const e3 = new THREE.Euler();
    arrows.forEach((sm, j) => {
      const y0 = hAt(sm.x - sm.tx, sm.z - sm.tz), y1 = hAt(sm.x + sm.tx, sm.z + sm.tz);
      const pitch = Math.atan2(y0 - y1, 2);
      e3.set(pitch, Math.atan2(sm.tx, sm.tz), 0, 'YXZ');
      q.setFromEuler(e3);
      m4.compose(_v.set(sm.x, hAt(sm.x, sm.z) + 0.22, sm.z), q, new THREE.Vector3(0.8, 1, 1.3));
      arIm.setMatrixAt(j, m4);
    });
    arIm.renderOrder = -1;
    if (arrows.length) g.add(arIm);

    // ----- viraj yön levhaları (dış kenarda, virajı gösteren oklar) -----
    const chevTex = canvasTex(128, 96, (c, w, h) => {
      c.fillStyle = '#ffd21a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#111'; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6);
      c.fillStyle = '#e0222a';
      for (const ox of [18, 64]) {
        c.beginPath(); c.moveTo(ox, h / 2); c.lineTo(ox + 30, 14); c.lineTo(ox + 48, 14); c.lineTo(ox + 18, h / 2); c.lineTo(ox + 48, h - 14); c.lineTo(ox + 30, h - 14); c.closePath(); c.fill();
      }
    }, false);
    const signGeo = new THREE.PlaneGeometry(3.2, 2.2); signGeo.translate(0, 2.4, 0);
    const signs = { L: [], R: [] };
    let lastSign = -1e9;
    if (hiSign) buildSigns(g, track, hAt, (gg, im, sz) => this._addCells(gg, im, sz));
    else for (let i = 0; i < N; i++) {
      const sm = samples[i];
      if (sm.d < track.startD + 20 || sm.d > track.finishD) continue;
      if (Math.abs(sm.curv) < 0.011 || sm.d - lastSign < 16) continue;
      lastSign = sm.d;
      const left = sm.curv > 0; // sola dönüş -> levha sağ (dış) kenarda, ok sola
      const side = left ? -1 : 1;
      // levhayı biraz önceki noktaya göre konumla ki yaklaşan oyuncuya baksın
      const x = sm.x + sm.nx * side * (half + 1.2), z = sm.z + sm.nz * side * (half + 1.2);
      (left ? signs.L : signs.R).push({ x, z, yaw: Math.atan2(-sm.tx, -sm.tz) });
    }
    for (const [k, list] of Object.entries(signs)) {
      if (!list.length) continue;
      const tex = chevTex.clone();
      if (k === 'R') { tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = -1; tex.offset.x = 1; }
      tex.needsUpdate = true;
      const mat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: 0x332a00 });
      const im = new THREE.InstancedMesh(signGeo, mat, list.length);
      const legs = new THREE.InstancedMesh(postGeo2, postMat2, list.length * 2);
      list.forEach((p, j) => {
        const y = hAt(p.x, p.z);
        q.setFromAxisAngle(_v.set(0, 1, 0), p.yaw);
        m4.compose(_v.set(p.x, y, p.z), q, new THREE.Vector3(1, 1, 1));
        im.setMatrixAt(j, m4);
        const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
        for (const s2 of [-1, 1]) { m4.makeTranslation(p.x + rx * s2, y, p.z + rz * s2); legs.setMatrixAt(j * 2 + (s2 > 0 ? 1 : 0), m4); }
      });
      im.castShadow = true;
      g.add(im, legs);
    }

    // viraj bayrakları (çitin hemen içinde, keskin virajlarda)
    const poleGeo = new THREE.CylinderGeometry(0.1, 0.1, 2.6, 6); poleGeo.translate(0, 1.3, 0);
    const flagGeo = new THREE.BoxGeometry(0.05, 0.7, 1.1); flagGeo.translate(0, 2.2, 0.55);
    const poles = [];
    if (!hiSign) for (let d = track.startD + 60; d < track.finishD - 20; d += 34) {
      const s = samples[Math.min(N - 1, Math.round(d / 2))];
      for (const side of [-1, 1]) poles.push({ x: s.x + s.nx * side * (half - 0.3), z: s.z + s.nz * side * (half - 0.3), red: Math.round(d / 34) % 2 === 0, yaw: Math.atan2(s.tx, s.tz) });
    }
    for (const red of [true, false]) {
      const list = poles.filter((p) => p.red === red);
      if (!list.length) continue;
      const mat = new THREE.MeshLambertMaterial({ color: red ? 0xe23b3b : 0x2a6fdb });
      for (const geo of [poleGeo, flagGeo]) {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((p, k) => {
          q.setFromAxisAngle(_v.set(0, 1, 0), p.yaw + Math.PI);
          m4.compose(_v.set(p.x, hAt(p.x, p.z) - 0.1, p.z), q, new THREE.Vector3(1, 1, 1));
          im.setMatrixAt(k, m4);
        });
        g.add(im);
      }
    }

    yield;
    // ----- haritaya özel parçalar -----
    { const hucre = (gg, im, sz) => this._addCells(gg, im, sz);
      if (kim.gece) buildProjektor(g, track, hAt, hucre, this.dotTex);
      if (kim.buz) buildBuz(g, track, hAt, hucre, track.golY, !!cevreKur);
      buildKapilar(g, track, hAt, kim.gece); }
    yield;
    // ----- başlangıç ve bitiş kapıları -----
    const makeGate = (d, text, c1, c2, checker) => {
      const s = samples[Math.min(N - 1, Math.round(d / 2))];
      const yaw = Math.atan2(s.tx, s.tz);
      const arch = new THREE.Group();
      const postMat = new THREE.MeshLambertMaterial({ color: 0x24324a });
      const postGeo = new THREE.BoxGeometry(0.8, 9, 0.8);
      for (const sd of [-1, 1]) {
        const px = s.x + s.nx * sd * (half + 1.5), pz = s.z + s.nz * sd * (half + 1.5);
        const p = new THREE.Mesh(postGeo, postMat);
        p.position.set(px, hAt(px, pz) + 4, pz);
        g.add(p);
      }
      const tex = canvasTex(1024, 128, (c, w, h) => {
        const gr = c.createLinearGradient(0, 0, w, 0);
        gr.addColorStop(0, c1); gr.addColorStop(1, c2);
        c.fillStyle = gr; c.fillRect(0, 0, w, h);
        c.fillStyle = '#fff'; c.font = 'bold 80px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(text, w / 2, h / 2 + 4);
      }, false);
      const bm = new THREE.MeshBasicMaterial({ map: tex });
      const banner = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 3.8, 2.2, 0.3), [postMat, postMat, postMat, postMat, bm, bm]);
      banner.position.set(s.x, hAt(s.x, s.z) + 8.2, s.z);
      banner.rotation.y = yaw;
      g.add(banner);
      if (checker) {
        const ct = canvasTex(512, 32, (c) => {
          for (let x = 0; x < 32; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x * 16, y * 16, 16, 16); }
        }, false);
        const W = half * 2, segs = 24;
        const lg = new THREE.PlaneGeometry(W, 3, segs, 1);
        const lp = lg.attributes.position;
        // yere oturt
        const lineVerts = [];
        for (let k = 0; k < lp.count; k++) {
          const lx = lp.getX(k), ly = lp.getY(k);
          const wx = s.x + s.nx * lx + s.tx * ly, wz = s.z + s.nz * lx + s.tz * ly;
          lineVerts.push(wx, hAt(wx, wz) + 0.12, wz);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
        geo.setAttribute('uv', lg.attributes.uv);
        geo.setIndex(lg.index);
        geo.computeVertexNormals();
        g.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: ct, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
      }
      void arch;
    };
    const resortName = tabela(track.map.resort || track.map.name);
    this.gate = null;
    const gateUp = [];
    if (yeni('kapi')) { const hi = this.quality === 'high'; const son = buildFinish(g, track, hAt, this.assets, gateUp, hi); yield; const bas = yield* buildStart(g, track, hAt, this.assets, gateUp, hi); this.gate = { ...son, ...bas }; this.gate.update = (dt) => { this.gate.clock.ms = this.clockMs || 0; for (const u of gateUp) u(dt, this.time, this.camera.position); }; }
    else { makeGate(track.startD, `${resortName} · ${tabela('BAŞLANGIÇ')}`, '#1d7bf2', '#7b2ff7', false);
    makeGate(track.finishD, `${resortName} · ${tabela('BİTİŞ')}`, '#e63946', '#f4a100', true); }

    yield;
    // ----- kayak merkezi: telesiyej, dağ evleri, kar makineleri, tribün, panolar -----
    this.resort = yield* buildResort(g, track, lift, this.quality, this.assets, (gg, im, sz) => this._addCells(gg, im, sz));

    yield;
    // ----- uzaktaki dağlar (sırtlı, kayalık, karlı zirveler) -----
    if (vista) {
      const storm = track.map.id === 'firtina', hi = this.quality === 'high', put = () => {
        if (this.mapGroup !== g) return;
        const peaks = yeni('film') ? [] : buildPeaks(g, track, A, this.rangeUni, kim);
        if (yeni('bulut') && peaks.length) buildClouds(g, track, peaks, this.rangeUni, hi);
        if (yeni('savrulan')) { if (hi) buildSpindrift(g, track, hAt, this.rangeUni, storm); if (storm) buildGroundDrift(g, track, hAt); }
      };
      if (A.ready) put(); else A.promise.then(put);
    }
    const mProtos = this.rangeUni.uAmb ? [] : [buildMountain(1, th.mountains), buildMountain(2, th.mountains), buildMountain(3, th.mountains)];
    const mMat = A.ready && A.rockDiff ? mountainMaterial(A) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    const mSpots = [];
    const mCount = 48;
    for (let k = 0; k < mCount; k++) {
      const s = samples[Math.floor((k / mCount) * N)];
      const side = k % 2 ? 1 : -1;
      const lat = side * (520 + r() * 380);
      const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
      let near = Infinity;
      for (let t = 0; t < N; t += 8) near = Math.min(near, (samples[t].x - x) ** 2 + (samples[t].z - z) ** 2);
      if (Math.sqrt(near) < 420) continue;
      mSpots.push({ x, z, base: -s.d * track.slope, hgt: 230 + r() * 260, wid: 170 + r() * 120, rot: r() * 6.28 });
    }
    mProtos.forEach((geo, pi) => {
      const list = mSpots.filter((_, k) => k % 3 === pi);
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mMat, list.length);
      list.forEach((m, k) => {
        q.setFromAxisAngle(_v.set(0, 1, 0), m.rot);
        m4.compose(_v.set(m.x, m.base - 30, m.z), q, new THREE.Vector3(m.wid, m.hgt, m.wid));
        im.setMatrixAt(k, m4);
      });
      g.add(im);
    });
    yield;
    this._updateEnv(); yield;
    this._gok = this._applySky(track); yield;

    // ----- güçler: her biri kendi simgesi ve rengiyle -----
    const ITEM = { speed: ['⚡', '#ffc531'], ghost: ['👻', '#9fe8ff'], bullet: ['🎯', '#ff4d4d'] };
    const iconTex = {};
    const makeBox = yeni('guc') ? boxFactory(ITEM, this.dotTex) : null;
    if (!makeBox) for (const [k, [, color]] of Object.entries(ITEM)) iconTex[k] = iconTexture(k, color);
    const ringGeo = new THREE.TorusGeometry(1.35, 0.13, 8, 28);
    const beamGeo = new THREE.CylinderGeometry(0.35, 0.6, 14, 10, 1, true);
    const kutuParca = [];
    this.boxMeshes = track.boxes.map((b) => {
      if (makeBox) {
        const { grp, ring, disc, icon, glow, beam } = makeBox(b.type);
        grp.userData = { baseY: hAt(b.x, b.z) + 1.9, phase: b.i * 0.7, ring, icon, glow, shadow: disc };
        kutuParca.push({ grp, ring, beam, disc, glow, icon });
        grp.position.set(b.x, grp.userData.baseY, b.z); disc.position.set(b.x, hAt(b.x, b.z) + 0.16, b.z);
        g.add(disc, grp);
        return grp;
      }
      const grp = new THREE.Group();
      const col = new THREE.Color(ITEM[b.type][1]);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col }));
      const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex[b.type], transparent: true, depthWrite: false }));
      icon.scale.set(3, 3, 1);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 }));
      glow.scale.set(6, 6, 1);
      // uzaktan görünsün diye ışık sütunu
      const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.y = 6;
      grp.add(beam, glow, ring, icon);
      grp.userData = { baseY: hAt(b.x, b.z) + 1.9, phase: b.i * 0.7, ring, icon, glow };
      grp.position.set(b.x, grp.userData.baseY, b.z);
      const sh = new THREE.Mesh(new THREE.CircleGeometry(1.1, 16), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(b.x, hAt(b.x, b.z) + 0.08, b.z);
      g.add(sh);
      grp.userData.shadow = sh;
      g.add(grp);
      return grp;
    });
    // kutu başına beş çizim yerine parça türü başına tek çok kopyalı çizim (perf.js KutuBatch)
    this.kutular = kutuParca.length ? new KutuBatch(g, kutuParca) : null;
    this.camInit = false;
  }

  setBoxActive(i, active) {
    const m = this.boxMeshes[i];
    if (m) { m.visible = active; m.userData.shadow.visible = active; if (active) m.scale.setScalar(0.01); }
  }

  // ---------------- Kayakçılar ----------------
  addSkier(id, color, name, isMe, look = null) {
    this.removeSkier(id);
    const root = new THREE.Group();
    // hareket (takla) ekseni: gövdenin ağırlık merkezi civarı
    const pivot = new THREE.Group(); pivot.position.y = 1.2;
    const inner = new THREE.Group(); inner.position.y = -1.2;
    pivot.add(inner); root.add(pivot);
    const body = new THREE.Group();
    inner.add(body);
    const mats = [];
    // gerçekçi malzemeler: kumaş tulum, parlak kask, ayna gözlük, cilalı kayak
    const mk = (c, opts = {}) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, metalness: 0, ...opts }); mats.push(m); return m; };
    const main = mk(color, { roughness: 0.55 });
    const dark = mk(0x161b24, { roughness: 0.7 });
    const skin = mk(0xe8b893, { roughness: 0.75 });
    const white = mk(0xf2f4f7, { roughness: 0.5 });
    const goggle = mk(0xff9a1f, { metalness: 0.9, roughness: 0.08, emissive: 0x2a1000 });
    const helmet = mk(color, { roughness: 0.18, metalness: 0.1 });
    const skiMat = mk(0x0d1117, { roughness: 0.25, metalness: 0.2 });
    const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      parent.add(m);
      return m;
    };
    // kayaklar
    const skiGeo = new THREE.BoxGeometry(0.12, 0.035, 2.1, 1, 1, 6);
    const tipGeo = new THREE.BoxGeometry(0.12, 0.035, 0.3);
    const skis = new THREE.Group();
    inner.add(skis);
    for (const sx of [-0.24, 0.24]) {
      add(skis, skiGeo, skiMat, sx * 0.85, 0.04, 0);
      add(skis, tipGeo, main, sx * 0.85, 0.09, 1.16, -0.45);
    }
    // bacaklar (dizler bükülü)
    const legGeo = new THREE.CapsuleGeometry(0.11, 0.38, 6, 14);
    const bootGeo = new THREE.CapsuleGeometry(0.12, 0.2, 6, 12); bootGeo.rotateX(Math.PI / 2);
    for (const sx of [-0.22, 0.22]) {
      add(body, bootGeo, dark, sx, 0.2, 0.02);
      add(body, legGeo, dark, sx, 0.52, 0.12, -0.45);
      add(body, legGeo, main, sx, 0.95, 0.06, 0.55);
    }
    const torso = new THREE.Group();
    torso.position.set(0, 1.15, 0.0);
    torso.rotation.x = 0.55;
    body.add(torso);
    const torsoGeo = new THREE.CapsuleGeometry(0.25, 0.38, 8, 20); torsoGeo.scale(1, 1, 0.75);
    add(torso, torsoGeo, main, 0, 0.38, 0);
    const band = new THREE.CylinderGeometry(0.255, 0.255, 0.08, 20); band.scale(1, 1, 0.75);
    add(torso, band, white, 0, 0.5, 0); // şerit
    add(torso, new THREE.CapsuleGeometry(0.17, 0.22, 4, 8), dark, 0, 0.42, -0.22); // sırt çantası
    const head = new THREE.Group();
    head.position.set(0, 0.92, 0.06);
    head.rotation.x = -0.45;
    torso.add(head);
    add(head, new THREE.SphereGeometry(0.2, 20, 14), skin, 0, 0, 0);
    add(head, new THREE.SphereGeometry(0.235, 24, 14, 0, Math.PI * 2, 0, Math.PI / 1.8), helmet, 0, 0.035, -0.01);
    const gogGeo = new THREE.CapsuleGeometry(0.065, 0.22, 6, 12); gogGeo.rotateZ(Math.PI / 2);
    add(head, gogGeo, goggle, 0, 0.04, 0.165);
        // atkı
    const scarf = add(torso, new THREE.BoxGeometry(0.12, 0.08, 0.55), white, 0.12, 0.72, -0.4, 0.3);
    // kollar ve batonlar
    const armGeo = new THREE.CapsuleGeometry(0.075, 0.4, 6, 12);
    const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.35, 5);
    const poleMat = mk(0xcfd6de, { metalness: 0.8, roughness: 0.3 });
    const arms = [];
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(sx * 0.38, 0.62, 0.05);
      arm.rotation.set(0.9, 0, sx * 0.2);
      torso.add(arm);
      add(arm, armGeo, main, 0, -0.26, 0);
      add(arm, new THREE.SphereGeometry(0.09, 6, 6), dark, 0, -0.55, 0);
      arms.push(arm);
      // baton: elden geriye ve aşağı doğru
      add(body, poleGeo, poleMat, sx * 0.5, 0.55, -0.25, 0.86, 0, 0);
    }
    root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    // kayak izi: iki paralel oluk (her kayak için), uzun ömürlü, kuyrukta solar.
    // Halka tampon (iki kopya): her yeni noktada yalnızca o nokta GPU'ya yazılır, eski iz
    // hiç yeniden hesaplanmaz; solma gölgelendiricide mesafeden hesaplanır.
    const TP = this.quality === 'low' ? 200 : 380;
    const tgeo = new THREE.BufferGeometry();
    tgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TP * 2 * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    tgeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(TP * 2 * 4 * 2), 2).setUsage(THREE.DynamicDrawUsage));
    const tidx = [];
    for (let k = 0; k < TP * 2 - 1; k++) for (const o of [0, 2]) { const a = k * 4 + o, b = a + 4; tidx.push(a, b, a + 1, a + 1, b, b + 1); }
    tgeo.setIndex(tidx);
    tgeo.setDrawRange(0, 0);
    this._groove();
    const tUni = { uMap: { value: this.grooveTex }, uTail: { value: 0 }, uLen: { value: 1 } };
    const trail = new THREE.Mesh(tgeo, new THREE.ShaderMaterial({
      uniforms: tUni, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uMap; uniform float uTail; uniform float uLen; varying vec2 vUv;
        void main(){ vec4 c = texture2D(uMap, vec2(vUv.x, vUv.y * 0.5));
          c.a *= smoothstep(uTail, uTail + uLen * 0.35, vUv.y);
          if (c.a < 0.01) discard; gl_FragColor = c;
          #include <colorspace_fragment>
        }`,
    }));
    trail.frustumCulled = false;
    trail.renderOrder = 1;
    this.scene.add(trail);
    // isim etiketi
    let label = null;
    if (!isMe && name) {
      const tex = canvasTex(256, 64, (c, w, h) => {
        c.fillStyle = 'rgba(0,0,0,0.45)';
        c.beginPath(); c.roundRect(4, 8, w - 8, h - 16, 20); c.fill();
        c.fillStyle = color; c.beginPath(); c.arc(30, h / 2, 10, 0, 7); c.fill();
        c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.textBaseline = 'middle';
        c.fillText(name, 50, h / 2 + 1);
      }, false);
      label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
      label.scale.set(0.16, 0.04, 1); // ekranda sabit boyut
      label.position.y = 2.6;
      label.renderOrder = 10;
      root.add(label);
    }
    for (const m of mats) m.userData.baseOpacity = 1;
    this.scene.add(root);
    // gerçek insan modeli yüklüyse onu kullan (kodla çizilen model yedek olarak kalır)
    let real = null;
    if (this.assets.takim) {
      real = createTakimSkier(this.assets.takim, color, look, { ben: isMe, magaza: id === '__preview', ara: this.dilim || null, dusuk: gfxQuality() === 'low', orta: gfxQuality() !== 'high' });
      real.group.scale.setScalar(1.4); // oyunda net görünsün
      inner.add(real.group);
      body.visible = false; skis.visible = false;
      for (const m of real.mats) { m.userData.baseOpacity = 1; mats.push(m); }
    }
    classifyMaterials(root, false);
    const sk = { root, pivot, body, skis, torso, arms, scarf, mats, label, ghost: false, lean: 0, isMe, trail, tUni, TP, th: -1, tn: 0, tlast: null, tds: [], real };
    this.skiers.set(id, sk);
    return sk;
  }

  // mağaza için kayakçı önizlemesi (görünüm değişince yeniden kurulur)
  // poster arkasında hazırlık: verilen kökün gölgelendiricileri ekranı dondurmadan (arka planda) derlenir
  async onDerle(root) {
    const R = this.renderer; if (!R.compileAsync || !root) return;
    try {
      R.setRenderTarget(this.composer ? this.composer.rt : null); const p = R.compileAsync(root, this.camera, this.scene); R.setRenderTarget(null);
      await Promise.race([p, new Promise((r) => setTimeout(r, 4000))]);
    } catch (e) { R.setRenderTarget(null); }
  }

  // keskin: mağazada kayakçı yakından görünür, ekranın tam çözünürlüğü kullanılır. Ana menüde bütün vadi göründüğü için
  // yarıştaki çözünürlük yeter (tam çözünürlükte menü sahnesi telefonu zorluyordu).
  setPreview(look, color, keskin = false) {
    if (!this.track) return;
    if (look && this.previewAt && keskin !== !!this._keskin) { this._keskin = keskin; this._magazaCoz(keskin); }
    if (!look) { this._keskin = false; if (this.previewAt) this._magazaCoz(false); this.removeSkier('__preview'); this.previewAt = null; if (this.assets.takim) this.assets.takim.bosalt(); return; }
    const s = this.track.samples[Math.min(this.track.N - 1, 30)];
    if (!this.previewAt) { this._keskin = keskin; this._magazaCoz(keskin); }
    this.previewAt = { x: s.x + s.nx * 3, z: s.z + s.nz * 3, heading: Math.atan2(s.tx, s.tz) };
    const sk = this.skiers.get('__preview');
    if (!sk) { this.prevRot = 0; this.prevVel = 0; } else if (sk.real && sk.real.giy) { sk.real.giy(look, color); return; }
    this.addSkier('__preview', color, '', true, look);
  }

  _dropGear() { if (this.gear) { this.gear.dispose(); this.gear = null; } }
  removeSkier(id) {
    const sk = this.skiers.get(id);
    if (!sk) return;
    this._dropGear();
    this.scene.remove(sk.root);
    this.scene.remove(sk.trail);
    sk.trail.geometry.dispose();
    // kayakçıya özel çizilen dokular (kask, isim etiketi) ve parçalar yarıştan yarışa birikmesin; ortak gövde modeli kalır
    const asset = new Set();
    sk.root.traverse((o) => {
      if (o.geometry && !o.isSprite && !asset.has(o.geometry)) o.geometry.dispose();
      if (o.material && o.material.map && o.material.map.isCanvasTexture) o.material.map.dispose();
    });
    if (sk.real && sk.real.dispose) sk.real.dispose();
    this.skiers.delete(id);
  }

  clearSkiers() { for (const id of [...this.skiers.keys()]) this.removeSkier(id); }

  // Akrobasi görüntüsü: oyun kuralındaki süre (dur) sabittir, görüntüde dönüş uçuşa yayılır ve tam inişte
  // biter (erken bitip havada dik beklemez). İlerleme her karede kalan uçuş süresine göre ayarlanır.
  _trick(sk, st, airH, dt) {
    const T = sk.tk || (sk.tk = { i: -1, p: 0, d: 1, last: -1, lastP: 0, vh: 0, h: 0, left: 1, res: new THREE.Quaternion(), q: new THREE.Quaternion() });
    const cur = st.trick ?? -1;
    // kalan süre: zemine göre yükseklik ve düşme hızından
    const vh = (airH - T.h) / Math.max(dt, 1e-3); T.h = airH;
    T.vh += (Math.max(-30, Math.min(20, vh)) - T.vh) * Math.min(1, dt * 14);
    const left = (T.vh + Math.sqrt(Math.max(0, T.vh * T.vh + 72 * Math.max(0, airH)))) / 36;
    if (cur >= 0 && (cur !== T.last || (st.trickP || 0) < T.lastP - 0.3)) {
      // yeni hareket: öncekinden kalan açı yumuşakça erir
      T.res.copy(sk.pivot.quaternion); T.i = cur; T.p = 0; T.d = st.trickDir || 1; T.age = 0; T.left = left;
    }
    T.last = cur; T.lastP = st.trickP || 0;
    if (T.i >= 0) {
      const tr = TRICKS[T.i], end = airH < 0.12;
      T.age += dt; T.left += (left - T.left) * Math.min(1, dt * 10);
      const rate = (1 - T.p) / Math.max(0.02, T.left - 0.05);
      T.p += dt * Math.max(0.62 / tr.dur, Math.min(1.5 / tr.dur, rate));
      if (T.p >= 1 || st.crash || (end && T.age > 0.1)) { if (T.p < 1) T.res.copy(sk.pivot.quaternion); else T.res.identity(); T.i = -1; T.age = 1; sk.pivot.quaternion.copy(T.res); }
      else {
        trickQuat(THREE, T.q, tr, T.p, T.d);
        const k = 1 - Math.min(1, T.age / 0.3);
        if (k > 0) { T.res.slerp(_qI, Math.min(1, dt * 9)); sk.pivot.quaternion.copy(T.q).multiply(T.res); } else sk.pivot.quaternion.copy(T.q);
      }
    }
    if (T.i < 0) sk.pivot.quaternion.slerp(_qI, Math.min(1, dt * 14));
    st.tkI = T.i; st.tkP = T.p; st.tkD = T.d;
  }

  // st: {x,z,heading,vdir,steer,drift,ghost,spin,wobble,boost,speed,draft}
  updateSkier(id, st, dt) {
    const sk = this.skiers.get(id);
    if (!sk) return;
    const hAt = this.track ? this.track.heightAt : () => 0;
    const yg = hAt(st.x, st.z);
    const y = st.y != null ? Math.max(yg - 0.2, st.y) : yg;
    const airH = st.duz ? 0 : y - yg; // duz: kürsünün üstünde
    sk.root.position.set(st.x, y, st.z);
    const fx = Math.sin(st.heading), fz = Math.cos(st.heading);
    const pitchG = st.duz ? 0 : st.egim ?? Math.atan2(hAt(st.x - fx, st.z - fz) - hAt(st.x + fx, st.z + fz), 2);
    // havada gövde yere paralel kalmaya çalışır (iniş için)
    sk.pitch = (sk.pitch ?? pitchG) + (pitchG - (sk.pitch ?? pitchG)) * Math.min(1, dt * (airH > 0.5 ? 3 : 14));
    // yan eğim: kayaklar yamaçta yere paralel dursun (bir kenarı karın içine girmesin)
    const lx = Math.cos(st.heading), lz = -Math.sin(st.heading);
    const rollG = airH > 0.5 || st.duz ? 0 : Math.atan2(hAt(st.x + lx * 0.6, st.z + lz * 0.6) - hAt(st.x - lx * 0.6, st.z - lz * 0.6), 1.2);
    sk.roll = (sk.roll ?? rollG) + (rollG - (sk.roll ?? rollG)) * Math.min(1, dt * 12);
    sk.root.position.y += 0.05;
    // kazada gövde yerde kayarken yalnız biraz döner (tam tur dönüş mermi isabetine özel)
    if (st.crash) sk.spinK = 0.35; else if (Math.abs(st.spin || 0) < 0.05) sk.spinK = 1;
    sk.root.rotation.set(sk.pitch, st.heading + (st.spin || 0) * (sk.spinK ?? 1), sk.roll, 'YXZ');
    // serbest stil hareketi: ağırlık merkezi etrafında dönüş
    this._trick(sk, st, airH, dt);
    const sade = this.dn && this.dn.kar && !sk.isMe; // deneme anahtarı: rakipler kar savurmaz, iz bırakmaz
    this._trail(sk, st.x, yg, st.z, st.heading, !sade && !st.crash && !st.ghost && st.speed > 3 && airH < 0.15, st.drift ? 1 : 0);
    // kayakların savurduğu kar (_kayakKari) ve inişte yere çarpan kar
    const camD2 = (st.x - this.camera.position.x) ** 2 + (st.z - this.camera.position.z) ** 2;
    if (!sade && !st.ghost && camD2 < 4900 && (this.quality !== 'low' || Math.random() < 0.5)) {
      const fx2 = Math.sin(st.heading), fz2 = Math.cos(st.heading);
      const grounded = airH < 0.15;
      if (grounded && st.speed > 6 && !st.crash && !st.fin) this._kayakKari(st, dt, fx2, fz2, camD2);
      if (grounded && sk.wasAirH > 0.6 && !st.crash) {
        const n = Math.round((this.quality === 'low' ? 10 : 26) * Math.min(1, 0.4 + sk.wasAirH * 0.25)), v = st.speed * 0.8, eg = this._h(st.x + fx2, st.z + fz2) - this._h(st.x, st.z);
        for (let k = 0; k < n; k++) { // iniş: kayakların altından halka halinde fışkıran kar
          const a = k / n * 6.283 + Math.random() * 0.3, c = Math.sin(a) * (2 + Math.random() * 2.5), d = Math.cos(a) * (1.5 + Math.random() * 2);
          this.emitCrystal(st.x + Math.sin(a) * 0.3, 0.06, st.z + Math.cos(a) * 0.3, { vx: fx2 * v + c, vz: fz2 * v + d, vy: v * eg + 1.6 + Math.random() * 2, life: 0.4 + Math.random() * 0.3, size: 0.4 + Math.random() * 0.25, drag: 1 });
        }
      }
      sk.wasAirH = grounded ? 0 : Math.max(sk.wasAirH || 0, airH);
    }
    // düşme: yana yat
    const fallen = st.crash ? 1.2 : 0;
    sk.fall = (sk.fall || 0) + (fallen - (sk.fall || 0)) * Math.min(1, dt * 8);
    // yatış: direksiyon ve drift yönüne göre
    const targetLean = st.drift ? st.drift * 0.55 + st.steer * 0.15 : st.steer * 0.32;
    sk.lean += (targetLean - sk.lean) * Math.min(1, dt * 8);
    const wob = st.wobble ? Math.sin(this.time * 22) * 0.25 : 0;
    sk.body.rotation.z = sk.lean + wob + sk.fall;
    sk.skis.rotation.z = sk.lean * 0.5;
    sk.body.rotation.y = st.drift ? -st.drift * 0.25 : 0;
    const crouch = st.boost ? 0.18 : st.drift ? 0.1 : 0;
    sk.body.position.y += (-crouch - sk.body.position.y) * Math.min(1, dt * 8);
    sk.torso.rotation.x = 0.55 + (st.boost ? 0.25 : 0);
    // batonla itme animasyonu (yavaşken)
    const push = st.speed < 25 && !st.drift ? Math.sin(this.time * 7) * 0.5 : 0.15;
    sk.arms[0].rotation.x = 0.9 + push;
    sk.arms[1].rotation.x = 0.9 + push;
    sk.scarf.rotation.y = Math.sin(this.time * 12 + st.x) * 0.25;
    if (sk.real) {
      sk.real.update(st, dt, this.time, y, airH);
      // yan durma ve yerde kayma: kayaklardan öne savrulan kar taneleri
      const A = sk.real.anim, dig = Math.max(A.stop > 0.4 ? A.stop : 0, A.slide * 0.6);
      if (dig && st.speed > 1.5 && camD2 < 3600 && airH < 0.15) {
        const n = Math.floor(dig * (this.quality === 'low' ? 60 : 140) * dt + Math.random()), gy = this._h(st.x, st.z);
        for (let k = 0; k < n; k++) {
          const a = (Math.random() - 0.5) * 1.6, v = st.speed * 0.8 + 2 + Math.random() * 3, dx = Math.sin(st.heading + a), dz = Math.cos(st.heading + a);
          this.emitCrystal(st.x + fx * 0.4 + lx * (Math.random() - 0.5) * 1.4, 0.05, st.z + fz * 0.4 + lz * (Math.random() - 0.5) * 1.4, {
            floor: gy, vx: dx * v, vz: dz * v, vy: 1.2 + Math.random() * 2.4, life: 0.4 + Math.random() * 0.35, size: 0.09 + Math.random() * 0.1, drag: 0.8,
          });
        }
      }
    }
    if (st.boost && !st.ghost && camD2 < 3600) {
      // nitro: araba alevi yerine kayak kuyruklarından yükselen kar püskürmesi (horoz kuyruğu),
      // arkada asılı kalan toz bulutu ve gövdenin etrafından geriye akan rüzgar çizgileri
      const fx3 = Math.sin(st.heading), fz3 = Math.cos(st.heading);
      const sx3 = fz3, sz3 = -fx3;
      const grounded = airH < 0.15, low = this.quality === 'low';
      const n = Math.min(14, Math.floor((low ? 90 : 200) * dt + Math.random()));
      // kristaller kayakçıyla birlikte akar (yere göre durağan olsalar kameranın yanından anında geçip görünmezlerdi)
      const carry = st.speed * 0.8;
      const slope = this._h(st.x + fx3, st.z + fz3) - this._h(st.x, st.z); // eğim: yamaç boyunca insin
      const gy = this._h(st.x, st.z);
      // kayak kenarlarından yana ve hafif yukarı savrulan kar taneleri: kısa bir yay çizip hızla düşer
      if (grounded) for (let k = 0; k < n; k++) {
        const sd = k % 2 ? 1 : -1, r = Math.random(), back = 0.3 + Math.random() * 0.8;
        const out = 2.5 + r * 5.5;
        this.emitCrystal(st.x - fx3 * back + sx3 * sd * 0.2, 0.05, st.z - fz3 * back + sz3 * sd * 0.2, {
          floor: gy, vx: fx3 * carry + sx3 * sd * out, vz: fz3 * carry + sz3 * sd * out,
          vy: 1.2 + Math.random() * 2.6 + carry * slope, life: 0.45 + Math.random() * 0.35, size: 0.1 + Math.random() * 0.12, drag: 0.6,
        });
      }
      this._windSpawn(st, this._h(st.x, st.z), (low ? 18 : 36) * dt);
    }
    if (!!st.ghost !== sk.ghost) {
      sk.ghost = !!st.ghost;
      if (sk.real && sk.real.hayalet) sk.real.hayalet(sk.ghost);
      for (const m of sk.mats) {
        const b = m.userData.asil ||= { t: m.transparent, o: m.opacity }; // baştan saydam olan parça (vizör, kask çıkartması) güç bitince kendi hâline döner
        m.transparent = sk.ghost || b.t; m.opacity = sk.ghost ? 0.3 : b.o; m.needsUpdate = true;
        // buz mavisi parıltı: beyaz karın üstünde de siluet hep seçilir
        if (m.emissive) { b.e ||= { c: m.emissive.clone(), i: m.emissiveIntensity }; if (sk.ghost) { m.emissive.setHex(0x1668ff); m.emissiveIntensity = 0.75; } else { m.emissive.copy(b.e.c); m.emissiveIntensity = b.e.i; } }
      }
      sk.yakin = false;
    }
    if (sk.ghost) {
      const o = st.iz ? st.iz * THREE.MathUtils.smoothstep(camD2, 16, 70) : 0.6 + 0.1 * Math.sin(this.time * 5); // iz: kendi en iyi koşun
      for (const m of sk.mats) m.opacity = o;
      if (st.iz) sk.root.visible = o > 0.02; else if (camD2 < 2500 && airH < 0.3 && st.speed > 5) this.emit(st.x - fx * 0.9, 0.12, st.z - fz * 0.9, this.quality === 'low' ? 1 : 2, { color: 0x8cc8ff, speed: 0.4, up: 0.3, life: 0.5, vx: fx * st.speed * 0.55, vz: fz * st.speed * 0.55, spread: 0.6, size: 0.14 });
    } else if (!sk.isMe) this._yakinSolma(sk, y);
  }

  // Kameraya çok yaklaşan rakip yumuşakça saydamlaşır, dibine girince hiç çizilmez (kaskının içi görünmesin)
  _yakinSolma(sk, y) {
    const c = this.camera.position, d = Math.hypot(sk.root.position.x - c.x, y + 1.3 - c.y, sk.root.position.z - c.z);
    const o = this.camInited2 ? THREE.MathUtils.smoothstep(d, 1.9, 3.7) : 1, yakin = o < 0.99;
    sk.root.visible = o > 0.03;
    if (!yakin && !sk.yakin) return;
    if (yakin !== !!sk.yakin) {
      sk.yakin = yakin;
      for (const m of sk.mats) { const b = m.userData.asil ||= { t: m.transparent, o: m.opacity }; m.transparent = yakin || b.t; m.needsUpdate = true; }
    }
    for (const m of sk.mats) m.opacity = m.userData.asil.o * o;
  }

  // Ağaca çarpınca dallardan dökülen kar
  agacKari(x, z) {
    for (let k = this.quality === 'low' ? 24 : 70; k > 0; k--) {
      const a = Math.random() * 6.283, r = 0.3 + Math.random() * 1.8;
      this.emitCrystal(x + Math.sin(a) * r, 1.6 + Math.random() * 4, z + Math.cos(a) * r, { vx: Math.sin(a) * 0.6, vz: Math.cos(a) * 0.6, vy: -0.5 - Math.random() * 1.5, life: 0.7 + Math.random() * 0.6, size: Math.random() < 0.5 ? 0.35 + Math.random() * 0.4 : 0.14, drag: 0.8, op: 0.95 });
    }
  }

  // Kayakların kaldırdığı kar. Düz gidişte kuyruklarda alçak ince toz; dönüşte dıştaki kayağın kenarı boyunca açılan
  // perde; driftte iki kayaktan geniş yelpaze; nitroda yere yakın, hızlı taneler (duman gibi yükselmez).
  // Taneler kayakçının hızının çoğuyla akar; yere göre dursalar kameranın yanından bir karede geçip görünmezlerdi.
  _kayakKari(st, dt, fx, fz, camD2) {
    const far = camD2 > 400, nit = !!st.boost, dr = st.drift ? 1 : 0; // uzaktaki rakipte seyrek
    const hiz = Math.min(1.3, st.speed / 45), donus = dr || Math.min(1, Math.max(0, Math.abs(st.steer || 0) - 0.12) * 1.3);
    const say = (this.quality === 'low' ? 0.4 : this.quality === 'mid' ? 0.7 : 1) * (far ? 0.4 : 1) * hiz * dt;
    const yan = Math.sign(st.drift || st.steer || 0) || 1, sx = fz, sz = -fx; // steer > 0 sağa döner; kar virajın dışına, sola (+) gider
    const E = this._egim(st.x, st.z), R = Math.random, tasi = st.speed * (st.karTasi ?? 0.82);
    const at = (toz, geri, en, ileri, out, vy, omur, boy, op, dir) => {
      const vx = fx * tasi * ileri + sx * out, vz = fz * tasi * ileri + sz * out;
      const x = st.x - fx * geri + sx * en, z = st.z - fz * geri + sz * en;
      this.kar.ekle(toz, x, this._h(x, z), z, E[0], E[1], 0.03, vx, vy, vz, omur, boy, op, dir, E[2]);
    };
    // toz ve tane kümeleri: hepsi aynı esintiyle, birbirine yakın hızla çıkar; ayrı bulutlar değil tek bir kar yelpazesi görünür
    const es = 1 + 0.14 * Math.sin(this.time * 9 + st.x * 0.1) + 0.07 * Math.sin(this.time * 23);
    for (let n = Math.floor(say * (150 + donus * 170 + nit * 190) + R()); n > 0; n--) {
      const don = R() < donus, r = R(), sd = R() < 0.5 ? 1 : -1, kume = R() < 0.6 ? 1 : 0; // küme: taneler; öteki: altındaki yumuşak toz
      const om = kume ? 0.42 + R() * 0.25 : 0.5 + R() * 0.3, b = (kume ? 0.32 : 0.42) + R() * 0.2 + dr * 0.08, op = kume + (kume ? 1 : don || nit ? 0.72 : 0.5);
      if (don) at(true, 1 - R() * 1.5, yan * (0.12 + R() * 0.1), 0.92 + R() * 0.05, yan * es * (2 + 2 * hiz + dr * 0.6) * (0.35 + 0.75 * r), es * (1.9 + 1.6 * hiz + dr * 0.8) * (1.1 - 0.4 * r) * (kume ? 1.1 : 0.85), om, b, op, 1.1);
      else at(true, 0.7 + R() * 0.5, sd * 0.17, 0.92 + R() * 0.05, sd * es * (nit ? 0.8 + r * 2.4 : 0.2 + r * 0.7), es * (nit ? 1.8 + (1 - r) * 0.8 : 1.2 + R() * 0.5), om * 0.9, b * (nit ? 0.9 : 0.7), op, 0.9);
    }
    // taneler: kenardan yay çizerek kopar
    for (let n = Math.floor(say * (80 + donus * 170 + nit * 130) + R()); n > 0; n--) {
      const don = R() < donus, r = R(), sd = R() < 0.5 ? 1 : -1;
      at(false, don ? 0.9 - R() * 1.3 : 0.5 + R() * 0.7, don ? yan * 0.2 : sd * 0.17, 0.88 + R() * 0.16, don ? yan * (1.5 + r * 6.5) : sd * (0.2 + r * (nit ? 4 : 1.8)), 1 + R() * (don ? 3.6 : nit ? 1.8 : 2), 0.3 + R() * 0.4, 0.007 + r * r * 0.011, 1, 0.6);
    }
  }

  // kar makineleri yakındayken ince kar püskürtür
  _snowGuns(dt) {
    const spots = this.mapGroup && this.mapGroup.userData.snowGuns;
    if (!spots || !this.track) return;
    const cp = this.camera.position;
    for (const p of spots) {
      if ((p.x - cp.x) ** 2 + (p.z - cp.z) ** 2 > 90 * 90) continue;
      if (Math.random() > dt * 30) continue;
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      this.emit(p.x + fx * 1.2, this.track.heightAt(p.x, p.z) + 2.6, p.z + fz * 1.2, 1, { color: 0xffffff, speed: 1.5, up: 3, life: 1.6, vx: fx * 9, vz: fz * 9, spread: 0.8 });
    }
  }

  // ---------------- Mermiler ----------------
  addBullet(id, b) {
    const grp = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff3a0 }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex, color: 0xff7a1a, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(2.2, 2.2, 1);
    grp.add(core, glow);
    grp.position.set(b.x, this._h(b.x, b.z) + 1.0, b.z);
    this.scene.add(grp);
    this.bullets.set(id, grp);
  }
  updateBullet(id, b) {
    const m = this.bullets.get(id);
    if (m) m.position.set(b.x, this._h(b.x, b.z) + 1.0, b.z);
    if (Math.random() < 0.7) this.emit(b.x, 1.0, b.z, 1, { color: 0xffb04a, speed: 1, life: 0.3, up: 0.5 });
  }
  removeBullet(id) {
    const m = this.bullets.get(id);
    if (m) { this.scene.remove(m); this.bullets.delete(id); }
  }

  // ---------------- Parçacıklar ----------------
  _initParticles() {
    const MAX = 2400;
    this.pMax = MAX;
    this.pPos = new Float32Array(MAX * 3);
    this.pCol = new Float32Array(MAX * 3);
    this.pVel = new Float32Array(MAX * 3);
    this.pLife = new Float32Array(MAX);
    this.pLife0 = new Float32Array(MAX).fill(1);
    this.pT = new Float32Array(MAX);      // 0 doğuş → 1 ölüm (gölgelendiriciye)
    this.pSize = new Float32Array(MAX);
    this.pDrag = new Float32Array(MAX);
    this.pFloor = new Float32Array(MAX);
    this.pNext = 0;
    for (let i = 0; i < MAX; i++) { this.pPos[i * 3 + 1] = -1000; this.pT[i] = 1; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    geo.setAttribute('aT', new THREE.BufferAttribute(this.pT, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1));
    this.pGeo = geo;
    // yumuşak kar tozu: doğarken küçük ve yoğun, büyüyüp seyrelerek kaybolur; güneş yönünde parlar
    this.pUni = { uScale: { value: 400 }, uMap: { value: this.dotTex } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.pUni, transparent: true, depthWrite: false, vertexColors: true,
      vertexShader: `attribute float aT; attribute float aSize; varying vec3 vCol; varying float vA; uniform float uScale;
        void main(){ vCol = color; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float grow = 1.0 + aT * 1.6;
          vA = (1.0 - aT) * (1.0 - aT) * smoothstep(0.0, 0.08, aT + 0.02);
          gl_PointSize = aSize * grow * uScale / max(0.5, -mv.z);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vCol; varying float vA;
        void main(){ float a = texture2D(uMap, gl_PointCoord).a * vA; if (a < 0.01) discard;
          // hacim hissi: üst kısım güneşte parlak, alt kısım gölgede mavimsi
          vec2 pc = gl_PointCoord - 0.5;
          float lit = clamp(0.45 - pc.y * 1.8 - pc.x * 0.5, 0.0, 1.0);
          vec3 col = vCol * mix(vec3(0.5, 0.58, 0.76), vec3(1.12), lit);
          gl_FragColor = vec4(col, a * 0.95);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);
    this.kar = new KarPuskurtme(null); this.scene.add(this.kar.mesh);
    this.cizgi = new Cizgiler(); this.renderer.compile(this.cizgi.scene, this.cizgi.cam); this.gost = new Gosterge(); this.renderer.compile(this.gost.scene, this.gost.cam); // gölgelendirici yarışın ortasında değil, şimdi derlenir
    this._karI = new THREE.Color(); this._karG = new THREE.Color(0.35, 0.45, 0.6);
    this.assets.promise.then(() => { this.kar.uni.uMap.value = this.assets.karTozu; });
  }

  emit(x, y, z, n, o = {}) {
    const col = new THREE.Color(o.color ?? 0xffffff);
    const sp = o.speed ?? 4;
    this.pNew = true;
    for (let k = 0; k < n; k++) {
      const i = this.pNext;
      this.pNext = (this.pNext + 1) % this.pMax;
      this.pPos[i * 3] = x + (Math.random() - 0.5) * (o.spread ?? 0.4);
      const fl = this._h(x, z);
      this.pFloor[i] = fl + 0.05;
      this.pPos[i * 3 + 1] = fl + y;
      this.pPos[i * 3 + 2] = z + (Math.random() - 0.5) * (o.spread ?? 0.4);
      this.pVel[i * 3] = (o.vx ?? 0) + (Math.random() - 0.5) * sp;
      this.pVel[i * 3 + 1] = (o.up ?? 2) + Math.random() * sp * 0.5;
      this.pVel[i * 3 + 2] = (o.vz ?? 0) + (Math.random() - 0.5) * sp;
      this.pCol[i * 3] = col.r; this.pCol[i * 3 + 1] = col.g; this.pCol[i * 3 + 2] = col.b;
      this.pLife[i] = this.pLife0[i] = (o.life ?? 0.6) * (0.6 + Math.random() * 0.6);
      this.pT[i] = 0;
      this.pSize[i] = (o.size ?? 0.45) * (0.7 + Math.random() * 0.6);
      this.pDrag[i] = o.drag ?? 0.8;
    }
  }

  // ---------------- Gösterişli efektler ----------------
  _fxInit() {
    if (this.fx) return;
    this.fx = [];
    this.ringTex = canvasTex(128, 128, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.75, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }, false);
    this.rayTex = canvasTex(64, 256, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const g2 = c.createLinearGradient(0, 0, w, 0);
      g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.5, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)');
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = g2; c.fillRect(0, 0, w, h);
    }, false);
  }
  _fxAdd(obj, life, step) { this.scene.add(obj); this.fx.push({ obj, t: 0, life, step }); }
  _stepFx(dt) {
    if (!this.fx) return;
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) { this.scene.remove(f.obj); f.obj.traverse((o) => { if (o.material) o.material.dispose(); if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); this.fx.splice(i, 1); continue; }
      f.step(f.obj, k, dt);
    }
  }
  // güç alınca: yerden genişleyen halka, yukarı fışkıran ışık sütunu, renkli kıvılcımlar
  fxPickup(x, z, color) {
    this._fxInit();
    const y = this._h(x, z);
    const col = new THREE.Color(color);
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: col, side: THREE.DoubleSide };
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.ringTex, ...add }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, y + 0.15, z);
    this._fxAdd(ring, 0.7, (o, k) => { const s = 1 + k * 9; o.scale.set(s, s, 1); o.material.opacity = (1 - k) * 1.2; });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 14, 20, 1, true), new THREE.MeshBasicMaterial({ map: this.rayTex, ...add }));
    pillar.position.set(x, y + 7, z);
    this._fxAdd(pillar, 0.9, (o, k) => { o.scale.set(1 - k * 0.6, 0.4 + k * 0.8, 1 - k * 0.6); o.material.opacity = (1 - k); o.rotation.y += 0.1; });
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    flash.position.set(x, y + 1.2, z);
    this._fxAdd(flash, 0.45, (o, k) => { const s = 3 + k * 7; o.scale.set(s, s, 1); o.material.opacity = 1 - k; });
    this.emit(x, 1.0, z, 50, { color, speed: 10, up: 7, life: 0.9, spread: 1.2 });
    this.emit(x, 0.4, z, 30, { color: 0xffffff, speed: 6, up: 3, life: 0.6, spread: 1 });
  }
  // nitro / turbo başlarken: kar patlaması (yerde halka halinde savrulan kar), geriye fışkıran kar bulutu,
  // ince hava şok dalgası ve rüzgar çizgisi patlaması. Güç (1–3) turbo kademesine göre büyür; renk yok, hep kar.
  fxBoost(x, z, heading, color, power = 2, speed = 35) {
    this._fxInit();
    void color;
    const P = Math.max(1, Math.min(3, power || 2));
    const y = this._h(x, z);
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const low = this.quality === 'low';
    const sl = (this._h(x + fx, z + fz) - y) * speed * 0.78;
    // turbo anında kayaklardan iki yana yelpaze gibi kar taneleri savrulur (duman bulutu yok)
    const N = Math.round((low ? 40 : 90) * (0.6 + P * 0.25));
    const sx = fz, sz = -fx;
    for (let k = 0; k < N; k++) {
      const sd = k % 2 ? 1 : -1, r = Math.random(), out = 4 + r * (5 + P * 2.5);
      const back = Math.random() * 1.2;
      this.emitCrystal(x - fx * back + sx * sd * 0.25, 0.05, z - fz * back + sz * sd * 0.25, {
        floor: y, vx: fx * speed * 0.78 + sx * sd * out, vz: fz * speed * 0.78 + sz * sd * out,
        vy: 1.5 + Math.random() * (2 + P * 0.8) + sl,
        life: 0.5 + Math.random() * 0.4, size: 0.1 + Math.random() * 0.13, drag: 0.5,
      });
    }
    // hava şok dalgası: beyaz, saydam, hareket yönüne dik genişleyen halka (renkli parlama değil)
    for (let n = 0; n < (P >= 3 ? 2 : 1); n++) {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.ringTex, transparent: true, depthWrite: false, color: 0xffffff, side: THREE.DoubleSide, opacity: 0 }));
      ring.position.set(x, y + 1.0, z); ring.rotation.set(0, heading, 0);
      const delay = n * 0.1;
      this._fxAdd(ring, 0.5 + delay, (o, k, dt) => {
        const kk = Math.max(0, (k * (0.5 + delay) - delay) / 0.5);
        const sc = 1 + kk * (4 + P * 1.5); o.scale.set(sc, sc * 0.8, 1); o.material.opacity = kk > 0 ? (1 - kk) * (0.1 + P * 0.02) : 0;
        o.position.x += fx * dt * speed * 0.75; o.position.z += fz * dt * speed * 0.75;
      });
    }
    this._windSpawn({ x, z, heading, speed }, y, 10 + P * 6, 1.4);
  }

  // ---- rüzgar çizgileri: hareket yönünde uzayan ince, saydam beyaz şeritler (kameraya dönük) ----
  _initWind() {
    const N = 96;
    const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0.5, 0, 0);
    const aA = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
    geo.setAttribute('aA', aA);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `attribute float aA; varying float vA; varying vec2 vUv;
        void main(){ vA = aA; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying float vA; varying vec2 vUv;
        void main(){ float along = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
          float across = pow(1.0 - abs(vUv.y - 0.5) * 2.0, 1.6);
          float a = along * across * vA; if (a < 0.004) discard;
          // karın üstünde de seçilsin: ortası serin mavi-gri, kenarları beyaz (havanın sıkışması gibi)
          gl_FragColor = vec4(mix(vec3(1.0), vec3(0.62, 0.72, 0.86), across * 0.8), a);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) mesh.setMatrixAt(i, zero);
    this.scene.add(mesh);
    this.wind = { mesh, aA, N, next: 0, items: Array.from({ length: N }, () => ({ t: 1, life: 1, p: new THREE.Vector3(), d: new THREE.Vector3(), vel: new THREE.Vector3(), len: 1, w: 0.04, a: 0.5 })) };
  }
  _windSpawn(st, gy, count, spreadK = 1) {
    if (!this.wind) this._initWind();
    const W = this.wind;
    let n = Math.floor(count + Math.random());
    const fx = Math.sin(st.heading), fz = Math.cos(st.heading), spd = st.speed || 30;
    const slope = this._h(st.x + fx, st.z + fz) - this._h(st.x, st.z);
    while (n-- > 0) {
      const it = W.items[W.next]; W.next = (W.next + 1) % W.N;
      const ang = (Math.random() - 0.5) * Math.PI * 1.3, r = (0.55 + Math.random() * 1.2) * spreadK;
      const sx = fz * Math.sin(ang) * r, sz = -fx * Math.sin(ang) * r;
      const ahead = -0.5 + Math.random() * 3.5;
      it.p.set(st.x + sx + fx * ahead, gy + 0.35 + (Math.cos(ang) * 0.5 + 0.5) * 1.7 * r, st.z + sz + fz * ahead);
      it.d.set(-fx + (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.05, -fz + (Math.random() - 0.5) * 0.08).normalize();
      it.vel.set(fx, slope, fz).multiplyScalar(spd * (0.72 + Math.random() * 0.12)); // rüzgar kayakçıyla akar, yavaşça geride kalır
      it.len = 1.0 + spd * 0.035 + Math.random() * 0.8; it.w = 0.03 + Math.random() * 0.035;
      it.life = 0.3 + Math.random() * 0.25; it.t = 0; it.a = 0.5 + Math.random() * 0.35;
    }
  }
  _stepWind(dt) {
    const W = this.wind; if (!W) return;
    const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
    const cp = this.camera.position;
    let any = false;
    for (let i = 0; i < W.N; i++) {
      const it = W.items[i];
      if (it.t >= it.life) { if (W.aA.array[i] !== 0) { W.aA.array[i] = 0; m.makeScale(0, 0, 0); W.mesh.setMatrixAt(i, m); any = true; } continue; }
      it.t += dt; any = true;
      const k = Math.min(1, it.t / it.life);
      it.p.addScaledVector(it.vel, dt);
      Z.subVectors(cp, it.p).normalize();
      Y.crossVectors(it.d, Z).normalize();
      Z.crossVectors(it.d, Y);
      X.copy(it.d).multiplyScalar(it.len * (0.6 + 0.4 * k));
      m.makeBasis(X, Y.multiplyScalar(it.w), Z); m.setPosition(it.p);
      W.mesh.setMatrixAt(i, m);
      W.aA.array[i] = Math.sin(Math.PI * k) * it.a;
    }
    if (any) { W.mesh.instanceMatrix.needsUpdate = true; W.aA.needsUpdate = true; }
  }

  burst(x, z, color = 0xffffff, n = 30) {
    this.emit(x, 0.6, z, n, { color, speed: 9, up: 3, life: 0.7, spread: 1 });
  }

  _stepParticles(dt) {
    const P = this.pPos, V = this.pVel, L = this.pLife, A = this.pGeo.attributes;
    let live = false;
    for (let i = 0; i < this.pMax; i++) {
      if (L[i] <= 0) continue;
      live = true;
      L[i] -= dt;
      if (L[i] <= 0) { P[i * 3 + 1] = -1000; this.pT[i] = 1; continue; }
      this.pT[i] = 1 - L[i] / this.pLife0[i];
      const dr = Math.exp(-this.pDrag[i] * dt); // hava direnci: toz bulutu yavaşlayıp asılı kalır
      V[i * 3] *= dr; V[i * 3 + 2] *= dr;
      V[i * 3 + 1] = V[i * 3 + 1] * dr - 9 * dt;
      P[i * 3] += V[i * 3] * dt;
      P[i * 3 + 1] = Math.max(this.pFloor[i], P[i * 3 + 1] + V[i * 3 + 1] * dt);
      P[i * 3 + 2] += V[i * 3 + 2] * dt;
    }
    if (live) A.position.needsUpdate = A.aT.needsUpdate = true;
    if (this.pNew) { A.color.needsUpdate = A.aSize.needsUpdate = true; this.pNew = false; } // renk ve boy yalnız doğuşta değişir
  }

  // ---- savrulan kar (kar.js): boyu 0,3 m'den büyük olan toz öbeği ya da tane kümesi, küçüğü tek tane ----
  // vy dünya hızıdır; eğimden gelen payı çıkarılır ki tane yamaç boyunca insin, zeminin içine girmesin
  emitCrystal(x, y, z, o) {
    const E = this._egim(x, z), toz = o.size > 0.3;
    this.kar.ekle(toz, x, this._h(x, z), z, E[0], E[1], y, o.vx, o.vy - E[0] * o.vx - E[1] * o.vz, o.vz, o.life, toz ? o.size : o.size * 0.12, (o.op ?? 0.8) + (toz && Math.random() < 0.6 ? 1 : 0), o.drag ?? 0.25, E[2]);
  }
  // zeminin eğimi ve o yerin güneş alma oranı; aynı kayakçının ardışık taneleri için bir kez hesaplanır
  _egim(x, z) {
    const E = this._eg ||= [0, 0, 1, 1e9, 1e9, null];
    if ((x - E[3]) ** 2 + (z - E[4]) ** 2 < 0.5 && E[5] === this.mapGroup) return E;
    E[0] = (this._h(x + 0.8, z) - this._h(x - 0.8, z)) / 1.6; E[1] = (this._h(x, z + 0.8) - this._h(x, z - 0.8)) / 1.6; E[2] = 1; E[3] = x; E[4] = z; E[5] = this.mapGroup;
    const B = this._sunBake, G = this.track && this.track.grid;
    if (B && G && B.g === this.mapGroup) { const i = Math.round((x - G.minX) / G.C), j = Math.round((z - G.minZ) / G.C); if (i >= 0 && j >= 0 && i < G.nx && j < G.nz) E[2] = B.tg.attributes.aSun.array[j * G.nx + i] / 255; }
    return E;
  }

  // Havada süzülen ince kar: farklı boyda tanecikler, rüzgârla yana savrulur, kendi etrafında döner gibi
  // parıldar (güneşe bakan an ışıldar). Kameranın çevresinde 80 m'lik kutuda dolaşır.
  _snowKey() { return yeni('karyagisi') ? this.quality + (this.track && this.track.map.id === 'firtina' ? 'tipi' : '') : 'eski' + this.quality; }
  _initSnowfall() {
    if (this.snow) { this.scene.remove(this.snow); this.snow.geometry.dispose(); this.snow.material.dispose(); }
    const key = this._snowKey();
    if (yeni('karyagisi')) {
      const storm = key.endsWith('tipi');
      this.snow = buildSnowfall(Math.round((this.quality === 'high' ? 2000 : 1000) * (storm ? 2.4 : 1)), storm); this.snow.userData.key = key;
      this.snowUni = null; this.scene.add(this.snow); return;
    }
    const n = { low: 400, mid: 550, high: 700 }[this.quality];
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 80;
      pos[i * 3 + 1] = Math.random() * 30;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 80;
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.snowUni = { uTime: { value: 0 }, uScale: { value: 400 }, uSun: { value: this.sunDir } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.snowUni, transparent: true, depthWrite: false,
      vertexShader: `attribute float aSeed; uniform float uTime; uniform float uScale; uniform vec3 uSun; varying float vA; varying float vTw;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d = -mv.z;
          float sz = mix(0.025, 0.09, aSeed * aSeed);                  // çoğu toz kadar ince, birkaçı iri lapa
          vTw = pow(0.5 + 0.5 * sin(uTime * (2.0 + aSeed * 5.0) + aSeed * 40.0), 8.0); // dönerken güneşi yakalama anı
          gl_PointSize = clamp(sz * (1.0 + vTw * 1.5) * uScale / max(0.3, d), 1.0, 26.0);
          vA = smoothstep(0.6, 2.5, d) * (1.0 - smoothstep(26.0, 40.0, d)) * (0.45 + 0.55 * aSeed);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; varying float vTw;
        void main(){ vec2 pc = gl_PointCoord - 0.5; float r = length(pc);
          float a = smoothstep(0.5, 0.0, r);
          a = a * a * vA * (0.7 + vTw * 0.8); if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(1.0) + vTw * 0.3, a);
          #include <colorspace_fragment>
        }`,
    });
    this.snow = new THREE.Points(geo, mat);
    this.snow.frustumCulled = false; this.snow.userData.key = key;
    this.scene.add(this.snow);
  }

  _stepSnow(dt) {
    if (this.snow.userData.step) { this.snow.userData.step(dt, this.time, this.pUni ? this.pUni.uScale.value : 400); return; }
    const p = this.snow.geometry.attributes.position.array, sd = this.snow.geometry.attributes.aSeed.array;
    const c = this.camera.position, t = this.time;
    if (this.snowUni) { this.snowUni.uTime.value = t; if (this.pUni) this.snowUni.uScale.value = this.pUni.uScale.value; }
    // rüzgâr: yavaş değişen esinti, tanecikler süzülerek iner (kar yağışı değil, havada asılı ince kar)
    const wx = Math.sin(t * 0.13) * 1.6 + 0.8, wz = Math.cos(t * 0.09) * 1.1;
    for (let i = 0, k = 0; i < p.length; i += 3, k++) {
      const s = sd[k];
      p[i + 1] -= dt * (0.5 + s * 1.3);
      p[i] += (wx + Math.sin(t * (0.7 + s) + k) * 0.9) * dt;
      p[i + 2] += (wz + Math.cos(t * (0.6 + s) + k * 1.3) * 0.9) * dt;
      const dx = p[i] - c.x, dz = p[i + 2] - c.z, dy = p[i + 1] - c.y;
      if (dx > 40) p[i] -= 80; else if (dx < -40) p[i] += 80;
      if (dz > 40) p[i + 2] -= 80; else if (dz < -40) p[i + 2] += 80;
      if (dy < -12) p[i + 1] += 30; else if (dy > 18) p[i + 1] -= 30;
    }
    this.snow.geometry.attributes.position.needsUpdate = true;
  }

  _trail(sk, x, y, z, dir, on, slide = 0) {
    const last = sk.tlast;
    if (last && (x - last.x) ** 2 + (z - last.z) ** 2 < 0.5) return;
    if (!on && (!last || last.gap)) return;
    const d = last ? last.d + Math.hypot(x - last.x, z - last.z) : 0;
    const cx = Math.cos(dir), cz = -Math.sin(dir);
    // havadan/boşluktan sonra: önce sıfır genişlikli nokta, boşluğun üstüne iz çizilmesin
    if (on && last && last.gap) this._trailPut(sk, x, y, z, cx, cz, 0.17, 0, d);
    // driftte kayaklar yana kayar: oluklar genişleyip tek bir sürtünme izine dönüşür
    this._trailPut(sk, x, y, z, cx, cz, 0.17 + slide * 0.05, on ? 0.075 + slide * 0.28 : 0, d);
    sk.tlast = { x, z, d, gap: !on };
  }

  _trailPut(sk, x, y, z, cx, cz, sp, wd, d) {
    const TP = sk.TP;
    sk.th = (sk.th + 1) % TP;
    sk.tn = Math.min(TP, sk.tn + 1);
    sk.tds[sk.th] = d;
    const g = sk.trail.geometry;
    const pa = g.attributes.position, ua = g.attributes.uv;
    const P = pa.array, U = ua.array;
    for (const slot of [sk.th, sk.th + TP]) {
      let k = slot * 12, ku = slot * 8;
      for (const s of [1, -1]) {
        const ox = x + cx * sp * s, oz = z + cz * sp * s;
        P[k++] = ox + cx * wd; P[k++] = y + 0.04; P[k++] = oz + cz * wd;
        P[k++] = ox - cx * wd; P[k++] = y + 0.04; P[k++] = oz - cz * wd;
        U[ku++] = 0; U[ku++] = d; U[ku++] = 1; U[ku++] = d;
      }
      pa.addUpdateRange(slot * 12, 12); ua.addUpdateRange(slot * 8, 8);
    }
    pa.needsUpdate = true; ua.needsUpdate = true;
    const n = sk.tn, start = sk.th + TP - n + 1;
    g.setDrawRange(start * 12, Math.max(0, (n - 1) * 12));
    const tail = sk.tds[(sk.th - n + 1 + TP) % TP] || 0;
    sk.tUni.uTail.value = tail; sk.tUni.uLen.value = Math.max(1, d - tail);
  }

  // Mermi gücü elindeyken nişan göstergesi: karın üstüne yapışık, ileri akan oklar ve
  // menzilin sonunda dönen bir nişangâh. Önündeki bir rakip nişan çizgisine yakınsa
  // nişangâh ona kilitlenir (kırmızı) ve mermi oraya gider.
  updateAim(on, x, z, heading, active = false, lock = null) {
    const NCH = 10, SP = 4.2, START = 6, RANGE = START + NCH * SP;
    if (!this.aim) {
      const grp = new THREE.Group();
      const sh = new THREE.Shape();
      sh.moveTo(0, 1.1); sh.lineTo(1.25, -0.2); sh.lineTo(0.8, -0.2); sh.lineTo(0, 0.55); sh.lineTo(-0.8, -0.2); sh.lineTo(-1.25, -0.2); sh.closePath();
      const cg = new THREE.ShapeGeometry(sh); cg.rotateX(-Math.PI / 2); cg.rotateY(Math.PI);
      const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
      const chev = new THREE.InstancedMesh(cg, cm, NCH);
      chev.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NCH * 3), 3);
      chev.frustumCulled = false;
      // nişangâh: halka + dört çentik + merkez nokta
      const rg = new THREE.RingGeometry(1.5, 1.85, 40); rg.rotateX(-Math.PI / 2);
      const tick = [];
      for (let k = 0; k < 4; k++) { const t = new THREE.PlaneGeometry(0.22, 0.9); t.rotateX(-Math.PI / 2); t.translate(0, 0, 2.35); t.rotateY(k * Math.PI / 2); tick.push(t); }
      const dot = new THREE.CircleGeometry(0.25, 16); dot.rotateX(-Math.PI / 2);
      const rm = new THREE.MeshBasicMaterial({ color: 0xffa53a, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
      const ret = new THREE.Group();
      const ring = new THREE.Mesh(rg, rm);
      const ticks = new THREE.Mesh(mergeGeometries(tick), rm);
      const center = new THREE.Mesh(dot, rm);
      ret.add(ring, ticks, center);
      // kilit: hedefin üstünde dikey işaret
      const lockM = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 4), new THREE.MeshBasicMaterial({ color: 0xff3b30, toneMapped: false }));
      lockM.rotation.x = Math.PI;
      grp.add(chev, ret, lockM);
      grp.renderOrder = 5;
      this.scene.add(grp);
      this.aim = { grp, chev, ret, ticks, rm, lockM, appear: 0 };
    }
    const A = this.aim;
    A.grp.visible = !!on;
    if (!on) { A.appear = 0; return; }
    A.appear = Math.min(1, A.appear + 0.08);
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const hAt = (px, pz) => this._h(px, pz);
    const scroll = (this.time * (active ? 16 : 7)) % SP;
    const reach = lock ? Math.min(RANGE, Math.hypot(lock.x - x, lock.z - z)) : RANGE;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    const base = active ? (lock ? 0xff3b30 : 0xffa53a) : 0xffc27a;
    for (let i = 0; i < NCH; i++) {
      const d = START + i * SP + scroll;
      const px = x + fx * d, pz = z + fz * d;
      const y0 = hAt(px - fx, pz - fz), y1 = hAt(px + fx, pz + fz);
      e.set(Math.atan2(y0 - y1, 2), heading, 0, 'YXZ'); q.setFromEuler(e);
      const grow = Math.min(1, A.appear * NCH - i); // açılırken sırayla belirir
      const sc = Math.max(0.001, grow) * (active ? 1.8 : 1.4);
      m4.compose(_v.set(px, hAt(px, pz) + 0.18, pz), q, new THREE.Vector3(sc, 1, sc));
      A.chev.setMatrixAt(i, m4);
      // uçta ve menzil dışında söner
      const f = d > reach ? 0 : Math.min(1, (d - START + 0.5) / 4) * Math.min(1, (reach - d) / 5 + 0.2);
      col.set(base).multiplyScalar(active ? 1 : 0.85);
      if (f < 1) { m4.compose(_v.set(px, hAt(px, pz) + 0.18, pz), q, new THREE.Vector3(sc * f, 1, sc * f)); A.chev.setMatrixAt(i, m4); }
      A.chev.setColorAt(i, col);
    }
    A.chev.instanceMatrix.needsUpdate = true; A.chev.instanceColor.needsUpdate = true;
    // nişangâh: menzil sonunda ya da kilitli rakipte
    let rx, rz;
    if (lock) { rx = lock.x; rz = lock.z; } else { rx = x + fx * RANGE; rz = z + fz * RANGE; }
    const pulse = 1 + 0.08 * Math.sin(this.time * 10);
    A.ret.position.set(rx, hAt(rx, rz) + 0.2, rz);
    A.ret.rotation.y = this.time * (lock ? 4 : 1.5);
    A.ret.scale.setScalar((lock ? 1.1 : 2.1) * pulse * A.appear);
    A.rm.color.set(lock ? 0xff3b30 : 0xffa53a);
    A.rm.opacity = active ? 0.95 : 0.6;
    A.lockM.visible = !!lock;
    if (lock) { A.lockM.position.set(rx, hAt(rx, rz) + 3.2 + 0.25 * Math.sin(this.time * 8), rz); A.lockM.rotation.y = this.time * 3; }
  }

  _h(x, z) { return this.track ? this.track.heightAt(x, z) : 0; }

  // sert çarpmada kısa bir görüntü sıçraması: kamera bir an kayakçıya doğru atılır
  darbe(a) { this.darbeK = a; }
  // Telefonun son yarışta oturduğu çözünürlük; bir sonraki yarış oradan başlar ki ilk saniyelerde takılıp düşmesin
  prKaydet() {
    const pr = this.renderer.getPixelRatio();
    try { const k = JSON.parse(localStorage.getItem('buzkayagi_pr') || '{}'); if (pr >= this.maxPR - 0.01) delete k[this.quality]; else k[this.quality] = +pr.toFixed(2); localStorage.setItem('buzkayagi_pr', JSON.stringify(k)); } catch (e) { /* kayıt kapalı */ }
  }
  _prBasla() {
    let pr = this.maxPR;
    try { const k = JSON.parse(localStorage.getItem('buzkayagi_pr') || '{}')[this.quality]; if (k) pr = Math.max(this.minPR, Math.min(this.maxPR, k)); } catch (e) { /* kayıt kapalı */ }
    if (Math.abs(this.renderer.getPixelRatio() - pr) > 0.01) this._setPR(pr);
    // düşük başlayan telefon üst kademeyi ancak yarış oturunca, sakin bir anda dener
    if (pr < this.maxPR - 0.01) { const now = performance.now(); this._ar = { last: now, ema: 16.7 * ((this.kareMs || 16.7) / 16.7), t0: now, good: 0, ban: now + 20000, cap: this.maxPR, k: (this.kareMs || 16.7) / 16.7 }; }
  }

  // Ana menü (film afişi): kayakçı yamaçtan oyuncuya doğru iner, önünde yan dönüp kayarak durur, kayakların kenarından kalkan kar bulutu kamerayı kaplar (karbulut.js).
  // Sonra orada bekler: nefes alır, ağırlığını değiştirir, etrafa bakar. Kamera alçakta ve yokuş yukarı bakar; arkada dağlar görünür.
  get menuGelis() { return !!this._mY && this._mY.x != null && this.time - this._mY.t0 < 1.3 + KAR_SURE; } // iniş, duruş ve kar 60 kare çizilir, bekleyiş 30
  get menuKarda() { const f = this._mY && this.bulut ? this.time - this._mY.t0 - 1.3 : 0; return f > 0.62 && f < 1.2; } // kamera kar içinde: yazılar da görünmez (main.js menuCiz)
  // kar bulutunun görseli ve gölgelendiricisi menü görünmeden hazırlanır; inmezse kayakçı bulutsuz durur
  async menuKarYukle(adres) {
    if (this.bulut || !yeni('karbulut')) return;
    const y = await fetch(adres); if (!y.ok) return; const b = await createImageBitmap(await y.blob()); if (this.bulut) return;
    const B = new KarBulut(b); this.scene.add(B.mesh); this.renderer.initTexture(B.tex); B.mesh.visible = true; await this.onDerle(B.mesh); B.mesh.visible = false; this.bulut = B;
  }
  menuBasla() { this._mY = null; } // menüye her dönüşte kayakçı yeniden gelir
  // Yer: düz ve engelsiz bir parça; kayakçının yüzüne güneş vursun, tam arkasında ağaç olmasın, yokuş dağları kapatmasın
  _menuYer() {
    const T = this.track; if (this._mY && this._mY.T === T) return this._mY;
    let en = this._mYer && this._mYer.T === T ? this._mYer : null; const gh = Math.hypot(this.sunDir.x, this.sunDir.z) || 1;
    if (!en) for (let sert = 0; sert < 2 && !en; sert++) for (let i = 26; i < T.N - 12; i += 4) { // ikinci tur: hiç düz ve boş yer yoksa koşullar gevşer
      const q = T.samples[i], dx = q.tx, dz = q.tz; let bos = true;
      for (let k = -12; k <= 3; k++) if (Math.abs(T.samples[i + k].curv) > (sert ? 0.03 : 0.012)) bos = false;
      const engel = (ox, oz, r) => { const bx = ox - q.x, bz = oz - q.z, g = bx * dx + bz * dz, y = Math.abs(bx * dz - bz * dx); return g > -26 && g < 12 && y < r; };
      if (bos && T.obstacles.some((o) => engel(o.x, o.z, sert ? 2.2 : 4))) bos = false;
      if (bos && (T.ramps || []).some((r) => engel(r.x0, r.z0, 5) || engel(r.x0 + r.dx * (r.len || 0), r.z0 + r.dz * (r.len || 0), 5))) bos = false;
      if (!bos) continue;
      const y = this._h(q.x, q.z); let ufuk = 0;
      for (let d = 15; d < 130; d += 12) { const x = q.x - dx * d, z = q.z - dz * d; ufuk = Math.max(ufuk, (this._h(x, z) - y) / (d + 5)); }
      const yatik = Math.abs(this._h(q.x + dz * 0.8, q.z - dx * 0.8) - this._h(q.x - dz * 0.8, q.z + dx * 0.8)) / 1.6; // yana eğik yerde kayakçı eğri durur
      for (const yan of [1, -1]) {
        const a = Math.atan2(dx, dz) + yan * 0.16, sa = Math.sin(a), ca = Math.cos(a), isik = (sa * this.sunDir.x + ca * this.sunDir.z) / gh; let arka = 0, dip = 0; // dip: kameraya çok yakın ağaç görüntünün yarısını kaplar
        for (const o of this.agacYer || T.obstacles) { const g = (q.x - o.x) * sa + (q.z - o.z) * ca + 5, l = Math.abs((o.x - q.x) * ca - (o.z - q.z) * sa); if (g > 6 && g < 90 && l < 1.3 + g * 0.1) arka = Math.max(arka, g < 50 ? 0.6 : 0.3); if (g > 2 && g < 20 && l < g * 1.15) dip = 0.3; }
        const p = isik - arka - dip - Math.max(0, ufuk - 0.16) * 3 - yatik * 2.5;
        if (!en || p > en.p) en = { T, p, x: q.x, z: q.z, dx, dz, yan };
      }
    }
    this._mYer = en || { T };
    return this._mY = { ...this._mYer, t0: this.time };
  }
  _menuDurus(dt, fr, dik) {
    const m = this._menuYer(), { yan } = m, c = this.camera, cw = innerWidth, ch = innerHeight, yon = Math.atan2(m.dx, m.dz), T = this.time, t = T - m.t0, yum = (a, b, v) => { const q = Math.min(1, Math.max(0, (v - a) / (b - a))); return q * q * (3 - 2 * q); };
    // geliş: 15 m/sn ile iner, bir saniyede kayarak durur, karı atınca öne döner. kal: durma yerine kalan yol, f: frenin başından geçen süre
    const V = 15, BAS = 0.3, FREN = BAS + 1, SURE = 1, f = t - FREN, u = Math.min(1, Math.max(0, f / SURE)), hiz = V * (1 - u);
    const kal = t < FREN ? V * (SURE / 2 + FREN - Math.max(t, 0)) : V * SURE / 2 * (1 - u) ** 2, yer = (d) => { const l = -yan * 2.6 * (d / 22) ** 1.7; return [m.x - m.dx * d + m.dz * l, m.z - m.dz * d - m.dx * l]; };
    const [x, z] = yer(kal), [x2, z2] = yer(Math.max(0, kal - 0.5)), h = kal > 0.5 ? Math.atan2(x2 - x, z2 - z) : yon;
    const fw = Math.max(80, fr.x1 - fr.x0), fh = Math.max(80, fr.y1 - fr.y0), y = this._h(m.x, m.z);
    // Kayakçının (oyunda 2,4 m) ekrandaki boyu görüş açısıyla ayarlanır, açı 60 dereceyi geçecekse (dik ekran) kamera uzaklaşır.
    // Kamera karı yerken çok yakındadır; kar içindeyken geri çekilir ve kayakçının bütünü görünür. Sonra hafifçe salınır
    const boy = dik ? Math.min(0.87 * fh, 0.72 * fw) : Math.min(0.65 * fh, 0.74 * fw), ac = Math.max(0.18, Math.min(0.577, 0.24 * ch / boy)), R1 = Math.max(5, 1.2 * ch / boy / ac), geri = yum(0.92, 2.1, f), R = R1 * (0.62 + 0.38 * geri);
    const a = yon + yan * (0.16 + Math.sin(T * 0.22) * 0.04 * geri), px = m.x + Math.sin(a) * R, pz = m.z + Math.cos(a) * R, sar = Math.max(0, f - 0.78), sr = sar > 0 ? Math.exp(-sar * 5) * 0.05 : 0;
    c.position.set(px + Math.sin(T * 61) * sr, this._h(px, pz) + 0.45 + 0.17 * geri + Math.sin(T * 47) * sr, pz);
    c.fov = 2 * Math.atan(ac) * 180 / Math.PI; c.lookAt(m.x, y + (dik ? 1.17 - 0.42 * (1 - geri) : 1.04 - 0.1 * (1 - geri)), m.z); // yakındayken kayaklar OYNA'nın arkasında kalmasın
    c.setViewOffset(cw, ch, cw / 2 - (fr.x0 + fr.x1) / 2, ch / 2 - (dik ? (fr.y0 + fr.y1) / 2 : fh * 0.54), cw, ch); c.updateProjectionMatrix(); this._viewOff = true;
    this.sun.target.position.set(m.x, y, m.z); this.sun.position.set(m.x + this.sunDir.x * 150, y + this.sunDir.y * 150, m.z + this.sunDir.z * 150);
    this.sky.position.copy(c.position); if (this.ranges) this.ranges.position.copy(c.position);
    if (this.blur) this.blur.enabled = false;
    if (this.bulut) { const sx = m.x + Math.sin(a) * 3, sz = m.z + Math.cos(a) * 3; this.bulut.ciz(f, m, a, yan, this._h(sx, sz) + 0.5, y + 0.95, [(fr.x0 + fr.x1) / 2 / cw, 1 - (fr.y0 + fr.y1) / 2 / ch], cw / ch, this._karI, this._karG, { x, y: this._h(x, z), z }, c.position); }
    if (!this.skiers.has('__preview')) return;
    const egim = Math.atan2(this._h(x - m.dx, z - m.dz) - this._h(x + m.dx, z + m.dz), 2), don = Math.min(1, Math.max(0, (f - 1.25) / 0.9));
    this.updateSkier('__preview', { x, z, heading: h, vdir: h, speed: t < FREN - 0.1 ? 40 : hiz, steer: 0, drift: 0, y: this._h(x, z) - 0.07 + 0.075 * yum(0.3, 0.9, don), yamac: egim, fin: t >= FREN, poz: yan, don, place: -1, karTasi: 0.1 }, dt);
    if (u > 0.03 && u < 0.9) this._durusKari(x, z, hiz, a, dt);
  }
  // Kayarak duruşta kayak kenarından kameraya fırlayan tek tek taneler; bulutu karbulut.js çizer, o yoksa (?kapali=karbulut) toz öbekleri de burada doğar
  _durusKari(x, z, hiz, a, dt) {
    const fx = Math.sin(a), fz = Math.cos(a), R = Math.random, b = !!this.bulut, n = Math.floor((this.quality === 'low' ? 200 : b ? 520 : 900) * Math.min(1, hiz / 9 + 0.15) * dt + R());
    for (let i = 0; i < n; i++) {
      const e = (R() - 0.5) * 2.2, toz = !b && R() < 0.24, v = toz ? hiz * 0.35 + R() * 1.6 : hiz * 0.7 + 3 + R() * 6, s = e * (toz ? 1.8 : 1.5) + (R() - 0.5) * 2;
      this.emitCrystal(x + fx * 0.25 + fz * e, 0.04, z + fz * 0.25 - fx * e, { vx: fx * v + fz * s, vz: fz * v - fx * s, vy: toz ? 0.5 + R() : 1 + R() * 4, life: toz ? 0.5 + R() * 0.5 : 0.28 + R() * 0.3, size: toz ? 0.34 + R() * 0.4 : 0.08 + R() * 0.14, op: toz ? 0.7 : 0.95, drag: toz ? 1.8 : 0.5 });
    }
  }
  // Eski ana menü (?kapali=afis): kayakçı pistin başında, sırtı vadiye dönük durur; kamera alçaktan bakar, arkada pist ve sıradağlar görünür
  _menuKayakci(p, dt, fr) {
    const T = this.track, s = T.samples[Math.min(T.N - 1, Math.round((T.startD + 26) / 2))], c = this.camera, cw = innerWidth, ch = innerHeight;
    const as = Math.atan2(s.tx, s.tz), bas = as + Math.PI, y = this._h(s.x, s.z), fw = Math.max(80, fr.x1 - fr.x0), fh = Math.max(80, fr.y1 - fr.y0);
    this.prevRot = (this.prevRot || 0) + (this.prevVel || 0) * dt; this.prevVel = (this.prevVel || 0) * Math.exp(-dt * 5);
    const tan = 2 * Math.tan(20 * Math.PI / 180), R = Math.max(4, Math.min(18, Math.max(3.35 * ch / (tan * 0.98 * fh), 3.2 * ch / (tan * fw)))), a = bas + 0.12 + Math.sin(this.time * 0.18) * 0.05, cy = y + 1.45;
    const x = s.x + Math.sin(a) * R, z = s.z + Math.cos(a) * R;
    c.position.set(x, Math.max(y + 1.9, this._h(x, z) + 0.7), z); c.lookAt(s.x, cy, s.z); c.fov = 40;
    c.setViewOffset(cw, ch, cw / 2 - (fr.x0 + fr.x1) / 2, ch / 2 - (fr.y0 + fr.y1) / 2, cw, ch); c.updateProjectionMatrix(); this._viewOff = true;
    this.sun.target.position.set(s.x, y, s.z); this.sun.position.set(s.x + this.sunDir.x * 150, y + this.sunDir.y * 150, s.z + this.sunDir.z * 150);
    this.sky.position.copy(c.position); if (this.ranges) this.ranges.position.copy(c.position);
    if (this.blur) this.blur.enabled = false;
    const h = bas - 0.35 + (this.prevRot || 0);
    if (this.skiers.has('__preview')) this.updateSkier('__preview', { x: s.x, z: s.z, heading: h, vdir: h, speed: 0, steer: 0, drift: 0 }, dt);
  }

  shake(a) { if (this.camShake < 0.02) this.shakeT0 = this.time; this.camShake = Math.max(this.camShake, a); }
  // rüzgâr koridoruna giriş: çizgiler parlar, görüş açısı bir an genişler (hız hissi), hafif sarsıntı
  koridorGiris() { this.cizgi.giris(); this.fovVur = 1; this.shake(0.07); }

  render(dt, focus) {
    // boyut değişince tuval silinir: yalnız çizimden hemen önce değiştir, yoksa o kare ekrana siyah gider
    if (this._yeniPR) { if (this._yeniPR !== this.renderer.getPixelRatio()) this._setPR(this._yeniPR); this._yeniPR = 0; }
    if (this._teshis && !this._teshisIc && !this._kayit) return; // "Bu anı ölç" sürerken kareleri o çizer
    if (this._sizeDirty) this.resize();
    if (this.sahne) { this.sahne(dt); return; } // sandık ekranı tuvali tek başına kullanır
    if (!(focus && focus.kursu) && !this._teshis) this._adaptRes();
    if (focus && !focus.preview && !focus.menu && !focus.kursu && focus.x != null) this._sonOdak = focus; // "Bu anı ölç" aynı görüntüyü yeniden çizer
    this.time += dt; this._afis = !!(focus && focus.menu);
    if (this.gate) this.gate.update(dt);
    if (this.resort) this.resort.update(dt, this.time, this.camera.position, this.camera);
    this._snowGuns(dt);
    if (focus && focus.kursu) {
      const o = focus.kursu.ciz(dt, focus.free);
      this.camera.updateProjectionMatrix(); this._viewOff = true;
      this.sun.target.position.set(o.x, o.y, o.z);
      this.sun.position.set(o.x + this.sunDir.x * 150, o.y + this.sunDir.y * 150, o.z + this.sunDir.z * 150);
      this.sky.position.copy(this.camera.position);
      if (this.ranges) this.ranges.position.copy(this.camera.position);
      if (this.blur) this.blur.enabled = false;
      focus = null;
    } else if (focus && focus.preview) {
      // mağaza önizlemesi: kayakçının etrafında yavaşça dönen yakın kamera
      const p = this.previewAt;
      if (p && focus.menu) { if (yeni('afis') && this._menuYer().x != null) this._menuDurus(dt, focus.free, focus.dik); else this._menuKayakci(p, dt, focus.free); }
      else if (p) {
        const y = this._h(p.x, p.z);
        // kamera sabit; kayakçı parmakla döndürülür (bırakınca hafif ataletle durur)
        this.prevRot = (this.prevRot || 0) + (this.prevVel || 0) * dt;
        this.prevVel = (this.prevVel || 0) * Math.exp(-dt * 5);
        // seçilen eşyaya yumuşakça yaklaş, onu gösterecek yöne dön (parmakla döndürülünce dönme bırakılır)
        const yk = 1 - Math.exp(-dt * 6);
        this.prevZoom = (this.prevZoom || 1) + ((this.prevZoomT || 1) - (this.prevZoom || 1)) * yk;
        this.prevLookY = (this.prevLookY ?? 0.85) + ((this.prevLookT ?? 0.85) - (this.prevLookY ?? 0.85)) * yk;
        if (this.prevRotT != null) this.prevRot += Math.atan2(Math.sin(this.prevRotT - this.prevRot), Math.cos(this.prevRotT - this.prevRot)) * yk;
        // kayakçı panelin kapatmadığı boş alanın ortasına, tamamı görünecek uzaklıkta yerleşir
        const cw = this.renderer.domElement.clientWidth || innerWidth, ch = this.renderer.domElement.clientHeight || innerHeight;
        const fr = focus.free || { x0: 0, x1: cw * 0.5, y0: 0, y1: ch };
        const fw = Math.max(60, fr.x1 - fr.x0), fh = Math.max(60, fr.y1 - fr.y0);
        const tanH = Math.tan(25 * Math.PI / 180) * 2; // dikey görüş (fov 50)
        const R = (this.prevZoom || 1) * Math.max(3.2, Math.min(16, Math.max(3.4 * ch / (tanH * 0.85 * fh), 3.3 * ch / (tanH * 0.9 * fw))));
        const a = p.heading + 0.6;
        const sx = Math.sin(a), sz = Math.cos(a);
        const cy = y + (this.prevLookY ?? 0.85);
        // yakın planda gösterilen parça (baş, eller) ortalanır: kayakçı öne eğik durduğu için bunlar gövde ekseninde değildir
        let ox = 0, oz = 0;
        { const s0 = this.skiers.get('__preview'), K = s0 && s0.real && s0.real.kemik; let n = 0;
          if (K && this.prevOdak) for (const ad of this.prevOdak) if (K[ad]) { K[ad].getWorldPosition(_v); ox += _v.x - p.x; oz += _v.z - p.z; n++; }
          if (n) { ox /= n; oz /= n; } if (Math.hypot(ox, oz) > 1.5) ox = oz = 0; }
        this.prevOx = (this.prevOx || 0) + (ox - (this.prevOx || 0)) * yk; this.prevOz = (this.prevOz || 0) + (oz - (this.prevOz || 0)) * yk;
        const ex = p.x + this.prevOx, ez = p.z + this.prevOz;
        this.camera.position.set(ex + sx * R, cy + R * 0.18, ez + sz * R);
        this.camera.lookAt(ex, cy, ez);
        if (Math.abs(this.camera.fov - 50) > 0.1) this.camera.fov = 50;
        this.camera.setViewOffset(cw, ch, cw / 2 - (fr.x0 + fr.x1) / 2, ch / 2 - (fr.y0 + fr.y1) / 2, cw, ch);
        this.camera.updateProjectionMatrix();
        this._viewOff = true;
        this.sun.target.position.set(p.x, y, p.z);
        this.sun.position.set(p.x + this.sunDir.x * 150, y + this.sunDir.y * 150, p.z + this.sunDir.z * 150);
        this.sky.position.copy(this.camera.position);
        if (this.blur) this.blur.enabled = false;
        const sk = this.skiers.get('__preview');
        if (sk) this.updateSkier('__preview', { x: p.x, z: p.z, heading: p.heading + this.prevRot, vdir: p.heading + this.prevRot, speed: 0, steer: 0, drift: 0, ...(this.previewState || {}) }, dt);
      }
      focus = null;
    } else if (this._viewOff) { this.camera.clearViewOffset(); this._viewOff = false; }
    if (focus) {
      const hAt = (x, z) => this._h(x, z);
      if (!this.camInit) { this.camYaw = focus.heading; this.camInit = true; this.camRoll = 0; this.boostS = 0; this.driftS = 0; this.landDip = 0; this.airT = 0; }
      // yumuşak geçiş katsayıları: nitro ve drift açılıp kapanırken kamera sıçramaz
      this.boostS += ((focus.boost ? 1 : 0) - this.boostS) * Math.min(1, dt * (focus.boost ? 4 : 1.6));
      this.driftS += ((focus.drift ? 1 : 0) - this.driftS) * Math.min(1, dt * 3);
      // driftte kamera hız yönüne daha çok bakar: kayakçı yan dönmüş görünür, kayma hissedilir
      const vw = (0.4 + 0.35 * this.driftS) * THREE.MathUtils.smoothstep(focus.speed, 1.5, 7); // dururken hız yönü belirsizdir, kamera savrulmasın
      const yawTarget = focus.heading + angDiff(focus.vdir, focus.heading) * vw;
      const prevYaw = this.camYaw;
      this.camYaw += angDiff(yawTarget, this.camYaw) * Math.min(1, dt * (focus.crash ? 1 : 5 + 3 * this.boostS));
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
      const fast = Math.min(1, focus.speed / 60);
      // hızlandıkça ve nitroda biraz geri çekilir (yakın takip korunur)
      // geri sayımda kamera çıkış yapısının içinde: alçak ve ileri bakar, tavan görünür; "başla"dan sonra 0,8 sn'de takip kamerasına döner
      this.gateT = focus.ready && this.gate ? 0 : (this.gateT ?? 1) + dt;
      const gs = 1 - THREE.MathUtils.smoothstep(this.gateT, 0, 0.8);
      const front = focus.intro != null; // yarış öncesi önden çekim
      if (this.introOn && !front) this.camInited2 = false; // çekim bitince kamera arkaya kesmeyle geçer, uçmaz
      this.introOn = front;
      this.roofed = front ? 0 : gs;
      if (this.snow.userData.uni) this.snow.userData.uni.uIn.value = this.roofed; // çatının altına kar yağmaz
      // taklada kamera geri ve yana açılır, kayakçı ekranın ortasında kalır; çarpınca ağacın yanından bakar
      const yum = (v, hedef, hiz) => (v || 0) + (hedef - (v || 0)) * (1 - Math.exp(-dt * hiz));
      this.takS = yum(this.takS, focus.trick && !front ? 1 : 0, focus.trick ? 5 : 3);
      this.kazaS = yum(this.kazaS, focus.crash && !front ? 1 : 0, focus.crash ? 6 : 2.5);
      // darbe ve iniş çökmesi bir karede değil, birkaç karede yumuşakça gelir: tek karelik sıçrama takılma gibi görünür
      this.darbeK = (this.darbeK || 0) * Math.exp(-dt * 5); this.darbeS = yum(this.darbeS, this.darbeK, 22);
      const dist = 3.3 - this.darbeS * 0.9 + fast * 0.5 + this.boostS * 0.5 + this.driftS * 0.25 + gs * 0.7 + this.takS * 2.6 + this.kazaS * 1.6, yana = this.takS * 1.3 + this.kazaS * 2.2; // yakın takip: kayakçı ekranda büyük
      // viraj kamerası: gelen dönemece önceden bakar, dışından dolanır ve içine yatar. Pistin yönünden hesaplanır, tuş basışıyla titremez;
      // havada, taklada, çarpınca ve geri sayımda kapanır. virajK: 0 kapalı, 1 tam
      this.yerS = yum(this.yerS, focus.air || focus.trick || focus.crash || front || focus.ready || focus.kutla > 0 ? 0 : 1, focus.air || focus.crash ? 7 : 3);
      const vK = (this.virajK ?? 1) * this.yerS * THREE.MathUtils.smoothstep(focus.speed, 5, 18);
      let don = 0;
      if (focus.yol != null && this.track) {
        const S = this.track.samples, yon = (d) => { const f = Math.max(0, Math.min(S.length - 1.001, d / 2)), i = f | 0, a = S[i], b = S[i + 1], t = f - i; return Math.atan2(a.tx + (b.tx - a.tx) * t, a.tz + (b.tz - a.tz) * t); };
        don = angDiff(yon(focus.yol + 16 + focus.speed * 0.75), yon(focus.yol + 2));
      }
      this.bakS = yum(this.bakS, Math.max(-0.22, Math.min(0.22, don * 0.42)) * vK, 2.6);
      const bx = Math.sin(this.camYaw + this.bakS), bz = Math.cos(this.camYaw + this.bakS), ox = Math.sin(this.camYaw + this.bakS * 0.4), oz = Math.cos(this.camYaw + this.bakS * 0.4);
      const pg = hAt(focus.x, focus.z);
      // havadayken kamera kayakçıyla birlikte yükselir (biraz geride kalarak uçuşu gösterir)
      const airY0 = focus.y != null ? Math.max(0, focus.y - pg) : 0;
      // küçük zıplamada kamera yarım izler (ekran zıplamasın), rampa uçuşunda tam takip.
      // Kayakçının kendi yüksekliğinden aşağı doğru ölçülür: rampa ucunda alttaki zemin birden alçalınca kamera sıçramaz
      const dus = airY0 < 2.5 ? airY0 * 0.55 : 1.375;
      this.camDus = (this.camDus || 0) + (dus - (this.camDus || 0)) * Math.min(1, dt * 10);
      this.camAir = Math.max(0, airY0 - this.camDus);
      const py = pg + this.camAir;
      const tx = focus.x - ox * dist + oz * yana, tz = focus.z - oz * dist - ox * yana;
      // havada kalış ve iniş: inişte kamera hafifçe çöker, yayla geri gelir
      if (focus.air) this.airT += dt;
      else { if (this.airT > 0.3) this.landK = Math.min(0.6, (this.airT - 0.15) * 0.9); this.airT = 0; } // küçük sekmede kamera çökmez
      this.landK = (this.landK || 0) * Math.exp(-dt * 6); this.landDip = yum(this.landDip, this.landK, 16);
      // kamera oyuncunun biraz üstünde; arkadaki yokuşa gömülmesin
      const ty = Math.max(py + 3.1 - gs * 0.35 + this.boostS * 0.1 - this.landDip, hAt(tx, tz) + 2.2 - gs * 0.7);
      const cp = this.camera.position;
      if (!this.camInited2) { cp.set(tx, ty, tz); this.camInited2 = true; this.bakR = null; }
      // hızla geride kalmasın: kamera oyuncuya sıkı bağlı (yön zaten yumuşatılıyor)
      const k = 1 - Math.exp(-dt * 40);
      cp.x += (tx - cp.x) * k; cp.z += (tz - cp.z) * k; this.yHiz = yum(this.yHiz ?? 25, focus.air ? 8 : 25, focus.air ? 12 : 4); // inişte takip hızı birden değişmez: kamera bir karede aşağı atlamaz
      cp.y += (ty - cp.y) * (1 - Math.exp(-dt * this.yHiz));
      if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 2.5);
      const lx = focus.x + bx * 9, lz = focus.z + bz * 9;
      {
        let hx = lx, hy = THREE.MathUtils.lerp(Math.min(py, hAt(lx, lz) + this.camAir * 0.6), pg, gs) + 1.0, hz = lz;
        // bakış yüksekliği kameraya göre yumuşar: rampa ucunda ilerideki zemin birden alçalınca görüntü bir karede eğilmez
        this.bakR = this.bakR == null ? hy - cp.y : yum(this.bakR, hy - cp.y, 10); hy = cp.y + this.bakR;
        const kk = Math.max(this.takS * 0.8, this.kazaS * 0.6), oy = focus.y != null ? Math.max(focus.y, pg) : pg; // bakış kayakçıya yaklaşır
        if (kk > 0.01) { hx += (focus.x + fx * 2 - hx) * kk; hz += (focus.z + fz * 2 - hz) * kk; hy += (oy + 0.7 - hy) * kk; }
        this.camera.lookAt(hx, hy, hz);
      }
      // keskin dönüşte ve driftte hafif yatış (virajın içine)
      const yawVel = dt > 0 ? angDiff(this.camYaw, prevYaw) / dt : 0;
      const yat = (l, dv, dr) => Math.max(-l, Math.min(l, yawVel * dv + (focus.yaw || 0) * 0.01 + (focus.drift || 0) * -dr * this.driftS));
      // en çok ~8 derece: dönüş hızı + gelen virajın payı (viraj kamerası kapalıyken eskisi gibi en çok ~4 derece)
      const rollT = yat(0.075, 0.028, 0.02) * (1 - vK) + Math.max(-0.14, Math.min(0.14, yat(0.11, 0.045, 0.035) + this.bakS * 0.4)) * vK;
      this.camRoll += (rollT - this.camRoll) * Math.min(1, dt * 4);
      this.camera.rotateZ(this.camRoll + this.darbeS * 0.06);
      // hız hissi: hızlandıkça görüş açısı genişler, nitroda daha da; hızla hafif titreşim
      this.fovVur = Math.max(0, (this.fovVur || 0) - dt / 0.7);
      const fov = 60 + Math.min(1, focus.speed / 70) * 12 + this.boostS * 10 + this.fovVur * 4;
      // nitroda hafif, yumuşak sarsıntı (normal sürüşte yok; kare-kare rastgele titreme ekranı kasıyormuş gibi gösteriyordu)
      cp.x -= this.rumX || 0; cp.y -= this.rumY || 0;
      // çarpma sarsıntısı da aynı yolla: sıfırdan başlayan sönümlü dalga (kare-kare rastgele değil)
      const j = this.boostS * 0.03, tt = this.time, ts = tt - (this.shakeT0 || 0), sj = this.camShake * 0.4 * Math.min(1, ts * 14);
      this.rumX = j * (Math.sin(tt * 21.0) * 0.6 + Math.sin(tt * 33.7) * 0.4) + sj * (Math.sin(ts * 44) * 0.65 + Math.sin(ts * 71) * 0.35);
      this.rumY = j * (Math.sin(tt * 26.3 + 1.3) * 0.6 + Math.sin(tt * 39.1) * 0.4) + sj * (Math.sin(ts * 51) * 0.6 + Math.sin(ts * 83) * 0.4);
      cp.x += this.rumX; cp.y += this.rumY;
      if (this.ranges) this.ranges.position.set(cp.x, cp.y, cp.z);
      if (front) this._introCam(focus.intro);
      if (focus.kutla > 0) { // bitişte kamera kayakçının çevresinden dolanıp önüne geçer
        const t = focus.kutla, k = THREE.MathUtils.smoothstep(t, 0, 1.7), a = this.camYaw + Math.PI + k * 2.55 + Math.max(0, t - 1.7) * 0.16, R = 4.6 - k * 0.7, gy = Math.max(pg, focus.y ?? pg);
        const kx = focus.x + Math.sin(a) * R, kz = focus.z + Math.cos(a) * R;
        cp.set(kx, Math.max(gy + 3.1 - k * 1.5, hAt(kx, kz) + 0.9), kz); this.camera.lookAt(focus.x + fx * 9 * (1 - k), gy + 1.15, focus.z + fz * 9 * (1 - k));
      }
      if (this.__camOverride) { const o = this.__camOverride; cp.set(o[0], o[1], o[2]); this.camera.lookAt(o[3], o[4], o[5]); } // test kancası
      if (this.blur) {
        const want = this.boostS * 0.055 + Math.max(0, (focus.speed - 60) / 30) * 0.02 * (1 - this.boostS);
        this.blurS = (this.blurS || 0) + (want - (this.blurS || 0)) * Math.min(1, dt * 5);
        this.blur.uniforms.strength.value = this.blurS;
        this.blur.enabled = this.blurS > 0.004;
      }
      if (Math.abs(this.camera.fov - fov) > 0.05) {
        this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 5);
        this.camera.updateProjectionMatrix();
      }
      // güneş ve gölge kamerası oyuncuyu izler
      let ax = focus.x + fx * 12, az = focus.z + fz * 12, ay = hAt(ax, az);
      // gölge haritası doku pikseline hizalanır: kayarken gölge kenarları titreşmez (yüzmez)
      {
        const d = this.sunDir, T = this.shadowTexel || 0.03;
        let rx = d.z, rz = -d.x; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl; // sağ = yukarı × d
        const ux = d.y * rz, uy = d.z * rx - d.x * rz, uz = -d.y * rx;                   // yukarı = d × sağ
        const pr = ax * rx + az * rz, pu = ax * ux + ay * uy + az * uz, pd = ax * d.x + ay * d.y + az * d.z;
        const sr = Math.round(pr / T) * T, su = Math.round(pu / T) * T;
        ax = rx * sr + ux * su + d.x * pd; ay = uy * su + d.y * pd; az = rz * sr + uz * su + d.z * pd;
      }
      this.sun.target.position.set(ax, ay, az);
      this.sun.position.set(ax + this.sunDir.x * 150, ay + this.sunDir.y * 150, az + this.sunDir.z * 150);
      this.sky.position.copy(this.camera.position);
    }
    for (const m of this.boxMeshes) {
      if (!m.visible) continue;
      m.userData.ring.rotation.y += dt * 2.2;
      { const c = this.camera.position, s = THREE.MathUtils.smoothstep(Math.hypot(m.position.x - c.x, m.position.y - c.y, m.position.z - c.z), 2.5, 9), u = m.userData; u.icon.scale.set(3 * s + 0.001, 3 * s + 0.001, 1); u.glow.scale.set(6 * s + 0.001, 6 * s + 0.001, 1); } // yanından geçerken simge ekranı kaplamaz
      m.position.y = m.userData.baseY + Math.sin(this.time * 2.5 + m.userData.phase) * 0.3;
      if (m.scale.x < 1) m.scale.setScalar(Math.min(1, m.scale.x + dt * 4));
    }
    this._stepParticles(dt);
    // karın üstündeki ışıkla aynı: güneşin ve gökyüzünün rengi
    this.kar.adim(dt, this.time, this.camera, this.sunDir, this._karI, this._karG);
    this._stepWind(dt);
    firWind.value = this.time;
    iz('ciz:guncelle');
    this._stepFirLod();
    this._stepSnow(dt);
    if (this.rays && this.track) this.rays.step(dt, this.camera, this.track.visualH || this.track.heightAt, this.roofed);
    this._stepFx(dt);
    if (this.coinT) this.coinT.value = this.time;
    this.scene.updateMatrixWorld();
    if (this._rakipGizli || (this.dn && this.dn.rakip)) for (const sk of this.skiers.values()) if (!sk.isMe) sk.root.visible = false; // kayıt denemesi ya da deneme anahtarı; updateSkier sonraki karede geri açar
    if (this.gear) this.gear.update();
    this.camera.updateMatrixWorld();
    if (focus && focus.intro == null) firGoz.value.set(focus.x, (focus.y != null ? Math.max(focus.y, this._h(focus.x, focus.z)) : this._h(focus.x, focus.z)) + 0.9, focus.z, 1).applyMatrix4(this.camera.matrixWorldInverse).w = 1 + (this.kazaS || 0);
    else firGoz.value.w = 0;
    iz('ciz:ayikla');
    _fr.setFromProjectionMatrix(_pv.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    if (this.batches) { let bayt = 0; for (const b of this.batches) bayt += b.update(_fr, this.sun, this.camera.position); if (K.on && bayt >= 16384) K.b |= 32; }
    if (this.coinMesh) { const gor = this._afis ? -1e9 : 330; this.coins.update(_fr, this.camera.position, this.coinsUzak ? Math.min(gor, 60) : gor); if (this.coinsUzak) this.coinsUzak.update(_fr, this.camera.position, gor); } // ana menüde altın çizilmez: afişte kayakçının önünü kapatır
    if (this.kutular) this.kutular.update(_fr, this.camera.position, this._afis);
    // iskelet verisi çizim başlamadan yüklenir (takim.js erkenYukle); kayıt açıkken 40 m içinde görünen rakip sayılır
    iskeletSaat.an++;
    for (const [id, sk] of this.skiers) {
      if (this.dn && !sk.isMe && !!sk._dnGolge !== !!this.dn.golge) { sk._dnGolge = !!this.dn.golge; sk.root.traverse((o) => { if (o.isMesh) { if (o.userData.dnGolge === undefined) o.userData.dnGolge = o.castShadow; o.castShadow = sk._dnGolge ? false : o.userData.dnGolge; } }); }
      if (!sk.root.visible) continue;
      if (sk.real && sk.real.erkenYukle) sk.real.erkenYukle(this.renderer);
      if (K.on && !sk.isMe && id !== '__preview') { const p = sk.root.position; _v.set(p.x, p.y + 1, p.z); if (_v.distanceToSquared(this.camera.position) < 1600 && _fr.containsPoint(_v)) K.r++; }
    }
    iz('ciz:sahne');
    // sıralı düzen (main.js frame): sahne şimdi ekran dışına çizilir, ekrana sonraki yenilenişte sunum() verir
    if (this.boru && this.composer) { this.composer.sahne(); this.renderer.getContext().flush(); this._sunulacak = { dt, t: this.time }; return; }
    this._sunulacak = null;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    if (focus && (focus.preview || focus.menu || focus.kursu)) this.cizgi.ayar(0, false);
    else this._cizgiCiz(dt, this.time);
    this._gonder();
  }
  // hız ve rüzgâr çizgileri, sonra göstergeler; yalnız yarışta, bitmiş görüntünün üstüne
  _cizgiCiz(dt, t) { iz('ciz:cizgi'); const e = this.renderer.domElement; this.cizgi.ciz(this.renderer, dt, t, e.clientWidth || innerWidth, e.clientHeight || innerHeight); this.gost.ciz(this.renderer, dt); }

  // Sıralı düzende hazır sahneyi ekrana verir (tek geçiş). sakla: aynı görüntü bir sonraki yenilenişte de verilebilsin.
  sunum(sakla) {
    const s = this._sunulacak; if (!s || !this.composer) return false;
    this.composer.son(); this._cizgiCiz(s.dt, s.t); this._gonder(); this._tuvalBos = false;
    if (sakla) s.dt = 0; else this._sunulacak = null;
    return true;
  }

  // Kare biter bitmez çizim ekran kartına gönderilir. Tarayıcı bunu kendisi ancak yazılar ve göstergeler de işlendikten
  // sonra yapar; çizim o zaman karenin sonuna kalır ve ekranın bir sonraki yenilenişini kaçırabilir.
  // iPhone 18 Pro kaydı (28 Ara 2026, geciken kare): hemen gönderince %1, eski düzende %5, çizimin bitmesi beklenince %8
  // (bekleme kareyi 11 ms tutuyor, ekran kartı 11-13 ms sürdüğünde kare 25 ms'ye uzuyor). Bu yüzden beklenmez.
  // _kip yalnız kare kaydı denemeleri için: 'bekle' (ekran kartının süresi ölçülür), 'yok' (eski düzen).
  _gonder() {
    const gl = this.renderer.getContext(), kip = this._kip || 'gonder';
    if (kip === 'bekle') { iz('ciz:gpu'); const a = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, (this._px ||= new Uint8Array(4))); this._bekleMs = performance.now() - a; }
    else if (kip === 'gonder') gl.flush();
  }

  // Otomatik çözünürlük: kare süresi uzarsa görüntü çözünürlüğü kademeli düşer (akıcılık önce),
  // telefon rahatladığında geri çıkar. Aynı kademede tekrar takılırsa o kademeye bir daha çıkmaz.
  _adaptRes() {
    const now = performance.now();
    const A = this._ar ||= { last: now, ema: 16.7, t0: now, good: 0, ban: 0, cap: this.maxPR };
    // beklenen kare aralığı (tempo.js): 45 ya da 30 kare/sn'lik bilinçli tempo takılma sanılmasın
    const k = (this.kareMs || 16.7) / 16.7;
    if (Math.abs(k - (A.k || 1)) > 0.1) { A.ema = 16.7 * k; A.t0 = now; A.good = A.bad = 0; } // tempo değişti: ölçüm baştan
    A.k = k;
    const ms = Math.min(40 * k, now - A.last); A.last = now; // tek seferlik takılmalar (yükleme) sayılmasın
    A.ema += (ms - A.ema) * 0.05;
    if (now - A.t0 < 1500) return;
    A.t0 = now;
    const pr = this.renderer.getPixelRatio();
    if (A.ema > 19.5 * k) A.bad = (A.bad || 0) + (A.ema > 23 * k || (A.up && now - A.up < 3500) ? 2 : 1); else A.bad = 0; // belirgin düşüşte ya da yeni çıkılan kademede bekleme
    if (this._mapT && now - this._mapT < 6000) { A.bad = 0; return; } // harita/gölgelendirici yüklenirken takılma sayılmaz
    // otomatik grafik için yarış ölçümü; 30 kare/sn sabit ise telefon düşük güç modundadır, grafikle ilgisi yok
    if (!this.menude && (A.ema < 32.3 || A.ema > 34.5)) {
      const P = this._perf ||= { n: 0, red: 0, slow: 0, smooth: 0 };
      P.n++;
      if (pr <= Math.max(this.minPR, this.maxPR - 0.5) + 0.01) { P.red++; if (A.ema > 25 * k) P.slow++; }
      if (pr >= this.maxPR - 0.01 && A.ema < 17.5 * k) P.smooth++;
    }
    if (now > (A.capT || 0) + (A.wait || 8000)) A.cap = this.maxPR; // bir süre sonra üst kademeyi yeniden dene (yarış ~1 dk)
    if (A.bad >= 2 && pr > this.minPR + 0.01) {
      A.bad = 0;
      A.cap = Math.min(A.cap, pr - 0.01); A.capT = now; // bu kademede takıldı: bir süre buraya çıkma
      A.wait = A.up && now - A.up < 6000 ? Math.min(64000, (A.wait || 8000) * 3) : A.wait || 8000; // çıkar çıkmaz takıldıysa daha seyrek dene: her değişim küçük bir takılmadır
      this._setPR(Math.max(this.minPR, pr - 0.25));
      A.ban = now + 4000; A.good = 0;
    } else if (A.ema < 17.5 * k && pr + 0.25 <= A.cap + 0.001 && now > A.ban) {
      if (++A.good >= 2) { this._setPR(pr + 0.25); A.good = 0; A.up = now; }
    } else A.good = 0;
  }

  _setPR(pr) {
    this.renderer.setPixelRatio(pr);
    this.resize();
  }

  resetCamera() { this.camInit = false; this.camInited2 = false; }

  // yarış öncesi çekim: kamera çıkış yapısının önünde, sıranın karşısında yavaşça süzülüp yaklaşır (k 0..1)
  _introCam(k) {
    const T = this.track, s = T.samples[Math.round((T.startD - START.back) / 2)], mix = THREE.MathUtils.lerp;
    const far = THREE.MathUtils.clamp(2.1 / this.camera.aspect, 1, 1.5); // dar ekranda biraz geriden: sıra kadraja sığsın
    const at = (d, l, h) => { const x = s.x + s.tx * d + s.nx * l, z = s.z + s.tz * d + s.nz * l; return [x, this._h(x, z) + h, z]; };
    if (this.gate) { this.camera.position.set(...at(mix(15.4, 11.9, k) * far, mix(-9.6, -3, k), mix(3.3, 2.6, k))); this.camera.lookAt(...at(0.5, mix(0, 0.8, k), mix(2.4, 2.2, k))); }
    else { this.camera.position.set(...at(mix(7.6, 6.8, k), mix(-5, -2.8, k), mix(2.3, 2.1, k))); this.camera.lookAt(...at(0, mix(0.2, 0.6, k), 1.5)); } // Düşük: eski kapı 8 m önde, kamera onunla sıra arasında
  }
}

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
