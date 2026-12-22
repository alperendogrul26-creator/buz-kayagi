// Kayakçı hareketleri. İki parça:
//  - createSkierAnim: oyunun durumundan (hız, viraj, drift, hava, kaza, bitiş...) tam vücut duruşu üretir
//  - createRig: duruşu iskelete uygular; ayaklar kayağa kilitli, diz ve dirsekler ters kinematikle çözülür
// Uzay: +Z ileri, +Y yukarı, +X kayakçının solu; metre ve radyan. Yatış (+) sağa.
import * as THREE from 'three';
import { TRICKS, step01, spinProgress } from './tricks.js';

// Duruş vektörünün düzeni
const NAMES = ['hx', 'hy', 'hz', 'hp', 'hr', 'hw', 'cp', 'cr', 'cw', 'dp', 'dr', 'dw'];
// h: kalça konumu ve dönüşü, c: göğüs, d: baş (p öne eğim, r yana yatış, w dönüş; hepsi mutlak)
export const P0 = { foot: 12, hand: 24, pole: 30, N: 36 };
const I = Object.fromEntries(NAMES.map((n, i) => [n, i]));
// ayak: x (dışa), y (yerden), z, dönüş (dışa), burun eğimi, kenar yatışı (+ sağa)
const F = (i, k) => P0.foot + i * 6 + k;
// el: omuza göre x (dışa), y, z — göğsün yatış ve dönüşüyle döner, öne eğimiyle dönmez
const H = (i, k) => P0.hand + i * 3 + k;
const L = (i, k) => P0.pole + i * 3 + k;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// kısa yazım: body [hx,hy,hz, hp,hr,hw, cp,cr,cw, dp,dr,dw]; feet/hands/poles sol ve sağ
function pose(body, feet, hands, poles) {
  const p = new Float64Array(P0.N);
  p.set(body, 0); p.set(feet[0], F(0, 0)); p.set(feet[1] || feet[0], F(1, 0));
  p.set(hands[0], H(0, 0)); p.set(hands[1] || hands[0], H(1, 0));
  p.set(poles[0], L(0, 0)); p.set(poles[1] || poles[0], L(1, 0));
  return p;
}
const mix = (out, p, w) => { if (w > 0.0005) for (let i = 0; i < P0.N; i++) out[i] += (p[i] - out[i]) * w; };
// sol-sağ ayna: d < 0 ise duruşun aynası
function mirror(p) {
  const q = p.slice();
  for (const n of ['hx', 'hr', 'hw', 'cr', 'cw', 'dr', 'dw']) q[I[n]] = -p[I[n]];
  for (let i = 0; i < 2; i++) {
    for (let k = 0; k < 6; k++) q[F(i, k)] = p[F(1 - i, k)] * (k === 5 ? -1 : 1);
    for (let k = 0; k < 3; k++) { q[H(i, k)] = p[H(1 - i, k)]; q[L(i, k)] = p[L(1 - i, k)]; }
  }
  return q;
}
const both = (p) => ({ 1: p, '-1': mirror(p) });

