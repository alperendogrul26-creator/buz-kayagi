// Haritaların pist çevresi: her haritanın kendine has kenar parçaları (yalnız görüntü, fizik değişmez).
// Kartalkaya kayalık, Kar Parkı kar blokları ve bayraklar, Sarıkamış sarıçam ve odun yığınları, Palandöken karlı kaya sırtları ve ahşap çığ siperleri,
// Kanyon yüksek kızıl duvarlar, Uludağ ışıklı kulübe ve fenerler, Tipi sivri kaya dişleri, Erciyes kayalardan sarkan donmuş şelaleler ve buz blokları.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { duvarPlani, duvarIci, duvarKur } from './duvar.js';
import { addSnowCap } from './assets.js';
import { clothMaterial, featherGeo } from './gear.js';
import { addFarIndex } from './perf.js';
import { parcaYukle, kayaMalzeme, buzMalzeme, karMalzeme } from './parca.js';
import { kayalikYeri, parcaDiz } from './kayalik.js';
import { evEkle, evMalzeme, evY, EV } from './evler.js';

// [parça, en, boy, derinlik (m), en az ve en çok ölçek, sıklık, dikey uzatma]
const KAYA = { liste: [['duvar', 20.2, 7.2, 6.5, 1.15, 1.7, 5], ['yar', 10.2, 10.5, 5.2, 0.95, 1.4, 3]], alcak: [['duvar', 20.2, 7.2, 6.5, 0.55, 0.72, 3], ['yar', 10.2, 10.5, 5.2, 0.34, 0.46, 1.5]] };
const BUZ = { liste: [['duvar', 20.2, 7.2, 6.5, 1.05, 1.5, 5], ['yar', 10.2, 10.5, 5.2, 0.95, 1.3, 3.5]], alcak: [['duvar', 20.2, 7.2, 6.5, 0.55, 0.72, 3], ['yar', 10.2, 10.5, 5.2, 0.34, 0.46, 1.5]], sik: 0.76, buz: 0.8 }; // buz: donmuş şelaleli kaya payı
const DIS = { liste: [['yar', 10.2, 10.5, 5.2, 0.75, 1.45, 5, 1.2], ['duvar', 20.2, 7.2, 6.5, 0.9, 1.3, 3, 1.45]], sik: 0.72, alcak: [['yar', 10.2, 10.5, 5.2, 0.4, 0.55, 3, 1.2], ['duvar', 20.2, 7.2, 6.5, 0.5, 0.65, 2, 1.2]] };

const SIRT = { liste: [['duvar', 20.2, 7.2, 6.5, 0.8, 1.2, 5], ['yar', 10.2, 10.5, 5.2, 0.6, 0.85, 2]], alcak: KAYA.alcak, sik: 0.8 }; // Palandöken: alçak, karlı kaya sırtları

