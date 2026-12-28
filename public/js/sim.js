// Oyun fiziği: kayakçı hareketi, drift, boost, rüzgar koridoru, engeller ve çarpışmalar.
import { locate, START, startLat } from './tracks.js';

export const PHYS = {
  maxSpeed: 46,        // birim/sn (boostsuz son hız)
  accel: 15,
  brakeDecel: 34,
  minBrakeSpeed: 3,
  turnRate: 2.6,       // rad/sn
  driftTurnBase: 1.5,
  driftTurnSteer: 1.1,
  gripNormal: 9,
  gripDrift: 2.2,
  boostMul: 1.35,
  itemBoostMul: 1.45,
  draftMul: 1.17,
  radius: 1.1,
  driftCharge: 0.65,   // sn başına bar doluluğu (drift sırasında)
  driftLevels: [0.7, 1.6, 2.8],   // drift turbosu kademeleri: mavi, turuncu, mor (sn)
  turboTime: [0, 0.9, 1.5, 2.1],   // bırakınca kademeye göre turbo süresi
  turboMul: 1.25,
  crashSpeed: 15,      // engele bu hızdan sert çarpan düşer
  deepSnow: 0.5,       // rota dışındaki derin karda hız çarpanı
  outerLimit: 24,      // rota kenarından en fazla bu kadar uzaklaşılabilir
};

export const angWrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export function createPlayer(id, track, grid) {
  const i = Math.max(0, Math.round((track.startD - START.back) / 2));
  const s = track.samples[i];
  const lat = startLat(grid);
  const heading = Math.atan2(s.tx, s.tz);
  return {
    id,
    x: s.x + s.nx * lat,
    z: s.z + s.nz * lat,
    heading,
    vdir: heading,
    speed: 0,
    vx: 0, vz: 0,
    steer: 0, lastSteerSign: 1,
    drifting: false, driftDir: 0, driftTime: 0, driftPending: 0, brakeHold: 0, driftCool: 0, postDrift: 0, pressT: 0, yawRate: 0,
    trick: -1, trickT: 0, trickDir: 1, airT: 0, bank: [], onRamp: 0, jumpCd: 0, launchT: 0, jumpBuf: 0, wasAir: false, coins: 0, tricksDone: 0,
    bar: 0,
    boostT: 0, itemBoostT: 0, turboT: 0, turboLevel: 0, driftHeat: 0, ghostT: 0, wobbleT: 0, spinT: 0, crashT: 0, draftT: 0, draftCharge: 0, bumpCd: 0, hitCd: 0,
    wobblePhase: 0, spinAngle: 0,
    item: null,
    hint: i,
    prog: s.d, finished: false, finishTime: 0,
    trackD: s.d,
    offTrack: false,
  };
}

export function driftLevel(p) {
  const L = PHYS.driftLevels;
  const c = p.driftHeat || 0;
  return c >= L[2] ? 3 : c >= L[1] ? 2 : c >= L[0] ? 1 : 0;
}

// Drift sırasında boost çubuğu ve turbo kademesi dolar. q (0..1) drift kalitesi:
// uygun kayma açısı, yüksek hız ve kararlı eğim → daha hızlı dolum.
export function chargeDrift(p, dt, ev, q, speed) {
  q = Math.max(0, Math.min(1, q));
  p.driftTime += dt;
  p.driftQ = (p.driftQ ?? q) + (q - (p.driftQ ?? q)) * Math.min(1, dt * 4);
  p.driftQSum = (p.driftQSum || 0) + q * dt;
  const before = Math.min(1, p.bar + p.driftPending);
  const sf = Math.min(1, speed / 25);
  p.driftPending += PHYS.driftCharge * (0.3 + 0.9 * q) * sf * dt;
  if (p.bar + p.driftPending >= 1 && before < 1) ev.push({ t: 'barFull' });
  const lv = driftLevel(p);
  p.driftHeat = (p.driftHeat || 0) + dt * (0.3 + 0.9 * q) * Math.min(1, speed / 22);
  const nl = driftLevel(p);
  if (nl > lv) ev.push({ t: 'driftLevel', level: nl });
}

