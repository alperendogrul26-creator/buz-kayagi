// Gerçekçi görseller: Poly Haven'dan (CC0) fotoğraf dokuları, 360° gökyüzü,
// taranmış kaya modeli ve gerçek ladin modelinden hazırlanmış ağaç görselleri.
import * as THREE from 'three';
import { buildFir, firMaterials } from './fir.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareSkierAsset } from './skier.js';

const BASE = 'assets/';

// grafik kalitesi: 'high' | 'mid' | 'low' (ayarlardan; seçilmemişse otomatik)
export function gfxQuality() {
  try {
    const s = JSON.parse(localStorage.getItem('buzkayagi') || '{}');
    if (s.gfx === 'low' || s.gfx === 'mid' || s.gfx === 'high') return s.gfx;
  } catch { /* yok say */ }
  return autoLevel();
}

// ---- Otomatik grafik ----
// Tarayıcı telefonun modelini/gücünü söylemez; bu yüzden güç yarışta ölçülür. En yüksekten başlar (belleği az
// telefon Orta'dan), yarış boyunca akıcılık tutmuyorsa yarış bitince bir seviye iner; uzun süre akıcıysa bir üstü yeniden dener.
const AUTO = 'buzkayagi_auto', LEVELS = ['low', 'mid', 'high'];
function autoState() {
  try { return Object.assign({ lv: 2, bad: 0, good: 0, fails: 0 }, JSON.parse(localStorage.getItem(AUTO) || '{}')); } catch { return { lv: 2, bad: 0, good: 0, fails: 0 }; }
}
const autoCap = () => (lowMem() ? 1 : 2);
export function autoLevel() { return LEVELS[Math.min(autoState().lv, autoCap())]; }
// s: bir yarışın ölçümü (World._perf); n pencere, red: çözünürlüğü belirgin düşmüş, slow: düşmesine rağmen <40 kare/sn, smooth: tam çözünürlükte akıcı
// Seviye değiştiyse true döner.
export function autoReport(s) {
  if (!s || s.n < 8) return false; // çok kısa ölçüm (~12 sn altı) sayılmaz
  const a = autoState(), was = Math.min(a.lv, autoCap());
  a.lv = was;
  if (s.red > s.n / 2) {
    a.good = 0; a.bad++;
    // tek seferlik ısınma güçlü telefonu düşürmesin: iki yarış üst üste, ya da çok belirgin takılma
    if (was > 0 && (a.bad >= 2 || s.slow > s.n / 2)) { a.lv = was - 1; a.bad = 0; if (a.tried) a.fails++; a.tried = false; }
  } else {
    a.bad = 0;
    if (s.smooth > s.n * 0.8) a.good++; else a.good = 0;
    if (a.good >= 3 * 2 ** Math.min(a.fails, 4) && was < autoCap()) { a.lv = was + 1; a.good = 0; a.tried = true; }
  }
  try { localStorage.setItem(AUTO, JSON.stringify(a)); } catch { /* yok say */ }
  return a.lv !== was;
}

// Çökme koruması: sayfa gizlenmeden/kapanmadan biterse (iOS belleği dolan sekmeyi böyle öldürür)
// bu cihaz bir sonraki açılıştan itibaren kendiliğinden bellek tasarrufuna geçer.
const BOOT = 'buzkayagi_boot', SAFE = 'buzkayagi_lowmem';
try {
  if (localStorage.getItem(BOOT) === '1') {
    // tasarruf açıkken yine çöktüyse otomatik ayar en düşüğe iner
    if (localStorage.getItem(SAFE) === '1') localStorage.setItem(AUTO, JSON.stringify({ lv: 0 }));
    localStorage.setItem(SAFE, '1');
  }
  localStorage.setItem(BOOT, '1');
  addEventListener('pagehide', () => localStorage.setItem(BOOT, '0'));
  document.addEventListener('visibilitychange', () => localStorage.setItem(BOOT, document.visibilityState === 'hidden' ? '0' : '1'));
} catch { /* yok say */ }
export function crashSafe() { try { return localStorage.getItem(SAFE) === '1'; } catch { return false; } }
export function clearLowMem() { try { localStorage.removeItem(SAFE); } catch { /* yok */ } }

