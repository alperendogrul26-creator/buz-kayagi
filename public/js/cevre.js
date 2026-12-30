// Haritaların pist çevresi: her haritanın kendine has kenar parçaları (yalnız görüntü, fizik değişmez).
// Kartalkaya kayalık, Kar Parkı kar blokları ve bayraklar, Sarıkamış sarıçam ve odun yığınları, Palandöken saçaklı kar tepeleri,
// Kanyon yüksek kızıl duvarlar, Uludağ ışıklı kulübe ve fenerler, Tipi sivri kaya dişleri, Erciyes mavi buz duvarları.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { duvarPlani, duvarIci, duvarKur } from './duvar.js';
import { addSnowCap } from './assets.js';
import { clothMaterial, featherGeo } from './gear.js';
import { Kit } from './kit.js';
import { addFarIndex } from './perf.js';
import { parcaYukle, kayaMalzeme, buzMalzeme } from './parca.js';
import { kayalikYeri, parcaDiz } from './kayalik.js';

// [parça, en, boy, derinlik (m), en az ve en çok ölçek, sıklık, dikey uzatma]
const KAYA = { liste: [['duvar', 20.2, 7.2, 6.5, 1.15, 1.7, 5], ['yar', 10.2, 10.5, 5.2, 0.95, 1.4, 3], ['kat', 4.9, 3.6, 3.8, 1.9, 2.5, 0.8]], alcak: [['kat', 4.9, 3.6, 3.8, 1.1, 1.5, 3], ['tas', 2.5, 1.9, 2.5, 1.5, 2.2, 3], ['duvar', 20.2, 7.2, 6.5, 0.55, 0.7, 2]] };
const BUZ = { takim: 'buzul', liste: [['selale', 14, 9, 3, 1.0, 1.45, 4], ['perde', 18, 6.5, 3, 1.0, 1.5, 3], ['kule', 5, 11, 3, 0.8, 1.15, 2]], alcak: [['kume', 7, 3.5, 2.5, 0.9, 1.25, 4], ['perde', 18, 6.5, 3, 0.5, 0.62, 2]], sik: 0.82 };
const DIS = { liste: [['yar', 10.2, 10.5, 5.2, 0.75, 1.45, 5, 1.2], ['duvar', 20.2, 7.2, 6.5, 0.9, 1.3, 3, 1.45]], sik: 0.62, alcak: [['yar', 10.2, 10.5, 5.2, 0.4, 0.55, 3, 1.2], ['tas', 2.5, 1.9, 2.5, 1.5, 2.4, 3, 1.2]] };

