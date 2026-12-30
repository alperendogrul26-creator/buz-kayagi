// Kayak merkezi (Orta/Yüksek): telesiyej, dağ evleri ve kafe, kar makineleri, tribün ve seyirciler.
// Düşük seviye resort.js'teki sade hâli kullanır.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, kitMaterials } from './kit.js';
import { canvas, clothMaterial, paintedMerge } from './gear.js';
import { firWind } from './fir.js';
import { vnoise } from './tracks.js';
import { tabela } from './dil.js';
import { yeni } from './features.js';
import { EV, evEkle } from './evler.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
const rand = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

// ---------------- telesiyej ----------------
export function buildLift(g, track, lift, hAt, A, updaters, hi) {
  const T = lift.towers;
  if (T.length <= 2) return;
  const col = track.map.liftColor || 0x2f6fd6, r = rand(track.map.id.length * 77 + 5), last = T.length - 1;
  T.forEach((t, k) => { const nb = T[Math.min(last, k + 1)], pb = T[Math.max(0, k - 1)]; t.yaw = Math.atan2(nb.x - pb.x, nb.z - pb.z); });
  T[0].H = T[last].H = 5.6; // istasyonda halat yere yaklaşır, koltuğa binilir

  // kafes direkler: dört ayak, çapraz bağlar, makaralı kollar, bakım merdiveni
  for (let o = 1; o < last; o += 3) {
    const kit = new Kit();
    for (let k = o; k < Math.min(last, o + 3); k++) {
      const t = T[k], H = t.H + 0.5, n = Math.max(4, Math.round(H / 2.1)), St = 0x9aa4ae, half = (f) => 0.78 - 0.42 * f;
      kit.at(t.x, t.y - 0.5, t.z, t.yaw);
      kit.box('stone', 2.4, 1.1, 2.4, 0, 0.35, 0, 0xc9ccd0).snowSlab(2.5, 2.5, 0.3, 0, 0.88, 0, k);
      const P = (f, sx, sz) => [sx * half(f), f * H, sz * half(f)], C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const [sx, sz] of C4) kit.bar('metal', P(0, sx, sz), P(1, sx, sz), 0.13, St);
      for (let i = 0; i < n; i++) for (let s = 0; s < 4; s++) {
        const a = C4[s], b = C4[(s + 1) % 4], f0 = i / n, f1 = (i + 1) / n;
        kit.bar('metal', P(f0, ...((i + s) % 2 ? a : b)), P(f1, ...((i + s) % 2 ? b : a)), 0.055, St);
        if (i) kit.bar('metal', P(f0, ...a), P(f0, ...b), 0.05, St);
      }
      // baş: iki kiriş, renkli kapak, her hatta altı makara
      kit.box('metal', 6.1, 0.34, 0.3, 0, H, 0.24, 0x8b959f).box('metal', 6.1, 0.34, 0.3, 0, H, -0.24, 0x8b959f).box('paint', 1.0, 0.7, 1.0, 0, H + 0.1, 0, col).snowSlab(1.05, 1.05, 0.22, 0, H + 0.45, 0, k + 3).snowSlab(4.9, 0.75, 0.13, 0, H + 0.17, 0, k + 9);
      for (const sd of [-1, 1]) {
        kit.box('metal', 0.12, 0.2, 2.5, sd * 2.5, H - 0.32, 0, 0x6f7882).box('metal', 0.1, 0.5, 0.1, sd * 2.5, H - 0.14, 0, 0x6f7882);
        for (let w = 0; w < 6; w++) kit.cyl('paint', 0.19, 0.19, 0.12, 10, sd * 2.5, H - 0.42, -1.05 + w * 0.42, w % 2 ? 0x23272d : 0x30353c, 0, 0, Math.PI / 2);
        kit.bar('metal', [sd * 0.5, H + 0.5, 0], [sd * 2.6, H + 0.16, 0], 0.05, St).box('metal', 1.5, 0.05, 0.5, sd * 2.0, H - 0.75, 0.75, 0xb7bec6);
        for (const x of [1.3, 2.7]) kit.box('metal', 0.04, 0.95, 0.04, sd * x, H - 0.3, 1.0, 0xf0b81c);
        kit.box('metal', 1.45, 0.04, 0.04, sd * 2.0, H + 0.16, 1.0, 0xf0b81c);
      }
      // direk numarası
      kit.box('paint', 0.7, 0.5, 0.05, 0, H * 0.45, half(0.45) + 0.09, 0xf2f3f4).box('paint', 0.7, 0.1, 0.06, 0, H * 0.45 + 0.2, half(0.45) + 0.095, col);
    }
    for (const m of kit.build(A, 'liftDirek')) g.add(m);
  }

  // halat: istasyonlarda dönen kapalı hat (çıkış + yarım tur + iniş + yarım tur)
  const path = T.slice().reverse(), segL = [], cum = [0];
  for (let k = 0; k < path.length - 1; k++) { segL.push(Math.hypot(path[k + 1].x - path[k].x, path[k + 1].z - path[k].z)); cum.push(cum[k] + segL[k]); }
  const L = cum[cum.length - 1], RW = 2.5, ARC = Math.PI * RW;
  const cablePt = (s, lane, o) => {
    let k = 0; while (k < segL.length - 1 && cum[k + 1] < s) k++;
    const a = path[k], b = path[k + 1], f = (s - cum[k]) / segL[k], dx = (b.x - a.x) / segL[k], dz = (b.z - a.z) / segL[k];
    o.x = a.x + (b.x - a.x) * f + dz * RW * lane; o.z = a.z + (b.z - a.z) * f - dx * RW * lane;
    o.y = (a.y + a.H) * (1 - f) + (b.y + b.H) * f - 0.62 - Math.sin(Math.PI * f) * 1.35 * Math.min(1, segL[k] / 60); o.yaw = Math.atan2(dx, dz);
    return o;
  };
  const LOOP = L * 2 + ARC * 2, tmp = {};
  const loopPt = (s, o) => {
    s = ((s % LOOP) + LOOP) % LOOP;
    if (s < L) return cablePt(s, 1, o);
    s -= L;
    const turn = (e, f) => { const c = cablePt(e, 0, o), yaw = c.yaw, a = f * Math.PI, sg = e > 0 ? 1 : -1; const lx = Math.cos(a) * RW * sg, lz = Math.sin(a) * RW * sg; c.x += Math.cos(yaw) * lx + Math.sin(yaw) * lz; c.z += -Math.sin(yaw) * lx + Math.cos(yaw) * lz; c.yaw = yaw + (sg > 0 ? 0 : Math.PI) - a; return c; };
    if (s < ARC) return turn(L, s / ARC);
    s -= ARC;
    if (s < L) { cablePt(L - s, -1, o); o.yaw += Math.PI; return o; }
    return turn(0, (s - L) / ARC);
  };
  { // kalın çelik halat: üç köşeli ince boru + uzakta kaybolmayan çizgi
    const P = [], I = [], pts = [], R = 0.035, n = Math.ceil(LOOP / 5);
    for (let k = 0; k <= n; k++) {
      loopPt(k / n * LOOP, tmp); pts.push(new THREE.Vector3(tmp.x, tmp.y, tmp.z)); const cx = Math.cos(tmp.yaw), sx = -Math.sin(tmp.yaw);
      for (let j = 0; j < 3; j++) { const a = j * 2.094 + 1.57; P.push(tmp.x + cx * Math.cos(a) * R, tmp.y + Math.sin(a) * R, tmp.z + sx * Math.cos(a) * R); }
      if (k < n) for (let j = 0; j < 3; j++) { const a = k * 3 + j, b = k * 3 + (j + 1) % 3; I.push(a, a + 3, b, b, a + 3, b + 3); }
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); cg.setIndex(I); cg.computeVertexNormals();
    const cm = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide })); cm.name = 'liftHalat';
    g.add(cm, new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a2d33, transparent: true, opacity: 0.75 })));
  }

  // koltuk: kıskaç, kavisli askı, dört minder, sırtlık, kolluk, ayak dayamalı güvenlik barı
  const bx = (w, h, d, x, y, z, rx = 0) => { const b = new THREE.BoxGeometry(w, h, d); if (rx) b.rotateX(rx); b.translate(x, y, z); return b; };
  const St = 0xaab2ba, Dk = 0x25282d, parts = [
    [bx(0.16, 0.2, 0.5, 0, 0.02, 0), Dk], [bx(0.09, 1.3, 0.09, 0, -0.6, -0.1, 0.16), St], [bx(0.09, 0.95, 0.09, 0, -1.62, -0.24, 0.08), St], [bx(2.3, 0.08, 0.08, 0, -2.05, -0.3), St],
    [bx(0.07, 0.95, 0.07, -1.14, -2.42, -0.2, -0.25), St], [bx(0.07, 0.95, 0.07, 1.14, -2.42, -0.2, -0.25), St], [bx(0.05, 0.05, 0.62, -1.14, -2.36, 0.12), Dk], [bx(0.05, 0.05, 0.62, 1.14, -2.36, 0.12), Dk],
    [bx(2.1, 0.05, 0.05, 0, -2.28, 0.46), St], [bx(0.05, 0.85, 0.05, -0.55, -2.68, 0.56, 0.2), St], [bx(0.05, 0.85, 0.05, 0.55, -2.68, 0.56, 0.2), St], [bx(1.9, 0.05, 0.07, 0, -3.08, 0.66), St],
  ];
  for (let s = 0; s < 4; s++) parts.push([bx(0.5, 0.13, 0.52, -0.81 + s * 0.54, -2.68, 0.12), Dk], [bx(0.5, 0.62, 0.1, -0.81 + s * 0.54, -2.32, -0.2, -0.16), col]);
  const chairHi = paintedMerge(parts);
  const chairLo = paintedMerge([[bx(0.09, 2.2, 0.09, 0, -1.1, -0.1), St], [bx(2.2, 0.62, 0.1, 0, -2.32, -0.2), col], [bx(2.2, 0.13, 0.55, 0, -2.68, 0.12), Dk]]);
  // oturan kayakçı: mont örnek renginde, kask, bacaklar, kayaklar
  const cap = (rad, len, x, y, z, rx = 0) => { const c = new THREE.CapsuleGeometry(rad, len, 2, 6); if (rx) c.rotateX(rx); c.translate(x, y, z); return c; };
  const riderHi = tinted([[cap(0.17, 0.32, 0, -2.3, 0.02, 0.05), 0xffffff, 1], [new THREE.IcosahedronGeometry(0.135, 1).translate(0, -1.9, 0.05), 0x1b1e24, 0], [cap(0.07, 0.34, -0.21, -2.36, 0.16, -0.9), 0xffffff, 1], [cap(0.07, 0.34, 0.21, -2.36, 0.16, -0.9), 0xffffff, 1],
    [cap(0.085, 0.36, -0.1, -2.55, 0.32, 1.5), 0x23262d, 0], [cap(0.085, 0.36, 0.1, -2.55, 0.32, 1.5), 0x23262d, 0], [cap(0.07, 0.34, -0.1, -2.82, 0.56, 0.1), 0x23262d, 0], [cap(0.07, 0.34, 0.1, -2.82, 0.56, 0.1), 0x23262d, 0],
    [bx(0.085, 0.02, 1.5, -0.1, -3.07, 0.66, 0.12), 0xf2f3f5, 0], [bx(0.085, 0.02, 1.5, 0.1, -3.07, 0.66, 0.12), 0xf2f3f5, 0]]);
  const riderLo = tinted([[new THREE.CapsuleGeometry(0.2, 0.4, 2, 5).translate(0, -2.3, 0.05), 0xffffff, 1], [new THREE.BoxGeometry(0.3, 0.5, 0.45).translate(0, -2.75, 0.4), 0x23262d, 0]]);
  const gap = 17, nC = Math.floor(LOOP / gap), cMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 }), rMat = tintMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  const riders = [], rc = new THREE.Color();
  for (let k = 0; k < nC; k++) for (let s = 0; s < 4; s++) if (r() < 0.4) riders.push({ k, dx: -0.81 + s * 0.54, c: JACKET[Math.floor(r() * JACKET.length)] });
  const mk = (geo, mat, n, sh) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.castShadow = sh; m.frustumCulled = false; m.count = 0; m.name = 'liftKoltuk'; g.add(m); return m; };
  const cH = mk(chairHi, cMat, nC, true), cL = mk(chairLo, cMat, nC, false), rH = mk(riderHi, rMat, riders.length, true), rL = mk(riderLo, rMat, riders.length, false);
  rH.setColorAt(0, rc); rL.setColorAt(0, rc);
  const frus = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 6), NEAR = hi ? 75 : 40;
  let acc = 1;
  updaters.push((dt, time, cam, camera) => {
    acc += dt; if (acc < 1 / 30) return; acc = 0; // koltuklar yavaş: saniyede 30 güncelleme yeter
    if (camera) frus.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let nh = 0, nl = 0, rh = 0, rl = 0, j = 0;
    for (let k = 0; k < nC; k++) {
      const sp = (k * gap + time * 5) % LOOP, up = sp < L + ARC * 0.5; loopPt(sp, tmp); // tepede herkes iner
      const d = cam ? Math.hypot(tmp.x - cam.x, tmp.z - cam.z) : 0; sph.center.set(tmp.x, tmp.y - 1.6, tmp.z);
      const near = d < NEAR, vis = d < 34 || (d < 520 && (!camera || frus.intersectsSphere(sph))); // görünmeyen koltuk hiç gönderilmez
      if (vis) { q.setFromAxisAngle(UP, tmp.yaw); m4.compose(V.set(tmp.x, tmp.y, tmp.z), q, S1); if (near) cH.setMatrixAt(nh++, m4); else cL.setMatrixAt(nl++, m4); }
      for (; j < riders.length && riders[j].k === k; j++) {
        if (!vis || d > 260 || !up) continue;
        const rd = riders[j]; m4.compose(V.set(tmp.x + Math.cos(tmp.yaw) * rd.dx, tmp.y, tmp.z - Math.sin(tmp.yaw) * rd.dx), q, S1);
        if (near) { rH.setMatrixAt(rh, m4); rH.setColorAt(rh++, rd.c); } else { rL.setMatrixAt(rl, m4); rL.setColorAt(rl++, rd.c); }
      }
    }
    for (const [m, n] of [[cH, nh], [cL, nl], [rH, rh], [rL, rl]]) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  });

  // istasyonlar
  for (const [t, top] of [[T[0], true], [T[last], false]]) {
    const kit = new Kit().at(t.x, t.y - 0.5, t.z, t.yaw + (top ? 0 : Math.PI)); // +z: hatta doğru
    station(kit, col, hi);
    for (const m of kit.build(A, 'istasyon')) g.add(m);
    const st = signMesh(tabela('TELESİYEJ'), '#' + new THREE.Color(col).getHexString(), 5.2, 0.85);
    for (const s of [1, -1]) { const c = st.clone(); const ry = t.yaw + (top ? 0 : Math.PI) + s * Math.PI / 2; c.position.set(t.x + Math.sin(ry) * 4.2, t.y + 6.45, t.z + Math.cos(ry) * 4.2); c.rotation.y = ry; g.add(c); }
  }
}

