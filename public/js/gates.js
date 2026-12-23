// Başlangıç kapısı (metal kafes + kumaş pankart + çıkış kulübesi), bitiş kapısı (şişme kemer), süre ekranı,
// bitiş çizgisi, bayraklar, konfeti ve reklam panoları. Düşük seviye world.js/resort.js'teki sade hâli kullanır.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit } from './kit.js';
import { canvas, clothMaterial, paintedMerge } from './gear.js';
import { lowMem } from './assets.js';
import { firWind } from './fir.js';
import { vnoise } from './tracks.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
const F = (w, px) => `${w} ${px}px system-ui, "Segoe UI", Roboto, sans-serif`;
const fit = (c, text, weight, px, max) => { do { c.font = F(weight, px); px *= 0.95; } while (c.measureText(text).width > max && px > 8); };

// ---- küçük çizimler: kar tanesi, dağ, damalı şerit ----
function flake(c, x, y, r, color) {
  c.save(); c.translate(x, y); c.strokeStyle = color; c.lineWidth = r * 0.13; c.lineCap = 'round';
  for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, r); for (const k of [0.45, 0.72]) { c.moveTo(0, r * k); c.lineTo(r * 0.24, r * (k + 0.2)); c.moveTo(0, r * k); c.lineTo(-r * 0.24, r * (k + 0.2)); } c.stroke(); }
  c.restore();
}
function peaks(c, x, y, w, h, a, b) {
  c.fillStyle = a; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * 0.32, y - h); c.lineTo(x + w * 0.5, y - h * 0.55); c.lineTo(x + w * 0.68, y - h * 0.82); c.lineTo(x + w, y); c.closePath(); c.fill();
  c.fillStyle = b; c.beginPath(); c.moveTo(x + w * 0.32, y - h); c.lineTo(x + w * 0.21, y - h * 0.66); c.lineTo(x + w * 0.29, y - h * 0.72); c.lineTo(x + w * 0.34, y - h * 0.6); c.lineTo(x + w * 0.42, y - h * 0.74); c.closePath(); c.fill();
}
const checks = (c, x, y, w, h, n) => { const s = h / n; for (let i = 0; i * s < w; i++) for (let j = 0; j < n; j++) { c.fillStyle = (i + j) % 2 ? '#0c0d10' : '#fff'; c.fillRect(x + i * s, y + j * s, s + 0.5, s + 0.5); } };

// iki yüzü de doğru okunan pankart (yerel -z'den gelen yarışçı ön yüzü görür)
function bannerGeo(w, h, nx, ny, weight) {
  const mk = (front) => {
    const P = [], U = [], W = [], I = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny; P.push((u - 0.5) * w, (v - 0.5) * h, front ? -0.012 : 0.012); U.push(front ? 1 - u : u, v); W.push(weight(u, v)); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; if (front) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); g.setIndex(I); g.computeVertexNormals(); return g;
  };
  return mergeGeometries([mk(true), mk(false)]);
}

function startArt(name) {
  return canvas(lowMem() ? 1024 : 2048, lowMem() ? 128 : 256, (c, W, H) => {
    c.scale(H / 256, H / 256); const w = W * 256 / H, h = 256, g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#0b2f7a'); g.addColorStop(0.55, '#1660c9'); g.addColorStop(1, '#0a2a6c');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.07)'; for (let x = -200; x < w; x += 150) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 70, h); c.lineTo(x + 190, 0); c.lineTo(x + 120, 0); c.fill(); }
    peaks(c, 30, h, 420, 190, 'rgba(255,255,255,.16)', 'rgba(255,255,255,.35)'); peaks(c, w - 460, h, 420, 170, 'rgba(255,255,255,.12)', 'rgba(255,255,255,.3)');
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, name, 'italic 900', 142, w * 0.62); c.fillText(name, w * 0.42, h * 0.5);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(w * 0.745, 46); c.lineTo(w * 0.965, 46); c.lineTo(w * 0.945, 210); c.lineTo(w * 0.725, 210); c.closePath(); c.fill();
    c.fillStyle = '#0f4fae'; fit(c, 'BAŞLANGIÇ', 'italic 900', 88, w * 0.19); c.fillText('BAŞLANGIÇ', w * 0.845, 131);
    flake(c, w * 0.075, 126, 70, '#fff');
    c.fillStyle = '#ffb51f'; c.fillRect(0, h - 14, w, 14); c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(0, 0, w, 8);
    c.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 24; x < w; x += 58) { c.beginPath(); c.arc(x, 15, 4, 0, 7); c.fill(); } // kuşgözleri
  });
}
function finishArt(name) {
  return canvas(lowMem() ? 1024 : 2048, lowMem() ? 128 : 256, (c, W, H) => {
    c.scale(H / 256, H / 256); const w = W * 256 / H, h = 256; c.fillStyle = '#f7f8fa'; c.fillRect(0, 0, w, h);
    checks(c, 0, 0, 300, h, 5); checks(c, w - 300, 0, 300, h, 5);
    c.fillStyle = '#d5202b'; c.beginPath(); c.moveTo(270, 0); c.lineTo(w - 230, 0); c.lineTo(w - 270, h); c.lineTo(230, h); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = F('italic 900', 196); c.fillText('BİTİŞ', w * 0.31, h * 0.54);
    fit(c, name, 'italic 800', 104, w * 0.34); c.fillText(name, w * 0.68, h * 0.42);
    c.font = F('700', 44); c.fillStyle = '#ffd9a0'; c.fillText('BUZ KAYAĞI KUPASI', w * 0.68, h * 0.76);
  });
}

