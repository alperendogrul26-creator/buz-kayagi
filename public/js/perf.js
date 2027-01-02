// Akıcılık: görüntüyü değiştirmeden yükü azaltan parçalar.
// 1) optimizeSteps: haritanın ekranda görünmeyen parçaları ekran kartına hiç gönderilmez.
// 2) warmUp: gölgelendirici, doku ve tamponlar perde kapalıyken hazırlanır; yarışta ilk kez görünen şey takılma yapmaz.
// 3) Post: son işlem tek ekran geçişinde birleşir (aynı hesap, daha az bellek trafiği).
import { iz } from './kayit.js';
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _v = new THREE.Vector3();

// ---------------- parça parça çizim ----------------
// Tek büyük ağı, köşe tamponlarını paylaşan parçalara böler; key(x, y, z) üçgenin hangi parçaya gireceğini söyler.
export function splitMesh(mesh, key) {
  const geo = mesh.geometry, P = geo.attributes.position, I = geo.index.array, cells = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const k = key((P.getX(a) + P.getX(b) + P.getX(c)) / 3, (P.getY(a) + P.getY(b) + P.getY(c)) / 3, (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3);
    let l = cells.get(k); if (!l) cells.set(k, l = []);
    l.push(a, b, c);
  }
  const box = new THREE.Box3();
  for (const list of cells.values()) {
    const part = new THREE.BufferGeometry();
    for (const n of Object.keys(geo.attributes)) part.setAttribute(n, geo.attributes[n]);
    part.setIndex(list);
    box.makeEmpty();
    for (const i of list) box.expandByPoint(_v.fromBufferAttribute(P, i));
    const s = part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    let r = 0; for (const i of list) r = Math.max(r, _v.fromBufferAttribute(P, i).distanceToSquared(s.center));
    s.radius = Math.sqrt(r) + 0.01;
    const m = new THREE.Mesh(part, mesh.material);
    m.name = mesh.name; m.renderOrder = mesh.renderOrder; m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow;
    m.position.copy(mesh.position); m.quaternion.copy(mesh.quaternion); m.scale.copy(mesh.scale);
    mesh.parent.add(m);
  }
  mesh.parent.remove(mesh);
}

// Küre, güneşin gölge kutusuna değebilir mi? (kutunun eksenine uzaklık; kutudan biraz geniş tutulur, hiçbir gölge eksilmez)
function sunNear(sun, s) {
  const t = sun.target.position, a = sun.position, dx = a.x - t.x, dy = a.y - t.y, dz = a.z - t.z, L = Math.hypot(dx, dy, dz) || 1;
  const x = s.center.x - t.x, y = s.center.y - t.y, z = s.center.z - t.z, k = (x * dx + y * dy + z * dz) / L;
  return Math.sqrt(Math.max(0, x * x + y * y + z * z - k * k)) < sun.shadow.camera.right * 1.415 + s.radius;
}

// Aynı ağ ve malzemeyi kullanan çok kopyalı parçaları tek çizimde toplar; yalnız görüş içindeki öbekler tampona yazılır.
// Ağaç kartlarında (8 üçgen, toplu ağ başına 1800 kopya) görüş her değiştiğinde tamponun tamamı ekran kartına yeniden
// yüklenirdi (118 KB'a kadar, hızlı gidişte birkaç karede bir). Onlarda her öbeğin tampondaki yeri artık
// sabittir ve hepsi çizilir: tampon bir kez yüklenir, görüş dışındaki kopya yalnız köşe hesabına girer (haritanın bütün ağaç
// kartları 43 bin üçgen). Gizlenen öbeğin (yakına gelince 3D ağaca dönen kartlar) yalnız kendi aralığı sıfırlanır (~2 KB).
export const yukleme = { hep: true };
class CullBatch {
  constructor(g, parts) {
    const p0 = parts[0], cap = parts.reduce((n, p) => n + p.count, 0), color = !!p0.instanceColor;
    this.cells = parts.map((src) => ({ src, on: 0, sphere: (src.computeBoundingSphere(), src.boundingSphere) }));
    const m = this.mesh = new THREE.InstancedMesh(p0.geometry, p0.material, cap);
    if (color) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.receiveShadow = p0.receiveShadow; m.name = p0.name; m.frustumCulled = false; m.count = 0; m.visible = false;
    m.userData.batch = this;
    // uzak hâl (addFarIndex): kameradan uzakR'den ötedeki hücreler aynı tamponların sade üçgen listesiyle, ikinci bir ağla çizilir
    const U = p0.geometry.userData; this.far = null; this.uzakR = U.uzak && U.uzakR || 0; // uzakR: birim ölçek başına metre
    if (this.uzakR) {
      const g0 = p0.geometry, g2 = new THREE.BufferGeometry(); for (const k in g0.attributes) g2.setAttribute(k, g0.attributes[k]); g2.setIndex(g0.index); g2.setDrawRange(...U.uzak);
      const f = this.far = new THREE.InstancedMesh(g2, p0.material, cap);
      if (color) f.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      f.instanceMatrix.setUsage(THREE.DynamicDrawUsage); f.receiveShadow = p0.receiveShadow; f.name = p0.name; f.frustumCulled = false; f.count = 0; f.visible = false; f.matrixAutoUpdate = false;
      g.add(f);
      // sade hâlin köşeleri en çok boyun 1/18'i kadar kayar; hücrenin en iri kopyasında bu ekranda ~1,5 pikseli geçmesin: eşik ölçekle büyür
      for (const c of this.cells) { const A = c.src.instanceMatrix.array; let s = 0; for (let i = 0; i < c.src.count; i++) for (const o of [0, 4, 8]) s = Math.max(s, Math.hypot(A[i * 16 + o], A[i * 16 + o + 1], A[i * 16 + o + 2])); c.R = Math.max(60, this.uzakR * s); }
    }
    this.hepOlur = cap >= 300 && !p0.castShadow && (p0.geometry.index ? p0.geometry.index.count : p0.geometry.attributes.position.count) / 3 <= 20; // yalnız ağaç kartları (8 üçgen)
    // gölge atanlar: tamponun başında gölge kutusuna girenler durur, gölge geçişi yalnız onları çizer
    this.n = this.nS = 0;
    if (m.castShadow = p0.castShadow) {
      m.customDepthMaterial = p0.customDepthMaterial;
      m.onBeforeShadow = () => { m.count = this.nS; };
      m.onBeforeRender = () => { m.count = this.n; };
    }
    for (const p of parts) g.remove(p);
    g.add(m);
  }
  update(fr, sun, goz) { // dönen: ekran kartına yüklenecek bayt
    const hep = this.hepOlur && yukleme.hep, m = this.mesh, M = m.instanceMatrix, C = m.instanceColor;
    const gecis = hep !== this.hepti; this.hepti = hep;
    if (hep) {
      let bayt = 0, off = 0;
      if (gecis) { M.clearUpdateRanges(); if (C) C.clearUpdateRanges(); }
      for (const c of this.cells) {
        const on = c.src.visible ? 1 : 0, k = c.src.count;
        if (gecis || on !== c.on) {
          c.on = on;
          if (on) M.array.set(c.src.instanceMatrix.array.subarray(0, k * 16), off * 16); else M.array.fill(0, off * 16, (off + k) * 16); // sıfır ölçek: görünmez
          if (gecis && C) C.array.set(c.src.instanceColor.array.subarray(0, k * 3), off * 3);
          if (!gecis) { M.addUpdateRange(off * 16, k * 16); bayt += k * 64; }
          M.needsUpdate = true;
        }
        off += k;
      }
      if (gecis) { bayt = off * (C ? 76 : 64); if (C) C.needsUpdate = true; m.count = this.n = this.nS = off; m.visible = off > 0; } // tamamı bir kez
      return bayt;
    }
    let changed = gecis;
    const cast = this.mesh.castShadow;
    const R = this.far && goz ? this.uzakR : 0;
    for (const c of this.cells) {
      let on = !c.src.visible ? 0 : cast && sunNear(sun, c.sphere) ? 2 : fr.intersectsSphere(c.sphere) ? 1 : 0;
      // 3: uzak hâl. Sınırda gidip gelmesin diye yakına dönüş 0,92 R'de
      if (on === 1 && R && c.sphere.center.distanceTo(goz) - c.sphere.radius > (c.on === 3 ? c.R * 0.92 : c.R)) on = 3;
      if (on !== c.on) { c.on = on; changed = true; }
    }
    if (!changed) return 0;
    let n = 0, bayt = 0;
    if (this.far) {
      const f = this.far, FM = f.instanceMatrix, FC = f.instanceColor; let k = 0;
      for (const c of this.cells) if (c.on === 3) { FM.array.set(c.src.instanceMatrix.array, k * 16); if (FC) FC.array.set(c.src.instanceColor.array, k * 3); k += c.src.count; }
      f.count = k; f.visible = k > 0; bayt = k * (FC ? 76 : 64);
      for (const [a, w] of [[FM, 16], [FC, 3]]) if (a && k) { a.clearUpdateRanges(); a.addUpdateRange(0, k * w); a.needsUpdate = true; }
    }
    for (const k of [2, 1]) {
      for (const c of this.cells) if (c.on === k) {
        M.array.set(c.src.instanceMatrix.array, n * 16);
        if (C) C.array.set(c.src.instanceColor.array, n * 3);
        n += c.src.count;
      }
      if (k === 2) this.nS = n;
    }
    m.count = this.n = n; m.visible = n > 0;
    for (const [a, k] of [[M, 16], [C, 3]]) if (a && n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; }
    return bayt + n * (C ? 76 : 64);
  }
}

