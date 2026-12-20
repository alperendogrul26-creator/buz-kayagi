// Gerçek insan modeli (iskeletli) ile kayakçı: yarış tulumu, kask, ayna gözlük,
// kayaklar ve batonlar; duruş (çömelme, eğilme, drift, düşme) kemiklerle verilir.
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';

const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const V1 = new THREE.Vector3();
const V2 = new THREE.Vector3();

// Duruş, kemiklerin karakter uzayında hangi yöne bakacağıyla tanımlanır
// (+Z ileri, +Y yukarı, +X karakterin solu). Böylece farklı modellerde aynı çalışır.
const D = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
const lerp = (a, b, t) => a + (b - a) * t;

const boneKey = (n) => n.replace('mixamorig', '').replace(':', '');

export function prepareSkierAsset(gltf, opts = {}) {
  const src = gltf.scene;
  // bekleme animasyonunun ilk karesi: kollar aşağıda doğal duruş
  const idle = gltf.animations.find((a) => a.name === 'idle') || gltf.animations[0];
  if (idle) {
    const mixer = new THREE.AnimationMixer(src);
    mixer.clipAction(idle).play(); mixer.update(0); mixer.stopAllAction();
  } else if (opts.restFix) {
    // T duruşundan kolları aşağı indir
    src.traverse((o) => {
      const f = o.isBone && opts.restFix[boneKey(o.name)];
      if (f) o.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(f[0], f[1], f[2], 'XYZ')));
    });
  }
  if (opts.trimTop) {
    // ceketin kuyruklarını kes: bel altına inen üçgenleri at (kısa kayak montu)
    src.traverse((o) => {
      if (!o.isMesh || !/Outfit_Top/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const keep = [];
      for (let i = 0; i < idx.count; i += 3) {
        const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
        if (Math.max(pos.getY(a), pos.getY(b), pos.getY(c)) < opts.trimTop) continue;
        keep.push(a, b, c);
      }
      const ng = g.clone(); ng.setIndex(keep); o.geometry = ng;
    });
  }
  return { src, opts };
}

