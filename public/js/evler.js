// Pişmiş dağ evleri (tools/cevre/ev.py): taş temel, kütük duvar, balkon, kalın karlı çatı. Bütün evler tek atlas, tür başına tek çizim.
import * as THREE from 'three';
import { parcaYukle } from './parca.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
// yarım en ve derinlik, tabela, kapı ve baca yeri (ölçek 1 iken, +z piste bakar)
export const EV = { dagevi: { w: 3.8, d: 3.3, tabela: [0, 2.7, 4.66], kapi: [-1.3, 3.6], baca: [1.9, 8.5, -1.2] }, kulube: { w: 2.7, d: 2.4, tabela: [0, 2.75, 4.1], kapi: [0, 4.4], baca: [-1.3, 5.9, -1.0] } };

// evin oturduğu yükseklik: taş temel yamaca gömülür, ön yüz karın altında kalmaz
export function evY(hAt, x, z, yaw, k, tur) {
  const E = EV[tur], c = Math.cos(yaw), s = Math.sin(yaw), F = (lx, lz) => hAt(x + c * lx + s * lz, z - s * lx + c * lz), w = E.w * k, d = E.d * k;
  return Math.max(Math.min(F(-w, d), F(w, d), F(-w, -d), F(w, -d)) + 0.2 * k, F(0, d + 0.8) - 0.25 * k);
}
export const evEkle = (g, e) => { (g.userData.evler ||= []).push(e); };

export function evMalzeme(T) {
  const m = new THREE.MeshStandardMaterial({ map: T.d, normalMap: T.n, roughness: 0.88, metalness: 0 });
  m.userData.U = { sicak: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEv = position;');
    // saçak altındaki lambalar: ön cephe, balkon ve kapı önü sıcak ışık alır
    sh.fragmentShader = 'uniform float sicak;\nvarying vec3 vEv;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (sicak > 0.0) { vec3 a = (vEv - vec3(clamp(vEv.x, -2.4, 2.4), 3.5, 4.0)) * vec3(0.8, 0.62, 0.8), b = (vEv - vec3(-0.9, 1.5, 4.0)) * vec3(0.7, 0.8, 0.9); float yn = smoothstep(-3.6, 2.6, vEv.z); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.56, 0.24) * sicak * yn * (1.0 / (1.0 + dot(a, a) * 1.3) + 0.5 / (1.0 + dot(b, b) * 1.6)); }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { float kr = smoothstep(0.30, 0.42, min(diffuseColor.r, diffuseColor.g)) * smoothstep(0.86, 0.96, diffuseColor.r / max(diffuseColor.b, 0.01)); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.88, 0.94), kr); }');
  };
  m.customProgramCacheKey = () => 'evler2';
  return m;
}
// isik: pencerelerin parlaklığı (gece yüksek)
export function evleriKur(g, A, isik) {
  const L = g.userData.evler; if (!L || !L.length) return null;
  return parcaYukle(A, 'evler').then((T) => {
    if (!T) return;
    const M = A.evMat ||= evMalzeme(T), C = new THREE.MeshBasicMaterial({ map: T.d, color: new THREE.Color(isik, isik * 0.94, isik * 0.86), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    M.userData.U.sicak.value = isik > 2 ? 0.75 : isik > 1.2 ? 0.3 : 0.08;
    for (const tur of new Set(L.map((e) => e.tur))) {
      const E = L.filter((e) => e.tur === tur);
      for (const [geo, mat] of [[T.geo[tur], M], [T.geo[tur + '_cam'], C]]) {
        if (!geo) continue;
        const im = new THREE.InstancedMesh(geo, mat, E.length); E.forEach((e, i) => im.setMatrixAt(i, m4.compose(V.set(e.x, e.y, e.z), q.setFromAxisAngle(UP, e.yaw), S.set(e.k, e.k, e.k))));
        im.castShadow = mat === M; im.receiveShadow = mat === M; im.name = mat === M ? 'pisEv' : 'pisEvCam'; im.computeBoundingSphere(); g.add(im);
      }
    }
  });
}