// orman: çevre ağacı oranlarının çarpanı; cam: sarıçam payı
export const CEVRE = {
  kartal: { duvar: 'kaya', yogun: 1, agac: true, parca: KAYA },
  kanyon: { duvar: 'kaya', yogun: 1.8, boy: 1.4, parca: { ...KAYA, liste: KAYA.liste.slice(0, 2), yakin: 1.9 } },
  firtina: { duvar: 'dis', yogun: 1.3, boy: 1.25, ton: 0.85, parca: DIS },
  buzul: { duvar: 'buz', yogun: 1.5, parca: BUZ },
  zirve: { duvar: 'kar', yogun: 1.5, boy: 0.62 },
  park: { ozel: park },
  orman: { ozel: odun, orman: 1.35, cam: 0.7 },
  yilan: { ozel: gece },
};
export const cevresi = (track) => CEVRE[track.map.id] || CEVRE.kartal;

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler(0, 0, 0, 'YXZ');
const rand = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// plan: yerler seçilir, üstlerinde ağaç ve taş kalmasın diye listeler süzülür. dönen: kur(g, A, kaya rengi, ...) işlevi
export function cevrePlani(track, hAt, dolu, liftYan, forest, listeler) {
  const C = cevresi(track), sil = (ic) => { for (const l of [forest, ...listeler]) { let n = 0; for (const t of l) if (!ic(t.x, t.z)) l[n++] = t; l.length = n; } };
  if (C.ozel) return C.ozel(track, hAt, dolu, liftYan, sil, forest);
  const plan = duvarPlani(track, dolu, liftYan, C); sil(duvarIci(track, plan));
  if (C.parca) { // pişmiş parçalardan kurulan kayalıklar
    const P = plan.map((p) => kayalikYeri(track, hAt, p, C.parca, { boy: C.boy ? 1 + (C.boy - 1) * 0.5 : 1, agacli: !!C.agac }));
    for (const p of P) for (const t of p.agac) forest.push({ ...t, off: 20, near: true, kind: t.s > 0.8 ? 'pine' : 'fir' });
    return (g, A, K, addCells) => {
      if (!P.length) return; g.userData.cevre = plan.map((p) => [track.samples[Math.round((p.a + p.b) / 2) - 4].d, p.side, 9]);
      const kar = (A.parcaKar ||= new THREE.MeshStandardMaterial({ vertexColors: true, map: A.snowDiff, normalMap: A.snowNor, roughness: 0.92, metalness: 0 })), t = C.ton || 1;
      for (const p of P) { const m = new THREE.Mesh(p.geo, kar); m.name = 'yamac'; m.castShadow = m.receiveShadow = true; g.add(m); }
      const buz = C.parca.takim === 'buzul'; g.userData.parca = C.parca.takim || 'kayalik';
      return parcaYukle(A, C.parca.takim || 'kayalik').then((T) => {
        if (!T) return; for (const k in T.geo) { addFarIndex(T.geo[k], 14); T.geo[k].userData.uzakR = 75; } if (buz) return parcaDiz(P.flatMap((p) => p.parca), T, A.buzulMat ||= buzMalzeme(T), 'kayalik', (im) => addCells(g, im, 180)); const M = (A.kayalikMat ||= kayaMalzeme(T, A.rockDiff, [1, 1, 1])); M.userData.U.kayaRenk.value.setRGB(K[0] * t, K[1] * t, K[2] * t);
        parcaDiz(P.flatMap((p) => p.parca), T, M, 'kayalik', (im) => addCells(g, im, 180));
      });
    };
  }
  for (const p of plan) { Object.assign(p, duvarKur(track, hAt, p, C.duvar, !!C.agac)); for (const t of p.agac) forest.push({ ...t, off: 20, near: true, kind: t.s > 0.75 ? 'pine' : 'fir' }); }
  return (g, A, K) => {
    if (!A.cliffDiff || !plan.length) return; g.userData.cevre = plan.map((p) => [track.samples[p.a].d, p.side, Math.round(p.H)]);
    const M = A.duvarMat ||= {}, t = C.ton || 1;
    if (C.duvar === 'buz') M.buz ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0, emissive: 0x06324a, emissiveIntensity: 0.4 });
    else if (C.duvar === 'kar') M.kar ||= new THREE.MeshStandardMaterial({ vertexColors: true, map: A.snowDiff, normalMap: A.snowNor, roughness: 0.92, metalness: 0 });
    else { M.kaya ||= addSnowCap(new THREE.MeshStandardMaterial({ map: A.cliffDiff, normalMap: A.cliffNor, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.93, metalness: 0 }), 0.62, 0.15, true, true); M.kaya.color.setRGB(0.92 * K[0] * t, 0.94 * K[1] * t, K[2] * t); }
    for (const p of plan) { const m = new THREE.Mesh(p.geo, M[C.duvar] || M.kaya); m.name = 'duvar'; m.castShadow = m.receiveShadow = true; g.add(m); }
  };
}

const yerler = (track, ara, r, secim) => { // piste göre yer listesi: { s, i, sd }
  const L = []; for (let i = Math.round((track.startD + 50) / 2); i < Math.round((track.finishD - 60) / 2); i += Math.round(ara * (0.7 + r() * 0.6) / 2)) { const o = secim(track.samples[i], i); if (o) L.push(o); } return L;
};
const nokta = (s, lat) => [s.x + s.nx * lat, s.z + s.nz * lat];
const yakinmi = (L, R) => (x, z) => L.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < R * R);

