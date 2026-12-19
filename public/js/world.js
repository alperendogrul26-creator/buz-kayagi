// 3D dünya: pist, çevre, kayakçılar, efektler ve kamera
import * as THREE from 'three';

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const _v = new THREE.Vector3();

export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(location.search.includes('lowres') ? 0.4 : Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.3, 1400);
    this.skiers = new Map();
    this.boxMeshes = [];
    this.bullets = new Map();
    this.mapGroup = null;
    this.camYaw = 0;
    this.camShake = 0;
    this.camInit = false;
    this.time = 0;

    const hemi = new THREE.HemisphereLight(0xdff0ff, 0x9fb6cc, 1.25);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(120, 200, 80);
    this.scene.add(sun);
    this.sun = sun;

    this.shadowTex = canvasTex(64, 64, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(20,40,70,0.45)');
      gr.addColorStop(1, 'rgba(20,40,70,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, false);
    this.dotTex = canvasTex(32, 32, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.8)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, false);

    this._initParticles();
    this._initSnowfall();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------------- Harita ----------------
  loadTrack(track) {
    if (this.mapGroup) {
      this.scene.remove(this.mapGroup);
      this.mapGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    const g = new THREE.Group();
    this.mapGroup = g;
    this.scene.add(g);
    const th = track.map.theme;
    this.scene.background = new THREE.Color(th.sky);
    this.scene.fog = new THREE.Fog(th.fog, 90, 620);
    const { samples, N, half } = track;

    // zemin karı
    const snowTex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
      const r = rand(7);
      for (let i = 0; i < 1400; i++) {
        const v = 225 + Math.floor(r() * 30);
        c.fillStyle = `rgba(${v - 10},${v - 3},${v},0.5)`;
        c.fillRect(r() * w, r() * h, 2 + r() * 4, 1 + r() * 3);
      }
    });
    snowTex.repeat.set(160, 160);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000),
      new THREE.MeshLambertMaterial({ color: th.ground, map: snowTex, depthWrite: false }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.renderOrder = -2; // önce çizilir, derinlik yazmaz: pistin üstünü örtmez
    g.add(ground);

    // buz pisti
    const [c1, c2] = th.ice;
    const iceTex = canvasTex(256, 512, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, c2); gr.addColorStop(0.5, c1); gr.addColorStop(1, c2);
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const r = rand(11);
      c.lineCap = 'round';
      for (let i = 0; i < 160; i++) { // kayak izleri ve çizikler
        c.strokeStyle = `rgba(255,255,255,${0.12 + r() * 0.3})`;
        c.lineWidth = 0.6 + r() * 1.6;
        const x = r() * w, y = r() * h;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 30, y + 40 + r() * 120); c.stroke();
      }
      for (let i = 0; i < 40; i++) {
        c.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.25})`;
        c.beginPath(); c.ellipse(r() * w, r() * h, 6 + r() * 20, 3 + r() * 8, r() * 3, 0, 7); c.fill();
      }
      // kenar çizgileri
      c.fillStyle = 'rgba(30,90,170,0.9)'; c.fillRect(6, 0, 7, h); c.fillRect(w - 13, 0, 7, h);
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(0, 0, 6, h); c.fillRect(w - 6, 0, 6, h);
    });
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const s = samples[i % N];
      const d = i === N ? track.length : s.d;
      pos.push(s.x - s.nx * half, 0.02, s.z - s.nz * half, s.x + s.nx * half, 0.02, s.z + s.nz * half);
      uv.push(0, d / 14, 1, d / 14);
      if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    tg.setIndex(idx);
    tg.computeVertexNormals();
    const ice = new THREE.Mesh(tg, new THREE.MeshPhongMaterial({ map: iceTex, shininess: 60, specular: 0x2a3a4a }));
    g.add(ice);

    // kar setleri (kenar duvarları)
    const bankMat = new THREE.MeshLambertMaterial({ color: th.bank, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const bp = [], bi = [];
      const prof = [[0, 0], [0.6, 1.1], [1.6, 1.25], [3.4, 0]];
      for (let i = 0; i <= N; i++) {
        const s = samples[i % N];
        for (const [o, y] of prof) {
          const l = side * (half + o);
          bp.push(s.x + s.nx * l, y, s.z + s.nz * l);
        }
        if (i < N) {
          const a = i * 4;
          for (let k = 0; k < 3; k++) {
            if (side > 0) bi.push(a + k, a + 4 + k, a + k + 1, a + k + 1, a + 4 + k, a + 5 + k);
            else bi.push(a + k, a + k + 1, a + 4 + k, a + k + 1, a + 5 + k, a + 4 + k);
          }
        }
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
      bg.setIndex(bi);
      bg.computeVertexNormals();
      const bank = new THREE.Mesh(bg, bankMat);
      g.add(bank);
    }

    // viraj direkleri (keskin virajların dışında kırmızı-beyaz direkler)
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.12, 2.4, 6);
    const poleMatR = new THREE.MeshLambertMaterial({ color: 0xe23b3b });
    const poleMatB = new THREE.MeshLambertMaterial({ color: 0x2a6fdb });
    const poleList = [];
    for (let i = 0; i < N; i += 5) {
      const s = samples[i];
      if (Math.abs(s.curv) < 0.025) continue;
      const side = s.curv > 0 ? -1 : 1; // dış taraf (n = sol)
      poleList.push({ x: s.x + s.nx * side * (half + 0.9), z: s.z + s.nz * side * (half + 0.9), red: (i / 5) % 2 === 0 });
    }
    for (const red of [true, false]) {
      const list = poleList.filter((p) => p.red === red);
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(poleGeo, red ? poleMatR : poleMatB, list.length);
      const m = new THREE.Matrix4();
      list.forEach((p, k) => { m.makeTranslation(p.x, 2.2, p.z); im.setMatrixAt(k, m); });
      g.add(im);
    }

    // başlangıç / bitiş çizgisi
    const s0 = samples[0];
    const checker = canvasTex(256, 32, (c, w, h) => {
      for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
        c.fillStyle = (x + y) % 2 ? '#111' : '#fff';
        c.fillRect(x * 16, y * 16, 16, 16);
      }
    }, false);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(track.width, 2.4), new THREE.MeshLambertMaterial({ map: checker, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    line.position.set(s0.x, 0.04, s0.z);
    // Plane'in x ekseni pist genişliği boyunca olmalı
    line.rotation.set(-Math.PI / 2, 0, -Math.atan2(s0.nz, s0.nx));
    g.add(line);
    const arch = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(0.7, 7, 0.7);
    const postMat = new THREE.MeshLambertMaterial({ color: 0x24324a });
    for (const sd of [-1, 1]) {
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(sd * (half + 1.5), 3.5, 0);
      arch.add(p);
    }
    const bannerTex = canvasTex(1024, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, '#1d7bf2'); gr.addColorStop(1, '#7b2ff7');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff'; c.font = 'bold 84px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('❄ BUZ KAYAĞI ❄', w / 2, h / 2 + 4);
    }, false);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(track.width + 3.7, 1.8, 0.3),
      [postMat, postMat, postMat, postMat, new THREE.MeshBasicMaterial({ map: bannerTex }), new THREE.MeshBasicMaterial({ map: bannerTex })]);
    banner.position.y = 6.6;
    arch.add(banner);
    arch.position.set(s0.x, 0, s0.z);
    arch.rotation.y = Math.atan2(s0.tx, s0.tz);
    g.add(arch);

    // ağaçlar
    const r = rand(track.map.id.length * 97 + N);
    const xs = samples.map((s) => s.x), zs = samples.map((s) => s.z);
    const minX = Math.min(...xs) - 120, maxX = Math.max(...xs) + 120;
    const minZ = Math.min(...zs) - 120, maxZ = Math.max(...zs) + 120;
    const treeSpots = [];
    let tries = 0;
    while (treeSpots.length < th.trees && tries < th.trees * 30) {
      tries++;
      const x = minX + r() * (maxX - minX), z = minZ + r() * (maxZ - minZ);
      let md = Infinity;
      for (let i = 0; i < N; i += 2) {
        const s = samples[i];
        const dd = (x - s.x) ** 2 + (z - s.z) ** 2;
        if (dd < md) md = dd;
      }
      md = Math.sqrt(md);
      if (md < half + 6) continue;
      // piste yakın yerlerde daha yoğun
      if (md > 60 && r() < 0.6) continue;
      treeSpots.push({ x, z, s: 0.8 + r() * 1.1 });
    }
    const leafGeo = new THREE.ConeGeometry(2.2, 5.5, 7);
    leafGeo.translate(0, 4.2, 0);
    const leaf2 = new THREE.ConeGeometry(1.6, 4, 7);
    leaf2.translate(0, 6.6, 0);
    const snowCap = new THREE.ConeGeometry(0.9, 1.6, 7);
    snowCap.translate(0, 8.4, 0);
    const trunkGeo = new THREE.CylinderGeometry(0.35, 0.45, 2, 6);
    trunkGeo.translate(0, 1, 0);
    const parts = [
      [leafGeo, new THREE.MeshLambertMaterial({ color: 0x1f5a3c })],
      [leaf2, new THREE.MeshLambertMaterial({ color: 0x24704a })],
      [snowCap, new THREE.MeshLambertMaterial({ color: 0xffffff })],
      [trunkGeo, new THREE.MeshLambertMaterial({ color: 0x6b4a2f })],
    ];
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (const [geo, mat] of parts) {
      const im = new THREE.InstancedMesh(geo, mat, treeSpots.length);
      treeSpots.forEach((t, k) => {
        q.setFromAxisAngle(_v.set(0, 1, 0), t.x);
        m4.compose(_v.set(t.x, 0, t.z), q, new THREE.Vector3(t.s, t.s, t.s));
        im.setMatrixAt(k, m4);
      });
      g.add(im);
    }

    // uzaktaki dağlar
    const mGeo = new THREE.ConeGeometry(1, 1, 6);
    const capGeo = new THREE.ConeGeometry(1, 1, 6);
    const mMat = new THREE.MeshLambertMaterial({ color: th.mountains, flatShading: true });
    const cMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const R = Math.max(maxX - minX, maxZ - minZ) / 2 + 280;
    const mCount = 26;
    const mi = new THREE.InstancedMesh(mGeo, mMat, mCount);
    const ci = new THREE.InstancedMesh(capGeo, cMat, mCount);
    for (let k = 0; k < mCount; k++) {
      const a = (k / mCount) * Math.PI * 2 + r() * 0.2;
      const rr = R + r() * 160;
      const hgt = 90 + r() * 150, wid = 90 + r() * 90;
      const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      q.setFromAxisAngle(_v.set(0, 1, 0), r() * 3);
      m4.compose(_v.set(x, hgt / 2 - 2, z), q, new THREE.Vector3(wid, hgt, wid));
      mi.setMatrixAt(k, m4);
      m4.compose(_v.set(x, hgt - hgt * 0.18, z), q, new THREE.Vector3(wid * 0.36 + 0.5, hgt * 0.36, wid * 0.36 + 0.5));
      ci.setMatrixAt(k, m4);
    }
    g.add(mi, ci);
    this.scene.fog.far = Math.max(620, R + 200);

    // eşya kutuları
    const boxTex = canvasTex(128, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#ffd54a'); gr.addColorStop(0.5, '#ff7ad9'); gr.addColorStop(1, '#4ad3ff');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#fff'; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = '#fff'; c.font = 'bold 90px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('?', w / 2, h / 2 + 6);
    }, false);
    const boxMat = new THREE.MeshLambertMaterial({ map: boxTex, transparent: true, opacity: 0.88, emissive: 0x332233 });
    const boxGeo = new THREE.BoxGeometry(1.6, 1.6, 1.6);
    this.boxMeshes = track.boxes.map((b) => {
      const m = new THREE.Mesh(boxGeo, boxMat);
      m.position.set(b.x, 1.3, b.z);
      m.userData.phase = b.i * 0.7;
      g.add(m);
      return m;
    });
    this.camInit = false;
  }

  setBoxActive(i, active) {
    const m = this.boxMeshes[i];
    if (m) { m.visible = active; if (active) m.scale.setScalar(0.01); }
  }

  // ---------------- Kayakçılar ----------------
  addSkier(id, color, name, isMe) {
    this.removeSkier(id);
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const mats = [];
    const mk = (c, opts = {}) => { const m = new THREE.MeshLambertMaterial({ color: c, ...opts }); mats.push(m); return m; };
    const main = mk(color);
    const dark = mk(0x1c2433);
    const skin = mk(0xf1c7a1);
    const white = mk(0xffffff);
    const goggle = mk(0xff9a1f, { emissive: 0x552200 });
    const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      parent.add(m);
      return m;
    };
    // kayaklar
    const skiGeo = new THREE.BoxGeometry(0.17, 0.06, 2.3);
    const tipGeo = new THREE.BoxGeometry(0.17, 0.06, 0.35);
    const skis = new THREE.Group();
    root.add(skis);
    for (const sx of [-0.24, 0.24]) {
      add(skis, skiGeo, dark, sx, 0.05, 0);
      add(skis, tipGeo, main, sx, 0.12, 1.2, -0.5);
    }
    // bacaklar (dizler bükülü)
    const legGeo = new THREE.BoxGeometry(0.24, 0.55, 0.26);
    const bootGeo = new THREE.BoxGeometry(0.28, 0.26, 0.42);
    for (const sx of [-0.22, 0.22]) {
      add(body, bootGeo, dark, sx, 0.2, 0.02);
      add(body, legGeo, dark, sx, 0.52, 0.12, -0.45);
      add(body, legGeo, main, sx, 0.95, 0.06, 0.55);
    }
    const torso = new THREE.Group();
    torso.position.set(0, 1.15, 0.0);
    torso.rotation.x = 0.55;
    body.add(torso);
    add(torso, new THREE.BoxGeometry(0.62, 0.72, 0.4), main, 0, 0.36, 0);
    add(torso, new THREE.BoxGeometry(0.64, 0.12, 0.42), white, 0, 0.5, 0); // şerit
    add(torso, new THREE.BoxGeometry(0.4, 0.45, 0.18), dark, 0, 0.42, -0.26); // sırt çantası
    const head = new THREE.Group();
    head.position.set(0, 0.92, 0.06);
    head.rotation.x = -0.45;
    torso.add(head);
    add(head, new THREE.SphereGeometry(0.24, 12, 10), skin, 0, 0, 0);
    add(head, new THREE.SphereGeometry(0.27, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.9), main, 0, 0.04, -0.01);
    add(head, new THREE.BoxGeometry(0.42, 0.12, 0.12), goggle, 0, 0.04, 0.2);
    // atkı
    const scarf = add(torso, new THREE.BoxGeometry(0.12, 0.08, 0.55), white, 0.12, 0.72, -0.4, 0.3);
    // kollar ve batonlar
    const armGeo = new THREE.BoxGeometry(0.15, 0.55, 0.15);
    const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.35, 5);
    const poleMat = mk(0xcfd6de);
    const arms = [];
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(sx * 0.38, 0.62, 0.05);
      arm.rotation.set(0.9, 0, sx * 0.2);
      torso.add(arm);
      add(arm, armGeo, main, 0, -0.26, 0);
      add(arm, new THREE.SphereGeometry(0.09, 6, 6), dark, 0, -0.55, 0);
      arms.push(arm);
      // baton: elden geriye ve aşağı doğru
      add(body, poleGeo, poleMat, sx * 0.5, 0.55, -0.25, 0.86, 0, 0);
    }
    // boost alevi
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x66d9ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2.2, 10, 1, true), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(0, 0.35, -1.7);
    flame.visible = false;
    root.add(flame);
    // gölge
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3), new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.05;
    root.add(shadow);
    // isim etiketi
    let label = null;
    if (!isMe && name) {
      const tex = canvasTex(256, 64, (c, w, h) => {
        c.fillStyle = 'rgba(0,0,0,0.45)';
        c.beginPath(); c.roundRect(4, 8, w - 8, h - 16, 20); c.fill();
        c.fillStyle = color; c.beginPath(); c.arc(30, h / 2, 10, 0, 7); c.fill();
        c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.textBaseline = 'middle';
        c.fillText(name, 50, h / 2 + 1);
      }, false);
      label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
      label.scale.set(0.16, 0.04, 1); // ekranda sabit boyut
      label.position.y = 2.6;
      label.renderOrder = 10;
      root.add(label);
    }
    for (const m of mats) m.userData.baseOpacity = 1;
    this.scene.add(root);
    const sk = { root, body, skis, torso, arms, scarf, flame, flameMat, mats, label, ghost: false, lean: 0, isMe };
    this.skiers.set(id, sk);
    return sk;
  }

  removeSkier(id) {
    const sk = this.skiers.get(id);
    if (!sk) return;
    this.scene.remove(sk.root);
    this.skiers.delete(id);
  }

  clearSkiers() { for (const id of [...this.skiers.keys()]) this.removeSkier(id); }

  // st: {x,z,heading,vdir,steer,drift,ghost,spin,wobble,boost,speed,draft}
  updateSkier(id, st, dt) {
    const sk = this.skiers.get(id);
    if (!sk) return;
    sk.root.position.set(st.x, 0, st.z);
    sk.root.rotation.y = st.heading + (st.spin || 0);
    // yatış: direksiyon ve drift yönüne göre
    const targetLean = st.drift ? st.drift * 0.55 + st.steer * 0.15 : st.steer * 0.32;
    sk.lean += (targetLean - sk.lean) * Math.min(1, dt * 8);
    const wob = st.wobble ? Math.sin(this.time * 22) * 0.25 : 0;
    sk.body.rotation.z = sk.lean + wob;
    sk.skis.rotation.z = sk.lean * 0.5;
    sk.body.rotation.y = st.drift ? -st.drift * 0.25 : 0;
    const crouch = st.boost ? 0.18 : st.drift ? 0.1 : 0;
    sk.body.position.y += (-crouch - sk.body.position.y) * Math.min(1, dt * 8);
    sk.torso.rotation.x = 0.55 + (st.boost ? 0.25 : 0);
    // batonla itme animasyonu (yavaşken)
    const push = st.speed < 25 && !st.drift ? Math.sin(this.time * 7) * 0.5 : 0.15;
    sk.arms[0].rotation.x = 0.9 + push;
    sk.arms[1].rotation.x = 0.9 + push;
    sk.scarf.rotation.y = Math.sin(this.time * 12 + st.x) * 0.25;
    sk.flame.visible = !!st.boost;
    if (st.boost) {
      sk.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
      sk.flameMat.color.set(st.boost === 2 ? 0xffa53a : 0x66d9ff);
    }
    if (!!st.ghost !== sk.ghost) {
      sk.ghost = !!st.ghost;
      for (const m of sk.mats) { m.transparent = sk.ghost; m.opacity = sk.ghost ? 0.3 : 1; m.needsUpdate = true; }
    }
    if (sk.ghost) {
      const o = 0.22 + 0.12 * Math.sin(this.time * 10);
      for (const m of sk.mats) m.opacity = o;
    }
  }

  // ---------------- Mermiler ----------------
  addBullet(id, b) {
    const grp = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff3a0 }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex, color: 0xff7a1a, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(2.2, 2.2, 1);
    grp.add(core, glow);
    grp.position.set(b.x, 1.0, b.z);
    this.scene.add(grp);
    this.bullets.set(id, grp);
  }
  updateBullet(id, b) {
    const m = this.bullets.get(id);
    if (m) m.position.set(b.x, 1.0, b.z);
    if (Math.random() < 0.7) this.emit(b.x, 1.0, b.z, 1, { color: 0xffb04a, speed: 1, life: 0.3, up: 0.5 });
  }
  removeBullet(id) {
    const m = this.bullets.get(id);
    if (m) { this.scene.remove(m); this.bullets.delete(id); }
  }

  // ---------------- Parçacıklar ----------------
  _initParticles() {
    const MAX = 900;
    this.pMax = MAX;
    this.pPos = new Float32Array(MAX * 3);
    this.pCol = new Float32Array(MAX * 3);
    this.pVel = new Float32Array(MAX * 3);
    this.pLife = new Float32Array(MAX);
    this.pNext = 0;
    for (let i = 0; i < MAX; i++) this.pPos[i * 3 + 1] = -1000;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.pGeo = geo;
    const mat = new THREE.PointsMaterial({ size: 0.45, map: this.dotTex, vertexColors: true, transparent: true, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);
  }

  emit(x, y, z, n, o = {}) {
    const col = new THREE.Color(o.color ?? 0xffffff);
    const sp = o.speed ?? 4;
    for (let k = 0; k < n; k++) {
      const i = this.pNext;
      this.pNext = (this.pNext + 1) % this.pMax;
      this.pPos[i * 3] = x + (Math.random() - 0.5) * (o.spread ?? 0.4);
      this.pPos[i * 3 + 1] = y;
      this.pPos[i * 3 + 2] = z + (Math.random() - 0.5) * (o.spread ?? 0.4);
      this.pVel[i * 3] = (o.vx ?? 0) + (Math.random() - 0.5) * sp;
      this.pVel[i * 3 + 1] = (o.up ?? 2) + Math.random() * sp * 0.5;
      this.pVel[i * 3 + 2] = (o.vz ?? 0) + (Math.random() - 0.5) * sp;
      this.pCol[i * 3] = col.r; this.pCol[i * 3 + 1] = col.g; this.pCol[i * 3 + 2] = col.b;
      this.pLife[i] = (o.life ?? 0.6) * (0.6 + Math.random() * 0.6);
    }
  }

  burst(x, z, color = 0xffffff, n = 30) {
    this.emit(x, 0.6, z, n, { color, speed: 9, up: 3, life: 0.7, spread: 1 });
  }

  _stepParticles(dt) {
    const P = this.pPos, V = this.pVel, L = this.pLife;
    for (let i = 0; i < this.pMax; i++) {
      if (L[i] <= 0) continue;
      L[i] -= dt;
      if (L[i] <= 0) { P[i * 3 + 1] = -1000; continue; }
      V[i * 3 + 1] -= 9 * dt;
      P[i * 3] += V[i * 3] * dt;
      P[i * 3 + 1] = Math.max(0.05, P[i * 3 + 1] + V[i * 3 + 1] * dt);
      P[i * 3 + 2] += V[i * 3 + 2] * dt;
    }
    this.pGeo.attributes.position.needsUpdate = true;
    this.pGeo.attributes.color.needsUpdate = true;
  }

  _initSnowfall() {
    const n = 700;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 80;
      pos[i * 3 + 1] = Math.random() * 30;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snow = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.25, map: this.dotTex, color: 0xffffff, transparent: true, depthWrite: false }));
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  _stepSnow(dt) {
    const p = this.snow.geometry.attributes.position.array;
    const c = this.camera.position;
    for (let i = 0; i < p.length; i += 3) {
      p[i + 1] -= dt * 3;
      p[i] += Math.sin(this.time + i) * dt * 0.6;
      let dx = p[i] - c.x, dz = p[i + 2] - c.z;
      if (dx > 40) p[i] -= 80; else if (dx < -40) p[i] += 80;
      if (dz > 40) p[i + 2] -= 80; else if (dz < -40) p[i + 2] += 80;
      if (p[i + 1] < 0) p[i + 1] += 30;
    }
    this.snow.geometry.attributes.position.needsUpdate = true;
  }

  shake(a) { this.camShake = Math.max(this.camShake, a); }

  // ---------------- Kamera ve çizim ----------------
  render(dt, focus) {
    this.time += dt;
    if (focus) {
      if (!this.camInit) { this.camYaw = focus.heading; this.camInit = true; }
      // kamera arkadan takip eder; bakış ile hareket yönünün karışımına döner
      const yawTarget = focus.heading * 0.6 + (focus.heading + angDiff(focus.vdir, focus.heading)) * 0.4;
      this.camYaw += angDiff(yawTarget, this.camYaw) * Math.min(1, dt * 5);
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
      const fast = Math.min(1, focus.speed / 50);
      const dist = 6.2 + fast * 1.6, hgt = 2.9;
      const tx = focus.x - fx * dist, tz = focus.z - fz * dist;
      const cp = this.camera.position;
      if (!this.camInited2) { cp.set(tx, hgt, tz); this.camInited2 = true; }
      const k = Math.min(1, dt * 10);
      cp.x += (tx - cp.x) * k; cp.z += (tz - cp.z) * k; cp.y += (hgt - cp.y) * k;
      if (this.camShake > 0) {
        cp.x += (Math.random() - 0.5) * this.camShake;
        cp.y += (Math.random() - 0.5) * this.camShake;
        this.camShake = Math.max(0, this.camShake - dt * 2.5);
      }
      this.camera.lookAt(focus.x + fx * 6, 1.3, focus.z + fz * 6);
      const fov = 68 + fast * 8 + (focus.boost ? 10 : 0);
      if (Math.abs(this.camera.fov - fov) > 0.05) {
        this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 4);
        this.camera.updateProjectionMatrix();
      }
      this.sun.position.set(focus.x + 120, 200, focus.z + 80);
      this.sun.target.position.set(focus.x, 0, focus.z);
      this.sun.target.updateMatrixWorld();
    }
    for (const m of this.boxMeshes) {
      if (!m.visible) continue;
      m.rotation.y += dt * 1.6;
      m.rotation.x = 0.3;
      m.position.y = 1.3 + Math.sin(this.time * 2.5 + m.userData.phase) * 0.25;
      if (m.scale.x < 1) m.scale.setScalar(Math.min(1, m.scale.x + dt * 2));
    }
    this._stepParticles(dt);
    this._stepSnow(dt);
    this.renderer.render(this.scene, this.camera);
  }

  resetCamera() { this.camInit = false; this.camInited2 = false; }
}

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
