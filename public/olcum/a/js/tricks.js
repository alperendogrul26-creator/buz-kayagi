// Havada yapılan serbest stil kayak hareketleri (gerçek yarışçıların adlarıyla).
// Her hareket havada kalınan süreye sığmalı: uçuş süresi fizikle hesaplanır, hareket
// buna göre seçilir. Dönüşler tam tur olduğu için kayakçı hep yüzü önde yere iner.
// Dönüşler gerçek tekniğe göre:
//  yaw   dikey eksende tur (360, 720, 1080); lean: omuz düşürülerek alınan hafif eksen kayması
//  pitch takla (+ ön, - arka), roll yan takla
//  cork  geriye yaslanıp omuz düşürerek girilen eksen dışı dönüş: gövde yatar ama tam baş aşağı olmaz (dip: kaç kez yatar)
//  flip+twist  rodeo (yana-geriye takla + tam burgu) ve misty (öne takla + tam burgu)
//  grab  havada tutulan kayak: hangi el hangi kayağı nereden tutar (skieranim.js)
export const TRICKS = [
  { id: 'mute', name: 'Mute Grab', dur: 0.42, gold: 5, fam: 'grab', grab: 'mute', lean: -0.25 },
  { id: 'safety', name: 'Safety Grab', dur: 0.42, gold: 5, fam: 'grab', grab: 'safety', lean: 0.2 },
  { id: 'japan', name: 'Japan Grab', dur: 0.5, gold: 6, fam: 'grab', grab: 'japan', lean: 0.35 },
  { id: 'iron', name: 'Iron Cross', dur: 0.5, gold: 7, fam: 'grab', grab: 'iron' },
  { id: 'daffy', name: 'Daffy', dur: 0.5, gold: 7, fam: 'grab', grab: 'daffy' },
  { id: 's360', name: '360 Safety', dur: 0.62, gold: 10, fam: 'spin', yaw: 1, lean: 0.3, grab: 'safety' },
  { id: 'back', name: 'Backflip', dur: 0.78, gold: 15, fam: 'flip', pitch: -1, grab: 'layout' },
  { id: 'front', name: 'Frontflip', dur: 0.8, gold: 15, fam: 'flip', pitch: 1, grab: 'tuckF' },
  { id: 'lincoln', name: 'Lincoln Loop', dur: 0.82, gold: 18, fam: 'flip', roll: 1, grab: 'lincoln',
    // önce dik zıplama, gövde kıvrılınca hızlanma, bacaklar uzayınca yavaşlama
    rate: [[0, 0.3], [0.12, 0.8], [0.3, 1.3], [0.55, 1.35], [0.74, 1.1], [0.9, 0.65], [1, 0.4]] },
  { id: 's720', name: '720 Mute', dur: 0.95, gold: 22, fam: 'spin', yaw: 2, lean: 0.4, grab: 'mute' },
  { id: 'cork7', name: 'Cork 720 Safety', dur: 1.02, gold: 30, fam: 'spin', yaw: 2, cork: 1.6, dip: 1, grab: 'safety' },
  { id: 'misty7', name: 'Misty 720 Mute', dur: 1.05, gold: 32, fam: 'flip', flip: 1, twist: 1, grab: 'mute' },
  { id: 'rodeo7', name: 'Rodeo 720 Japan', dur: 1.05, gold: 32, fam: 'flip', flip: -1, twist: 1, grab: 'japan' },
  { id: 'dback', name: 'Double Backflip', dur: 1.25, gold: 45, fam: 'flip', pitch: -2, grab: 'double',
    // dönüş hızı [ilerleme, hız]: ilk takla gevşek, araya kısa açılma, ikinci takla sıkı toplanınca hızlanır, iniş görülünce açılıp yavaşlar
    rate: [[0, 0.45], [0.14, 1.05], [0.33, 1.1], [0.45, 0.95], [0.6, 1.35], [0.76, 1.3], [1, 0.62]] },
  { id: 's1080', name: '1080 Tail', dur: 1.28, gold: 45, fam: 'spin', yaw: 3, lean: 0.45, grab: 'tail' },
  { id: 'dcork10', name: 'Double Cork 1080', dur: 1.42, gold: 60, fam: 'spin', yaw: 3, cork: 1.9, dip: 2, grab: 'safety' },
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

// yumuşak basamak ve integrali (a..b arasında 0'dan 1'e)
export const step01 = (x, a, b) => { x = (x - a) / (b - a); return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); };
const stepInt = (x, a, b) => { if (x <= a) return 0; if (x >= b) return (b - a) / 2 + (x - b); const u = (x - a) / (b - a); return (b - a) * (u * u * u - u * u * u * u / 2); };
// Dönüş hızı açısal momentuma göre: kalkışta kurulur, toplanınca (grab/tuck) hızlanır, inişe doğru
// açılınca yavaşlar. Sabit "ease" yerine bu eğrinin integrali kullanılır.
const turned = (p) => 0.4 * p + 0.95 * stepInt(p, 0, 0.18) - 1.05 * stepInt(p, 0.62, 1);
const area = (R, p) => { let a = 0; for (let i = 1; i < R.length && R[i - 1][0] < p; i++) { const [x0, y0] = R[i - 1], [x1, y1] = R[i], x = Math.min(p, x1); a += (x - x0) * (y0 + (y0 + (y1 - y0) * (x - x0) / (x1 - x0))) / 2; } return a; };
export const spinProgress = (p, trick) => (p <= 0 ? 0 : p >= 1 ? 1 : trick && trick.rate ? area(trick.rate, p) / area(trick.rate, 1) : turned(p) / turned(1));

