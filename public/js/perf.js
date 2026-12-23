// Akıcılık: görüntüyü değiştirmeden yapılan hızlandırmalar.
// 1) optimizeMap: haritanın ekranda görünmeyen parçaları ekran kartına hiç gönderilmez.
// 2) warmUp: gölgelendirici, doku ve tamponlar perde kapalıyken hazırlanır; yarışta ilk kez görünen şey takılma yapmaz.
// 3) Post: son işlem tek ekran geçişinde birleşir (aynı hesap, daha az bellek trafiği).
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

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

// Aynı ağ ve malzemeyi kullanan çok kopyalı parçaları tek çizimde toplar; yalnız görüş içindeki öbekler tampona yazılır.
class CullBatch {
  constructor(g, parts) {
    const p0 = parts[0], cap = parts.reduce((n, p) => n + p.count, 0), color = !!p0.instanceColor;
    this.cells = parts.map((src) => ({ src, on: false, sphere: (src.computeBoundingSphere(), src.boundingSphere) }));
    const m = this.mesh = new THREE.InstancedMesh(p0.geometry, p0.material, cap);
    if (color) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.receiveShadow = p0.receiveShadow; m.name = p0.name; m.frustumCulled = false; m.count = 0; m.visible = false;
    for (const p of parts) g.remove(p);
    g.add(m);
  }
  update(fr) {
    let changed = false;
    for (const c of this.cells) { const on = c.src.visible && fr.intersectsSphere(c.sphere); if (on !== c.on) { c.on = on; changed = true; } }
    if (!changed) return;
    const m = this.mesh, M = m.instanceMatrix, C = m.instanceColor;
    let n = 0;
    for (const c of this.cells) if (c.on) {
      M.array.set(c.src.instanceMatrix.array, n * 16);
      if (C) C.array.set(c.src.instanceColor.array, n * 3);
      n += c.src.count;
    }
    m.count = n; m.visible = n > 0;
    for (const [a, k] of [[M, 16], [C, 3]]) if (a && n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; }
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
  update(fr) {
    let a = -1, b = -1;
    this.spheres.forEach((s, k) => { if (fr.intersectsSphere(s)) { if (a < 0) a = k; b = k; } });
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

// Harita kurulup gökyüzü ve gölge pişirmesi bittikten sonra bir kez çağrılır.
export function optimizeMap(g) {
  const one = (name) => g.getObjectsByProperty('name', name).filter((m) => m.isMesh && m.geometry.index);
  for (const m of one('arazi')) splitMesh(m, (x, y, z) => Math.floor(x / 240) + ',' + Math.floor(z / 240));
  for (const m of one('karYigini')) splitMesh(m, (x, y, z) => Math.floor(x / 160) + ',' + Math.floor(z / 160));
  for (const m of one('siradag')) splitMesh(m, (x, y, z) => Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 3)));
  // yerinden hiç oynamayan ağların konumu her karede yeniden hesaplanmasın
  for (const m of g.children) if (m.isInstancedMesh || SABIT.has(m.name)) { m.updateMatrix(); m.matrixAutoUpdate = false; }
  const groups = new Map();
  for (const m of [...g.children]) {
    if (!m.isInstancedMesh || m.castShadow || !BATCH.has(m.name) || m.material.transparent) continue;
    const k = m.geometry.uuid + m.material.uuid + m.receiveShadow + !!m.instanceColor;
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
const BATCH = new Set(['agacKart', 'yamacKaya', 'susKaya', 'tasUcu', 'ortaDag']);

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

// ---------------- önden hazırlık ----------------
export function warmUp(world) {
  const { renderer: R, scene, camera, mapGroup } = world, undo = [];
  const show = (root) => root.traverse((o) => {
    const v = o.visible, f = o.frustumCulled;
    if (v && !f) return;
    undo.push(() => { o.visible = v; o.frustumCulled = f; });
    o.visible = true; o.frustumCulled = false;
  });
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
      uniforms: { tDiffuse: { value: this.rt.texture }, tBloom: { value: null }, strength: this.blur.uniforms.strength, center: { value: new THREE.Vector2(0.5, 0.55) }, toneMappingExposure: { value: 1 }, uVig: { value: 0.36 }, uSat: { value: 1.16 } },
      vertexShader: 'precision highp float; uniform mat4 modelViewMatrix, projectionMatrix; attribute vec3 position; attribute vec2 uv; varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `precision highp float; uniform sampler2D tDiffuse, tBloom; uniform float strength, uVig, uSat; uniform vec2 center; varying vec2 vUv;
        #include <tonemapping_pars_fragment>
        #include <colorspace_pars_fragment>
        vec3 src(vec2 u){ vec3 c = texture2D(tDiffuse, u).rgb;
          #ifdef BLOOM
            vec4 b = texture2D(tBloom, u); c += b.rgb * b.a;
          #endif
          return c; }
        void main(){
          vec2 dB = vUv - center; float k = strength * smoothstep(0.12, 0.6, length(dB)); vec3 c = src(vUv);
          if (k > 0.0) { for (int i = 1; i < 8; i++) c += src(vUv - dB * k * float(i) / 8.0); c /= 8.0; } // hız bulanıklığı
          c = sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.0)).rgb;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, uSat);
          c += (1.0 - l) * (1.0 - l) * vec3(-0.012, 0.0, 0.03) + l * l * vec3(0.02, 0.008, -0.015);
          c = clamp(c, 0.0, 1.0);
          c = mix(c, c * c * (3.0 - 2.0 * c), 0.28);
          vec2 d = vUv - 0.5; d.x *= 1.25;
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
    if (this.bloom) this.bloom.setSize(w * this.pr, h * this.pr);
  }
  render() {
    const R = this.renderer, U = this.mat.uniforms;
    R.setRenderTarget(this.rt);
    R.render(this.scene, this.camera);
    if (this.bloom) U.tBloom.value = this.bloom.run(R, this.rt.texture);
    U.toneMappingExposure.value = R.toneMappingExposure;
    if (!this.blur.enabled) U.strength.value = 0;
    R.setRenderTarget(null);
    this.quad.render(R);
  }
  dispose() { this.rt.dispose(); if (this.bloom) this.bloom.dispose(); this.mat.dispose(); this.quad.dispose(); }
}

