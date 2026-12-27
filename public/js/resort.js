// Gerçek kayak merkezi çevresi: telesiyej (direkler, halatlar, hareket eden koltuklar,
// alt ve üst istasyon), dağ evleri ve kafe, kar topu makineleri, bitişte tribün ve seyirciler,
// reklam panoları ve pist numarası tabelaları.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function tex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Telesiyej hattı: pistin bir yanında, pisti izleyen direkler (keskin virajda katlanmaz)
import { yeni } from './features.js';
import { buildLift, buildHouses, buildGuns, buildStands } from './village.js';
import { buildBoards } from './gates.js';
import { tabela } from './dil.js';

export function planLift(track) {
  const { samples, N, half } = track;
  const side = track.map.liftSide || 1;
  const off = half + 17;
  const towers = [];
  let last = null;
  for (let i = 0; i < N; i += 2) {
    const s = samples[i];
    if (s.d < track.startD - 30 || s.d > track.finishD + 40) continue;
    const x = s.x + s.nx * side * off, z = s.z + s.nz * side * off;
    if (last) {
      const dx = x - last.x, dz = z - last.z;
      if (dx * s.tx + dz * s.tz < 0.5) continue; // iç virajda geri katlanma
      if (Math.hypot(dx, dz) < 46) continue;
    }
    last = { x, z, i };
    towers.push(last);
  }
  // direk yükseklikleri: halat yamaca çok yaklaşırsa direği yükselt
  const h = track.visualH || track.heightAt;
  for (const t of towers) { t.y = h(t.x, t.z); t.H = 10; }
  for (let pass = 0; pass < 3; pass++) {
    for (let k = 0; k < towers.length - 1; k++) {
      const a = towers[k], b = towers[k + 1];
      for (let f = 0.2; f < 0.9; f += 0.2) {
        const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f;
        const cy = (a.y + a.H) * (1 - f) + (b.y + b.H) * f;
        const need = h(x, z) + 7.5 - cy;
        if (need > 0) { a.H = Math.min(24, a.H + need); b.H = Math.min(24, b.H + need); }
      }
    }
  }
  return { towers, side, off };
}

// noktanın telesiyej koridoruna uzaklığı (ağaçları hattan temizlemek için)
export function nearLift(lift, x, z, r) {
  const T = lift.towers;
  for (let k = 0; k < T.length - 1; k++) {
    const a = T[k], b = T[k + 1];
    const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
    const px = a.x + dx * t - x, pz = a.z + dz * t - z;
    if (px * px + pz * pz < r * r) return true;
  }
  return false;
}

const steel = () => new THREE.MeshStandardMaterial({ color: 0x8a939e, roughness: 0.45, metalness: 0.75 });