// Rota boyunca sıralı kopyalar (altınlar): yalnız görüşteki sıra aralığı çizilir. Kopya numarasına bağlı
// dönüş bozulmasın diye aralığın başı gölgelendiriciye uBase ile verilir.
export class RangeBatch {
  constructor(im, uBase, r, step = 16) {
    Object.assign(this, { im, uBase, step, i0: -1, i1: -1, dirty: false, all: im.instanceMatrix.array.slice(), n: im.count });
    this.spheres = [];
    for (let i = 0; i < this.n; i += step) {
      const pts = []; for (let k = i; k < Math.min(this.n, i + step); k++) pts.push(new THREE.Vector3().fromArray(this.all, k * 16 + 12));
      const s = new THREE.Sphere().setFromPoints(pts); s.radius += r; this.spheres.push(s);
    }
    im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  hide(i) { this.all.fill(0, i * 16, i * 16 + 15); this.dirty = true; }
  update(fr, goz, gor = 330) { // gor: daha uzaktaki altın görünmeyecek kadar küçük
    let a = -1, b = -1;
    this.spheres.forEach((s, k) => { if ((!goz || s.center.distanceTo(goz) - s.radius < gor) && fr.intersectsSphere(s)) { if (a < 0) a = k; b = k; } });
    const i0 = a < 0 ? 0 : a * this.step, i1 = a < 0 ? 0 : Math.min(this.n, (b + 1) * this.step), im = this.im, M = im.instanceMatrix;
    im.visible = i1 > i0;
    if (!im.visible || (i0 === this.i0 && i1 === this.i1 && !this.dirty)) return;
    this.i0 = i0; this.i1 = i1; this.dirty = false;
    M.array.set(this.all.subarray(i0 * 16, i1 * 16)); im.count = i1 - i0; this.uBase.value = i0;
    M.clearUpdateRanges(); M.addUpdateRange(0, im.count * 16); M.needsUpdate = true;
  }
}

// Çok kopyalı ağı kopya kopya ayırır (az sayıda, çok üçgenli nesneler için)
function eachInstance(im) {
  const m = new THREE.Matrix4();
  return Array.from({ length: im.count }, (_, i) => {
    const p = new THREE.InstancedMesh(im.geometry, im.material, 1);
    im.getMatrixAt(i, m); p.setMatrixAt(0, m);
    p.receiveShadow = im.receiveShadow; p.name = im.name;
    return p;
  });
}

// Aynı malzemeli, yerinden oynamayan yapı parçaları (direk, ev, tribün) bölge bölge tek ağda birleşir: daha az çizim çağrısı
function mergeStatic(g) {
  const BH = 600; // 300 m hücreyle lift direkleri karede 30 çizimdi (dört malzeme x hücre); 600 ile 16, üçgen yalnız %15 fazla
  const groups = new Map();
  for (const m of g.children) {
    if (!m.isMesh || m.isInstancedMesh || !BIRLES.has(m.name) || Array.isArray(m.material) || m.material.transparent || m.children.length || !m.visible) continue;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    m.updateMatrix(); const c = _v.copy(m.geometry.boundingSphere.center).applyMatrix4(m.matrix);
    const k = [m.material.uuid, m.castShadow, m.receiveShadow, m.renderOrder, !!m.geometry.index, Object.keys(m.geometry.attributes).sort(), Math.floor(c.x / BH), Math.floor(c.z / BH)].join();
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(m);
  }
  for (const l of groups.values()) {
    if (l.length < 2) continue;
    const geos = l.map((m) => m.geometry.clone().applyMatrix4(m.matrix)), geo = mergeGeometries(geos);
    if (!geo) continue;
    const o = new THREE.Mesh(geo, l[0].material);
    o.name = l[0].name; o.castShadow = l[0].castShadow; o.receiveShadow = l[0].receiveShadow; o.renderOrder = l[0].renderOrder;
    o.matrixAutoUpdate = false;
    for (const m of l) { g.remove(m); m.geometry.dispose(); }
    g.add(o);
  }
}

// ---------------- eşya kutuları ----------------
// Her kutu beş ayrı çizimdi (halka, ışın, zemin diski, parıltı, simge): karede 80 çizim. Aynı ağı ve malzemeyi paylaşan parçalar
// tek çok kopyalı çizimde toplanır; yerleri her karede asıl parçaların dünya matrisinden alınır, asıl parçalar çizilmez.
// Saydam çizim sırası eskisine yakın kalsın diye toplu ağ en yakın görünen kopyanın yerine oturtulur (three.js sırayı ağın yerine
// göre kurar; en yakın kutu, önündeki ve arkasındaki öbür saydamlarla eskisi gibi sıralanır), kopyalar uzaktan yakına dizilir.
// Aynı kutunun parçaları eşit uzaklıkta kalınca sıra oluşturulma sırasıdır: disk, halka, simge, parıltı, ışın (eskisiyle aynı).
let KARE = null;
function spriteKopya(m) {
  const x = m.clone();
  x.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('vec4 mvPosition = modelViewMatrix[ 3 ];', 'vec4 mvPosition = modelViewMatrix * instanceMatrix[ 3 ];')
      .replace('vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );', 'vec2 scale = vec2( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ) );');
  };
  x.customProgramCacheKey = () => 'kutuSprite';
  return x;
}
const KUTU = { disc: 3, ring: 2.5, icon: 2.5, glow: 4.5, beam: 9 }; // görüş küresi yarıçapı
export class KutuBatch {
  constructor(g, kutular) { // kutular: [{ grp, ring, beam, disc, glow, icon }]
    this.sets = [];
    const groups = new Map();
    for (const k of kutular) for (const ad in KUTU) {
      const o = k[ad]; if (!o) continue;
      const key = ad + o.material.uuid;
      if (!groups.has(key)) groups.set(key, { ad, l: [] });
      groups.get(key).l.push({ o, kok: ad === 'disc' ? o : k.grp, d: 0 });
    }
    for (const { ad, l } of groups.values()) {
      const a = l[0].o, im = new THREE.InstancedMesh(a.isSprite ? (KARE ||= new THREE.PlaneGeometry(1, 1)) : a.geometry, a.isSprite ? spriteKopya(a.material) : a.material, l.length);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.name = 'gucKutusu'; im.frustumCulled = false; im.matrixAutoUpdate = false; im.renderOrder = a.renderOrder; im.count = 0;
      im.castShadow = false; im.receiveShadow = a.receiveShadow === true; if (a.isSprite) im.center = a.center;
      for (const e of l) e.o.layers.mask = 0;
      g.add(im); this.sets.push({ im, l, r: KUTU[ad], say: im.material.transparent, gor: [] });
    }
  }
  // sahnenin dünya konumları güncellendikten sonra çağrılır
  update(fr, goz, gizle = false) { // gizle: ana menüde güç kutusu çizilmez
    for (const s of this.sets) {
      const L = s.gor; L.length = 0; if (gizle) { s.im.count = 0; continue; }
      for (const e of s.l) {
        if (!e.kok.visible) continue;
        const m = e.o.matrixWorld.elements; _ks.center.set(m[12], m[13], m[14]); _ks.radius = s.r;
        if (!fr.intersectsSphere(_ks)) continue;
        e.d = _ks.center.distanceToSquared(goz); L.push(e);
      }
      s.im.count = L.length; if (!L.length) continue;
      if (s.say && L.length > 1) L.sort((a, b) => b.d - a.d);
      // ağın yeri = en yakın kopya; kopyalar ona göre yazılır (harita öbeği dönmez, ölçeklenmez: yalnız öteleme çıkarılır)
      const A = s.im.instanceMatrix, a = A.array, y = L[L.length - 1].o.matrixWorld.elements, x0 = y[12], y0 = y[13], z0 = y[14], w = s.im.matrixWorld.elements;
      w[12] = x0; w[13] = y0; w[14] = z0;
      for (let i = 0, k = 12; i < L.length; i++, k += 16) { a.set(L[i].o.matrixWorld.elements, k - 12); a[k] -= x0; a[k + 1] -= y0; a[k + 2] -= z0; }
      { A.clearUpdateRanges(); A.addUpdateRange(0, L.length * 16); A.needsUpdate = true; }
    }
  }
}
const _ks = new THREE.Sphere();