// Belleği az cihazlar (iPhone 11/XR/SE gibi 3x olmayan iPhone'lar, ≤4 GB Android):
// iOS bu cihazlarda sekme belleği dolunca sayfayı kapatıp "birçok kez sorun oluştu" der.
export function lowMem() {
  if (location.search.includes('lowmem')) return true;
  if (crashSafe()) return true;
  if (navigator.deviceMemory && navigator.deviceMemory <= 4) return true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && (window.devicePixelRatio || 1) < 3;
}

// büyük dokuyu GPU'ya göndermeden önce küçült (orijinal görüntü bırakılır)
function shrinkTex(t, max) {
  const im = t && t.image;
  if (!im || !im.width || Math.max(im.width, im.height) <= max) return;
  const k = max / Math.max(im.width, im.height);
  const c = document.createElement('canvas');
  c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  if (im.close) im.close();
  t.image = c; t.needsUpdate = true;
}

// Haritaların gökyüzü fotoğrafları
export const SKIES = {
  kartal: 'horn-koppe_snow',
  orman: 'snowy_hillside',
  zirve: 'kiara_8_sunset',
  yilan: 'snow_field_puresky',
  buzul: 'snowy_field',
  park: 'snow_field_puresky',
  kanyon: 'kiara_8_sunset',
  firtina: 'snowy_hillside',
};

// ağaç görsellerinin ölçüleri (3 ağaç x 2 açı, her biri 512x1024)
// ladin fidanı (fir_sapling_medium) görüntüleri: kare yüksekliği ve alt kenar
const TREE_FRAME = [10.763, 8.708, 8.785];
const TREE_BOTTOM = [-0.088, -0.118, -0.152];

export class Assets {
  constructor(renderer) {
    this.renderer = renderer;
    this.tex = new THREE.TextureLoader();
    this.skyCache = new Map();
    this.ready = false;
    this.promise = this._loadAll();
  }

  _t(name, srgb, repeat = true) {
    return new Promise((res) => {
      this.tex.load(BASE + name, (t) => {
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        res(t);
      }, undefined, () => res(null));
    });
  }