// ---- yere oturan şerit: kara püskürtülmüş boya gibi, kenarı aşınmış ----
function lineOnSnow(g, track, hAt, A, d, len, draw, name) {
  const S = track.samples, s = S[Math.min(track.N - 1, Math.round(d / 2))], W = track.half * 2, NX = 44, NZ = 5, P = [], U = [], I = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const lx = (i / NX - 0.5) * W, lz = (j / NZ - 0.5) * len, x = s.x + s.nx * lx + s.tx * lz, z = s.z + s.nz * lx + s.tz * lz; P.push(x, hAt(x, z) + 0.05, z); U.push(i / NX, j / NZ); }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals();
  const T = canvas(1024, 64, (c, w, h) => {
    draw(c, w, h);
    const im = c.getImageData(0, 0, w, h), a = im.data; // kar taneleri boyanın arasından görünür
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(1, Math.min(y, h - 1 - y) / 7 + 0.25 * vnoise(x * 0.09, y * 0.4)), n = vnoise(x * 0.35, y * 0.7) * 0.6 + vnoise(x * 0.06, y * 0.12 + 9) * 0.55; a[(y * w + x) * 4 + 3] = 255 * Math.max(0, Math.min(1, e * (1.12 - n * 0.42))) * (a[(y * w + x) * 4 + 3] / 255); }
    c.putImageData(im, 0, 0);
  });
  const mat = new THREE.MeshStandardMaterial({ map: T, roughness: 0.85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.name = name; m.renderOrder = 1; g.add(m);
}

// kare kesitli kafes kiriş (a → b), genişlik t
function truss(kit, a, b, t, col, seg = 0.95) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(), n = Math.max(1, Math.round(L / seg)), vert = Math.abs(D.y) > Math.abs(D.x);
  D.divideScalar(L); const u = vert ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), w = new THREE.Vector3(0, 0, 1), C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const P = (f, k) => { const c = C4[k % 4], p = A.clone().addScaledVector(D, f * L).addScaledVector(u, c[0] * t / 2).addScaledVector(w, c[1] * t / 2); return [p.x, p.y, p.z]; };
  for (let k = 0; k < 4; k++) kit.bar('metal', P(0, k), P(1, k), 0.09, col);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) kit.bar('metal', P(i / n, i % 2 ? k : k + 1), P((i + 1) / n, i % 2 ? k + 1 : k), 0.04, col);
}