function station(kit, col, hi) {
  const M = 0x8b949e, D = 0x2a2e34;
  // tahrik kapağı: köşeleri yuvarlak uzun gövde, altında büyük dönüş tekeri
  const w = 3.7, sh = new THREE.Shape(), R = 1.0, h = 2.1; sh.moveTo(-w + 0.2, 0); sh.lineTo(-w, 0.5); sh.lineTo(-w, h - R); sh.quadraticCurveTo(-w, h, -w + R, h); sh.lineTo(w - R, h); sh.quadraticCurveTo(w, h, w, h - R); sh.lineTo(w, 0.5); sh.lineTo(w - 0.2, 0); sh.closePath();
  const hood = new THREE.ExtrudeGeometry(sh, { depth: 11.5, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.45, bevelSegments: 2, curveSegments: 4 });
  kit.add('paint', hood, 0xeef1f4, 0, 5.7, -7.2);
  for (const s of [-1, 1]) kit.box('paint', 0.06, 0.34, 11.6, s * (w + 0.42), 5.98, -1.45, col);
  kit.snowSlab(6.6, 11.8, 0.55, 0, 7.98, -1.4, 5);
  for (let i = 0; i < 9; i++) kit.add('ice', new THREE.ConeGeometry(0.05, 0.35 + 0.4 * vnoise(i * 1.9, 4), 5), 0xd8ecff, (i % 2 ? 1 : -1) * (w + 0.1), 5.42, -6 + i * 1.15, Math.PI);
  kit.cyl('metal', 2.5, 2.5, 0.22, 26, 0, 5.0, 0, 0xc9a514, 0, 0, 0, true).cyl('metal', 2.35, 2.35, 0.1, 26, 0, 5.0, 0, D).cyl('metal', 0.5, 0.5, 0.9, 12, 0, 5.2, 0, M);
  for (let i = 0; i < 6; i++) kit.box('metal', 2.3, 0.1, 0.22, Math.cos(i * 1.047) * 1.2, 5.12, Math.sin(i * 1.047) * 1.2, 0xc9a514, 0, -i * 1.047, 0);
  // iki kalın ayak ve platform
  for (const z of [2.6, -4.6]) { kit.box('stone', 2.2, 9, 1.6, 0, -3.5, z, 0xc4c8cc).box('metal', 1.0, 5.4, 0.8, 0, 3.2, z, M).box('metal', 5.6, 0.4, 0.6, 0, 5.62, z, M); }
  kit.box('wood', 7.6, 0.3, 9, 0, 0.42, -5.5, 0x9b8a78).box('stone', 7.4, 9, 8.8, 0, -4.2, -5.5, 0xaeb2b6);
  // kumanda kulübesi: ışıklı camlar, karlı çatı
  const cx = 5.6, cz = -5.5;
  kit.box('stone', 3.2, 9, 3.6, cx, -3.5, cz, 0xb9bcc0).box('wood', 3.0, 1.2, 3.4, cx, 1.55, cz, 0xb08a66).box('glow', 2.9, 1.15, 3.3, cx, 2.7, cz, 0xffc987).box('wood', 3.1, 0.25, 3.5, cx, 3.35, cz, 0x5a4331).box('wood', 3.9, 0.14, 4.3, cx, 3.55, cz, 0x5a4331).snowSlab(4.0, 4.4, 0.45, cx, 3.6, cz, 8);
  for (const [x, z] of [[-1.48, -1.68], [1.48, -1.68], [-1.48, 1.68], [1.48, 1.68], [0, 1.68], [0, -1.68], [1.48, 0], [-1.48, 0]]) kit.box('wood', 0.13, 1.2, 0.13, cx + x, 2.7, cz + z, 0x4a3626);
  // sıra bariyerleri
  for (const x of [-2.6, 0, 2.6]) for (let i = 0; i < 3; i++) { kit.box('metal', 0.07, 1.1, 0.07, x, 0.95, -10.6 - i * 1.7, 0xe0a315); if (i) kit.box('metal', 0.05, 0.05, 1.7, x, 1.42, -9.75 - i * 1.7, 0xe0a315).box('metal', 0.05, 0.05, 1.7, x, 1.0, -9.75 - i * 1.7, 0xe0a315); }
}