  async _loadAll() {
    const glb = (name) => new Promise((res) => new GLTFLoader().load(BASE + name, (g) => res(g), undefined, () => res(null)));
    const [snowDiff, snowNor, snowRough, rockDiff, rockNor, trees, info, rock, skier, firBranch, firBark, rockSet, skShade, skNor] = await Promise.all([
      this._t('snow_diff.jpg', true), this._t('snow_nor.jpg', false), this._t('snow_rough.jpg', false),
      this._t('rock_diff.jpg', true), this._t('rock_nor.jpg', false),
      this._t('trees.webp', true, false),
      fetch(BASE + 'sky_info.json').then((r) => r.json()).catch(() => ({})),
      glb('rock_07.glb'), glb('skier_ai.glb').then((g) => g || glb('skier.glb')),
      this._t('fir_branch.webp', true, false), this._t('fir_bark.jpg', true),
      glb('rocks.glb'),
      this._t('skier_shade.jpg', false, false), this._t('skier_nor.jpg', false, false),
    ]);
    if (skier && lowMem()) {
      // kayakçı dokuları 2048 -> 1024 (telefon ekranında fark edilmez, bellek 4'te 1)
      skier.scene.traverse((o) => { if (o.isMesh) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) shrinkTex(o.material[k], 1024); });
    }
    if (skier) {
      const mh = !!skier.scene.getObjectByName('Skin');
      const baked = !mh && !!skier.scene.getObjectByName('Body');
      this.skier = prepareSkierAsset(skier, baked ? { human: true, baked: true, bib: [1.05, 1, 0.06] } : mh ? { human: true, mh: true, headGear: { y: 0.012, z: 0.035 }, curl: 1, bib: [1.15, 1, 0.1], fit: { bind: [0.78, 0.93, 1], puffTop: 1.15, puffBottom: 1.5 } } : { human: true, trimTop: 0.97 });
    }
    if (this.skier && skShade && skNor && this.skier.opts.baked) {
      // AI kayakçı: renkten bağımsız kıvrım gölgesi + kabartma (tools/ai_shade.py)
      for (const t of [skShade, skNor]) { t.flipY = false; t.needsUpdate = true; }
      this.skier.shade = skShade; this.skier.nor = skNor;
    }
    Object.assign(this, { snowDiff, snowNor, snowRough, rockDiff, rockNor, trees, skyInfo: info });
    if (trees) { trees.generateMipmaps = true; trees.minFilter = THREE.LinearMipmapLinearFilter; }
    if (rock) {
      let mesh = null;
      rock.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
      if (mesh) {
        const geo = mesh.geometry.clone();
        geo.applyMatrix4(mesh.matrixWorld);
        geo.computeBoundingBox();
        const bb = geo.boundingBox, c = bb.getCenter(new THREE.Vector3());
        geo.translate(-c.x, -bb.min.y, -c.z);
        const sz = bb.getSize(new THREE.Vector3());
        const k = 2 / Math.max(sz.x, sz.z); // yatay çap 2 birim -> yarıçap 1
        geo.scale(k, k, k);
        geo.deleteAttribute('color');
        this.rockGeo = geo;
        const m = mesh.material;
        this.rockMat = new THREE.MeshStandardMaterial({ map: m.map, normalMap: m.normalMap, roughness: 0.92, metalness: 0 });
        addSnowCap(this.rockMat);
      }
    }
    this.treeGeos = trees ? [0, 1, 2].map((i) => treeGeometry(i)) : null;
    // görseller ışıklı olarak hazırlandı; sahne ışığına göre hafif ayarlanır
    this.treeMat = trees ? new THREE.MeshBasicMaterial({ map: trees, alphaTest: 0.45, alphaToCoverage: true, color: new THREE.Color(1.08, 1.1, 1.14) }) : null;
    // taranmış kayalar (Poly Haven CC0, tools/rock_build.py ile ~1400 üçgene indirildi)
    if (rockSet) {
      this.rocks = [];
      rockSet.scene.updateMatrixWorld(true);
      rockSet.scene.traverse((o) => {
        if (!o.isMesh) return;
        const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
        geo.computeBoundingBox();
        const bb = geo.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
        geo.translate(-c.x, -bb.min.y, -c.z);
        const k = 2 / Math.max(sz.x, sz.z); geo.scale(k, k, k);
        geo.computeBoundingBox();
        // kar örtüsü için köşe başına 'yukarı bakma' değeri (kaya yalnız yatayda döndürülür)
        const nA = geo.attributes.normal, pA = geo.attributes.position, up = new Float32Array(nA.count);
        const yMax = geo.boundingBox.max.y;
        for (let i = 0; i < nA.count; i++) {
          // yukarı bakan yüzler + kayanın üst kısmı (ayrıştırılmış ağdaki gürültülü normallere karşı yükseklik de sayılır)
          const hy = pA.getY(i) / yMax;
          up[i] = Math.max(nA.getY(i), (hy - 0.5) * 2.4 * Math.max(0, nA.getY(i) + 0.4)) + Math.sin(pA.getX(i) * 7.1 + pA.getZ(i) * 5.3) * 0.08;
        }
        geo.setAttribute('aUp', new THREE.BufferAttribute(up, 1));
        const m = o.material;
        this.rocks.push({ geo, map: m.map, normalMap: m.normalMap, name: o.name });
      });
      this.rocks.sort((a, b) => a.name.localeCompare(b.name));
    }
    // gerçek 3D ladinler (yakındaki ağaçlar); uzaktakiler görsel kartlarla kalır
    if (firBranch && firBark) {
      firBranch.generateMipmaps = true; firBranch.minFilter = THREE.LinearMipmapLinearFilter;
      this.fir = firMaterials(firBranch, firBark);
      this.buildFirs();
    }
    this.ready = true;
    return this;
  }

  buildFirs() { this.firGeos = [0, 1, 2].map((i) => buildFir(i + 1, 10, gfxQuality() === 'low' ? 0.75 : 1)); }

  // gökyüzü çözünürlüğü değişince eski boydaki fotoğraflar bellekten atılır
  dropOldSkies() {
    const tail = this._skyRes();
    for (const [key, p] of this.skyCache) if (!key.endsWith(tail)) { this.skyCache.delete(key); p.then((t) => t && t.dispose()); }
  }
  _skyRes() { return gfxQuality() !== 'high' || lowMem() ? '_2k' : '_4k'; }

  // gökyüzü fotoğrafı (harita başına, ihtiyaç olunca yüklenir)
  sky(id) {
    const res2 = this._skyRes();
    const key = id + res2;
    if (!this.skyCache.has(key)) {
      this.skyCache.set(key, new Promise((res) => {
        this.tex.load(`${BASE}sky_${id}${res2 === '_2k' ? '_2k' : ''}.jpg`, (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.mapping = THREE.EquirectangularReflectionMapping;
          res(t);
        }, undefined, () => res(null));
      }));
    }
    return this.skyCache.get(key);
  }
}