export function buildGates(g, track, hAt, A, updaters, hi) {
  const S = track.samples, N = track.N, { half } = track, name = (track.map.resort || track.map.name).toLocaleUpperCase('tr');
  const at = (d) => S[Math.max(0, Math.min(N - 1, Math.round(d / 2)))];
  const place = (d) => { // yerel eksen: +x pistin solu, +z ileri; y0 orta zemin
    const s = at(d), yaw = Math.atan2(s.tx, s.tz), y0 = hAt(s.x, s.z);
    return { s, yaw, y0, W: (x, z) => [s.x + s.nx * x + s.tx * z, s.z + s.nz * x + s.tz * z], gy: (x, z) => hAt(s.x + s.nx * x + s.tx * z, s.z + s.nz * x + s.tz * z) - y0 };
  };

  // ---- BAŞLANGIÇ: metal kafes kapı, altında gerilmiş kumaş pankart ----
  {
    const p = place(track.startD), kit = new Kit().at(p.s.x, p.y0, p.s.z, p.yaw), X = half + 1.7, top = 9.2, C = 0xb9c1c9;
    for (const sd of [-1, 1]) {
      const y = p.gy(sd * X, 0); truss(kit, [sd * X, y - 0.3, 0], [sd * X, top + 0.35, 0], 0.62, C);
      kit.box('paint', 1.9, 0.75, 1.7, sd * X, y + 0.2, 0, 0x1a56b8).snowSlab(1.95, 1.75, 0.3, sd * X, y + 0.55, 0, sd + 2); // su dolu ağırlık
      for (const z of [-1, 1]) kit.bar('metal', [sd * X, 4.6, 0], [sd * (X + 1.1), y + 0.1, z * 1.9], 0.05, C);
      kit.snowSlab(0.8, 0.8, 0.24, sd * X, top + 0.66, 0, 7);
    }
    truss(kit, [-X, top, 0], [X, top, 0], 0.62, C, 0.85); kit.snowSlab(X * 2 - 0.6, 0.72, 0.2, 0, top + 0.31, 0, 11);
    const bw = X * 2 - 1.3, bh = 2.05, by = top - 0.5 - bh / 2;
    for (let x = -bw / 2 + 0.15; x <= bw / 2; x += 1.32) kit.bar('metal', [x, by + bh / 2 - 0.03, 0], [x, top - 0.28, 0], 0.025, 0xe8e8e8); // askı ipleri
    for (const sd of [-1, 1]) kit.bar('metal', [sd * bw / 2, by - bh / 2, 0], [sd * X, by - bh / 2 - 0.5, 0], 0.025, 0xe8e8e8);
    for (const m of kit.build(A, 'baslangicKapi')) g.add(m);
    const mat = new THREE.MeshStandardMaterial({ map: startArt(name), roughness: 0.72 }); if (hi) clothMaterial(mat, 0.13, 2.6);
    const b = new THREE.Mesh(bannerGeo(bw, bh, 48, 6, (u, v) => (1 - v) * Math.min(1, Math.min(u, 1 - u) * 9) * 1.15), mat);
    b.position.set(p.s.x, p.y0 + by, p.s.z); b.rotation.y = p.yaw; b.castShadow = true; b.name = 'pankart'; g.add(b);
    lineOnSnow(g, track, hAt, A, track.startD, 0.9, (c, w, h) => { c.fillStyle = '#c91f2b'; c.fillRect(0, 0, w, h); }, 'baslangicCizgi');
    startHut(g, track, place(track.startD - 5), A, track.map.liftSide || 1);
  }

  // ---- BİTİŞ: şişme kemer ----
  {
    const p = place(track.finishD), X = half + 2.1, R = 1.0, top = 9.3, kit = new Kit().at(p.s.x, p.y0, p.s.z, p.yaw), yL = p.gy(X, 0), yR = p.gy(-X, 0);
    // eksen eğrisi: iki ayak, köşeleri kırık (gerçek şişme kemerler gibi üç dik kesim)
    const c3 = [[X, yL - 0.4], [X, 5.4], [X - 0.75, 7.6], [X - 3.0, top], [-X + 3.0, top], [-X + 0.75, 7.6], [-X, 5.4], [-X, yR - 0.4]].map((v) => new THREE.Vector3(v[0], v[1], 0));
    const pts = []; for (let i = 0; i < c3.length - 1; i++) { const n = i === 3 ? 26 : i === 0 || i === 6 ? 7 : 3; for (let k = 0; k < n; k++) pts.push(c3[i].clone().lerp(c3[i + 1], k / n)); } pts.push(c3[c3.length - 1]);
    const NR = 14, P = [], C = [], I = [], W = [], red = new THREE.Color(0xd8202c), wh = new THREE.Color(0xf4f5f7), dk = new THREE.Color(0x15181e), total = pts.length - 1; let acc = 0; const col = new THREE.Color();
    for (let i = 0; i <= total; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(total, i + 1)], t = b.clone().sub(a).normalize(), n = new THREE.Vector3(t.y, -t.x, 0); if (i) acc += pts[i].distanceTo(pts[i - 1]);
      const seam = Math.abs(((acc / 2.4) % 1) - 0.5) > 0.42 ? 0.965 : 1.02, foot = Math.min(1, 0.92 + 0.3 * Math.min(i, total - i) / 6); // dikiş yerleri hafif boğumlu
      for (let j = 0; j <= NR; j++) { const an = j / NR * Math.PI * 2, r = R * seam * foot; P.push(pts[i].x + n.x * Math.cos(an) * r, pts[i].y + n.y * Math.cos(an) * r, Math.sin(an) * r); W.push(Math.max(0, Math.min(1, pts[i].y / top)) * 0.55); const leg = Math.min(i, total - i); col.copy(leg < 1 ? dk : Math.floor(acc / 2.4) % 2 ? wh : red); C.push(col.r, col.g, col.b); }
    }
    for (let i = 0; i < total; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    // renk geçişi yumuşamasın: halkalar ayrı yüzlerle
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); tg.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); tg.setIndex(I); tg.computeVertexNormals();
    const ng = tg.toNonIndexed(), nc = ng.attributes.color, np = ng.attributes.position; for (let i = 0; i < np.count; i += 6) { const k = i; for (let j = 0; j < 6; j++) nc.setXYZ(i + j, C[I[k] * 3], C[I[k] * 3 + 1], C[I[k] * 3 + 2]); }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }); if (hi) swayMaterial(mat);
    const arch = new THREE.Mesh(ng, mat); arch.position.set(p.s.x, p.y0, p.s.z); arch.rotation.y = p.yaw; arch.castShadow = arch.receiveShadow = true; arch.name = 'sismeKemer'; g.add(arch);
    // kemere bağlı kumaş pankart (iki yüz)
    const bw = (X - 3.4) * 2, bh = 2.3, art = finishArt(name);
    for (const f of [-1, 1]) {
      const bg = new THREE.PlaneGeometry(bw, bh, 40, 5), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const y = bp.getY(i) / (bh / 2), e = Math.abs(bp.getX(i)) / (bw / 2); bp.setZ(i, R * (1.06 - 0.14 * y * y) + (e > 0.97 ? -0.12 : 0) + 0.02 * vnoise(bp.getX(i) * 0.8, y * 2)); }
      bg.setAttribute('aW', new THREE.Float32BufferAttribute(new Float32Array(bp.count).fill(0.55), 1)); bg.computeVertexNormals(); if (f < 0) bg.rotateY(Math.PI); bg.translate(0, top - 0.02, 0);
      const bm = new THREE.MeshStandardMaterial({ map: art, roughness: 0.6 }); if (hi) swayMaterial(bm); const m = new THREE.Mesh(bg, bm); m.position.copy(arch.position); m.rotation.y = p.yaw; m.name = 'pankart'; g.add(m);
    }
    // kemerin sırtında kar, gergi ipleri, kum torbaları, hava pompası
    kit.snowSlab((X - 3.2) * 2, 1.0, 0.26, 0, top + R * 0.9, 0, 21);
    for (const sd of [-1, 1]) {
      const y = sd > 0 ? yL : yR;
      for (const z of [-1, 1]) { kit.bar('paint', [sd * (X - 0.2), 6.4, z * 0.8], [sd * (X + 2.4), p.gy(sd * (X + 2.4), z * 4.2) + 0.1, z * 4.2], 0.03, 0xf2d21c); kit.box('paint', 0.7, 0.34, 0.45, sd * (X + 2.4), p.gy(sd * (X + 2.4), z * 4.2) + 0.12, z * 4.2, 0x2b2f36); }
      kit.snowSlab(2.6, 2.8, 0.34, sd * X, y - 0.05, 0, 31 + sd);
      kit.box('paint', 0.75, 0.75, 0.75, sd * (X + 1.75), y + 0.38, 0.9, 0xe0a315).cyl('paint', 0.28, 0.28, 0.06, 12, sd * (X + 1.75), y + 0.4, 1.29, 0x1b1e23, Math.PI / 2).cyl('paint', 0.2, 0.24, 0.9, 8, sd * (X + 1.2), y + 0.4, 0.6, 0x2a2e35, 0, 0, Math.PI / 2);
    }
    for (const m of kit.build(A, 'bitisKapi')) g.add(m);
    lineOnSnow(g, track, hAt, A, track.finishD, 2.6, (c, w, h) => { const n = 4, sz = h / n; for (let i = 0; i * sz < w; i++) for (let j = 0; j < n; j++) { c.fillStyle = (i + j) % 2 ? '#15171b' : '#f3f5f8'; c.fillRect(i * sz, j * sz, sz, sz); } }, 'bitisCizgi');
    finishFlags(g, track, hAt, at, hi);
    return { clock: ledClock(g, place(track.finishD - 15.5), track, A, updaters), celebrate: hi ? confetti(g, p, X, updaters) : confetti(g, p, X, updaters, 0.4) };
  }
}
// şişme kemer: hafif nefes alır gibi salınır
function swayMaterial(mat) {
  mat.onBeforeCompile = (sh) => { sh.uniforms.uWind = firWind; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aW; uniform float uWind;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += aW * (sin(uWind * 1.1) * 0.16 + sin(uWind * 2.7 + position.x * 0.25) * 0.07); transformed.y += aW * sin(uWind * 1.7 + position.x * 0.3) * 0.05;'); };
  mat.customProgramCacheKey = () => 'kemer';
}

function startHut(g, track, p, A, sd) { // çıkış kulübesi: üstü karlı küçük ahşap kabin, önü açık, içinde bank ve duvarda kayaklar
  const x = sd * (track.half + 5.2), [wx, wz] = p.W(x, 0), y = p.y0 + Math.max(p.gy(x - 1.6, 0), p.gy(x + 1.6, 0), p.gy(x, 1.8)) - 0.1, kit = new Kit().at(wx, y, wz, p.yaw - Math.sign(x) * Math.PI / 2), D = 0x5a4130, T = 0xd9ba95;
  kit.box('stone', 4.6, 4, 3.4, 0, -1.85, 0, 0xc6c9cc).box('wood', 4.4, 0.14, 3.2, 0, 0.2, 0, 0xa58c72);
  kit.box('wood', 4.4, 2.6, 0.12, 0, 1.55, -1.54, T).box('wood', 0.12, 2.6, 3.1, -2.14, 1.55, 0, T).box('wood', 0.12, 2.6, 3.1, 2.14, 1.55, 0, T).box('wood', 1.1, 2.6, 0.12, -1.6, 1.55, 1.5, T).box('wood', 1.1, 2.6, 0.12, 1.6, 1.55, 1.5, T).box('wood', 2.2, 0.5, 0.12, 0, 2.6, 1.5, T);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box('wood', 0.2, 2.75, 0.2, sx * 2.16, 1.55, sz * 1.54, D);
  for (const s of [-1, 1]) kit.box('wood', 0.16, 2.1, 0.18, s * 1.06, 1.25, 1.52, D);
  kit.box('wood', 5.3, 0.14, 4.5, 0, 3.05, 0.15, D, 0.12).snowSlab(5.4, 4.6, 0.6, 0, 3.12, 0.15, 13, 0.12);
  for (let i = 0; i < 11; i++) { const L = 0.18 + 0.45 * vnoise(i * 2.3, 5); kit.add('ice', new THREE.ConeGeometry(0.03 + L * 0.05, L, 5, 1, true), 0xdff0ff, -2.4 + i * 0.48, 2.74 - L / 2, 2.38, Math.PI); }
  kit.box('glow', 0.9, 0.34, 0.05, 0, 2.62, 1.58, 0xffcf8a).box('wood', 2.6, 0.1, 0.45, 0, 0.72, -1.2, 0xb98d62).box('glow', 0.18, 0.18, 0.18, 0, 2.65, 0, 0xffd79a);
  [0xd22a2a, 0x2456c4, 0xe8b020, 0x1c8a6a].forEach((c, i) => { for (const k of [0, 0.12]) kit.box('paint', 0.09, 1.75, 0.03, 2.25, 1.15, -1.0 + i * 0.5 + k, c, 0, Math.PI / 2, 0.1); });
  for (const m of kit.build(A, 'cikisKulubesi')) g.add(m);
}

// bitiş düzlüğünde yüksek direkli bayraklar
function finishFlags(g, track, hAt, at, hi) {
  const pole = new THREE.CylinderGeometry(0.045, 0.065, 7.4, 7).translate(0, 3.6, 0), cloth = new THREE.PlaneGeometry(2.1, 1.35, 10, 4).translate(1.1, 6.45, 0), ball = new THREE.IcosahedronGeometry(0.1, 1).translate(0, 7.35, 0), base = new THREE.CylinderGeometry(0.35, 0.5, 0.35, 8).translate(0, 0.05, 0);
  const geo = paintedMerge([[pole, 0xe4e7ea], [ball, 0xf2c335], [base, 0xf4f8ff], [cloth, 0xffffff, (x) => x * 0.55]]), c = geo.attributes.color, w = geo.attributes.aW, T = new Float32Array(c.count); for (let i = 0; i < c.count; i++) T[i] = w.getX(i) > 0 || (c.getX(i) === 1 && c.getY(i) === 1) ? 1 : 0;
  const L = []; for (let d = track.finishD - 48; d < track.finishD - 3; d += 9) for (const sd of [-1, 1]) L.push([d, sd]);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }); if (hi) clothMaterial(mat, 0.26, 5);
  const byCol = [[0xd8202c, 0], [0xf5f6f8, 1], [0x1e5fd0, 2]];
  for (const [col, k] of byCol) {
    const list = L.filter((_, i) => (Math.floor(i / 2) + (i % 2)) % 3 === k); if (!list.length) continue;
    const gg = geo.clone(), cc = gg.attributes.color, cl = new THREE.Color(col); for (let i = 0; i < cc.count; i++) if (T[i]) cc.setXYZ(i, cl.r, cl.g, cl.b);
    const im = new THREE.InstancedMesh(gg, mat, list.length);
    list.forEach(([d, sd], i) => { const s = at(d), lat = sd * (track.half + 1.5), x = s.x + s.nx * lat, z = s.z + s.nz * lat; q.setFromAxisAngle(UP, Math.atan2(s.tx, s.tz) + 0.35); im.setMatrixAt(i, m4.compose(V.set(x, hAt(x, z) - 0.15, z), q, S1)); });
    im.castShadow = true; im.name = 'bitisBayrak'; im.computeBoundingSphere(); im.boundingSphere.radius += 2; g.add(im);
  }
}