// ---------------- kayakçı takımları ----------------
// Kayak, bağlama ve batonlar her kayakçıda aynı biçimdedir: hepsi tek çok kopyalı çizimde toplanır, renk kopyaya yazılır.
// Hayalet olan ya da gizlenen kayakçının parçaları kendi ağıyla çizilmeye devam eder.
const matKey = (m) => {
  const out = [m.type];
  for (const k of Object.keys(m).sort()) {
    const v = m[k];
    if (k === 'uuid' || k === 'color' || k === 'name' || k === 'version' || k === 'userData' || k[0] === '_') continue;
    out.push(k + ':' + (v && v.isTexture ? v.uuid : v && typeof v === 'object' ? JSON.stringify(v) : v));
  }
  return out.join('|');
};
const geoKey = (g) => { // içerik özeti: her kayakçı kendi kopyasını kursa da aynı biçim aynı kümeye düşer
  if (g.userData.ozet) return g.userData.ozet;
  let h = 2166136261;
  const F = new Float32Array(1), U = new Uint32Array(F.buffer), add = (a) => { for (let i = 0; i < a.length; i++) { F[0] = a[i]; h = Math.imul(h ^ U[0], 16777619); } };
  for (const n of Object.keys(g.attributes).sort()) { add(g.attributes[n].array); h = Math.imul(h ^ n.length, 16777619); }
  if (g.index) add(g.index.array);
  return (g.userData.ozet = g.attributes.position.count + '_' + h);
};
export class GearBatch {
  constructor(scene, skiers) {
    this.scene = scene; this.sets = []; this.src = [];
    const groups = new Map();
    for (const sk of skiers.values()) sk.root.traverse((o) => {
      const m = o.material;
      if (!o.isMesh || o.isSkinnedMesh || !shown(o, sk.root) || Array.isArray(m) || m.transparent || Object.hasOwn(m, 'onBeforeCompile') || Object.hasOwn(o, 'onBeforeRender') || o.children.length) return;
      o.updateWorldMatrix(true, false);
      if (o.matrixWorld.determinant() < 0) return;
      const k = [geoKey(o.geometry), matKey(m), o.castShadow, o.receiveShadow, o.renderOrder].join('#');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push({ o, sk });
    });
    for (const l of groups.values()) {
      if (l.length < 2) continue;
      const a = l[0].o, mat = a.material.clone(); mat.color.set(0xffffff);
      const im = new THREE.InstancedMesh(a.geometry.clone(), mat, l.length);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.name = 'takim';
      im.castShadow = a.castShadow; im.receiveShadow = a.receiveShadow; im.renderOrder = a.renderOrder; im.frustumCulled = false; im.matrixAutoUpdate = false;
      l.forEach((e, i) => im.setColorAt(i, e.o.material.color));
      this.sets.push({ im, l }); scene.add(im);
      classifyMaterials(im, false);
    }
  }
  // sahnenin dünya konumları güncellendikten sonra çağrılır
  update() {
    for (const { im, l } of this.sets) {
      let n = 0;
      for (const { o, sk } of l) {
        const on = !sk.ghost && !o.material.transparent && shown(o, sk.root);
        o.layers.mask = on ? 0 : 1;
        if (!on) continue;
        im.instanceMatrix.array.set(o.matrixWorld.elements, n * 16);
        o.material.color.toArray(im.instanceColor.array, n * 3); n++;
      }
      im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
    }
  }
  release() { for (const { l } of this.sets) for (const { o } of l) o.layers.mask = 1; }
  dispose() { this.release(); for (const { im } of this.sets) { this.scene.remove(im); im.geometry.dispose(); im.material.dispose(); im.dispose(); } this.sets = []; }
}
function shown(o, root) { for (let q = o; q; q = q.parent) { if (!q.visible) return false; if (q === root) return true; } return true; }

