// Yapı kiti: evler, istasyonlar, tribün ve kapılar aynı birkaç malzemeyi paylaşır.
// Parçalar malzemeye göre toplanıp tek ağda birleştirilir (az çizim çağrısı); doku ölçüsü metre cinsindendir.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vnoise } from './tracks.js';

const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

// ortak malzemeler (oyun boyunca bir kez kurulur)
export function kitMaterials(A) {
  if (A.kit) return A.kit;
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, ...o });
  const k = A.kit = {
    wood: std({ roughness: 0.85 }), stone: std({ roughness: 0.95 }), snow: std({ roughness: 0.9 }),
    paint: std({ roughness: 0.55, side: THREE.DoubleSide }), metal: std({ roughness: 0.42, metalness: 0.7 }), ice: std({ roughness: 0.12, metalness: 0.1 }),
    glow: std({ roughness: 0.25, emissive: 0xffffff }),
    alu: std({ roughness: 0.3, metalness: 0.88 }), print: std({ roughness: 0.36, emissive: 0xffffff }), lit: std({ roughness: 0.75, emissive: 0xffffff, side: THREE.DoubleSide }), // eloksallı alüminyum; parlak baskılı levha; ışığı pişmiş iç yüzey
  };
  // sıcak ışıklı pencere: camın içi köşe renginden parlar
  k.glow.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor * 0.75;'); };
  // baskı: karşı ışıkta da okunur kalsın diye rengin bir kısmı kendinden
  k.print.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor * 0.16;'); };
  k.print.customProgramCacheKey = () => 'baski';
  // iç yüzey: üstüne düşen lamba ışığı köşe rengine pişirilmiş, gölgede de o kadar aydınlık kalır
  k.lit.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor * 0.55;'); };
  k.lit.customProgramCacheKey = () => 'icYuzey';
  const load = (n, srgb) => A._t(n, srgb);
  Promise.all([load('wood_diff.jpg', true), load('wood_nor.jpg', false), load('stone_diff.jpg', true), load('stone_nor.jpg', false), A.promise]).then(([wd, wn, sd, sn]) => {
    for (const [m, d, n, t] of [[k.wood, wd, wn, 2.4], [k.stone, sd, sn, 2.6], [k.snow, A.snowDiff, A.snowNor, 0]]) { if (d) m.map = d; if (n) m.normalMap = n; m.needsUpdate = true; void t; }
  });
  return k;
}
const SCALE = { wood: 2.6, stone: 2.8, snow: 5 };

export class Kit {
  constructor() { this.parts = {}; this.M = new THREE.Matrix4(); }
  // yerleştirme: sonraki parçalar bu dönüşümle eklenir
  at(x = 0, y = 0, z = 0, ry = 0) { this.M.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1)); return this; }
  add(key, geo, color = 0xffffff, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    // metre ölçülü doku: yüzün baktığı yöne göre (yerel eksende)
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, U = new Float32Array(n * 2), k = SCALE[key] || 1;
    if (!g.attributes.uv || SCALE[key]) {
      for (let i = 0; i < n; i++) { const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i)), X = P.getX(i) + x, Y = P.getY(i) + y, Z = P.getZ(i) + z; if (ay > ax && ay > az) { U[i * 2] = X / k; U[i * 2 + 1] = Z / k; } else if (ax > az) { U[i * 2] = Z / k; U[i * 2 + 1] = Y / k; } else { U[i * 2] = X / k; U[i * 2 + 1] = Y / k; } }
      g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    }
    if (rx || ry || rz) g.applyMatrix4(_m.makeRotationFromEuler(_e.set(rx, ry, rz)));
    g.translate(x, y, z); g.applyMatrix4(this.M);
    const C = new Float32Array(n * 3);
    if (color === null && g.attributes.color) C.set(g.attributes.color.array); // renk parçanın kendisinde
    else if (typeof color === 'function') for (let i = 0; i < n; i++) { const c = color(P.getX(i), P.getY(i), P.getZ(i)); C[i * 3] = c[0]; C[i * 3 + 1] = c[1]; C[i * 3 + 2] = c[2]; }
    else { _c.set(color); for (let i = 0; i < n; i++) { C[i * 3] = _c.r; C[i * 3 + 1] = _c.g; C[i * 3 + 2] = _c.b; } }
    const o = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'uv']) o.setAttribute(a, g.attributes[a]);
    o.setAttribute('color', new THREE.BufferAttribute(C, 3));
    (this.parts[key] ||= []).push(o); return this;
  }
  box(key, w, h, d, x, y, z, color, rx, ry, rz) { return this.add(key, new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(key, r0, r1, h, seg, x, y, z, color, rx, ry, rz, open = false) { return this.add(key, new THREE.CylinderGeometry(r0, r1, h, seg, 1, open), color, x, y, z, rx, ry, rz); }
  // iki nokta arasında çubuk
  bar(key, a, b, t, color) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz), g = new THREE.BoxGeometry(t, t, L);
    g.applyMatrix4(_m.makeRotationFromQuaternion(_q.setFromUnitVectors(_p.set(0, 0, 1), _s.set(dx / L, dy / L, dz / L))));
    return this.add(key, g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }
  // düz yüzeyin üstüne oturan yumuşak kar: kenarı yuvarlak, yüzeyi hafif dalgalı
  snowSlab(w, d, h, x, y, z, seed = 1, rx = 0, rz = 0) {
    const nx = Math.max(3, Math.min(14, Math.round(w / 0.7))), nz = Math.max(3, Math.min(12, Math.round(d / 0.7))), P = [], I = [];
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const u = i / nx, v = j / nz, e = Math.min(1, Math.min(u, 1 - u) * nx * 0.9) * Math.min(1, Math.min(v, 1 - v) * nz * 0.9);
      const X = (u - 0.5) * w, Z = (v - 0.5) * d; P.push(X, e > 0 ? h * (0.72 + 0.28 * e) * (0.72 + 0.56 * vnoise(X * 0.9 + seed * 7, Z * 0.9 + seed)) : 0, Z);
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j, b = a + nz + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    return this.add('snow', g, 0xf6f9ff, x, y, z, rx, 0, rz);
  }
  // malzeme başına tek ağ
  build(A, name, shadow = true) {
    const K = kitMaterials(A), grp = [];
    for (const [key, list] of Object.entries(this.parts)) {
      const m = new THREE.Mesh(mergeGeometries(list), K[key]);
      m.castShadow = shadow && key !== 'glow' && key !== 'ice'; m.receiveShadow = true; m.name = name;
      grp.push(m);
    }
    this.parts = {};
    return grp;
  }
}