function chalet(r, opts = {}) {
  const w = opts.w || 9 + r() * 5, d = opts.d || 7 + r() * 4, wallH = opts.h || 3.4 + r() * 1.2;
  const grp = new THREE.Group();
  const wood = tex(256, 256, (c, W, H) => {
    c.fillStyle = '#6b4428'; c.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 16) {
      const v = 80 + ((y * 37) % 40);
      c.fillStyle = `rgb(${v + 30},${v - 5},${v - 35})`; c.fillRect(0, y, W, 14);
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, y + 14, W, 2);
    }
  });
  wood.repeat.set(w / 4, wallH / 4);
  const woodMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.95 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.7 });
  const eaveMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.8 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb45a, emissiveIntensity: 0.55, roughness: 0.2 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 4, d + 0.6), stoneMat); base.position.y = -1.5;
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), woodMat); walls.position.y = 0.5 + wallH / 2;
  // beşik çatı (üstü karlı)
  const rh = d * 0.42;
  const shape = new THREE.Shape(); shape.moveTo(-d / 2 - 0.9, 0); shape.lineTo(0, rh); shape.lineTo(d / 2 + 0.9, 0); shape.lineTo(-d / 2 - 0.9, 0);
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: w + 1.6, bevelEnabled: false });
  roofGeo.translate(0, 0, -(w + 1.6) / 2); roofGeo.rotateY(Math.PI / 2);
  const roof = new THREE.Mesh(roofGeo, roofMat); roof.position.y = 0.5 + wallH;
  const under = new THREE.Mesh(roofGeo, eaveMat); under.position.y = 0.5 + wallH - 0.25; under.scale.set(1, 0.95, 1);
  grp.add(base, walls, under, roof);
  // pencereler
  const wins = [];
  for (const sd of [-1, 1]) {
    for (let x = -w / 2 + 1.6; x < w / 2 - 1; x += 2.4) {
      const wg = new THREE.PlaneGeometry(1.1, 1.3);
      if (sd < 0) wg.rotateY(Math.PI);
      wg.translate(x, 0.5 + wallH * 0.55, sd * (d / 2 + 0.02));
      wins.push(wg);
    }
  }
  if (wins.length) grp.add(new THREE.Mesh(mergeGeometries(wins), winMat));
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.6, 0.8), stoneMat); chim.position.set(w * 0.25, 0.5 + wallH + rh * 0.6, d * 0.15); grp.add(chim);
  // balkon korkuluğu
  if (opts.balcony) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, 2.4), eaveMat); deck.position.set(0, 0.5, d / 2 + 1.2); grp.add(deck);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.12), eaveMat); rail.position.set(0, 1.5, d / 2 + 2.3); grp.add(rail);
  }
  if (opts.sign) {
    const st = tex(512, 128, (c, W, H) => {
      c.fillStyle = '#2b1a0f'; c.fillRect(0, 0, W, H);
      c.strokeStyle = '#d9b16a'; c.lineWidth = 6; c.strokeRect(6, 6, W - 12, H - 12);
      c.fillStyle = '#f5deb0'; c.font = 'bold 70px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(opts.sign, W / 2, H / 2 + 4);
    }, false);
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.1), new THREE.MeshStandardMaterial({ map: st, roughness: 0.7 }));
    sgn.position.set(0, 0.5 + wallH + 0.2, d / 2 + 0.95); grp.add(sgn);
  }
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return grp;
}