// ---------------- Kar Parkı: üst üste dizilmiş kar blokları, aralarda renkli yelken bayraklar ----------------
function park(track, hAt, dolu, liftYan, sil) {
  const plan = duvarPlani(track, dolu, liftYan, { yogun: 1.25 }), S0 = track.samples, half = track.half, r = rand(track.N * 17 + 3), blok = [], bayrak = [];
  const RENK = [0xff3d6e, 0x2a78ff, 0xffc21a, 0x22b573], pas = [0xff7f9f, 0x6fa6ff, 0xffcf5a, 0x63cf9f];
  sil(duvarIci(track, plan.map((p) => ({ ...p, alcak: true }))));
  plan.forEach((p, pi) => {
    const kat0 = p.side === liftYan ? 3 : 4, HB = 1.45, lat = p.side * (half + 5.8), boya = pas[pi % 4];
    // sıralar yokuşu izler: tabanın yüksekliği komşu örneklerle yumuşatılır, blok eğime yatar
    const yer = (i) => { let y = 0; for (let m = -2; m <= 2; m++) { const q = S0[Math.max(0, Math.min(track.N - 1, i + m))], [x, z] = nokta(q, lat), [u, w] = nokta(q, lat - p.side * 2); y += Math.max(hAt(x, z), hAt(u, w)); } return y / 5; };
    for (let j = -1; j < kat0; j++) for (let k = p.a + (j & 1 ? 0.8 : 0); k < p.b; k += 1.62) {
      const uc = Math.min(k - p.a, p.b - k); if (uc < Math.max(0, j) * 2.2) continue; // uçlarda basamak basamak iner
      if (j === kat0 - 1 && Math.floor((k - p.a) / 3.24) % 2) continue; // üst sıra mazgallı
      const i = Math.floor(k), f = k - i, a = S0[i], b = S0[i + 1], [x0, z0] = nokta(a, lat), [x1, z1] = nokta(b, lat), x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, y0 = yer(i), y1 = yer(i + 1);
      blok.push({ x, z, y: y0 + (y1 - y0) * f - 0.1 + (j + 0.5) * HB, e: -Math.atan2(y1 - y0, Math.hypot(x1 - x0, z1 - z0)), a: Math.atan2(x1 - x0, z1 - z0) , c: j === kat0 - 2 ? boya : r() < 0.35 ? 0xa9bfe0 : r() < 0.5 ? 0xbfd0ea : 0xd3e0f3, w: 3.1 * (0.97 + r() * 0.05), g: (r() - 0.5) * 0.35 });
    }
    for (const k of [p.a - 3, p.b + 3]) for (let j = 0; j < 3; j++) { const s = S0[Math.max(0, Math.min(track.N - 1, k + (j - 1) * 2))], [x, z] = nokta(s, p.side * (half + 4.6 + j * 0.9)); if (!dolu(x, z)) bayrak.push({ x, z, a: Math.atan2(s.tx, s.tz), c: RENK[(pi + j) % 4] }); }
  });
  return (g, A, K, addCells) => {
    if (!blok.length) return; g.userData.cevre = plan.map((p) => [track.samples[p.a].d, p.side, 4]);
    const geo = new THREE.BoxGeometry(2, 1.41, 1, 2, 2, 2); { const P = geo.attributes.position, N = geo.attributes.normal; for (let i = 0; i < P.count; i++) { const n = [P.getX(i), P.getY(i) / 0.705, P.getZ(i) / 0.5]; V.set(...n); const m = Math.max(...n.map(Math.abs)), kose = n.filter((v) => Math.abs(v) > 0.9).length; if (m > 0.9 && kose > 1) { P.setXYZ(i, P.getX(i) * 0.94, P.getY(i) * 0.92, P.getZ(i) * 0.96); N.setXYZ(i, N.getX(i) + n[0] * 0.6, N.getY(i) + n[1] * 0.6, N.getZ(i) + n[2] * 0.6); } } geo.normalizeNormals(); }
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: A.snowDiff, normalMap: A.snowNor, roughness: 0.92, metalness: 0 }), blok.length), c = new THREE.Color();
    blok.forEach((b, k) => { q.setFromEuler(E.set(b.e, b.a, 0)); im.setMatrixAt(k, m4.compose(V.set(b.x + Math.cos(b.a) * b.g, b.y, b.z - Math.sin(b.a) * b.g), q, S.set(1, 1, b.w))); im.setColorAt(k, c.set(b.c)); });
    im.castShadow = im.receiveShadow = true; im.name = 'karBlok'; addCells(g, im, 160);
    const fm = new THREE.InstancedMesh(featherGeo(), clothMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 0.13, 4.2), bayrak.length);
    bayrak.forEach((b, k) => { q.setFromAxisAngle(UP, b.a + Math.PI / 2); fm.setMatrixAt(k, m4.compose(V.set(b.x, hAt(b.x, b.z) - 0.1, b.z), q, S.set(1.5, 1.5, 1.5))); fm.setColorAt(k, c.set(b.c)); });
    fm.castShadow = true; fm.name = 'parkBayrak'; addCells(g, fm, 250);
  };
}

