// Gerçek insan modeli (iskeletli) ile kayakçı: yarış tulumu, kask, ayna gözlük,
// kayaklar ve batonlar; duruş (çömelme, eğilme, drift, düşme) kemiklerle verilir.
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';

const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const V1 = new THREE.Vector3();
const V2 = new THREE.Vector3();

// iki duruş arasında karışım: dik (0) ve tam çömelme (1)
const STAND = {
  hipsY: -7,
  Spine: [0.3, 0, 0], Spine1: [0.15, 0, 0], Neck: [-0.2, 0, 0], Head: [-0.25, 0, 0],
  LeftUpLeg: [-0.55, 0, 0.06], LeftLeg: [0.8, 0, 0], LeftFoot: [-0.25, 0, 0],
  RightUpLeg: [-0.55, 0, -0.06], RightLeg: [0.8, 0, 0], RightFoot: [-0.25, 0, 0],
  LeftArm: [0, -0.75, 0.45], RightArm: [0, 0.75, -0.45], LeftForeArm: [0, -0.7, 0], RightForeArm: [0, 0.7, 0],
};
const TUCK = {
  hipsY: -30,
  Spine: [0.55, 0, 0], Spine1: [0.3, 0, 0], Neck: [-0.35, 0, 0], Head: [-0.45, 0, 0],
  LeftUpLeg: [-1.15, 0, 0.08], LeftLeg: [1.55, 0, 0], LeftFoot: [-0.42, 0, 0],
  RightUpLeg: [-1.15, 0, -0.08], RightLeg: [1.55, 0, 0], RightFoot: [-0.42, 0, 0],
  LeftArm: [0, -1.05, 0.3], RightArm: [0, 1.05, -0.3], LeftForeArm: [0, -1.1, 0], RightForeArm: [0, 1.1, 0],
};

export function prepareSkierAsset(gltf) {
  const src = gltf.scene;
  // bekleme animasyonunun ilk karesi: kollar aşağıda doğal duruş
  const mixer = new THREE.AnimationMixer(src);
  const idle = gltf.animations.find((a) => a.name === 'idle') || gltf.animations[0];
  if (idle) { mixer.clipAction(idle).play(); mixer.update(0); mixer.stopAllAction(); }
  return { src };
}

export function createRealSkier(asset, color) {
  const model = skClone(asset.src);
  const bones = {};
  const base = {};
  model.traverse((o) => {
    if (o.isBone) {
      const k = o.name.replace('mixamorig', '').replace(':', '');
      bones[k] = o;
      base[k] = { q: o.quaternion.clone(), p: o.position.clone() };
    }
  });
  const mats = [];
  const suit = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.05 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.55 });
  mats.push(suit, panel);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.material = /Joints/i.test(o.material.name) ? panel : suit;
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
  headGear.scale.setScalar(100);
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

  const st = { tuck: 0.5, lean: 0, twist: 0, fall: 0, push: 0 };

  function setPose(t, lean, twist, push) {
    for (const k in base) { bones[k].quaternion.copy(base[k].q); bones[k].position.copy(base[k].p); }
    for (const k in STAND) {
      if (k === 'hipsY') continue;
      const a = STAND[k], b = TUCK[k];
      let x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
      // batonla itme: kolları öne-arkaya salla
      if (push && /Arm$/.test(k) && !/Fore/.test(k)) y += (k.startsWith('Left') ? 1 : -1) * push;
      Q.setFromEuler(E.set(x, y, z, 'XYZ'));
      bones[k].quaternion.multiply(Q);
    }
    bones.Hips.position.y += STAND.hipsY + (TUCK.hipsY - STAND.hipsY) * t;
    // drift'te gövde döner
    Q.setFromEuler(E.set(0, twist, 0, 'XYZ'));
    bones.Hips.quaternion.premultiply(Q);
  }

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
      const tuckT = s.crash ? 0.2 : s.boost ? 1 : s.drift ? 0.75 : Math.min(0.85, 0.35 + (s.speed || 0) / 80);
      st.tuck += (tuckT - st.tuck) * k;
      const leanT = s.drift ? s.drift * 0.5 + (s.steer || 0) * 0.12 : (s.steer || 0) * 0.35;
      st.lean += (leanT - st.lean) * k;
      st.twist += ((s.drift ? -s.drift * 0.35 : 0) - st.twist) * k;
      const pushT = (s.speed || 0) < 22 && !s.drift && !s.crash ? Math.sin(time * 6.5) * 0.5 : 0;
      st.push += (pushT - st.push) * Math.min(1, dt * 10);
      setPose(st.tuck, 0, st.twist, st.push);
      const wob = s.wobble ? Math.sin(time * 22) * 0.3 : 0;
      // düşme: tüm vücut yana yatar
      st.fall += ((s.crash ? 1.25 : 0) - st.fall) * Math.min(1, dt * 8);
      model.rotation.z = st.lean * 0.75 + st.fall + wob;
      model.position.y = -st.fall * 0.25;
      place(dt);
    },
  };
}