// ---- sabit duruşlar ----
const IDLE = pose([0, 0.885, -0.03, 0.06, 0, 0, 0.12, 0, 0, 0.02, 0, 0], [[0.16, 0, 0, 0.06, 0, 0]], [[0.12, -0.33, 0.2]], [[0.12, -1, 0.02]]);
const READY = pose([0, 0.76, -0.12, 0.42, 0, 0, 0.72, 0, 0, 0.1, 0, 0], [[0.16, 0, 0.06, 0, 0, 0], [0.16, 0, -0.06, 0, 0, 0]], [[0.13, -0.17, 0.33]], [[0.06, -1, 0.12]]);
const EGG = pose([0, 0.52, -0.23, 0.95, 0, 0, 1.42, 0, 0, 0.36, 0, 0], [[0.17, 0, 0, 0, 0, 0]], [[-0.08, -0.1, 0.36]], [[0.1, 0.08, -1]]);
const AIR = pose([0, 0.84, -0.12, 0.45, 0, 0, 0.75, 0, 0, 0.2, 0, 0], [[0.15, 0.3, 0.06, 0, -0.1, 0]], [[0.33, 0.0, 0.2]], [[0.35, -0.5, -0.8]]);
const REACH = pose([0, 0.86, -0.06, 0.3, 0, 0, 0.55, 0, 0, 0.3, 0, 0], [[0.18, 0.05, 0.04, 0, -0.04, 0]], [[0.36, 0.04, 0.16]], [[0.4, -0.5, -0.8]]);
const POP = pose([0, 0.92, 0.0, 0.1, 0, 0, 0.3, 0, 0, 0.05, 0, 0], [[0.15, 0, 0, 0, 0, 0]], [[0.2, 0.14, 0.34]], [[0.2, -0.7, -0.6]]);
// savrulma (mermi isabeti): alçak ve geniş, kollar açık
const SPIN = pose([0, 0.66, -0.12, 0.4, 0, 0, 0.7, 0, 0, 0.1, 0, 0], [[0.27, 0, 0, -0.1, 0, 0]], [[0.38, 0.06, 0.08]], [[0.8, -0.35, -0.3]]);
// ---- akrobasi (yön +1: sağa dönüş; ters yön aynası) ----
// Her hareket gerçekteki sırayla akar: kalkışta kurma (set) -> tutuş/toplanma (a, sonra tweak b) -> açılıp inişe bakma
const SETS = {
  // düz: ellerle yukarı uzanma
  pop: both(POP),
  // spin: omuzlar kalçadan önce döner, baş dönüş yönünde omzun üstünden bakar
  spin: both(pose([0, 0.92, 0, 0.1, 0.03, -0.25, 0.22, 0.12, -0.75, 0.1, 0.05, -1.2], [[0.14, 0.05, 0, 0, 0, 0]], [[-0.1, 0.02, 0.32], [0.32, -0.02, -0.14]], [[0.3, -0.5, -0.8], [0.6, -0.4, -0.6]])),
  // cork: geriye yaslanıp içteki omuz düşürülür
  cork: both(pose([0, 0.92, 0.03, -0.12, 0.1, -0.25, -0.22, 0.4, -0.75, -0.35, 0.25, -1.1], [[0.14, 0.06, 0.03, 0, -0.1, 0]], [[-0.02, 0.2, 0.3], [0.3, -0.1, -0.16]], [[0.3, -0.5, -0.8], [0.6, -0.4, -0.6]])),
  // arka takla: kalça ileri, göğüs ve kollar yukarı, baş geriye
  back: both(pose([0, 0.93, 0.07, -0.2, 0, 0, -0.32, 0, 0, -0.65, 0, 0], [[0.13, 0.03, 0.02, 0, -0.12, 0]], [[0.18, 0.37, 0.14]], [[0.3, 0.6, -0.7]])),
  // ön takla: göğüs ve kollar öne aşağı fırlatılır, çene göğse
  front: both(pose([0, 0.9, -0.1, 0.75, 0, 0, 1.3, 0, 0, 1.5, 0, 0], [[0.13, 0.08, -0.06, 0, 0.12, 0]], [[0.12, -0.28, 0.3]], [[0.3, -0.2, -1]])),
};
const OPEN = pose([0, 0.87, -0.04, 0.2, 0, 0, 0.5, 0, 0, 0.6, 0, 0], [[0.16, 0.05, 0.03, 0, -0.03, 0]], [[0.4, 0.05, 0.16]], [[0.5, -0.45, -0.75]]);
const OPEN_SPIN = both(pose([0, 0.87, -0.04, 0.2, 0, 0.1, 0.5, 0.06, -0.3, 0.5, 0, -0.75], [[0.16, 0.05, 0.03, 0, -0.03, 0]], [[0.36, 0.08, 0.2], [0.42, 0.02, 0.0]], [[0.5, -0.45, -0.75]]));
// tutuş: hold = { el, kayak, x (kayağın ortasından), z (bağlamadan ileri) } sağ el için; ters yönde aynalanır
const G = (a, b, hold) => ({ a: both(a), b: b ? both(b) : null, hold });
const ACT = {
  // safety: sağ el sağ kayağın dış kenarını botun altından tutar; sonra öbür bacak öne uzatılır (bone)
  safety: G(
    pose([0, 0.8, -0.1, 0.75, 0.15, 0, 1.0, 0.3, -0.2, 0.35, 0.1, -0.7], [[0.13, 0.42, 0.1, 0.05, -0.12, -0.25], [0.12, 0.5, 0.08, 0.05, -0.12, -0.35]], [[0.42, 0.2, 0.02], [0.05, -0.42, 0.06]], [[0.6, 0.3, -0.7], [0.5, -0.1, -0.9]]),
    pose([0, 0.82, -0.12, 0.7, 0.2, 0, 0.95, 0.4, -0.25, 0.3, 0.1, -0.8], [[0.2, 0.2, 0.34, 0.05, -0.3, -0.2], [0.1, 0.5, 0.04, 0.05, -0.05, -0.4]], [[0.42, 0.28, -0.04], [0.05, -0.42, 0.04]], [[0.6, 0.3, -0.7], [0.5, -0.1, -0.9]]),
    { hand: 1, ski: 1, x: -0.05, z: 0.02 }),
  // mute: sağ el önden çaprazlayıp sol kayağın dış kenarını burun tarafından tutar, kayaklar çapraz
  mute: G(
    pose([0, 0.8, -0.14, 0.8, -0.05, 0.05, 1.12, -0.12, 0.35, 0.45, 0, -0.3], [[0.07, 0.52, 0.12, -0.26, -0.2, 0.15], [0.07, 0.43, 0.08, -0.26, -0.2, 0]], [[0.44, 0.16, -0.06], [-0.2, -0.36, 0.2]], [[0.6, 0.2, -0.7], [0.4, 0.1, -1]]),
    pose([0, 0.82, -0.16, 0.75, -0.08, 0.05, 1.1, -0.2, 0.45, 0.35, 0, -0.4], [[0.07, 0.5, 0.2, -0.3, -0.5, 0.2], [0.07, 0.38, 0.22, -0.3, -0.45, 0]], [[0.44, 0.28, -0.12], [-0.2, -0.36, 0.2]], [[0.6, 0.3, -0.7], [0.4, 0.1, -1]]),
    { hand: 1, ski: 0, x: 0.05, z: 0.3 }),
  // japan: sağ el dizin arkasından geçip sol kayağın iç kenarını botun altından tutar, kayaklar arkaya çekilir
  japan: G(
    pose([0, 0.84, 0.02, 0.2, 0.15, -0.1, 0.55, 0.38, -0.35, 0.15, 0.1, -0.7], [[0.1, 0.46, -0.16, 0, 0.3, -0.3], [0.13, 0.4, -0.1, 0, 0.3, -0.3]], [[0.42, 0.26, 0.02], [0.08, -0.42, -0.08]], [[0.6, 0.4, -0.6], [0.6, -0.1, -0.8]]),
    pose([0, 0.86, 0.04, 0.1, 0.2, -0.15, 0.4, 0.48, -0.45, 0, 0.1, -0.8], [[0.1, 0.48, -0.26, 0, 0.55, -0.4], [0.13, 0.42, -0.2, 0, 0.55, -0.4]], [[0.42, 0.34, -0.04], [0.08, -0.42, -0.1]], [[0.6, 0.5, -0.6], [0.6, -0.1, -0.8]]),
    { hand: 1, ski: 0, x: -0.05, z: 0.0 }),
  // tail: sağ el arkaya uzanıp sağ kayağın kuyruğunu tutar, uçlar aşağı sarkar
  tail: G(
    pose([0, 0.86, 0.0, 0.15, 0.1, -0.15, 0.4, 0.25, -0.45, 0.1, 0.05, -0.7], [[0.12, 0.36, -0.14, 0, 0.6, 0], [0.12, 0.4, -0.16, 0, 0.75, 0]], [[0.4, 0.22, 0.16], [0.1, -0.36, -0.22]], [[0.5, 0.3, -0.8], [0.7, 0.2, -0.6]]),
    pose([0, 0.88, 0.04, 0.02, 0.12, -0.2, 0.22, 0.32, -0.55, -0.1, 0.05, -0.85], [[0.12, 0.34, -0.2, 0, 0.7, 0], [0.12, 0.42, -0.24, 0, 0.95, 0]], [[0.4, 0.32, 0.1], [0.1, -0.36, -0.24]], [[0.5, 0.4, -0.8], [0.7, 0.2, -0.6]]),
    { hand: 1, ski: 1, x: -0.04, z: -0.72 }),
  // iron cross: bacaklar uzun, kayaklar X, kollar iki yana gergin
  iron: G(pose([0, 0.88, -0.04, 0.3, 0, 0, 0.4, 0, 0, 0.1, 0, 0], [[0.03, 0.26, 0.12, -0.5, -0.35, 0], [0.03, 0.36, 0.12, -0.5, -0.35, 0]], [[0.44, 0.14, 0.02]], [[0.9, 0.1, -0.4]])),
  // daffy: havada büyük adım; ön bacak düz ve burnu yukarıda, arka diz bükülü ve burnu aşağıda
  daffy: G(pose([0, 0.92, 0, 0.1, 0, 0.08, 0.12, 0, -0.1, 0.0, 0, 0], [[0.1, 0.32, 0.58, 0, -1.1, 0], [0.1, 0.36, -0.46, 0, 1.15, 0]], [[0.3, -0.02, -0.28], [0.16, 0.1, 0.38]], [[0.5, -0.3, -0.8]])),
  // arka takla: uzun gövde (layout), kollar açık, sırt hafif kavisli; tepeden sonra dizler çekilip dönüş tamamlanır
  layout: G(
    pose([0, 0.92, 0.05, -0.12, 0, 0, -0.28, 0, 0, -0.6, 0, 0], [[0.1, 0.05, -0.08, 0, 0.12, 0]], [[0.46, 0.12, -0.02]], [[0.8, 0.1, -0.6]]),
    pose([0, 0.84, -0.04, 0.35, 0, 0, 0.5, 0, 0, -0.1, 0, 0], [[0.13, 0.4, 0.14, 0, -0.1, 0]], [[0.36, -0.1, 0.2]], [[0.6, -0.2, -0.8]])),
  // double backflip: duruş dönüş açısına bağlı akar (e: 0..1 = 0..720 derece)
  double: { track: [
    [0, SETS.back[1]],
    // uzun kalkış, baş geriye
    [0.08, pose([0, 0.92, 0.06, -0.15, 0, 0, -0.3, 0, 0, -0.65, 0, 0], [[0.11, 0.06, -0.03, 0, 0.02, 0]], [[0.24, 0.32, 0.12]], [[0.5, 0.4, -0.7]])],
    // ilk takla: gevşek toplanma
    [0.24, pose([0, 0.84, -0.05, 0.4, 0, 0, 0.6, 0, 0, -0.15, 0, 0], [[0.13, 0.38, 0.13, 0, -0.06, 0]], [[0.2, -0.28, 0.27]], [[0.5, 0, -0.9]])],
    [0.36, pose([0, 0.85, -0.04, 0.32, 0, 0, 0.48, 0, 0, -0.2, 0, 0], [[0.13, 0.38, 0.12, 0, -0.05, 0]], [[0.26, -0.16, 0.28]], [[0.55, 0, -0.85]])],
    // iki takla arası: göğüs açılır, kollar ve baş yeniden geriye atılır
    [0.49, pose([0, 0.9, 0.03, 0.0, 0, 0, 0.02, 0, 0, -0.5, 0, 0], [[0.12, 0.2, 0.06, 0, -0.04, 0]], [[0.3, 0.14, 0.2]], [[0.6, -0.15, -0.8]])],
    // ikinci takla: dizler göğse, eller kaval kemiğinde, sıkı ve hızlı
    [0.64, pose([0, 0.81, -0.08, 0.7, 0, 0, 0.98, 0, 0, 0.1, 0, 0], [[0.1, 0.52, 0.14, 0, -0.05, 0]], [[0.08, -0.4, 0.17]], [[0.5, 0.1, -0.9]])],
    // baş geriye uzanır, inişi arar
    [0.77, pose([0, 0.82, -0.06, 0.55, 0, 0, 0.78, 0, 0, -0.35, 0, 0], [[0.11, 0.47, 0.1, 0, 0, 0]], [[0.16, -0.32, 0.22]], [[0.5, 0, -0.9]])],
    // iniş görüldü: önce kalça sonra bacaklar açılır, kollar yana
    [0.9, pose([0, 0.88, 0.0, 0.14, 0, 0, 0.2, 0, 0, -0.35, 0, 0], [[0.14, 0.2, 0.0, 0, 0.04, 0]], [[0.4, 0.0, 0.16]], [[0.6, -0.2, -0.8]])],
    [1, OPEN],
  ] },
  tuckF: G(pose([0, 0.8, -0.12, 0.95, 0, 0, 1.45, 0, 0, 1.7, 0, 0], [[0.11, 0.5, 0.06, 0, 0.08, 0]], [[0.1, -0.4, 0.1]], [[0.5, 0.1, -0.9]])),
  // lincoln: yana çark; bacaklar açık ve uzun, kollar açık
  lincoln: G(pose([0, 0.88, -0.02, 0.2, 0.1, 0, 0.3, 0.25, -0.1, 0.1, 0.2, -0.3], [[0.3, 0.2, 0.06, 0.1, -0.1, 0], [0.2, 0.3, 0.06, 0.1, -0.1, 0]], [[0.44, 0.16, 0.02]], [[0.8, 0.1, -0.5]])),
};
// duruş izi: anahtarlar arasında hızı da sürekli eğri (her anahtarda duraklamaz)
function along(out, K, x) {
  let k = 0; while (k < K.length - 2 && x > K[k + 1][0]) k++;
  const [x0, a] = K[k], [x1, b] = K[k + 1], h = x1 - x0, u = clamp((x - x0) / h, 0, 1), u2 = u * u, u3 = u2 * u;
  const [xp, ap] = K[Math.max(0, k - 1)], [xn, bn] = K[Math.min(K.length - 1, k + 2)];
  for (let i = 0; i < P0.N; i++) {
    const ma = (b[i] - ap[i]) / (x1 - xp) * h, mb = (bn[i] - a[i]) / (xn - x0) * h;
    out[i] = (2 * u3 - 3 * u2 + 1) * a[i] + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b[i] + (u3 - u2) * mb;
  }
}
// rampada yüklenme: dizler derin, kollar geride; tam uçta patlar
const LOAD = pose([0, 0.6, -0.17, 0.75, 0, 0, 1.05, 0, 0, 0.1, 0, 0], [[0.17, 0, 0, 0, 0, 0]], [[0.2, -0.32, -0.12]], [[0.3, -0.3, -0.95]]);
// kaza: sd +1 sola düşer. Çarpma -> kalça üstü kayma -> elle itip kalkma
const CR_HIT = both(pose([0.06, 0.74, 0.02, 0.8, -0.25, 0.2, 1.2, -0.35, 0.35, 0.5, -0.1, 0.1], [[0.2, 0, -0.1, 0.12, 0, -0.2], [0.24, 0.1, -0.2, 0.3, 0.1, -0.3]], [[0.36, 0.1, 0.26], [0.34, 0.2, 0.2]], [[0.8, -0.2, -0.4], [0.7, 0.2, -0.6]]));
const CR_DOWN = both(pose([0.4, 0.2, -0.22, 0.3, -1.05, 0.25, 0.5, -0.8, 0.35, 0.25, -0.25, 0.1], [[0.0, 0.02, 0.2, -0.45, 0, -0.75], [0.3, 0.2, 0.26, 0.2, -0.2, -0.6]], [[0.3, -0.26, 0.12], [0.2, 0.36, 0.18]], [[0.6, 0.1, -0.8], [0.4, 0.5, -0.7]]));
const CR_SLIDE = both(pose([0.44, 0.17, -0.2, 0.15, -1.15, 0.35, 0.3, -0.85, 0.45, 0.15, -0.2, 0], [[-0.04, 0.03, 0.26, -0.5, -0.05, -0.8], [0.28, 0.12, 0.32, 0.25, -0.12, -0.7]], [[0.28, -0.3, 0.05], [0.3, 0.2, 0.28]], [[0.6, 0.1, -0.8], [0.6, 0.2, -0.7]]));
const CR_UP = both(pose([0.16, 0.42, -0.24, 0.75, -0.4, 0.1, 1.15, -0.3, 0.1, 0.25, -0.1, 0], [[0.16, 0, 0.06, -0.1, 0, -0.3], [0.22, 0, 0, 0.05, 0, -0.2]], [[0.2, -0.38, 0.1], [0.24, -0.1, 0.34]], [[0.5, -0.2, -0.8], [0.3, -0.5, -0.7]]));
// bitiş: yan durma (kar püskürterek), sevinç ve soluklanma
const STOP = both(pose([0.03, 0.68, -0.3, 0.3, -0.12, 0.95, 0.65, 0.0, 0.3, 0.1, 0, 0], [[0.05, 0, -0.17, 1.15, 0, -0.5], [0.05, 0, 0.17, -1.15, 0, -0.5]], [[0.3, -0.1, 0.24]], [[0.4, -0.6, -0.6]]));
const CHEER = pose([0, 0.895, 0.0, -0.08, 0, 0, -0.16, 0, 0, -0.3, 0, 0], [[0.18, 0, 0, 0.05, 0, 0]], [[0.16, 0.4, 0.08]], [[0.25, 0.9, -0.3]]);
const PUMP = both(pose([0, 0.82, -0.05, 0.12, 0, 0, 0.2, 0.05, 0.1, -0.1, 0, 0], [[0.18, 0, 0, 0.05, 0, 0]], [[0.12, -0.26, 0.26], [0.1, 0.38, 0.14]], [[0.2, -0.8, -0.5], [0.3, 0.8, -0.4]]));
const TIRED = pose([0, 0.76, -0.2, 0.65, 0, 0, 1.1, 0, 0, 0.55, 0, 0], [[0.2, 0, 0, 0.04, 0, 0]], [[0.04, -0.4, 0.12]], [[0.25, -0.5, -0.8]]);