// ---------------- Sarıkamış: karlı odun yığınları ve kütükler (sarıçam payı dünya kodunda artar) ----------------
function odun(track, hAt, dolu, liftYan, sil) {
  const r = rand(track.N * 23 + 5), half = track.half;
  const L = yerler(track, 62, r, (s) => { const sd = r() < 0.5 ? -1 : 1, [x, z] = nokta(s, sd * (half + 7.5 + r() * 2.5)); return dolu(x, z) ? null : { x, z, d: s.d, a: Math.atan2(s.tx, s.tz) + Math.PI / 2 + sd * (0.35 + r() * 0.35), sd, k: 1.05 + r() * 0.4 }; });
  sil(yakinmi(L, 7));
  return (g, A) => {
    if (!L.length) return;
    g.userData.cevre = L.map((p) => [p.d, p.sd, 2]);
    const k = new Kit(), R = 0.3, uz = 5.2; k.at(0, 0, 0, 0);
    [6, 5, 4, 3].forEach((n, j) => { for (let i = 0; i < n; i++) { const geo = new THREE.CylinderGeometry(R, R * 1.06, uz * (0.94 + ((i * 7 + j * 3) % 5) * 0.03), 9, 1).rotateX(Math.PI / 2); k.add('wood', geo, (x, y, z) => (Math.abs(z) > uz * 0.465 && Math.hypot(x - (i - (n - 1) / 2) * R * 2.04, y - R - j * R * 1.76) < R * 0.96 ? [1.5, 1.08, 0.68] : [0.95, 0.62, 0.42]), (i - (n - 1) / 2) * R * 2.04, R + j * R * 1.76, 0); } });
    for (const sx of [-1, 1]) for (const sz of [-1.6, 1.6]) k.cyl('wood', 0.07, 0.08, 2.5, 6, sx * 2.0, 1.15, sz, 0x6b4a32);
    k.snowSlab(2.4, uz * 0.96, 0.42, 0, R + 3 * R * 1.76 + R * 0.62, 0, 3); k.snowSlab(6.2, uz * 1.35, 0.34, 0, -0.06, 0, 8);
    for (const m of k.build(A, 'odunYigini')) {
      const im = new THREE.InstancedMesh(m.geometry, m.material, L.length);
      L.forEach((p, i) => { q.setFromAxisAngle(UP, p.a); im.setMatrixAt(i, m4.compose(V.set(p.x, hAt(p.x, p.z) - 0.12, p.z), q, S.set(p.k, p.k, p.k))); });
      im.castShadow = im.receiveShadow = true; im.name = 'odunYigini'; im.computeBoundingSphere(); g.add(im);
    }
  };
}