// Harita kurulup gökyüzü ve gölge pişirmesi bittikten sonra bir kez çağrılır.
export function* optimizeSteps(g) {
  const one = (name) => g.getObjectsByProperty('name', name).filter((m) => m.isMesh && m.geometry.index);
  for (const m of one('arazi')) splitMesh(m, (x, y, z) => Math.floor(x / 480) + ',' + Math.floor(z / 480)); // 240 m hücreyle karede 38 çizimdi; 480 ile 12 çizim, üçgen yalnız %17 fazla
  yield;
  for (const m of one('karYigini')) splitMesh(m, (x, y, z) => Math.floor(x / 320) + ',' + Math.floor(z / 320));
  yield;
  for (const m of one('siradag')) splitMesh(m, (x, y, z) => Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 3)));
  yield;
  // yerinden hiç oynamayan ağların konumu her karede yeniden hesaplanmasın
  for (const m of g.children) if (m.isInstancedMesh || SABIT.has(m.name)) { m.updateMatrix(); m.matrixAutoUpdate = false; }
  yield;
  mergeStatic(g);
  yield;
  const groups = new Map();
  for (const m of [...g.children]) {
    if (!m.isInstancedMesh || !BATCH.has(m.name) || m.material.transparent) continue;
    const k = m.geometry.uuid + m.material.uuid + m.receiveShadow + m.castShadow + !!m.instanceColor;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(m);
  }
  const out = [];
  for (const list of groups.values()) {
    if (list[0].name === 'ortaDag') { const parts = list.flatMap(eachInstance); list.forEach((m) => g.remove(m)); out.push(new CullBatch(g, parts)); }
    else if (list.length > 1) out.push(new CullBatch(g, list));
  }
  return out;
}
const SABIT = new Set(['arazi', 'karYigini', 'cit', 'dagEvi', 'liftDirek', 'panoCerceve', 'reklamPano', 'tribun', 'istasyon', 'boya']);
const BATCH = new Set(['agacKart', 'yamacKaya', 'susKaya', 'engelKaya', 'tasUcu', 'ortaDag', 'agac3d', 'citDirek', 'virajBayrak', 'karMakinesi', 'makineKari', 'kayalik']);
const BIRLES = new Set(['liftDirek', 'dagEvi', 'istasyon', 'tribun', 'panoCerceve']);

// ---------------- malzeme sınıfları ----------------
// three.js bir malzemeyi hem çok kopyalı hem tek ağda görünce programını her karede yeniden arar.
// Her sınıfa kendi malzemesi verilince bu arama kalkar (görüntü aynı).
const klass = (o) => (o.isInstancedMesh ? 'I' : '') + (o.isInstancedMesh && o.instanceColor ? 'C' : '') + (o.isSkinnedMesh ? 'S' : '') + (o.geometry.attributes.color && o.geometry.attributes.color.itemSize === 4 ? 'A' : '');
const depthMats = {};
const variants = new WeakMap(); // malzeme -> { sınıf: malzeme }
export function classifyMaterials(root, split = true) {
  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const k = klass(o), m = o.material;
    if (o.castShadow && !o.customDepthMaterial && !(m.alphaTest > 0) && !m.alphaMap) o.customDepthMaterial = depthMats[k] ||= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    if (!split || !m.isMeshStandardMaterial || m.transparent) return;
    let v = variants.get(m);
    if (!v) variants.set(m, v = { [k]: m });
    if (!v[k]) {
      const c = v[k] = m.clone();
      c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.defines = { ...m.defines };
      variants.set(c, v);
    }
    o.material = v[k];
  });
}