// Tuşa basıldığında (veya basılı tutarken eğim verilince) yeterli hızda drift başlar; yön eğimden.
export const DRIFT = {
  minSpeed: 10,     // bu hızın altında drift başlamaz
  endSpeed: 11,     // bu hızın altına düşünce biter
  startSteer: 0.1,  // drift başlatmak için gereken eğim
  pressWindow: 0.45, // dokunduktan sonra eğim bu süre içinde gelirse yine başlar
  neutral: 0.08,    // drift yönündeki eğim bunun altına inerse "nötr"
  neutralT: 0.3,
  reverse: -0.35,   // ters yöne belirgin eğim → drift biter
  reverseT: 0.15,
};
function tryStartDrift(p, steer, ev) {
  if (p.drifting || p.driftCool > 0 || p.speed < DRIFT.minSpeed || Math.abs(steer) < DRIFT.startSteer) return false;
  p.drifting = true;
  p.driftDir = Math.sign(steer);
  p.driftTime = 0; p.driftPending = 0; p.driftHeat = 0;
  p.driftQ = 0.5; p.driftQSum = 0;
  p.neutT = 0; p.revT = 0; p.lowSlipT = 0;
  p.pressT = 0; p.pathW = null; p.cornerT = 0;
  ev.push({ t: 'driftStart' });
  return true;
}

// Fiziksel drift kendiliğinden biter: telefon nötre dönerse, yön değişirse, yana kayma
// azalırsa, viraj biterse ya da hız düşerse. (slip: kayak ile hız arası açı, corner: önündeki eğrilik)
export function driftAutoEnd(p, dt, ev, slip, speed, corner) {
  if (!p.drifting) return;
  const along = p.steer * p.driftDir;
  p.neutT = along < DRIFT.neutral ? (p.neutT || 0) + dt : 0;
  p.revT = along < DRIFT.reverse ? (p.revT || 0) + dt : 0;
  const as = Math.abs(slip);
  p.lowSlipT = p.driftTime > 0.5 && as < 0.1 ? (p.lowSlipT || 0) + dt : 0;
  let why = null;
  if (speed < DRIFT.endSpeed) why = 'speed';
  else if (p.revT > DRIFT.reverseT) why = 'reverse';
  else if (p.neutT > DRIFT.neutralT) why = 'neutral';
  else if (p.lowSlipT > 0.35) why = 'slip';
  else if (corner != null && p.driftTime > 0.7) {
    // viraj bitti (düzlük) ya da ters yöne dönüyor → drift kendiliğinden toparlanır
    const turnSign = -Math.sign(corner); // +: sağa viraj (driftDir ile aynı işaret)
    p.cornerT = Math.abs(corner) < 0.005 || (Math.abs(corner) > 0.008 && turnSign !== p.driftDir) ? (p.cornerT || 0) + dt : 0;
    if (p.cornerT > 0.25) why = 'corner';
  }
  if (why) { p.driftEndWhy = why; endDrift(p, true, ev); }
}

// Önümüzdeki ~20 m'nin ortalama eğriliği (rad/m, +: sola)
export function cornerAhead(track, p, meters = 20) {
  const N = track.samples.length, n = Math.max(2, Math.round(meters / 2));
  let c = 0;
  for (let k = 0; k <= n; k += 2) c += track.samples[Math.min(N - 1, (p.hint || 0) + k)].curv;
  return c / (Math.floor(n / 2) + 1);
}

