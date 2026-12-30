// Gerçekçi görseller: Poly Haven'dan (CC0) fotoğraf dokuları, 360° gökyüzü,
// taranmış kaya modeli ve gerçek ladin modelinden hazırlanmış ağaç görselleri.
import * as THREE from 'three';
import { buildFir, buildDeadTree, firMaterials, firWind } from './fir.js';
import { noiseTex } from './vista.js';
import { buildLadin } from './agac.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadTakim } from './takim.js';
import { acik } from './features.js';
import { parcaYukle, tasGeo } from './parca.js';

import { dosya } from './dosya.js';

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
// Uygulamayı elle kapatmak çökme sayılmaz (kapatılırken sayfaya haber gelmeyebilir): çökmede sayfa kendiliğinden
// yeniden yüklenir, yani ya yükleme türü "reload" olur ya da son nabızdan hemen sonra açılır.
// Tek belirti yetmez: uygulamayı kapatıp hemen açmak da aynı görünür (güçlü telefonda tasarrufu boşuna açıyordu; tasarrufta
// yarış öncesi hazırlık atlandığı için oyun takılıyordu). Tasarruf ancak 10 dakika içinde ikinci belirtide açılır.
export let cokmeIzi = false; // önceki oturum beklenmedik bitti (adsız kayda yazılır)
const BOOT = 'buzkayagi_boot', SAFE = 'buzkayagi_lowmem', NABIZ = 'buzkayagi_nabiz', OLCUT = 'buzkayagi_lowmem_olcut', SUPHE = 'buzkayagi_cokme_suphe';
try {
  // eski ölçütler elle kapatmayı (2'den önce) ya da kapatıp hemen açmayı (3'ten önce) çökme sayıyordu: öyle açılmış tasarruf bir kez kaldırılır
  if (localStorage.getItem(OLCUT) !== '3') { localStorage.setItem(OLCUT, '3'); localStorage.removeItem(SAFE); localStorage.removeItem(SUPHE); if (localStorage.getItem(AUTO) === '{"lv":0}') localStorage.removeItem(AUTO); }
  const gezinme = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  const cokme = (gezinme && gezinme.type === 'reload') || Date.now() - (+localStorage.getItem(NABIZ) || 0) < 3000;
  const nabiz = () => { if (document.visibilityState === 'visible') localStorage.setItem(NABIZ, Date.now()); };
  setInterval(nabiz, 1000);
  if (localStorage.getItem(BOOT) === '1' && cokme) {
    cokmeIzi = true;
    const simdi = Date.now(), onceki = +localStorage.getItem(SUPHE) || 0;
    localStorage.setItem(SUPHE, simdi);
    if (simdi - onceki < 600000) {
      // tasarruf açıkken yine çöktüyse otomatik ayar en düşüğe iner
      if (localStorage.getItem(SAFE) === '1') localStorage.setItem(AUTO, JSON.stringify({ lv: 0 }));
      localStorage.setItem(SAFE, '1');
    }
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
  kartal: 'kartalkaya',
  orman: 'sarikamis',
  zirve: 'kiara_8_sunset',
  yilan: 'gece',
  buzul: 'erciyes',
  park: 'karparki',
  kanyon: 'kiara_8_sunset',
  firtina: 'tipi',
};

// ağaç görsellerinin ölçüleri (3 ağaç x 2 açı, her biri 512x1024)
// ladin fidanı (fir_sapling_medium) görüntüleri: kare yüksekliği ve alt kenar
const LADIN = gfxQuality() !== 'low' && acik('duvar'); // yeni dallı ağaçlar (agac.js)
const TREE_FRAME = LADIN ? [10.35, 10.35, 10.35] : [9.4, 8.5, 7.7]; // karttaki görünümler oyunun kendi 3D ladinlerinden pişirilir (tools/agac_kart.py)
const TREE_BOTTOM = LADIN ? [-0.2, -0.2, -0.2] : [-0.13, -0.12, -0.11];
export const TREE_KAT = TREE_FRAME.map((h) => 10.7 / h); // 3D ağaçla aynı boya getiren kat

export class Assets {
  constructor(renderer) {
    this.renderer = renderer;
    this.tex = new THREE.TextureLoader();
    this.skyCache = new Map();
    this.ready = false;
    this.promise = this._loadAll();
  }

  // inen dosyaların oranı (yükleme çubuğu)
  oran() { return this.say ? this.say.bitti / this.say.top : 0; }
  _say(p) { const s = this.say ||= { top: 0, bitti: 0 }; s.top++; const f = () => { s.bitti++; }; p.then(f, f); return p; }

  _t(name, srgb, repeat = true) {
    return this._say(new Promise((res) => {
      this.tex.load(dosya(name), (t) => {
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        res(t);
      }, undefined, () => res(null));
    }));
  }

  async _loadAll() {
    const glb = (name) => this._say(new Promise((res) => new GLTFLoader().load(dosya(name), (g) => res(g), undefined, () => res(null))));
    // yapı kitinin dokuları da şimdiden insin (Düşük'te kullanılmaz); kit.js bunları alır
    if (gfxQuality() !== 'low') this.kitTex = Object.fromEntries([['wood_diff.jpg', true], ['wood_nor.jpg', false], ['stone_diff.jpg', true], ['stone_nor.jpg', false]].map(([n, s]) => [n, this._t(n, s)]));
    const taslar = gfxQuality() !== 'low' && acik('duvar') ? parcaYukle(this, 'taslar') : null;
    // parçalı kayakçı; ağ hatasında bir kez daha denenir
    const takim = this.takimSoz = this._say(loadTakim(this.renderer, lowMem()).catch(() => new Promise((r) => setTimeout(r, 900)).then(() => loadTakim(this.renderer, lowMem()))).catch(() => null));
    const [snowDiff, snowNor, snowRough, rockDiff, rockNor, trees, info, rock, firBranch, firBark, rockSet, cliffDiff, cliffNor, karTozu, pistIz] = await Promise.all([
      this._t('snow_diff.jpg', true), this._t('snow_nor.jpg', false), this._t('snow_rough.jpg', false),
      this._t('rock_diff.jpg', true), this._t('rock_nor.jpg', false),
      this._t(LADIN ? 'agaclar.webp' : 'trees.webp', true, false),
      fetch(dosya('sky_info.json')).then((r) => r.json()).catch(() => ({})),
      glb('rock_07.glb'),
      this._t((this.ladin = LADIN) ? 'dallar.webp' : 'fir_branch.webp', true, false), this._t('fir_bark.jpg', true),
      glb('rocks.glb'),
      this._t('cliff_diff.jpg', true), this._t('cliff_nor.jpg', false), this._t('kar_tozu.webp', false, false),
      gfxQuality() !== 'low' ? this._t('pist_iz.jpg', false) : null,
    ]);
    this.takim = await takim;
    const T = await taslar; if (taslar) parcaYukle(this, 'evler'); /* bütün haritalarda var: önden iner, yarışı bekletmez */ if (T) this.taslar = { T, geo: tasGeo(T, ['tas0', 'tas1', 'tas2', 'yassi', 'buz0', 'buz1']) };
    Object.assign(this, { snowDiff, snowNor, snowRough, rockDiff, rockNor, trees, skyInfo: info, cliffDiff, cliffNor, karTozu, pistIz });
    if (karTozu) karTozu.flipY = false;
    if (lowMem()) for (const t of [cliffDiff, cliffNor]) shrinkTex(t, 512); // az bellekli telefonda 11 MB yerine ~3 MB
    // Yön süzmesi (eğik yüzeyde okuma başına ek örnek) ekran kartında en pahalı doku ayarı: telefonda hepsi kapatılınca karede ~1 ms kazanılmıştı.
    // Zemin ekranın yarısı ve hep eğik: kar renginde 2, kabartısında 4 (tırmık izleri buradan), pürüzünde 1 yeter; taş ve ahşapta 4.
    // 8'e göre fark 1,4 milyon pikselde 100-170 piksel. Ağaç dokuları 8'de kalır (saydam kenarlarda fark görünür).
    const yon = (t, a) => { if (t) t.anisotropy = Math.min(a, t.anisotropy); };
    yon(snowDiff, 2); yon(snowNor, 4); yon(snowRough, 1); yon(rockDiff, 4); yon(rockNor, 4); yon(pistIz, 4);
    if (this.kitTex) for (const k in this.kitTex) Promise.resolve(this.kitTex[k]).then((t) => yon(t, 4));
    if (cliffNor) cliffNor.anisotropy = 2;
    if (cliffDiff) cliffDiff.anisotropy = gfxQuality() === 'high' ? 8 : 2; // yandan bakılan yakın yüz bulanık kalmasın (yalnız kaya pikselinde okunur)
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
    // uzakta doku küçülürken dallar incelip kumlu görünmesin: alfa, küçülme oranınca güçlenir
    if (this.treeMat) this.treeMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 dx = dFdx(vMapUv) * vec2(3072.0, 1024.0), dy = dFdy(vMapUv) * vec2(3072.0, 1024.0);
          diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))) * 0.25; }`); };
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
      this.fir = firMaterials(firBranch, firBark, false, this.ladin);
      this.buildFirs();
    }
    this.ready = true;
    return this;
  }

  buildFirs() {
    const q = gfxQuality(), hi = q === 'high';
    if (this.ladin) { // yeni dallı ağaçlar; Orta'da dal sayısı az
      const k = hi ? 1 : q === 'low' ? 0.6 : 0.75; this.firGeos = [0, 1, 2].map((i) => buildLadin(i + 1, 10, 'fir', k));
      this.treeKinds = hi ? { pine: [6, 7].map((i) => buildLadin(i, 10, 'pine', k)), young: [8, 9].map((i) => buildLadin(i, 10, 'young', k)), dead: [1, 2].map((i) => buildDeadTree(i, 10)) } : null;
    } else { this.firGeos = [0, 1, 2].map((i) => buildFir(i + 1, 10, q === 'low' ? 0.75 : 1, 'fir', hi ? 0.3 : 0));
    // Yüksek: başka türler
    this.treeKinds = hi ? {
      pine: [6, 7].map((i) => buildFir(i, 10, 1, 'pine', 0.3)),
      young: [8, 9].map((i) => buildFir(i, 10, 1, 'young', 0.3)),
      dead: [1, 2].map((i) => buildDeadTree(i, 10)),
    } : null; }
    const f = this.fir.foliage, on = 'FIR_SWAY' in f.defines;
    if (hi !== on) { if (hi) f.defines.FIR_SWAY = ''; else delete f.defines.FIR_SWAY; f.needsUpdate = true; }
    this.deadMat ||= addSnowCap(new THREE.MeshStandardMaterial({ map: this.fir.trunk.map, color: 0x9a948c, roughness: 0.95, metalness: 0 }), 0.7);
  }

  // gökyüzü çözünürlüğü değişince eski boydaki fotoğraflar bellekten atılır
  dropOldSkies() {
    const tail = this._skyRes();
    for (const [key, p] of this.skyCache) if (!key.endsWith(tail)) { this.skyCache.delete(key); p.then((t) => t && t.dispose()); }
  }
  _skyRes() { return gfxQuality() !== 'high' || lowMem() ? '_2k' : '_4k'; }

  // çevre ışığının hesaplandığı küçük, renklenmemiş gökyüzü (tools/gok_renk.py); olmayan haritada null
  gokIsik(id) {
    if (!((this.skyInfo || {})[id] || {}).isik) return null;
    return new Promise((res) => this.tex.load(dosya(`sky_${id}_isik.jpg`), (t) => { t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; res(t); }, undefined, () => res(null)));
  }

  // uzak dağların manzarası (tools/cevre/pano.py): kendi haritasıyla birlikte atılır, bellekte tek manzara durur
  ufuk(id) {
    const o = this._ufukOn; if (o && o.id === id) { this._ufukOn = null; return o.p; }
    return new Promise((res) => this.tex.load(dosya(`ufuk_${id}.webp`), (t) => { t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; res(t); }, undefined, () => res(null)));
  }

  // haritaya özgü dosyalar ortak dosyalarla aynı anda insin (sırayla inince ana ekran gecikiyordu)
  onIndir(id, gok, takimlar) {
    if (gok) this.sky(gok);
    if (takimlar && (!this._ufukOn || this._ufukOn.id !== id)) { this._ufukOn = null; const p = this.ufuk(id); this._ufukOn = { id, p }; }
    for (const ad of takimlar || []) parcaYukle(this, ad);
  }

  // gökyüzü fotoğrafı (harita başına, ihtiyaç olunca yüklenir)
  sky(id) {
    const res2 = this._skyRes();
    const key = id + res2;
    if (!this.skyCache.has(key)) {
      this.skyCache.set(key, new Promise((res) => {
        this.tex.load(dosya(`sky_${id}${res2 === '_2k' ? '_2k' : ''}.jpg`), (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.mapping = THREE.EquirectangularReflectionMapping;
          t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; // yalnız bir kez küpe çevrilir (world._gokKup)
          res(t);
        }, undefined, () => res(null));
      }));
    }
    return this.skyCache.get(key);
  }
}

// Ağaç: çapraz iki dikey yüz (ön ve arka ayrı, normaller yukarı bakar ki her yönden eşit aydınlansın)
function treeGeometry(ti) {
  const H = TREE_FRAME[ti], W = H * 0.64, y0 = TREE_BOTTOM[ti];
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
export function addSnowCap(mat, amount = 1, sat = 1, useAttr = false, duzKar = false) { // duzKar: karla örtülü yerde kaya kabartması görünmez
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
        float capX = smoothstep(th, th + 0.12, ny + rough * 0.5);${duzKar ? ' karX = capX;' : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${duzKar ? '0.8, 0.84, 0.9' : '0.92, 0.95, 1.0'}), capX);
      }`);
    if (duzKar) sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'float karX = 0.0;\nvoid main() {').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, karX * 0.85));');
  };
  // aynı kaynak kodlu onBeforeCompile'lar program önbelleğini paylaşmasın (miktar farklı)
  mat.customProgramCacheKey = () => `snowcap${amount}_${sat}_${useAttr}`;
  return mat;
}

