// Oyun fiziği: kayakçı hareketi, drift, boost, rüzgar koridoru, çarpışmalar.
import { locate } from './tracks.js';

export const PHYS = {
  maxSpeed: 34,        // birim/sn
  accel: 13,
  brakeDecel: 32,
  minBrakeSpeed: 3,
  turnRate: 1.85,      // rad/sn
  driftTurnBase: 1.3,
  driftTurnSteer: 0.95,
  gripNormal: 9,
  gripDrift: 2.2,
  boostMul: 1.5,
  itemBoostMul: 1.6,
  draftMul: 1.2,
  radius: 1.1,
  driftCharge: 0.2,    // sn başına bar doluluğu (drift sırasında)
};

export const angWrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export function createPlayer(id, track, grid) {
  const row = Math.floor(grid / 2);
  const col = grid % 2;
  const back = 8 + row * 7;
  const N = track.N;
  const i = (N - Math.round(back / 2) + N) % N;
  const s = track.samples[i];
  const lat = (col === 0 ? -1 : 1) * track.half * 0.38;
  const heading = Math.atan2(s.tx, s.tz);
  return {
    id,
    x: s.x + s.nx * lat,
    z: s.z + s.nz * lat,
    heading,
    vdir: heading,
    speed: 0,
    vx: 0, vz: 0,
    steer: 0,
    drifting: false, driftDir: 0, driftTime: 0, driftPending: 0, driftOffT: 0, brakeHold: 0,
    armT: 0,
    bar: 0,
    boostT: 0, itemBoostT: 0, ghostT: 0, wobbleT: 0, spinT: 0, draftT: 0, draftCharge: 0, bumpCd: 0,
    wobblePhase: 0, spinAngle: 0,
    item: null,
    hint: i,
    lap: 0, halfway: true, prog: s.d - track.length, finished: false, finishTime: 0,
    trackD: s.d,
    lastBoxCheck: 0,
  };
}

function endDrift(p, bank, ev) {
  if (!p.drifting) return;
  if (bank && p.driftTime > 0.4) {
    const before = p.bar;
    p.bar = Math.min(1, p.bar + p.driftPending);
    if (p.bar >= 1 && before < 1) ev.push({ t: 'barFull' });
    ev.push({ t: 'driftBank', amount: p.driftPending });
  } else if (!bank && p.driftPending > 0.05) {
    ev.push({ t: 'driftLost' });
  }
  p.drifting = false;
  p.driftDir = 0;
  p.driftTime = 0;
  p.driftPending = 0;
  p.driftOffT = 0;
}

export function useBoost(p, ev) {
  if (p.bar < 1 || p.spinT > 0) return false;
  p.bar = 0;
  p.boostT = 2.5;
  ev.push({ t: 'boost' });
  return true;
}

