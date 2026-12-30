// Gerçek 3D karlı ladin: Poly Haven fir_tree_01 (CC0) dalcık dokusundan üretilmiş dal kartları
// (tools/fir_branch.py) ve kabuk dokulu gövde. Kat kat dal halkaları, uca doğru sarkan dallar;
// her dal iki kart (dikey + yatay) ki hem yandan hem yukarıdan hacimli görünsün.
import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// H: ağaç boyu (m). kind: 'fir' ladin (dipten tepeye konik), 'pine' sarıçam (altı çıplak gövde, yayvan ve
// seyrek taç, dallar yukarı kalkık), 'young' genç fidan (dar, sık, karı bol). Dönen: { foliage, trunk } BufferGeometry
export function buildFir(seed, H = 10, detail = 1, kind = 'fir', snowUp = 0) {
  const pine = kind === 'pine', young = kind === 'young';
  const r = rng(seed * 7919 + 13);
  const P = [], N = [], U = [], S = [], I = [];
  const R0 = H * (pine ? 0.25 : young ? 0.24 : 0.3); // dip dal uzunluğu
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
  const step = (pine ? 0.62 : young ? 0.95 : 0.42) / detail;
  let y = H * (pine ? 0.42 : young ? 0.05 : 0.14);
  while (y < H * 0.97) {
    const f = (y - H * 0.1) / (H * 0.9); // 0 dip, 1 tepe
    const nb = Math.max(3, Math.round((7 - f * 3) * Math.min(1, detail)));
    const off = r() * 6.28;
    for (let k = 0; k < nb; k++) {
      const a = off + (k / nb) * 6.28 + (r() - 0.5) * 0.5;
      // çam tacı ortada en geniş, üstte yuvarlak ve düzensiz; ladin dipten uca daralır
      const cr = pine ? Math.sqrt(Math.max(0.05, Math.sin(Math.min(1, (f - 0.33) / 0.67 + 0.18) * 2.85))) * (0.6 + r() * 0.55) : Math.pow(1 - f, 0.95);
      const len = (R0 * cr + 0.35) * (0.85 + r() * 0.3);
      const droop = pine ? 0.12 + r() * 0.35 + (f > 0.85 ? 0.5 : 0) : -0.18 - f * 0.05 - r() * 0.15 + (f > 0.85 ? 0.5 : 0);
      d.set(Math.cos(a), droop, Math.sin(a)).normalize();
      sd.crossVectors(d, up).normalize();               // yatay, dala dik
      hs.crossVectors(sd, d).normalize();               // dala dik, yukarı yakın
      nn.copy(d).multiplyScalar(0.6).add(up).normalize(); // yumuşak hacim ışığı: dışa + yukarı
      o.set(Math.cos(a) * 0.08, y, Math.sin(a) * 0.08);
      const row = r() < 0.5 ? 0 : 1, w = len * (pine ? 0.44 : 0.33) * (detail < 0.75 && snowUp ? 1.35 : 1); // seyrek ağaçta kartlar geniş: siluet dolu kalır
      quad(o, d, hs, len, w, row, snowUp, nn);                // dikey kart (karlı uçlar dokuda)
      quad(o, d, sd, len, w * 1.15, 1 - row, (young ? 1.0 : 0.75) + snowUp * 0.6 + r() * 0.35, nn); // yatay kart: üstü karla örtülü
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
  const trunk = new THREE.CylinderGeometry(pine ? 0.07 : 0.03, H * (pine ? 0.022 : 0.018), H * 0.95, 7, 1, true).translate(0, H * 0.475 - 0.3, 0);
  const tu = trunk.attributes.uv; for (let i = 0; i < tu.count; i++) tu.setXY(i, tu.getX(i) * 2, tu.getY(i) * H * 0.4);
  return { foliage, trunk };
}

// kuru ağaç: yapraksız gövde ve kırık dallar (tek geometri, alfa kesmesi yok, çok ucuz); dalların üstü karlı
export function buildDeadTree(seed, H = 10) {
  const r = rng(seed * 104729 + 7);
  const P = [], N = [], U = [], I = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), ax = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  const limb = (p0, p1, r0, r1, seg) => {
    ax.subVectors(p1, p0).normalize();
    e1.set(Math.abs(ax.y) > 0.9 ? 1 : 0, Math.abs(ax.y) > 0.9 ? 0 : 1, 0).cross(ax).normalize(); e2.crossVectors(ax, e1);
    const base = P.length / 3, L = p0.distanceTo(p1);
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * 6.2832; n.copy(e1).multiplyScalar(Math.cos(t)).addScaledVector(e2, Math.sin(t));
      P.push(p0.x + n.x * r0, p0.y + n.y * r0, p0.z + n.z * r0, p1.x + n.x * r1, p1.y + n.y * r1, p1.z + n.z * r1);
      N.push(n.x, n.y, n.z, n.x, n.y, n.z); U.push(i / seg * 2, 0, i / seg * 2, L);
      if (i < seg) { const q = base + i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
  };
  const lx = (r() - 0.5) * H * 0.08, lz = (r() - 0.5) * H * 0.08;
  limb(a.set(0, -0.3, 0), b.set(lx, H * 0.8, lz), H * 0.019, H * 0.006, 7);
  for (let k = 0; k < 20; k++) {
    const f = 0.22 + 0.56 * (k / 19), t = k * 2.4 + r(), L = H * (0.2 - f * 0.13) * (0.35 + r() * 0.85);
    a.set(lx * f, H * f, lz * f); b.set(a.x + Math.cos(t) * L, a.y + L * (0.05 + r() * 0.45), a.z + Math.sin(t) * L);
    limb(a, b, H * 0.006 * (1.2 - f), 0.012, 3);
    if (L > H * 0.08) { const m = a.clone().lerp(b, 0.55), c = m.clone().add(new THREE.Vector3(Math.cos(t + 0.8) * L * 0.4, L * 0.25, Math.sin(t + 0.8) * L * 0.4)); limb(m, c, H * 0.0025, 0.008, 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeBoundingSphere();
  return g;
}

// ağaç ve kaya dibinde biriken kar (yarıçap 1 birim = engelin gövdesi). Yerel -z yokuş yukarı: orada yüksek ve dik,
// arkada (aşağı tarafta) alçak ve uzun kuyruk. Orta kısmı engelin içinde kalır, dışı saydamlaşarak piste karışır
export function buildSnowPile() {
  const PR = [[0, 0.3], [0.55, 0.32], [0.9, 0.33], [1.08, 0.3], [1.25, 0.15], [1.45, 0.04], [1.75, 0]], AL = [1, 1, 1, 1, 0.9, 0.5, 0], K = 22, P = [], U = [], I = [], C = [];
  // engele değen yer mavimsi gölgede, tepe parlak
  const RK = [[0.6, 0.72, 0.9], [0.6, 0.72, 0.9], [0.8, 0.88, 1], [1.12, 1.1, 1.08], [0.92, 0.96, 1.02], [0.74, 0.84, 0.97], [0.85, 0.92, 1]];
  for (let k = 0; k <= K; k++) {
    const t = (k % K) / K * 6.2832, sn = Math.sin(t), yuk = Math.max(0, -sn), alt = Math.max(0, sn);
    const w = 1 + 0.09 * Math.sin(t * 3 + 1) + 0.06 * Math.sin(t * 7), uz = 0.12 * yuk + 0.45 * alt * alt, hh = (1 + 0.4 * yuk - 0.25 * alt) * (1 + 0.16 * Math.sin(t * 4 + 0.6) + 0.1 * Math.sin(t * 9));
    PR.forEach(([q, y], j) => {
      const r = q * (1 + (w - 1 + uz) * Math.min(1, Math.max(0, (q - 0.6) / 0.8))), kaba = Math.sin((k % K) * 12.9898 + j * 78.233) * 43758.5453, top = 1 + (j > 1 && j < 6 ? (kaba - Math.floor(kaba) - 0.5) * 0.5 : 0); // topak topak
      P.push(Math.cos(t) * r, y > 0 ? y * (j ? hh * top : 1) : y, sn * r); U.push(Math.cos(t) * r * 0.4, sn * r * 0.4); C.push(...RK[j], AL[j]);
    });
  }
  const M = PR.length;
  for (let k = 0; k < K; k++) for (let j = 0; j < M - 1; j++) { const a = k * M + j, b = a + M; if (j) I.push(a, b, a + 1); I.push(b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setIndex(I); g.computeVertexNormals();
  if (g.attributes.normal.getY(M + 1) < 0) { I.reverse(); g.setIndex(I); g.computeVertexNormals(); }
  const nr = g.attributes.normal;
  for (let j = 0; j < M; j++) { // dikişteki iki köşenin normali aynı
    const x = nr.getX(j) + nr.getX(K * M + j), y = nr.getY(j) + nr.getY(K * M + j), z = nr.getZ(j) + nr.getZ(K * M + j), l = Math.hypot(x, y, z) || 1;
    for (const k of [0, K]) nr.setXYZ(k * M + j, x / l, y / l, z / l);
  }
  // dış kenarın normali düz: yığın çevresindeki karla aynı ışığı alır, kenar çizgisi görünmez
  for (let k = 0; k <= K; k++) nr.setXYZ(k * M + M - 1, 0, 1, 0);
  return g;
}

// dal kartı malzemesi: alfa kesmeli, çift yüzlü; yatay kartların üstü karla örtülür,
// arka yüz (gölge tarafı) hafif koyu ve mavimsi
// sway: rüzgârda hafif sallanma (köşe gölgelendiricisinde, yüke etkisi yok denecek kadar az)
export const firWind = { value: 0 };
// kamera ile kayakçı arasına giren dallar noktalı seyrelerek açılır: virajda ağaç görüşü kapatmaz.
// xyz: kayakçının kameraya göre yeri, w: açıklık (0 kapalı)
export const firGoz = { value: new THREE.Vector4(0, 0, -5, 0) };
const GOZ = `float goz(vec3 p) { float zk = max(0.05, -p.z), zs = max(1.0, -uGoz.z), aci = length(p.xy / zk - uGoz.xy / zs);
  float kz = clamp(uGoz.w - 1.0, 0.0, 1.0); // çarpma: kayakçının içinde durduğu ağaç da açılır
  return min(uGoz.w, 1.0) * max(smoothstep(0.5 + 0.35 * kz, 0.3 + 0.2 * kz, aci) * smoothstep(zs + 0.5 + 3.5 * kz, zs - 0.3 + 2.5 * kz, zk), smoothstep(3.2, 2.0, length(p))) * (1.0 - 0.3 * kz); }`;
// dalda köşe başına hesaplanır (yüzlerce küçük kart, ucuz); gövdenin köşeleri 10 m arayla durduğundan pikselde
const gozAc = (sh, govde) => {
  sh.uniforms.uGoz = firGoz;
  if (!govde) sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform vec4 uGoz; varying float vGoz;\n${GOZ}`)
    .replace('#include <project_vertex>', '#include <project_vertex>\nvGoz = goz(mvPosition.xyz);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${govde ? 'uniform vec4 uGoz;\n' + GOZ : 'varying float vGoz;'}`)
    .replace('#include <map_fragment>', `${govde ? 'float vGoz = goz(-vViewPosition);' : ''}
      #ifndef ON_RENK
      if (vGoz > 0.01 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vGoz * 1.3) discard;
      #endif
      #include <map_fragment>`);
};
// yeni ladin (agac.js): vSnow iç gölgedir; dalın altından bakınca üstteki kar görünmez
const LADIN = `{ vec2 dx = dFdx(vMapUv) * vec2(1024.0, 1536.0), dy = dFdy(vMapUv) * vec2(1024.0, 1536.0);
          diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))) * 0.34; }
        { float karL = smoothstep(0.30, 0.62, diffuseColor.r);
          if (gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb * vSnow, vec3(0.76, 0.85, 0.98) * min(1.0, vSnow * 0.5 + 0.55), karL);
          else diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.095, 0.055), smoothstep(0.12, 0.26, diffuseColor.r)) * vSnow * 0.8; }`;
export function firMaterials(branchTex, barkTex, sway = false, ladin = false) {
  const foliage = new THREE.MeshStandardMaterial({ map: branchTex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, color: new THREE.Color(0.9, 0.95, 0.9) });
  if (sway) foliage.defines = { ...foliage.defines, FIR_SWAY: '' };
  foliage.userData.onGecis = true; // perf.js onGecis: yaprak önce yalnız derinliğe, sonra tek kat renkle çizilir
  foliage.onBeforeCompile = (sh) => {
    gozAc(sh);
    sh.uniforms.uWind = firWind;
    // iki geçişin köşe konumları bit bit aynı çıksın (derinlik eşitliği sınaması buna dayanır)
    sh.vertexShader = ('invariant gl_Position;\n' + sh.vertexShader)
      .replace('#include <common>', '#include <common>\nattribute float aSnow; varying float vSnow; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSnow = aSnow;
#if defined(FIR_SWAY) && defined(USE_INSTANCING)
  { float ph = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.09, hh = position.y * 0.1;
    float rr = length(position.xz);
    transformed.xz += vec2(0.8, 0.6) * (sin(uWind * 1.3 + ph) + 0.4 * sin(uWind * 3.1 + ph * 2.0)) * 0.11 * hh * hh;
    transformed.y += sin(uWind * 2.2 + ph + position.x * 1.7 + position.z * 1.3) * 0.035 * rr; }
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <alphatest_fragment>', '#ifndef ON_RENK\n#include <alphatest_fragment>\n#endif\n#ifdef ON_GECIS\n  gl_FragColor = vec4(0.0); return;\n#endif')
      .replace('#include <common>', '#include <common>\nvarying float vSnow;')
      .replace('#include <lights_physical_fragment>', ladin ? '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.3; material.specularF90 = 0.12;' : '#include <lights_physical_fragment>') // iğneler alçak güneşte sarı parlamasın
      .replace('#include <map_fragment>', `#include <map_fragment>
${ladin ? LADIN : `{ vec2 dx = dFdx(vMapUv) * vec2(1024.0, 512.0), dy = dFdy(vMapUv) * vec2(1024.0, 512.0); // uzakta dal incelip delik deşik olmasın
          diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))) * 0.3; }
        { vec2 q = vMapUv * vec2(9.0, 5.0);
          // kar kümeleri: dal boyunca yumuşak lekeler (iğne iğne serpinti değil), uca doğru azalır
          float n = sin(q.x * 1.7 + sin(q.y * 2.3) * 1.5) * sin(q.y * 3.1 + q.x * 0.6) * 0.5 + 0.5;
          float s = vSnow * smoothstep(0.25, 1.0, n) * (1.0 - smoothstep(0.75, 1.0, vMapUv.x)) * 0.5;
          if (!gl_FrontFacing) s *= 0.3;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0), clamp(s, 0.0, 1.0)); }`}`);
  };
  if (ladin) foliage.customProgramCacheKey = () => 'ladin' + ('FIR_SWAY' in (foliage.defines || {}));
  const trunk = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.95, metalness: 0, color: 0x8a8070 });
  trunk.onBeforeCompile = (sh) => gozAc(sh, true);
  return { foliage, trunk };
}
