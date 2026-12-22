// Gerçek 3D karlı ladin: Poly Haven fir_tree_01 (CC0) dalcık dokusundan üretilmiş dal kartları
// (tools/fir_branch.py) ve kabuk dokulu gövde. Kat kat dal halkaları, uca doğru sarkan dallar;
// her dal iki kart (dikey + yatay) ki hem yandan hem yukarıdan hacimli görünsün.
import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// H: ağaç boyu (m). Dönen: { foliage, trunk } BufferGeometry
export function buildFir(seed, H = 10, detail = 1) {
  const r = rng(seed * 7919 + 13);
  const P = [], N = [], U = [], S = [], I = [];
  const R0 = H * 0.3; // dip dal uzunluğu
  const quad = (o, dir, side, len, wid, row, snow, nrm) => {
    // o: dal kökü, dir: dal yönü (birim), side: kartın genişlik ekseni (birim)
    // atlas: üst yarı dal 0, alt yarı dal 1 (doku yukarıdan aşağı); s=-1 kartın alt kenarı
    const b = P.length / 3, vB = 1 - (row + 1) * 0.5, vT = 1 - row * 0.5;
    for (const [u, s] of [[0, -1], [1, -1], [1, 1], [0, 1]]) {
      P.push(o.x + dir.x * len * u + side.x * wid * s, o.y + dir.y * len * u + side.y * wid * s, o.z + dir.z * len * u + side.z * wid * s);
      N.push(nrm.x, nrm.y, nrm.z); U.push(u, s < 0 ? vB : vT); S.push(snow);
    }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), sd = new THREE.Vector3(), hs = new THREE.Vector3(), nn = new THREE.Vector3(), o = new THREE.Vector3();
  const step = 0.36 / detail;
  let y = H * 0.14;
  while (y < H * 0.97) {
    const f = (y - H * 0.1) / (H * 0.9); // 0 dip, 1 tepe
    const nb = Math.max(3, Math.round((8 - f * 3.5) * Math.min(1, detail)));
    const off = r() * 6.28;
    for (let k = 0; k < nb; k++) {
      const a = off + (k / nb) * 6.28 + (r() - 0.5) * 0.5;
      const len = (R0 * Math.pow(1 - f, 0.95) + 0.35) * (0.85 + r() * 0.3);
      const droop = -0.18 - f * 0.05 - r() * 0.15 + (f > 0.85 ? 0.5 : 0);
      d.set(Math.cos(a), droop, Math.sin(a)).normalize();
      sd.crossVectors(d, up).normalize();               // yatay, dala dik
      hs.crossVectors(sd, d).normalize();               // dala dik, yukarı yakın
      nn.copy(d).multiplyScalar(0.6).add(up).normalize(); // yumuşak hacim ışığı: dışa + yukarı
      o.set(Math.cos(a) * 0.08, y, Math.sin(a) * 0.08);
      const row = r() < 0.5 ? 0 : 1, w = len * 0.33;
      quad(o, d, hs, len, w, row, 0.0, nn);                // dikey kart (karlı uçlar dokuda)
      quad(o, d, sd, len, w * 1.15, 1 - row, 0.75 + r() * 0.35, nn); // yatay kart: üstü karla örtülü
    }
    y += step * (0.85 + r() * 0.3) * (1 - f * 0.35);
  }
  // tepe filizi
  for (let k = 0; k < 3; k++) {
    const a = k * 2.09;
    d.set(Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25).normalize();
    sd.set(-Math.sin(a), 0, Math.cos(a));
    o.set(0, H * 0.9, 0);
    quad(o, d, sd, H * 0.12, H * 0.025, k % 2, 0.3, up);
  }
  const foliage = new THREE.BufferGeometry();
  foliage.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  foliage.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  foliage.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  foliage.setAttribute('aSnow', new THREE.Float32BufferAttribute(S, 1));
  foliage.setIndex(I);
  foliage.computeBoundingSphere();
  const trunk = new THREE.CylinderGeometry(0.03, H * 0.018, H * 0.95, 7, 1, true).translate(0, H * 0.475 - 0.3, 0);
  const tu = trunk.attributes.uv; for (let i = 0; i < tu.count; i++) tu.setXY(i, tu.getX(i) * 2, tu.getY(i) * H * 0.4);
  return { foliage, trunk };
}

// dal kartı malzemesi: alfa kesmeli, çift yüzlü; yatay kartların üstü karla örtülür,
// arka yüz (gölge tarafı) hafif koyu ve mavimsi
export function firMaterials(branchTex, barkTex) {
  const foliage = new THREE.MeshStandardMaterial({ map: branchTex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, color: new THREE.Color(0.9, 0.95, 0.9) });
  foliage.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSnow; varying float vSnow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnow = aSnow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSnow;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 q = vMapUv * vec2(9.0, 5.0);
          // kar kümeleri: dal boyunca yumuşak lekeler (iğne iğne serpinti değil), uca doğru azalır
          float n = sin(q.x * 1.7 + sin(q.y * 2.3) * 1.5) * sin(q.y * 3.1 + q.x * 0.6) * 0.5 + 0.5;
          float s = vSnow * smoothstep(0.3, 0.6, n) * (1.0 - smoothstep(0.75, 1.0, vMapUv.x)) * 1.25;
          if (!gl_FrontFacing) s *= 0.3;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0), clamp(s, 0.0, 1.0)); }`);
  };
  const trunk = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.95, metalness: 0, color: 0x8a8070 });
  return { foliage, trunk };
}