export function signMesh(text, color, w, h, opt = {}) {
  const t = canvas(512, Math.round(512 * h / w), (c, W, H) => {
    c.fillStyle = color; c.fillRect(0, 0, W, H);
    if (opt.wood) { for (let y = 0; y < H; y += H / 4) { c.fillStyle = `rgba(0,0,0,${0.12 + 0.1 * vnoise(y, 2)})`; c.fillRect(0, y, W, 2); } c.strokeStyle = '#d8b274'; c.lineWidth = 5; c.strokeRect(7, 7, W - 14, H - 14); }
    c.fillStyle = opt.ink || '#fff'; let f = H * 0.62; c.textAlign = 'center'; c.textBaseline = 'middle';
    do { c.font = `800 ${f}px ${opt.wood ? 'Georgia, serif' : 'system-ui, sans-serif'}`; f *= 0.94; } while (c.measureText(text).width > W * 0.88);
    c.fillText(text, W / 2, H * 0.54);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 }));
  m.name = 'tabela'; return m;
}

// teras: masalar, şemsiyeler (kafe)
function teras(kit, w, dz, y0, yR, ov, dark) {
  const tx = -w * 0.02, tz = dz + 4.2, tw = w + 0.6; kit.box('wood', tw, 0.2, 4.6, tx, y0 - 0.55, tz, 0xb3957a).box('stone', tw - 0.2, 6, 4.4, tx, y0 - 3.6, tz, 0xc8c8c8);
  for (let x = -tw / 2; x <= tw / 2 + 0.01; x += tw / 9) kit.box('wood', 0.1, 1.0, 0.1, tx + x, y0, tz + 2.25, dark);
  kit.box('wood', tw, 0.09, 0.14, tx, y0 + 0.5, tz + 2.25, 0x8a6242).box('wood', tw, 0.06, 0.06, tx, y0 + 0.05, tz + 2.25, 0x8a6242).snowSlab(tw, 0.24, 0.1, tx, y0 + 0.53, tz + 2.25, 12);
  for (let i = 0; i < 4; i++) {
    const x = tx + (i - 1.5) * tw / 4.3, z = tz + (i % 2 ? 0.5 : -0.4);
    kit.cyl('wood', 0.6, 0.6, 0.07, 10, x, y0 + 0.28, z, 0xc9a27a).cyl('metal', 0.045, 0.06, 2.9, 6, x, y0 + 0.95, z, 0x9aa2aa).cyl('stone', 0.3, 0.34, 0.14, 8, x, y0 - 0.4, z, 0x9a9a9a);
    kit.add('paint', new THREE.ConeGeometry(1.45, 0.55, 8, 1, true), i % 2 ? 0xf4f1ea : 0xc62f2a, x, y0 + 2.3, z).add('paint', new THREE.CylinderGeometry(1.45, 1.45, 0.16, 8, 1, true), i % 2 ? 0xc62f2a : 0xf4f1ea, x, y0 + 1.97, z).snowSlab(1.5, 1.5, 0.12, x, y0 + 2.42, z, i);
    for (const s of [-1, 1]) kit.box('wood', 0.42, 0.07, 0.42, x + s * 0.95, y0 - 0.02, z, 0x9b7450).box('wood', 0.42, 0.5, 0.06, x + s * 0.95, y0 + 0.25, z + 0.2, 0x9b7450).box('metal', 0.05, 0.45, 0.05, x + s * 0.95, y0 - 0.25, z, 0x6a7078);
  }
  // saçak boyunca ampul dizisi
  for (let i = 0; i <= 16; i++) { const f = i / 16; kit.box('glow', 0.09, 0.12, 0.09, (f - 0.5) * (w + 1.6), yR - 0.28 - 0.22 * Math.sin((f * 4 % 1) * Math.PI), dz + ov - 0.1, 0xffd590); }
}