export function createRealSkier(asset, color) {
  const model = skClone(asset.src);
  const bones = {};
  const base = {};
  model.traverse((o) => {
    if (o.isBone) {
      const k = boneKey(o.name);
      bones[k] = o;
      base[k] = { q: o.quaternion.clone(), p: o.position.clone() };
    }
  });
  const mats = [];
  const suit = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.05 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.55 });
  mats.push(suit, panel);
  const human = !!asset.opts.human;
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (human) {
      const m = o.material.clone();
      // kıyafet: takım rengine boya (doku detayları kalır)
      if (/Outfit_Top|Outfit_Bottom/.test(o.name)) { m.map = null; m.color = new THREE.Color(color); m.roughness = 0.55; m.metalness = 0; }
      if (/Outfit_Bottom/.test(o.name)) m.color.set(0x1d222b); // koyu kayak pantolonu
      o.material = m; mats.push(m);
      if (/Headwear|Hair/.test(o.name)) o.visible = false; // kask altında saç görünmesin
    } else {
      o.material = /Joints/i.test(o.material.name) ? panel : suit;
    }
    o.castShadow = true;
    o.frustumCulled = false;
  });
  const group = new THREE.Group();
  group.add(model);
  

  // kask ve gözlük: kafa kemiğine bağlı (kemik ölçeği 0.01 -> 100 ile metreye çevir)
  const helmetMat = new THREE.MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.15 });
  const goggleMat = new THREE.MeshStandardMaterial({ color: 0xffa21f, roughness: 0.05, metalness: 1, emissive: 0x220c00 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 });
  mats.push(helmetMat, goggleMat, strapMat);
  const headGear = new THREE.Group();
  if (bones.Head) {
    model.updateMatrixWorld(true);
    const ws = new THREE.Vector3(); bones.Head.getWorldScale(ws);
    headGear.scale.setScalar(1 / ws.x);
  }
  const hg = asset.opts.headGear || {};
  headGear.position.set(0, (hg.y || 0) / 1, hg.z || 0);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.128, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), helmetMat);
  helmet.scale.set(1, 1.02, 1.12);
  helmet.position.set(0, 0.105, -0.005);
  const goggle = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 8, Math.PI * 0.5 - 1.05, 2.1, Math.PI * 0.36, Math.PI * 0.2), goggleMat);
  goggle.rotation.y = 0;
  goggle.scale.set(1.0, 1.0, 1.08);
  goggle.position.set(0, 0.1, 0.012);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.127, 0.012, 6, 28), strapMat);
  strap.rotation.x = Math.PI / 2; strap.position.set(0, 0.1, 0); strap.scale.set(1, 1.12, 1);
  for (const m of [helmet, goggle, strap]) { m.castShadow = true; headGear.add(m); }
  if (bones.Head) bones.Head.add(headGear);

  // kayaklar ve batonlar (her karede ayak ve el konumuna göre yerleştirilir)
  const skiMat = new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.22, metalness: 0.3 });
  const skiTopMat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.2 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: 0.25, metalness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.35, metalness: 0.1 });
  mats.push(skiMat, skiTopMat, poleMat, bootMat);
  const skiGeo = new THREE.BoxGeometry(0.1, 0.03, 1.9);
  const tipGeo = new THREE.BoxGeometry(0.1, 0.03, 0.26); tipGeo.translate(0, 0, 0.13);
  const bootGeo = new THREE.CapsuleGeometry(0.065, 0.16, 4, 10); bootGeo.rotateX(Math.PI / 2); bootGeo.scale(1, 1.3, 1); bootGeo.translate(0, 0.09, 0.03);
  const skis = [];
  for (let k = 0; k < 2; k++) {
    const s = new THREE.Group();
    const board = new THREE.Mesh(skiGeo, skiMat); board.position.y = 0.015;
    const tip = new THREE.Mesh(tipGeo, skiTopMat); tip.position.set(0, 0.04, 0.95); tip.rotation.x = -0.45;
    const boot = new THREE.Mesh(bootGeo, bootMat); boot.position.y = 0.03;
    for (const m of [board, tip, boot]) { m.castShadow = true; s.add(m); }
    group.add(s); skis.push(s);
  }
  const poleGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6); poleGeo.translate(0, -0.5, 0);
  const basketGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.01, 10);
  const poles = [];
  for (let k = 0; k < 2; k++) {
    const p = new THREE.Group();
    const shaft = new THREE.Mesh(poleGeo, poleMat); shaft.castShadow = true;
    const basket = new THREE.Mesh(basketGeo, poleMat); basket.position.y = -0.92;
    p.add(shaft, basket);
    group.add(p); poles.push(p);
  }

  const st = { tuck: 0.5, lean: 0, twist: 0, fall: 0, push: 0, egg: 0, plant: 0 };

  const inv = new THREE.Quaternion();
  const mq = new THREE.Quaternion();
  const pq = new THREE.Quaternion();
  const bq = new THREE.Quaternion();
  const pa = new THREE.Vector3(), pb = new THREE.Vector3();
  const modelPos = (bone, out) => { bone.getWorldPosition(out); return model.worldToLocal(out); };
  // kemiği (bone -> child) yönü karakter uzayında 'dir' olacak şekilde çevir
  function aim(bone, child, dir) {
    if (!bone || !child) return;
    model.getWorldQuaternion(mq); inv.copy(mq).invert();
    modelPos(bone, pa); modelPos(child, pb);
    const cur = pb.sub(pa).normalize();
    const dq = Q.setFromUnitVectors(cur, dir);
    bone.getWorldQuaternion(bq); bq.premultiply(inv);            // kemik: karakter uzayında
    bone.parent.getWorldQuaternion(pq); pq.premultiply(inv);     // ebeveyn: karakter uzayında
    bq.premultiply(dq);
    bone.quaternion.copy(pq.invert().multiply(bq));
    bone.updateMatrixWorld(true);
  }
  // karakter uzayında bir eksen etrafında döndür
  function turn(bone, axis, ang) {
    if (!bone || !ang) return;
    model.getWorldQuaternion(mq); inv.copy(mq).invert();
    bone.getWorldQuaternion(bq); bq.premultiply(inv);
    bone.parent.getWorldQuaternion(pq); pq.premultiply(inv);
    bq.premultiply(Q.setFromAxisAngle(axis, ang));
    bone.quaternion.copy(pq.invert().multiply(bq));
    bone.updateMatrixWorld(true);
  }
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
  const B = bones;
  const footY0 = { v: null };

  // t: 0 dik, 1 tam çömelme (yumurta); lean: viraj yatışı; plant: baton dikme (-1 sol, 1 sağ)
  function setPose(t, lean, twist, push, plant, egg) {
    for (const k in base) { B[k].quaternion.copy(base[k].q); B[k].position.copy(base[k].p); }
    model.updateMatrixWorld(true);
    const sp = lerp(0.25, 0.62, t) + egg * 0.45;        // gövde öne eğimi
    const th = lerp(0.45, 1.05, t) + egg * 0.25;        // uyluk öne
    const sh = lerp(0.3, 0.55, t) + egg * 0.1;          // kaval geriye
    // bacaklar (hafif açık, dizler öne)
    aim(B.LeftUpLeg, B.LeftLeg, D(0.1, -Math.cos(th), Math.sin(th)));
    aim(B.RightUpLeg, B.RightLeg, D(-0.1, -Math.cos(th), Math.sin(th)));
    aim(B.LeftLeg, B.LeftFoot, D(0.03, -Math.cos(sh), -Math.sin(sh)));
    aim(B.RightLeg, B.RightFoot, D(-0.03, -Math.cos(sh), -Math.sin(sh)));
    aim(B.LeftFoot, B.LeftToeBase, D(0, -0.15, 1));
    aim(B.RightFoot, B.RightToeBase, D(0, -0.15, 1));
    // gövde, boyun ve baş (baş ileri bakar)
    aim(B.Spine, B.Neck, D(0, Math.cos(sp), Math.sin(sp)));
    turn(B.Spine1, AY, twist);
    turn(B.Spine1, AZ, -lean * 0.55);                    // açılanma: üst gövde dik kalır
    aim(B.Neck, B.Head, D(0, Math.cos(sp * 0.6), Math.sin(sp * 0.6)));
    aim(B.Head, B.HeadTop_End, D(0, 1, 0.35 - egg * 0.2));
    // kollar: öne ve biraz yana; yumurta duruşunda eller çene önünde
    for (const side of [1, -1]) {
      const L = side > 0 ? 'Left' : 'Right';
      const isPlant = plant * side < 0 ? Math.abs(plant) : 0;  // virajın iç tarafındaki kol öne uzanır (+X sol)
      let up = lerp(-0.75, -0.45, t), fw = lerp(0.55, 0.75, t), out = 0.42;
      up += push * 0.6; fw -= push * 0.5;
      if (egg) { up = lerp(up, -0.1, egg); fw = lerp(fw, 1, egg); out = lerp(out, 0.2, egg); }
      fw += isPlant * 0.4; up -= isPlant * 0.25;
      aim(B[L + 'Arm'], B[L + 'ForeArm'], D(side * out, up, fw));
      aim(B[L + 'ForeArm'], B[L + 'Hand'], D(side * lerp(0.15, 0.05, egg), lerp(-0.35, 0.1, egg) + push * 0.3, 1));
    }
    // ayaklar yere bassın: kalçayı indir
    model.updateMatrixWorld(true);
    const fy = Math.min(modelPos(B.LeftFoot, pa).y, modelPos(B.RightFoot, pb).y);
    if (footY0.v === null) footY0.v = 0.09;
    B.Hips.position.y += (footY0.v - fy) / hipScale;
    model.updateMatrixWorld(true);
  }
  let hipScale = 1;
  { const ws = new THREE.Vector3(); model.updateMatrixWorld(true); B.Hips.parent.getWorldScale(ws); const gs = new THREE.Vector3(); group.getWorldScale(gs); hipScale = ws.y / gs.y; }

  function place(dt) {
    group.updateMatrixWorld(true);
    const inv = V2; // yeniden kullanılacak
    const toLocal = (obj, out) => { obj.getWorldPosition(out); group.worldToLocal(out); return out; };
    // kayaklar: ayak bileklerinin altına, ileri yönde
    ['LeftFoot', 'RightFoot'].forEach((k, i) => {
      const p = toLocal(bones[k], V1);
      skis[i].position.set(p.x, Math.max(0, p.y - 0.1) * 0.2, p.z + 0.05);
    });
    // batonlar: elden geriye ve yere doğru
    ['LeftHand', 'RightHand'].forEach((k, i) => {
      const h = toLocal(bones[k], V1);
      const tip = inv.set(h.x * 1.25 + (i ? -0.05 : 0.05), 0.02, h.z - 0.75);
      const pole = poles[i];
      pole.position.copy(h);
      const dir = tip.clone().sub(h);
      const len = dir.length();
      pole.scale.set(1, len, 1);
      pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    });
    void dt;
  }

  return {
    group, mats,
    update(s, dt, time) {
      const k = Math.min(1, dt * 7);
      const tuckT = s.crash ? 0.2 : s.boost ? 1 : s.drift ? 0.8 : Math.min(0.8, 0.3 + (s.speed || 0) / 80) + Math.sin(time * 2.3) * 0.04;
      st.tuck += (tuckT - st.tuck) * k;
      const leanT = s.drift ? s.drift * 0.5 + (s.steer || 0) * 0.12 : (s.steer || 0) * 0.35;
      st.lean += (leanT - st.lean) * k;
      st.twist += ((s.drift ? -s.drift * 0.35 : 0) - st.twist) * k;
      const pushT = (s.speed || 0) < 22 && !s.drift && !s.crash ? Math.sin(time * 6.5) * 0.5 : 0;
      st.push += (pushT - st.push) * Math.min(1, dt * 10);
      const eggT = s.boost ? 1 : 0;
      st.egg += (eggT - st.egg) * k;
      const plantT = !s.drift && !s.boost && Math.abs(s.steer || 0) > 0.35 && (s.speed || 0) > 12 ? Math.sign(s.steer) : 0;
      st.plant += (plantT - st.plant) * Math.min(1, dt * 5);
      setPose(st.tuck, st.lean, st.twist, st.push, st.plant, st.egg);
      const wob = s.wobble ? Math.sin(time * 22) * 0.3 : 0;
      // düşme: tüm vücut yana yatar
      st.fall += ((s.crash ? 1.25 : 0) - st.fall) * Math.min(1, dt * 8);
      model.rotation.z = st.lean * 0.75 + st.fall + wob;
      model.position.y = -st.fall * 0.25;
      place(dt);
    },
  };
}