// Hareketin o anki dönüşü (kayakçının yerel ekseninde: +Z ileri, +Y yukarı, +X sol)
// out: THREE.Quaternion. Dönüş yönü dir (+1 sağa).
let _t = null;
export function trickQuat(THREE, out, trick, prog, dir) {
  out.identity();
  if (!trick) return out;
  const p = Math.max(0, Math.min(1, prog)), e = spinProgress(p, trick), T = Math.PI * 2, d = dir || 1;
  const q = _t || (_t = { a: new THREE.Vector3(), q: new THREE.Quaternion() });
  const turn = (x, y, z, ang) => { q.a.set(x, y, z).normalize(); out.multiply(q.q.setFromAxisAngle(q.a, ang)); };
  // gövde ekseninin yatması: th kadar, az yönüne (0 geriye, +1 dönüş yönünün iç tarafına çeyrek tur)
  const tip = (th, az) => turn(-Math.cos(az), 0, d * Math.sin(az), th);
  const hump = Math.sin(Math.PI * step01(p, -0.25, 1.05));
  if (trick.cork) {
    // eksen önce geriye-içe yatar, dönüş boyunca yana süzülür ve inişte dikleşir
    const th = trick.dip === 2 ? 0.35 * Math.sin(Math.PI * p) + (trick.cork - 0.35) * Math.sin(T * e) ** 2 : trick.cork * Math.sin(Math.PI * e);
    tip(th, 0.5 + 1.5 * e);
    turn(0, 1, 0, -d * T * trick.yaw * e);
  } else if (trick.flip) {
    // takla ekseni yana kaçık, gövde kendi ekseninde de bir tam burgu yapar
    const k = 0.5 * Math.sin(Math.PI * e);
    turn(Math.cos(k), 0, d * Math.sin(k), T * trick.flip * e);
    turn(0, 1, 0, -d * T * trick.twist * e);
  } else if (trick.yaw) {
    tip((trick.lean || 0) * hump, 0.7);
    turn(0, 1, 0, -d * T * trick.yaw * e);
  } else if (trick.pitch) {
    turn(0, 0, 1, d * 0.12 * Math.sin(Math.PI * p));
    turn(1, 0, 0, T * trick.pitch * e);
  } else if (trick.roll) {
    // sabit eksen: ileri bakar, burnu hafif yukarıda (arka kenarlardan yuvarlanma)
    turn(0, 0.12, 1, d * T * trick.roll * e);
  } else if (trick.lean) {
    // düz atlayışta grab: gövde tutulan tarafa yatar
    turn(0, 0, 1, d * trick.lean * hump); turn(0, 1, 0, -d * 0.25 * hump);
  }
  return out;
}