// ---------------- dağ evi ----------------
// Taş taban, ahşap gövde, kalın kar örtülü geniş saçaklı çatı, kepenkli sıcak pencereler, balkon. +z piste bakar.
function chaletHi(kit, r, o) {
  const w = o.w || 9 + r() * 5, d = o.d || 7 + r() * 4, fl = o.floors || 1, hF = o.h ? o.h / fl : 3.25, wallH = hF * fl, y0 = 0.9;
  const tone = [0xe0c39f, 0xcfa983, 0xe8d3b4, 0xbf9c7a][Math.floor(r() * 4)], dark = 0x5b4130, shut = [0x3f6b4a, 0x9b2f2a, 0x2f5577][Math.floor(r() * 3)];
  kit.box('stone', w + 0.5, 9, d + 0.5, 0, y0 - 4.5, 0, 0xd2d2d2);
  kit.box('wood', w, wallH, d, 0, y0 + wallH / 2, 0, tone);
  const rh = d * 0.32, ov = 1.2, yR = y0 + wallH;
  // kalkan duvarları
  const tri = new THREE.Shape(); tri.moveTo(-d / 2, 0); tri.lineTo(d / 2, 0); tri.lineTo(0, rh); tri.closePath();
  const tg = new THREE.ExtrudeGeometry(tri, { depth: w, bevelEnabled: false }); tg.translate(0, 0, -w / 2); tg.rotateY(Math.PI / 2); tg.computeVertexNormals();
  kit.add('wood', tg, tone, 0, yR, 0);
  // köşe dikmeleri, kat kirişleri
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box('wood', 0.3, wallH + 0.1, 0.3, sx * w / 2, y0 + wallH / 2, sz * d / 2, dark);
  for (let f = 0; f <= fl; f++) kit.box('wood', w + 0.24, 0.22, d + 0.24, 0, y0 + f * hF, 0, dark);
  // çatı: ahşap kaplama + yuvarlak saçaklı kalın kar
  const a = Math.atan2(rh, d / 2), sl = (d / 2 + ov) / Math.cos(a), W = w + 2.2;
  for (const s of [-1, 1]) {
    const mz = s * (d / 2 + ov) / 2, my = yR + rh - Math.tan(a) * (d / 2 + ov) / 2;
    kit.box('wood', W, 0.16, sl, 0, my + 0.1, mz, dark, s * a, 0, 0);
    for (let x = -W / 2 + 0.35; x <= W / 2 - 0.3; x += 1.45) kit.box('wood', 0.12, 0.16, sl - 0.05, x, my - 0.05, mz, 0x4a3425, s * a, 0, 0);
    // kar: sırttan saçağa, ucu dolgun ve hafif sarkık
    const NX = 14, PR = [[0, 0.5], [0.35, 0.56], [0.7, 0.55], [0.9, 0.5], [0.98, 0.36], [1.015, 0.16], [0.995, -0.02]], P = [], I = [];
    for (let i = 0; i <= NX; i++) for (const [t, h] of PR) { const x = (i / NX - 0.5) * (W + 0.12), n = 0.75 + 0.5 * vnoise(x * 0.5 + w * 3, t * 3 + s * 5), e = Math.min(1, Math.min(i, NX - i) * 0.9 + 0.45), dd = t * sl * (0.985 + 0.03 * vnoise(x * 0.8, 9 + s)); P.push(x, yR + rh + 0.16 - Math.sin(a) * dd + Math.cos(a) * h * n * e, s * (Math.cos(a) * dd + Math.sin(a) * h * n * e)); }
    const M = PR.length; for (let i = 0; i < NX; i++) for (let j = 0; j < M - 1; j++) { const p = i * M + j, u = p + M; if (s > 0) I.push(p, p + 1, u, u, p + 1, u + 1); else I.push(p, u, p + 1, p + 1, u, u + 1); }
    for (const [i0, fw] of [[0, s > 0], [NX, s < 0]]) for (let j = 1; j < M - 1; j++) { const p = i0 * M; if (fw) I.push(p, p + j + 1, p + j); else I.push(p, p + j, p + j + 1); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setIndex(I); sg.computeVertexNormals(); kit.add('snow', sg, 0xf7faff);
    // saçak buzları
    const ez = s * Math.cos(a) * sl * 0.99, ey = yR + rh + 0.02 - Math.sin(a) * sl;
    for (let i = 0; i < w * 1.5; i++) { const L = 0.16 + Math.pow(r(), 2.5) * 0.75; kit.add('ice', new THREE.ConeGeometry(0.03 + L * 0.045, L, 5, 1, true), 0xdff0ff, (r() - 0.5) * W * 0.96, ey - L / 2 + 0.05, ez, Math.PI); }
  }
  for (const s of [-1, 1]) { // kalkan ucunda çatı pervazı
    for (const z of [-1, 1]) kit.box('wood', 0.09, 0.34, sl, s * W / 2, yR + rh - Math.tan(a) * (d / 2 + ov) / 2 + 0.08, z * (d / 2 + ov) / 2, 0x6b4c35, z * a, 0, 0);
  }
  // pencereler: çerçeve, ışıklı cam, kepenk, denizlikte kar
  const win = (x, y, z, ry, ww = 1.05, hh = 1.2) => {
    const c = Math.cos(ry), sn = Math.sin(ry), at = (lx, ly, lz, bw, bh, bd, key, colr) => kit.box(key, bw, bh, bd, x + c * lx + sn * lz, y + ly, z - sn * lx + c * lz, colr, 0, ry, 0);
    at(0, 0, 0.03, ww, hh, 0.04, 'glow', (px, py) => { const k = 0.75 + 0.35 * Math.max(0, 1 - Math.abs(py - y + 0.1)); return [1.0 * k, 0.66 * k, 0.32 * k]; });
    for (const s of [-1, 1]) { at(s * ww / 2, 0, 0.07, 0.1, hh + 0.16, 0.12, 'wood', 0xf0e4d2); at(s * (ww / 2 + 0.33), 0, 0.06, 0.52, hh + 0.06, 0.06, 'wood', shut); at(0, s * hh / 2, 0.07, ww + 0.1, 0.1, 0.12, 'wood', 0xf0e4d2); }
    at(0, 0, 0.08, 0.06, hh, 0.05, 'wood', 0xf0e4d2); at(0, 0.12, 0.08, ww, 0.05, 0.05, 'wood', 0xf0e4d2);
    at(0, -hh / 2 - 0.02, 0.16, ww + 0.2, 0.12, 0.2, 'snow', 0xf7faff);
  };
  const nW = Math.max(2, Math.floor(w / 2.7));
  for (let f = 0; f < fl; f++) for (const s of [1, -1]) for (let i = 0; i < nW; i++) {
    const x = (i + 0.5 - nW / 2) * (w / nW);
    if (s > 0 && f === 0 && i === Math.floor(nW / 2)) continue; // kapı yeri
    win(x, y0 + f * hF + hF * 0.55, s * (d / 2), s > 0 ? 0 : Math.PI);
  }
  for (const s of [-1, 1]) { for (let f = 0; f < fl; f++) for (const z of [-d / 4, d / 4]) win(s * w / 2, y0 + f * hF + hF * 0.55, z, s * Math.PI / 2, 0.95, 1.1); win(s * w / 2, yR + rh * 0.36, 0, s * Math.PI / 2, 0.8, 0.8); }
  // kapı, sundurma, basamak
  const dx = (Math.floor(nW / 2) + 0.5 - nW / 2) * (w / nW), dz = d / 2;
  kit.box('wood', 1.25, 2.2, 0.12, dx, y0 + 1.15, dz + 0.03, 0x7a4b2a).box('wood', 1.5, 0.14, 0.2, dx, y0 + 2.32, dz + 0.05, 0xf0e4d2).box('glow', 0.5, 0.5, 0.05, dx, y0 + 1.75, dz + 0.1, 0xffb765);
  kit.box('stone', 2.2, 1.6, 1.3, dx, y0 - 0.75, dz + 0.75, 0xd8d8d8).box('stone', 2.2, 1.2, 0.5, dx, y0 - 0.85, dz + 1.6, 0xd8d8d8);
  kit.box('glow', 0.16, 0.26, 0.16, dx + 0.95, y0 + 2.1, dz + 0.2, 0xffcf8a);
  // balkon
  if (o.balcony && fl > 1) {
    const by = y0 + hF; kit.box('wood', w + 0.2, 0.16, 1.5, 0, by, dz + 0.75, dark).box('wood', w + 0.2, 0.1, 0.12, 0, by + 1.0, dz + 1.45, 0x8a6242).snowSlab(w + 0.1, 0.24, 0.13, 0, by + 1.04, dz + 1.45, 6);
    for (let x = -w / 2; x <= w / 2; x += 0.42) kit.box('wood', 0.13, 0.86, 0.04, x, by + 0.52, dz + 1.45, 0x8a6242);
    for (const x of [-w / 2, 0, w / 2]) kit.box('wood', 0.18, hF, 0.18, x, by - hF / 2, dz + 1.4, dark);
  }
  if (o.terrace) teras(kit, w, dz, y0, yR, ov, dark);
  // odun yığını ve bacası
  for (let i = 0; i < 14; i++) kit.cyl('wood', 0.13, 0.13, 0.9, 6, -w / 2 - 0.5, y0 - 0.45 + Math.floor(i / 5) * 0.25, -d / 4 + (i % 5) * 0.27, i % 3 ? 0xd9b48a : 0xb98d62, 0, 0, Math.PI / 2);
  const chx = w * 0.26, chz = d * 0.14, chy = yR + rh + 0.75;
  kit.box('stone', 0.95, rh + 1.5, 0.95, chx, chy - rh / 2 - 0.3, chz, 0xbfbfbf).box('stone', 1.15, 0.16, 1.15, chx, chy + 0.42, chz, 0x8f8f8f).snowSlab(1.1, 1.1, 0.24, chx, chy + 0.5, chz, 2).cyl('metal', 0.17, 0.17, 0.5, 8, chx, chy + 0.75, chz, 0x3a3e44);
  return { smoke: [chx, chy + 1.05, chz], sign: [0, yR - Math.tan(a) * ov + 0.32, dz + ov + 0.2], w, d, door: [dx, dz + 1.8] };
}

// evlerin yeri: d (pist boyunca), lat (pistten yana), seçenekler
function houseSpots(track, lift) {
  const { half } = track, other = -(lift.side || 1), S = track.startD, F = track.finishD, resort = tabela(track.map.resort || track.map.name);
  const h = track.visualH || track.heightAt, SM = track.samples, at = (d, lat) => { const s = SM[Math.max(0, Math.min(track.N - 1, Math.round(d / 2)))]; return h(s.x + s.nx * lat, s.z + s.nz * lat); };
  let cost = 0;
  const flat = (d0, lat, w) => { let b = d0, m = 1e9; for (let e = -w; e <= w; e += 6) { const d = d0 + e, y = at(d, lat), sg = Math.sign(lat), c = Math.abs(at(d, lat - sg * 9) - y) * 1.2 + Math.abs(at(d - 7, lat - sg * 6) - at(d + 7, lat - sg * 6)) * 1.5 + Math.max(0, at(d, lat + sg * 6) - y - 2) + Math.abs(e) * 0.012; if (c < m) { m = c; b = d; } } cost = m; return b; };
  if (track._houses) return track._houses;
  const L = [
    [S - 10, other * (half + 14), { sign: tabela('KAYAK OKULU'), w: 8, d: 6 }],
    [S + 30, other * (half + 30), {}],
    [flat((S + F) / 2, other * (half + 18), 220), other * (half + 18), { sign: tabela('KAFE'), terrace: true, w: 12, d: 8 }],
    [F + 30, other * (half + 16), { sign: resort + ' ' + tabela('OTEL'), balcony: true, floors: 2, w: 16, d: 10, h: 5.8 }],
    [F + 55, other * (half + 33), { balcony: true, floors: 2, h: 5.6 }],
    [F + 10, (lift.side || 1) * (half + 40), {}],
  ];
  L[1][0] = flat(S + 45, L[1][1], 40);
  { // karşı yamaçtaki ev: kayaya gömülmesin; uygun yer yoksa hiç konmaz
    const last = L.pop(), sg = Math.sign(last[1]); let best = null, m = 9;
    for (const k of [38, 32, 27]) for (const c of [F - 60, F - 260]) { const d = flat(c, sg * (half + k), 90); if (cost < m) { m = cost; best = [d, sg * (half + k), last[2]]; } }
    if (best) L.push(best);
  }
  // kıvrımda ev ya da teras çite yaklaşırsa geri çekilir
  const dist = (x, z) => { let b = 1e9; for (const q of SM) { const e = (q.x - x) ** 2 + (q.z - z) ** 2; if (e < b) b = e; } return Math.sqrt(b); };
  for (const l of L) {
    const s = SM[Math.max(0, Math.min(track.N - 1, Math.round(l[0] / 2)))], sg = Math.sign(l[1]), w = (l[2].w || 14) / 2 + 1, f = (l[2].d || 11) / 2 + (l[2].terrace ? 6.8 : 2.4);
    for (let i = 0; i < 30; i++) { const q = l[1] - sg * f; if (Math.min(...[-w, 0, w].map((k) => dist(s.x + s.nx * q + s.tx * k, s.z + s.nz * q + s.tz * k))) > half + 3) break; l[1] += sg; }
  }
  return (track._houses = L);
}
// ağaç ve taş konmayacak daireler (evlerin, tribünün ve istasyonların içinden ağaç çıkmasın)
export function resortZones(track, lift, on) {
  const Z = [], S = track.samples, at = (d) => S[Math.max(0, Math.min(track.N - 1, Math.round(d / 2)))], add = (d, lat, r) => { const s = at(d); Z.push([s.x + s.nx * lat, s.z + s.nz * lat, r * r]); };
  if (on('evler')) for (const [d, lat, o] of houseSpots(track, lift)) { const w = (o.w || 13) / 2; add(d, lat, w + 4); if (o.terrace) add(d, lat - Math.sign(lat) * 8, 8); else if (o.sign) add(d, lat - Math.sign(lat) * 7, 6); }
  if (on('tribun')) for (const sd of [-1, 1]) for (const k of [-9, 0, 9]) for (const q of [5, 11]) add(track.finishD + 18 + k, sd * (track.half + q), 7);
  if (on('kapi')) for (const [d, q, rad] of [[track.startD, 2, 5], [track.finishD, 3, 6]]) for (const sd of [-1, 1]) add(d, sd * (track.half + q), rad);
  if (on('kapi')) { add(track.startD - 5, (lift.side || 1) * (track.half + 5), 6); add(track.finishD - 15, -(lift.side || 1) * (track.half + 3.4), 5); for (let d = track.finishD - 50; d < track.finishD - 8; d += 8) for (const sd of [-1, 1]) add(d, sd * (track.half + 2), 5); }
  const T = lift.towers; if (on('teles') && T.length > 2) for (const [a, b] of [[T[0], T[1]], [T[T.length - 1], T[T.length - 2]]]) { const l = Math.hypot(a.x - b.x, a.z - b.z); for (const k of [0, 9]) Z.push([a.x + (a.x - b.x) / l * k, a.z + (a.z - b.z) / l * k, 100]); }
  return (x, z) => Z.some((c) => (x - c[0]) ** 2 + (z - c[1]) ** 2 < c[2]);
}

export function buildHouses(g, track, lift, hAt, A, sAt, hi) {
  const r = rand(track.map.id.length * 131 + 7), { half } = track, smoke = [];
  const place = (d, lat, o) => {
    const s = sAt(d), x = s.x + s.nx * lat, z = s.z + s.nz * lat, yaw = Math.atan2(s.tx, s.tz) - Math.PI / 2 * Math.sign(lat);
    const F = (lx, lz) => hAt(x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, z - Math.sin(yaw) * lx + Math.cos(yaw) * lz), fz = o.terrace ? 7 : 4, w2 = (o.w || 11) / 2, top = Math.max(F(-w2, fz), F(w2, fz));
    const y = top - (o.terrace ? 0.15 : 1.1), kit = new Kit().at(x, y, z, yaw); // yamaçta ev hafifçe gömülür
    let info;
    if (yeni('duvar')) { // pişmiş ev (evler.js); kafenin terası burada kurulur
      const tur = o.sign || o.floors ? 'dagevi' : r() < 0.5 ? 'dagevi' : 'kulube', E = EV[tur], k = tur === 'kulube' ? 1.45 : o.floors ? 1.5 : 1.2, geri = o.terrace ? -1.2 : 0, n = (p) => p.map((v) => v * k);
      const ey = o.terrace ? 0.55 : Math.max(0.9, 0.2); evEkle(g, { tur, x: x + Math.sin(yaw) * geri, y: y + ey, z: z + Math.cos(yaw) * geri, yaw, k });
      const t = n(E.tabela); info = { w: E.w * 2 * k, d: E.d * 2 * k, sign: [t[0], t[1] + ey, t[2] + geri], door: [E.kapi[0] * k, E.kapi[1] * k + geri], smoke: [E.baca[0] * k, E.baca[1] * k + ey, E.baca[2] * k + geri] };
      if (o.terrace) teras(kit, o.w, E.d * k + geri + 0.9, 0.9, 3.9, 0.6, 0x5b4130);
    } else info = chaletHi(kit, r, o);
    const W = (lx, lz) => [x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, z - Math.sin(yaw) * lx + Math.cos(yaw) * lz];
    for (const m of kit.build(A, 'dagEvi')) g.add(m);
    if (o.sign) { const sg = signMesh(o.sign, '#3a2415', Math.min(info.w * 0.62, 5.4), 0.95, { wood: true, ink: '#f7e3bb' }), p = W(info.sign[0], info.sign[2]); sg.position.set(p[0], y + info.sign[1], p[1]); sg.rotation.y = yaw; g.add(sg); }
    const sp = W(info.smoke[0], info.smoke[2]); smoke.push([sp[0], y + info.smoke[1], sp[1]]);
    // kapı önünde kürenmiş yol: sıkışmış gri kar, iki yanında küçük set (piste kadar inmez)
    const len = Math.min(8, Math.abs(lat) - half - info.d / 2 - 5.5 - (o.terrace ? 5 : 0));
    if (len > 2 && !o.terrace) {
      const P = [], C = [], I = [], U = [], n = 10, prof = [[-1.5, -0.05, 1], [-1.15, 0.34, 1], [-0.8, 0.3, 0.97], [-0.62, 0.05, 0.8], [0, 0.05, 0.78], [0.62, 0.05, 0.8], [0.8, 0.3, 0.97], [1.15, 0.34, 1], [1.5, -0.05, 1]];
      for (let i = 0; i <= n; i++) { const f = i / n, e = Math.min(1, (1 - f) * 4); prof.forEach(([a, b, c]) => { const p = W(info.door[0] + a + Math.sin(f * 2.5) * 0.7, info.door[1] + f * len); P.push(p[0], hAt(p[0], p[1]) + b * (0.35 + 0.65 * e) * (0.8 + 0.4 * vnoise(i * 0.9, a * 3)), p[1]); U.push(p[0] / 5, p[1] / 5); C.push(c * 0.97, c * 0.985, c); }); }
      const M = prof.length; for (let i = 0; i < n; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + M; I.push(a, b, a + 1, a + 1, b, b + 1); }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); pg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); pg.setIndex(I); pg.computeVertexNormals();
      const pm = new THREE.Mesh(pg, kitMaterials(A).snow); pm.receiveShadow = true; pm.name = 'evYolu'; g.add(pm);
    }
  };
  for (const [d, lat, o] of houseSpots(track, lift)) place(d, lat, o);
  if (hi) smokeMesh(g, smoke);
}