// yumuşak geçiş: ikinci dereceden takip (hız da sürekli, robot gibi ani başlamaz)
const follow = () => ({ x: 0, v: 0 });
function chase(f, target, rate, dt) {
  // kritik sönümlü yayın kararlı çözümü
  const w = rate, e = Math.exp(-w * dt), d = f.x - target, t = (f.v + w * d) * dt;
  f.v = (f.v - w * t) * e; f.x = target + (d + t) * e;
  return f.x;
}
function spring(f, target, force, k, zeta, dt) {
  f.v += (k * (target - f.x) - 2 * Math.sqrt(k) * zeta * f.v + force) * dt;
  f.x += f.v * dt;
  return f.x;
}

export function createSkierAnim() {
  const P = new Float64Array(P0.N), tmp = new Float64Array(P0.N);
  const seed = Math.random() * 10;
  const w = {}; for (const k of ['ready', 'idle', 'egg', 'drift', 'air', 'reach', 'trick', 'spin', 'wob', 'skate', 'cheer', 'stop', 'plant', 'slip', 'tuck', 'load']) w[k] = follow();
  const lean = follow(), lag = follow(), comp = follow(), fore = follow(), arm = [follow(), follow()];
  const m = { init: false, px: 0, pz: 0, py: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0 };
  const st = { sph: 0, crT: 9, crDir: 1, wasCrash: false, airT: 0, vyAir: 0, finT: 0, plantSide: 1, plantImp: 0, lastTurn: 0, spin: 0, stopDir: 1, tk: null, tkP: 0, driftDir: 1, stopT: 9 };

  const hold = { w: 0, hand: 1, ski: 1, x: 0, z: 0 }; // tutulan kayak (rig eli kayağa kilitler)

  function step(s, dtIn, time, gy, airH) {
    const dt = clamp(dtIn, 1 / 240, 1 / 20);
    // --- gerçek ivme: konum değişiminden (yerel ve uzak oyuncular için aynı) ---
    if (!m.init || (s.x - m.px) ** 2 + (s.z - m.pz) ** 2 > 100) { m.init = true; m.px = s.x; m.pz = s.z; m.py = gy; m.vx = m.vy = m.vz = m.ax = m.ay = m.az = 0; m.fresh = true; }
    const vx = (s.x - m.px) / dt, vy = (gy - m.py) / dt, vz = (s.z - m.pz) / dt, f = Math.min(1, dt * 12);
    if (m.fresh) { m.fresh = false; } else {
      m.ax += ((vx - m.vx) / dt - m.ax) * f; m.ay += ((vy - m.vy) / dt - m.ay) * f; m.az += ((vz - m.vz) / dt - m.az) * f;
    }
    m.vx = vx; m.vy = vy; m.vz = vz; m.px = s.x; m.py = gy; m.pz = s.z;
    const sh = Math.sin(s.heading), ch = Math.cos(s.heading);
    const aLeft = clamp(m.ax * ch - m.az * sh, -120, 120), aFwd = clamp(m.ax * sh + m.az * ch, -80, 80);
    const speed = s.speed || 0;
    const tkI = s.tkI ?? s.trick ?? -1, inTrick = tkI >= 0;
    const flying = airH > 0.12;
    const aUp = flying ? 0 : clamp(m.ay, -150, 150);

    // --- zamanlayıcılar ---
    if (flying) { st.airT += dt; st.vyAir = vy; }
    else { if (st.airT > 0.12) comp.v += clamp(-st.vyAir, 0, 16) * 0.24; st.airT = 0; } // iniş: dizler darbeyi emer
    if (s.crash && !st.wasCrash) { st.crT = 0; st.crDir = (Math.abs(lean.x) > 0.08 ? -Math.sign(lean.x) : Math.random() < 0.5 ? 1 : -1); }
    st.wasCrash = !!s.crash;
    st.crT += dt;
    if (s.crash && st.crT > 0.55) st.crT = 0.55; // hâlâ kazadaysa yerde kaymayı sürdür
    const crashing = st.crT < CR_T[4];
    st.finT = s.fin ? st.finT + dt : 0;
    const spinRate = Math.abs(wrap((s.spin || 0) - st.spin)) / dt; st.spin = s.spin || 0;

    // --- ağırlıklar ---
    const ready = !!s.ready, still = speed < 0.5 && !ready && !s.fin;
    const fin = !!s.fin && !crashing;
    const wReady = ease(chase(w.ready, ready ? 1 : 0, ready ? 8 : 14, dt));
    const wIdle = ease(chase(w.idle, still ? 1 : 0, 6, dt));
    const wSkate = clamp(chase(w.skate, !ready && !still && !s.drift && !s.boost && !flying && !crashing && !fin && speed < 15 ? Math.min(1, 1.35 - speed / 15) : 0, 7, dt), 0, 1);
    // viraj yatışı: merkezkaç ivmenin denge açısı
    const leanT = clamp(Math.atan2(-aLeft, 58) + (s.drift || 0) * 0.22 + (flying ? 0 : (s.steer || 0) * 0.08 * Math.min(1, speed / 20)), -0.82, 0.82);
    const ln = spring(lean, flying ? leanT * 0.3 : leanT, 0, 70, 0.72, dt);
    const lg = chase(lag, ln, 9, dt); // üst gövde kalçayı hafif gecikmeyle izler
    const straight = 1 - clamp((Math.abs(ln) - 0.12) / 0.25, 0, 1);
    const egg = clamp(chase(w.egg, (s.boost && !flying) ? 1 : !s.drift && !crashing && !flying && !fin ? straight * clamp((speed - 30) / 18, 0, 1) * 0.72 : 0, 6, dt), 0, 1);
    const wDrift = clamp(chase(w.drift, s.drift && !flying ? 1 : 0, 9, dt), 0, 1);
    if (s.drift) st.driftDir = Math.sign(s.drift);
    const wAir = clamp(chase(w.air, flying ? 1 : 0, flying ? 15 : 20, dt), 0, 1);
    const landing = flying && vy < -1 && airH < Math.max(0.5, -vy * 0.16) ? 1 : 0;
    const wReach = clamp(chase(w.reach, landing, 18, dt), 0, 1);
    const wTrick = clamp(chase(w.trick, inTrick ? 1 : 0, inTrick ? 30 : 16, dt), 0, 1);
    const wLoad = clamp(chase(w.load, s.ramp && !flying && !crashing ? 1 : 0, s.ramp ? 16 : 30, dt), 0, 1);
    const wSpin = clamp(chase(w.spin, spinRate > 1 && !inTrick && !crashing ? 1 : 0, 10, dt), 0, 1);
    const wWob = clamp(chase(w.wob, s.wobble && !crashing && !flying ? 1 : 0, 9, dt), 0, 1);

    // --- sürüş duruşu ---
    const tuck = clamp(chase(w.tuck, s.drift ? 0.75 : Math.min(0.75, 0.2 + speed / 85), 7, dt), 0, 1);
    const al = Math.abs(ln), hipH = lerp(0.83, 0.71, tuck) - al * 0.07;
    P[I.hx] = -Math.sin(ln) * hipH * 0.92; P[I.hy] = Math.cos(ln) * hipH; P[I.hz] = -lerp(0.1, 0.19, tuck);
    P[I.cp] = lerp(0.52, 0.82, tuck); P[I.hp] = P[I.cp] * 0.55;
    P[I.hr] = ln * 0.6; P[I.cr] = lg * 0.32; P[I.dr] = lg * 0.12; // açılanma: kalça içeride, omuzlar kara paralel
    P[I.hw] = lg * 0.1; P[I.cw] = lg * 0.3; P[I.dw] = -lg * 0.35; // göğüs vadiye, baş virajın içine
    P[I.dp] = 0.1;
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, inside = Math.max(0, -side * ln), outside = Math.max(0, side * ln);
      P[F(i, 0)] = 0.155 + al * 0.06; P[F(i, 1)] = 0; P[F(i, 2)] = inside * 0.17 - outside * 0.05; // iç kayak bir adım önde
      P[F(i, 3)] = 0; P[F(i, 4)] = 0; P[F(i, 5)] = ln * 1.05;
      P[H(i, 0)] = 0.17 + outside * 0.16; P[H(i, 1)] = -0.2 + outside * 0.1 - inside * 0.04; P[H(i, 2)] = 0.31 - outside * 0.05;
      P[L(i, 0)] = 0.28; P[L(i, 1)] = -0.6; P[L(i, 2)] = -0.78;
    }
    // viraj başında baton dikişi: iç el öne uzanır, uç kara değer ve geride kalır
    const turn = al > 0.2 ? Math.sign(ln) : 0;
    if (turn && turn !== st.lastTurn && !s.drift && !s.boost && !flying && speed > 10 && egg < 0.5) { st.plantImp = 1; st.plantSide = turn; }
    if (turn) st.lastTurn = turn;
    st.plantImp *= Math.exp(-dt * 4.5);
    const pl = clamp(chase(w.plant, Math.min(1, st.plantImp * 1.5), 20, dt), 0, 1);
    if (pl > 0.01) {
      const i = st.plantSide > 0 ? 1 : 0;
      P[H(i, 2)] += 0.07 * pl; P[H(i, 1)] += 0.06 * pl;
      P[L(i, 0)] = lerp(P[L(i, 0)], 0.12, pl); P[L(i, 1)] = lerp(P[L(i, 1)], -0.95, pl); P[L(i, 2)] = lerp(P[L(i, 2)], 0.45, pl);
    }

    // --- paten adımı: bir kayak kayarken öbürü yana iter; batonlar her adımda birlikte ---
    st.sph += dt * Math.PI * 2 * (0.95 + speed / 45);
    if (wSkate > 0.01) {
      const q = tmp; q.set(P);
      const sn = Math.sin(st.sph), dbl = Math.sin(st.sph * 2 - 0.5); // dbl: +1 eller önde, -1 itiş sonu
      const hand = (1 + dbl) / 2;
      q[I.hx] = -sn * 0.13; q[I.hy] = 0.79 + 0.045 * dbl; q[I.hz] = -0.1;
      q[I.cp] = 0.86 - 0.32 * hand; q[I.hp] = q[I.cp] * 0.6;
      q[I.hr] = -sn * 0.1; q[I.cr] = sn * 0.07; q[I.dr] = 0;
      q[I.hw] = sn * 0.14; q[I.cw] = -sn * 0.1; q[I.dw] = -sn * 0.06; q[I.dp] = 0.08;
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1, a = side * sn;                       // a > 0: bu bacak itiyor
        const push = Math.max(0, a), rec = Math.max(0, side * Math.cos(st.sph) * -1) * push; // itişten sonra kayak kalkıp toplanır
        q[F(i, 0)] = 0.2 + push * 0.32; q[F(i, 1)] = rec * 0.16; q[F(i, 2)] = 0.05 - push * 0.22;
        q[F(i, 3)] = 0.13 + push * 0.19; // kuyruklar çaprazlanmasın
        q[F(i, 4)] = rec * 0.12; q[F(i, 5)] = side * push * 0.38;
        q[H(i, 0)] = 0.13; q[H(i, 1)] = lerp(-0.34, -0.08, hand); q[H(i, 2)] = lerp(-0.2, 0.37, hand);
        q[L(i, 0)] = 0.12; q[L(i, 1)] = -0.8; q[L(i, 2)] = lerp(-0.95, -0.12, hand);
      }
      mix(P, q, wSkate);
    }
    mix(P, IDLE, wIdle);
    if (wIdle > 0.01) { // bekleme: nefes, ağırlık değiştirme, etrafa bakış
      const br = Math.sin(time * 1.9 + seed), sw = Math.sin(time * 0.55 + seed * 2);
      P[I.hx] += sw * 0.035 * wIdle; P[I.hr] += sw * 0.045 * wIdle; P[I.cr] -= sw * 0.03 * wIdle;
      P[I.cp] -= br * 0.018 * wIdle; P[I.hy] += br * 0.003 * wIdle;
      P[I.dw] += (Math.sin(time * 0.43 + seed) * 0.6 + Math.sin(time * 0.97) * 0.2) * 0.4 * wIdle;
      for (let i = 0; i < 2; i++) P[H(i, 1)] += br * 0.006 * wIdle;
    }
    if (wReady > 0.01) { // start: batonlar önde dikili, ağırlık ileri geri; son saniyede çömelip yüklenir
      const q = tmp; q.set(READY);
      const load = ease(1 - clamp(s.readyT ?? 2, 0, 1)), rk = Math.sin(time * 3.4 + seed) * (1 - load);
      q[I.hz] += rk * 0.035 - load * 0.06; q[I.hy] -= load * 0.09 + Math.abs(rk) * 0.008; q[I.cp] += rk * 0.05 + load * 0.2; q[I.hp] += load * 0.12;
      q[F(0, 2)] += rk * 0.05; q[F(1, 2)] -= rk * 0.05; // kayaklar yerinde ileri geri kayar
      q[I.dw] = Math.sin(time * 0.8 + seed) * 0.12 * (1 - load);
      for (let i = 0; i < 2; i++) { q[H(i, 2)] += load * 0.05; q[H(i, 1)] += load * 0.05; }
      mix(P, q, wReady);
    }

    // --- drift: kalça içeride ve alçak, göğüs gidiş yönüne bakar, iç el kara yakın, dış kol dengede ---
    const slip = clamp(chase(w.slip, s.drift ? clamp(wrap((s.vdir ?? s.heading) - s.heading), -0.9, 0.9) : 0, 9, dt), -0.9, 0.9);
    if (wDrift > 0.01) {
      const d = st.driftDir, iIn = d > 0 ? 1 : 0, iOut = 1 - iIn, k = wDrift;
      P[I.hy] -= 0.05 * k; P[I.hx] -= d * 0.06 * k;
      P[I.cw] += (slip * 0.75 + d * 0.12) * k; P[I.hw] += slip * 0.3 * k; P[I.dw] += (slip * 0.9 + d * 0.15) * k;
      P[I.cr] += d * 0.12 * k; P[I.cp] += 0.06 * k;
      P[F(iOut, 0)] += 0.07 * k; P[F(iIn, 2)] += 0.05 * k;
      P[F(0, 5)] += d * 0.16 * k; P[F(1, 5)] += d * 0.16 * k;
      P[H(iIn, 0)] = lerp(P[H(iIn, 0)], 0.26, k); P[H(iIn, 1)] = lerp(P[H(iIn, 1)], -0.33, k); P[H(iIn, 2)] = lerp(P[H(iIn, 2)], 0.14, k);
      P[H(iOut, 0)] = lerp(P[H(iOut, 0)], 0.36, k); P[H(iOut, 1)] = lerp(P[H(iOut, 1)], 0.02, k); P[H(iOut, 2)] = lerp(P[H(iOut, 2)], 0.2, k);
      P[L(iIn, 0)] = lerp(P[L(iIn, 0)], 0.5, k); P[L(iOut, 0)] = lerp(P[L(iOut, 0)], 0.6, k); P[L(iOut, 1)] = lerp(P[L(iOut, 1)], -0.35, k);
    }

    // --- yumurta duruşu: yatıştan gelen kalça ve kenar açısı korunur ---
    if (egg > 0.01) {
      const q = tmp; q.set(EGG);
      q[I.hx] = P[I.hx] * 0.8; q[I.hr] = P[I.hr]; q[I.cr] = P[I.cr]; q[F(0, 5)] = P[F(0, 5)]; q[F(1, 5)] = P[F(1, 5)];
      q[I.dw] = P[I.dw];
      mix(P, q, egg);
    }

    // --- hava ---
    if (wAir > 0.01) {
      const pop = 1 - ease(st.airT / 0.16);              // kalkışta uzanma
      const q = tmp; q.set(AIR);
      mix(q, POP, flying ? pop : 0); mix(q, REACH, wReach);
      const fl = Math.sin(time * 7 + seed) * 0.03;       // kollar havada küçük denge düzeltmeleri yapar
      q[H(0, 1)] += fl; q[H(1, 1)] -= fl; q[I.cr] += lg * 0.4;
      const small = clamp((st.airT - 0.1) / 0.2, 0.35, 1);
      mix(P, q, wAir * (flying ? small : 1));
    }
    if (wLoad > 0.01) { const q = tmp; q.set(LOAD); q[I.hx] = P[I.hx]; q[I.hr] = P[I.hr]; mix(P, q, wLoad); }
    // --- akrobasi: evreler hareketin ilerlemesine (p) bağlı ---
    if (inTrick) { st.tk = TRICKS[tkI]; st.tkP = s.tkP ?? s.trickP ?? 0; st.tkD = (s.tkD ?? s.trickDir) < 0 ? -1 : 1; }
    hold.w = 0;
    if (wTrick > 0.01 && st.tk) {
      const t = st.tk, d = st.tkD, p = st.tkP, A = ACT[t.grab], q = tmp, spins = t.yaw || t.twist;
      const back = t.pitch < 0 || t.flip < 0, front = t.pitch > 0 || t.flip > 0;
      const set = SETS[t.cork || (back && spins) ? 'cork' : back ? 'back' : front ? 'front' : t.yaw ? 'spin' : 'pop'][d];
      const body = step01(p, 0.08, 0.28) * (1 - step01(p, 0.74, 0.94));
      if (A.track) along(q, A.track, spinProgress(p, t));
      else {
        q.set(set);
        mix(q, spins ? OPEN_SPIN[d] : OPEN, step01(p, 0.3, 0.6));
        mix(q, A.a[d], body);
        if (A.b) mix(q, A.b[d], body * step01(p, 0.34, 0.56) * (1 - step01(p, 0.7, 0.82)));
      }
      // dönüşte boştaki kol ve omuzlar küçük düzeltmeler yapar
      const wv = Math.sin(time * 8 + seed) * 0.03; q[H(d > 0 ? 0 : 1, 1)] += wv; q[I.cr] += wv * 0.6;
      mix(P, q, wTrick);
      if (A.hold) {
        const g = A.hold;
        hold.w = step01(p, 0.14, 0.28) * (1 - step01(p, 0.7, 0.82)) * wTrick;
        hold.hand = d > 0 ? g.hand : 1 - g.hand; hold.ski = d > 0 ? g.ski : 1 - g.ski; hold.x = g.x * d; hold.z = g.z;
      }
    }

    // --- isabet, sendeleme ---
    if (wSpin > 0.01) {
      mix(P, SPIN, wSpin);
      P[I.cr] += Math.sin(time * 9) * 0.12 * wSpin; P[H(0, 1)] += Math.sin(time * 11) * 0.12 * wSpin; P[H(1, 1)] += Math.cos(time * 10) * 0.12 * wSpin;
    }
    if (wWob > 0.01) { // denge kaybı: kollar değirmen gibi döner, bir ayak kardan kesilir
      const k = wWob, a = time * 11 + seed, sw = Math.sin(time * 6.5 + seed);
      P[I.hx] += sw * 0.06 * k; P[I.cr] -= sw * 0.22 * k; P[I.cp] -= (0.18 + Math.cos(time * 6.5) * 0.14) * k; P[I.dr] += sw * 0.08 * k;
      for (let i = 0; i < 2; i++) {
        const b = a + i * 2.4;
        P[H(i, 0)] = lerp(P[H(i, 0)], 0.36, k); P[H(i, 1)] = lerp(P[H(i, 1)], 0.05 + Math.sin(b) * 0.2, k); P[H(i, 2)] = lerp(P[H(i, 2)], 0.08 + Math.cos(b) * 0.18, k);
        P[L(i, 0)] = lerp(P[L(i, 0)], 0.7, k); P[L(i, 1)] = lerp(P[L(i, 1)], -0.3, k);
        const lift = Math.max(0, (i ? -1 : 1) * sw);
        P[F(i, 1)] += lift * 0.09 * k; P[F(i, 0)] += lift * 0.08 * k; P[F(i, 4)] -= lift * 0.12 * k;
      }
    }

    // --- bitiş ---
    if (s.fin || w.cheer.x > 0.01 || w.stop.x > 0.01) {
      const won = (s.place ?? 0) >= 0 && (s.place ?? 0) < 3;
      if (st.finT > 0 && st.stopT > 5 && st.finT > 0.6 && speed < 9 && speed > 2) { st.stopT = 0; st.stopDir = lean.x > 0 ? -1 : 1; }
      if (!s.fin) st.stopT = 9; else st.stopT += dt;
      const wStop = clamp(chase(w.stop, st.stopT < 0.9 && !flying ? 1 : 0, 8, dt), 0, 1);
      const wCheer = clamp(chase(w.cheer, fin && (s.place ?? 0) >= 0 && st.stopT > 0.9 && !flying && st.finT > 0.15 ? 1 : 0, 6, dt), 0, 1);
      if (wCheer > 0.01) {
        const q = tmp, t = st.finT;
        if (won) {
          // önce iki kol havada, sonra yumruk sallayarak sevinç; ikisi arasında gider gelir
          q.set(CHEER);
          const fist = ease((Math.sin(t * 1.5 - 1.2) + 0.25) * 2), side = Math.sin(t * 0.75 - 0.6) > 0 ? 1 : -1;
          mix(q, PUMP[side], fist);
          const b = Math.max(0, Math.sin(t * 7.5)), i = side > 0 ? 1 : 0;
          q[I.hy] -= (1 - b) * 0.05; q[I.hz] -= (1 - b) * 0.03; q[I.cp] += (1 - b) * 0.06; // dizlerde yaylanma
          q[H(i, 1)] -= (1 - b) * 0.22 * fist; q[H(i, 2)] += (1 - b) * 0.08 * fist;
          for (let j = 0; j < 2; j++) { q[H(j, 0)] += Math.sin(t * 7.5 + j) * 0.05 * (1 - fist); q[L(j, 0)] += Math.sin(t * 7.5 + j * 2) * 0.15; }
          q[I.dw] = Math.sin(t * 1.1) * 0.4; q[I.cw] += Math.sin(t * 1.1) * 0.15;
        } else {
          // soluklanma: eller dizlerde, derin nefes; arada başını kaldırır
          q.set(TIRED);
          const br = Math.sin(t * 4.2), up = ease(Math.sin(t * 0.8 - 1.4) * 2);
          q[I.cp] -= br * 0.05 + up * 0.25; q[I.hy] += br * 0.008 + up * 0.03; q[I.dp] -= up * 0.45; q[I.dw] = up * 0.3;
        }
        mix(P, q, wCheer);
      }
      mix(P, STOP[st.stopDir], wStop);
    }

    // --- kaza ---
    if (crashing) {
      const t = st.crT, d = st.crDir, q = tmp;
      let k = 0; while (k < 3 && t >= CR_T[k + 1]) k++;
      const keys = [CR_HIT[d], CR_DOWN[d], CR_SLIDE[d], CR_UP[d]];
      // k: 0 çarpma, 1 düşüş, 2 kayma, 3 kalkış; son bölümde sürüş duruşuna döner
      const u = ease((t - CR_T[k]) / (CR_T[k + 1] - CR_T[k]));
      if (k === 0) mix(P, keys[0], u);
      else if (k < 3) { q.set(keys[k - 1]); mix(q, keys[k], u); P.set(q); }
      else { q.set(keys[2]); mix(q, keys[3], ease(u * 2)); mix(q, P, ease(u * 2 - 1)); P.set(q); }
      const j = k >= 1 && k < 3 ? 1 : 0; // kayarken gövde kar tümseklerinde sarsılır
      P[I.hy] += Math.abs(Math.sin(time * 27)) * 0.012 * j; P[I.cr] += Math.sin(time * 23) * 0.03 * j;
    }

    // --- ikincil hareket: tümsek ve iniş emme, fren/hızlanma salınımı, kar titreşimi, kol ataleti ---
    const gnd = 1 - wAir, calm = crashing ? 0.3 : 1;
    const chat = (Math.sin(time * 23 + seed) * 0.6 + Math.sin(time * 37 + seed * 3) * 0.4) * speed * 0.004 * (s.drift ? 2.2 : 1) * gnd;
    const cx = clamp(spring(comp, 0, aUp * 0.075 + chat, 120, 0.5, dt), -0.06, 0.3);
    const fx = clamp(spring(fore, 0, -aFwd * 0.05, 45, 0.6, dt), -0.22, 0.28);
    P[I.hy] -= cx * calm; P[I.hz] -= cx * 0.35 * calm; P[I.cp] += (cx * 0.9 + fx) * calm; P[I.hp] += (cx * 0.5 + fx * 0.4) * calm;
    for (let i = 0; i < 2; i++) {
      const a = clamp(spring(arm[i], 0, -aUp * 0.05 + (i ? -1 : 1) * aLeft * 0.02, 50, 0.45, dt), -0.09, 0.12);
      P[H(i, 1)] += (a - cx * 0.35) * calm; P[H(i, 0)] += Math.max(0, a) * 0.6 * calm;
    }
    out.stop = w.stop.x; out.slide = crashing && st.crT > 0.2 && st.crT < 0.8 ? 1 : 0;
    return P;
  }
  // dışarıya: yan durma ve yerde kayma (kar püskürmesi için)
  const out = { step, stop: 0, slide: 0, hold };
  return out;
}
const CR_T = [0, 0.1, 0.28, 0.62, 1.2];