// ışıklı süre ekranı: yarış süresini gösterir (yalnız yakındayken, saniyede 10 kez çizilir)
function ledClock(g, p, track, A, updaters) {
  const sd = -(track.map.liftSide || 1), x = sd * (track.half + 3.4), [wx, wz] = p.W(x, 0), gy = p.gy(x, 0), Y = Math.max(gy, -1) + 5.1, yaw = p.yaw + Math.PI - sd * 0.32, kit = new Kit().at(wx, p.y0, wz, yaw), w = 5.0, h = 1.7;
  kit.box('paint', w + 0.24, h + 0.24, 0.34, 0, Y, -0.2, 0x16181d).snowSlab(w + 0.2, 0.4, 0.2, 0, Y + h / 2 + 0.11, -0.2, 5);
  for (const s of [-1, 1]) { truss(kit, [s * 1.9, gy - 1.5, -0.45], [s * 1.9, Y + h / 2, -0.45], 0.3, 0xa9b2bb, 0.6); kit.bar('metal', [s * 1.9, Y - 0.6, -0.6], [s * 1.9, gy - 0.2, -2.6], 0.06, 0xa9b2bb); }
  for (const m of kit.build(A, 'sureEkrani')) g.add(m);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 174; const c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  const grid = document.createElement('canvas'); grid.width = 512; grid.height = 174; { const k = grid.getContext('2d'); k.fillStyle = 'rgba(0,0,0,.42)'; for (let i = 0; i < 512; i += 5) k.fillRect(i, 0, 1.4, 174); for (let i = 0; i < 174; i += 5) k.fillRect(0, i, 512, 1.4); } // LED noktaları
  let last = ''; const st = { ms: 0 };
  const draw = (txt) => { last = txt; c.fillStyle = '#06080b'; c.fillRect(0, 0, 512, 174); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffb020'; c.font = '900 118px ui-monospace, Menlo, Consolas, monospace'; c.fillText(txt, 256, 100); c.font = F('800', 26); c.fillStyle = '#59d0ff'; c.fillText('SÜRE', 256, 24); c.drawImage(grid, 0, 0); t.needsUpdate = true; };
  draw('0:00.0');
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(wx, p.y0 + Y, wz); m.rotation.y = yaw; m.name = 'sureEkrani'; g.add(m);
  updaters.push((dt, time, cam) => { if (!cam || (cam.x - wx) ** 2 + (cam.z - wz) ** 2 > 150 * 150) return; const ds = Math.floor(st.ms / 100), txt = `${Math.floor(ds / 600)}:${String(Math.floor(ds / 10) % 60).padStart(2, '0')}.${ds % 10}`; if (txt !== last) draw(txt); });
  return st;
}

// bitişte iki yandan fırlayan kâğıt konfeti: hareket gölgelendiricide, bitince hiç çizilmez
function confetti(g, p, X, updaters, k = 1) {
  const n = Math.round(560 * k), geo = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4), C = new Float32Array(n * 3), cs = [0xe8262b, 0xf6c21c, 0x1f7be0, 0xf5f6f8, 0x18a85c, 0xff7a1a].map((c) => new THREE.Color(c));
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < n; i++) { a.set([Math.random(), Math.random(), Math.random(), i % 2 ? 1 : -1], i * 4); cs[i % 6].toArray(C, i * 3); }
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); geo.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3));
  const mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uX: { value: X } }, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aS; attribute vec3 aC; uniform float uT, uX; varying vec3 vC; varying float vL;
      void main(){ float t = max(0.0, uT - aS.y * 0.5), dr = (1.0 - exp(-1.6 * t)) / 1.6; float sp = 10.0 + aS.x * 24.0;
        vec3 c = vec3(aS.w * (uX - 0.6), 1.2, 0.0); vec3 v = vec3(-aS.w * (0.45 + aS.z * 0.5), 0.95 + aS.y * 0.4, (aS.z - 0.5) * 0.9 + 0.35) * sp; c += v * dr; c.y -= 1.9 * (t - dr) ; c.x += sin(t * 3.0 + aS.x * 20.0) * 0.35;
        float a1 = t * (5.0 + aS.x * 7.0) + aS.y * 6.0, a2 = t * (3.0 + aS.z * 6.0); vec3 q = position * vec3(0.22, 0.13, 1.0); q.yz = mat2(cos(a1), sin(a1), -sin(a1), cos(a1)) * q.yz; q.xz = mat2(cos(a2), sin(a2), -sin(a2), cos(a2)) * q.xz;
        vC = aC; vL = 0.62 + 0.45 * abs(cos(a1)); gl_Position = projectionMatrix * modelViewMatrix * vec4(c + q * step(0.001, t), 1.0); }`,
    fragmentShader: 'varying vec3 vC; varying float vL; void main(){ gl_FragColor = vec4(vC * vL, 1.0);\n #include <colorspace_fragment>\n }' });
  const m = new THREE.Mesh(geo, mat); m.position.set(p.s.x, p.y0, p.s.z); m.rotation.y = p.yaw; m.frustumCulled = false; m.visible = false; m.name = 'konfeti'; g.add(m);
  updaters.push((dt) => { if (!m.visible) return; mat.uniforms.uT.value += dt; if (mat.uniforms.uT.value > 7) m.visible = false; });
  return () => { mat.uniforms.uT.value = 0; m.visible = true; };
}

// ---------------- reklam panoları ----------------
// Çit filesinin önünde, alüminyum çerçeveye gerilmiş vinil: hafif bombeli ve kırışık, köşelerinde bağlama halkası, üstünde kar. İsimler oyuna özel, gerçek marka değil.
export function buildBoards(g, track, hAt, A) {
  const name = (track.map.resort || track.map.name).toLocaleUpperCase('tr'), { half } = track, S = track.samples;
  const at = (d) => { const u = Math.max(0, Math.min(track.N - 1.001, d / 2)), i = Math.floor(u), f = u - i, a = S[i], b = S[i + 1], o = {}; for (const k of ['x', 'z', 'nx', 'nz', 'tx', 'tz']) o[k] = a[k] + (b[k] - a[k]) * f; return o; };
  const B = [[name, '#c81f2b', '#8f1019', 'peaks'], ['BUZ KAYAĞI KUPASI', '#123a8c', '#0a2459', 'flake'], ['TOZKAR KAYAK', '#f2f4f6', '#d8dde2', 'peaks', '#14171c', '#e2541b'], ['KAR TANESİ KAFE', '#0e6d64', '#08433d', 'flake'], ['DAĞ KURTARMA 112', '#ef8a12', '#c9650a', 'cross'], ['BEYAZ ÇİZGİ KAYAK OKULU', '#23272e', '#0f1115', 'stripe', '#ffffff', '#3fb4ff']];
  const n = B.length, map = canvas(lowMem() ? 512 : 1024, (lowMem() ? 128 : 256) * n, (c, W, H) => {
    const k = W / 1024; c.scale(k, k);
    B.forEach(([t, c1, c2, art, ink = '#fff', ac = 'rgba(255,255,255,.9)'], i) => {
      c.save(); c.translate(0, i * 256); c.beginPath(); c.rect(0, 0, 1024, 256); c.clip();
      const gr = c.createLinearGradient(0, 0, 1024, 256); gr.addColorStop(0, c1); gr.addColorStop(1, c2); c.fillStyle = gr; c.fillRect(0, 0, 1024, 256);
      c.fillStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.moveTo(620, 0); c.lineTo(820, 0); c.lineTo(660, 256); c.lineTo(460, 256); c.fill();
      if (art === 'peaks') peaks(c, 34, 200, 210, 140, ac, ink === '#fff' ? c2 : '#fff'); else if (art === 'flake') flake(c, 138, 128, 82, ac);
      else if (art === 'cross') { c.fillStyle = '#fff'; c.beginPath(); c.arc(138, 128, 84, 0, 7); c.fill(); c.fillStyle = '#c8201f'; c.fillRect(114, 72, 48, 112); c.fillRect(82, 104, 112, 48); }
      else { c.strokeStyle = ac; c.lineWidth = 22; for (const o of [0, 44, 88]) { c.beginPath(); c.moveTo(46 + o, 206); c.quadraticCurveTo(80 + o, 120, 140 + o, 50); c.stroke(); } }
      c.fillStyle = ink; c.textAlign = 'left'; c.textBaseline = 'middle';
      const parts = t.length > 14 && t.includes(' ') ? (() => { const w = t.split(' '), h = Math.ceil(w.length / 2); return [w.slice(0, h).join(' '), w.slice(h).join(' ')]; })() : [t];
      let px = 999; for (const s of parts) { fit(c, s, 'italic 900', parts.length > 1 ? 104 : 142, 700); px = Math.min(px, parseFloat(c.font.match(/([\d.]+)px/)[1])); } c.font = F('italic 900', px);
      parts.forEach((s, j) => c.fillText(s, 282, parts.length > 1 ? 78 + j * 104 : 134));
      c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, 0, 1024, 5); c.fillRect(0, 251, 1024, 5);
      c.fillStyle = 'rgba(225,228,232,.95)'; for (let x = 18; x < 1024; x += 141) for (const y of [15, 241]) { c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); }
      c.restore();
    });
  });
  const vinyl = new THREE.MeshStandardMaterial({ map, roughness: 0.38, side: THREE.DoubleSide }), W = 4.1, HH = 1.0, NX = 14, NY = 4, tilt = -0.12;
  const spots = []; for (const [d0, d1] of [[track.finishD - 118, track.finishD - 4], [track.startD + 6, track.startD + 62]]) for (const sd of [-1, 1]) { 
    // aralık çit boyunca ölçülür: virajın iç yanında panolar üst üste binmez
    let k = sd > 0 ? 0 : 3, yol = 9, px = null, pz = 0;
    for (let d = d0; d < d1; d += 0.25) { const s = at(d), x = s.x + s.nx * sd * (half + 0.2), z = s.z + s.nz * sd * (half + 0.2); if (px !== null) yol += Math.hypot(x - px, z - pz); px = x; pz = z; if (yol >= 4.7) { spots.push([d, sd, k++ % n]); yol = 0; } }
  }
  // uzun pano dizisi 40 m'lik parçalar hâlinde tek ağ
  const groups = new Map(); spots.forEach((p) => { const k = Math.floor(p[0] / 40) + ':' + p[1]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
  for (const list of groups.values()) {
    const P = [], U = [], I = [], kit = new Kit();
    for (const [d, sd, art] of list) {
      const s = at(d), lat = sd * (half + 0.2), X = s.x + s.nx * lat, Z = s.z + s.nz * lat, yaw = Math.atan2(s.tx, s.tz) - sd * Math.PI / 2, cx = Math.cos(yaw), sx = Math.sin(yaw);
      const wp = (lx, ly, lz) => { const x = X + cx * lx + sx * lz, z = Z - sx * lx + cx * lz; return [x, hAt(X + cx * lx, Z - sx * lx) + ly, z]; }; // pano zeminin eğimini izler
      const o = P.length / 3, ph = d * 1.7;
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
        const u = i / NX, v = j / NY, e = Math.sin(Math.PI * u) * Math.sin(Math.PI * v), wr = 0.05 * e + 0.018 * Math.sin(u * 23 + v * 9 + ph) * (0.35 + Math.abs(v - 0.5)) + 0.02 * (vnoise(u * 7 + ph, v * 4) - 0.5);
        P.push(...wp((u - 0.5) * W, 0.22 + v * HH, tilt * v + wr)); U.push(u, 1 - (art + 1 - v) / n);
      }
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = o + j * (NX + 1) + i, b = a + NX + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
      const C = 0xc3cad1, hw = W / 2 + 0.05, tz = tilt - 0.02, y1 = 0.22 + HH + 0.04;
      for (const e of [-1, 0, 1]) { kit.bar('metal', wp(e * hw, -0.15, 0), wp(e * hw, y1, tz), 0.05, C); if (e) kit.bar('metal', wp(e * hw, y1 - 0.15, tz), wp(e * hw, 0, -0.62), 0.035, C); }
      kit.bar('metal', wp(-hw, y1, tz), wp(hw, y1, tz), 0.05, C).bar('metal', wp(-hw, 0.18, -0.02), wp(hw, 0.18, -0.02), 0.045, C);
      const a = wp(-hw, y1, tz), b = wp(hw, y1, tz), g1 = new THREE.CapsuleGeometry(0.075, W * 0.94, 2, 6); // çerçevenin üstünde ince kar
      g1.scale(1.25, 1, 0.9); g1.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize())); kit.add('snow', g1, 0xf6f9ff, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.06, (a[2] + b[2]) / 2);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, vinyl); m.castShadow = m.receiveShadow = true; m.name = 'reklamPano'; g.add(m);
    for (const f of kit.build(A, 'panoCerceve', false)) g.add(f);
  }
}