// inp: {steer:-1..1, brake:bool, tap:bool, boost:bool, item:bool}
// others: [{id,x,z,vx,vz,heading,ghost}]
export function stepPlayer(p, inp, dt, track, others, ev, raceActive = true) {
  for (const k of ['boostT', 'itemBoostT', 'ghostT', 'wobbleT', 'spinT', 'draftT', 'armT', 'bumpCd']) {
    p[k] = Math.max(0, p[k] - dt);
  }
  if (!raceActive) {
    // geri sayım: yerinde dur
    p.speed = 0; p.vx = 0; p.vz = 0;
    p.steer = inp.steer;
    return;
  }

  const ghost = p.ghostT > 0;
  const spinning = p.spinT > 0;
  const control = spinning ? 0 : p.wobbleT > 0 ? 0.45 : 1;
  let steer = Math.max(-1, Math.min(1, inp.steer)) * control;
  if (p.wobbleT > 0) {
    p.wobblePhase += dt * 16;
    steer += Math.sin(p.wobblePhase) * 0.35 * Math.min(1, p.wobbleT * 2);
  }
  p.steer += (steer - p.steer) * Math.min(1, dt * 12);

  // ----- Dokunma: tık = drift hazırlığı / drifti bitirme, basılı tut = fren -----
  if (inp.tap && !spinning) {
    if (p.drifting) endDrift(p, true, ev);
    else p.armT = 0.45;
  }
  if (p.drifting && inp.brake) {
    p.brakeHold += dt;
    if (p.brakeHold > 0.22) endDrift(p, true, ev);
  } else p.brakeHold = 0;

  if (!p.drifting && p.armT > 0 && Math.abs(steer) > 0.28 && p.speed > 11 && control === 1) {
    p.drifting = true;
    p.driftDir = Math.sign(steer);
    p.driftTime = 0;
    p.driftPending = 0;
    p.armT = 0;
    ev.push({ t: 'driftStart' });
  }

  if (inp.boost) useBoost(p, ev);
  if (inp.item && p.item && !spinning) {
    const type = p.item;
    p.item = null;
    if (type === 'speed') { p.itemBoostT = 2; ev.push({ t: 'itemBoost' }); }
    else if (type === 'ghost') { p.ghostT = 5; ev.push({ t: 'ghost' }); }
    else if (type === 'bullet') {
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      ev.push({ t: 'fire', x: p.x + fx * 2.6, z: p.z + fz * 2.6, vx: fx * 85 + p.vx * 0.3, vz: fz * 85 + p.vz * 0.3 });
    }
  }

  // ----- Hız -----
  let target = PHYS.maxSpeed * (p.skill || 1);
  if (p.itemBoostT > 0) target *= PHYS.itemBoostMul;
  else if (p.boostT > 0) target *= PHYS.boostMul;
  if (p.draftT > 0) target *= PHYS.draftMul;
  if (p.wobbleT > 0) target *= 0.78;
  if (p.drifting) target *= 0.97;
  if (spinning) target = PHYS.maxSpeed * 0.2;

  const boosting = p.boostT > 0 || p.itemBoostT > 0;
  if (inp.brake && !p.drifting && !spinning) {
    p.speed = Math.max(PHYS.minBrakeSpeed, p.speed - PHYS.brakeDecel * dt);
  } else if (p.speed < target) {
    p.speed = Math.min(target, p.speed + PHYS.accel * (boosting ? 3 : 1) * dt);
  } else {
    p.speed = Math.max(target, p.speed - (spinning ? 30 : 9) * dt);
  }

  // ----- Dönüş -----
  const lowSpeedF = Math.min(1, 0.35 + p.speed / 14);
  if (p.drifting) {
    const aligned = p.steer * p.driftDir; // -1..1
    const rate = PHYS.driftTurnBase + PHYS.driftTurnSteer * aligned;
    p.heading = angWrap(p.heading - p.driftDir * rate * dt);
    p.driftTime += dt;
    const before = Math.min(1, p.bar + p.driftPending);
    p.driftPending += PHYS.driftCharge * (0.6 + 0.6 * Math.max(0, aligned)) * dt;
    if (p.bar + p.driftPending >= 1 && before < 1) ev.push({ t: 'barFull' });
    // direksiyon bırakılırsa/ters kırılırsa drift biter
    if (aligned < 0.05) p.driftOffT += dt; else p.driftOffT = 0;
    if (p.driftOffT > 0.5 || p.speed < 9) endDrift(p, true, ev);
  } else if (spinning) {
    p.spinAngle += dt * 14;
  } else {
    // fren yaparken daha keskin dönüş
    const brakeTurn = inp.brake ? 1.35 : 1;
    p.heading = angWrap(p.heading - p.steer * PHYS.turnRate * lowSpeedF * brakeTurn * dt);
  }
  if (!spinning) p.spinAngle *= Math.max(0, 1 - dt * 6);

  // hız yönü, bakış yönüne kayarak yaklaşır (drift = kayma)
  const grip = p.drifting ? PHYS.gripDrift : spinning ? 1 : PHYS.gripNormal;
  p.vdir = angWrap(p.vdir + angWrap(p.heading - p.vdir) * Math.min(1, grip * dt));
  p.vx = Math.sin(p.vdir) * p.speed;
  p.vz = Math.cos(p.vdir) * p.speed;
  p.x += p.vx * dt;
  p.z += p.vz * dt;

  // ----- Rüzgar koridoru (slipstream) -----
  let drafting = false;
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  for (const o of others) {
    if (o.spin) continue;
    const ofx = Math.sin(o.heading), ofz = Math.cos(o.heading);
    const rx = p.x - o.x, rz = p.z - o.z;
    const behind = -(rx * ofx + rz * ofz);
    const side = Math.abs(rx * ofz - rz * ofx);
    if (behind > 2.5 && behind < 16 && side < 2.4 && fx * ofx + fz * ofz > 0.8) { drafting = true; break; }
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
      if (p.bumpCd > 0) continue;
      p.bumpCd = 0.5;
      const mine = -(p.vx * nx + p.vz * nz);      // benim ona doğru hızım
      const theirs = (o.vx || 0) * nx + (o.vz || 0) * nz; // onun bana doğru hızı
      const victim = theirs >= mine;
      const impact = Math.max(3, mine + theirs);
      if (victim) {
        p.wobbleT = Math.min(1.3, 0.6 + impact * 0.04);
        p.speed *= 0.72;
      } else {
        p.wobbleT = 0.3;
        p.speed *= 0.9;
      }
      // itilme yönüne doğru savrul
      const push = Math.atan2(nx, nz);
      p.vdir = angWrap(p.vdir + angWrap(push - p.vdir) * (victim ? 0.35 : 0.12));
      if (p.drifting) endDrift(p, false, ev);
      ev.push({ t: 'bump', victim, x: (p.x + o.x) / 2, z: (p.z + o.z) / 2, other: o.id });
    }
  }

  // ----- Pist kenarı (kar setleri) -----
  const loc = locate(track, p.x, p.z, p.hint);
  p.hint = loc.i;
  const limit = track.half - PHYS.radius * 0.7;
  if (Math.abs(loc.lat) > limit) {
    const sgn = Math.sign(loc.lat);
    const s = loc.s;
    const over = Math.abs(loc.lat) - limit;
    p.x -= s.nx * sgn * over;
    p.z -= s.nz * sgn * over;
    const vn = (p.vx * s.nx + p.vz * s.nz) * sgn; // dışarı doğru hız
    if (vn > 0) {
      const vx2 = p.vx - s.nx * sgn * vn * 1.3;
      const vz2 = p.vz - s.nz * sgn * vn * 1.3;
      const frac = vn / Math.max(1, p.speed);
      p.speed *= 1 - 0.55 * frac;
      p.vdir = Math.atan2(vx2, vz2);
      p.heading = angWrap(p.heading + angWrap(p.vdir - p.heading) * 0.5);
      if (frac > 0.12) {
        if (p.drifting) endDrift(p, false, ev);
        if (frac > 0.25) ev.push({ t: 'wall', x: p.x, z: p.z, hard: frac > 0.5 });
      }
    }
  }

  // ----- Tur / ilerleme -----
  const prevD = p.trackD;
  p.trackD = loc.d;
  const L = track.length;
  if (prevD > L * 0.85 && p.trackD < L * 0.15) {
    if (p.halfway) {
      p.lap++;
      p.halfway = false;
      ev.push({ t: 'lap', lap: p.lap });
    }
  } else if (prevD < L * 0.15 && p.trackD > L * 0.85) {
    // geri geri çizgiden geçti
    if (p.lap > 0) { p.lap--; p.halfway = true; }
  }
  if (p.trackD > L * 0.45 && p.trackD < L * 0.6) p.halfway = true;
  p.prog = (p.lap - 1) * L + p.trackD;
}