// ---------------- iskelet ----------------
export function createRig(group, model, B) {
  const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0);
  // dinlenme pozu, karakter uzayında (group kökü birim dönüşümdeyken okunur)
  group.updateMatrixWorld(true);
  const gInv = new THREE.Matrix4().copy(group.matrixWorld).invert(), M = new THREE.Matrix4(), sc = V();
  const R = {};
  for (const k in B) {
    M.multiplyMatrices(gInv, B[k].matrixWorld);
    const r = { p: V(), q: Qn(), d: Qn(), wp: V(), b: B[k] };
    M.decompose(r.p, r.q, sc); R[k] = r;
  }
  const hipsParentInv = new THREE.Matrix4().multiplyMatrices(gInv, B.Hips.parent.matrixWorld).invert();
  const hipsParentQ = Qn(); new THREE.Matrix4().copy(hipsParentInv).invert().decompose(V(), hipsParentQ, sc);
  const side = ['Left', 'Right'];
  const hipHalf = Math.abs(R.LeftUpLeg.p.x), hipDrop = R.LeftUpLeg.p.y - R.Hips.p.y, hipZ = R.LeftUpLeg.p.z - R.Hips.p.z;
  const ankleH = R.LeftFoot.p.y - 0.02;
  // uzuv: üst ve alt kemiğin boyu, dinlenme yönleri
  const limb = (a, b, c, hinge) => {
    const u = V().subVectors(R[b].p, R[a].p), l = V().subVectors(R[c].p, R[b].p);
    return { a, b, c, la: u.length(), lb: l.length(), bu: basisInv(u.normalize(), hinge), bl: basisInv(l.normalize(), hinge) };
  };
  const bm = new THREE.Matrix4(), b1 = V(), b2 = V(), b3 = V();
  function basis(dir, hinge, out) {
    b1.copy(dir); b2.copy(hinge).addScaledVector(b1, -hinge.dot(b1)).normalize(); b3.crossVectors(b1, b2);
    return out.setFromRotationMatrix(bm.makeBasis(b1, b2, b3));
  }
  function basisInv(dir, hinge) { return basis(dir, hinge, Qn()).invert(); }
  const legs = side.map((s) => limb(s + 'UpLeg', s + 'Leg', s + 'Foot', X));
  const arms = side.map((s) => limb(s + 'Arm', s + 'ForeArm', s + 'Hand', X.clone().negate()));
  // ayak: dinlenmede burnu biraz dışa bakar, kayakla aynı yöne çevir
  const footFix = side.map((s) => { const t = R[s + 'ToeBase']; if (!t) return Qn(); const d = V().subVectors(t.p, R[s + 'Foot'].p); return Qn().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(d.x, d.z)); });

  const e = new THREE.Euler(), qh = Qn(), qc = Qn(), qd = Qn(), qt = Qn(), qf = Qn();
  const t1 = V(), t2 = V(), t3 = V(), pole = V(), dir = V(), hinge = V(), knee = V();
  const rot = (out, p, r, w) => out.setFromEuler(e.set(p, w, r, 'YZX'));
  // çocuğun konumu: ebeveynin dönüşüyle taşınan dinlenme uzaklığı
  const carry = (child, par) => R[child].wp.subVectors(R[child].p, R[par].p).applyQuaternion(R[par].d).add(R[par].wp);
  // kemiğin yerel dönüşü = ebeveynin karakter uzayındaki dönüşünün tersi × kendi dönüşü
  const write = (k, par) => { const r = R[k], pr = R[par]; r.b.quaternion.copy(qt.copy(pr.d).multiply(pr.q).invert()).multiply(qf.copy(r.d).multiply(r.q)); };

  function ik(l, root, target, minD) {
    dir.subVectors(target, root);
    const D = clamp(dir.length(), minD, (l.la + l.lb) * 0.995); dir.normalize();
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const x = (l.la * l.la - l.lb * l.lb + D * D) / (2 * D), y = Math.sqrt(Math.max(0, l.la * l.la - x * x));
    hinge.crossVectors(pole, dir).normalize();
    knee.copy(root).addScaledVector(dir, x).addScaledVector(pole, y);
    t3.copy(root).addScaledVector(dir, D);                       // erişilen uç
    basis(t1.subVectors(knee, root).normalize(), hinge, R[l.a].d).multiply(l.bu);
    basis(t2.subVectors(t3, knee).normalize(), hinge, R[l.b].d).multiply(l.bl);
    R[l.a].wp.copy(root); R[l.b].wp.copy(knee); R[l.c].wp.copy(t3);
  }

  // held: el kayağa ne kadar yakın (test için)
  const out = { gap: 0, ski: [0, 1].map(() => ({ p: V(), q: Qn() })), grip: [V(), V()], ground: true };
  const ankle = [V(), V()], hipJ = V(), legMax = (legs[0].la + legs[0].lb) * 0.985;
  const grabK = V(), grabS = V();
  const skiPoint = (g, o) => o.set(g.x, 0.02, g.z).applyQuaternion(out.ski[g.ski].q).add(out.ski[g.ski].p);
  out.solve = (P, ground, hold) => {
    out.ground = ground;
    rot(qh, P[I.hp], P[I.hr], P[I.hw]); rot(qc, P[I.cp], P[I.cr], P[I.cw]); rot(qd, P[I.dp], P[I.dr], P[I.dw]);
    // kayak ve ayak bileği; kenara yatan kayak kenarının üstünde döner (kara gömülmez)
    for (let i = 0; i < 2; i++) {
      const sd = i ? -1 : 1, s = out.ski[i];
      rot(s.q, P[F(i, 4)], P[F(i, 5)], sd * P[F(i, 3)]);
      s.p.set(sd * P[F(i, 0)], P[F(i, 1)] + Math.abs(Math.sin(P[F(i, 5)])) * 0.045, P[F(i, 2)] + 0.05);
      ankle[i].set(0, ankleH, -0.05).applyQuaternion(s.q).add(s.p);
    }
    const h = R.Hips; h.d.copy(qh);
    // omurga dönüşleri: kalçadan göğse dönüş üç omura yayılır
    R.Spine.d.slerpQuaternions(qh, qc, 0.35); R.Spine1.d.slerpQuaternions(qh, qc, 0.7); R.Spine2.d.copy(qc);
    R.Neck.d.slerpQuaternions(qc, qd, 0.45); R.Head.d.copy(qd);
    const trunk = () => {
      h.wp.copy(t2.set(0, -hipDrop, -hipZ).applyQuaternion(qh).add(t1));
      carry('Spine', 'Hips'); carry('Spine1', 'Spine'); carry('Spine2', 'Spine1');
      for (const s of side) { const k = s + 'Shoulder'; R[k].d.copy(qc); carry(k, 'Spine2'); carry(s + 'Arm', k); }
    };
    t1.set(P[I.hx], P[I.hy], P[I.hz]);
    const held = hold && hold.w > 0.01 && !ground;
    if (held) {
      // kayak tutuluyor: el yetişmiyorsa kayaklar ele doğru çekilir (dizler daha çok toplanır)
      trunk();
      grabS.copy(R[arms[hold.hand].a].wp); skiPoint(hold, grabK).sub(grabS);
      const D = grabK.length(), reach = (arms[0].la + arms[0].lb) * 0.97 + 0.06;
      if (D > reach) for (let i = 0; i < 2; i++) { const k = -(D - reach) / D * hold.w * (i === hold.ski ? 1 : 0.8); out.ski[i].p.addScaledVector(grabK, k); ankle[i].addScaledVector(grabK, k); }
    }
    // kalça: bacak yetişmiyorsa kalça ayağa yaklaşır (kayak yerinden oynamaz)
    for (let n = 0; n < 3; n++) for (let i = 0; i < 2; i++) {
      hipJ.set((i ? -1 : 1) * hipHalf, 0, 0).applyQuaternion(qh).add(t1);
      t2.subVectors(hipJ, ankle[i]); const D = t2.length();
      if (D > legMax) t1.addScaledVector(t2, (legMax - D) / D);
    }
    trunk();
    h.b.position.copy(t2.copy(h.wp).applyMatrix4(hipsParentInv));
    h.b.quaternion.copy(hipsParentQ).invert().multiply(qf.copy(h.d).multiply(h.q));
    write('Spine', 'Hips'); write('Spine1', 'Spine'); write('Spine2', 'Spine1'); write('Neck', 'Spine2'); write('Head', 'Neck');
    for (let i = 0; i < 2; i++) {
      const s = side[i], sd = i ? -1 : 1, l = legs[i];
      carry(l.a, 'Hips');
      // diz, kayağın baktığı yöne ve viraj içine açılır
      pole.set(0, 0.25, 1).applyQuaternion(out.ski[i].q); pole.x += sd * 0.06;
      ik(l, t1.copy(R[l.a].wp), ankle[i], 0.27);
      write(l.a, 'Hips'); write(l.b, l.a);
      R[l.c].d.copy(out.ski[i].q).multiply(footFix[i]); write(l.c, l.b);
      // havada bacak tam toplanamıyorsa kayak ayakla birlikte kalır
      if (!ground) out.ski[i].p.add(t2.subVectors(R[l.c].wp, ankle[i]));
    }
    for (let i = 0; i < 2; i++) {
      const s = side[i], sd = i ? -1 : 1, a = arms[i], sk = s + 'Shoulder';
      write(sk, 'Spine2');
      rot(qt, 0, P[I.cr], P[I.cw]);
      t2.set(sd * P[H(i, 0)], P[H(i, 1)], P[H(i, 2)]).applyQuaternion(qt);
      const up = clamp(P[H(i, 1)] * 2.2, 0, 1); // kol yukarıdayken dirsek yana döner
      pole.set(sd * lerp(0.55, 1, up), lerp(-0.75, -0.15, up), lerp(-0.45, -0.1, up)).applyQuaternion(qt);
      t2.add(R[a.a].wp); if (ground) t2.y = Math.max(0.07, t2.y);
      if (held && hold.hand === i) {
        skiPoint(hold, grabK); t3.subVectors(grabK, R[a.a].wp).normalize(); grabK.addScaledVector(t3, -0.06); // avuç payı
        t2.lerp(grabK, hold.w);
      }
      const gx = t2.x, gy = t2.y, gz = t2.z;
      ik(a, t1.copy(R[a.a].wp), grabS.copy(t2), 0.16);
      if (held && hold.hand === i) out.gap = Math.hypot(R[a.c].wp.x - gx, R[a.c].wp.y - gy, R[a.c].wp.z - gz);
      write(a.a, sk); write(a.b, a.a);
      R[a.c].d.copy(R[a.b].d); write(a.c, a.b);
      out.grip[i].subVectors(R[a.c].wp, R[a.b].wp).normalize().multiplyScalar(0.07).add(R[a.c].wp);
    }
  };
  return out;
}