// Ağaç: çapraz iki dikey yüz (ön ve arka ayrı, normaller yukarı bakar ki her yönden eşit aydınlansın)
function treeGeometry(ti) {
  const H = TREE_FRAME[ti], W = H * 0.5, y0 = TREE_BOTTOM[ti];
  const P = [], N = [], U = [], I = [];
  const quad = (ax, az, cell) => {
    // ax/az: yüzün yatay yön vektörü (u=0 -> -yön, u=1 -> +yön)
    const u0 = cell / 6, u1 = (cell + 1) / 6;
    const b = P.length / 3;
    for (const [s, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      P.push(ax * s * W / 2, y0 + v * H, az * s * W / 2);
      N.push(0, 1, 0);
      U.push(s < 0 ? u0 : u1, v);
    }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
  };
  quad(1, 0, ti * 2);       // +Z yönünden çekilen görünüm
  quad(0, -1, ti * 2 + 1);  // +X yönünden çekilen görünüm
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}

// dünya koordinatı ve normali için ortak vertex eki (instancing dahil)
const WORLD_VARY_V = `
  vec4 wpX = vec4(transformed, 1.0);
  vec3 wnX = objectNormal;
  #ifdef USE_INSTANCING
    wpX = instanceMatrix * wpX;
    wnX = mat3(instanceMatrix) * wnX;
  #endif
  wpX = modelMatrix * wpX;
  vWPosX = wpX.xyz;
  vWNrmX = normalize(mat3(modelMatrix) * wnX);
`;

function addWorldVaryings(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPosX;\nvarying vec3 vWNrmX;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n' + WORLD_VARY_V);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPosX;\nvarying vec3 vWNrmX;');
}