// orman: çevre ağacı oranlarının çarpanı; cam: sarıçam payı
export const CEVRE = {
  kartal: { duvar: 'kaya', yogun: 1, agac: true, parca: KAYA },
  kanyon: { duvar: 'kaya', yogun: 1.8, boy: 1.4, parca: { ...KAYA, yakin: 1.9 } },
  firtina: { duvar: 'dis', yogun: 1.3, boy: 1.25, ton: 0.85, parca: DIS },
  buzul: { duvar: 'buz', yogun: 1.5, ton: 1.15, parca: BUZ },
  zirve: { duvar: 'kaya', yogun: 1.5, parca: SIRT, siper: true },
  park: { ozel: park },
  orman: { ozel: odun, orman: 1.35, cam: 0.7 },
  yilan: { ozel: gece },
};
export const cevresi = (track) => CEVRE[track.map.id] || CEVRE.kartal;
// haritanın kullandığı pişmiş parça takımları (önden indirmek için)
export const cevreTakimi = (id) => { const C = CEVRE[id] || CEVRE.kartal; return ['evler', ...(C.parca ? ['kayalik'] : []), ...(C.parca && C.parca.buz ? ['buzul'] : []), ...(id === 'park' ? ['karlar'] : [])]; };

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler(0, 0, 0, 'YXZ');
const rand = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// plan: yerler seçilir, üstlerinde ağaç ve taş kalmasın diye listeler süzülür. dönen: kur(g, A, kaya rengi, ...) işlevi
export function cevrePlani(track, hAt, dolu, liftYan, forest, listeler) {
  const C = cevresi(track), sil = (ic) => { for (const l of [forest, ...listeler]) { let n = 0; for (const t of l) if (!ic(t.x, t.z)) l[n++] = t; l.length = n; } };
  if (C.ozel) return C.ozel(track, hAt, dolu, liftYan, sil, forest);
  const tum = duvarPlani(track, dolu, liftYan, C), plan = C.siper ? tum.filter((p, i) => i % 5 < 2) : tum, SP = C.siper ? siperYeri(track, hAt, tum.filter((p, i) => i % 5 >= 2), dolu) : []; sil(duvarIci(track, plan)); if (SP.length) sil(yakinmi(SP, 4.5));
  if (C.parca) { // pişmiş parçalardan kurulan kayalıklar
    const P = plan.map((p) => kayalikYeri(track, hAt, p, C.parca, { boy: C.boy ? 1 + (C.boy - 1) * 0.5 : 1, agacli: !!C.agac }));
    const S = C.parca.buz ? serakYeri(track, dolu, duvarIci(track, plan)) : []; if (S.length) sil(yakinmi(S, 5));
    for (const p of P) for (const t of p.agac) forest.push({ ...t, off: 20, near: true, kind: t.s > 0.8 ? 'pine' : 'fir' });
    return (g, A, K, addCells) => {
      if (!P.length) return; g.userData.cevre = tum.map((p) => [track.samples[Math.round((p.a + p.b) / 2) - 4].d, p.side, 9]);
      const kar = (A.parcaKar ||= new THREE.MeshStandardMaterial({ vertexColors: true, map: A.snowDiff, normalMap: A.snowNor, roughness: 0.92, metalness: 0 })), t = C.ton || 1;
      for (const p of P) { const m = new THREE.Mesh(p.geo, kar); m.name = 'yamac'; m.castShadow = m.receiveShadow = true; g.add(m); }
      const L = P.flatMap((p) => p.parca), koy = (T, liste, M, golge = true) => { if (!T) return; for (const k in T.geo) { addFarIndex(T.geo[k], 14); T.geo[k].userData.uzakR = 75; } parcaDiz(liste, T, M, 'kayalik', (im) => { im.castShadow = golge; addCells(g, im, 180); }); };
      if (S.length) g.userData.serak = S.map((p) => [p.x, p.z]); g.userData.parca = C.parca.buz ? ['kayalik', 'buzul'] : 'kayalik';
      return Promise.all([
        SP.length && parcaYukle(A, 'evler').then((T) => { if (!T || !T.geo.siper) return; addFarIndex(T.geo.siper, 6); T.geo.siper.userData.uzakR = 90; parcaDiz(SP, T, A.evMat ||= evMalzeme(T), 'siper', (im) => addCells(g, im, 180)); }),
        parcaYukle(A, 'kayalik').then((T) => { if (!T) return; const M = (A.kayalikMat ||= kayaMalzeme(T, A.rockDiff, [1, 1, 1])); M.userData.U.kayaRenk.value.setRGB(K[0] * t, K[1] * t, K[2] * t); koy(T, L, M); }),
        // donmuş şelaleler kayanın kendi yüzüne göre yapıldı: aynı yer, aynı ölçü
        C.parca.buz && parcaYukle(A, 'buzul').then((T) => { if (T) koy(T, L.filter((p, i) => T.geo[p.ad] && (i * 0.618034 + 0.2) % 1 < C.parca.buz), A.buzulMat ||= buzMalzeme(T), false); koy(T, S.map((p) => ({ ...p, y: hAt(p.x, p.z) - 0.35 * p.s })), A.buzulMat); }),
      ]);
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

// Palandöken: yamaçta sıra sıra ahşap çığ siperleri. Kalaslı yüzleri yokuş yukarı (gelen kayakçıya) ve biraz piste bakar, sıra yamaca tırmanır
function siperYeri(track, hAt, bolum, dolu) {
  const r = rand(track.N * 37 + 3), L = [], S0 = track.samples;
  for (const p of bolum) for (let i = p.a + 4 + Math.floor(r() * 4); i < p.b - 2; i += 13 + Math.floor(r() * 7)) {
    const s = S0[i], sd = p.side, a = 0.42 + r() * 0.2, dx = -s.tx * Math.cos(a) - sd * s.nx * Math.sin(a), dz = -s.tz * Math.cos(a) - sd * s.nz * Math.sin(a), yaw = Math.atan2(dx, dz), k = p.alcak ? 0.8 : 1 + r() * 0.2, X = Math.cos(yaw), Z = -Math.sin(yaw), yon = sd * (X * s.nx + Z * s.nz) > 0 ? 1 : -1;
    const [x0, z0] = nokta(s, sd * (track.half + 5.6 + r() * 2.5));
    for (let j = 0, n = p.alcak ? 1 : 2 + Math.floor(r() * 3); j < n; j++) { const u = yon * (j + 0.5) * 5.25 * k, x = x0 + X * u, z = z0 + Z * u, w = 2.3 * k; if (dolu(x, z)) break; const y0 = hAt(x - X * w, z - Z * w), y1 = hAt(x + X * w, z + Z * w); L.push({ ad: 'siper', x, y: Math.min((y0 + y1) / 2, hAt(x, z)) - 0.1 * k, z, yaw, eg: Math.atan2(y1 - y0, 2 * w) * 0.9, s: k, sy: k }); }
  }
  return L;
}

// Erciyes: yamaçta duran, buzuldan kopmuş mavi bloklar (küçük öbekler)
function serakYeri(track, dolu, ic) {
  const r = rand(track.N * 41 + 7), L = [], S0 = track.samples;
  yerler(track, 74, r, (s, i) => {
    const sd = r() < 0.5 ? -1 : 1, lat = track.half + 13 + r() * 26;
    for (let k = 0, n = 2 + Math.floor(r() * 3); k < n; k++) { const t = S0[Math.max(0, Math.min(track.N - 1, i + Math.round((r() - 0.5) * 9)))], [x, z] = nokta(t, sd * (lat + (r() - 0.5) * 11)), q = k ? 0.35 + r() * 0.45 : 0.85 + r() * 0.5; if (!dolu(x, z) && !ic(x, z) && !yakinmi(L, 3.4)(x, z)) L.push({ ad: 'serak', x, z, yaw: Math.atan2(-sd * t.nx, -sd * t.nz) + (r() - 0.5) * 1.2, yat: (r() - 0.5) * 0.14, eg: (r() - 0.5) * 0.14, s: q, sy: q * (0.75 + r() * 0.45) }); }
    return null;
  });
  return L;
}

// ---------------- Kar Parkı: üst üste dizilmiş kar blokları, aralarda renkli yelken bayraklar ----------------
function park(track, hAt, dolu, liftYan, sil) {
  const plan = duvarPlani(track, dolu, liftYan, { yogun: 1.25 }), S0 = track.samples, half = track.half, r = rand(track.N * 17 + 3), blok = [], bayrak = [];
  const RENK = [0xff3d6e, 0x2a78ff, 0xffc21a, 0x22b573], pas = [0xff7f9f, 0x6fa6ff, 0xffcf5a, 0x63cf9f];
  sil(duvarIci(track, plan.map((p) => ({ ...p, alcak: true }))));
  plan.forEach((p, pi) => {
    const lat = p.side * (half + 5.4); let sira = 0;
    // duvar parçaları (kesme kar blokları, tools/cevre/kar.py) uç uca dizilir ve yokuşa yatar
    const k = p.side === liftYan ? 1.0 : 1.2, adim = 9.66 * k / 2;
    for (let u = p.a; u + adim <= p.b + adim * 0.4; u += adim) {
      const al = (f) => { const i = Math.max(0, Math.min(track.N - 2, Math.floor(f))), t = f - i, a = S0[i], b = S0[i + 1], [x0, z0] = nokta(a, lat), [x1, z1] = nokta(b, lat); return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]; };
      const [x0, z0] = al(u), [x1, z1] = al(u + adim), s = S0[Math.min(track.N - 1, Math.round(u + adim / 2))], yaw = Math.atan2(-p.side * s.nx, -p.side * s.nz), y0 = hAt(x0, z0), y1 = hAt(x1, z1), ters = Math.cos(yaw) * (x1 - x0) - Math.sin(yaw) * (z1 - z0) < 0 ? -1 : 1, L2 = Math.hypot(x1 - x0, z1 - z0);
      blok.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: (y0 + y1) / 2 + 0.05, yaw: Math.atan2(ters * -(z1 - z0), ters * (x1 - x0)), eg: ters * Math.atan2(y1 - y0, L2), kx: Math.min(1.12, Math.hypot(L2, y1 - y0) / 9.6) , k, c: sira++ % 3 === 1 ? pas[pi % 4] : 0xffffff });
    }
    for (const k of [p.a - 3, p.b + 3]) for (let j = 0; j < 3; j++) { const s = S0[Math.max(0, Math.min(track.N - 1, k + (j - 1) * 2))], [x, z] = nokta(s, p.side * (half + 4.6 + j * 0.9)); if (!dolu(x, z)) bayrak.push({ x, z, a: Math.atan2(s.tx, s.tz), c: RENK[(pi + j) % 4] }); }
  });
  return (g, A, K, addCells) => {
    if (!blok.length) return; g.userData.cevre = plan.map((p) => [track.samples[p.a].d, p.side, 4]);
    const c = new THREE.Color(); g.userData.parca = 'karlar';
    const fm = new THREE.InstancedMesh(featherGeo(), clothMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 0.13, 4.2), bayrak.length);
    bayrak.forEach((b, k) => { q.setFromAxisAngle(UP, b.a + Math.PI / 2); fm.setMatrixAt(k, m4.compose(V.set(b.x, hAt(b.x, b.z) - 0.1, b.z), q, S.set(1.5, 1.5, 1.5))); fm.setColorAt(k, c.set(b.c)); });
    fm.castShadow = true; fm.name = 'parkBayrak'; addCells(g, fm, 250);
    return parcaYukle(A, 'karlar').then((T) => {
      if (!T) return; const im = new THREE.InstancedMesh(T.geo.blok, A.blokMat ||= karMalzeme(T, A.snowDiff, true), blok.length);
      blok.forEach((b, k) => { im.setMatrixAt(k, m4.compose(V.set(b.x, b.y, b.z), q.setFromEuler(E.set(0, b.yaw, b.eg)), S.set(b.kx, b.k, b.k))); im.setColorAt(k, c.set(b.c)); });
      im.castShadow = im.receiveShadow = true; im.name = 'karBlok'; addCells(g, im, 160);
    });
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
    g.userData.parca = 'evler';
    return parcaYukle(A, 'evler').then((T) => { // kabuklu tomruklar, uçları kesik, üstü karlı
      if (!T) return; const im = new THREE.InstancedMesh(T.geo.odunluk, A.evMat ||= evMalzeme(T), L.length);
      L.forEach((p, i) => { q.setFromAxisAngle(UP, p.a); im.setMatrixAt(i, m4.compose(V.set(p.x, hAt(p.x, p.z) - 0.15, p.z), q, S.set(p.k, p.k, p.k))); });
      im.castShadow = im.receiveShadow = true; im.name = 'pisEv'; im.computeBoundingSphere(); g.add(im);
    });
  };
}