// ---------------- yaprakta ön geçiş ----------------
// Ladin dalları yüzlerce delikli karttır; yakındaki ağaçta aynı piksele 10-20 kart düşer ve her biri için bütün ışık
// hesabı yapılırdı (iPhone 18 Pro ölçümü: ekran kartının 8,5 ms'lik işinin 2,1 ms'si, yalnız 33 bin üçgen için).
// Burada dallar önce yalnız derinliğe yazılır (tek doku okuması), sonra renk geçişi yalnız derinliği eşit olan
// pikselde, yani en öndeki kartta çalışır. Görüntü aynıdır.
const onCift = new Map();
let onSinandi = null; // bu cihazda iki geçişin derinliği birebir tutuyor mu (tutmazsa ağaçlar delik deşik olurdu)
function onMalzeme(m) {
  const k = m.uuid + JSON.stringify(m.defines || {}) + m.version;
  let c = onCift.get(k);
  if (!c) {
    const kop = (ek, f) => { const x = m.clone(); x.onBeforeCompile = m.onBeforeCompile; x.customProgramCacheKey = m.customProgramCacheKey; x.defines = { ...m.defines, ...ek }; x.color = m.color; x.userData.onGecis = false; f(x); return x; };
    onCift.set(k, c = { renk: kop({ ON_RENK: '' }, (x) => { x.depthFunc = THREE.EqualDepth; x.depthWrite = false; }) /* alphaTest kalır: gölge geçişi onu okur; renk programı ON_RENK ile kesmeyi atlar */, on: kop({ ON_GECIS: '' }, (x) => { x.colorWrite = false; }) });
  }
  return c;
}
function onEkle(mesh, c) {
  const on = new THREE.InstancedMesh(mesh.geometry, c.on, 1);
  on.instanceMatrix = mesh.instanceMatrix; on.instanceColor = mesh.instanceColor; on.count = mesh.count;
  on.boundingSphere = mesh.boundingSphere; on.frustumCulled = mesh.frustumCulled; on.castShadow = on.receiveShadow = false; on.matrixAutoUpdate = false;
  on.renderOrder = -1; on.userData.onGecisi = true;
  const b = mesh.userData.batch; // toplu ağda kopya sayısı her karede değişir
  on.onBeforeRender = () => { on.count = b ? b.n : mesh.count; };
  mesh.material = c.renk; mesh.add(on);
  return on;
}
// küçük bir hedefte tek ağaç iki yolla çizilir; kaplanan piksel sayısı aynı çıkmalı
function onSina(R, mesh, m, c) {
  const rt = new THREE.WebGLRenderTarget(64, 64, { type: THREE.UnsignedByteType }), sc = new THREE.Scene(), g = mesh.geometry;
  g.computeBoundingBox(); const bb = g.boundingBox, orta = bb.getCenter(new THREE.Vector3()), r = bb.getSize(new THREE.Vector3()).length() / 2 || 1;
  const cam = new THREE.OrthographicCamera(-r, r, r, -r, 0.1, r * 4); cam.position.set(orta.x + r * 1.2, orta.y + r * 0.6, orta.z + r * 1.4); cam.lookAt(orta); cam.updateMatrixWorld();
  const tek = (mat) => { const im = new THREE.InstancedMesh(g, mat, 1); im.setMatrixAt(0, new THREE.Matrix4()); if (mesh.instanceColor) im.setColorAt(0, new THREE.Color(1, 1, 1)); im.frustumCulled = false; return im; };
  const eski = R.getRenderTarget(), renk = R.getClearColor(new THREE.Color()), alfa = R.getClearAlpha(), px = new Uint8Array(64 * 64 * 4);
  const say = (kur) => { sc.clear(); kur(); R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, 64, 64, px); let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 127) n++; return n; };
  let n1 = 0, n2 = 0;
  try {
    n1 = say(() => sc.add(tek(m)));
    n2 = say(() => { const im = tek(c.renk), on = tek(c.on); on.renderOrder = -1; sc.add(im, on); });
  } finally { R.setRenderTarget(eski); R.setClearColor(renk, alfa); rt.dispose(); }
  return { n1, n2, tamam: n1 > 30 && Math.abs(n1 - n2) <= 2 + n1 * 0.01 };
}
export function onGecis(root, R) {
  if (location.search.includes('ongecisyok')) return null;
  const L = [];
  root.traverse((o) => { if (o.isInstancedMesh && !Array.isArray(o.material) && o.material.userData.onGecis && !o.children.some((x) => x.userData.onGecisi)) L.push(o); });
  for (const mesh of L) {
    const m = mesh.material, c = onMalzeme(m);
    if (!onSinandi) { try { onSinandi = onSina(R, mesh, m, c); } catch (e) { onSinandi = { tamam: false, hata: String(e) }; } }
    if (!onSinandi.tamam) break;
    onEkle(mesh, c);
  }
  return onSinandi;
}

// ---------------- önden hazırlık ----------------
export function warmUp(world) {
  const { renderer: R, scene, camera, mapGroup } = world, undo = [];
  const show = (root) => root.traverse((o) => {
    const v = o.visible, f = o.frustumCulled;
    if (v && !f) return;
    undo.push(() => { o.visible = v; o.frustumCulled = f; });
    o.visible = true; o.frustumCulled = false;
  });
  scene.updateMatrixWorld();
  show(mapGroup);
  for (const o of world.warmExtras()) show(o);
  for (const sk of world.skiers.values()) sk.root.traverse((o) => { if (o.frustumCulled) { undo.push(() => { o.frustumCulled = true; }); o.frustumCulled = false; } });
  const rt = world.composer ? world.composer.rt : null, vp = rt && rt.viewport.clone(), old = R.getRenderTarget();
  if (rt) rt.viewport.set(0, 0, 32, 16);
  const draw = () => { R.setRenderTarget(rt); R.render(scene, camera); };
  try {
    draw();
    // hayalet gücü malzemeyi saydam yapar: o hâlin programı da hazır dursun
    const mats = [...world.skiers.values()].flatMap((sk) => sk.mats.filter((m) => !m.transparent));
    if (mats.length) {
      const auto = R.shadowMap.autoUpdate;
      for (const m of mats) { m.transparent = true; m.needsUpdate = true; }
      mapGroup.visible = false; R.shadowMap.autoUpdate = false;
      draw();
      for (const m of mats) { m.transparent = false; m.needsUpdate = true; }
      draw();
      mapGroup.visible = true; R.shadowMap.autoUpdate = auto;
    }
  } finally {
    for (const f of undo.reverse()) f();
    if (rt) rt.viewport.copy(vp);
    R.setRenderTarget(old);
  }
}

