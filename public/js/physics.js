// Gerçek fizik: Rapier 3B fizik motoru.
// Kayakçı, karlı yamacın 3B yükseklik alanında kayan bir cisimdir. Yerçekimi
// eğim boyunca hızlandırır; kar sürtünmesi, hava direnci (çömelince azalır,
// rüzgar koridorunda azalır), kayak kenarının yana kaymaya karşı tutuşu,
// sert virajda dışa savrulma (kızaklama) ve çarpışmalar fizik motorunca çözülür.
// Ağaç/kaya, çit ve diğer kayakçılarla temaslar momentumla (itme ve sekme) hesaplanır.
import { PHYS, angWrap, controlPhase, endDrift, chargeDrift, driftAutoEnd, cornerAhead } from './sim.js';
import { TRICKS, pickTrick } from './tricks.js';
import { RAPIER_YOL } from './dosya.js';
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
import { locate } from './tracks.js';

let RAPIER = null;
let loading = null;
export function loadPhysics(url = RAPIER_YOL) {
  if (!loading) {
    loading = import(url)
      .then(async (m) => { const R = m.default || m; await R.init(); RAPIER = R; return R; })
      .catch((e) => { console.warn('Fizik motoru yüklenemedi, basit harekete dönülüyor', e); loading = null; return null; });
  }
  return loading;
}
export const physicsReady = () => !!RAPIER;

export const FX = {
  G: 36,            // oyun yerçekimi (m/s²) — gerçek 9.8'in oyun hissi için büyütülmüşü
  R: 1.0,           // kayakçı çarpışma yarıçapı
  mass: 80,
  yawResp: 30,      // dönüş hızının hedefe yetişme hızı (1/sn): küçük eylemsizlik, akıcı dönüş
  jumpV: 9.6,       // zıplama: zemine dik hız (m/s); zıplarken yerçekimi x0.8 → ~1.6 m, ~0.67 sn yumuşak yay
  jumpGrav: 0.8,
  hiTurnCut: 0.08,  // çok yüksek hızda en dar dönüş bu oranda genişler
  boostGrip: 1.9,   // nitroda kenar tutuşu artar: çok yüksek hızda da direksiyon çalışır
  driftWMin: 0.75,  // driftte en geniş yay (az eğim): hız yönünün dönüş hızı (rad/sn)
  driftWMax: 3.1,   // en dar yay (tam eğim)
  driftAcc: 210,    // driftte yanal ivme sınırı (m/s²): çok yüksek hızda yay biraz genişler
  driftAssist: 0.45, // viraj yardımı: drift yolu bu oranda pistin çizgisine çekilir
  driftSlip0: 0.32, // kayakların yan dönüş açısı (görsel kayma), rad
  driftSlip1: 0.3,  // tam eğimde ek açı
  glide: 0.03,      // kayağın kar üzerindeki sürtünme katsayısı
  brake: 0.85,      // kar sabanı (fren) sürtünmesi
  crashFric: 1.5,   // düşünce yuvarlanma sürtünmesi
  spinFric: 0.5,
  edge: 3.0,        // kayak kenarı tutuşu (yanal ivme sınırı = edge·G); aşınca dışa savrulur
  edgeDrift: 4.5,   // driftte hız vektörünü kayaklara çeviren tutuş
  driftTurn: 2.9,   // driftte direksiyonla dönüş hızı (rad/sn), iki yöne de
  driftBias: 0.45,  // drift yönüne hafif sürekli dönüş
  maxSlip: 0.9,     // kayakların hız yönüne göre en fazla yana dönüşü (rad)
  skid: 0.32,       // yana kayarken karı kazımanın ek frenlemesi
  skidDrift: 0.07,  // driftte kayaklar yassı tutulur, daha az kazır
  carveR: 15,       // kayağın oyuk yarıçapı: hızla dönüş hızı artar
  pivot: 1.15,      // yavaşken ayakla dönüş (rad/sn)
  pushV: 20,        // bu hızın altında patenle/batonlarla itme
  push: 9,
  tuck: 0.9,        // çömelmiş hava direnci çarpanı (düz giderken)
  upright: 1.25,    // tam direksiyonda dik duruş
  draftDrag: 0.6,   // rüzgar koridorunda hava direnci çarpanı
  boostThrust: 45,
  drive: 20,        // arcade itiş: kayakçı sürekli güç verir (yarış temposu), hız arttıkça azalır
  driveV: 58,
  wallBounce: 0.25,
  vTerm: 50,        // düz, sabit eğimli inişte çömelmiş son hız (gerçekte arazi ve virajlar düşürür)
  absorb: 1.3,      // bacakların emebildiği tümsek yüksekliği (m)
  slipBelow: 5,     // engele dayanınca bu hızın altında yanından kaymaya başlar (m/s)
  slipV: 4.5,       // engelin yanından kayma hızı (m/s)
  stuckT: 1.5,      // bu süre boyunca (sn) yerinde kalan oyuncu kurtarılır
  stuckD: 1.5,      // "yerinde kalmak": bu kadar metreden az ilerlemek
  freeT: 1.2,       // kurtarılırken engellerin içinden geçme süresi (sn)
};

const G_TERRAIN = 1, G_WALL = 2, G_OBST = 4, G_SKIER = 8, G_GHOST = 16;
const grp = (member, filter) => ((member << 16) | filter) >>> 0;
// Kar zemini (arazi + rampalar) kayakçıyla fizik motorunda çarpışmaz: yüzey analitik izlenir
// (yükseklik alanı üçgenlerinin eğim farkı yüksek hızda sekme yapıyor ve zıplamayı yiyordu).
const GROUP_SKIER = grp(G_SKIER, G_WALL | G_OBST | G_SKIER);
const GROUP_GHOST = grp(G_GHOST, G_WALL);