let haleT = null; // kenarı belli olmayan ışık halesi
const yumusakHale = () => { if (!haleT) { const n = 48, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const x = (i % n + 0.5) / n * 2 - 1, y = (Math.floor(i / n) + 0.5) / n * 2 - 1, k = Math.max(0, 1 - Math.hypot(x, y)); d.fill(Math.round(255 * k * k * (0.35 + 0.65 * k * k)), i * 4, i * 4 + 4); } haleT = new THREE.DataTexture(d, n, n); haleT.magFilter = haleT.minFilter = THREE.LinearFilter; haleT.needsUpdate = true; } return haleT; };

// ---------------- Uludağ gece: penceresi ışıklı kulübeler, sıcak fenerler, ışık dizili ağaçlar ----------------
function gece(track, hAt, dolu, liftYan, sil, forest) {
  const r = rand(track.N * 29 + 11), half = track.half, ev = [], S0 = track.samples;
  yerler(track, 105, r, (s, i) => {
    const sd = r() < 0.6 ? -liftYan : liftYan, uz = sd === liftYan ? 27 : 13;
    for (let k = 0, n = 1 + Math.floor(r() * 3); k < n; k++) { const t = S0[Math.min(track.N - 1, i + k * 6)], [x, z] = nokta(t, sd * (half + uz + r() * 5 + (k % 2) * 7)); if (!dolu(x, z) && !yakinmi(ev, 9)(x, z)) ev.push({ x, z, d: t.d, sd, a: Math.atan2(-t.nx * sd, -t.nz * sd) + (r() - 0.5) * 0.4, tur: r() < 0.55 ? 'dagevi' : 'kulube', k: 1 + r() * 0.3 }); }
    return null;
  });
  const fener = []; for (let d = track.startD + 40, k = 0; d < track.finishD - 40; d += 23, k++) { const s = S0[Math.round(d / 2)], [x, z] = nokta(s, (k % 2 ? 1 : -1) * (half + 3.2)); if (!dolu(x, z)) fener.push({ x, z }); }
  sil(yakinmi(ev, 8.5));
  const susler = forest.filter((t) => t.near && t.off < 24 && t.kind !== 'dead' && t.kind !== 'young').filter(() => r() < 0.45);
  return (g, A, K, addCells, dotTex) => {
    const c = new THREE.Color(), hale = [], haleR = [];
    g.userData.cevre = ev.map((p) => [p.d, p.sd, 5]);
    for (const p of ev) { // pişmiş dağ evleri (evler.js)
      const E = EV[p.tur], y = evY(hAt, p.x, p.z, p.a, p.k, p.tur); evEkle(g, { tur: p.tur, x: p.x, y, z: p.z, yaw: p.a, k: p.k });
      q.setFromAxisAngle(UP, p.a); V.set(0, p.tur === 'dagevi' ? 3.3 : 1.9, E.d + 0.8).multiplyScalar(p.k).applyQuaternion(q); hale.push(p.x + V.x, y + V.y, p.z + V.z); haleR.push(0.9, 0.5, 0.18);
    }
    const kaz = new THREE.CylinderGeometry(0.05, 0.07, 2.5, 6, 1, true).translate(0, 1.25, 0), kap = new THREE.ConeGeometry(0.28, 0.22, 4).rotateY(Math.PI / 4).translate(0, 2.98, 0), isik = new THREE.BoxGeometry(0.26, 0.34, 0.26).translate(0, 2.68, 0);
    for (const [geo, mat] of [[mergeGeometries([kaz, kap]), new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.6 })], [isik, new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.6, 1.05) })]]) {
      const im = new THREE.InstancedMesh(geo, mat, fener.length); fener.forEach((p, i) => im.setMatrixAt(i, m4.makeTranslation(p.x, hAt(p.x, p.z) - 0.1, p.z))); im.name = 'fener'; im.computeBoundingSphere(); g.add(im);
    }
    for (const p of fener) { hale.push(p.x, hAt(p.x, p.z) + 2.6, p.z); haleR.push(0.95, 0.55, 0.22); }
    const nk = (P, C, size, op, ad, tex = dotTex) => { const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); h.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const p = new THREE.Points(h, new THREE.PointsMaterial({ map: tex, size, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); p.name = ad; p.renderOrder = 8; g.add(p); };
    nk(hale, haleR, 7.5, 0.5, 'sicakHale', yumusakHale());
    // ağaçlara dolanan ışık dizisi: aşağıdan yukarı daralan sarmal
    const P = [], C = [], T = [0xffc66b, 0xffe2a8, 0xff6b5a, 0x6bb8ff, 0x7dffb0];
    for (const t of susler) { const H = t.s * 15.2, n = 46, tek = r() < 0.6; for (let i = 0; i < n; i++) { const v = 0.1 + 0.86 * i / n, a = i * 0.74 + t.rot, R = (1 - v) * H * 0.255 + 0.25; P.push(t.x + Math.cos(a) * R, hAt(t.x, t.z) + v * H, t.z + Math.sin(a) * R); c.set(tek ? T[0] : T[i % 5]).multiplyScalar(1.5); C.push(c.r, c.g, c.b); } }
    if (P.length) nk(P, C, 0.75, 1, 'agacIsik');
  };
}