// ---------------- uzaktaki ağın sade hâli ----------------
// Birbirine ekranda bir pikselden yakın köşeler birleşir. Sade üçgen listesi aynı tamponun sonuna eklenir;
// hangisinin çizileceği çizim anında seçilir. Dönüş: { full: [baş, adet], lod: [baş, adet] }
export function addLodIndex(geo, div) {
  if (geo.userData.lod) return geo.userData.lod;
  const P = geo.attributes.position, U = geo.attributes.uv, I = geo.index.array;
  geo.computeBoundingBox();
  const s = geo.boundingBox.getSize(new THREE.Vector3()), cell = Math.max(s.x, s.y, s.z) / div, rep = new Map(), map = new Uint32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v / cell)).join() + (U ? ',' + Math.floor(U.getX(i) * 24) + ',' + Math.floor(U.getY(i) * 24) : '');
    if (!rep.has(k)) rep.set(k, i);
    map[i] = rep.get(k);
  }
  const L = [];
  for (let t = 0; t < I.length; t += 3) { const a = map[I[t]], b = map[I[t + 1]], c = map[I[t + 2]]; if (a !== b && b !== c && a !== c) L.push(a, b, c); }
  const all = new (P.count > 65535 ? Uint32Array : Uint16Array)(I.length + L.length); all.set(I); all.set(L, I.length);
  geo.setIndex(new THREE.BufferAttribute(all, 1)); geo.setDrawRange(0, I.length);
  return (geo.userData.lod = { full: [0, I.length], lod: [I.length, L.length] });
}
// Kameradan `far` metreden uzaktaki ağ (ve gölgesi) sade hâliyle çizilir
export function useLod(mesh, L, far) {
  const pick = (cam, geo) => { const m = mesh.matrixWorld.elements, c = cam.matrixWorld.elements, d = (m[12] - c[12]) ** 2 + (m[13] - c[13]) ** 2 + (m[14] - c[14]) ** 2; geo.setDrawRange(...(d > far * far ? L.lod : L.full)); };
  mesh.onBeforeRender = (r, s, cam, geo) => pick(cam, geo);
  mesh.onBeforeShadow = (r, o, cam, sc, geo) => pick(cam, geo);
}