// Arazi: fotoğraf kar dokusu + eğimli yerlerde kaya + uzak tekrarı kıran ton farkı + güneşte kar pırıltısı
export function terrainMaterial(a, sunDir, half = 20, q = 'low', opt = {}) {
  const hi = q !== 'low' && !!a.cliffDiff, iz = hi && !!a.pistIz && !!opt.iz;
  const mat = new THREE.MeshStandardMaterial({
    map: a.snowDiff, normalMap: a.snowNor, roughnessMap: a.snowRough,
    normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, metalness: 0, vertexColors: true,
  });
  // Orta: uçurum dokusu tek yönden; Yüksek: üç yönden (dik yüzde uzamaz) + kaya kabartması
  if (hi) mat.defines = q === 'high' ? { TERRAIN_HI: '', TERRAIN_TRI: '' } : { TERRAIN_HI: '' };
  // büyük ölçekli güneş/gölge (aSun, harita açılırken hesaplanır) ve yavaşça geçen bulut gölgeleri
  if (hi && opt.sun) { mat.defines.TERRAIN_SUN = ''; if (opt.cloud) mat.defines.TERRAIN_CLOUD = ''; }
  if (hi && opt.far) mat.defines.TERRAIN_FAR = '';
  if (iz) mat.defines.TERRAIN_IZ = '';
  mat.customProgramCacheKey = () => 'terrain' + q + (iz ? 'z' : '') + (opt.far ? 'u' : '') + (opt.sun ? 's' : '') + (opt.cloud ? 'b' : '');
  mat.onBeforeCompile = (sh) => {
    if (iz) sh.uniforms.izMap = { value: a.pistIz };
    sh.uniforms.rockMap = { value: a.rockDiff };
    sh.uniforms.rockNor = { value: a.rockNor };
    sh.uniforms.cliffMap = { value: a.cliffDiff || a.rockDiff };
    sh.uniforms.cliffNor = { value: a.cliffNor || a.rockNor };
    sh.uniforms.sunDirX = { value: sunDir };
    sh.uniforms.uHalf = { value: half }; sh.uniforms.uKaya = { value: new THREE.Vector3(...(opt.kaya || [1, 1, 1])) };
    if (hi && opt.sun) {
      sh.uniforms.uNoiseB = { value: noiseTex() }; sh.uniforms.uWindB = firWind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSun; varying float vSun; uniform sampler2D uNoiseB; uniform float uWindB;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vSun = aSun;
        #ifdef TERRAIN_CLOUD
          vSun *= 1.0 - 0.34 * smoothstep(0.5, 0.72, textureLod(uNoiseB, position.xz * 0.0017 + vec2(uWindB * 0.0042, uWindB * 0.0028), 0.0).r); // köşede: pikselde ek yük yok
        #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSun;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= vSun; reflectedLight.directSpecular *= vSun;`);
    }
    addWorldVaryings(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float rockW;\nattribute float plat;\nvarying float vRockX;\nvarying float vLat;\n#ifdef TERRAIN_HI\nvarying vec4 vNz;\nattribute vec4 nz;\n#endif\n#ifdef TERRAIN_IZ\nattribute vec2 yol; attribute vec4 asin; varying vec2 vYol; varying vec4 vAsin;\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vRockX = rockW;
vLat = plat;
#ifdef TERRAIN_HI
  #ifdef TERRAIN_IZ
    vYol = yol; vAsin = asin;
  #endif
  vNz = nz; // yavaş değişen gürültüler harita kurulurken bir kez hesaplanır (world.js)
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D rockMap;\nuniform sampler2D rockNor;\nuniform sampler2D cliffMap;\nuniform sampler2D cliffNor;\nuniform vec3 sunDirX;\n#ifdef TERRAIN_HI\nvarying vec4 vNz;\n#endif\nuniform float uHalf;\nuniform vec3 uKaya;\nvarying float vRockX;\nvarying float vLat;\n#ifdef TERRAIN_IZ\nuniform sampler2D izMap; varying vec2 vYol; varying vec4 vAsin;\n#endif')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float pistW = 1.0 - smoothstep(uHalf - 0.6, uHalf + 1.5, vLat), ribW = 1.0;
        #ifdef TERRAIN_HI
          float macroX = 0.93 + (vNz.y - 0.5) * 0.22; // aynı ton farkı, iki doku okuması daha az
        #else
          float macroX = texture2D(map, vMapUv * 0.043).g * 0.6 + texture2D(map, vMapUv * 0.17 + 0.37).g * 0.4;
        #endif
        diffuseColor.rgb *= mix(0.86, 1.07, macroX);
        float rockF = vRockX;
        #ifdef TERRAIN_HI
          // yamaçlar: alp kayası (katmanlı uçurum dokusu) yalnız dik yerlerde; yatık yamaç karla örtülü,
          // kayanın çıkıntılarında kar tutunur. Doku iki ölçekte ve kıvrılarak örnek alınır (tekrar deseni görünmez).
          vec3 nW = normalize(vWNrmX);
          const float TSC = 1.0 / 23.0;
          // kıvrım, konumun kendisinden yavaş değişmeli; yoksa doku yer yer uzayıp bulanıklaşır
          vec3 wp = vWPosX + vec3(vNz.x * 9.0, (vNz.z - 0.5) * 6.0 + vNz.y * 2.0, vNz.y * 3.0);
          vec3 wdx = dFdx(wp) * TSC, wdy = dFdy(wp) * TSC;
          vec3 an = abs(nW);
          bool axY = an.y > max(an.x, an.z), axX = an.x > an.z;
          vec2 ruv = (axY ? wp.xz : axX ? wp.zy : wp.xy) * TSC;
          vec2 rdx = axY ? wdx.xz : axX ? wdx.zy : wdx.xy, rdy = axY ? wdy.xz : axX ? wdy.zy : wdy.xy;
          float offR = smoothstep(uHalf + 6.0, uHalf + 14.0, vLat);
          // kaya yalnız dik yüzde (~45° üstü); kuloarlarda, açık renkli çıkıntılarda ve yatık yerlerde kar tutunur
          float expo = (0.74 - nW.y) * 3.2 + (vNz.x - 0.5) * 1.6 + (vNz.y - 0.5) * 0.4 + vRockX * 0.25 + 0.53 - smoothstep(0.5, 0.78, vNz.w) * 1.1;
          vec3 rockC = vec3(0.0);
          // en iyi durumda bile kaya çıkmayacak pikselde (pist, karlı yamaç) doku hiç okunmaz
          if (offR > 0.0 && expo > 0.38) {
            #ifdef TERRAIN_FAR
              // uzakta aynı doku çok daha büyük ölçekte: yatay katmanlar şerit şerit tekrar etmez
              float dF = length(cameraPosition - vWPosX), kF = smoothstep(90.0, 135.0, dF);
              if (kF < 1.0) rockC = textureGrad(cliffMap, ruv, rdx, rdy).rgb;
              if (kF > 0.0) { vec2 fu = ruv * 0.21 + (vNz.xz - 0.5) * 0.05; vec3 fr = textureGrad(cliffMap, fu, rdx * 0.21, rdy * 0.21).rgb; rockC = mix(rockC, fr * (0.75 + 0.6 * vNz.y), kF); }
            #else
              rockC = textureGrad(cliffMap, ruv, rdx, rdy).rgb;
            #endif
            #ifdef TERRAIN_TRI
              // ikinci yüz yalnız iki yön birbirine yakınken karışır (köşede dikiş görünmez)
              vec2 h2 = axY ? (axX ? wp.zy : wp.xy) : (axX ? wp.xy : wp.zy);
              vec2 h2x = axY ? (axX ? wdx.zy : wdx.xy) : (axX ? wdx.xy : wdx.zy), h2y = axY ? (axX ? wdy.zy : wdy.xy) : (axX ? wdy.xy : wdy.zy);
              float m1 = max(an.y, max(an.x, an.z)), m2 = axY ? max(an.x, an.z) : min(an.x, an.z);
              float k2 = smoothstep(0.75, 1.0, m2 / m1) * 0.5;
              if (k2 > 0.0) rockC = mix(rockC, textureGrad(cliffMap, h2 * TSC, h2x, h2y).rgb, k2);
              // yakın kayada ikinci, ince ölçek: piste yakın yüzler bulanık kalmasın
              float dR = length(cameraPosition - vWPosX);
              if (dR < 70.0) rockC = mix(rockC, rockC * (0.45 + 1.5 * textureGrad(cliffMap, ruv * 5.3 + 0.37, rdx * 5.3, rdy * 5.3).g), smoothstep(70.0, 25.0, dR) * 0.8);
            #endif
            rockC *= mix(0.8, 1.12, vNz.x);
            expo -= dot(rockC, vec3(0.3, 0.55, 0.15)) * 1.4;
            rockF = smoothstep(0.38, 0.55, expo) * offR;
          } else rockF = 0.0;
        #else
          vec3 rockC = texture2D(rockMap, vMapUv * 0.45).rgb;
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, rockC * uKaya * 1.05, rockF);
        #ifdef TERRAIN_IZ
          // kayılmış kar (tools/pist_iz.py): küçük izler ve aynı dokunun üç kat irisinden gelen dalgalı oluklar. vAsin: x çok kayılan yer, y kazınmış buz, z savrulup yığılan kar
          vec2 izE = vec2(0.0); float izK = 0.0, buz = 0.0;
          if (pistW > 0.0) {
            vec2 iu = vec2(vYol.x / 8.0, vYol.y / 32.0);
            vec3 i1 = texture2D(izMap, iu).xyz - vec3(0.5, 0.5, 0.62), i2 = texture2D(izMap, iu * vec2(0.17, 0.22) + 0.21).xyz - vec3(0.5, 0.5, 0.62);
            float k1 = pistW * (0.06 + 0.9 * vAsin.x + 0.35 * vAsin.z), k2 = pistW * (0.25 + 0.6 * vAsin.x + 0.3 * vAsin.z);
            izE = i1.xy * vec2(1.55, 1.35) * k1 + i2.xy * vec2(2.1, 1.8) * k2; izE /= 1.0 + 1.1 * length(izE); izK = clamp(i1.z * 1.1 * k1 + i2.z * 0.9 * k2, -0.5, 0.35);
            buz = pistW * vAsin.y * smoothstep(0.12, -0.2, i2.z + i1.z * 0.5); ribW = 1.0 - smoothstep(0.15, 0.6, vAsin.x + i2.z * 0.8) * 0.92;
            diffuseColor.rgb = mix(diffuseColor.rgb, vColor * vec3(0.83, 0.85, 0.87), pistW * 0.85); // fotoğraftaki koyu çatlaklar pistte kir gibi duruyordu
            diffuseColor.rgb *= 1.0 + izK * vec3(0.66, 0.46, 0.24); // çukur maviye döner, sırt açılır
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.66, 0.8), buz * 0.6);
          }
        #endif
        // ratrak izi: pistte boylamasına ince oluklar (kadife) ve 4 m'lik geçiş bantları
        {
          float onP = 1.0 - smoothstep(uHalf - 0.6, uHalf + 1.5, vLat);
          float w = fwidth(vLat * 5.0);
          float rib = 0.5 + 0.5 * cos(vLat * 6.2832 * 5.0);
          rib = mix(rib, 0.5, clamp(w * 1.5, 0.0, 1.0));
          float band = step(0.5, fract(vLat / 4.2));
          diffuseColor.rgb *= 1.0 - onP * ribW * (0.07 * rib + 0.025 * band);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.9, rockF);
        #ifdef TERRAIN_IZ
          roughnessFactor = mix(roughnessFactor, 0.36, buz * 0.8);
        #endif`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
        #ifdef TERRAIN_HI
          vec3 rockN = vec3(0.0, 0.0, 1.0);
          if (rockF > 0.0) { rockN = textureGrad(cliffNor, ruv, rdx, rdy).xyz * 2.0 - 1.0; rockN.xy *= 1.8; }
        #else
          vec3 rockN = texture2D(rockNor, vNormalMapUv * 0.45).xyz * 2.0 - 1.0;
        #endif
        mapN = normalize(mix(mapN, rockN, rockF));
        mapN.xy *= normalScale;
        #ifdef TERRAIN_IZ
          mapN.xy *= 1.0 - 0.65 * pistW;
        #endif
        normal = normalize(tbn * mapN);
        #ifdef TERRAIN_HI
        {
          // pist yüzeyi: yakında ince taneli kar kabartması ve ışıkla belirginleşen ratrak kadifesi (enine oluklar)
          float onP2 = 1.0 - smoothstep(uHalf - 0.6, uHalf + 1.5, vLat);
          float dC = length(vViewPosition);
          vec2 fdx = dFdx(vNormalMapUv) * 4.3, fdy = dFdy(vNormalMapUv) * 4.3;
          if (onP2 > 0.0 && dC < 45.0) {
            if (dC < 16.0) {
              vec3 fineN = textureGrad(normalMap, vNormalMapUv * 4.3 + 0.17, fdx, fdy).xyz * 2.0 - 1.0;
              normal = normalize(normal + tbn * vec3(fineN.xy * 0.55, 0.0) * smoothstep(16.0, 3.0, dC));
            }
            vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
            vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
            float det = dot(dpx, r1);
            vec3 gL = dFdx(vLat) * r1 + dFdy(vLat) * r2;
            gL *= sign(det);
            float gl = length(gL);
            if (gl > 1e-6) {
              gL /= gl;
              float fade = 1.0 - clamp(fwidth(vLat * 5.0) * 2.6, 0.0, 1.0);
              float fb = fract(vLat / 4.2), seam = 1.0 - smoothstep(0.0, 0.05, min(fb, 1.0 - fb));
              onP2 *= smoothstep(45.0, 32.0, dC);
              float slope = sin(vLat * 6.2832 * 5.0) * 0.32 * fade + (fb < 0.5 ? 1.0 : -1.0) * seam * 0.25;
              normal = normalize(normal + gL * slope * onP2 * ribW);
            }
          }
          #ifdef TERRAIN_IZ
          if (pistW > 0.0) { // izlerin eğimi: gE pistin enine, gB iniş yönüne bakan birim yön
            vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), r1 = cross(dpy, normal), r2 = cross(normal, dpx); float sg = sign(dot(dpx, r1));
            vec3 gE = (dFdx(vYol.x) * r1 + dFdy(vYol.x) * r2) * sg, gB = (dFdx(vYol.y) * r1 + dFdy(vYol.y) * r2) * sg;
            normal = normalize(normal - gE * inversesqrt(max(dot(gE, gE), 1e-12)) * izE.x - gB * inversesqrt(max(dot(gB, gB), 1e-12)) * izE.y);
          }
          #endif
        }
        #endif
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
          if (distX < 18.0) {
            vec2 gX = vWPosX.xz * 24.0, cellX = floor(gX);
            float hX = fract(sin(dot(cellX, vec2(12.9898, 78.233))) * 43758.5453);
            if (hX > 0.972) {
              float ph = fract(hX * 31.7);
              float tw = smoothstep(0.7, 1.0, sin(dot(VX, vec3(31.0, 17.0, 23.0)) + ph * 6.2832) * 0.5 + 0.5);
              // hücrenin içinde küçük, yuvarlak ve kenarı yumuşak tek tane (kare görünmez)
              gl = tw * smoothstep(18.0, 5.0, distX) * smoothstep(0.34, 0.06, length(gX - cellX - 0.5));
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