// ---------------- gölgeyi dört okumayla süzme ----------------
// three.js yumuşak gölgede her pikselde gölge haritasını 16 kez okur. Aynı süzgeç (3x3 kutu, komşular arası doğrusal geçiş),
// gölge haritasının derinlik dokusu "karşılaştırmalı" okunursa 4 okumayla elde edilir: ekran kartı her okumada 2x2 komşuyu
// kendisi karşılaştırıp karıştırır. Ağırlıklar aynıdır ([1-f, 1, 1, f] / 3, iki yönde); görüntü değişmez.
// Yalnız ana sahnenin güneşi için; başka sahnelerde ve sınama tutmazsa three.js'in kendi yolu çalışır (uGolgeKip.x = 0).
export const golgeKip = { x: 0, y: 0 };
const golgeDoku = new THREE.DepthTexture(1, 1);
golgeDoku.compareFunction = THREE.LessEqualCompare; golgeDoku.minFilter = golgeDoku.magFilter = THREE.LinearFilter;
const GOLGE = { hazir: null, yama: false };
{
  const C = THREE.ShaderChunk, cagri = 'getShadow( directionalShadowMap[ i ]', yer = 'vec2 cubeToUV(';
  if (C.lights_fragment_begin.split(cagri).length === 2 && C.shadowmask_pars_fragment.split(cagri).length === 2 && C.shadowmap_pars_fragment.split(yer).length === 2 && !new URLSearchParams(location.search).has('golgeeski')) {
    C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(yer, `
	#if NUM_DIR_LIGHT_SHADOWS > 0
	uniform highp sampler2DShadow uGolgeD[ 1 ];
	uniform vec2 uGolgeKip;
	float getShadowD( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		#ifdef SHADOWMAP_TYPE_PCF_SOFT
		if ( uGolgeKip.x > 0.5 ) {
			float shadow = 1.0;
			vec3 sc = shadowCoord.xyz / shadowCoord.w;
			sc.z += shadowBias;
			if ( sc.x >= 0.0 && sc.x <= 1.0 && sc.y >= 0.0 && sc.y <= 1.0 && sc.z <= 1.0 ) {
				vec2 ts = vec2( 1.0 ) / shadowMapSize, f = fract( sc.xy * shadowMapSize + 0.5 ), uv = sc.xy - f * ts;
				vec2 wa = 2.0 - f, wb = 1.0 + f, a = uv + ( 1.0 / wa - 1.0 ) * ts, b = uv + ( 1.0 + f / wb ) * ts;
				shadow = ( wa.x * wa.y * texture( uGolgeD[ 0 ], vec3( a, sc.z ) ) + wb.x * wa.y * texture( uGolgeD[ 0 ], vec3( b.x, a.y, sc.z ) )
					+ wa.x * wb.y * texture( uGolgeD[ 0 ], vec3( a.x, b.y, sc.z ) ) + wb.x * wb.y * texture( uGolgeD[ 0 ], vec3( b, sc.z ) ) ) * ( 1.0 / 9.0 );
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
		#endif
		return getShadow( shadowMap, shadowMapSize, shadowIntensity, shadowBias, shadowRadius, shadowCoord );
	}
	#endif
	` + yer);
    C.lights_fragment_begin = C.lights_fragment_begin.replace(cagri, 'getShadowD( directionalShadowMap[ i ]');
    C.shadowmask_pars_fragment = C.shadowmask_pars_fragment.replace(cagri, 'getShadowD( directionalShadowMap[ i ]');
    // dizi olarak verilir: three.js tek dokuyu kopyalar (kopya gölge haritasına bağlı olmaz), diziyi olduğu gibi taşır
    for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms && s.uniforms.directionalShadowMap) { s.uniforms.uGolgeD = { value: [golgeDoku] }; s.uniforms.uGolgeKip = { value: golgeKip }; }
    GOLGE.yama = true;
  } else console.warn('gölge: dört okumalı yol kapalı');
}
// Ekran kartı karşılaştırmalı okumada komşuları gerçekten karıştırıyor mu? Yarısı yakın, yarısı uzak küçük bir derinlik dokusunda
// sınırın çevresi okunur: 0'dan 1'e düzgün geçiş beklenir. Tutmazsa eski yol kalır.
function golgeSina(R) {
  if (GOLGE.hazir !== null) return GOLGE.hazir;
  GOLGE.hazir = false;
  if (!GOLGE.yama) return false;
  const eski = R.getRenderTarget(), ac = R.autoClear, renk = R.getClearColor(new THREE.Color()), alfa = R.getClearAlpha();
  const dt = new THREE.DepthTexture(8, 8); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
  const a = new THREE.WebGLRenderTarget(8, 8, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: dt }), b = new THREE.WebGLRenderTarget(16, 1, { depthBuffer: false });
  const vs = 'in vec3 position; out vec2 vUv; uniform float uZ; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, uZ, 1.0); }';
  const m1 = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uZ: { value: -0.5 } }, vertexShader: vs, fragmentShader: 'precision highp float; out vec4 o; void main(){ o = vec4(1.0); }' });
  const m2 = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uZ: { value: 0 }, tD: { value: dt } }, vertexShader: vs,
    fragmentShader: 'precision highp float; precision highp sampler2DShadow; uniform sampler2DShadow tD; in vec2 vUv; out vec4 o; void main(){ float x = (3.0 + 2.0 * vUv.x) / 8.0; o = vec4(texture(tD, vec3(x, 0.5, 0.5)), 0.0, 0.0, 1.0); }' });
  const q = new FullScreenQuad(m1);
  try {
    R.autoClear = true; R.setClearColor(0x000000, 1);
    a.scissorTest = true; a.scissor.set(0, 0, 8, 8); R.setRenderTarget(a); R.clear(); // derinlik 1 (uzak)
    a.scissor.set(0, 0, 4, 8); R.setRenderTarget(a); R.autoClear = false; q.render(R); // sol yarı: derinlik 0,25 (yakın)
    R.autoClear = true; q.material = m2; R.setRenderTarget(b); q.render(R);
    const px = new Uint8Array(64); R.readRenderTargetPixels(b, 0, 0, 16, 1, px);
    // piksel i'nin merkezi: doku koordinatı 3 + (i + 0,5) / 8; beklenen = sınırdan (4) uzaklık + 0,5, 0..1 arasına kırpılmış
    let enCok = 0; for (let i = 0; i < 16; i++) { const bek = Math.max(0, Math.min(1, 3 + (i + 0.5) / 8 - 3.5)); enCok = Math.max(enCok, Math.abs(px[i * 4] / 255 - bek)); }
    GOLGE.hazir = enCok < 0.05; GOLGE.sapma = enCok;
    if (!GOLGE.hazir) console.warn('gölge: karşılaştırmalı okuma tutmadı', enCok);
  } catch (e) { console.warn('gölge sınaması', e); }
  finally { R.setRenderTarget(eski); R.autoClear = ac; R.setClearColor(renk, alfa); q.dispose(); m1.dispose(); m2.dispose(); a.dispose(); b.dispose(); dt.dispose(); }
  return GOLGE.hazir;
}
// Ana sahnenin güneşi: gölge haritası derinlik dokusuyla kurulur (three.js yenisini kurmaz), sahne çizilirken yeni yol açılır.
export function golgeKur(R, scene, isik, boy) {
  if (!GOLGE.yama) return null;
  const s = isik.shadow;
  if (s.map && s.map.depthTexture === golgeDoku) { if (s.map.width !== boy) s.map.setSize(boy, boy); }
  else { if (s.map) s.map.dispose(); s.map = new THREE.WebGLRenderTarget(boy, boy, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: golgeDoku }); s.map.texture.name = 'gunes.shadowMap'; }
  const tamam = golgeSina(R);
  // derinlik dokusu ilk gölge çiziminde oluşur; o kareye kadar eski yol
  scene.onBeforeRender = () => { golgeKip.x = tamam && !GOLGE.kapali && isik.castShadow && s.map && s.map.depthTexture === golgeDoku && R.properties.get(golgeDoku).__webglTexture ? 1 : 0; };
  scene.onAfterRender = () => { golgeKip.x = 0; };
  return GOLGE;
}

