// Havada yapılan serbest stil kayak hareketleri (gerçek yarışçıların adlarıyla).
// Her hareket havada kalınan süreye sığmalı: uçuş süresi fizikle hesaplanır, hareket
// buna göre seçilir. Dönüşler tam tur olduğu için kayakçı hep yüzü önde yere iner.
// rot: { yaw: tur sayısı (dikey eksende), pitch: takla (+ ön, - arka), roll: yan takla,
//        tilt: eğik eksenli dönüş (cork/misty/rodeo) için eksenin dikeyden açısı }
export const TRICKS = [
  { id: 'mute', name: 'Mute Grab', dur: 0.42, gold: 5, fam: 'grab' },
  { id: 'safety', name: 'Safety Grab', dur: 0.42, gold: 5, fam: 'grab' },
  { id: 'japan', name: 'Japan Grab', dur: 0.5, gold: 6, fam: 'grab' },
  { id: 'iron', name: 'Iron Cross', dur: 0.5, gold: 7, fam: 'grab' },
  { id: 'daffy', name: 'Daffy', dur: 0.5, gold: 7, fam: 'grab' },
  { id: 's360', name: '360', dur: 0.62, gold: 10, fam: 'spin', yaw: 1 },
  { id: 'back', name: 'Backflip', dur: 0.78, gold: 15, fam: 'flip', pitch: -1 },
  { id: 'front', name: 'Frontflip', dur: 0.8, gold: 15, fam: 'flip', pitch: 1 },
  { id: 'lincoln', name: 'Lincoln Loop', dur: 0.82, gold: 18, fam: 'flip', roll: 1 },
  { id: 's720', name: '720', dur: 0.95, gold: 22, fam: 'spin', yaw: 2 },
  { id: 'cork7', name: 'Cork 720', dur: 1.02, gold: 30, fam: 'spin', yaw: 2, tilt: 0.85, axis: 'side' },
  { id: 'misty7', name: 'Misty 720', dur: 1.05, gold: 32, fam: 'flip', yaw: 2, tilt: 0.9, axis: 'front' },
  { id: 'rodeo7', name: 'Rodeo 720', dur: 1.05, gold: 32, fam: 'flip', yaw: 2, tilt: 0.9, axis: 'back' },
  { id: 'dback', name: 'Double Backflip', dur: 1.25, gold: 45, fam: 'flip', pitch: -2 },
  { id: 's1080', name: '1080', dur: 1.28, gold: 45, fam: 'spin', yaw: 3 },
  { id: 'dcork10', name: 'Double Cork 1080', dur: 1.42, gold: 60, fam: 'spin', yaw: 3, tilt: 1.0, axis: 'side' },
];
export const TRICK_INDEX = new Map(TRICKS.map((t, i) => [t.id, i]));

// Kalan uçuş süresine (sn) ve eğime göre bir hareket seç. dir: -1/0/1 (eğim yönü)
export function pickTrick(air, dir, rnd = Math.random) {
  const fam = dir === 0 ? ['flip', 'grab'] : ['spin', 'grab'];
  const fits = TRICKS.filter((t) => fam.includes(t.fam) && t.dur <= air - 0.1);
  if (!fits.length) return null;
  fits.sort((a, b) => b.gold - a.gold);
  // en iyi birkaç hareketten biri (her atlayışta aynı hareket olmasın)
  const top = fits.slice(0, Math.min(3, fits.length)).filter((t) => t.gold >= fits[0].gold * 0.6);
  return top[Math.floor(rnd() * top.length)];
}

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// Hareketin o anki dönüşü (kayakçının yerel ekseninde: +Z ileri, +Y yukarı, +X sol)
// out: THREE.Quaternion. Dönüş yönü dir (+1 sağa).
export function trickQuat(THREE, out, trick, prog, dir) {
  out.identity();
  if (!trick) return out;
  const e = ease(prog);
  const T = Math.PI * 2;
  const d = dir || 1;
  const tmp = new THREE.Quaternion();
  if (trick.tilt) {
    // eğik eksen: cork yana, misty öne, rodeo arkaya yatık
    const ax = new THREE.Vector3(0, Math.cos(trick.tilt), 0);
    const s = Math.sin(trick.tilt);
    if (trick.axis === 'side') ax.x = -d * s;
    else if (trick.axis === 'front') ax.z = s;
    else ax.z = -s;
    ax.normalize();
    out.setFromAxisAngle(ax, -d * T * trick.yaw * e);
    return out;
  }
  if (trick.yaw) out.multiply(tmp.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -d * T * trick.yaw * e));
  if (trick.pitch) out.multiply(tmp.setFromAxisAngle(new THREE.Vector3(1, 0, 0), T * trick.pitch * e));
  if (trick.roll) out.multiply(tmp.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -d * T * trick.roll * e));
  return out;
}