export function endDrift(p, bank, ev) {
  if (!p.drifting) return;
  if (bank && p.driftTime > 0.4) {
    const before = p.bar;
    p.bar = Math.min(1, p.bar + p.driftPending);
    if (p.bar >= 1 && before < 1) ev.push({ t: 'barFull' });
    ev.push({ t: 'driftBank', amount: p.driftPending });
    if (p.driftTime > 0.9 && (p.driftQSum || 0) / p.driftTime > 0.75) ev.push({ t: 'driftPerfect' });
    const lv = driftLevel(p);
    if (lv > 0) {
      p.turboT = Math.max(p.turboT || 0, PHYS.turboTime[lv]);
      p.turboLevel = lv;
      ev.push({ t: 'turbo', level: lv });
    }
  } else if (!bank && p.driftPending > 0.05) {
    ev.push({ t: 'driftLost' });
  }
  p.drifting = false;
  p.exitT = 0.3;
  p.postDrift = 1.3; // drift çıkışından sonra kısa süre engellere karşı affedici // çıkış: gövde, kayak açısı ve yanal hız kademeli normale döner
  p.driftCool = 0.15;
  p.driftDir = 0;
  p.driftTime = 0;
  p.driftPending = 0;
  p.driftHeat = 0;
}

export function useBoost(p, ev) {
  if (p.bar < 1 || p.spinT > 0 || p.crashT > 0) return false;
  p.bar = 0;
  p.boostT = 3;
  ev.push({ t: 'boost' });
  return true;
}

// Sol/sağ tuşuyla direksiyon: dir -1 | 0 | 1. Basınca hemen hafif dönüş, basılı tuttukça sertleşir;
// bırakınca hızla ortalanır. Ters tuşa geçince önceki yön beklenmeden silinir.
// first: ilk dönüş, rise: saniyede artış, max: basılı tutunca en sert dönüş (1 = tam direksiyon)
export const BTN_STEER = {
  soft: { first: 0.1, rise: 0.8, max: 0.65, release: 8 },
  normal: { first: 0.16, rise: 1.1, max: 0.75, release: 9 },
  sharp: { first: 0.3, rise: 1.8, max: 1, release: 10 },
};
export function stepButtonSteer(cur, dir, dt, feel = 'normal') {
  const B = BTN_STEER[feel] || BTN_STEER.normal;
  if (!dir) return Math.sign(cur) * Math.max(0, Math.abs(cur) - B.release * dt);
  const m = cur * dir > 0 ? Math.abs(cur) : 0;
  return dir * Math.min(B.max, Math.max(B.first, m) + B.rise * dt);
}

// inp: {steer:-1..1, brake:bool, tap:bool, boost:bool, item:bool}
// others: [{id,x,z,vx,vz,heading,ghost,spin}]
// Ortak oyun mantığı: zamanlayıcılar, direksiyon, drift dokunuşu, boost ve eşyalar.
// Hem fizik motorlu yol (physics.js) hem de yedek basit yol bunu kullanır.
// Dönüş değeri: false ise yarış başlamadı (oyuncu yerinde bekler).
export function controlPhase(p, inp, dt, ev, raceActive = true) {
  for (const k of ['exitT', 'postDrift', 'jumpCd', 'launchT', 'jumpBuf', 'driftCool', 'pressT', 'boostT', 'itemBoostT', 'turboT', 'ghostT', 'wobbleT', 'spinT', 'crashT', 'draftT', 'bumpCd', 'hitCd']) {
    p[k] = Math.max(0, p[k] - dt);
  }
  if (!raceActive) {
    p.speed = 0; p.vx = 0; p.vz = 0;
    p.steer = inp.steer;
    return false;
  }
  const ghost = p.ghostT > 0;
  const crashed = p.crashT > 0;
  const spinning = p.spinT > 0 || crashed;
  const control = spinning ? 0 : p.wobbleT > 0 ? 0.45 : 1;
  let steer = Math.max(-1, Math.min(1, inp.steer)) * control;
  if (Math.abs(inp.steer) > 0.08) p.lastSteerSign = Math.sign(inp.steer);
  if (p.wobbleT > 0) {
    p.wobblePhase += dt * 16;
    steer += Math.sin(p.wobblePhase) * 0.35 * Math.min(1, p.wobbleT * 2);
  }
  p.steer += (steer - p.steer) * Math.min(1, dt * 24); // hızlı tepki (filtre zaten girişte)

  // ----- Drift/fren tuşu: basınca (yeterli hız + eğim varsa) drift başlar, eğim ve fizikle sürer.
  // İkinci basış gerekmez; bitişi driftAutoEnd belirler. Basılı tutup eğim yoksa fren.
  if (inp.tap) p.pressT = DRIFT.pressWindow;
  if (!spinning && p.pressT > 0) tryStartDrift(p, steer, ev);
  p.brakeHold = 0;

  if (inp.boost) useBoost(p, ev);
  if (inp.item && p.item && !spinning) {
    const type = p.item;
    p.item = null;
    if (type === 'speed') { p.itemBoostT = 2; ev.push({ t: 'itemBoost' }); }
    else if (type === 'ghost') { p.ghostT = 5; ev.push({ t: 'ghost' }); }
    else if (type === 'bullet') {
      const dir = p.heading - (inp.aim || 0); // nişan: sağa kaydırınca sağa
      const fx = Math.sin(dir), fz = Math.cos(dir);
      ev.push({ t: 'fire', x: p.x + fx * 2.6, z: p.z + fz * 2.6, vx: fx * 100 + p.vx * 0.3, vz: fz * 100 + p.vz * 0.3 });
    }
  }

  return true;
}

