// Gerçek insan modeli (iskeletli) ile kayakçı: yarış tulumu, kask, ayna gözlük,
// kayaklar ve batonlar; duruş (çömelme, eğilme, drift, düşme) kemiklerle verilir.
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries as mergeGeos } from 'three/addons/utils/BufferGeometryUtils.js';

const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const V1 = new THREE.Vector3();
const V2 = new THREE.Vector3();
const V3 = new THREE.Vector3();

// Duruş, kemiklerin karakter uzayında hangi yöne bakacağıyla tanımlanır
// (+Z ileri, +Y yukarı, +X karakterin solu). Böylece farklı modellerde aynı çalışır.
const D = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
const lerp = (a, b, t) => a + (b - a) * t;

const boneKey = (n) => n.replace('mixamorig', '').replace(':', '');

export function prepareSkierAsset(gltf, opts = {}) {
  const src = gltf.scene;
  // bekleme animasyonunun ilk karesi: kollar aşağıda doğal duruş
  const idle = gltf.animations.find((a) => a.name === 'idle') || gltf.animations[0];
  if (idle) {
    const mixer = new THREE.AnimationMixer(src);
    mixer.clipAction(idle).play(); mixer.update(0); mixer.stopAllAction();
  } else if (opts.restFix) {
    // T duruşundan kolları aşağı indir
    src.traverse((o) => {
      const f = o.isBone && opts.restFix[boneKey(o.name)];
      if (f) o.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(f[0], f[1], f[2], 'XYZ')));
    });
  }
  if (opts.trimTop) {
    // ceketin kuyruklarını kes: bel altına inen üçgenleri at (kısa kayak montu)
    src.traverse((o) => {
      if (!o.isMesh || !/Outfit_Top/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const keep = [];
      for (let i = 0; i < idx.count; i += 3) {
        const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
        if (Math.max(pos.getY(a), pos.getY(b), pos.getY(c)) < opts.trimTop) continue;
        keep.push(a, b, c);
      }
      const ng = g.clone(); ng.setIndex(keep); o.geometry = ng;
    });
  }
  if (opts.baked) {
    // bölge maskesi köşe rengi olarak gelir; renk olarak değil maske olarak kullanılsın
    src.traverse((o) => {
      if (o.isMesh && o.geometry.attributes.color) { o.geometry.setAttribute('region', o.geometry.attributes.color); o.geometry.deleteAttribute('color'); }
    });
  }
  if (opts.curl) {
    // parmakları baton sapını kavrayacak şekilde bük (eldivenli yumruk)
    src.traverse((o) => {
      if (!o.isBone) return;
      const m = /Hand(Index|Middle|Ring|Pinky|Thumb)(\d)/.exec(boneKey(o.name));
      if (!m) return;
      const a = m[1] === 'Thumb' ? (m[2] === '1' ? 0 : opts.curl * 0.5) : opts.curl * (m[2] === '1' ? 0.9 : 1.1);
      o.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a));
    });
  }
  return { src, opts };
}

// Kayak montu / pantolonu: kıyafeti normali boyunca şişirir (kalın, dolgulu görünüm)
// ve bağlama pozundaki konuma göre desen çizer: koyu omuz ve kol panelleri,
// göğüste beyaz şerit, dikişli dolgu çizgileri, fermuar; pantolonda diz takviyesi ve yan şerit.
const JACKET_STYLE = { puffer: 0, shell: 1, race: 2, retro: 3, camo: 4 };
function skiWear(kind, color, style = 'puffer', accent = '#ebebeb', fit = null) {
  const jacket = kind === 'jacket';
  const st = JACKET_STYLE[style] ?? 0;
  // kumaş: naylon/softshell parlaklığı için 'sheen' (yan bakışta yumuşak ışık)
  const m = new THREE.MeshPhysicalMaterial({ color: jacket ? color : 0x23272f, roughness: jacket ? (st === 2 ? 0.35 : 0.62) : 0.78, metalness: 0,
    sheen: jacket ? 0.6 : 0.45, sheenRoughness: 0.55, sheenColor: new THREE.Color(jacket ? 0xffffff : 0x8090a8) });
  const team = new THREE.Color(color);
  m.onBeforeCompile = (sh) => {
    // kumaş kenar ışığı: arkadan/yandan gelen gök ışığı siluette yumuşak parlar (kadife/naylon hissi)
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float fr = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        totalEmissiveRadiance += vec3(0.62, 0.74, 0.95) * pow(fr, 3.0) * ${jacket ? '0.22' : '0.12'}; }`);
    sh.uniforms.uTeam = { value: team };
    sh.uniforms.uAccent = { value: new THREE.Color(accent) };
    sh.uniforms.uStyle = { value: st };
    // fit: başka gövde modelinde desen sınırlarını aynı yere oturtan ölçek ve dolgu çarpanı
    sh.uniforms.uPuff = { value: (jacket ? [1, 0.45, 0.3, 0.9, 0.8][st] : 1) * (fit ? (jacket ? fit.puffTop : fit.puffBottom) : 1) };
    sh.uniforms.uBind = { value: new THREE.Vector3(...(fit ? fit.bind : [1, 1, 1])) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind;\nuniform float uPuff;\nuniform vec3 uBind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBind = position * uBind;
        float puff = ${jacket ? '0.042 + 0.012 * smoothstep(0.9, 1.3, vBind.y) * (1.0 - smoothstep(0.22, 0.4, abs(vBind.x)))' : '0.034'};
        transformed += normalize(objectNormal) * puff * uPuff;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind;\nuniform vec3 uTeam;\nuniform vec3 uAccent;\nuniform float uStyle;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 b = vBind; float ax = abs(b.x);
          ${jacket ? `
          vec3 dark = vec3(0.07, 0.08, 0.1);
          float sleeve = smoothstep(0.205, 0.225, ax);
          float yoke = smoothstep(1.39, 1.41, b.y) * (1.0 - sleeve);
          diffuseColor.rgb *= 1.0 - sleeve * 0.25;
          diffuseColor.rgb = mix(diffuseColor.rgb, dark, yoke);
          // göğüs ve kol şeridi
          float stripe = (smoothstep(1.215, 1.225, b.y) - smoothstep(1.265, 1.275, b.y)) * (1.0 - sleeve);
          float armStripe = (smoothstep(0.33, 0.34, ax) - smoothstep(0.36, 0.37, ax));
          diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, max(stripe, armStripe));
          if (uStyle > 1.5 && uStyle < 2.5) {
            // yarış tulumu: çapraz geniş renk bandı
            float d = b.y + b.x * 0.9;
            float band = smoothstep(1.28, 1.3, d) - smoothstep(1.38, 1.4, d);
            diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, band);
          } else if (uStyle > 2.5 && uStyle < 3.5) {
            // retro: alt yarı renk bloğu, ince çizgiler
            float lo = 1.0 - smoothstep(1.17, 1.18, b.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, lo * (1.0 - sleeve * 0.6));
            float ln = step(abs(b.y - 1.19), 0.006);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95), ln);
          } else if (uStyle > 3.5) {
            // kar kamuflajı: lekeler
            float n = sin(b.x * 41.0 + sin(b.y * 23.0) * 2.0) * sin(b.y * 37.0 + b.z * 29.0) + sin((b.x + b.z) * 17.0 - b.y * 11.0) * 0.6;
            diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, smoothstep(0.1, 0.25, n) * 0.85);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.97), smoothstep(0.55, 0.7, n));
          }
          // dolgu dikişleri (ince montta yok)
          float q = abs(fract(b.y * 13.0) - 0.5);
          if (uStyle < 0.5 || uStyle > 2.5) diffuseColor.rgb *= 0.86 + 0.14 * smoothstep(0.02, 0.12, q);
          // fermuar
          float zip = (1.0 - smoothstep(0.006, 0.011, ax)) * step(0.05, b.z) * step(b.y, 1.58);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05), zip);
          // bel lastiği
          diffuseColor.rgb = mix(diffuseColor.rgb, dark, 1.0 - smoothstep(0.995, 1.01, b.y));
          ` : `
          float knee = smoothstep(0.42, 0.45, b.y) * (1.0 - smoothstep(0.6, 0.63, b.y)) * step(0.0, b.z);
          diffuseColor.rgb *= 1.0 - knee * 0.35;
          float side = (1.0 - smoothstep(0.012, 0.02, abs(b.z - 0.0))) * smoothstep(0.12, 0.14, ax);
          diffuseColor.rgb = mix(diffuseColor.rgb, uTeam, side);
          float q = abs(fract(b.y * 9.0) - 0.5);
          diffuseColor.rgb *= 0.9 + 0.1 * smoothstep(0.02, 0.1, q);
          `}
        }`);
  };
  m.customProgramCacheKey = () => 'skiwear-' + kind;
  return m;
}