// baca dumanı: tamamı köşe gölgelendiricisinde hareket eden yumuşak noktalar
function smokeMesh(g, src) {
  const n = 16, P = [], S = [];
  src.forEach((p, k) => { for (let i = 0; i < n; i++) { P.push(...p); S.push(i / n, (k * 0.37 + i * 0.618) % 1); } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uWind: firWind, uScale: { value: 400 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec2 aS; uniform float uWind; uniform float uScale; varying float vA;
      void main(){ float t = fract(uWind * 0.11 + aS.x); vec3 p = position;
        p.y += t * 6.5 * (1.0 - t * 0.25); p.x += t * t * 4.5 + sin(uWind * 0.7 + aS.y * 9.0 + t * 5.0) * 0.5 * t; p.z += t * t * 2.0 + cos(uWind * 0.6 + aS.y * 12.0 + t * 4.0) * 0.45 * t;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = min(180.0, (0.55 + t * 2.6) * uScale / max(1.0, -mv.z)); vA = smoothstep(0.0, 0.08, t) * (1.0 - t) * (1.0 - t) * 0.42; }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, r) * vA; if (a < 0.008) discard; gl_FragColor = vec4(vec3(0.86, 0.88, 0.92), a);
      #include <colorspace_fragment>
    }`,
  });
  const pts = new THREE.Points(geo, mat); geo.computeBoundingSphere(); geo.boundingSphere.radius += 9; pts.name = 'bacaDumani';
  pts.onBeforeRender = (rd) => { mat.uniforms.uScale.value = rd.domElement.height * 0.9; };
  g.add(pts);
}

// ---------------- kar makineleri ----------------
// kenarı zemine teğet inen kar kümesi (dikiş yeri belli olmaz)
export function moundGeo(seed = 3) {
  const NA = 18, NR = 7, P = [], U = [], C = [], I = [];
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
    const a = i / NA * Math.PI * 2, t = j / NR, wob = 1 + 0.22 * (vnoise(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5 + 8) - 0.5), x = Math.cos(a) * t * wob, z = Math.sin(a) * t * wob, b = (1 - t * t) * (1 - t * t);
    P.push(x, b * (0.8 + 0.4 * vnoise(x * 2.6 + seed, z * 2.6)) - 0.12 * t * t, z); U.push(x * 0.7, z * 0.7); C.push(0.93, 0.955, 0.99);
  }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function buildGuns(g, track, lift, hAt, A, sAt, addCells, hi) {
  const r = rand(track.map.id.length * 53 + 3), sd = -(lift.side || 1), { half } = track, spots = [];
  for (let d = track.startD + 90; d < track.finishD - 60; d += 170 + r() * 80) { const s = sAt(d); spots.push({ x: s.x + s.nx * sd * (half + 3.4), z: s.z + s.nz * sd * (half + 3.4), yaw: Math.atan2(-s.nx * sd, -s.nz * sd) + 0.6 }); }
  if (!spots.length) return;
  const Y = 0xf6b40e, D = 0x24282e, M = 0x9aa3ac, bx = (w, h, d, x, y, z, rx = 0, rz = 0) => { const b = new THREE.BoxGeometry(w, h, d); if (rx) b.rotateX(rx); if (rz) b.rotateZ(rz); b.translate(x, y, z); return b; };
  const cy = (a, b, h, s, x, y, z, rx, open) => { const c = new THREE.CylinderGeometry(a, b, h, s, 1, open); c.rotateX(rx); c.translate(x, y, z); return c; };
  // namlu +z'ye ve 25° yukarı bakar
  const tilt = (geo) => geo.rotateX(-0.42).translate(0, 2.35, 0), P = [];
  P.push([tilt(cy(0.72, 0.6, 1.5, 16, 0, 0, 0.1, Math.PI / 2, true)), Y], [tilt(cy(0.6, 0.72, 0.45, 16, 0, 0, -0.85, Math.PI / 2, true)), Y], [tilt(cy(0.62, 0.62, 0.1, 16, 0, 0, 0.35, Math.PI / 2)), D]);
  P.push([tilt(new THREE.TorusGeometry(0.72, 0.075, 6, 18).translate(0, 0, 0.86)), M], [tilt(new THREE.TorusGeometry(0.66, 0.05, 5, 18).translate(0, 0, -1.08)), D], [tilt(cy(0.16, 0.2, 0.5, 8, 0, 0, 0.55, Math.PI / 2)), M]);
  for (let i = 0; i < 6; i++) { const b = new THREE.BoxGeometry(0.16, 0.56, 0.03); b.rotateY(0.5); b.translate(0, 0.32, 0.45); b.rotateZ(i * 1.047); P.push([tilt(b), 0x6d757e]); }
  for (let i = 0; i < 12; i++) { const b = new THREE.BoxGeometry(0.05, 0.05, 0.14); b.translate(0, 0.72, 0.95); b.rotateZ(i * 0.5236); P.push([tilt(b), D]); }
  P.push([bx(0.12, 1.3, 0.3, -0.82, 2.05, 0), D], [bx(0.12, 1.3, 0.3, 0.82, 2.05, 0), D], [bx(1.76, 0.14, 0.34, 0, 1.4, 0), D], [cy(0.1, 0.14, 1.0, 8, 0, 0.9, 0, 0), M], [bx(0.62, 0.7, 0.42, 0, 1.0, -0.62), Y], [bx(0.4, 0.3, 0.02, 0, 1.08, -0.84), D]);
  const rod = (a, b, t) => { const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = v.length(), c = new THREE.CylinderGeometry(t, t, L, 6); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, v.divideScalar(L))); return c.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
  for (const s of [-1, 1]) P.push([bx(0.16, 0.1, 2.7, s * 0.8, 0.12, 0), M], [rod([0, 1.15, 0], [s * 0.8, 0.14, 0.85], 0.055), M], [rod([0, 1.15, 0], [s * 0.8, 0.14, -0.85], 0.055), M]);
  P.push([rod([-0.8, 0.16, 0.85], [0.8, 0.16, 0.85], 0.045), M], [rod([-0.8, 0.16, -0.85], [0.8, 0.16, -0.85], 0.045), M]);
  const hose = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 1.0, -0.85], [0.3, 0.35, -1.3], [0.9, 0.12, -1.8], [2.2, 0.1, -2.0], [3.4, 0.05, -2.6]].map((p) => new THREE.Vector3(...p))), 12, 0.06, 5); P.push([hose, 0x1f4f9e]);
  { const c = new THREE.SphereGeometry(0.62, 10, 4, 0, 6.2832, 0, 1.2); c.scale(0.95, 0.5, 1.2); c.translate(0, 0.56, -0.05); P.push([tilt(c), 0xf7faff]); }
  const im = new THREE.InstancedMesh(paintedMerge(P), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2, side: THREE.DoubleSide }), spots.length);
  // önünde biriken makine karı
  const mound = moundGeo();
  const mo = new THREE.InstancedMesh(mound, kitMaterials(A).snow, spots.length * 2);
  spots.forEach((p, k) => {
    q.setFromAxisAngle(UP, p.yaw); im.setMatrixAt(k, m4.compose(V.set(p.x, hAt(p.x, p.z), p.z), q, S1));
    const bx2 = p.x - Math.sin(p.yaw) * 2.6 - Math.cos(p.yaw) * 1.6, bz = p.z - Math.cos(p.yaw) * 2.6 + Math.sin(p.yaw) * 1.6; mo.setMatrixAt(k * 2, m4.compose(V.set(bx2, hAt(bx2, bz) - 0.15, bz), q, new THREE.Vector3(4.2, 1.25, 3.2)));
    mo.setMatrixAt(k * 2 + 1, m4.compose(V.set(p.x, hAt(p.x, p.z) - 0.12, p.z), q, new THREE.Vector3(2.6, 0.42, 3.0)));
  });
  im.castShadow = true; im.name = 'karMakinesi'; mo.receiveShadow = true; mo.name = 'makineKari'; addCells(g, im); addCells(g, mo);
  if (hi) gunSpray(g, spots, hAt); else g.userData.snowGuns = spots;
}
// püskürtülen kar: ince taneler parabol çizer, piste varmadan söner (hareket gölgelendiricide)
function gunSpray(g, spots, hAt) {
  const n = 420;
  for (const p of spots) {
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), y = hAt(p.x, p.z), P = new Float32Array(n * 3), S = new Float32Array(n * 3), rr = rand(Math.round(p.x * 31 + p.z));
    for (let i = 0; i < n; i++) { P.set([p.x + fx * 0.9, y + 2.8, p.z + fz * 0.9], i * 3); S.set([rr(), rr(), rr()], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(S, 3)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(p.x + fx * 6, y + 4, p.z + fz * 6), 12);
    const pts = new THREE.Points(geo, sprayMat(fx, fz)); pts.name = 'makinePuskurtme'; pts.onBeforeRender = (rd, sc, cam, ge, mt) => { mt.uniforms.uScale.value = rd.domElement.height * 0.9; mt.uniformsNeedUpdate = true; };
    g.add(pts);
  }
}
const sprayMat = (fx, fz) => new THREE.ShaderMaterial({
  uniforms: { uWind: firWind, uScale: { value: 400 }, uDir: { value: new THREE.Vector2(fx, fz) } }, transparent: true, depthWrite: false,
  vertexShader: `attribute vec3 aS; uniform float uWind; uniform float uScale; uniform vec2 uDir; varying float vA; varying float vF;
    void main(){ float t = fract(uWind * (0.42 + aS.z * 0.12) + aS.x); vec2 sd = vec2(-uDir.y, uDir.x); float mist = step(0.8, aS.y);
      float v = 11.0 + aS.z * 4.0, a = (aS.y * 7.13 - floor(aS.y * 7.13) - 0.5), b = (aS.z * 5.31 - floor(aS.z * 5.31) - 0.5);
      vec3 p = position; float s = v * (1.0 - exp(-1.5 * t * 1.9)) / 1.5; p.xz += uDir * s + sd * a * s * 0.42 + vec2(0.5, 0.35) * t * t * 2.0; p.y += s * (0.42 + b * 0.32) - 3.4 * t * t * 1.9;
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float d = max(0.8, -mv.z);
      gl_PointSize = clamp(mix(0.028 + aS.z * 0.034, 0.5 + t * 2.2, mist) * uScale / d, 1.0, 110.0); vF = mist;
      vA = smoothstep(0.0, 0.05, t) * (1.0 - t) * mix(0.9, 0.16, mist) * (1.0 - smoothstep(110.0, 170.0, d)) * smoothstep(0.8, 3.0, d); }`,
  fragmentShader: `varying float vA; varying float vF; void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, mix(0.2, 0.0, vF), r) * vA; if (a < 0.01) discard; gl_FragColor = vec4(1.0, 1.0, 1.0, a);
    #include <colorspace_fragment>
  }`,
});

// ---------------- tribün ve seyirciler ----------------
// köşe rengi + örnek rengi yalnız montta (aT = 1); aM: kol/ zıplama ağırlığı
export function tinted(list) {
  return mergeGeometries(list.map(([geo, col, t, arm]) => {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(col), C = new Float32Array(n * 3), M = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; M[i * 2] = t; M[i * 2 + 1] = arm ? arm(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : 0; }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); o.setAttribute('color', new THREE.BufferAttribute(C, 3)); o.setAttribute('aT', new THREE.BufferAttribute(M, 2)); return o;
  }));
}
export function tintMaterial(mat, move = false) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = firWind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aT; uniform float uWind;')
      .replace('#include <color_vertex>', '#ifdef USE_INSTANCING_COLOR\n vColor.xyz = mix(color, color * (aT.x > 1.5 ? mix(instanceColor.gbr, vec3(dot(instanceColor.xyz, vec3(0.4))), 0.45) * 1.3 + 0.03 : instanceColor.xyz), min(aT.x, 1.0));\n#else\n vColor.xyz = color;\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${move ? `{ float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3, k = fract(ph * 0.317), act = step(0.35, k);
          transformed.y += max(0.0, sin(uWind * (6.0 + k * 3.0) + ph)) * 0.2 * act;                          // zıplayanlar
          transformed.x += aT.y * (sin(uWind * (5.0 + k * 4.0) + ph * 1.3) * 0.34 - 0.1) * (0.35 + act * 0.65); // sallanan kollar
          transformed.xz += vec2(sin(uWind * 1.3 + ph), cos(uWind * 1.1 + ph)) * 0.02 * position.y; }` : ''}`);
  };
  mat.customProgramCacheKey = () => 'seyirci' + move;
  return mat;
}
function personGeo(up) {
  const bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cy = (a, b, h, x, y, z, n = 6) => new THREE.CylinderGeometry(a, b, h, n, 1, true).translate(x, y, z);
  // mont: etekten omza dolgun, yanları geniş önü dar
  const torso = new THREE.LatheGeometry([[0.235, 0.78], [0.262, 0.86], [0.24, 1.0], [0.258, 1.2], [0.24, 1.35], [0.15, 1.46], [0.09, 1.5]].map((p) => new THREE.Vector2(...p)), 8).scale(1, 1, 0.74);
  const arm = (s) => { const c = new THREE.CylinderGeometry(up ? 0.062 : 0.085, up ? 0.088 : 0.066, 0.6, 6).translate(0, up ? 0.28 : -0.28, 0); c.rotateZ(up ? -s * 0.38 : s * 0.22); c.rotateX(up ? 0.12 : -0.12); c.translate(s * 0.235, 1.36, 0); return c; };
  const w = (x, y) => (up ? Math.max(0, (y - 1.36) / 0.6) : 0), hand = (s) => new THREE.IcosahedronGeometry(0.08, 0).translate(s * (up ? 0.455 : 0.365), up ? 1.94 : 0.78, up ? 0.06 : 0.07);
  return tinted([[cy(0.105, 0.085, 0.72, -0.105, 0.47, 0), 0x2b2f38, 0], [cy(0.105, 0.085, 0.72, 0.105, 0.47, 0), 0x2b2f38, 0], [bx(0.14, 0.15, 0.27, -0.11, 0.08, 0.04), 0x15171b, 0], [bx(0.14, 0.15, 0.27, 0.11, 0.08, 0.04), 0x15171b, 0],
    [torso, 0xffffff, 1], [cy(0.1, 0.125, 0.13, 0, 1.5, 0, 7), 0xffffff, 2], [bx(0.03, 0.6, 0.02, 0, 1.12, 0.187), 0x30343c, 0], [arm(-1), 0xffffff, 1, w], [arm(1), 0xffffff, 1, w], [hand(-1), 0x1f2126, 0, w], [hand(1), 0x1f2126, 0, w],
    [new THREE.SphereGeometry(0.125, 8, 6).scale(1, 1.12, 1.04).translate(0, 1.63, 0), 0xd9a283, 0], [bx(0.21, 0.075, 0.06, 0, 1.66, 0.105), 0x17191e, 0],
    [new THREE.SphereGeometry(0.143, 8, 3, 0, 6.2832, 0, 1.5).scale(1, 1.1, 1.05).translate(0, 1.665, -0.008), 0xffffff, 2], [new THREE.IcosahedronGeometry(0.045, 0).translate(0, 1.84, 0), 0xf3f3f3, 0]]);
}
// uzaktan görünen sade seyirci: aynı siluet ve renkler, az üçgen
function personGeoLo(up) {
  const bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), w = (x, y) => (up ? Math.max(0, (y - 1.36) / 0.6) : 0);
  const arm = (s) => { const c = new THREE.CylinderGeometry(up ? 0.062 : 0.085, up ? 0.088 : 0.066, 0.72, 3, 1, true).translate(0, up ? 0.34 : -0.34, 0); c.rotateZ(up ? -s * 0.38 : s * 0.22); c.rotateX(up ? 0.12 : -0.12); c.translate(s * 0.235, 1.36, 0); return c; };
  return tinted([[bx(0.4, 0.82, 0.19, 0, 0.42, 0), 0x2b2f38, 0], [new THREE.CylinderGeometry(0.17, 0.25, 0.72, 6, 1).scale(1, 1, 0.74).translate(0, 1.14, 0), 0xffffff, 1], [arm(-1), 0xffffff, 1, w], [arm(1), 0xffffff, 1, w],
    [new THREE.OctahedronGeometry(0.15, 0).translate(0, 1.6, 0), 0xd9a283, 0], [new THREE.ConeGeometry(0.16, 0.2, 5, 1).translate(0, 1.78, 0), 0xffffff, 2]]);
}
const JACKET = [0x1d2f55, 0x1b1d22, 0x3a3f47, 0xb3232a, 0x7a1f2c, 0xc9962e, 0x2f5a3c, 0x1f6f78, 0xe6e1d6, 0xd0602a, 0x5d3560, 0x6f9fc4, 0x24447e, 0xd8d9dc, 0x9a2f5e, 0x4c6b2f].map((c) => new THREE.Color(c));
export function buildStands(g, track, hAt, A, sAt, hi) {
  const { half } = track, r = rand(track.map.id.length * 19 + 11), W = 12.6, ROWS = 6, crowd = [], S = 0xb4bcc5;
  const dist = (x, z) => { let b = 1e9; for (const q of track.samples) { const e = (q.x - x) ** 2 + (q.z - z) ** 2; if (e < b) b = e; } return Math.sqrt(b); };
  // iki yanda ikişer bölüm: pistin kıvrımını ve eğimini izler, piste taşmaz
  for (const sd of [-1, 1]) for (const dd of [11, 25]) {
    const s = sAt(track.finishD + dd), ry = Math.atan2(s.tx, s.tz) - sd * Math.PI / 2, cx = Math.cos(ry), sx = Math.sin(ry);
    let lat = half + 3.4, px, pz;
    for (let i = 0; i < 50; i++, lat += 0.5) { px = s.x + s.nx * sd * lat; pz = s.z + s.nz * sd * lat; if (Math.min(...[-1, 0, 1].map((k) => dist(px + cx * k * W / 2 + sx, pz - sx * k * W / 2 + cx))) > half + 2.4) break; }
    const y = Math.max(...[-1, 0, 1].map((k) => hAt(px + cx * k * W / 2, pz - sx * k * W / 2))) - 0.35, kit = new Kit().at(px, y, pz, ry);
    // yerel -z: geriye doğru yükselen basamaklar; +z piste bakar
    for (let k = 0; k < ROWS; k++) {
      const h = 0.7 + k * 0.62, z = -k * 1.05;
      kit.box('metal', W, 0.07, 0.62, 0, h, z - 0.1, S).box('paint', W, 0.08, 0.36, 0, h + 0.42, z - 0.46, k % 2 ? 0x2f6fd6 : 0xe9ecef).box('metal', W, 0.3, 0.04, 0, h - 0.14, z + 0.2, 0x8f98a1);
      for (let x = -W / 2 + 0.6; x <= W / 2; x += 3.8) kit.box('metal', 0.07, h + 5, 0.07, x, h / 2 - 2.5, z - 0.1, 0x7d868f).box('metal', 0.06, 0.4, 0.06, x, h + 0.2, z - 0.46, 0x7d868f);
      for (let c = -W / 2 + 0.7; c < W / 2 - 0.4; c += 0.62) if (r() < (hi ? 0.8 : 0.5)) crowd.push({ g: kit.M.clone(), sd, x: c + (r() - 0.5) * 0.2, y: h + 0.03, z: z - 0.08, ry: (r() - 0.5) * 0.7 });
    }
    const zB = -(ROWS - 1) * 1.05 - 0.75, hB = 0.7 + (ROWS - 1) * 0.62;
    for (let x = -W / 2 + 0.6; x < W / 2 - 3; x += 3.8) kit.bar('metal', [x, -1.2, -0.2], [x + 3.8, 0.6, -0.2], 0.05, 0x7d868f).bar('metal', [x, -0.5, zB + 0.2], [x + 3.8, hB, zB + 0.2], 0.06, 0x7d868f);
    // arka ve yan korkuluk, önde kumaş pano
    kit.box('metal', W, 0.06, 0.06, 0, hB + 1.15, zB, 0x9aa3ac).box('metal', W, 0.06, 0.06, 0, hB + 0.6, zB, 0x9aa3ac);
    for (const x of [-W / 2, W / 2]) kit.bar('metal', [x, 1.75, 0.2], [x, hB + 1.15, zB], 0.06, 0x9aa3ac).bar('metal', [x, 1.2, 0.2], [x, hB + 0.6, zB], 0.05, 0x9aa3ac).box('metal', 0.07, 1.6, 0.07, x, 1.0, 0.2, 0x9aa3ac).box('metal', 0.07, 2.2, 0.07, x, hB + 0.1, zB, 0x9aa3ac);
    kit.box('paint', W, 0.8, 0.05, 0, 0.25, 0.34, 0x16479e).box('paint', W, 0.1, 0.06, 0, 0.56, 0.35, 0xffffff);
    for (const m of kit.build(A, 'tribun')) g.add(m);
  }
  // bitiş düzlüğünde çit ardında da küçük gruplar
  for (const sd of [-1, 1]) for (let d = track.finishD - 58; d < track.finishD - 2.6; d += 1.1) if (vnoise(d * 0.16, sd * 5 + 9) > 0.52 && r() < 0.8) { const p = sAt(d), lat = sd * (half + 1.9 + r() * 0.9), x = p.x + p.nx * lat, z = p.z + p.nz * lat; crowd.push({ w: [x, hAt(x, z) + 0.45, z], ry: Math.atan2(-p.nx * sd, -p.nz * sd) + (r() - 0.5) * 0.8, sd }); }
  const mat = tintMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), hi), ry0 = (M) => Math.atan2(M.elements[8], M.elements[10]), flags = [];
  for (const up of [true, false]) for (const sd of [-1, 1]) {
    const list = crowd.filter((c, k) => c.sd === sd && (k % 5 < 3) === up);
    if (!list.length) continue;
    const full = personGeo(up), nF = full.attributes.position.count, geo = mergeGeometries([full, personGeoLo(up)]), nL = geo.attributes.position.count - nF;
    geo.setDrawRange(0, nF);
    const im = new THREE.InstancedMesh(geo, mat, list.length), c = new THREE.Color();
    // 130 m'den uzaktaki seyirci ekranda 8 pikselden kısa: sade ağ çizilir
    im.onBeforeRender = (r2, s2, cam) => { const b = im.boundingSphere, far = cam.position.distanceTo(b.center) - b.radius > 130; geo.setDrawRange(far ? nF : 0, far ? nL : nF); };
    im.onBeforeShadow = () => geo.setDrawRange(0, nF);
    list.forEach((p, k) => {
      if (p.w) V.set(...p.w); else V.set(p.x, p.y, p.z).applyMatrix4(p.g);
      const yw = p.w ? p.ry : ry0(p.g) + p.ry, sc = 0.92 + r() * 0.16; q.setFromAxisAngle(UP, yw);
      if (up && k % 9 === 0) flags.push([V.x, V.y, V.z, yw]);
      im.setMatrixAt(k, m4.compose(V, q, new THREE.Vector3(sc, sc, sc)));
      im.setColorAt(k, c.copy(JACKET[Math.floor(r() * JACKET.length)]).multiplyScalar(0.85 + r() * 0.3));
    });
    im.castShadow = hi; im.name = 'seyirci'; im.computeBoundingSphere(); im.boundingSphere.radius += 1; g.add(im);
  }
  // elde sallanan bayraklar
  const pole = new THREE.CylinderGeometry(0.014, 0.014, 1.5, 4).translate(0, 0.55, 0), cl = new THREE.PlaneGeometry(0.72, 0.46, 6, 2).translate(0.37, 1.05, 0);
  const fm = clothMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 0.14, 7);
  const fi = new THREE.InstancedMesh(paintedMerge([[pole, 0xd8d8d8], [cl, 0xffffff, (x) => x * 1.3]]), fm, Math.max(1, flags.length)), FC = [0xe02020, 0xf5f5f5, 0x1f62e0, 0xf0b41c, 0xe02020].map((x) => new THREE.Color(x));
  flags.forEach(([x, y, z, yw], k) => { q.setFromEuler(new THREE.Euler(0.2, yw + (k % 2 ? Math.PI : 0), 0.15, 'YXZ')); fi.setMatrixAt(k, m4.compose(V.set(x + Math.cos(yw) * 0.42, y + 1.9, z - Math.sin(yw) * 0.42), q, S1)); fi.setColorAt(k, FC[k % FC.length]); });
  fi.name = 'elBayragi'; fi.castShadow = hi; if (flags.length) g.add(fi);
}