// Mermi: düz gider, pist kenarında yok olur
export function stepBullet(b, dt, track) {
  b.life -= dt;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  const loc = locate(track, b.x, b.z, b.hint || 0);
  b.hint = loc.i;
  if (Math.abs(loc.lat) > track.half + 0.5) b.life = 0;
  return b.life > 0;
}

// Basit yapay zekâ (botlar)
export function botInput(p, track, dt, bot) {
  const N = track.N;
  const look = Math.round(6 + p.speed * 0.32);
  const ahead = track.samples[(p.hint + look) % N];
  bot.laneT = (bot.laneT || 0) - dt;
  if (bot.laneT <= 0) { bot.lane = (Math.random() - 0.5) * track.half * 0.9; bot.laneT = 2 + Math.random() * 3; }
  const tx = ahead.x + ahead.nx * (bot.lane || 0), tz = ahead.z + ahead.nz * (bot.lane || 0);
  const want = Math.atan2(tx - p.x, tz - p.z);
  const diff = angWrap(p.heading - want);
  let steer = Math.max(-1, Math.min(1, diff * 2.2));
  // önümüzdeki virajın keskinliği
  let curv = 0;
  for (let k = 4; k < 40; k += 4) curv = Math.max(curv, Math.abs(track.samples[(p.hint + k) % N].curv));
  const out = { steer, brake: false, tap: false, boost: false, item: false };
  if (curv > 0.05 && p.speed > 26 && !p.drifting) out.brake = true;
  if (curv > 0.03 && !p.drifting && p.speed > 18 && Math.abs(steer) > 0.35 && Math.random() < dt * 3) out.tap = true;
  if (p.drifting && curv < 0.012) out.tap = true;
  if (p.bar >= 1 && curv < 0.015) out.boost = true;
  if (p.item) {
    bot.itemT = (bot.itemT ?? (1 + Math.random() * 3)) - dt;
    if (bot.itemT <= 0) { out.item = true; bot.itemT = undefined; }
  }
  return out;
}