// Sticker dokusu: zemin rengi üstüne emoji çıkartmalar
// cilt: köşe renkleri (yanak kızarıklığı, sakal gölgesi, dudak) + ince gözenek dokusu ve hafif ışık geçirgenliği
let _pore = null;
function skinMat() {
  if (!_pore) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'), d = x.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * 60; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    _pore = new THREE.CanvasTexture(c); _pore.wrapS = _pore.wrapT = THREE.RepeatWrapping; _pore.repeat.set(10, 10);
  }
  return new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.58, roughnessMap: _pore, bumpMap: _pore, bumpScale: 0.4,
    sheen: 0.35, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xffb8a0), specularIntensity: 0.5 });
}

// Hazır (dokusu çizili) model için mağaza uyumu: kıyafet, kask, gözlük camı ve eldiven bölgeleri
// modelde köşe rengi olarak işaretli (R kask, G cam, B eldiven, A kıyafet). Doku pikselleri
// sınıflandırılıp (lacivert kumaş, kırmızı şerit, koyu kask/eldiven, parlak cam) seçilen renge
// boyanır; kumaşın kırışık ve gölge ayrıntısı parlaklıktan korunur.
const lin = (h) => new THREE.Color(h);
function bakedMat(src, o) {
  const m = new THREE.MeshPhysicalMaterial({ map: src.map, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, normalMap: o.nor || src.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: src.roughness ?? 1, metalness: src.metalness ?? 1,
    // kumaş: hafif kadifemsi kenar parlaması (sheen) — naylon mont gibi
    sheen: o.shade ? 0.18 : 0, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.8, 0.85, 0.95),
    clearcoat: 0, envMapIntensity: 1 });
  const U = {
    uMain: { value: lin(o.main || '#1b2236') }, uMainOn: { value: o.main ? 1 : 0 },
    uAcc: { value: lin(o.accent || '#d42a2a') }, uAccOn: { value: o.accent ? 1 : 0 },
    uHelm: { value: lin(o.helmet || '#111') }, uHelmOn: { value: o.helmet ? 1 : 0 }, uHelmMetal: { value: o.helmMetal || 0 }, uCarbon: { value: o.carbon ? 1 : 0 },
    uLens: { value: lin(o.lens || '#ffa21f') }, uLensOn: { value: o.lens ? 1 : 0 },
    uGlove: { value: lin(o.glove || '#15171c') }, uGloveOn: { value: o.glove ? 1 : 0 }, uHeat: { value: o.heated ? 1 : 0 },
    uStyle: { value: o.style || 0 },
    uShade: { value: o.shade || null }, uShadeOn: { value: o.shade ? 1 : 0 }, uPanel: { value: o.panel ? 1 : 0 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 region;\nvarying vec4 vReg;\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvReg = region; vBind = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vReg; varying vec3 vBind;
        uniform vec3 uMain, uAcc, uHelm, uLens, uGlove; uniform float uMainOn, uAccOn, uHelmOn, uHelmMetal, uCarbon, uLensOn, uGloveOn, uHeat, uStyle, uShadeOn, uPanel; uniform sampler2D uShade;
        float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float bNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(bHash(i), bHash(i + vec2(1, 0)), f.x), mix(bHash(i + vec2(0, 1)), bHash(i + vec2(1, 1)), f.x), f.y); }
        float gHelm = 0.0, gLens = 0.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
          float sat = (mx - mn) / (mx + 1e-4);
          float red = smoothstep(0.45, 0.75, sat) * step(c.g, c.r * 0.45) * step(c.b, c.r * 0.6) * smoothstep(0.02, 0.07, c.r);
          // kıyafet: lacivert kumaş -> ana renk, kırmızı şeritler -> vurgu rengi
          float cl = vReg.a;
          float navy = (1.0 - smoothstep(0.004, 0.012, c.r - c.b)) * (1.0 - smoothstep(0.035, 0.09, lum)) * (1.0 - red);
          float jk = smoothstep(0.97, 1.03, vBind.y); // mont (bel üstü)
          vec3 mainC = uMainOn > 0.5 ? uMain * 0.9 * pow(clamp(lum / 0.011, 0.15, 3.0), 0.75) : c;
          // desenler (mont): 1 ince kabuk, 2 yarış bandı, 3 retro blok, 4 kamuflaj; 0 dolgu dikişleri
          vec3 accC = uAcc * clamp(lum / 0.1, 0.35, 1.7);
          float pat = 0.0;
          if (uStyle < 2.5 && uStyle > 1.5) { float d = vBind.y + vBind.x * 0.9; pat = (smoothstep(1.3, 1.32, d) - smoothstep(1.42, 1.44, d)) * jk; }
          else if (uStyle > 2.5 && uStyle < 3.5) pat = (smoothstep(1.02, 1.03, vBind.y) - smoothstep(1.16, 1.17, vBind.y));
          else if (uStyle > 3.5) { float n = bNoise(vBind.xy * 9.0 + vBind.z * 4.0) * 0.65 + bNoise(vBind.yz * 23.0) * 0.35; pat = smoothstep(0.55, 0.62, n);
            mainC = mix(mainC, vec3(0.8, 0.83, 0.86) * clamp(lum / 0.011, 0.5, 1.6), smoothstep(0.3, 0.25, n)); }
          if (uShadeOn > 0.5) {
            // temiz boya: kıyafet tek renk + temizlenmiş vurgu panelleri + beyaz şeritler; dokudan yalnız kıvrım gölgesi
            vec3 S = texture2D(uShade, vMapUv).rgb;
            float shd = S.r * 1.6;
            vec3 d = uMain;
            if (uStyle > 3.5) { float n = bNoise(vBind.xy * 9.0 + vBind.z * 4.0) * 0.65 + bNoise(vBind.yz * 23.0) * 0.35; d = mix(d, vec3(0.6, 0.63, 0.66), smoothstep(0.3, 0.25, n)); }
            // yapay zekânın panel lekeleri vurgu rengiyle değil, aynı rengin koyu tonuyla (ton-sür-ton panel) — sıçrama gibi durmasın
            // renkli paneller: temizlenmiş maske, keskin ama kenarı yumuşatılmış geçiş
            float pm = smoothstep(0.35, 0.65, S.g);
            d = mix(d, mix(d * 0.72, uAcc, uPanel), pm * mix(0.8, 1.0, uPanel));
            d = mix(d, uAcc, pat);
            d = mix(d, mix(d, vec3(0.85, 0.87, 0.9), 0.55), S.b * 0.6); // beyaz şerit lekeleri hafif açık ton
            // şişme mont: yatay dolgu bölmeleri (dikiş yerinde içe çökük, aralarda kabarık)
            if (uStyle < 0.5) { float q = fract(vBind.y / 0.085); float bulge = sqrt(max(0.0, sin(3.14159 * q))); shd *= mix(1.0, 0.72 + 0.3 * bulge, jk); }
            c = mix(c, d * shd * 0.92, cl);
          } else {
            c = mix(c, mainC, cl * navy);
            c = mix(c, uAcc * clamp(lum / 0.011, 0.6, 1.8), cl * navy * pat);
            c = mix(c, accC, cl * red * uAccOn);
          }
          // kask: koyu boya -> kask rengi (karbonda örgü), kırmızı şeritler -> vurgu
          float hel = vReg.r;
          float dk = 1.0 - smoothstep(0.02, 0.07, lum);
          vec3 hc = uHelm * (0.75 + 0.5 * smoothstep(0.0, 0.01, lum));
          if (uCarbon > 0.5) { vec2 q = vBind.xz * 160.0 + vBind.y * 90.0; float w = step(0.5, fract(q.x)) == step(0.5, fract(q.y)) ? 1.0 : 0.55; hc *= w; }
          gHelm = hel * dk * uHelmOn;
          c = mix(c, hc, gHelm);
          c = mix(c, accC, hel * red * uAccOn);
          // gözlük camı: parlak, doygun pikseller -> cam rengi (yansıma ayrıntısı korunur)
          float ln = vReg.g * smoothstep(0.3, 0.6, sat) * smoothstep(0.03, 0.12, lum);
          gLens = vReg.g * (1.0 - dk * 0.5);
          c = mix(c, uLens * clamp(lum / 0.2, 0.4, 2.0), ln * uLensOn);
          // eldiven: koyu kumaş -> eldiven rengi
          float gl = vReg.b * (1.0 - smoothstep(0.015, 0.06, lum));
          c = mix(c, uGlove * (0.7 + 0.6 * smoothstep(0.0, 0.02, lum)), gl * uGloveOn);
          diffuseColor.rgb = c;
        }`)
      .replace('#include <normal_fragment_maps>', `
        #ifdef USE_NORMALMAP_TANGENTSPACE
          vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
          mapN.xy *= normalScale * (1.0 - clamp(vReg.r + vReg.g, 0.0, 1.0));
          normal = normalize(tbn * mapN);
        #else
          #include <normal_fragment_maps>
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.62, vReg.a * uShadeOn);
        roughnessFactor = mix(roughnessFactor, 0.22, gHelm); roughnessFactor = mix(roughnessFactor, 0.06, gLens * uLensOn);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, uHelmMetal, gHelm); metalnessFactor = mix(metalnessFactor, 0.9, gLens * uLensOn);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.35, 0.08, 0.0) * uHeat * vReg.b * (0.5 + 0.5 * sin(vBind.y * 60.0));`);
  };
  m.customProgramCacheKey = () => 'bakedSkier' + (o.shade ? 'S' : '');
  return m;
}

function stickerTex(base, emojis, w, h, spots) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  emojis.slice(0, spots.length).forEach((e, i) => {
    const [x, y, sz, rot] = spots[i];
    g.save(); g.translate(x * w, y * h); g.rotate(rot || 0);
    g.font = `${Math.round(sz * h)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.fillStyle = "#ffffff";
    g.fillText(e, 0, 0); g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createRealSkier(asset, color, look = null) {
  const L = look || {};
  const pick = (cat) => (L[cat] && L[cat].id) || null;
  const col = (cat, def) => (L[cat] && L[cat].color) || def;
  const model = skClone(asset.src);
  const bones = {};
  const base = {};
  model.traverse((o) => {
    if (o.isBone) {
      const k = boneKey(o.name);
      bones[k] = o;
      base[k] = { q: o.quaternion.clone(), p: o.position.clone() };
    }
  });
  const mats = [];
  const suit = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.05 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.55 });
  mats.push(suit, panel);
  const human = !!asset.opts.human;
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (human) {
      let m = o.material.clone();
      // kayak kıyafeti: şişme mont ve kalın pantolon (gövde şişirilir, desen gölgelendiricide)
      if (/Outfit_Top/.test(o.name)) m = skiWear('jacket', col('jacket', color), pick('jacket') || 'puffer', L.jacketAccent || '#ebebeb', asset.opts.fit);
      else if (/Outfit_Bottom/.test(o.name)) m = skiWear('pants', col('jacket', color), 'puffer', '#ebebeb', asset.opts.fit);
      else if (/^Skin/.test(o.name)) m = skinMat();
      else if (asset.opts.baked && /^Body/.test(o.name)) {
        const jId = pick('jacket') || 'puffer', hI = pick('helmet') || 'classic', gI = pick('goggles') || 'std', glI = pick('gloves') || 'basic';
        const LENS = { blue: '#2a8cff', purple: '#a64dff', green: '#27d07a', big: '#d9e3ee' };
        const GL = { mitten: '#c23a3a', race: '#f2f2f2', heated: '#ff7a1a' };
        m = bakedMat(o.material, {
          shade: asset.shade || null, nor: asset.nor || null, panel: true, // Alpi renkli panelleri istedi (temizlenmiş maskeyle)
          main: (L.jacket && L.jacket.color) || (asset.shade ? '#1d2540' : null),
          accent: jId !== 'puffer' ? (L.jacketAccent || '#ebebeb') : new THREE.Color(color).getStyle(),
          style: JACKET_STYLE[jId] ?? 0,
          helmet: (L.helmet && L.helmet.color) || (hI === 'carbon' ? '#20242b' : hI === 'gold' ? '#e0b63a' : null),
          helmMetal: hI === 'gold' ? 0.85 : 0.05, carbon: hI === 'carbon',
          lens: LENS[gI] || null,
          glove: (L.gloves && L.gloves.color) || GL[glI] || null, heated: glI === 'heated',
        });
      }
      o.material = m; mats.push(m);
      if (/Headwear|Hair|Footwear/.test(o.name)) o.visible = false; // kask altında saç yok; botlar ayrı
    } else {
      o.material = /Joints/i.test(o.material.name) ? panel : suit;
    }
    o.castShadow = true;
    o.frustumCulled = false;
  });
  const group = new THREE.Group();
  group.add(model);
  

  // kask ve gözlük: kafa kemiğine bağlı (kemik ölçeği 0.01 -> 100 ile metreye çevir)
  const hId = pick('helmet') || 'classic';
  const hCol = col('helmet', hId === 'carbon' ? '#20242b' : hId === 'gold' ? '#e0b63a' : color);
  const hSt = (L.stickers && L.stickers.helmet) || [];
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: hId === 'carbon' ? 0.35 : 0.3, metalness: hId === 'gold' ? 0.85 : 0.05, clearcoat: 1, clearcoatRoughness: 0.08,
    map: stickerTex(hCol, hSt, 256, 128, [[0.25, 0.42, 0.34, 0], [0.75, 0.42, 0.34, 0], [0.5, 0.3, 0.3, 0]]) });
  const gId = pick('goggles') || 'std';
  const LENS = { std: 0xffa21f, blue: 0x2a8cff, purple: 0xa64dff, green: 0x27d07a, big: 0xd9e3ee };
  // aynalı gözlük camı: gökyüzünü yansıtır, açıya göre renk değiştirir (yanardöner kaplama)
  const goggleMat = new THREE.MeshPhysicalMaterial({ color: LENS[gId] ?? 0xffa21f, roughness: 0.04, metalness: 1, envMapIntensity: 1.6,
    iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 520], clearcoat: 1, clearcoatRoughness: 0.02 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 });
  const bootMatShared = new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.1 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.3, metalness: 0.9 });
  mats.push(helmetMat, goggleMat, strapMat, bootMatShared, buckleMat);
  const headGear = new THREE.Group();
  if (bones.Head) {
    model.updateMatrixWorld(true);
    const ws = new THREE.Vector3(); bones.Head.getWorldScale(ws);
    headGear.scale.setScalar(1 / ws.x);
  }
  const hg = asset.opts.headGear || {};
  headGear.position.set(0, (hg.y || 0) / 1, hg.z || 0);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.128, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), helmetMat);
  helmet.scale.set(1, 1.02, 1.12);
  helmet.position.set(0, 0.105, -0.005);
  const goggle = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 8, Math.PI * 0.5 - 1.05, 2.1, Math.PI * 0.36, Math.PI * 0.2), goggleMat);
  goggle.rotation.y = 0;
  goggle.scale.set(1.0, 1.0, 1.08);
  goggle.position.set(0, 0.1, 0.012);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.127, 0.012, 6, 28), strapMat);
  strap.rotation.x = Math.PI / 2; strap.position.set(0, 0.1, 0); strap.scale.set(1, 1.12, 1);
  if (gId === 'big') { goggle.scale.set(1.12, 1.35, 1.14); goggle.position.y = 0.098; }
  const extra = [];
  if (hId === 'pro') {
    // vizör: yüzün önünde renkli yarım kalkan
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 8, Math.PI * 0.5 - 1.15, 2.3, Math.PI * 0.3, Math.PI * 0.3),
      new THREE.MeshStandardMaterial({ color: LENS[gId] ?? 0xffa21f, roughness: 0.02, metalness: 0.9, transparent: true, opacity: 0.85 }));
    visor.position.set(0, 0.095, 0.0); visor.scale.set(1.02, 1.05, 1.12); extra.push(visor); mats.push(visor.material);
  }
  if (hId === 'ear') {
    for (const sx of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), helmetMat);
      pad.rotation.z = Math.PI / 2; pad.position.set(sx * 0.13, 0.03, -0.01); extra.push(pad);
    }
  }
  const baked = !!asset.opts.baked; // kıyafeti, kaskı ve eldiveni dokusunda olan hazır model
  if (baked) {
    // kask ve gözlük modelin kendisinde: kask kabuğu yalnızca stickerları taşır (saydam), vizör ve kulaklık üstüne eklenir
    helmetMat.map = stickerTex('rgba(0,0,0,0)', hSt, 512, 256, [[0.25, 0.42, 0.34, 0], [0.75, 0.42, 0.34, 0], [0.5, 0.3, 0.3, 0]]);
    helmetMat.transparent = true; helmetMat.alphaTest = 0.4; helmetMat.depthWrite = false; helmetMat.clearcoat = 0;
    helmet.scale.set(1.0, 1.04, 1.17); helmet.position.set(0.005, 0.122, 0.02);
    helmet.castShadow = false; helmet.visible = hSt.length > 0;
    goggle.visible = false; strap.visible = false;
    for (const e of extra) { e.position.y += 0.024; e.position.z += 0.02; }
    if (hId === "ear") {
      // kulaklık yastıkları kask rengiyle opak (kask kabuğu artık saydam sticker katmanı)
      const padMat = new THREE.MeshPhysicalMaterial({ color: (L.helmet && L.helmet.color) || '#1a1d24', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
      mats.push(padMat);
      for (const e of extra) { e.material = padMat; e.position.x *= 0.92; e.position.y += 0.045; }
    }
  }
  for (const m of [helmet, goggle, strap, ...extra]) { if (!baked || m !== helmet) m.castShadow = true; headGear.add(m); }
  if (bones.Head) bones.Head.add(headGear);

  // eldivenler, yaka ve bot konçları: kemiklere bağlı
  const glId = pick('gloves') || 'basic';
  const GLOVE = { basic: '#15171c', mitten: '#c23a3a', race: '#f2f2f2', heated: '#ff7a1a' };
  const gloveMat = new THREE.MeshStandardMaterial({ color: col('gloves', GLOVE[glId] || '#15171c'), roughness: glId === 'race' ? 0.4 : 0.7, emissive: glId === 'heated' ? 0x331000 : 0x000000 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x12151b, roughness: 0.8 });
  model.traverse((o) => { if (o.isMesh && /^Gloves/.test(o.name)) o.material = gloveMat; });
  mats.push(gloveMat, collarMat);
  const boneLen = (a, b) => { const p1 = new THREE.Vector3(), p2 = new THREE.Vector3(); a.getWorldPosition(p1); b.getWorldPosition(p2); return p1.distanceTo(p2); };
  const attach = (bone, obj) => {
    if (!bone) return;
    const ws = new THREE.Vector3(); bone.getWorldScale(ws);
    const g = new THREE.Group(); g.scale.setScalar(1 / ws.x); g.add(obj); bone.add(g);
    obj.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  };
  model.updateMatrixWorld(true);
  for (const L of ['Left', 'Right']) {
    const glove = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.07, 4, 10), gloveMat);
    palm.scale.set(1.1, 1, 0.72); palm.position.y = 0.075;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.09, 12), gloveMat);
    cuff.position.y = -0.01;
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.04, 3, 6), gloveMat);
    thumb.position.set(L === 'Left' ? 0.045 : -0.045, 0.06, 0.02); thumb.rotation.z = L === 'Left' ? -0.6 : 0.6;
    if (asset.opts.mh) glove.add(cuff); // gerçek parmaklı el modeli eldiven malzemesiyle giydirilir
    else if (glId === 'mitten') { palm.scale.set(1.3, 1.15, 0.9); glove.add(palm, cuff); } else glove.add(palm, cuff, thumb);
    if (!baked) attach(bones[L + 'Hand'], glove);
    // bot konçu: kaval kemiğinin alt kısmını saran sert kayak botu
    if (!baked && bones[L + 'Leg'] && bones[L + 'Foot']) {
      const len = boneLen(bones[L + 'Leg'], bones[L + 'Foot']);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.26, 12), bootMatShared);
      shaft.position.y = len - 0.1;
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.02), buckleMat);
      buckle.position.set(0, len - 0.14, 0.075);
      const buckle2 = buckle.clone(); buckle2.position.y = len - 0.05;
      const g = new THREE.Group(); g.add(shaft, buckle, buckle2);
      attach(bones[L + 'Leg'], g);
    }
  }
  if (bones.Neck && !baked) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.11, 16, 1, true), collarMat);
    collar.material.side = THREE.DoubleSide;
    collar.position.y = 0.03;
    attach(bones.Neck, collar);
  }

  // yarış göğüslüğü: önde ve arkada numara (yarış kayakçısı görünümü)
  if (bones.Spine2 && !baked) {
    const num = 10 + Math.floor(Math.random() * 89);
    const bc = document.createElement('canvas'); bc.width = 256; bc.height = 192;
    const x = bc.getContext('2d');
    x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, 256, 192);
    x.fillStyle = new THREE.Color(color).getStyle(); x.fillRect(0, 0, 256, 34); x.fillRect(0, 168, 256, 24);
    x.fillStyle = '#fff'; x.font = 'bold 22px sans-serif'; x.textAlign = 'center'; x.fillText('BUZ KAYAĞI', 128, 25);
    x.fillStyle = '#14171c'; x.font = 'bold 104px sans-serif'; x.fillText(String(num), 128, 140);
    const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 4;
    const bibMat = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.75, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
    mats.push(bibMat);
    const bib = new THREE.Group();
    for (const back of [0, 1]) {
      // gövdeyi saran kavisli yama (ön ve arka)
      const geo = new THREE.CylinderGeometry(0.205, 0.195, 0.27, 18, 1, true, -0.66 + (back ? Math.PI : 0), 1.32);
      const mesh = new THREE.Mesh(geo, bibMat);
      const bs = asset.opts.bib || [1, 1, 0];
      mesh.scale.set(1.05 * bs[0], bs[1], (back ? 0.95 : 1.18) * bs[0]); // önde şişme mont daha kalın
      mesh.position.y = -0.03 + bs[2];
      bib.add(mesh);
    }
    attach(bones.Spine2, bib);
  }

  // kayaklar ve batonlar (her karede ayak ve el konumuna göre yerleştirilir)
  const sId = pick('skis') || 'allm';
  const SKI = { allm: '#101318', race: '#e63946', twin: '#1fd1b2', powder: '#f4a100', neon: '#b6ff3b' };
  const skiCol = col('skis', SKI[sId] || '#101318');
  const sSt = (L.stickers && L.stickers.skis) || [];
  const skiTex = stickerTex('rgba(0,0,0,0)', sSt, 128, 1024, [[0.5, 0.3, 0.1, Math.PI / 2], [0.5, 0.55, 0.1, Math.PI / 2], [0.5, 0.78, 0.1, Math.PI / 2]]);
  {
    // üst kaplama grafiği: kenar çizgileri, çapraz şeritler ve uçta renkli bant (etiketlerin altında)
    const c = skiTex.image, x = c.getContext('2d');
    const img = x.getImageData(0, 0, c.width, c.height);
    const tmp = document.createElement('canvas'); tmp.width = c.width; tmp.height = c.height; tmp.getContext('2d').putImageData(img, 0, 0);
    x.fillStyle = skiCol; x.fillRect(0, 0, c.width, c.height);
    const acc = new THREE.Color(skiCol).getHSL({}).l > 0.5 ? '#14171c' : '#f2f4f7';
    x.globalAlpha = 0.85; x.fillStyle = acc;
    for (let k = 0; k < 5; k++) { x.save(); x.translate(32, 150 + k * 22); x.rotate(-0.5); x.fillRect(-60, -3, 120, 6); x.restore(); }
    x.fillRect(0, 0, 4, c.height); x.fillRect(c.width - 4, 0, 4, c.height);
    x.fillStyle = new THREE.Color(color).getStyle(); x.fillRect(0, c.height * 0.9, c.width, c.height * 0.1);
    x.globalAlpha = 1;
    x.drawImage(tmp, 0, 0); // yalnızca çıkartma katmanı (saydam zemin) grafiklerin üstüne
    skiTex.needsUpdate = true;
  }
  const skiMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1, emissive: sId === 'neon' ? 0x2a4a00 : 0x000000,
    map: skiTex });
  const skiTopMat = new THREE.MeshStandardMaterial({ color: sId === 'allm' ? color : skiCol, roughness: 0.3, metalness: 0.2 });
  const poleMat = new THREE.MeshPhysicalMaterial({ color: 0xd8dde3, roughness: 0.22, metalness: 0.85, clearcoat: 0.6, clearcoatRoughness: 0.15 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.3, metalness: 0.1 });
  mats.push(skiMat, skiTopMat, poleMat, bootMat);
  // gerçek kayak biçimi: belde dar, uçta ve kuyrukta geniş (sidecut), ucu yukarı kıvrık, kenarları yuvarlatılmış
  const skiW = sId === 'powder' ? 0.14 : sId === 'race' ? 0.085 : 0.1, skiLen = sId === 'race' ? 2.0 : 1.9;
  const skiGeo = (() => {
    const sh = new THREE.Shape(), N = 48, half = skiLen / 2;
    const wAt = (t) => skiW / 2 * (1 + 0.28 * Math.pow(Math.abs(t), 2.2)) * (t > 0.93 ? Math.sqrt(Math.max(0, 1 - ((t - 0.93) / 0.07) ** 2)) * 0.6 + 0.4 : 1);
    for (let i = 0; i <= N; i++) { const t = -1 + 2 * i / N; sh.lineTo(wAt(t), t * half); }
    for (let i = N; i >= 0; i--) { const t = -1 + 2 * i / N; sh.lineTo(-wAt(t), t * half); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 8 });
    g.rotateX(Math.PI / 2); // şekil xy -> xz düzlemi (uzunluk +z = uç, kalınlık y)
    g.translate(0, 0.011, 0);
    // uç kıvrımı
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i); const t = (z - half * 0.78) / (half * 0.22); if (t > 0) p.setY(i, p.getY(i) + 0.1 * t * t); }
    // üst yüzey UV'si: boyuna 0..1 (grafik dokusu için)
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / skiW + 0.5, p.getZ(i) / skiLen + 0.5);
    g.computeVertexNormals();
    return g;
  })();
  const tipGeo = new THREE.BoxGeometry(0.001, 0.001, 0.001); // eski uç parçası: kıvrım artık gövdede
  const bootGeo = new THREE.CapsuleGeometry(0.062, 0.2, 4, 10); bootGeo.rotateX(Math.PI / 2); bootGeo.scale(1, 1.25, 1); bootGeo.translate(0, 0.085, 0.03);
  const bindGeo = new THREE.BoxGeometry(0.085, 0.045, 0.08);
  const plateGeo = new THREE.BoxGeometry(0.075, 0.012, 0.5);
  const bindMat = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.4, metalness: 0.3 });
  const bindMetal = new THREE.MeshStandardMaterial({ color: 0xb9c0c9, roughness: 0.25, metalness: 0.9 });
  mats.push(bindMat, bindMetal);
  const skis = [];
  for (let k = 0; k < 2; k++) {
    const s = new THREE.Group();
    const board = new THREE.Mesh(skiGeo, skiMat); board.position.y = 0.015;
    const tip = new THREE.Mesh(tipGeo, skiTopMat); tip.position.set(0, 0.04, 0.95); tip.rotation.x = -0.45;
    const boot = new THREE.Mesh(bootGeo, bootMat); boot.position.y = 0.03;
    // bağlama: ön ve arka çene (metal ve siyah)
    const toe = new THREE.Mesh(bindGeo, bindMat); toe.position.set(0, 0.035, 0.2);
    const heel = new THREE.Mesh(bindGeo, bindMat); heel.position.set(0, 0.04, -0.16); heel.scale.set(1, 1.3, 1.2);
    const plate = new THREE.Mesh(plateGeo, bindMetal); plate.position.set(0, 0.012, 0.02);
    for (const m of [board, tip, boot, toe, heel, plate]) { if (baked && m === boot) continue; m.castShadow = true; s.add(m); }
    group.add(s); skis.push(s);
  }
  // baton: uca doğru incelen karbon gövde, kauçuk sap + bilek kayışı, halka sepet ve çelik uç
  const poleGeo = new THREE.CylinderGeometry(0.0125, 0.008, 1, 12); poleGeo.translate(0, -0.5, 0);
  const basketGeo = mergeBasket();
  const gripGeo = new THREE.LatheGeometry([0.012, 0.019, 0.021, 0.02, 0.018, 0.019, 0.023, 0.015].map((r, i) => new THREE.Vector2(r, 0.07 - i * 0.02)), 16);
  const gripMat = new THREE.MeshPhysicalMaterial({ color: 0x15171c, roughness: 0.75, sheen: 0.3, sheenRoughness: 0.6 });
  const strapGeo = new THREE.TorusGeometry(0.045, 0.006, 6, 18, Math.PI * 1.3); strapGeo.rotateY(Math.PI / 2); strapGeo.translate(0, 0.1, 0);
  const tipSpike = new THREE.ConeGeometry(0.007, 0.05, 8); tipSpike.rotateX(Math.PI); tipSpike.translate(0, -1.0, 0);
  function mergeBasket() {
    const ring = new THREE.TorusGeometry(0.045, 0.005, 6, 20); ring.rotateX(Math.PI / 2);
    const disc = new THREE.CylinderGeometry(0.042, 0.016, 0.012, 16, 1, true);
    return mergeGeos([ring, disc]);
  }
  mats.push(gripMat);
  const poles = [];
  for (let k = 0; k < 2; k++) {
    const p = new THREE.Group();
    const shaft = new THREE.Mesh(poleGeo, poleMat); shaft.castShadow = true;
    const basket = new THREE.Mesh(basketGeo, poleMat); basket.position.y = -0.92;
    const grip = new THREE.Mesh(gripGeo, gripMat); grip.position.y = -0.1;
    const strap = new THREE.Mesh(strapGeo, gripMat);
    const spike = new THREE.Mesh(tipSpike, bindMetal);
    p.add(shaft, basket, grip, strap, spike);
    group.add(p); poles.push(p);
  }

  const st = { tuck: 0.5, lean: 0, twist: 0, fall: 0, push: 0, egg: 0, plant: 0, skate: 0, sph: 0, seed: Math.random() * 10 };

  const inv = new THREE.Quaternion();
  const mq = new THREE.Quaternion();
  const pq = new THREE.Quaternion();
  const bq = new THREE.Quaternion();
  const pa = new THREE.Vector3(), pb = new THREE.Vector3();
  const modelPos = (bone, out) => { bone.getWorldPosition(out); return model.worldToLocal(out); };
  // kemiği (bone -> child) yönü karakter uzayında 'dir' olacak şekilde çevir
  function aim(bone, child, dir) {
    if (!bone || !child) return;
    model.getWorldQuaternion(mq); inv.copy(mq).invert();
    modelPos(bone, pa); modelPos(child, pb);
    const cur = pb.sub(pa).normalize();
    const dq = Q.setFromUnitVectors(cur, dir);
    bone.getWorldQuaternion(bq); bq.premultiply(inv);            // kemik: karakter uzayında
    bone.parent.getWorldQuaternion(pq); pq.premultiply(inv);     // ebeveyn: karakter uzayında
    bq.premultiply(dq);
    bone.quaternion.copy(pq.invert().multiply(bq));
    bone.updateMatrixWorld(true);
  }
  // karakter uzayında bir eksen etrafında döndür
  function turn(bone, axis, ang) {
    if (!bone || !ang) return;
    model.getWorldQuaternion(mq); inv.copy(mq).invert();
    bone.getWorldQuaternion(bq); bq.premultiply(inv);
    bone.parent.getWorldQuaternion(pq); pq.premultiply(inv);
    bq.premultiply(Q.setFromAxisAngle(axis, ang));
    bone.quaternion.copy(pq.invert().multiply(bq));
    bone.updateMatrixWorld(true);
  }
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
  const B = bones;
  const footY0 = { v: null };

  // t: 0 dik, 1 tam çömelme (yumurta); lean: viraj yatışı; plant: baton dikme (-1 sol, 1 sağ)
  // dyn: fizikten gelen ikincil hareket (diz esnemesi, gövde salınımı, kol dengesi, iç bacak bükümü)
  function setPose(t, lean, twist, push, plant, egg, dyn) {
    for (const k in base) { B[k].quaternion.copy(base[k].q); B[k].position.copy(base[k].p); }
    model.updateMatrixWorld(true);
    const sp = lerp(0.42, 0.72, t) + egg * 0.4 + dyn.pitch;  // gövde öne eğimi
    const th = lerp(0.5, 0.98, t) + egg * 0.25 + dyn.comp;  // uyluk öne
    const sh = lerp(0.44, 0.74, t) + egg * 0.12 + dyn.comp * 0.8; // bilekler önde: diz ayak ucunun üstünde // kaval geriye
    // virajda iç bacak daha çok bükülür, dizler viraja doğru (açılanma); duruş omuz genişliğinde
    const inL = Math.max(0, -lean), inR = Math.max(0, lean);
    const kx = -lean * 0.32;
    const thL = th + inL * 0.55 - inR * 0.15, thR = th + inR * 0.55 - inL * 0.15;
    const shL = sh + inL * 0.5 - inR * 0.12, shR = sh + inR * 0.5 - inL * 0.12;
    // paten adımı (V): iten bacak yana açılıp uzanır, taşıyan bacak bükülür
    const sk = dyn.skate, sph = Math.sin(dyn.sph);
    const pL = sk * Math.max(0, sph), pR = sk * Math.max(0, -sph);
    const tL = thL - pL * 0.4 + pR * 0.3, tR = thR - pR * 0.4 + pL * 0.3;
    const hL = shL - pL * 0.35 + pR * 0.3, hR = shR - pR * 0.35 + pL * 0.3;
    aim(B.LeftUpLeg, B.LeftLeg, D(0.07 + kx + pL * 1.25, -Math.cos(tL), Math.sin(tL)));
    aim(B.RightUpLeg, B.RightLeg, D(-0.07 + kx - pR * 1.25, -Math.cos(tR), Math.sin(tR)));
    aim(B.LeftLeg, B.LeftFoot, D(0.02 - kx * 0.6 + pL * 1.1, -Math.cos(hL), -Math.sin(hL)));
    aim(B.RightLeg, B.RightFoot, D(-0.02 - kx * 0.6 - pR * 1.1, -Math.cos(hR), -Math.sin(hR)));
    aim(B.LeftFoot, B.LeftToeBase, D(0, -0.15, 1));
    aim(B.RightFoot, B.RightToeBase, D(0, -0.15, 1));
    // gövde, boyun ve baş (baş ileri bakar)
    aim(B.Spine, B.Neck, D(0, Math.cos(sp), Math.sin(sp)));
    turn(B.Spine1, AY, twist);
    turn(B.Spine1, AZ, -lean * 0.55 + (pL - pR) * 0.38 + dyn.sway); // açılanma + ağırlığı taşıyan bacağa aktarma
    turn(B.Spine1, AY, (pR - pL) * 0.2 + lean * 0.28); // karşı dönüş: üst gövde virajın dışına, vadiye bakar
    aim(B.Neck, B.Head, D(0, Math.cos(sp * 0.6), Math.sin(sp * 0.6)));
    aim(B.Head, B.HeadTop_End, D(0, 1, 0.35 - egg * 0.2));
    // kollar: öne ve biraz yana; yumurta duruşunda eller çene önünde
    for (const side of [1, -1]) {
      const L = side > 0 ? 'Left' : 'Right';
      const isPlant = plant * side < 0 ? Math.abs(plant) : 0;  // virajın iç tarafındaki kol öne uzanır (+X sol)
      const ai = side > 0 ? 0 : 1;
      let up = lerp(-1.0, -0.8, t) + dyn.armUp[ai], fw = lerp(0.5, 0.62, t) + dyn.armFw[ai], out = 0.36 + dyn.armOut[ai];
      up += push * 0.95; fw -= push * 0.9;
      if (egg) { up = lerp(up, -0.75, egg); fw = lerp(fw, 0.85, egg); out = lerp(out, 0.12, egg); } // yumurta: dirsekler dizlerin önünde
      fw += isPlant * 0.4; up -= isPlant * 0.25;
      aim(B[L + 'Arm'], B[L + 'ForeArm'], D(side * out, up, fw));
      aim(B[L + 'ForeArm'], B[L + 'Hand'], D(-side * lerp(0.2, 0.35, egg), lerp(-0.05, 0.55, egg) + push * 0.3 + isPlant * 0.1, 1));
    }
    // ayaklar yere bassın: kalçayı indir
    model.updateMatrixWorld(true);
    const fy = Math.min(modelPos(B.LeftFoot, pa).y, modelPos(B.RightFoot, pb).y);
    if (footY0.v === null) footY0.v = 0.09;
    B.Hips.position.y += (footY0.v - fy) / hipScale;
    model.updateMatrixWorld(true);
  }
  let hipScale = 1;
  { const ws = new THREE.Vector3(); model.updateMatrixWorld(true); B.Hips.parent.getWorldScale(ws); const gs = new THREE.Vector3(); group.getWorldScale(gs); hipScale = ws.y / gs.y; }

  function place(dt) {
    group.updateMatrixWorld(true);
    const inv = V2; // yeniden kullanılacak
    const toLocal = (obj, out) => { obj.getWorldPosition(out); group.worldToLocal(out); return out; };
    // kayaklar: ayak bileklerinin altına, ileri yönde
    ['LeftFoot', 'RightFoot'].forEach((k, i) => {
      const p = toLocal(bones[k], V1);
      skis[i].position.set(p.x, Math.max(0, p.y - 0.1) * 0.2, p.z + 0.05);
      const ps = Math.max(0, (i === 0 ? 1 : -1) * Math.sin(st.sph));
      skis[i].rotation.y = (i === 0 ? 1 : -1) * st.skate * (0.06 + 0.24 * ps);
    });
    // batonlar: elden geriye ve yere doğru
    ['LeftHand', 'RightHand'].forEach((k, i) => {
      const h = toLocal(bones[k], V1);
      const side = i === 0 ? 1 : -1;
      const pl = st.plant * side < 0 ? Math.abs(st.plant) : 0;
      const tip = inv.set(h.x * 1.25 + (i ? -0.05 : 0.05), 0.02, h.z - 0.75);
      // yumurtada batonlar koltuk altında geriye yatay; baton dikişte uç öne ve kara
      tip.lerp(V3.set(h.x * 1.35, h.y + 0.08, h.z - 1.05), Math.min(1, st.egg * 1.15));
      if (pl > 0) { tip.x = lerp(tip.x, h.x * 1.15, pl); tip.y = lerp(tip.y, 0.02, pl); tip.z = lerp(tip.z, h.z + 0.32, pl); }
      const pole = poles[i];
      pole.position.copy(h);
      const dir = tip.clone().sub(h);
      const len = dir.length();
      pole.scale.set(1, len, 1);
      pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    });
    void dt;
  }

  // ---- ikincil hareket fiziği: yay-sönüm sistemleri, kayakçının gerçek ivmesiyle sürülür ----
  const spring = () => ({ x: 0, v: 0 });
  const stepSpring = (sp2, target, force, k, zeta, dt) => {
    const c = 2 * Math.sqrt(k) * zeta;
    sp2.v += (k * (target - sp2.x) - c * sp2.v + force) * dt;
    sp2.x += sp2.v * dt;
    return sp2.x;
  };
  const ph = {
    init: false, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0,
    lean: spring(), comp: spring(), pitch: spring(),
    arms: [0, 1].map(() => ({ out: spring(), up: spring(), fw: spring() })),
  };
  const dyn = { comp: 0, pitch: 0, armOut: [0, 0], armUp: [0, 0], armFw: [0, 0], skate: 0, sph: 0, sway: 0 };
  const rnd = () => Math.random() * 2 - 1;

  return {
    group, mats,
    update(s, dt, time, gy = 0, airH = 0) {
      dt = Math.max(1 / 240, Math.min(dt, 1 / 20));
      const k = Math.min(1, dt * 7);
      // gerçek ivme: konum değişiminden (yerel ve uzak oyuncular için aynı)
      if (!ph.init || (s.x - ph.px) ** 2 + (s.z - ph.pz) ** 2 > 100) {
        ph.init = true; ph.px = s.x; ph.py = gy; ph.pz = s.z; ph.vx = ph.vy = ph.vz = 0;
      }
      const vx = (s.x - ph.px) / dt, vy = (gy - ph.py) / dt, vz = (s.z - ph.pz) / dt;
      const f = Math.min(1, dt * 12);
      ph.ax += ((vx - ph.vx) / dt - ph.ax) * f;
      ph.ay += ((vy - ph.vy) / dt - ph.ay) * f;
      ph.az += ((vz - ph.vz) / dt - ph.az) * f;
      ph.vx = vx; ph.vy = vy; ph.vz = vz; ph.px = s.x; ph.py = gy; ph.pz = s.z;
      const sh = Math.sin(s.heading), ch = Math.cos(s.heading);
      const aLeft = Math.max(-120, Math.min(120, ph.ax * ch - ph.az * sh));
      const aFwd = Math.max(-80, Math.min(80, ph.ax * sh + ph.az * ch));
      // havadayken serbest düşüş ivmesi bacaklara yük değildir (yalnızca kalkış/iniş darbesi)
      const flying = airH > 0.12 && !(s.trick != null && s.trick >= 0);
      st.air = (st.air || 0) + ((airH > 0.12 ? 1 : 0) - (st.air || 0)) * Math.min(1, dt * 9);
      const aUp = flying ? 0 : Math.max(-150, Math.min(150, ph.ay));
      const speed = s.speed || 0;

      const inTrick = s.trick != null && s.trick >= 0;
      const tuckT = s.crash ? 0.2 : inTrick ? 1.15 : s.boost ? 1 : s.drift ? 0.8 : Math.min(0.8, 0.3 + speed / 80);
      // zıplama: dizler göğse çekilir (kısa toplanma), iniş yaklaşınca bacaklar uzanıp karşılar
      const airTuck = flying ? (airH > 0.45 ? 1.05 : 0.75) : tuckT;
      st.tuck += ((flying ? airTuck : tuckT) - st.tuck) * Math.min(1, dt * (flying ? 10 : 7));
      // viraj yatışı: merkezcil ivmeye göre (gerçek denge açısı), yay ile hafif gecikmeli
      // düz giderken de canlı: kenardan kenara hafif ağırlık aktarma (mikro dönüşler)
      const cruising = !s.drift && !s.boost && !s.crash && speed > 25;
      const rock = 0; // sporcu: düz giderken gövde sakin, yalpalama yok
      const leanT = Math.max(-0.75, Math.min(0.75, Math.atan2(-aLeft, 60))) + (s.drift ? s.drift * 0.15 : 0) + rock;
      const wobF = s.wobble ? rnd() * 60 : 0;
      const lean = stepSpring(ph.lean, leanT, wobF, 60, 0.55, dt);
      st.twist += ((s.drift ? -s.drift * 0.35 : 0) - st.twist) * k;
      // tümsek emme: zemin yukarı ivmelenince dizler bükülür, sonra yaylanır; hızla kar titreşimi
      // kar titreşimi: rastgele kare-kare değil, yumuşak gürültü (ekranda titreme yapmasın)
      const sn = (f, p) => Math.sin(time * f + st.seed * p) ;
      const chatter = (sn(23, 1) * 0.6 + sn(37, 3) * 0.4) * speed * 0.012 * (s.drift ? 2.5 : 1);
      const comp = stepSpring(ph.comp, 0, aUp * 0.9 + chatter * 9, 110, 0.42, dt);
      dyn.comp = Math.max(-0.12, Math.min(0.55, comp * 0.02));
      if (st.air > 0.02) dyn.comp += st.air * 0.18; // havada toplanmış duruş
      // ileri-geri: fren/çarpmada gövde ataletle öne, hızlanınca geriye salınır
      dyn.pitch = Math.max(-0.35, Math.min(0.5, stepSpring(ph.pitch, 0, -aFwd * 0.04 + (s.crash ? 4 : 0), 45, 0.5, dt)));
      // kollar: denge için dış kol açılır, ivmeye karşı sarkaç gibi salınır, titreşimle oynar
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? 1 : -1;               // 0 sol (+X), 1 sağ
        const outside = Math.max(0, side * lean);    // sağa yatınca sol kol dışta
        const A = ph.arms[i];
        const ph2 = i * 1.7;
        // sporcu kolları: eller önde ve sakin; yalnızca ivmeye karşı hafif atalet ve dış kolda denge açılması
        dyn.armOut[i] = stepSpring(A.out, outside * 0.28, aLeft * side * 0.12, 40, 0.7, dt);
        dyn.armUp[i] = stepSpring(A.up, outside * 0.18, -aUp * 0.06, 45, 0.7, dt);
        dyn.armFw[i] = stepSpring(A.fw, 0, -aFwd * 0.12, 35, 0.7, dt);
        void ph2;
        dyn.armOut[i] = Math.max(-0.3, Math.min(0.9, dyn.armOut[i]));
        dyn.armUp[i] = Math.max(-0.4, Math.min(0.8, dyn.armUp[i]));
        dyn.armFw[i] = Math.max(-0.5, Math.min(0.5, dyn.armFw[i]));
        if (st.air > 0.02) { // denge için kollar öne ve hafif yana açılır
          dyn.armOut[i] += (0.4 - dyn.armOut[i]) * st.air;
          dyn.armUp[i] += (0.25 - dyn.armUp[i]) * st.air;
          dyn.armFw[i] += (0.35 - dyn.armFw[i]) * st.air;
        }
      }
      // paten adımı: yavaşken ve hızlanırken V şeklinde iterek hız alır, batonlarla birlikte
      const skateT = !s.drift && !s.crash && !s.boost && airH < 0.12 && speed > 0.5 && speed < 15 ? Math.min(1, 1.3 - speed / 15) : 0; // paten adımı yalnız kalkışta ve çok yavaşken
      st.skate += (skateT - st.skate) * Math.min(1, dt * (airH > 0.12 ? 14 : 4));
      st.sph += dt * Math.PI * 2 * (1.3 + speed / 40);
      dyn.skate = st.skate; dyn.sph = st.sph;
      dyn.sway = 0;
      // kenar değişimi: yatış yön değiştirirken dizler esneyip yükü boşaltır (gerçek ritim, sahte salınım değil)
      const lv = (lean - (st.leanPrev ?? lean)) / dt; st.leanPrev = lean;
      st.xfer = (st.xfer || 0) + (Math.min(0.2, Math.abs(lv) * 0.07) - (st.xfer || 0)) * Math.min(1, dt * 8);
      dyn.comp += st.xfer;
      const pushT = st.skate > 0.05 ? Math.sin(st.sph * 2 + Math.PI / 2) * 0.65 * st.skate : 0;
      st.push += (pushT - st.push) * Math.min(1, dt * 12);
      // düzlükte hızlıyken yarışçı gibi yarım yumurta duruşu; nitroda ve taklada tam
      const straight = 1 - Math.min(1, Math.max(0, (Math.abs(lean) - 0.12) / 0.25));
      const fastF = Math.min(1, Math.max(0, (speed - 30) / 18));
      const eggT = s.boost || inTrick ? 1 : (!s.drift && !s.crash && airH < 0.12 && st.skate < 0.1 ? straight * fastF * 0.7 : 0);
      st.egg += (eggT - st.egg) * Math.min(1, dt * (eggT > st.egg ? 3.5 : 5));
      // baton: virajda iç batonu dik; düz giderken ritimle sırayla hafifçe kara vur
      // baton dikme: yeni virajın başında iç baton kısa bir vuruşla öne dikilir, sonra bırakılır
      const turnSide = Math.abs(lean) > 0.2 ? Math.sign(lean) : 0;
      if (turnSide && turnSide !== st.lastTurn && !s.drift && !s.boost && speed > 10 && st.egg < 0.4) { st.plantImp = 1; st.plantSide = turnSide; }
      if (turnSide) st.lastTurn = turnSide;
      st.plantImp = (st.plantImp || 0) * Math.exp(-dt * 4.5);
      const plantT = (st.plantSide || 0) * Math.min(1, st.plantImp * 1.6);
      st.plant += (plantT - st.plant) * Math.min(1, dt * 14);
      st.lean = lean;
      setPose(st.tuck, lean, st.twist, st.push, st.plant, st.egg, dyn);
      // düşme: tüm vücut yana yatar
      st.fall += ((s.crash ? 1.25 : 0) - st.fall) * Math.min(1, dt * 8);
      model.rotation.z = lean * 0.7 + st.fall;
      model.position.y = -st.fall * 0.25;
      place(dt);
    },
  };
}