export class PhysWorld {
  constructor(track) {
    const R = RAPIER;
    this.track = track;
    this.world = new R.World({ x: 0, y: -FX.G, z: 0 });
    this.world.timestep = 1 / 60;
    this.bodies = new Map(); // id -> {body, col, local}

    // --- Arazi: yükseklik alanı ---
    const { minX, minZ, C, nx, nz, H } = track.grid;
    const hf = new Float32Array(nx * nz);
    // Rapier: (nrows+1)x(ncols+1) sütun öncelikli; satırlar z, sütunlar x
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) hf[i * nz + j] = H[j * nx + i];
    const tb = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(minX + (nx - 1) * C / 2, 0, minZ + (nz - 1) * C / 2));
    this.world.createCollider(R.ColliderDesc.heightfield(nz - 1, nx - 1, hf, { x: (nx - 1) * C, y: 1, z: (nz - 1) * C })
      .setFriction(0).setRestitution(0).setCollisionGroups(grp(G_TERRAIN, 0xffff)), tb);

    // çit, engel ve rampalar dünya koordinatında: orijindeki sabit gövdeye bağlı
    const wb = this.world.createRigidBody(R.RigidBodyDesc.fixed());

    // --- Çitler: rotanın iki yanında geçilemez duvar ---
    const { samples, N, half } = track;
    const W = half + 0.2;
    for (const side of [-1, 1]) {
      const v = [], idx = [];
      for (let i = 0; i < N; i += 2) {
        const s = samples[i];
        const x = s.x + s.nx * side * W, z = s.z + s.nz * side * W;
        const h = track.heightAt(x, z);
        v.push(x, h - 3, z, x, h + 5, z);
      }
      const n = v.length / 6;
      for (let k = 0; k < n - 1; k++) {
        const a = k * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
      this.world.createCollider(R.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(idx))
        .setFriction(0).setRestitution(FX.wallBounce).setRestitutionCombineRule(R.CoefficientCombineRule.Max).setCollisionGroups(grp(G_WALL, 0xffff)), wb);
    }

    // --- Engeller: ağaç gövdeleri ve kayalar ---
    for (const o of track.obstacles) {
      const h = track.heightAt(o.x, o.z);
      const top = o.h ?? 5; // alçak yassı kayanın üstünden zıplayarak geçilebilir
      this.world.createCollider(R.ColliderDesc.cylinder((top + 1) / 2, o.r).setTranslation(o.x, h + (top - 1) / 2, o.z)
        .setFriction(0).setRestitution(0.3).setRestitutionCombineRule(R.CoefficientCombineRule.Max).setCollisionGroups(grp(G_OBST, G_SKIER)), wb);
    }

    // --- Karlı rampalar: üst yüzey + arka ve yan yüzler ---
    for (const rp of track.ramps || []) {
      const NU = 14, NV = 4, v = [], idx = [];
      const base = track.groundAt || track.heightAt;
      const P = (u, w, top) => {
        const x = rp.x0 + rp.dx * u + rp.dz * w, z = rp.z0 + rp.dz * u - rp.dx * w;
        const y = base(x, z) + (top ? rp.H * Math.pow(u / rp.len, 1.7) : -0.5);
        v.push(x, y, z); return v.length / 3 - 1;
      };
      const grid = [];
      for (let i = 0; i <= NU; i++) { grid.push([]); for (let j = 0; j <= NV; j++) grid[i].push(P(rp.len * i / NU, rp.w * (j / NV - 0.5), true)); }
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
        const a = grid[i][j], b = grid[i + 1][j], c = grid[i][j + 1], d = grid[i + 1][j + 1];
        idx.push(a, b, c, c, b, d);
      }
      // arka yüz (dudaktan aşağı) ve yanlar
      const back = [];
      for (let j = 0; j <= NV; j++) back.push(P(rp.len, rp.w * (j / NV - 0.5), false));
      for (let j = 0; j < NV; j++) idx.push(grid[NU][j], back[j], grid[NU][j + 1], grid[NU][j + 1], back[j], back[j + 1]);
      for (const j of [0, NV]) {
        const low = [];
        for (let i = 0; i <= NU; i++) low.push(P(rp.len * i / NU, rp.w * (j / NV - 0.5), false));
        for (let i = 0; i < NU; i++) idx.push(grid[i][j], low[i], grid[i + 1][j], grid[i + 1][j], low[i], low[i + 1]);
      }
      this.world.createCollider(R.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(idx))
        .setFriction(0).setRestitution(0).setCollisionGroups(grp(G_TERRAIN, 0xffff)), wb);
    }

    // her harita için hava direnci: düz inişte son hız FX.vTerm olsun
    const s = track.slope;
    const sin = s / Math.hypot(1, s), cos = 1 / Math.hypot(1, s);
    this.gEff = FX.G * (sin - FX.glide * cos);
    // yarışın hız ayarı (Rahat / Normal / Hızlı) son hızı ve itişi birlikte ölçekler
    this.vTerm = FX.vTerm * track.speedK;
    this.driveV = FX.driveV * track.speedK;
    this.drag0 = (this.gEff + FX.drive * (1 - this.vTerm / this.driveV)) / (FX.tuck * this.vTerm * this.vTerm);
  }

  _addBody(id, x, z, local) {
    const R = RAPIER;
    const y = this.track.heightAt(x, z) + FX.R + 0.02;
    const desc = local
      ? R.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true).setLinearDamping(0)
      : R.RigidBodyDesc.kinematicPositionBased();
    const body = this.world.createRigidBody(desc.setTranslation(x, y, z));
    const col = this.world.createCollider(R.ColliderDesc.ball(FX.R).setMass(FX.mass)
      .setFriction(0).setRestitution(0).setCollisionGroups(GROUP_SKIER), body);
    const b = { body, col, local, ghost: false };
    this.bodies.set(id, b);
    return b;
  }

  addLocal(p) {
    const b = this._addBody(p.id, p.x, p.z, true);
    p.startX = p.x; p.startZ = p.z;
    return b;
  }
  addRemote(id, x, z) { return this._addBody(id, x, z, false); }

  remove(id) {
    const b = this.bodies.get(id);
    if (!b) return;
    this.world.removeRigidBody(b.body);
    this.bodies.delete(id);
  }

  _setGhost(b, ghost) {
    if (b.ghost === ghost) return;
    b.ghost = ghost;
    b.col.setCollisionGroups(ghost ? GROUP_GHOST : GROUP_SKIER);
  }

  // Uzak oyuncuları ağdan gelen yerlerine taşı (bize çarparlarsa itilir, sekeriz)
  setRemote(id, x, z, ghost) {
    const b = this.bodies.get(id) || this.addRemote(id, x, z);
    this._setGhost(b, !!ghost);
    b.body.setNextKinematicTranslation({ x, y: this.track.heightAt(x, z) + FX.R, z });
  }

  // Oyuncunun değdiği engel (yanından; üstündeyse ya da üstünden aşıyorsa sayılmaz)
  _touching(t, pad) {
    const base = this.track.groundAt || this.track.heightAt;
    for (const o of this.track.obstaclesNear(t.x, t.z)) {
      if (Math.hypot(t.x - o.x, t.z - o.z) > o.r + FX.R + pad) continue;
      if (t.y - FX.R - base(o.x, o.z) > (o.h ?? 5) - 0.15) continue;
      return o;
    }
    return null;
  }

  // Yavaşken engele dayanan oyuncunun kayacağı yan yön (engele teğet) ya da null.
  // Yön direksiyondan, direksiyon düzse engelin hangi yanına yakınsa oradan gelir; çit dibinde
  // pistin içine doğrudur. Temas sürdükçe yön değişmez (sağ-sol titremesin).
  _slipSide(p, t, sp, fx, fz) {
    const o = sp < FX.slipBelow ? this._touching(t, 0.15) : null;
    const nx = o ? t.x - o.x : 0, nz = o ? t.z - o.z : 0, d = Math.hypot(nx, nz) || 1;
    if (!o || (fx * nx + fz * nz) / d > -0.1) { p.slipDir = 0; return null; } // değmiyor ya da engelden uzağa bakıyor
    const tx = nz / d, tz = -nx / d; // engelin çevresinde sola/sağa teğet
    if (!p.slipDir) {
      const right = -(tx * fz - tz * fx); // +: bu teğet oyuncunun sağına gider
      const s = this.track.samples[p.hint || 0];
      const inward = -(tx * s.nx + tz * s.nz) * Math.sign(p.lat || 0); // +: pistin ortasına gider
      if (this.track.half - Math.abs(p.lat || 0) < 2 * FX.R + 2) p.slipDir = Math.sign(inward) || 1;
      else if (Math.abs(p.steer) > 0.15) p.slipDir = Math.sign(right * p.steer) || 1;
      else p.slipDir = Math.sign(fx * tx + fz * tz) || 1;
    }
    return { x: tx * p.slipDir, z: tz * p.slipDir };
  }

  // Güvenlik ağı: yarışta uzun süre yerinden kıpırdayamayan oyuncu kısa süre engellerden geçer
  // ve yüzü pist yönüne döner. Bilerek fren yapan ya da düşmüş/vurulmuş oyuncu sayılmaz.
  _unstick(p, inp, dt, ev, t) {
    const waits = inp.brake || p.finished || p.crashT > 0 || p.spinT > 0;
    if (waits || !p.stuckAt || Math.hypot(t.x - p.stuckAt.x, t.z - p.stuckAt.z) > FX.stuckD) {
      p.stuckAt = { x: t.x, z: t.z }; p.stuckT = 0;
    } else if ((p.stuckT += dt) > FX.stuckT) {
      p.stuckT = 0;
      p.freeT = FX.freeT;
      p.ghostT = Math.max(p.ghostT, FX.freeT);
      if (p.drifting) endDrift(p, false, ev);
      ev.push({ t: 'unstuck', x: t.x, z: t.z });
    }
    if (p.freeT > 0) {
      p.freeT -= dt;
      const s = this.track.samples[Math.min(this.track.N - 1, (p.hint || 0) + 6)];
      p.heading = angWrap(p.heading + angWrap(Math.atan2(s.x - t.x, s.z - t.z) - p.heading) * Math.min(1, dt * 6));
    }
  }

  // locals: [{p, inp, others, ev}] — hepsini kuvvetle sür, dünyayı bir kez adımla
  step(locals, dt, raceActive) {
    for (const L of locals) this._pre(L, dt, raceActive);
    this.world.timestep = dt;
    this.world.step();
    for (const L of locals) this._post(L, dt, raceActive);
  }

  _normal(x, z) {
    const h = this.track.groundAt || this.track.heightAt, e = 1.5;
    let gx = (h(x + e, z) - h(x - e, z)) / (2 * e);
    let gz = (h(x, z + e) - h(x, z - e)) / (2 * e);
    // rampa üstünde: rampanın kendi eğimi (dudakta sonlu farkla atlama olmasın)
    const rp = this.track.rampNear && this.track.rampNear(x, z);
    if (rp) {
      const u = (x - rp.x0) * rp.dx + (z - rp.z0) * rp.dz;
      if (u > 0 && u < rp.len) {
        const g = rp.H * 1.7 * Math.pow(u / rp.len, 0.7) / rp.len;
        gx += g * rp.dx; gz += g * rp.dz;
      }
    }
    const l = Math.hypot(gx, 1, gz);
    return [-gx / l, 1 / l, -gz / l];
  }

  _pre(L, dt, raceActive) {
    const { p, inp, ev } = L;
    const b = this.bodies.get(p.id) || this.addLocal(p);
    const body = b.body;
    const active = controlPhase(p, inp, dt, ev, raceActive);
    L.active = active;
    if (!active) {
      body.setTranslation({ x: p.x, y: this.track.heightAt(p.x, p.z) + FX.R + 0.02, z: p.z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }
    const t = body.translation();
    this._unstick(p, inp, dt, ev, t);
    // hayaletlik bir engelin içindeyken bitmez: içinden çıkınca biter, yoksa orada sıkışırdı
    if (b.ghost && p.ghostT <= 0 && this._touching(t, -0.1)) p.ghostT = dt;
    this._setGhost(b, p.ghostT > 0);

    const crashed = p.crashT > 0;
    const spinning = p.spinT > 0 || crashed;
    const boosting = p.boostT > 0 || p.itemBoostT > 0 || p.turboT > 0;
    const v = body.linvel();
    L.pre = { x: t.x, z: t.z, vx: v.x, vz: v.z };
    const [nX, nY, nZ] = this._normal(t.x, t.z);
    let gap = t.y - FX.R - this.track.heightAt(t.x, t.z);
    // Kar yüzeyine yapışık kayma: yolda kendi kendine sekme olmasın. Kayak kara değdikten sonra
    // yalnızca zıplama, rampa veya kaza onu yerden koparır; tümsek ve üçgen kenarları emilir.
    const launching = p.launchT > 0 || p.onRamp > 0 || p.crashT > 0;
    if (launching) p.glued = false;
    else if (gap < 0.15) p.glued = true;
    else if (gap > FX.absorb) p.glued = false;
    const sink = gap < 0; // yüzeyin altına girdi: kar yüzeyine çıkar (iniş / rampa yüzeyi)
    if (p.glued || sink) { body.setTranslation({ x: t.x, y: t.y - gap, z: t.z }, true); gap = 0; }
    // zıplama uçuşu biraz daha süzülür; yere değince normal yerçekimi
    if (p.jumpAir && (p.glued || sink || p.onRamp > 0 || p.crashT > 0)) { p.jumpAir = false; body.setGravityScale(1, true); }
    const grounded = gap < FX.absorb;
    p.air = !grounded;
    this._airTricks(p, inp, ev, dt, t, v, gap, spinning);

    // yere teğet hız
    const vn0 = v.x * nX + v.y * nY + v.z * nZ; // zemine dik hız (teğet bundan ayrılır)
    let vn = vn0;
    if (p.glued) vn = 0;
    else if (sink && vn < 0) vn = 0; // karın içine doğru hız söner (iniş)
    // bacaklar tümsekleri emer: küçük tümseklerde kayak kardan kopmaz,
    // ancak büyük bir sırttan atlayınca gerçekten havalanır
    // ----- Zıplama: zemine dik itiş; havadayken tuş = hareket (takla) -----
    // tuş arabelleği: yere değmeden hemen önce basılan zıplama kaybolmaz, değer değmez çalışır
    if (inp.jump && !(p.airT > 0.12 && p.wasAir)) p.jumpBuf = 0.22;
    if (p.jumpBuf > 0 && grounded && !spinning && p.jumpCd <= 0) {
      p.jumpBuf = 0;
      vn = Math.max(vn, 0) + FX.jumpV;
      p.jumpCd = 0.3; p.launchT = 0.15;
      p.jumpAir = true; body.setGravityScale(FX.jumpGrav, true);
      ev.push({ t: 'jump' });
    }
    let tx = v.x - vn0 * nX, ty = v.y - vn0 * nY, tz = v.z - vn0 * nZ;
    let sp = Math.hypot(tx, ty, tz);

    // ----- Yön: kayak kenarıyla oyuk dönüş; yavaşken ayakla çevirme -----
    // Dönüş hızı (yaw) anında değil, kısa bir eylemsizlikle hedefe gider: telefon nötre dönünce
    // kayakçı birden düzelmez, dönüş momentumu sönerek biter.
    const yawTo = (target, rate) => {
      const y0 = p.yawRate || 0;
      // dönüşe giriş anında (tepki), bırakınca kısa bir sönümle (momentum)
      if (target * y0 >= 0 && Math.abs(target) > Math.abs(y0)) rate *= 2;
      p.yawRate = y0 + (target - y0) * Math.min(1, dt * rate);
      p.heading = angWrap(p.heading + p.yawRate * dt);
    };
    if (p.drifting && grounded && sp > 1) {
      // ----- Arcade drift (yardımlı, akıcı) -----
      // Drift, zor virajı kolaylaştıran bir araç: hızın yönü eğime göre anında ve yumuşakça
      // döner (az eğim geniş yay, çok eğim dar yay), hız korunur. Yolun bir kısmı pistin
      // çizgisine ve duvardan uzağa çekilir. Kayaklar hız yönüne göre yana dönüktür (kayma
      // görüntüsü + kar savrulması); bu açı yolu bozmaz, kaza yaptırmaz.
      const along = Math.max(-0.4, Math.min(1, p.steer * p.driftDir));
      const a01 = Math.max(0, along);
      const vd0 = Math.atan2(tx, tz);
      const wCap = Math.min(FX.driftWMax, FX.driftAcc / Math.max(sp, 1));
      let wPlayer = -p.driftDir * Math.max(0.15, FX.driftWMin + (wCap - FX.driftWMin) * a01 + along * (along < 0 ? 1.2 : 0));
      // viraj yardımı: önümdeki pist noktasına (duvardan payla) saf takip
      const S = this.track.samples, N = S.length;
      const L = Math.max(16, sp * 0.5);
      const ts = S[Math.min(N - 1, (p.hint || 0) + Math.round(L / 2))];
      const half = this.track.half;
      const latT = Math.max(-(half - 7), Math.min(half - 7, p.lat || 0));
      let ax0 = ts.x + ts.nx * latT, az0 = ts.z + ts.nz * latT;
      // önümüzdeki ağaç/kayadan kaçın: engel drift çizgisine yakınsa hedef noktayı yana kaydır
      let threat = 0;
      if (!(p.ghostT > 0)) {
        const vx1 = tx / sp, vz1 = tz / sp;
        for (const dd of [8, 16, 24, 32]) {
          for (const o of this.track.obstaclesNear(t.x + vx1 * dd, t.z + vz1 * dd)) {
            const rx = o.x - t.x, rz = o.z - t.z;
            const fwd = rx * vx1 + rz * vz1;
            if (fwd < 4 || fwd > 34) continue;
            const side = rx * vz1 - rz * vx1; // + : engel sağda
            const need = o.r + FX.R + 2.4;
            if (Math.abs(side) < need) {
              const push = (need - Math.abs(side)) * 1.6 * (side >= 0 ? -1 : 1); // engelin ters tarafına
              ax0 += vz1 * push; az0 += -vx1 * push;
              threat = Math.max(threat, 1 - fwd / 40);
            }
          }
        }
      }
      const alpha = angWrap(Math.atan2(ax0 - t.x, az0 - t.z) - vd0);
      const wTrack = Math.max(-wCap, Math.min(wCap, 2 * sp * Math.sin(alpha) / L));
      // duvara yaklaştıkça yardım artar
      const edgeK = smooth(half - 8, half - 2, Math.abs(p.lat || 0));
      const assist = Math.max(FX.driftAssist + (1 - FX.driftAssist) * edgeK * 0.7, threat > 0 ? 0.6 + 0.35 * threat : 0);
      const wWant = wPlayer + (wTrack - wPlayer) * assist;
      // yumuşak giriş: yol dönüşü kısa sürede hedefe oturur
      p.pathW = (p.pathW ?? (p.yawRate || 0)) + (wWant - (p.pathW ?? (p.yawRate || 0))) * Math.min(1, dt * 7);
      const ang = p.pathW * dt;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const ntx = tx * ca + tz * sa, ntz = -tx * sa + tz * ca;
      tx = ntx; tz = ntz;
      const vd1 = Math.atan2(tx, tz);
      // kayaklar viraja doğru yana döner (görsel kayma), kademeli
      const slipT = -p.driftDir * (FX.driftSlip0 + FX.driftSlip1 * a01) * smooth(0, 0.25, p.driftTime + dt);
      const cur = angWrap(p.heading - vd1);
      const ns = cur + (slipT - cur) * Math.min(1, dt * 8);
      const nh = angWrap(vd1 + ns);
      p.yawRate = angWrap(nh - p.heading) / dt;
      p.heading = nh;
      p.slip = ns;
      // kalite: kararlı eğim, yüksek hız, duvardan uzak temiz çizgi
      const q = Math.min(1, sp / 40) * (0.4 + 0.6 * smooth(0.12, 0.5, a01)) * (1 - 0.6 * edgeK);
      chargeDrift(p, dt, ev, q, sp);
      driftAutoEnd(p, dt, ev, ns, sp, cornerAhead(this.track, p));
    } else if (p.drifting) {
      yawTo(-p.driftDir * PHYS.driftTurnBase, 5);
      if (sp < 8) endDrift(p, true, ev);
    } else if (spinning) {
      p.spinAngle += dt * (crashed ? 5 : 14);
      p.yawRate = 0;
    } else if (grounded) {
      // yüksek hızda dönüş yarıçapı büyür (kenar tutuşu sınırına da yaklaşılır → hafif kayma)
      const hi = smooth(38, 64, sp);
      const w = Math.min(PHYS.turnRate * (1 - (boosting ? 0 : FX.hiTurnCut) * hi), Math.max(FX.pivot, sp / FX.carveR)) * (inp.brake ? 1.35 : 1);
      let target = -p.steer * w;
      if (p.exitT > 0 && sp > 3) {
        // drift çıkışı: kayaklar hız yönüne kademeli döner, direksiyon çalışmaya devam eder
        target += angWrap(Math.atan2(tx, tz) - p.heading) * 10;
        // driftin yol dönüşü hemen kesilmez, kısa sürede söner (çıkışta düz çizgide duvara gitmez)
        if (p.pathW) {
          p.pathW *= Math.max(0, 1 - dt * 7);
          const ang = p.pathW * dt, ca = Math.cos(ang), sa = Math.sin(ang);
          const ntx = tx * ca + tz * sa, ntz = -tx * sa + tz * ca;
          tx = ntx; tz = ntz;
        }
      }
      yawTo(target, p.exitT > 0 ? 6 : FX.yawResp);
    } else {
      p.yawRate = (p.yawRate || 0) * Math.max(0, 1 - dt * 2); // havada: dönüş momentumu
      p.heading = angWrap(p.heading + p.yawRate * dt);
    }
    if (!p.drifting) p.slip = (p.slip || 0) * Math.max(0, 1 - dt * 6);
    if (!spinning) p.spinAngle *= Math.max(0, 1 - dt * 6);

    // kayağın baktığı yön (yere teğet) ve yanı
    let fx = Math.sin(p.heading), fz = Math.cos(p.heading), fy = 0;
    const fn = fx * nX + fz * nZ;
    fx -= fn * nX; fy -= fn * nY; fz -= fn * nZ;
    const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;

    let ax = 0, ay = 0, az = 0;
    // itiş yönü: normalde kayak yönü; driftte kayaklar yana dönük, itiş hız yönünde
    let px = fx, py = fy, pz = fz;
    if (p.drifting && sp > 1) { px = tx / sp; py = ty / sp; pz = tz / sp; }
    if (grounded && sp > 1e-3) {
      // kayak kenarı: teğet hızı kayağın yönüne çevirir; tutuş sınırını aşınca yana kayar
            const grip = (p.drifting ? FX.edgeDrift : spinning ? FX.edgeSpin : FX.edge * (boosting ? FX.boostGrip : 1) * (p.exitT > 0 ? 0.2 : 1)) * FX.G * nY; // çıkışta kayaklar önce hız yönüne döner, yol savrulmaz
      const fwd = tx * fx + ty * fy + tz * fz;
      const dir = fwd >= 0 ? 1 : -1; // geri kayarken de kayak doğrultusunda
      let dx = sp * dir * fx - tx, dy = sp * dir * fy - ty, dz = sp * dir * fz - tz;
      if (p.drifting) { dx = dy = dz = 0; } // drift yayı yukarıda çizildi
      const dm = Math.hypot(dx, dy, dz), cap = grip * dt;
      if (dm > cap) {
        const k = cap / dm; dx *= k; dy *= k; dz *= k;
        if (p.drifting) {
          // drift: kayaklar yassı, hız vektörü kayak yönüne doğru döner (hız korunur, kazıma frenler)
          const nx2 = tx + dx, ny2 = ty + dy, nz2 = tz + dz, m = sp / (Math.hypot(nx2, ny2, nz2) || 1);
          dx = nx2 * m - tx; dy = ny2 * m - ty; dz = nz2 * m - tz;
        }
      }
      // yanal kayma oranı (0: oyuk dönüş, 1: tamamen yana)
      const slip = Math.sqrt(Math.max(0, 1 - (fwd / sp) ** 2));
      tx += dx; ty += dy; tz += dz;
      sp = Math.hypot(tx, ty, tz);

      // sürtünme: kayma + fren + kar kazıma
      let mu = FX.glide;
      if (crashed) mu = FX.crashFric;
      else if (spinning) mu = FX.spinFric;
      else if (inp.brake && !p.drifting) mu = FX.brake;
      if (p.finished && p.trackD > this.track.finishD + 20) mu = Math.max(mu, 1);
      const dec = (mu + (p.drifting ? FX.skidDrift : FX.skid) * slip) * FX.G * nY;
      const k = sp > 1e-3 ? Math.min(sp, dec * dt) / sp : 0;
      tx -= tx * k; ty -= ty * k; tz -= tz * k;
    }
    // itiş: yavaşken patenle/batonla, hızlıyken çömelip pompalayarak (arcade tempo).
    // Hız tam sıfırken de çalışır: yoksa taşın düz üstünde duran oyuncu bir daha kalkamaz.
    if (grounded && !spinning && !inp.brake) {
      const sk = p.skill || 1;
      const a = (FX.drive * Math.max(0, 1 - sp / (this.driveV * sk)) + (sp < FX.pushV ? FX.push * (1 - sp / FX.pushV) : 0)) * dt;
      ax += px * a; ay += py * a; az += pz * a;
      const side = p.ghostT > 0 ? null : this._slipSide(p, t, sp, fx, fz);
      if (side) {
        // engel boyunca hızı en az slipV'ye tamamla
        const add = Math.max(0, FX.slipV - (tx * side.x + tz * side.z));
        ax += side.x * add; az += side.z * add;
      }
    } else p.slipDir = 0;

    // hava direnci: çömelince az, direksiyon çevirirken dik duruş daha çok
    const skill = p.skill || 1;
    let drag = this.drag0 / (skill * skill) * (FX.tuck + (FX.upright - FX.tuck) * Math.abs(p.steer));
    if (p.draftT > 0) drag *= FX.draftDrag;
    if (p.wobbleT > 0) drag *= 1.5;
    if (p.drifting) drag *= 1.05;
    const vx = tx + vn * nX, vy = ty + vn * nY, vz = tz + vn * nZ;
    const vmag = Math.hypot(vx, vy, vz);
    ax -= drag * vmag * vx * dt; ay -= drag * vmag * vy * dt; az -= drag * vmag * vz * dt;

    // boost: itiş gücü (son hız çarpanına kadar)
    if (!spinning && (p.boostT > 0 || p.itemBoostT > 0 || p.turboT > 0)) {
      const cap = this.vTerm * skill * (p.itemBoostT > 0 ? PHYS.itemBoostMul : p.boostT > 0 ? PHYS.boostMul : PHYS.turboMul);
      const a = FX.boostThrust * Math.max(0, Math.min(1, (cap - vmag) / 4)) * dt;
      ax += px * a; ay += py * a; az += pz * a;
    }
    body.setLinvel({ x: vx + ax, y: vy + ay, z: vz + az }, true);
  }

  // Uçuş ve hareketler: rampadan kalkışta uçuş süresi hesaplanır ve buna sığan gerçek bir
  // serbest stil hareketi başlar (eğim yönü: dönüş; düz: takla). Havada tuşa basınca kalan
  // süreye sığan bir hareket daha (kombo). Hareket bitmeden yere inersen kötü iniş.
  _airTricks(p, inp, ev, dt, t, v, gap, spinning) {
    const fly = gap > 0.35;
    const base = this.track.groundAt || this.track.heightAt;
    const airLeft = () => {
      const [bx, by, bz] = this._normal(t.x, t.z);
      const h0 = Math.max(0, t.y - FX.R - base(t.x, t.z)) * by;
      const vn = v.x * bx + v.y * by + v.z * bz;
      const g = FX.G * by;
      return (vn + Math.sqrt(Math.max(0, vn * vn + 2 * g * h0))) / g;
    };
    const dirOf = () => (Math.abs(p.steer) > 0.25 ? Math.sign(p.steer) : 0);
    const start = (left) => {
      const tr = pickTrick(left, dirOf());
      if (!tr) return false;
      p.trick = TRICKS.indexOf(tr); p.trickT = 0; p.trickDir = dirOf() || (Math.random() < 0.5 ? 1 : -1);
      ev.push({ t: 'trickStart', id: tr.id, left });
      return true;
    };
    if (fly && !spinning) {
      if (!p.wasAir) {
        p.wasAir = true; p.airT = 0; p.bank = [];
        if (p.drifting) endDrift(p, true, ev);
        // rampadan kalkış: hareket kendiliğinden başlar (kalkış oturunca)
        p.autoTrick = p.onRamp > 0;
      }
      p.airT += dt;
      if (p.autoTrick && p.airT > 0.07) { p.autoTrick = false; const l = airLeft(); if (l > 0.6) start(l); }
      if (p.trick >= 0) {
        const tr = TRICKS[p.trick];
        p.trickT += dt;
        if (p.trickT >= tr.dur) { p.bank.push(p.trick); p.trick = -1; p.trickT = 0; }
      } else if (inp.jump && p.airT > 0.12) {
        start(airLeft());
      }
    } else if (!fly && p.wasAir && gap < 0.2) {
      // iniş
      p.wasAir = false;
      if (p.trick >= 0) {
        const tr = TRICKS[p.trick];
        const pr = p.trickT / tr.dur;
        if (pr > 0.86) p.bank.push(p.trick);
        else if (pr < 0.4 && !tr.pitch && !tr.tilt && !tr.roll) { /* hareket yarım kaldı ama düzgün indi: kazanç yok */ }
        else {
          // dönüşü tamamlayamadan indi: dengesini kaybeder, kazanç gider
          p.bank = [];
          p.wobbleT = 1.1; p.crashT = 0.35;
          ev.push({ t: 'badLanding', x: t.x, z: t.z, air: p.airT, tr: tr.id, prog: p.trickT / tr.dur });
        }
      }
      if (p.bank.length && !(p.crashT > 0)) {
        let gold = 0;
        p.bank.forEach((k, i) => { gold += Math.round(TRICKS[k].gold * (1 + i * 0.5)); });
        if (p.airT > 1.2) gold += Math.round((p.airT - 1.2) * 10);
        p.tricksDone = (p.tricksDone || 0) + p.bank.length;
        ev.push({ t: 'tricks', list: p.bank.map((k) => TRICKS[k].name), gold, n: p.bank.length });
        // temiz iniş ödülü: biraz boost
        p.bar = Math.min(1, p.bar + 0.12 * p.bank.length);
      }
      p.bank = []; p.trick = -1; p.trickT = 0; p.airT = 0;
    }
    if (!fly) {
      const rh = this.track.rampAt ? this.track.rampAt(t.x, t.z) : 0;
      p.onRamp = rh > 0.3 ? 0.15 : Math.max(0, (p.onRamp || 0) - dt);
    }
    if (spinning && p.trick >= 0) { p.trick = -1; p.bank = []; }
  }

  _post(L, dt) {
    const { p, ev, others } = L;
    const b = this.bodies.get(p.id);
    const body = b.body;
    const t = body.translation();
    let v = body.linvel();
    p.x = t.x; p.z = t.z; p.y = t.y; p.vy = v.y;
    // yere yapışıkken görüntü yüksekliği tam zeminde (adım içi küçük titreşim görünmesin)
    if (p.glued && L.active) { const g = this.track.heightAt(t.x, t.z) + FX.R; if (t.y - g < FX.absorb) p.y = g; }
    if (!L.active) { p.vx = p.vz = p.speed = 0; this._track(p); return; }
    const pre = L.pre;
    const crashed = p.crashT > 0;
    const ghost = p.ghostT > 0;

    // ----- Engeller: sert çarpma kaza, hafif sürtme sekme -----
    if (!ghost && !crashed) {
      for (const o of this.track.obstaclesNear(p.x, p.z)) {
        const dx = p.x - o.x, dz = p.z - o.z;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d > o.r + FX.R + 0.15) continue;
        // üstünden aşıyorsa (zıplama/uçuş) çarpma yok
        if (t.y - FX.R - (this.track.groundAt || this.track.heightAt)(o.x, o.z) > (o.h ?? 5) - 0.15) continue;
        const nx = dx / d, nz = dz / d;
        const vin = -(pre.vx * nx + pre.vz * nz);
        if (vin < 3 || p.hitCd > 0) continue;
        p.hitCd = 0.4;
        // driftte engele sürtünce affedici: yalnızca çok sert çarpma kaza
        const crashV = PHYS.crashSpeed + (p.drifting || p.postDrift > 0 ? 10 : 0);
        if (p.drifting && vin > crashV) endDrift(p, false, ev);
        if (vin > crashV) {
          // insan vücudu sekmez: enerjinin çoğu emilir
          p.crashT = 0.55; p.wobbleT = 0.9; p.boostT = 0; p.itemBoostT = 0; p.turboT = 0;
          body.setLinvel({ x: v.x * 0.25 + nx * 3, y: Math.min(v.y, 0), z: v.z * 0.25 + nz * 3 }, true);
          ev.push({ t: 'crash', x: p.x, z: p.z });
        } else {
          p.wobbleT = Math.max(p.wobbleT, 0.5);
          ev.push({ t: 'wall', x: p.x, z: p.z, hard: false });
        }
        v = body.linvel();
        break;
      }
    }

    // ----- Diğer kayakçılarla çarpışma (itme fizik motorunda) -----
    if (!ghost && p.bumpCd <= 0) {
      for (const o of others) {
        if (o.ghost) continue;
        const dx = p.x - o.x, dz = p.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d > FX.R * 2 + 0.2 || d < 1e-4) continue;
        const nx = dx / d, nz = dz / d;
        const mine = -(pre.vx * nx + pre.vz * nz);
        const theirs = (o.vx || 0) * nx + (o.vz || 0) * nz;
        if (mine + theirs < 1) continue;
        p.bumpCd = 0.5;
        const victim = theirs >= mine;
        const impact = Math.max(3, mine + theirs);
        p.wobbleT = victim ? Math.min(1.3, 0.6 + impact * 0.04) : 0.3;
        // driftte hafif sürtünme drifti bozmaz; yalnızca sert darbe bozar
        if (p.drifting) { if (victim && impact > 14) endDrift(p, false, ev); else p.wobbleT = Math.min(p.wobbleT, 0.25); }
        ev.push({ t: 'bump', victim, x: (p.x + o.x) / 2, z: (p.z + o.z) / 2, other: o.id });
        break;
      }
    }

    p.vx = v.x; p.vz = v.z;
    p.speed = Math.hypot(v.x, v.y, v.z);
    if (p.speed > 0.5) p.vdir = Math.atan2(v.x, v.z);
    else p.vdir = p.heading;

    // ----- Rüzgar koridoru -----
    let drafting = false;
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    for (const o of others) {
      if (o.spin) continue;
      const ofx = Math.sin(o.heading), ofz = Math.cos(o.heading);
      const rx = p.x - o.x, rz = p.z - o.z;
      const behind = -(rx * ofx + rz * ofz);
      const side = Math.abs(rx * ofz - rz * ofx);
      if (behind > 2.5 && behind < 18 && side < 2.6 && fx * ofx + fz * ofz > 0.8) { drafting = true; break; }
    }
    if (drafting && p.speed > 15) {
      p.draftCharge += dt;
      if (p.draftCharge > 0.6) {
        if (p.draftT <= 0) ev.push({ t: 'draft' });
        p.draftT = 1.3;
      }
    } else p.draftCharge = Math.max(0, p.draftCharge - dt * 2);

    // ----- Çit: temas olayı + güvenlik sınırı -----
    const loc = this._track(p);
    const s = loc.s, sgn = Math.sign(loc.lat) || 1;
    const lim = this.track.half - FX.R;
    if (Math.abs(loc.lat) > lim - 0.35) {
      const out = (pre.vx * s.nx + pre.vz * s.nz) * sgn;
      const frac = out / Math.max(1, Math.hypot(pre.vx, pre.vz));
      if (frac > 0.5 && p.drifting) endDrift(p, false, ev); // çite sürtmek drifti bozmaz, kafa kafaya çarpmak bozar
      if (frac > 0.2 && p.hitCd <= 0) { p.hitCd = 0.3; ev.push({ t: 'wall', x: p.x, z: p.z, hard: frac > 0.5 }); }
    }
    if (Math.abs(loc.lat) > this.track.half + 0.5) {
      // fizik motorundan kaçarsa içeri geri al
      const over = Math.abs(loc.lat) - lim;
      p.x -= s.nx * sgn * over; p.z -= s.nz * sgn * over;
      const vo = (v.x * s.nx + v.z * s.nz) * sgn;
      body.setTranslation({ x: p.x, y: this.track.heightAt(p.x, p.z) + FX.R + 0.05, z: p.z }, true);
      if (vo > 0) body.setLinvel({ x: v.x - s.nx * sgn * vo, y: v.y, z: v.z - s.nz * sgn * vo }, true);
    }
    if (loc.i === 0 && loc.along < -4) {
      body.setLinvel({ x: v.x + s.tx * 3, y: v.y, z: v.z + s.tz * 3 }, true);
    }
    // düşüşte/çok altta kalırsa yüzeye geri koy
    const hh = this.track.heightAt(p.x, p.z);
    if (t.y < hh + FX.R - 1.5) body.setTranslation({ x: p.x, y: hh + FX.R + 0.05, z: p.z }, true);
  }

  _track(p) {
    const loc = locate(this.track, p.x, p.z, p.hint);
    p.hint = loc.i;
    p.offTrack = false;
    p.trackD = loc.d;
    p.prog = loc.d;
    p.lat = loc.lat;
    return loc;
  }

  free() { this.world.free(); }
}
