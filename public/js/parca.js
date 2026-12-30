// Pişmiş çevre parçaları (tools/cevre/): gerçek kayalardan taranmış kayalıklar (Poly Haven, CC0), buz ve dağ evleri.
// Her takım tek atlas (renk + kabartı) ve tek .bin'dir; yalnız o haritada gereken takım indirilir.
import { uFilm } from './features.js';
import { dosya } from './dosya.js';
import * as THREE from 'three';

const depo = new Map();
export function parcaYukle(A, ad, ek = []) {
  A.parcaKul = depo;
  if (!depo.has(ad)) depo.set(ad, Promise.all([
    fetch(dosya(`${ad}.bin`)).then((r) => { if (!r.ok) throw new Error(ad); return r.arrayBuffer(); }), A._t(`${ad}_d.webp`, true, false), A._t(`${ad}_n.webp`, false, false), ...ek.map((e) => A._t(`${ad}_${e}.webp`, true, false)),
  ]).then(([b, d, n, ...x]) => {
    if (!d || !n) throw new Error(ad);
    const u = new Uint32Array(b, 0, 1)[0], bas = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, u))), geo = {};
    for (const p of bas) {
      const g = new THREE.BufferGeometry(), o = 4 + u + p.o, q = new Uint16Array(b, o, p.n * 4), P = new Float32Array(p.n * 3);
      for (let i = 0; i < p.n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = p.lo[k] + (p.hi[k] - p.lo[k]) * q[i * 4 + k] / 65535;
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o + p.n * 8, p.n * 4), 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, o + p.n * 12, p.n * 2), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + p.n * 16, p.i), 1));
      g.computeBoundingSphere(); g.computeBoundingBox(); geo[p.ad] = g;
    }
    d.anisotropy = Math.min(4, d.anisotropy); n.anisotropy = 2;
    return { geo, d, n, ek: x };
  }).catch(() => { depo.delete(ad); return null; }));
  return depo.get(ad);
}

// bu haritada kullanılmayan takımların dokuları ekran kartı belleğinden çıkar (yeniden gerekince kendiliğinden yüklenir)
export function parcaBirak(d, kalan) { if (d) for (const [ad, p] of d) if (!kalan.includes(ad)) p.then((T) => { if (T) for (const t of [T.d, T.n, ...T.ek]) t.dispose(); }); }

// pistte ve ormanda duran kayalar: eski kaya ağlarıyla aynı ölçü (yatayda yarıçap 1, tabanı 0)
export function tasGeo(T, adlar) {
  return adlar.map((k) => { const g = T.geo[k].clone(); g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()), o = 2 / Math.max(s.x, s.z); g.scale(o, o, o * Math.max(1, 0.72 * s.x / s.z)); g.computeBoundingBox(); g.computeBoundingSphere(); return g; });
}

// taranmış kaya: karsız yer haritanın kaya renginde; yakında ince taş dokusu eklenir (atlas tek başına yakında bulanık kalır)
export function kayaMalzeme(T, detay, renk) {
  const m = new THREE.MeshStandardMaterial({ map: T.d, normalMap: T.n, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }), U = { kayaRenk: { value: new THREE.Color(...renk) }, detay: { value: detay } };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = 'uniform vec3 kayaRenk;\nuniform sampler2D detay;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      vec4 tx = texture2D(map, vMapUv); float karK = smoothstep(0.42, 0.62, min(tx.r, tx.g));
      float dt = dot(texture2D(detay, vMapUv * 26.0).rgb, vec3(0.3333)) / 0.30;
      diffuseColor.rgb *= mix(tx.rgb * kayaRenk * mix(1.0, clamp(dt, 0.4, 1.8), 0.55), vec3(0.8, 0.84, 0.9) * tx.b, karK);`);
  };
  m.customProgramCacheKey = () => 'kayalik1';
  return m;
}

// buz: ışık içinden geçiyormuş gibi (ince ve açık renkli yerler kendi mavisiyle hafif parlar), kenarları gökyüzünü yansıtır
// film (uFilm): gerçek donmuş şelale gibi beyaza yakın, hafif mavi
export function buzMalzeme(T) {
  const m = new THREE.MeshStandardMaterial({ map: T.d, normalMap: T.n, normalScale: new THREE.Vector2(1.15, 1.15), roughness: 0.2, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1.15 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFilm = uFilm; sh.fragmentShader = 'uniform float uFilm;\n' + sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float karB = smoothstep(0.62, 0.82, diffuseColor.r); vec3 buzR = diffuseColor.rgb; buzR = mix(buzR, mix(vec3(dot(buzR, vec3(0.3, 0.5, 0.2))), buzR, 0.42) * vec3(0.86, 0.93, 0.95), uFilm); diffuseColor.rgb = mix(buzR, vec3(0.8, 0.84, 0.9) * diffuseColor.b, karB);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.95, karB);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float rimB = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); totalEmissiveRadiance += (1.0 - karB) * ((1.0 - uFilm * 0.7) * buzR * buzR * vec3(0.18, 0.42, 0.55) + buzR * 0.05 + rimB * vec3(0.10, 0.24, 0.32)); }');
  };
  m.customProgramCacheKey = () => 'buzul1';
  return m;
}

// yontulmuş ve kesilmiş kar (saçak, blok, topak); boyali: örnek rengi yalnız blokların üst sırasına püskürtülmüş boya olarak gelir
export function karMalzeme(T, detay, boyali = false) {
  const m = new THREE.MeshStandardMaterial({ map: T.d, normalMap: T.n, normalScale: new THREE.Vector2(1.25, 1.25), roughness: 0.92, metalness: 0, side: boyali ? THREE.FrontSide : THREE.DoubleSide }), U = { detay: { value: detay } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    if (boyali) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vYk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvYk = position.y;');
    sh.fragmentShader = 'uniform sampler2D detay;\n' + (boyali ? 'varying float vYk;\n' : '') + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vec3(0.9, 0.93, 0.97); float ince = texture2D(detay, vMapUv * 9.0).x - 0.5; diffuseColor.rgb *= 1.0 + ince * 0.22;')
      .replace('#include <color_fragment>', boyali ? '#ifdef USE_COLOR\n { float bn = smoothstep(1.60, 1.70, vYk + ince * 0.10) * (1.0 - smoothstep(2.30, 2.40, vYk + ince * 0.10)); diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, bn * clamp(0.62 + ince * 1.5, 0.0, 1.0)); }\n#endif' : '#include <color_fragment>');
  };
  m.customProgramCacheKey = () => 'karlar' + (boyali ? 'B' : '');
  return m;
}