// Yedek (fizik motoru yüklenemezse): basit kinematik hareket
export function stepPlayer(p, inp, dt, track, others, ev, raceActive = true) {
  if (!controlPhase(p, inp, dt, ev, raceActive)) return;
  const ghost = p.ghostT > 0;
  const crashed = p.crashT > 0;
  const spinning = p.spinT > 0 || crashed;
  const steer = p.steer;

  // ----- Hız -----
  let target = PHYS.maxSpeed * track.speedK * (p.skill || 1);
  if (p.itemBoostT > 0) target *= PHYS.itemBoostMul;
  else if (p.boostT > 0) target *= PHYS.boostMul;
  else if (p.turboT > 0) target *= PHYS.turboMul;
  if (p.draftT > 0) target *= PHYS.draftMul;
  if (p.wobbleT > 0) target *= 0.78;
  if (p.drifting) target *= 0.97;
  if (p.offTrack) target *= PHYS.deepSnow;
  if (spinning) target = crashed ? 4 : PHYS.maxSpeed * 0.2;

  const boosting = p.boostT > 0 || p.itemBoostT > 0 || p.turboT > 0;
  if (inp.brake && !p.drifting && !spinning) {
    p.speed = Math.max(PHYS.minBrakeSpeed, p.speed - PHYS.brakeDecel * dt);
  } else if (p.speed < target) {
    p.speed = Math.min(target, p.speed + PHYS.accel * (boosting ? 3 : 1) * dt);
  } else {
    p.speed = Math.max(target, p.speed - (crashed ? 40 : spinning ? 30 : p.offTrack ? 22 : 9) * dt);
  }

  // ----- Dönüş -----
  const lowSpeedF = Math.min(1, 0.35 + p.speed / 14);
  if (p.drifting) {
    const aligned = p.steer * p.driftDir; // -1..1
    const rate = PHYS.driftTurnBase + PHYS.driftTurnSteer * aligned;
    p.heading = angWrap(p.heading - p.driftDir * rate * dt);
    const slip = angWrap(p.heading - p.vdir);
    chargeDrift(p, dt, ev, Math.min(1, Math.abs(slip) / 0.4) * Math.max(0, aligned), p.speed);
    driftAutoEnd(p, dt, ev, slip, p.speed, cornerAhead(track, p));
  } else if (spinning) {
    p.spinAngle += dt * (crashed ? 5 : 14);
  } else {
    const brakeTurn = inp.brake ? 1.35 : 1;
    p.heading = angWrap(p.heading - p.steer * PHYS.turnRate * lowSpeedF * brakeTurn * dt);
  }
  if (!spinning) p.spinAngle *= Math.max(0, 1 - dt * 6);

  const grip = p.drifting ? PHYS.gripDrift : spinning ? 1 : PHYS.gripNormal;
  p.vdir = angWrap(p.vdir + angWrap(p.heading - p.vdir) * Math.min(1, grip * dt));
  p.vx = Math.sin(p.vdir) * p.speed;
  p.vz = Math.cos(p.vdir) * p.speed;
  p.x += p.vx * dt;
  p.z += p.vz * dt;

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

  // ----- Oyuncu çarpışmaları -----
  if (!ghost) {
    const R2 = PHYS.radius * 2;
    for (const o of others) {
      if (o.ghost) continue;
      const dx = p.x - o.x, dz = p.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d >= R2 || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d;
      const overlap = R2 - d;
      p.x += nx * overlap * 0.55;
      p.z += nz * overlap * 0.55;
      if (p.bumpCd > 0 || crashed) continue;
      p.bumpCd = 0.5;
      const mine = -(p.vx * nx + p.vz * nz);
      const theirs = (o.vx || 0) * nx + (o.vz || 0) * nz;
      const victim = theirs >= mine;
      const impact = Math.max(3, mine + theirs);
      if (victim) { p.wobbleT = Math.min(1.3, 0.6 + impact * 0.04); p.speed *= 0.72; }
      else { p.wobbleT = 0.3; p.speed *= 0.9; }
      const push = Math.atan2(nx, nz);
      p.vdir = angWrap(p.vdir + angWrap(push - p.vdir) * (victim ? 0.35 : 0.12));
      if (p.drifting) endDrift(p, false, ev);
      ev.push({ t: 'bump', victim, x: (p.x + o.x) / 2, z: (p.z + o.z) / 2, other: o.id });
    }
  }

  // ----- Engeller: ağaç ve kayalar (hayalet modunda içinden geçilir) -----
  if (!crashed && !ghost) {
    for (const o of track.obstaclesNear(p.x, p.z)) {
      const dx = p.x - o.x, dz = p.z - o.z;
      const R = o.r + PHYS.radius * 0.8;
      const d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2) || 0.01;
      const nx = dx / d, nz = dz / d;
      p.x = o.x + nx * R;
      p.z = o.z + nz * R;
      const vn = -(p.vx * nx + p.vz * nz); // engele doğru hız
      if (vn <= 0 || p.hitCd > 0) continue;
      p.hitCd = 0.4;
      if (vn > PHYS.crashSpeed) {
        // KAZA: hız kesilir, kısa bir sendeleme, sonra hemen yeniden hızlanır
        p.crashT = 0.55;
        p.wobbleT = 0.9;
        p.boostT = 0; p.itemBoostT = 0;
        if (p.drifting) endDrift(p, false, ev);
        p.speed *= 0.2;
        p.vdir = Math.atan2(nx, nz);
        ev.push({ t: 'crash', x: p.x, z: p.z });
      } else {
        const vx2 = p.vx + nx * vn * 1.2, vz2 = p.vz + nz * vn * 1.2;
        p.vdir = Math.atan2(vx2, vz2);
        p.speed *= 0.75;
        p.wobbleT = Math.max(p.wobbleT, 0.5);
        if (p.drifting) endDrift(p, false, ev);
        ev.push({ t: 'wall', x: p.x, z: p.z, hard: false });
      }
      break;
    }
  }

  // ----- Pist sınırı: iki yandaki file çitler, dışarı çıkılamaz -----
  const loc = locate(track, p.x, p.z, p.hint);
  p.hint = loc.i;
  p.offTrack = false;
  const limit = track.half - PHYS.radius * 0.6;
  if (Math.abs(loc.lat) > limit) {
    const sgn = Math.sign(loc.lat);
    const s = loc.s;
    const over = Math.abs(loc.lat) - limit;
    p.x -= s.nx * sgn * over;
    p.z -= s.nz * sgn * over;
    const vn = (p.vx * s.nx + p.vz * s.nz) * sgn; // dışarı doğru hız
    if (vn > 0) {
      const vx2 = p.vx - s.nx * sgn * vn * 1.4, vz2 = p.vz - s.nz * sgn * vn * 1.4;
      const frac = vn / Math.max(1, p.speed);
      p.vdir = Math.atan2(vx2, vz2);
      p.heading = angWrap(p.heading + angWrap(p.vdir - p.heading) * 0.5);
      p.speed *= 1 - 0.4 * frac;
      if (frac > 0.15 && p.drifting) endDrift(p, false, ev);
      if (frac > 0.2 && p.hitCd <= 0) { p.hitCd = 0.3; ev.push({ t: 'wall', x: p.x, z: p.z, hard: frac > 0.5 }); }
    }
  }
  // başlangıçtan geriye çıkılamaz
  if (loc.i === 0 && loc.along < -4) { p.x += loc.s.tx * 2; p.z += loc.s.tz * 2; }
  // bitişten sonra pist biter: yavaşla
  if (loc.d > track.finishD + 20) p.speed = Math.max(0, p.speed - 30 * dt);

  p.trackD = loc.d;
  p.prog = loc.d;
}