// ---------------- Uludağ gece: penceresi ışıklı kulübeler, sıcak fenerler, ışık dizili ağaçlar ----------------
function gece(track, hAt, dolu, liftYan, sil, forest) {
  const r = rand(track.N * 29 + 11), half = track.half, ev = [], S0 = track.samples;
  yerler(track, 105, r, (s, i) => {
    const sd = r() < 0.6 ? -liftYan : liftYan, uz = sd === liftYan ? 27 : 13;
    for (let k = 0, n = 1 + Math.floor(r() * 3); k < n; k++) { const t = S0[Math.min(track.N - 1, i + k * 6)], [x, z] = nokta(t, sd * (half + uz + r() * 5 + (k % 2) * 7)); if (!dolu(x, z) && !yakinmi(ev, 9)(x, z)) ev.push({ x, z, d: t.d, sd, a: Math.atan2(-t.nx * sd, -t.nz * sd) + (r() - 0.5) * 0.4, k: 0.9 + r() * 0.35 }); }
    return null;
  });
  const fener = []; for (let d = track.startD + 40, k = 0; d < track.finishD - 40; d += 23, k++) { const s = S0[Math.round(d / 2)], [x, z] = nokta(s, (k % 2 ? 1 : -1) * (half + 3.2)); if (!dolu(x, z)) fener.push({ x, z }); }
  sil(yakinmi(ev, 8.5));
  const susler = forest.filter((t) => t.near && t.off < 24 && t.kind !== 'dead' && t.kind !== 'young').filter(() => r() < 0.45);
  return (g, A, K, addCells, dotTex) => {
    const c = new THREE.Color(), hale = [], haleR = [];
    g.userData.cevre = ev.map((p) => [p.d, p.sd, 5]);
    if (ev.length) {
      const k = new Kit(), tas = 0x59524c, ahsap = 0x7a4c30, cam = [3.2, 1.9, 0.75]; k.at(0, 0, 0, 0);
      k.box('stone', 6.2, 1.6, 5.2, 0, 0.1, 0, tas); k.box('wood', 5.8, 2.7, 4.8, 0, 2.2, 0, ahsap);
      const ucgen = new THREE.CylinderGeometry(0.01, 3.38, 1.9, 4, 1).rotateY(Math.PI / 4).scale(1.21, 1, 1); k.add('wood', ucgen, ahsap, 0, 4.4, 0); // çatı altı
      for (const y of [-1, 1]) k.add('snow', new THREE.BoxGeometry(6.9, 0.5, 3.6), 0xf0f5ff, 0, 4.75, y * 1.5, y * 0.62);
      k.box('wood', 6.6, 0.16, 0.2, 0, 3.72, 2.95, 0x4a2c1a); k.box('stone', 0.8, 2.2, 0.8, 1.7, 5.6, -0.7, tas); k.snowSlab(1, 1, 0.3, 1.7, 6.7, -0.7, 2);
      for (const x of [-1.75, 1.75]) { k.box('glow', 1.15, 1.05, 0.08, x, 2.4, 2.42, 0xffffff); k.box('wood', 1.35, 0.12, 0.16, x, 1.8, 2.44, 0xe9e2d5); k.box('wood', 0.07, 1.05, 0.12, x, 2.4, 2.45, 0x4a2c1a); }
      k.box('glow', 0.08, 1, 1.1, 2.92, 2.4, 0.2, 0xffffff); k.box('glow', 0.08, 1, 1.1, -2.92, 2.4, 0.2, 0xffffff); k.box('wood', 1, 1.95, 0.1, 0, 1.85, 2.44, 0x3c2416);
      if (k.parts.glow) for (const o of k.parts.glow) { const C = o.attributes.color; for (let i = 0; i < C.count; i++) C.setXYZ(i, ...cam); }
      for (const m of k.build(A, 'kulube')) {
        const im = new THREE.InstancedMesh(m.geometry, m.material, ev.length);
        ev.forEach((p, i) => { q.setFromAxisAngle(UP, p.a); let y = Infinity; for (const [ax, az] of [[-3, 2.6], [3, 2.6], [-3, -2.6], [3, -2.6]]) { V.set(ax, 0, az).applyQuaternion(q); y = Math.min(y, hAt(p.x + V.x, p.z + V.z)); } V.set(0, 0, 2.6).applyQuaternion(q); y = Math.max(y, hAt(p.x + V.x, p.z + V.z) - 0.7); p.y = y; im.setMatrixAt(i, m4.compose(V.set(p.x, y, p.z), q, S.set(p.k, p.k, p.k))); });
        im.castShadow = m.castShadow; im.receiveShadow = true; im.name = 'kulube'; im.computeBoundingSphere(); g.add(im);
      }
      for (const p of ev) { q.setFromAxisAngle(UP, p.a); V.set(0, 2.4, 3.2).multiplyScalar(p.k).applyQuaternion(q); hale.push(p.x + V.x, p.y + V.y, p.z + V.z); haleR.push(0.9, 0.5, 0.18); }
    }
    const kaz = new THREE.CylinderGeometry(0.05, 0.07, 2.5, 6, 1, true).translate(0, 1.25, 0), kap = new THREE.ConeGeometry(0.28, 0.22, 4).rotateY(Math.PI / 4).translate(0, 2.98, 0), isik = new THREE.BoxGeometry(0.26, 0.34, 0.26).translate(0, 2.68, 0);
    for (const [geo, mat] of [[mergeGeometries([kaz, kap]), new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.6 })], [isik, new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.6, 1.05) })]]) {
      const im = new THREE.InstancedMesh(geo, mat, fener.length); fener.forEach((p, i) => im.setMatrixAt(i, m4.makeTranslation(p.x, hAt(p.x, p.z) - 0.1, p.z))); im.name = 'fener'; im.computeBoundingSphere(); g.add(im);
    }
    for (const p of fener) { hale.push(p.x, hAt(p.x, p.z) + 2.6, p.z); haleR.push(0.95, 0.55, 0.22); }
    const nk = (P, C, size, op, ad) => { const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); h.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const p = new THREE.Points(h, new THREE.PointsMaterial({ map: dotTex, size, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); p.name = ad; p.renderOrder = 8; g.add(p); };
    nk(hale, haleR, 4.6, 0.55, 'sicakHale');
    // ağaçlara dolanan ışık dizisi: aşağıdan yukarı daralan sarmal
    const P = [], C = [], T = [0xffc66b, 0xffe2a8, 0xff6b5a, 0x6bb8ff, 0x7dffb0];
    for (const t of susler) { const H = t.s * 15.2, n = 46, tek = r() < 0.6; for (let i = 0; i < n; i++) { const v = 0.1 + 0.86 * i / n, a = i * 0.74 + t.rot, R = (1 - v) * H * 0.255 + 0.25; P.push(t.x + Math.cos(a) * R, hAt(t.x, t.z) + v * H, t.z + Math.sin(a) * R); c.set(tek ? T[0] : T[i % 5]).multiplyScalar(1.5); C.push(c.r, c.g, c.b); } }
    if (P.length) nk(P, C, 0.75, 1, 'agacIsik');
  };
}