export function* buildResort(g, track, lift, quality, A, addCells) {
  const { samples, N, half } = track;
  const hAt = track.visualH || track.heightAt;
  const r = rand(track.map.id.length * 131 + 7);
  const sAt = (d) => samples[Math.max(0, Math.min(N - 1, Math.round(d / 2)))];
  const updaters = [];
  const mStl = steel();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);

  // ---------------- telesiyej ----------------
  const T = lift.towers;
  const hi = quality === 'high', newLift = yeni('teles');
  if (newLift) buildLift(g, track, lift, hAt, A, updaters, hi);
  if (!newLift && T.length > 2) {
    // direk: konik çelik gövde + T kolu + makara grupları
    const pole = new THREE.CylinderGeometry(0.28, 0.42, 1, 10); pole.translate(0, 0.5, 0);
    const arm = new THREE.BoxGeometry(5.4, 0.35, 0.4);
    const sheave = new THREE.BoxGeometry(0.5, 0.35, 2.2);
    const towerIm = new THREE.InstancedMesh(pole, mStl, T.length);
    const armIm = new THREE.InstancedMesh(mergeGeometries([arm, sheave.clone().translate(-2.5, -0.3, 0), sheave.clone().translate(2.5, -0.3, 0)]), mStl, T.length);
    T.forEach((t, k) => {
      const nb = T[Math.min(T.length - 1, k + 1)], pb = T[Math.max(0, k - 1)];
      t.yaw = Math.atan2(nb.x - pb.x, nb.z - pb.z);
      m4.compose(V.set(t.x, t.y - 0.5, t.z), q.identity(), V.clone().set(1, t.H + 0.5, 1));
      towerIm.setMatrixAt(k, m4);
      q.setFromAxisAngle(V.set(0, 1, 0), t.yaw);
      m4.compose(V.set(t.x, t.y + t.H, t.z), q, S1);
      armIm.setMatrixAt(k, m4);
    });
    towerIm.castShadow = armIm.castShadow = true;
    g.add(towerIm, armIm);

    // halat yolu: alt istasyondan (bitiş) yukarı bir hat, öbür hattan geri dönüş
    const path = [];
    for (let k = T.length - 1; k >= 0; k--) path.push(T[k]);
    const segL = [], cum = [0];
    for (let k = 0; k < path.length - 1; k++) {
      const a = path[k], b = path[k + 1];
      segL.push(Math.hypot(b.x - a.x, b.z - a.z));
      cum.push(cum[k] + segL[k]);
    }
    const L = cum[cum.length - 1];
    const cablePt = (s, lane) => {
      // s: 0..L hat boyunca; lane: +1 çıkış, -1 iniş; halat yer yer sarkar
      let k = 0; while (k < segL.length - 1 && cum[k + 1] < s) k++;
      const a = path[k], b = path[k + 1], f = (s - cum[k]) / segL[k];
      const dx = (b.x - a.x) / segL[k], dz = (b.z - a.z) / segL[k];
      const sag = Math.sin(Math.PI * f) * 1.1;
      return {
        x: a.x + (b.x - a.x) * f + dz * 2.5 * lane, z: a.z + (b.z - a.z) * f - dx * 2.5 * lane,
        y: (a.y + a.H) * (1 - f) + (b.y + b.H) * f - 0.6 - sag, yaw: Math.atan2(dx, dz),
      };
    };
    const cableMat = new THREE.LineBasicMaterial({ color: 0x2a2d33 });
    for (const lane of [1, -1]) {
      const pts = [];
      for (let s = 0; s <= L; s += 4) { const p = cablePt(s, lane); pts.push(new THREE.Vector3(p.x, p.y, p.z)); }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
    }
    // koltuk: askı, oturak, sırtlık, güvenlik barı (4 kişilik)
    const seatMat = new THREE.MeshStandardMaterial({ color: track.map.liftColor || 0x2f6fd6, roughness: 0.5, metalness: 0.2 });
    const hanger = new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6); hanger.translate(0, -1.3, 0);
    const seat = new THREE.BoxGeometry(2.2, 0.14, 0.62); seat.translate(0, -2.6, 0.1);
    const back = new THREE.BoxGeometry(2.2, 0.75, 0.1); back.translate(0, -2.2, -0.22);
    const bar = new THREE.BoxGeometry(2.2, 0.06, 0.06); bar.translate(0, -2.0, 0.55);
    const chairGeo = mergeGeometries([hanger, seat, back, bar].map((x) => x.index ? x.toNonIndexed() : x));
    const gap = 16;
    const nC = Math.floor((L * 2) / gap);
    const chairs = new THREE.InstancedMesh(chairGeo, seatMat, nC);
    chairs.castShadow = true;
    // bazı koltuklarda oturan kayakçılar (basit gövdeler)
    const riderGeo = new THREE.CapsuleGeometry(0.22, 0.5, 3, 6); riderGeo.translate(0, -2.15, 0.05);
    const riderMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    const riders = [];
    for (let k = 0; k < nC; k++) if (r() < 0.45) riders.push({ k, dx: (r() - 0.5) * 1.6, c: new THREE.Color().setHSL(r(), 0.7, 0.45) });
    const riderIm = new THREE.InstancedMesh(riderGeo, riderMat, Math.max(1, riders.length));
    riders.forEach((rd, j) => riderIm.setColorAt(j, rd.c));
    g.add(chairs, riderIm);
    const speed = 5;
    const chairAt = (k, t) => {
      let s = (k * gap + t * speed) % (L * 2);
      const up = s < L; // yukarı çıkan hat
      const p = up ? cablePt(s, 1) : cablePt(L * 2 - s, -1);
      return { p, yaw: p.yaw + (up ? 0 : Math.PI) };
    };
    let acc = 1;
    updaters.push((dt, time, cam) => {
      acc += dt;
      if (acc < 1 / 30) return; // koltuklar yavaş: saniyede 30 güncelleme yeter
      acc = 0;
      let j = 0;
      for (let k = 0; k < nC; k++) {
        const { p, yaw } = chairAt(k, time);
        q.setFromAxisAngle(V.set(0, 1, 0), yaw);
        m4.compose(V.set(p.x, p.y, p.z), q, S1);
        chairs.setMatrixAt(k, m4);
        if (riders[j] && riders[j].k === k) {
          m4.compose(V.set(p.x + Math.cos(yaw) * riders[j].dx, p.y, p.z - Math.sin(yaw) * riders[j].dx), q, S1);
          riderIm.setMatrixAt(j, m4); j++;
        }
      }
      chairs.instanceMatrix.needsUpdate = true;
      riderIm.instanceMatrix.needsUpdate = true;
    });
    // istasyonlar: alt (bitişte) ve üst (başlangıçta)
    for (const [t, top] of [[T[0], true], [T[T.length - 1], false]]) {
      const st = new THREE.Group();
      const hall = new THREE.Mesh(new THREE.BoxGeometry(9, 6, 14), new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.6 }));
      hall.position.y = 3;
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.5, 24), mStl);
      wheel.position.set(0, 10, top ? -4 : 4);
      const roofS = new THREE.Mesh(new THREE.BoxGeometry(10, 0.6, 15), new THREE.MeshStandardMaterial({ color: track.map.liftColor || 0x2f6fd6, roughness: 0.5 }));
      roofS.position.y = 6.3;
      const mast = new THREE.Mesh(new THREE.BoxGeometry(1, 10, 1), mStl); mast.position.set(0, 5, top ? -4 : 4);
      st.add(hall, roofS, mast, wheel);
      st.position.set(t.x, hAt(t.x, t.z) - 0.5, t.z);
      st.rotation.y = t.yaw;
      st.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(st);
    }
  }

  yield;
  // ---------------- dağ evleri ----------------
  const other = -(lift.side || 1), oldHouse = !yeni('evler');
  if (!oldHouse) buildHouses(g, track, lift, hAt, A, sAt, hi);
  const placeHouse = (d, lat, opts) => {
    if (!oldHouse) return;
    const s = sAt(d);
    const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
    const hsn = chalet(r, opts);
    hsn.position.set(x, hAt(x, z), z);
    hsn.rotation.y = Math.atan2(s.tx, s.tz) + Math.PI / 2 * Math.sign(lat);
    g.add(hsn);
  };
  const resort = track.map.resort || track.map.name;
  placeHouse(track.startD - 10, other * (half + 14), { sign: tabela('BAŞLANGIÇ'), balcony: false, w: 8, d: 6 });
  placeHouse(track.startD + 30, other * (half + 30), {});
  placeHouse((track.startD + track.finishD) / 2, other * (half + 16), { sign: tabela('KAFE'), balcony: true, w: 14, d: 9 });
  placeHouse(track.finishD + 30, other * (half + 15), { sign: tabela(resort), balcony: true, w: 16, d: 10, h: 5 });
  placeHouse(track.finishD + 55, other * (half + 32), { balcony: true });
  placeHouse(track.finishD + 10, (lift.side || 1) * (half + 40), {});

  yield;
  // ---------------- kar topu makineleri (fan tipi) ----------------
  if (yeni('makine')) buildGuns(g, track, lift, hAt, A, sAt, addCells, hi);
  else {
    const body = new THREE.CylinderGeometry(0.75, 0.9, 1.6, 14); body.rotateX(Math.PI / 2 - 0.35); body.translate(0, 2.3, 0);
    const legs = new THREE.CylinderGeometry(0.08, 0.12, 2.0, 5); legs.translate(0, 1, 0);
    const mBody = new THREE.MeshStandardMaterial({ color: 0xffc21a, roughness: 0.45, metalness: 0.2 });
    const spots = [];
    for (let d = track.startD + 90; d < track.finishD - 60; d += 170 + r() * 80) {
      const s = sAt(d);
      const sd = other;
      spots.push({ x: s.x + s.nx * sd * (half + 3.2), z: s.z + s.nz * sd * (half + 3.2), yaw: Math.atan2(-s.nx * sd, -s.nz * sd) + 0.6 });
    }
    const bIm = new THREE.InstancedMesh(body, mBody, spots.length);
    const lIm = new THREE.InstancedMesh(legs, mStl, spots.length);
    spots.forEach((p, k) => {
      q.setFromAxisAngle(V.set(0, 1, 0), p.yaw);
      m4.compose(V.set(p.x, hAt(p.x, p.z), p.z), q, S1);
      bIm.setMatrixAt(k, m4); lIm.setMatrixAt(k, m4);
    });
    bIm.castShadow = true;
    g.add(bIm, lIm);
    g.userData.snowGuns = spots;
  }

  yield;
  // ---------------- bitiş alanı: tribün, seyirci, panolar ----------------
  if (yeni('tribun')) buildStands(g, track, hAt, A, sAt, hi);
  else {
    const s = sAt(track.finishD + 18);
    const yaw = Math.atan2(s.tx, s.tz);
    const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    const body = new THREE.CapsuleGeometry(0.25, 0.7, 3, 6); body.translate(0, 0.6, 0);
    const people = [];
    const standMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.6, metalness: 0.4 });
    for (const sd of [-1, 1]) {
      const stand = new THREE.Group();
      for (let row = 0; row < 5; row++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(26, 0.5 + row * 0.8, 1.6), standMat);
        step.position.set(0, (0.5 + row * 0.8) / 2, row * 1.6);
        stand.add(step);
        for (let c = -12; c <= 12; c += 0.9) if (r() < 0.75) people.push({ stand, x: c + (r() - 0.5) * 0.3, y: 0.5 + row * 0.8, z: row * 1.6, col: new THREE.Color().setHSL(r(), 0.65, 0.35 + r() * 0.3) });
      }
      const px = s.x + s.nx * sd * (half + 4), pz = s.z + s.nz * sd * (half + 4);
      stand.position.set(px, hAt(px, pz) - 0.2, pz);
      stand.rotation.y = yaw + (sd > 0 ? -Math.PI / 2 : Math.PI / 2);
      stand.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(stand);
    }
    g.updateMatrixWorld(true);
    const crowd = new THREE.InstancedMesh(body, crowdMat, people.length);
    people.forEach((p, k) => {
      p.stand.updateMatrixWorld(true);
      V.set(p.x, p.y, p.z).applyMatrix4(p.stand.matrixWorld);
      m4.makeTranslation(V.x, V.y, V.z);
      crowd.setMatrixAt(k, m4); crowd.setColorAt(k, p.col);
    });
    g.add(crowd);
    // seyirciler hafifçe zıplar (tezahürat)
    const base = people.map((p, k) => { crowd.getMatrixAt(k, m4); return new THREE.Vector3().setFromMatrixPosition(m4); });
    let acc2 = 0;
    updaters.push((dt, time, cam) => {
      if (!cam || cam.distanceToSquared(base[0] || V) > 250 * 250) return;
      acc2 += dt; if (acc2 < 1 / 20) return; acc2 = 0;
      base.forEach((b, k) => {
        const j = Math.max(0, Math.sin(time * 9 + k * 1.7)) * 0.25 * ((k * 7) % 3 === 0 ? 1 : 0);
        m4.makeTranslation(b.x, b.y + j, b.z); crowd.setMatrixAt(k, m4);
      });
      crowd.instanceMatrix.needsUpdate = true;
    });
  }

  // reklam panoları (A tipi), bitiş düzlüğü ve başlangıç boyunca
  if (yeni('pano')) buildBoards(g, track, hAt, A);
  else {
    const resortName = tabela(track.map.resort || track.map.name);
    const texts = [resortName, tabela('KAYAK KULÜBÜ'), resortName + ' 2026', tabela('KAYAK FEDERASYONU'), tabela('DAĞ KURTARMA 112')];
    const colors = ['#d62828', '#1d4ed8', '#0f766e', '#7c3aed', '#ea580c'];
    const boardTex = tex(1024, 1280, (c, W, H) => {
      const rowH = H / texts.length;
      texts.forEach((t, i) => {
        c.fillStyle = colors[i]; c.fillRect(0, i * rowH, W, rowH);
        c.fillStyle = '#fff'; c.font = `bold ${Math.min(120, 1500 / t.length)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(t, W / 2, i * rowH + rowH / 2 + 6);
      });
    }, false);
    const geos = texts.map((_, i) => {
      const gg = new THREE.PlaneGeometry(4, 1);
      const uv = gg.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / texts.length);
      gg.rotateX(-0.25); gg.translate(0, 0.55, 0);
      return gg;
    });
    const mat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.5, side: THREE.DoubleSide });
    const spots = [];
    for (const [d0, d1] of [[track.finishD - 120, track.finishD + 30], [track.startD + 2, track.startD + 60]]) {
      for (let d = d0; d < d1; d += 4.6) for (const sd of [-1, 1]) {
        const s = sAt(d);
        spots.push({ x: s.x + s.nx * sd * (half + 1.1), z: s.z + s.nz * sd * (half + 1.1), yaw: Math.atan2(s.tx, s.tz) + (sd > 0 ? -Math.PI / 2 : Math.PI / 2), t: spots.length % texts.length });
      }
    }
    geos.forEach((gg, i) => {
      const list = spots.filter((p) => p.t === i);
      if (!list.length) return;
      const im = new THREE.InstancedMesh(gg, mat, list.length);
      list.forEach((p, k) => { q.setFromAxisAngle(V.set(0, 1, 0), p.yaw); m4.compose(V.set(p.x, hAt(p.x, p.z), p.z), q, S1); im.setMatrixAt(k, m4); });
      g.add(im);
    });
  }

  // pist numarası tabelası (gerçek pistlerdeki gibi renk ve numara)
  {
    const diff = track.map.difficulty || 'red';
    const fill = { blue: '#1e5bd8', red: '#d32020', black: '#111' }[diff];
    const label = { blue: tabela('MAVİ'), red: tabela('KIRMIZI'), black: tabela('SİYAH') }[diff];
    const st = tex(256, 320, (c, W, H) => {
      c.fillStyle = '#f2f2f2'; c.fillRect(0, 0, W, H);
      c.fillStyle = fill; c.beginPath(); c.arc(W / 2, 120, 95, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 110px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(track.map.pisteNo || 1), W / 2, 124);
      c.fillStyle = '#111'; c.font = 'bold 44px sans-serif'; c.fillText(label, W / 2, 262);
    }, false);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2), new THREE.MeshStandardMaterial({ map: st, roughness: 0.6, side: THREE.DoubleSide }));
    const s = sAt(track.startD + 12);
    const px = s.x + s.nx * other * (half + 1.6), pz = s.z + s.nz * other * (half + 1.6);
    plate.position.set(px, hAt(px, pz) + 2.2, pz);
    plate.rotation.y = Math.atan2(-s.tx, -s.tz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), mStl); post.position.set(px, hAt(px, pz) + 1.1, pz);
    g.add(plate, post);
  }

  return {
    update(dt, time, cam, camera) { for (const u of updaters) u(dt, time, cam, camera); },
  };
}