// ---------------- son işlem ----------------
// UnrealBloomPass'ın aynısı; yalnız sonucu sahneye ayrı geçişte eklemez, dokuyu Post'a bırakır.
class BloomTex extends UnrealBloomPass {
  constructor(...a) {
    super(...a);
    // sayı olmayan ya da sonsuz tek bir piksel bulanıklıkla bütün ekrana yayılıp onu bir an karartır: parlamaya sokma
    const m = this.materialHighPassFilter, t = 'vec4 texel = texture2D( tDiffuse, vUv );';
    if (!m.fragmentShader.includes(t)) console.warn('parlama süzgeci eklenemedi');
    m.fragmentShader = m.fragmentShader.replace(t, t + ' if (!(abs(texel.r) + abs(texel.g) + abs(texel.b) < 190000.0)) texel = vec4(0.0, 0.0, 0.0, 1.0);');
  }
  run(R, src) {
    R.getClearColor(this._oldClearColor); const a = R.getClearAlpha(), ac = R.autoClear;
    R.autoClear = false; R.setClearColor(this.clearColor, 0);
    const pass = (mat, rt) => { this.fsQuad.material = mat; R.setRenderTarget(rt); R.clear(); this.fsQuad.render(R); };
    this.highPassUniforms.tDiffuse.value = src; this.highPassUniforms.luminosityThreshold.value = this.threshold;
    pass(this.materialHighPassFilter, this.renderTargetBright);
    let inp = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i], H = this.renderTargetsHorizontal[i], V = this.renderTargetsVertical[i];
      m.uniforms.colorTexture.value = inp.texture; m.uniforms.direction.value = UnrealBloomPass.BlurDirectionX; pass(m, H);
      m.uniforms.colorTexture.value = H.texture; m.uniforms.direction.value = UnrealBloomPass.BlurDirectionY; pass(m, V);
      inp = V;
    }
    const cu = this.compositeMaterial.uniforms;
    cu.bloomStrength.value = this.strength; cu.bloomRadius.value = this.radius; cu.bloomTintColors.value = this.bloomTintColors;
    pass(this.compositeMaterial, this.renderTargetsHorizontal[0]);
    R.setClearColor(this._oldClearColor, a); R.autoClear = ac;
    return this.renderTargetsHorizontal[0].texture;
  }
}

// Sahne -> (parlama) -> ekran. Parlama ekleme, hız bulanıklığı, ton eşleme ve renk ayarı tek geçişte.
export class Post {
  constructor(renderer, scene, camera, bloom) {
    Object.assign(this, { renderer, scene, camera });
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.bloom = bloom ? new BloomTex(new THREE.Vector2(256, 256), 0.22, 0.45, 1.75) : null;
    this.pr = 1; this.w = this.h = 1;
    this.blur = { enabled: false, uniforms: { strength: { value: 0 } } };
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: null, depthTest: false, depthWrite: false,
      defines: { ...(bloom ? { BLOOM: '' } : {}) },
      uniforms: { tDiffuse: { value: this.rt.texture }, tBloom: { value: null }, strength: this.blur.uniforms.strength, center: { value: new THREE.Vector2(0.5, 0.55) }, toneMappingExposure: { value: 1 }, px: { value: new THREE.Vector2(1, 1) }, uVig: { value: 0.12 }, uSat: { value: 1.24 }, uKon: { value: 1.2 }, uGolgeR: { value: new THREE.Vector3(0.97, 1, 1.05) }, uIsikR: { value: new THREE.Vector3(1.02, 1, 0.97) }, uCanli: { value: 0.45 }, uZar: { value: 0 } },
      vertexShader: 'precision highp float; uniform mat4 modelViewMatrix, projectionMatrix; attribute vec3 position; attribute vec2 uv; varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `precision highp float; uniform sampler2D tDiffuse, tBloom; uniform float strength, uVig, uSat; uniform vec2 center;
        #ifdef FILM
          uniform float uKon, uCanli, uZar; uniform vec3 uGolgeR, uIsikR;
        #endif
        varying vec2 vUv;
        #include <tonemapping_pars_fragment>
        #include <colorspace_pars_fragment>
        vec3 glow(vec2 u){
          #ifdef BLOOM
            vec4 b = texture2D(tBloom, u); return b.rgb * b.a;
          #else
            return vec3(0.0);
          #endif
        }
        // Kenar yumuşatma (FXAA): parlaklık farkı büyük olan kenarda, kenar boyunca komşularla karışır; düz yerler olduğu gibi kalır.
        // Işık değerleri 1'i geçtiğinden ölçü ve karışım sıkıştırılmış (c / (1 + en parlak kanal)) değerlerle yapılır.
        uniform vec2 px;
        vec3 sik(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); }
        vec3 ac(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.0005); }
        vec3 ok(vec2 u){ return sik(texture2D(tDiffuse, u).rgb); }
        vec3 yumusat(vec2 u, vec3 c0){
          const vec3 Y = vec3(0.299, 0.587, 0.114); vec2 h = px * 0.5; vec3 m = sik(c0);
          float a = dot(ok(u - h), Y), b = dot(ok(u + vec2(h.x, -h.y)), Y), c = dot(ok(u + vec2(-h.x, h.y)), Y), d = dot(ok(u + h), Y), e = dot(m, Y);
          float en = min(e, min(min(a, b), min(c, d))), ek = max(e, max(max(a, b), max(c, d)));
          if (ek - en < max(0.045, ek * 0.14)) return c0;
          vec2 y = vec2(c + d - a - b, a + c - b - d); // kenarın yönü
          y = clamp(y / (min(abs(y.x), abs(y.y)) + max((a + b + c + d) * 0.03125, 0.0078)), -8.0, 8.0) * px;
          vec3 A = 0.5 * (ok(u - y / 6.0) + ok(u + y / 6.0)), B = 0.5 * A + 0.25 * (ok(u - y * 0.5) + ok(u + y * 0.5));
          float l = dot(B, Y); return ac(l < en || l > ek ? A : B);
        }
        void main(){
          vec2 dB = vUv - center; float k = strength * smoothstep(0.24, 0.68, length(dB)); vec3 c = texture2D(tDiffuse, vUv).rgb;
          #ifdef OLCUM_KOPYA
            gl_FragColor = vec4(c, 1.0); return;
          #endif
          #ifndef OLCUM_DUZ
          if (k < 0.004) c = yumusat(vUv, c);
          #endif
          if (k > 0.0) { // hız bulanıklığı; parlama zaten yumuşak olduğundan 8 yerine 2 okuma aynı sonucu verir
            for (int i = 1; i < 8; i++) c += texture2D(tDiffuse, vUv - dB * k * float(i) / 8.0).rgb;
            c = c / 8.0 + 0.5 * (glow(vUv - dB * k * 0.1875) + glow(vUv - dB * k * 0.6875));
          } else c += glow(vUv);
          vec2 d = vUv - 0.5; d.x *= 1.25;
          #ifdef FILM
            // film baskısı: AgX eğrisi (parlak yer yumuşak sönerek beyaza gider), gölge ve ışık ayrı tonda, çok canlı renkler kısılır, ince gren
            {
            c = sRGBTransferOETF(vec4(AgXToneMapping(c), 1.0)).rgb;
            c = clamp(0.52 + ((c - 0.035) * 1.036 - 0.52) * uKon, 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
            float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), cn = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
            c = mix(vec3(l), c, uSat * (1.0 - uCanli * smoothstep(0.28, 0.85, cn)));
            c *= mix(uGolgeR, uIsikR, smoothstep(0.15, 0.8, l));
            c *= 1.0 - uVig * smoothstep(0.25, 0.95, length(d) * 1.35);
            c += (fract(sin(dot(floor(gl_FragCoord.xy * 0.75) + uZar, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.028 * (1.0 - l * 0.7);
            gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); return;
            }
          #endif
          c = sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.0)).rgb;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, uSat);
          c += (1.0 - l) * (1.0 - l) * vec3(-0.012, 0.0, 0.03) + l * l * vec3(0.0, 0.003, 0.008);
          c = clamp(c, 0.0, 1.0);
          c = mix(c, c * c * (3.0 - 2.0 * c), 0.28);
          c *= 1.0 - uVig * smoothstep(0.32, 0.95, length(d) * 1.35);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  setPixelRatio(pr) { this.pr = pr; this.setSize(this.w, this.h); }
  setSize(w, h) {
    this.w = w; this.h = h;
    this.rt.setSize(w * this.pr, h * this.pr);
    this.mat.uniforms.px.value.set(1 / this.rt.width, 1 / this.rt.height);
    if (this.bloom) this.bloom.setSize(w * this.pr, h * this.pr);
  }
  render() { this.sahne(); this.son(); }
  // ağır bölüm: gölge, sahne ve parlama, ekran dışındaki tampona
  sahne() {
    const R = this.renderer, U = this.mat.uniforms;
    R.setRenderTarget(this.rt);
    R.render(this.scene, this.camera);
    iz('ciz:parlama');
    if (this.bloom) U.tBloom.value = this.bloom.run(R, this.rt.texture);
    U.toneMappingExposure.value = R.toneMappingExposure;
    if (!this.blur.enabled) U.strength.value = 0;
  }
  // film baskısı (world.js FILM): v yoksa eski renk ayarı
  film(v) {
    const U = this.mat.uniforms, D = this.mat.defines; if (!!v !== 'FILM' in D) { if (v) D.FILM = ''; else delete D.FILM; this.mat.needsUpdate = true; }
    U.uSat.value = v ? v.doy : 1.24; U.uVig.value = v ? v.vin : 0.12; if (v) { U.uKon.value = v.kon; U.uCanli.value = v.canli; U.uGolgeR.value.set(...v.golge); U.uIsikR.value.set(...v.parlak); }
  }
  // hafif bölüm: hazır görüntü tek geçişte ekrana
  son() {
    this.mat.uniforms.uZar.value = (this.mat.uniforms.uZar.value + 7.31) % 97;
    iz('ciz:son');
    this.renderer.setRenderTarget(null);
    this.quad.render(this.renderer);
  }
  dispose() { this.rt.dispose(); if (this.bloom) this.bloom.dispose(); this.mat.dispose(); this.quad.dispose(); }
}