// Mermi: düz gider, rota dışında veya engelde yok olur
export function stepBullet(b, dt, track) {
  b.life -= dt;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  const loc = locate(track, b.x, b.z, b.hint || 0);
  b.hint = loc.i;
  if (Math.abs(loc.lat) > track.half + 10) b.life = 0;
  for (const o of track.obstaclesNear(b.x, b.z)) {
    if ((o.x - b.x) ** 2 + (o.z - b.z) ** 2 < o.r * o.r) { b.life = 0; break; }
  }
  return b.life > 0;
}

// Basit yapay zekâ (botlar): rotayı izler, engellerden kaçar
export function botInput(p, track, dt, bot) {
  const N = track.N;
  const look = Math.round(8 + p.speed * 0.35);
  const ahead = track.samples[Math.min(N - 1, p.hint + look)];
  // kapaktan çıkarken kendi kulvarında kalır, sonra yayılır (yan yana başlayanlar birbirinin üstüne kırmasın)
  if (bot.lane === undefined) { const s = track.samples[p.hint]; bot.lane = (p.x - s.x) * s.nx + (p.z - s.z) * s.nz; bot.laneT = 1.2 + Math.random() * 1.5; bot.spread = 2; }
  bot.laneT -= dt;
  if (bot.laneT <= 0) { bot.lane = bot.spread-- > 0 ? bot.lane * 0.75 + (Math.random() - 0.5) * 5 : (Math.random() - 0.5) * track.half * 1.1; bot.laneT = 2 + Math.random() * 3; }
  // rakip karakterleri: taklacı rampayı arar, saldırgan yakınındaki oyuncunun kulvarına girer
  if (bot.tip === 'taklaci') { const rp = track.ramps.find((q) => q.d > p.trackD + 5 && q.d < p.trackD + 110); if (rp) { bot.lane = rp.lat; bot.laneT = 1; } }
  else if (bot.tip === 'saldirgan' && bot.av && Math.abs(bot.av.d - p.trackD) < 14) { bot.lane = bot.av.lat; bot.laneT = 0.6; }
  let tx = ahead.x + ahead.nx * (bot.lane || 0), tz = ahead.z + ahead.nz * (bot.lane || 0);
  // önündeki engelden kaç
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  let avoid = 0, jump = false;
  const jumpAt = Math.max(5, p.speed * 0.28); // kayaya bu mesafede zıpla (tepe noktası kayanın üstüne gelsin)
  for (let k = 6; k <= 36; k += 10) {
    const qx = p.x + fx * k, qz = p.z + fz * k;
    for (const o of track.obstaclesNear(qx, qz)) {
      const rx = o.x - p.x, rz = o.z - p.z;
      const fwd = rx * fx + rz * fz;
      if (fwd < 2 || fwd > 40) continue;
      const side = rx * fz - rz * fx; // + : engel solda (n tarafı)
      if (Math.abs(side) < o.r + 2.4) {
        if (o.jumpable && (bot.jumper ??= Math.random() < 0.75)) { if (fwd < jumpAt + o.r && fwd > o.r) jump = true; continue; }
        avoid = side > 0 ? 1 : -1; // sağa (+) ya da sola kır
      }
    }
    if (avoid) break;
  }
  const want = Math.atan2(tx - p.x, tz - p.z);
  const diff = angWrap(p.heading - want);
  let steer = Math.max(-1, Math.min(1, diff * 2.2));
  if (avoid) steer = avoid;
  let curv = 0, need = Infinity;
  const reach = Math.round(10 + p.speed * 0.6);
  for (let k = 2; k < reach; k += 2) {
    const c = Math.abs(track.samples[Math.min(N - 1, p.hint + k)].curv);
    curv = Math.max(curv, c);
    // kenarla (driftsiz) dönülebilecek hız; uzaktaysa frenleme mesafesi kadar pay
    const vmax = Math.sqrt(95 / Math.max(c, 1e-3)) + 1.5 * Math.sqrt(k * 2);
    need = Math.min(need, vmax);
  }
  // yakındaki virajın yönü ve sertliği (drift kararı)
  let near = 0;
  const nk = Math.round(4 + p.speed * 0.12);
  for (let k = 0; k <= nk; k += 2) near += track.samples[Math.min(N - 1, p.hint + k)].curv;
  near /= Math.floor(nk / 2) + 1;
  const turnSign = -Math.sign(near); // +: sağa dönüş (direksiyon +)
  const out = { steer, brake: false, tap: false, boost: false, item: false, jump };
  const wantDrift = Math.abs(near) > (bot.tip === 'driftci' ? 0.011 : 0.016) && p.speed > 22 && !avoid;
  if (p.drifting) {
    // driftte direksiyonu virajın istediği açıya getir (yardım gerisini halleder)
    // driftte virajı takip et: ileriye bakıp gereken yöne direksiyon
    const L = Math.max(14, p.speed * 0.5);
    const ts = track.samples[Math.min(N - 1, p.hint + Math.round(L / 2))];
    const alpha = angWrap(Math.atan2(ts.x - p.x, ts.z - p.z) - p.heading);
    const st = Math.max(-1, Math.min(1, -alpha * 2.5));
    // oyuncu gibi: virajı bitirmek istediğinde telefonu düzler, yoksa drift yönünde eğik tutar
    const done = (p.driftTime > 0.45 && (Math.abs(near) < 0.007 || turnSign !== p.driftDir)) || avoid || st * p.driftDir < 0.12;
    out.steer = done ? 0 : p.driftDir * Math.max(0.25, st * p.driftDir);
  } else {
    if (wantDrift && !(bot.skipDrift > 0)) { out.tap = true; out.steer = turnSign; }
    else if (p.speed > need) out.brake = true;
  }
  bot.skipDrift = (bot.skipDrift || 0) - dt;
  if (out.tap && !p.drifting && bot.tip !== 'driftci' && Math.random() < 0.15) { out.tap = false; bot.skipDrift = 0.6; } // bazen kaçırır
  if (p.bar >= 1 && curv < 0.015 && !avoid) out.boost = true;
  if (p.item) {
    bot.itemT = (bot.itemT ?? (1 + Math.random() * 3) * (bot.tip === 'saldirgan' ? 0.4 : 1)) - dt;
    if (bot.itemT <= 0) { out.item = true; bot.itemT = undefined; }
  }
  return out;
}