// kayaların üstüne kar
export function addSnowCap(mat, amount = 1, sat = 1, useAttr = false) {
  mat.onBeforeCompile = (sh) => {
    addWorldVaryings(sh);
    if (useAttr) {
      sh.vertexShader = '#define SNOW_UP\nattribute float aUp;\nvarying float vUpX;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvUpX = aUp;');
      sh.fragmentShader = '#define SNOW_UP\nvarying float vUpX;\n' + sh.fragmentShader;
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D(map, vMapUv);
        // taranmış kaya dokusunu soğuk dağ granitine çevir (kaynak dokular çöl kayası, kırmızımsı)
        float lmX = dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        sampledDiffuseColor.rgb = mix(vec3(lmX), sampledDiffuseColor.rgb, ${sat.toFixed(2)});
        diffuseColor *= sampledDiffuseColor;
      #endif
      {
        // kar örtüsü: düz/üst yüzeylerde birikir; kenarı dokunun girintilerine göre düzensiz (gerçek kar gibi)
        #ifdef SNOW_UP
          float ny = vUpX;
        #else
          float ny = normalize(vWNrmX).y;
        #endif
        #ifdef USE_MAP
          float rough = lmX - 0.35; // dokunun açık/koyu yerleri: kar kenarı düzensiz
        #else
          float rough = 0.0;
        #endif
        float th = mix(0.95, 0.1, ${amount.toFixed(2)});
        float capX = smoothstep(th, th + 0.12, ny + rough * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 1.0), capX);
      }`);
  };
  // aynı kaynak kodlu onBeforeCompile'lar program önbelleğini paylaşmasın (miktar farklı)
  mat.customProgramCacheKey = () => `snowcap${amount}_${sat}_${useAttr}`;
  return mat;
}

// Arazi: fotoğraf kar dokusu + eğimli yerlerde kaya + uzak tekrarı kıran ton farkı + güneşte kar pırıltısı
export function terrainMaterial(a, sunDir, half = 20, hi = false) {
  const mat = new THREE.MeshStandardMaterial({
    map: a.snowDiff, normalMap: a.snowNor, roughnessMap: a.snowRough,
    normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, metalness: 0, vertexColors: true,
  });
  if (hi) mat.defines = { TERRAIN_HI: '' };
  mat.customProgramCacheKey = () => 'terrain' + (hi ? 'H' : '');
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.rockMap = { value: a.rockDiff };
    sh.uniforms.rockNor = { value: a.rockNor };
    sh.uniforms.sunDirX = { value: sunDir };
    sh.uniforms.uHalf = { value: half };
    addWorldVaryings(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float rockW;\nattribute float plat;\nvarying float vRockX;\nvarying float vLat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRockX = rockW;\nvLat = plat;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D rockMap;\nuniform sampler2D rockNor;\nuniform vec3 sunDirX;\nuniform float uHalf;\nvarying float vRockX;\nvarying float vLat;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float macroX = texture2D(map, vMapUv * 0.043).g * 0.6 + texture2D(map, vMapUv * 0.17 + 0.37).g * 0.4;
        diffuseColor.rgb *= mix(0.86, 1.07, macroX);
        float rockF = vRockX;
        #ifdef TERRAIN_HI
          // yamaçlar (Yüksek): üç yönden yansıtılan kaya (dik yüzde uzamaz), eğime göre keskin kar/kaya sınırı,
          // düz çıkıntılarda kar tutunur, kayada katmanlı tabakalar ve büyük ölçekli ton farkı
          vec3 nW = normalize(vWNrmX);
          vec3 bwT = pow(abs(nW), vec3(4.0)); bwT /= (bwT.x + bwT.y + bwT.z);
          const float TSC = 1.0 / 7.0;
          vec3 rockC = texture2D(rockMap, vWPosX.zy * TSC).rgb * bwT.x + texture2D(rockMap, vWPosX.xz * TSC).rgb * bwT.y + texture2D(rockMap, vWPosX.xy * TSC).rgb * bwT.z;
          float bigR = texture2D(rockMap, vWPosX.xz * 0.009 + vec2(0.0, vWPosX.y * 0.003)).g;
          float lumR = dot(rockC, vec3(0.3, 0.55, 0.15));
          rockC = mix(vec3(lumR), rockC, 0.55) * vec3(0.96, 0.98, 1.04);
          rockC *= mix(0.62, 1.18, bigR) * (0.84 + 0.22 * (sin(vWPosX.y * 1.1 + bigR * 9.0) * 0.5 + 0.5));
          float offR = smoothstep(uHalf + 6.0, uHalf + 14.0, vLat);
          float expo = vRockX * 0.9 + (0.84 - nW.y) * 2.2 + (bigR - 0.5) * 0.9 + (lumR - 0.4) * 0.8;
          rockF = smoothstep(0.42, 0.62, expo) * offR;
        #else
          vec3 rockC = texture2D(rockMap, vMapUv * 0.45).rgb;
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, rockC * 1.05, rockF);
        // ratrak izi: pistte boylamasına ince oluklar (kadife) ve 4 m'lik geçiş bantları
        {
          float onP = 1.0 - smoothstep(uHalf - 0.6, uHalf + 1.5, vLat);
          float w = fwidth(vLat * 5.0);
          float rib = 0.5 + 0.5 * cos(vLat * 6.2832 * 5.0);
          rib = mix(rib, 0.5, clamp(w * 1.5, 0.0, 1.0));
          float band = step(0.5, fract(vLat / 4.2));
          diffuseColor.rgb *= 1.0 - onP * (0.07 * rib + 0.025 * band);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.9, rockF);`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
        #ifdef TERRAIN_HI
          vec2 ruv = bwT.y > max(bwT.x, bwT.z) ? vWPosX.xz : (bwT.x > bwT.z ? vWPosX.zy : vWPosX.xy);
          vec3 rockN = texture2D(rockNor, ruv * TSC).xyz * 2.0 - 1.0; rockN.xy *= 1.6;
        #else
          vec3 rockN = texture2D(rockNor, vNormalMapUv * 0.45).xyz * 2.0 - 1.0;
        #endif
        mapN = normalize(mix(mapN, rockN, rockF));
        mapN.xy *= normalScale;
        normal = normalize(tbn * mapN);
        // rüzgâr dalgaları (sastrugi): pist dışındaki toz karda rüzgârın oyduğu kıvrımlı sırtlar
        {
          float offP = smoothstep(uHalf + 1.0, uHalf + 7.0, vLat) * (1.0 - rockF);
          if (offP > 0.0 && length(cameraPosition - vWPosX) < 90.0) {
            vec2 pw = vWPosX.xz;
            vec2 wd = normalize(vec2(0.8, 0.6));
            float ph = dot(pw, wd) * 1.15 + sin(pw.x * 0.21 + pw.y * 0.13) * 2.6 + sin(dot(pw, vec2(-0.6, 0.8)) * 0.47) * 1.4;
            float ph2 = dot(pw, vec2(0.6, -0.8)) * 3.1 + sin(pw.y * 0.7) * 1.2;
            float sl = cos(ph) * 0.55 + cos(ph2) * 0.12;
            float distF = smoothstep(90.0, 20.0, length(cameraPosition - vWPosX));
            vec3 gW = vec3(wd.x, 0.0, wd.y) * sl * 0.85 * offP * distF;
            normal = normalize(normal - (viewMatrix * vec4(gW, 0.0)).xyz);
          }
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // güneşte parlayan kar kristalleri: iki ölçek (yakında ince, uzakta iri), bakış açısıyla yanıp söner, hafif prizma rengi
          vec3 VX = normalize(cameraPosition - vWPosX);
          vec3 RX = reflect(-normalize(sunDirX), normalize(vWNrmX));
          float distX = length(cameraPosition - vWPosX);
          float spec = pow(max(dot(RX, VX), 0.0), 2.0);
          // telefon için ucuz: tek ölçek, yalnız yakında ve yalnız kristal düşen hücrede hesaplanır
          float gl = 0.0; vec3 tint = vec3(1.0);
          if (distX < 30.0) {
            vec3 cellX = floor(vWPosX * 22.0);
            float hX = fract(sin(dot(cellX, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
            if (hX > 0.968) {
              float ph = fract(hX * 31.7);
              float tw = smoothstep(0.7, 1.0, sin(dot(VX, vec3(31.0, 17.0, 23.0)) + ph * 6.2832) * 0.5 + 0.5);
              gl = tw * smoothstep(30.0, 4.0, distX);
              tint = mix(vec3(1.0), vec3(0.75 + ph * 0.5, 0.9, 1.25 - ph * 0.4), 0.6);
            }
          }
          totalEmissiveRadiance += tint * 4.0 * gl * (0.35 + spec * 1.6) * (1.0 - rockF);
        }`);
  };
  return mat;
}

// Uzak dağlar: üç yönden kaya fotoğrafı dokusu, karlı yerler beyaz
export function mountainMaterial(a) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.rockMap = { value: a.rockDiff };
    addWorldVaryings(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D rockMap;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 bw = pow(abs(normalize(vWNrmX)), vec3(3.0)); bw /= (bw.x + bw.y + bw.z);
          float sc = 0.012;
          vec3 tx = texture2D(rockMap, vWPosX.zy * sc).rgb * bw.x + texture2D(rockMap, vWPosX.xz * sc).rgb * bw.y + texture2D(rockMap, vWPosX.xy * sc).rgb * bw.z;
          float isSnow = step(0.85, vColor.r);
          vec3 snowC = vec3(0.93, 0.95, 1.0) * (0.9 + 0.1 * tx.r);
          diffuseColor.rgb = mix(tx * vColor.rgb * 2.3, snowC, isSnow);
        }`);
  };
  return mat;
}