// ---------------- uzaktaki ağın sade hâli ----------------
// Birbirine ekranda bir pikselden yakın köşeler birleşir. Sade üçgen listeleri aynı tamponun sonuna eklenir;
// hangisinin çizileceği çizim anında seçilir. divs: boyun kaça bölüneceği. Dönüş: her kademe için [baş, adet], ilki tam hâli
export function addLodIndex(geo, divs) {
  if (geo.userData.lod) return geo.userData.lod;
  const P = geo.attributes.position, U = geo.attributes.uv, I = geo.index.array, lists = [I], out = [[0, I.length]];
  geo.computeBoundingBox();
  const s = geo.boundingBox.getSize(new THREE.Vector3());
  let end = I.length;
  for (const div of divs) {
    const cell = Math.max(s.x, s.y, s.z) / div, rep = new Map(), map = new Uint32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v / cell)).join() + (U ? ',' + Math.floor(U.getX(i) * 24) + ',' + Math.floor(U.getY(i) * 24) : '');
      if (!rep.has(k)) rep.set(k, i);
      map[i] = rep.get(k);
    }
    const L = [];
    for (let t = 0; t < I.length; t += 3) { const a = map[I[t]], b = map[I[t + 1]], c = map[I[t + 2]]; if (a !== b && b !== c && a !== c) L.push(a, b, c); }
    lists.push(L); out.push([end, L.length]); end += L.length;
  }
  const all = new (P.count > 65535 ? Uint32Array : Uint16Array)(end);
  lists.forEach((l, k) => all.set(l, out[k][0]));
  geo.setIndex(new THREE.BufferAttribute(all, 1)); geo.setDrawRange(0, I.length);
  return (geo.userData.lod = out);
}
// Uzaktaki kaya gibi iri parçalar için: köşeler yalnız konuma göre birleşir (doku koordinatı kümenin ilk köşesinden).
// Sade üçgen listesi aynı dizinin sonuna eklenir. Dönüş: [baş, adet]
export function addFarIndex(geo, div) {
  if (geo.userData.uzak) return geo.userData.uzak;
  const P = geo.attributes.position, I = geo.index.array, rep = new Map(), map = new Uint32Array(P.count), L = [];
  geo.computeBoundingBox();
  const s = geo.boundingBox.getSize(new THREE.Vector3()), cell = Math.max(s.x, s.y, s.z) / div;
  for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) / cell) + ',' + Math.round(P.getY(i) / cell) + ',' + Math.round(P.getZ(i) / cell); if (!rep.has(k)) rep.set(k, i); map[i] = rep.get(k); }
  for (let t = 0; t < I.length; t += 3) { const a = map[I[t]], b = map[I[t + 1]], c = map[I[t + 2]]; if (a !== b && b !== c && a !== c) L.push(a, b, c); }
  const all = new I.constructor(I.length + L.length); all.set(I); all.set(L, I.length);
  geo.setIndex(new THREE.BufferAttribute(all, 1)); geo.setDrawRange(0, I.length);
  return (geo.userData.uzak = [I.length, L.length]);
}
// Kameradan far[k] metreden uzaktaki ağ k+1. sade hâliyle çizilir. Gölge, gölge haritasının bir noktasından ince olan
// `shadow` kademesinden daha ayrıntılı çizilmez.
export function useLod(mesh, L, far, shadow = 0) {
  const pick = (cam, geo, min) => {
    const m = mesh.matrixWorld.elements, c = cam.matrixWorld.elements, d = Math.hypot(m[12] - c[12], m[13] - c[13], m[14] - c[14]);
    let k = 0; while (k < far.length && d > far[k]) k++;
    geo.setDrawRange(...L[Math.max(k, min)]);
  };
  mesh.onBeforeRender = (r, s, cam, geo) => pick(cam, geo, 0);
  mesh.onBeforeShadow = (r, o, cam, sc, geo) => pick(cam, geo, shadow);
}
