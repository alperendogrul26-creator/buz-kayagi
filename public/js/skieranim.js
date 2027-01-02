// Kayakçı hareketleri. İki parça:
//  - createSkierAnim: oyunun durumundan (hız, viraj, drift, hava, kaza, bitiş...) tam vücut duruşu üretir
//  - createRig: duruşu iskelete uygular; ayaklar kayağa kilitli, diz ve dirsekler ters kinematikle çözülür
// Uzay: +Z ileri, +Y yukarı, +X kayakçının solu; metre ve radyan. Yatış (+) sağa.
import * as THREE from 'three';
import { TRICKS, step01, spinProgress } from './tricks.js';

// Duruş vektörünün düzeni
const NAMES = ['hx', 'hy', 'hz', 'hp', 'hr', 'hw', 'cp', 'cr', 'cw', 'dp', 'dr', 'dw'];
// h: kalça konumu ve dönüşü, c: göğüs, d: baş (p öne eğim, r yana yatış, w dönüş; hepsi mutlak)
export const P0 = { foot: 12, hand: 24, pole: 30, sho: 36, N: 38 };
const I = Object.fromEntries(NAMES.map((n, i) => [n, i]));
// ayak: x (dışa), y (yerden), z, dönüş (dışa), burun eğimi, kenar yatışı (+ sağa)
const F = (i, k) => P0.foot + i * 6 + k;
// el: omuza göre x (dışa), y, z — göğsün yatış ve dönüşüyle döner, öne eğimiyle dönmez
const H = (i, k) => P0.hand + i * 3 + k;
const L = (i, k) => P0.pole + i * 3 + k;
// omuz (köprücük kemiği): + kalkık, - düşük
const SH = (i) => P0.sho + i;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// kısa yazım: body [hx,hy,hz, hp,hr,hw, cp,cr,cw, dp,dr,dw]; feet/hands/poles/omuz sol ve sağ
function pose(body, feet, hands, poles, sho = [0]) {
  const p = new Float64Array(P0.N);
  p.set(body, 0); p.set(feet[0], F(0, 0)); p.set(feet[1] || feet[0], F(1, 0));
  p.set(hands[0], H(0, 0)); p.set(hands[1] || hands[0], H(1, 0));
  p.set(poles[0], L(0, 0)); p.set(poles[1] || poles[0], L(1, 0));
  p[SH(0)] = sho[0]; p[SH(1)] = sho[1] ?? sho[0];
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
    q[SH(i)] = p[SH(1 - i)];
  }
  return q;
}
const both = (p) => ({ 1: p, '-1': mirror(p) });
const sides = (K) => ({ 1: K, '-1': K.map(([t, p]) => [t, mirror(p)]) }); // duruş izinin iki yönü

// ---- sabit duruşlar ----
// bekleme: ağırlık bir bacakta, batonlar yanda dikili, omuzlar rahat
const IDLE = pose([0.03, 0.875, -0.02, 0.04, 0.05, 0.06, 0.1, -0.03, 0, 0.04, 0, 0], [[0.13, 0, -0.02, 0.05, 0, 0], [0.17, 0, 0.08, 0.12, 0, 0]], [[0.13, -0.27, 0.23]], [[0.14, -1, 0.06]], [-0.04]);
// start kapısı: rahat bekleyiş -> kalçadan öne katlanıp batonlara yaslanma -> geriye yüklenme
const GATE_REST = pose([0, 0.86, -0.05, 0.14, 0, 0, 0.26, 0, 0, 0.12, 0, 0], [[0.12, 0, 0.03, 0.02, 0, 0], [0.12, 0, -0.03, 0.02, 0, 0]], [[0.12, -0.22, 0.3]], [[0.08, -1, 0.16]]);
const GATE_SET = pose([0, 0.76, -0.14, 0.6, 0, 0, 0.92, 0, 0, 0.12, 0, 0], [[0.11, 0, 0.05, 0.02, 0, 0], [0.11, 0, -0.05, 0.02, 0, 0]], [[0.1, -0.12, 0.38]], [[0.06, -1, 0.34]], [0.08]);
const GATE_LOAD = pose([0, 0.63, -0.29, 0.85, 0, 0, 1.12, 0, 0, 0.1, 0, 0], [[0.11, 0, 0.05, 0.02, 0, 0], [0.11, 0, -0.05, 0.02, 0, 0]], [[0.09, 0.02, 0.42]], [[0.06, -0.9, 0.42]], [0.18]);
// yumurta: yüksek (arazi ve hafif viraj) ve alçak (tam hız). Sırt kara paralel, eller yüzün önünde, dirsekler dizlerin önünde
const TUCK_HI = pose([0, 0.67, -0.26, 1.16, 0, 0, 1.4, 0, 0, 0.24, 0, 0], [[0.15, 0, 0, 0, 0, 0]], [[-0.05, -0.1, 0.38]], [[0.31, -0.07, -1]], [0.05]);
const TUCK_LO = pose([0, 0.52, -0.29, 1.3, 0, 0, 1.55, 0, 0, 0.3, 0, 0], [[0.18, 0, 0, 0, 0, 0]], [[-0.06, -0.06, 0.4]], [[0.32, -0.02, -1]], [0.05]);
// havada: bacaklar altta toplu, kollar alçak ve önde; inişe yakın bacaklar uzar
const AIR = pose([0, 0.8, -0.14, 0.65, 0, 0, 1.02, 0, 0, 0.18, 0, 0], [[0.14, 0.36, 0.05, 0, 0.03, 0]], [[0.3, -0.16, 0.24]], [[0.3, -0.25, -0.9]]);
const REACH = pose([0, 0.86, -0.07, 0.32, 0, 0, 0.62, 0, 0, 0.3, 0, 0], [[0.17, 0.04, 0.05, 0, 0.02, 0]], [[0.33, -0.08, 0.24]], [[0.4, -0.4, -0.85]]);
const POP = pose([0, 0.92, 0.0, 0.1, 0, 0, 0.3, 0, 0, 0.05, 0, 0], [[0.15, 0, 0, 0, 0, 0]], [[0.2, 0.14, 0.34]], [[0.2, -0.7, -0.6]]);
const HOP = pose([0, 0.92, -0.01, 0.2, 0, 0, 0.45, 0, 0, 0.1, 0, 0], [[0.15, 0, 0, 0, 0.04, 0]], [[0.24, -0.02, 0.33]], [[0.25, -0.55, -0.75]], [0.1]);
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
  double: { track: sides([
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
  ]) },
  tuckF: G(pose([0, 0.8, -0.12, 0.95, 0, 0, 1.45, 0, 0, 1.7, 0, 0], [[0.11, 0.5, 0.06, 0, 0.08, 0]], [[0.1, -0.4, 0.1]], [[0.5, 0.1, -0.9]])),
  // lincoln: dik zıplama, kulak omza düşer, gövde yana kıvrılıp toplanır; baş hep yokuş aşağı bakar.
  // Kalkışta göğüs önden döner, inişte bacaklar öne geçip karı arar. Duruş dönüş açısına bağlı (e: 0..1 = 0..360 derece)
  lincoln: { track: sides([
    [0, pose([0.01, 0.93, 0, 0.06, 0.02, 0, 0.16, 0.12, 0, 0.05, 0.18, 0], [[0.12, 0.01, 0, 0, 0, 0]], [[0.16, 0.26, 0.28], [0.2, 0.08, 0.3]], [[0.3, -0.3, -0.9], [0.3, -0.4, -0.85]], [0.1, 0])],
    // sol kol başın üstünden aşar, sağ omuz ve el dize doğru iner
    [0.08, pose([0.06, 0.92, 0, 0.1, 0.08, 0, 0.24, 0.5, 0.04, 0.05, 0.78, 0.04], [[0.08, 0.05, -0.02, 0, 0.02, 0.08], [0.15, 0.06, 0.02, 0, 0, 0.08]], [[0.1, 0.38, 0.18], [0.2, -0.26, 0.2]], [[0.4, 0.3, -0.85], [0.4, -0.2, -0.9]], [0.2, -0.08])],
    [0.24, pose([0.08, 0.86, -0.05, 0.38, 0.14, 0, 0.62, 0.68, 0.06, 0.1, 0.85, 0.08], [[0.08, 0.3, 0.1, 0, -0.06, 0.16], [0.16, 0.36, 0.13, 0, -0.06, 0.16]], [[0.02, 0.24, 0.32], [0.12, -0.38, 0.18]], [[0.5, 0.2, -0.85], [0.45, 0.05, -0.9]], [0.12, -0.08])],
    // baş aşağıda: en toplu an
    [0.46, pose([0.06, 0.83, -0.08, 0.58, 0.1, 0, 0.84, 0.5, 0.04, 0.05, 0.5, 0.1], [[0.09, 0.44, 0.13, 0, -0.06, 0.14], [0.15, 0.48, 0.15, 0, -0.06, 0.14]], [[0.02, -0.06, 0.36], [0.1, -0.4, 0.16]], [[0.5, 0.1, -0.9], [0.5, 0.1, -0.9]], [0.04, -0.04])],
    [0.64, pose([0.03, 0.84, -0.07, 0.5, 0.04, 0, 0.72, 0.26, 0, 0, 0.5, 0.08], [[0.11, 0.4, 0.12, 0, -0.04, 0.06], [0.14, 0.42, 0.13, 0, -0.04, 0.06]], [[0.14, -0.18, 0.32], [0.24, -0.2, 0.24]], [[0.5, 0, -0.9], [0.5, 0, -0.9]])],
    // iniş görüldü: bacaklar gövdenin önünden kara uzanır, baş ufka hizalanır
    [0.82, pose([-0.03, 0.87, -0.03, 0.28, -0.05, 0, 0.44, -0.06, 0, 0.1, 0.42, 0.03], [[0.14, 0.2, 0.06, 0, -0.02, -0.06], [0.12, 0.16, 0.04, 0, -0.02, -0.06]], [[0.25, -0.22, 0.27], [0.34, -0.06, 0.2]], [[0.5, -0.1, -0.85], [0.55, -0.1, -0.85]])],
    [0.94, pose([-0.01, 0.86, -0.06, 0.32, -0.02, 0, 0.56, -0.04, 0, 0.25, 0.12, 0], [[0.15, 0.07, 0.04, 0, -0.02, -0.02], [0.14, 0.05, 0.03, 0, -0.02, -0.02]], [[0.27, -0.22, 0.28], [0.31, -0.17, 0.25]], [[0.42, -0.25, -0.88]])],
    [1, pose([0, 0.84, -0.08, 0.38, 0, 0, 0.66, 0, 0, 0.32, 0, 0], [[0.16, 0.03, 0.04, 0, 0, 0]], [[0.28, -0.22, 0.28]], [[0.4, -0.3, -0.88]])],
  ]) },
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

// ---- zamana bağlı hareketler: [saniye, duruş] ----
// Paten adımı, yarım tur (sağ kayak kayar, sol bacak iter); öbür yarısı aynası.
// yakalama (batonlar dikilir) -> itiş -> bacak tam uzar, eller kalçanın arkasında -> kayak kalkıp altına toplanır
const SK = [
  [0, pose([0.09, 0.74, -0.1, 0.4, 0.05, 0.05, 0.62, -0.03, -0.04, 0.1, 0, 0], [[0.14, 0, -0.02, 0.1, 0, 0.03], [0.17, 0.05, 0.12, 0.13, -0.02, 0]], [[0.12, 0.05, 0.37]], [[0.08, -1, -0.2]], [0.16])],
  [0.13, pose([-0.03, 0.72, -0.07, 0.62, 0.03, 0.12, 0.96, 0.02, -0.06, 0.12, 0, 0], [[0.32, 0, -0.14, 0.27, 0, 0.3], [0.17, 0, 0.1, 0.14, 0, 0]], [[0.12, -0.27, 0.16]], [[0.12, -0.75, -0.7]], [0])],
  [0.25, pose([-0.14, 0.71, -0.07, 0.72, -0.04, 0.17, 1.1, 0.06, -0.08, 0.05, 0, 0], [[0.5, 0.01, -0.3, 0.33, 0, 0.46], [0.16, 0, 0.05, 0.14, 0, -0.02]], [[0.14, -0.24, -0.28]], [[0.14, -0.28, -1]], [-0.06])],
  [0.35, pose([-0.14, 0.74, -0.08, 0.6, -0.05, 0.12, 0.94, 0.05, -0.05, 0.06, 0, 0], [[0.4, 0.13, -0.32, 0.28, 0.14, 0.22], [0.15, 0, 0.02, 0.12, 0, -0.03]], [[0.14, -0.37, -0.03]], [[0.13, -0.4, -0.95]], [-0.03])],
  [0.43, pose([-0.12, 0.75, -0.1, 0.48, -0.05, 0.03, 0.75, 0.04, 0, 0.08, 0, 0], [[0.26, 0.12, -0.08, 0.18, 0.06, 0.06], [0.14, 0, 0.0, 0.11, 0, -0.03]], [[0.13, -0.17, 0.29]], [[0.1, -0.75, -0.55]], [0.07])],
];
const SKATE = (() => {
  const one = [...SK, ...SK.map(([t, p]) => [t + 0.5, mirror(p)])];
  return [-1, 0, 1].flatMap((n) => one.map(([t, p]) => [t + n, p])).filter(([t]) => t > -0.3 && t < 1.3);
})();
// kapıdan çıkış: gövde batonların üstünden öne fırlar, topuklar geriye teper, sonra ilk paten adımı
const LAUNCH = [
  [0, GATE_LOAD],
  [0.1, pose([0, 0.77, 0.0, 0.6, 0, 0, 0.98, 0, 0, 0.1, 0, 0], [[0.11, 0.03, -0.08, 0.04, 0.06, 0], [0.11, 0.03, -0.14, 0.04, 0.06, 0]], [[0.12, -0.2, 0.24]], [[0.07, -1, 0.05]], [0.05])],
  [0.21, pose([0, 0.81, 0.05, 0.72, 0, 0, 1.14, 0, 0, 0.08, 0, 0], [[0.12, 0.2, -0.36, 0.05, 0.28, 0], [0.12, 0.17, -0.42, 0.05, 0.26, 0]], [[0.13, -0.35, -0.02]], [[0.1, -0.85, -0.5]], [-0.04])],
  [0.34, pose([0.02, 0.73, -0.02, 0.76, 0, 0, 1.12, 0, 0, 0.06, 0, 0], [[0.12, 0.05, -0.12, 0.08, 0.08, 0], [0.12, 0.04, -0.06, 0.08, 0.05, 0]], [[0.14, -0.2, -0.32]], [[0.13, -0.3, -1]], [-0.06])],
  [0.46, pose([0.05, 0.74, -0.09, 0.58, 0.02, 0.02, 0.86, 0, 0, 0.08, 0, 0], [[0.12, 0, -0.02, 0.12, 0, 0], [0.14, 0.02, 0.05, 0.13, 0, 0]], [[0.13, -0.32, 0.12]], [[0.11, -0.7, -0.7]], [0.02])],
  [0.58, SK[0][1]],
];
const LAUNCH_T = 0.58;

// kaza, sola düşüş (öbür yön aynası): kenar takılır -> kalça ve ön kol üstüne düşer -> yan yatmış kayar -> elle itip kalkar
const CR = sides([
  [0.09, pose([0.14, 0.66, -0.02, 0.7, -0.4, 0.15, 1.05, -0.6, 0.3, 0.3, -0.3, 0.1], [[0.14, 0, -0.04, 0.05, 0, -0.35], [0.28, 0.12, -0.12, 0.2, 0.08, -0.5]], [[0.38, 0.0, 0.2], [0.32, 0.14, 0.18]], [[0.8, -0.2, -0.5], [0.7, 0.15, -0.7]], [0.1])],
  [0.26, pose([0.42, 0.25, -0.2, 0.45, -1.1, 0.2, 0.62, -1.18, 0.25, 0.35, -0.75, 0.1], [[0.1, 0.03, 0.16, -0.4, 0, -0.85], [0.08, 0.22, 0.2, 0.3, -0.06, -0.8]], [[0.26, -0.2, 0.2], [0.24, 0.1, 0.3]], [[0.5, 0.05, -0.85], [0.45, 0.1, -0.9]], [0.15, 0.05])],
  [0.42, pose([0.46, 0.17, -0.22, 0.3, -1.2, 0.32, 0.55, -1.05, 0.38, 0.3, -0.6, 0], [[0.12, 0.04, 0.22, -0.62, -0.03, -0.95], [0.02, 0.2, 0.28, 0.52, -0.08, -0.85]], [[0.3, -0.16, 0.14], [0.2, 0.0, 0.34]], [[0.55, 0.05, -0.85], [0.4, 0.05, -0.95]], [0.2, 0])],
  [0.6, pose([0.42, 0.17, -0.22, 0.35, -1.12, 0.3, 0.6, -1.0, 0.3, 0.25, -0.6, 0], [[0.14, 0.03, 0.16, -0.45, 0, -0.8], [0.06, 0.08, 0.2, 0.4, -0.02, -0.7]], [[0.26, -0.3, 0.12], [0.18, -0.06, 0.34]], [[0.5, 0.05, -0.85], [0.35, -0.1, -0.95]], [0.12, 0])],
  [0.78, pose([0.27, 0.33, -0.27, 0.8, -0.6, 0.12, 1.15, -0.5, 0.1, 0.2, -0.2, 0], [[0.1, 0, 0.08, -0.12, 0, -0.45], [0.2, 0, 0.05, 0.1, 0, -0.35]], [[0.24, -0.38, 0.12], [0.2, -0.14, 0.34]], [[0.5, -0.1, -0.85], [0.3, -0.35, -0.9]], [0.05, 0])],
  [0.95, pose([0.08, 0.55, -0.24, 0.8, -0.2, 0.05, 1.15, -0.16, 0.05, 0.12, 0, 0], [[0.17, 0, 0.03, 0, 0, -0.15], [0.2, 0, -0.02, 0.02, 0, -0.12]], [[0.3, -0.26, 0.2], [0.28, -0.14, 0.28]], [[0.4, -0.35, -0.85]], [0])],
]);
const CR_END = 1.25;

// ---- bitiş ----
// çizgiden sonra doğrulma: kollar iki yana iner, göğüs açılır
const RISE = pose([0, 0.87, -0.03, 0.06, 0, 0, 0.12, 0, 0, 0.0, 0, 0], [[0.16, 0, 0, 0.02, 0, 0]], [[0.2, -0.33, 0.1]], [[0.25, -0.75, -0.65]], [-0.03]);
// Duruş sonrası duruşlar kayakçının kendi yönünde yazılır; turnPose hepsini birlikte yan çevirir.
// yan durma: yükselip ağırlığı boşaltır -> kayaklar gövdenin altında döner, kenarlar ısırır, dizler çöker -> doğrulur
const STOP = both(pose([0.24, 0.6, -0.1, 0.45, -0.32, -0.12, 0.72, 0.0, -0.75, 0.05, 0, -0.95], [[0.2, 0, 0.12, 0, 0, -0.62], [0.17, 0, -0.06, 0, 0, -0.62]], [[0.3, -0.06, 0.26], [0.36, -0.12, 0.22]], [[0.5, -0.5, -0.7]], [0.08]));
// ana menüde durduktan sonra: kayaklar yan, dizler yumuşak, göğüs ve baş oyuncuya dönük, kollar açık
const POZ = both(pose([0.05, 0.75, 0.1, 0.36, -0.05, -0.3, 0.52, -0.02, -0.92, 0.2, 0.02, -1.22], [[0.17, 0, 0.08, 0.02, 0, -0.1], [0.17, 0, -0.06, 0.04, 0, -0.1]], [[0.27, -0.16, 0.24], [0.3, -0.2, 0.2]], [[0.42, -0.85, -0.3]], [0.02]));
const st4 = [[0.15, 0, 0.03, 0.03, 0, 0], [0.16, 0, -0.04, 0.05, 0, 0]];
const STAND = pose([0, 0.87, -0.03, 0.05, 0, 0, 0.1, 0, 0, 0.05, 0, 0], st4, [[0.16, -0.32, 0.14]], [[0.2, -0.95, -0.1]], [-0.04]);
// ana menüde karı attıktan sonraki olağan duruş: ayaklar omuz genişliğinde, gövde dik, batonlar yanda yere değer
const DURUS = both(pose([0.01, 0.865, -0.02, 0.05, 0, 0.02, 0.1, 0.02, 0.02, 0.04, 0.03, -0.1], [[0.16, 0, 0.05, 0.05, 0, -0.02], [0.17, 0, -0.05, 0.08, 0, 0.02]], [[0.25, -0.3, 0.17], [0.23, -0.32, 0.14]], [[0.3, -0.94, 0.05]], [-0.02]));
// sevinç: kollar yukarı ve açık, göğüs önde, baş geride, yumruklar sıkı
const V_UP = pose([0, 0.88, 0.04, -0.14, 0, 0, -0.24, 0, 0, -0.42, 0, 0], st4, [[0.26, 0.34, 0.03]], [[0.42, 0.9, -0.2]], [0.38]);
const V_OUT = pose([0, 0.82, 0.02, -0.06, 0, 0, -0.2, 0, 0, -0.38, 0, 0], st4, [[0.4, 0.1, 0.02]], [[0.75, 0.45, -0.4]], [0.16]);
const FIST_HI = both(pose([0.02, 0.87, 0, -0.05, 0, 0.08, -0.06, 0.08, 0.25, -0.12, 0, 0.05], st4, [[0.2, -0.24, 0.16], [0.16, 0.3, 0.12]], [[0.3, -0.6, -0.7], [0.3, 0.75, -0.55]], [0, 0.32]));
const FIST_LO = both(pose([0, 0.74, -0.1, 0.32, 0, -0.06, 0.55, -0.06, -0.3, 0.3, 0, 0], st4, [[0.24, -0.2, 0.18], [0.1, -0.2, 0.22]], [[0.4, -0.4, -0.8], [0.15, 0.2, -0.95]], [0.05, 0.02]));
const WAVE = (k) => both(pose([0.03, 0.875, 0, -0.03, 0.04, 0.05, -0.04, -0.03, 0.15, -0.1, 0.05, 0.35], st4, [[0.15, -0.31, 0.16], [0.24 + k * 0.13, 0.32 - Math.abs(k) * 0.03, 0.17]], [[0.15, -1, -0.05], [0.3 + k * 0.3, 0.85, -0.3]], [-0.04, 0.32]));
const WAVE_A = WAVE(1), WAVE_B = WAVE(-0.6);
// üzülme: omuzlar düşer, göğüs kapanır, baş öne iner
const LOOK = both(pose([0.03, 0.865, -0.03, 0.05, 0.04, 0.1, 0.12, 0, 0.35, -0.1, 0, 1.0], st4, [[0.15, -0.32, 0.16]], [[0.18, -0.95, -0.1]], [-0.05]));
const SLUMP = pose([0, 0.84, -0.08, 0.2, 0, 0, 0.52, 0, 0, 0.95, 0, 0], st4, [[0.06, -0.38, 0.1]], [[0.15, -0.85, -0.45]], [-0.2]);
const SLAP_HI = both(pose([0, 0.86, -0.04, 0.1, 0, 0.05, 0.2, 0.04, 0.2, 0.25, 0, 0], st4, [[0.1, -0.35, 0.14], [0.2, 0.14, 0.2]], [[0.15, -0.9, -0.3], [0.3, 0.75, 0.5]], [-0.12, 0.2]));
const SLAP_LO = both(pose([0, 0.75, -0.12, 0.42, 0, -0.05, 0.78, -0.05, -0.2, 0.75, 0, 0], st4, [[0.12, -0.36, 0.12], [0.16, -0.32, 0.24]], [[0.15, -0.8, -0.5], [0.15, -0.55, 0.8]], [-0.12, -0.08]));
const KNEES = pose([0, 0.75, -0.2, 0.7, 0, 0, 1.12, 0, 0, 1.0, 0, 0], [[0.18, 0, 0.02, 0.03, 0, 0]], [[0.03, -0.39, 0.1]], [[0.3, -0.45, -0.85]], [0.02]);
const DRAPE = pose([0, 0.8, -0.14, 0.55, 0, 0, 0.95, 0, 0, 1.25, 0, 0], st4, [[-0.02, -0.17, 0.3]], [[0.06, -1, 0.05]], [0.14]);
const SIGH = pose([0, 0.87, 0, -0.02, 0, 0, 0.0, 0, 0, -0.45, 0, 0], st4, [[0.18, -0.34, 0.08]], [[0.22, -0.9, -0.3]], [0.04]);
// sıra: [saniye, duruş]; loop noktasından başa sarar
const WIN = ((f) => ({ 1: f(1), '-1': f(-1) }))((d) => ({ loop: 3.2, K: [
  [0, STAND], [0.28, FIST_HI[d]], [0.52, FIST_LO[d]], [0.86, FIST_HI[d]], [1.1, FIST_LO[d]], [1.35, FIST_LO[d]],
  [1.8, V_UP], [3.2, V_UP], [3.75, V_OUT], [4.7, V_OUT],
  [5.3, WAVE_A[d]], [5.65, WAVE_B[d]], [6.0, WAVE_A[d]], [6.35, WAVE_B[d]], [6.7, WAVE_A[d]], [7.3, STAND], [8.0, STAND],
  [8.35, FIST_HI[-d]], [8.6, FIST_LO[-d]], [8.85, FIST_LO[-d]], [9.4, V_UP], [10.2, V_UP]] }));
const PODIUM = ((f) => ({ 1: f(1), '-1': f(-1) }))((d) => ({ loop: 2.3, K: [
  [0, STAND], [0.3, FIST_HI[d]], [0.56, FIST_LO[d]], [0.95, FIST_LO[d]], [1.6, V_OUT], [2.3, STAND],
  [3.2, WAVE_A[-d]], [3.6, WAVE_B[-d]], [4.0, WAVE_A[-d]], [4.4, WAVE_B[-d]], [4.8, WAVE_A[-d]], [5.6, STAND], [6.6, STAND],
  [7.3, V_UP], [8.3, V_UP], [9.1, STAND]] }));
const LOSE = ((f) => ({ 1: f(1), '-1': f(-1) }))((d) => ({ loop: 2.9, K: [
  [0, STAND], [0.7, LOOK[d]], [1.5, LOOK[d]], [2.1, SLUMP], [2.9, SLUMP], [3.7, KNEES], [6.6, KNEES], [7.6, SIGH], [8.6, SIGH], [9.6, SLUMP]] }));
const LOSE2 = ((f) => ({ 1: f(1), '-1': f(-1) }))((d) => ({ loop: 3.7, K: [
  [0, STAND], [0.6, LOOK[d]], [1.2, LOOK[d]], [1.6, SLAP_HI[d]], [1.82, SLAP_LO[d]], [2.3, SLAP_LO[d]], [3.0, SLUMP], [3.7, SLUMP],
  [4.6, DRAPE], [7.4, DRAPE], [8.2, LOOK[-d]], [9.2, LOOK[-d]], [10.1, SLUMP]] }));
// bütün gövdeyi düşey eksende çevirir (kayaklar yan dururken üst gövde de birlikte döner)
function turnPose(p, a) {
  const c = Math.cos(a), n = Math.sin(a);
  let x = p[I.hx], z = p[I.hz]; p[I.hx] = x * c + z * n; p[I.hz] = z * c - x * n;
  p[I.hw] += a; p[I.cw] += a; p[I.dw] += a;
  for (let i = 0; i < 2; i++) {
    const sd = i ? -1 : 1;
    x = sd * p[F(i, 0)]; z = p[F(i, 2)]; p[F(i, 0)] = sd * (x * c + z * n); p[F(i, 2)] = z * c - x * n; p[F(i, 3)] += sd * a;
    x = sd * p[L(i, 0)]; z = p[L(i, 2)]; p[L(i, 0)] = sd * (x * c + z * n); p[L(i, 2)] = z * c - x * n;
  }
}
const seq = (S, t) => { const end = S.K[S.K.length - 1][0]; return t < end ? t : S.loop + (t - S.loop) % (end - S.loop); };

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
  const P = new Float64Array(P0.N), tmp = new Float64Array(P0.N), tmp2 = new Float64Array(P0.N);
  const seed = Math.random() * 10;
  const w = {}; for (const k of ['ready', 'idle', 'egg', 'drift', 'air', 'reach', 'trick', 'spin', 'wob', 'skate', 'cheer', 'stop', 'slip', 'tuck', 'load', 'build', 'rise', 'yaw', 'low', 'hop']) w[k] = follow();
  const lean = follow(), lag = follow(), comp = follow(), fore = follow(), arm = [follow(), follow()];
  const m = { init: false, px: 0, pz: 0, py: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0 };
  const st = { sph: 0, goT: 9, crT: 9, crDir: 1, wasCrash: false, airT: 0, vyAir: 0, finT: 0, plantT: [9, 9], lastTurn: 0, spin: 0, stopDir: 1, tk: null, tkP: 0, driftDir: 1, stopT: -1, moodT: 0, landT: 9 };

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
    else { if (st.airT > 0.12) { comp.v += clamp(-st.vyAir, 0, 16) * 0.34; st.landT = 0; } st.airT = 0; st.landT += dt; } // iniş: dizler darbeyi emer
    if (s.crash && !st.wasCrash) { st.crT = 0; st.crDir = (Math.abs(lean.x) > 0.08 ? -Math.sign(lean.x) : Math.random() < 0.5 ? 1 : -1); }
    st.wasCrash = !!s.crash;
    st.crT += dt;
    if (s.crash && st.crT > 0.55) st.crT = 0.55; // hâlâ kazadaysa yerde kaymayı sürdür
    const crashing = st.crT < CR_END;
    st.finT = s.fin ? st.finT + dt : 0;
    const spinRate = Math.abs(wrap((s.spin || 0) - st.spin)) / dt; st.spin = s.spin || 0;

    // --- ağırlıklar ---
    const ready = !!s.ready, still = speed < 0.5 && !ready && !s.fin && st.goT > 0.5;
    st.goT = ready ? 0 : st.goT + dt; // çıkıştan beri geçen süre
    if (ready) st.sph = 0; else if (st.goT > LAUNCH_T) st.sph += dt * (0.82 + Math.min(speed, 30) / 90);
    const fin = !!s.fin && !crashing;
    const wReady = ease(chase(w.ready, ready ? 1 : 0, ready ? 8 : 14, dt));
    const wIdle = ease(chase(w.idle, still ? 1 : 0, 6, dt));
    const launching = !ready && st.goT < LAUNCH_T && !flying && !crashing;
    // çıkışta birkaç güçlü paten adımı, sonra yumurtaya geçiş; yavaşlayınca (kaza sonrası) yeniden paten
    const skateT = !ready && !still && !launching && !s.drift && !s.boost && !flying && !crashing && !fin && Math.abs(lean.x) < 0.45 && (st.goT < 2.6 ? speed < 34 : speed < 15) ? 1 : 0;
    if (launching) { w.skate.x = 1; w.skate.v = 0; } // çıkış doğrudan paten adımına bağlanır
    const wSkate = clamp(chase(w.skate, skateT, skateT ? 9 : 6, dt), 0, 1);
    // viraj yatışı: merkezkaç ivmenin denge açısı
    const leanT = clamp(Math.atan2(-aLeft, 40) + (s.drift || 0) * 0.24 + (flying ? 0 : (s.steer || 0) * 0.15 * Math.min(1, speed / 20)), -0.92, 0.92);
    const ln = spring(lean, flying ? leanT * 0.3 : leanT, 0, 62, 0.8, dt);
    const lg = chase(lag, ln, 9, dt); // üst gövde kalçayı hafif gecikmeyle izler
    const al = Math.abs(ln), dn = ln < 0 ? -1 : 1;
    // viraj evresi: +1 yatış kuruluyor (giriş), 0 tepe, -1 yatış çözülüyor (çıkış ve geçiş)
    const bld = chase(w.build, clamp(dn * lean.v / 2.2, -1, 1), 12, dt);
    const straight = 1 - clamp((al - 0.2) / 0.3, 0, 1);
    const egg = clamp(chase(w.egg, (s.boost && !flying) ? 1 : !s.drift && !crashing && !flying && !fin ? straight * clamp((speed - 28) / 12, 0, 1) * (st.landT < 0.5 ? 0.3 : 1) : fin && !s.poz && st.finT < 0.35 ? 1 : 0, s.boost ? 9 : 5, dt), 0, 1);
    const wLow = clamp(chase(w.low, s.boost ? 1 : clamp((speed - 48) / 30, 0, 0.6), 5, dt), 0, 1);
    const wDrift = clamp(chase(w.drift, s.drift && !flying ? 1 : 0, 9, dt), 0, 1);
    if (s.drift) st.driftDir = Math.sign(s.drift);
    const wAir = clamp(chase(w.air, flying ? 1 : 0, flying ? 15 : 20, dt), 0, 1);
    const landing = flying && vy < -1 && airH < Math.max(0.5, -vy * 0.16) ? 1 : 0;
    const wReach = clamp(chase(w.reach, landing, 18, dt), 0, 1);
    const wTrick = clamp(chase(w.trick, inTrick ? 1 : 0, inTrick ? 30 : 16, dt), 0, 1);
    const wLoad = clamp(chase(w.load, s.ramp && !flying && !crashing ? 1 : 0, s.ramp ? 16 : 30, dt), 0, 1);
    const wSpin = clamp(chase(w.spin, spinRate > 1 && !inTrick && !crashing ? 1 : 0, 10, dt), 0, 1);
    const wWob = clamp(chase(w.wob, s.wobble && !crashing && !flying ? 1 : 0, 9, dt), 0, 1);

    // --- sürüş duruşu: dış bacak uzun ve yük altında, iç bacak bükülü, omuzlar kara paralel ---
    const tuck = clamp(chase(w.tuck, s.drift ? 0.8 : Math.min(0.9, 0.25 + speed / 60), 7, dt), 0, 1);
    const k1 = ease(al / 0.75), up = Math.max(0, bld), dnw = Math.max(0, -bld);
    // geçişte (yatış küçük, dönüş hızı büyük) kayaklar bükülü gövdenin altından geçer
    const cross = (1 - k1) * clamp(Math.abs(lean.v) / 2.4, 0, 1);
    const n1 = Math.sin(time * 1.7 + seed) * 0.6 + Math.sin(time * 2.9 + seed * 2) * 0.4, n2 = Math.sin(time * 2.1 + seed * 3) * 0.6 + Math.sin(time * 1.3 + seed) * 0.4;
    const leg = lerp(0.7, 0.63, tuck) + k1 * 0.05 - cross * 0.06 - dnw * k1 * 0.03; // kalça-bilek uzaklığı
    const inc = ln * 1.14;
    P[I.hx] = -Math.sin(inc) * leg * 0.95 + n1 * 0.008; P[I.hy] = 0.11 + Math.cos(inc) * leg;
    P[I.hz] = -lerp(0.12, 0.21, tuck) + up * 0.05 - dnw * 0.05;
    P[I.cp] = lerp(0.6, 0.98, tuck) + k1 * 0.04 + cross * 0.1 + n2 * 0.012; P[I.hp] = P[I.cp] * 0.6;
    // girişte bütün gövde birlikte yatar, tepeye doğru kalça içeri kırılır ve omuzlar düzleşir
    P[I.hr] = ln * 0.6; P[I.cr] = lg * (0.2 + 0.24 * up); P[I.dr] = lg * 0.05;
    P[I.hw] = lg * 0.14; P[I.cw] = lg * (0.3 + 0.14 * dnw) + n1 * 0.015; // göğüs virajın dışına bakar
    P[I.dw] = -clamp(ln + lean.v * 0.14, -0.9, 0.9) * 0.5; P[I.dp] = 0.12; // baş bir sonraki viraja önceden döner
    P[SH(0)] = P[SH(1)] = 0.03;
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, inn = side * dn < 0 ? k1 : 0, ous = side * dn > 0 ? k1 : 0;
      P[F(i, 0)] = 0.15 + inn * 0.1; P[F(i, 1)] = 0; P[F(i, 2)] = inn * 0.15 - ous * 0.04; // iç kayak önde
      P[F(i, 3)] = 0; P[F(i, 4)] = 0; P[F(i, 5)] = clamp(ln * 1.12, -1, 1);
      // eller hep önde ve görüşte: iç el önde ve yüksek, dış el açık ve alçak
      P[H(i, 0)] = 0.2 + ous * 0.17 - inn * 0.02 + (1 - k1) * 0.03; P[H(i, 1)] = -0.17 - ous * 0.03 + inn * 0.02 + (i ? n2 : n1) * 0.008; P[H(i, 2)] = 0.31 - ous * 0.05 + inn * 0.05;
      P[L(i, 0)] = 0.26 + ous * 0.16; P[L(i, 1)] = -0.42 + inn * 0.1; P[L(i, 2)] = -0.88;
    }
    // baton dokunuşu: yeni virajın iç eli bilekten öne savrulur, uç kara değer ve geride kalır
    const turn = al > 0.16 ? dn : 0;
    if (turn && turn !== st.lastTurn && !s.drift && !s.boost && !flying && speed > 10 && speed < 46 && egg < 0.5) st.plantT[turn > 0 ? 1 : 0] = 0;
    if (turn) st.lastTurn = turn;
    for (let i = 0; i < 2; i++) {
      const t = st.plantT[i] += dt; if (t > 0.5) continue;
      const a = step01(t, 0, 0.12) * (1 - step01(t, 0.2, 0.5)), b = step01(t, 0.12, 0.34);
      P[H(i, 2)] += 0.08 * a; P[H(i, 1)] += 0.05 * a;
      P[L(i, 0)] = lerp(P[L(i, 0)], 0.16, a); P[L(i, 1)] = lerp(P[L(i, 1)], -0.95, a); P[L(i, 2)] = lerp(P[L(i, 2)], lerp(0.42, -0.55, b), a);
    }

    mix(P, IDLE, wIdle);
    if (wIdle > 0.01) { // bekleme: nefes, ağırlığı bir bacaktan öbürüne alma, etrafa bakış
      const br = Math.sin(time * 1.7 + seed), sw = Math.sin(time * 0.5 + seed * 2), sm = sw * (1.5 - 0.5 * sw * sw);
      P[I.hx] += (sm * 0.04 - 0.03) * wIdle; P[I.hr] += (sm * 0.06 - 0.03) * wIdle; P[I.cr] -= sm * 0.04 * wIdle;
      P[I.cp] -= br * 0.02 * wIdle; P[I.hy] += br * 0.003 * wIdle;
      P[I.dw] += (Math.sin(time * 0.43 + seed) * 0.6 + Math.sin(time * 0.97) * 0.2) * 0.45 * wIdle;
      for (let i = 0; i < 2; i++) { P[H(i, 1)] += br * 0.006 * wIdle; P[SH(i)] += br * 0.03 * wIdle; }
    }
    // --- start kapısı: rahat bekler, son 2,6 sn'de öne katlanıp batonlara yaslanır, son anda geriye yüklenir ---
    if (wReady > 0.01) {
      const q = tmp, T = s.readyT ?? 2;
      const set = step01(-T, -2.9, -2.1), load = step01(-T, -0.75, -0.06), calm = 1 - load;
      q.set(GATE_REST); mix(q, GATE_SET, set); mix(q, GATE_LOAD, load);
      const rk = Math.sin(time * 3.1 + seed) * set * calm, br = Math.sin(time * 2.2 + seed), sh = Math.sin(time * 2.4 + seed * 2) * (1 - set);
      q[I.hz] += rk * 0.045; q[I.cp] += rk * 0.05 - br * 0.02; q[I.hy] += -Math.abs(rk) * 0.012; // ileri geri sallanma
      q[I.hx] += sh * 0.035; q[I.hr] += sh * 0.05; q[I.cr] -= sh * 0.03;                          // bir ayaktan öbürüne
      q[F(0, 2)] += rk * 0.05 + sh * 0.05; q[F(1, 2)] -= rk * 0.05 + sh * 0.05;                    // kayakları karda kaydırır
      q[F(0, 1)] += Math.max(0, -sh) * 0.03; q[F(1, 1)] += Math.max(0, sh) * 0.03;
      q[I.dw] = Math.sin(time * 0.8 + seed) * 0.35 * (1 - set); q[I.dp] -= set * calm * 0.05;
      for (let i = 0; i < 2; i++) { q[SH(i)] += br * 0.04 * (1 - set); q[H(i, 2)] -= rk * 0.03; }
      mix(P, q, wReady);
    }
    // --- çıkış ve paten adımları ---
    if (wSkate > 0.01) {
      const q = tmp; along(q, SKATE, st.sph % 1);
      const f2 = clamp((speed - 16) / 20, 0, 1); // hızlandıkça gövde alçalır, adım daralır
      q[I.hy] -= f2 * 0.04; q[I.cp] += f2 * 0.1;
      q[I.hx] += P[I.hx] * 0.8; q[I.hr] += P[I.hr] * 0.8; q[F(0, 5)] += P[F(0, 5)] * 0.6; q[F(1, 5)] += P[F(1, 5)] * 0.6;
      mix(P, q, wSkate);
    }
    if (launching) along(P, LAUNCH, st.goT);

    // --- drift: kayaklar yana kayar; kalça çok alçak ve içeride, dış bacak gergin, göğüs gidiş yönüne bakar,
    //     iç el karı sıyırır, dış kol dengede ---
    const slip = clamp(chase(w.slip, s.drift ? clamp(wrap((s.vdir ?? s.heading) - s.heading), -0.9, 0.9) : 0, 9, dt), -0.9, 0.9);
    if (wDrift > 0.01) {
      const d = st.driftDir, iIn = d > 0 ? 1 : 0, iOut = 1 - iIn, k = wDrift;
      const jit = (Math.sin(time * 31 + seed) + Math.sin(time * 47)) * 0.5; // kenarın karda titremesi
      P[I.hy] -= (0.05 + jit * 0.004) * k; P[I.hx] -= d * 0.05 * k; P[I.hz] -= 0.03 * k;
      P[I.cw] += (slip * 0.7 + d * 0.14) * k; P[I.hw] += slip * 0.3 * k; P[I.dw] += (slip * 0.9 + d * 0.25) * k;
      P[I.cr] += d * 0.16 * k; P[I.cp] += 0.05 * k;
      P[F(iOut, 0)] += 0.1 * k; P[F(iIn, 2)] += 0.05 * k; P[F(iOut, 2)] -= 0.03 * k;
      for (let i = 0; i < 2; i++) P[F(i, 5)] += (d * 0.1 + jit * 0.02) * k;
      const set = (i, a) => { for (let j = 0; j < 3; j++) { P[H(i, j)] = lerp(P[H(i, j)], a[j], k); P[L(i, j)] = lerp(P[L(i, j)], a[3 + j], k); } };
      set(iIn, [0.24, -0.36 + jit * 0.01, 0.16, 0.45, -0.2, -0.9]);
      set(iOut, [0.37, -0.06 + n1 * 0.03, 0.18, 0.6, -0.12, -0.8]);
      P[SH(iOut)] += 0.08 * k;
    }

    // --- yumurta: hafif virajda kalça ve kenar açısı korunur, dizler araziyi emer ---
    if (egg > 0.01) {
      const q = tmp; q.set(TUCK_HI); mix(q, TUCK_LO, wLow);
      const A = inc * 0.9, h = q[I.hy] - 0.11;
      q[I.hx] = -Math.sin(A) * h + n1 * 0.012; q[I.hy] = 0.11 + Math.cos(A) * h + n2 * 0.006;
      q[I.hr] = ln * 0.75 + n1 * 0.02; q[I.cr] = lg * 0.6 + n1 * 0.02; q[I.dr] = lg * 0.2; q[I.cw] = lg * 0.1; q[I.dw] = P[I.dw];
      q[F(0, 5)] = P[F(0, 5)]; q[F(1, 5)] = P[F(1, 5)]; q[F(0, 2)] = P[F(0, 2)] * 0.7 + n2 * 0.012; q[F(1, 2)] = P[F(1, 2)] * 0.7 - n2 * 0.012;
      mix(P, q, egg);
    }

    // --- hava ---
    if (wAir > 0.01) {
      const pop = 1 - ease((st.airT - 0.05) / 0.2);      // kalkışta uzanma, sonra bacaklar toplanır
      const q = tmp; q.set(AIR);
      mix(q, HOP, flying ? pop : 0); mix(q, REACH, wReach);
      const fl = Math.sin(time * 7 + seed) * 0.03;       // kollar havada küçük denge düzeltmeleri yapar
      q[H(0, 1)] += fl; q[H(1, 1)] -= fl; q[I.cr] += lg * 0.4; q[F(0, 2)] += fl * 0.6; q[F(1, 2)] -= fl * 0.6;
      { const e = egg * (1 - wTrick); q[H(0, 0)] -= 0.12 * e; q[H(1, 0)] -= 0.12 * e; q[I.cp] += 0.18 * e; } // yumurtadan zıplayınca toplu kalır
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
      if (A.track) along(q, A.track[d], spinProgress(p, t));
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
    if (wWob > 0.01) { // denge kaybı: ağırlık geriye kaçar, kollar açılıp çırpınır, bir kayak kardan kesilip geri basar
      const k = wWob, a = time * 9 + seed, sw = Math.sin(time * 5.6 + seed), sit = 0.5 + 0.5 * Math.cos(time * 5.6 + seed);
      P[I.hx] += sw * 0.09 * k; P[I.hr] += sw * 0.14 * k; P[I.cr] -= sw * 0.34 * k; P[I.dr] += sw * 0.12 * k;
      P[I.hz] -= sit * 0.07 * k; P[I.hy] -= sit * 0.07 * k; P[I.cp] += (0.16 - sit * 0.42) * k; P[I.cw] += sw * 0.2 * k;
      for (let i = 0; i < 2; i++) {
        const sd = i ? -1 : 1, b = a + i * 2.2, hi = sd * sw;
        P[H(i, 0)] = lerp(P[H(i, 0)], 0.37, k); P[H(i, 1)] = lerp(P[H(i, 1)], 0.02 + hi * 0.2 + Math.sin(b) * 0.07, k); P[H(i, 2)] = lerp(P[H(i, 2)], 0.12 + Math.cos(b) * 0.12, k);
        P[L(i, 0)] = lerp(P[L(i, 0)], 0.7, k); P[L(i, 1)] = lerp(P[L(i, 1)], -0.2 + hi * 0.2, k); P[SH(i)] += Math.max(0, hi) * 0.2 * k;
        const lift = Math.max(0, hi);
        P[F(i, 1)] += lift * 0.12 * k; P[F(i, 0)] += lift * 0.1 * k; P[F(i, 4)] -= lift * 0.1 * k; P[F(i, 5)] += sd * lift * 0.12 * k;
      }
    }

    // --- bitiş: çizgiyi yumurtada geçer, doğrulur, yan durur; sonra dereceye göre sevinir ya da üzülür ---
    if (s.kursu && st.stopT < 0) { st.stopT = 1; st.stopDir = 1; st.finT = Math.max(st.finT, 1.3); } // kürsüde: durmadan doğrudan sevinir
    const wYaw = chase(w.yaw, s.fin && !s.kursu && st.stopT > 0.05 ? 1 : 0, 7.5, dt);
    if (s.fin || w.rise.x > 0.01) {
      const pl = s.place ?? -1, side = seed > 5 ? 1 : -1;
      if (!s.fin) { st.stopT = -1; st.moodT = 0; }
      else if (st.stopT >= 0) st.stopT += dt;
      else if ((s.poz || st.finT > 0.7) && speed < 13 && !flying && !crashing) { st.stopT = 0; st.stopDir = s.poz || (lean.x > 0.05 ? -1 : lean.x < -0.05 ? 1 : side); }
      const wRise = clamp(chase(w.rise, fin && (s.poz || st.finT > 0.3) && !flying ? 1 : 0, s.poz ? 9 : 5, dt), 0, 1);
      const stopping = st.stopT >= 0 && st.stopT < 0.85;
      const wStop = clamp(chase(w.stop, stopping && !flying ? 1 : 0, stopping ? 9 : 6, dt), 0, 1);
      const stood = st.stopT > 0.95 && pl >= 0;
      if (stood) st.moodT += dt;
      const wMood = clamp(chase(w.cheer, stood && !flying ? 1 : 0, 6, dt), 0, 1);
      const q = tmp; q.set(s.poz ? POZ[s.poz] : RISE); const don = s.poz ? ease(s.don || 0) : 0; if (don) mix(q, DURUS[s.poz], don);
      // süzülürken: derece alan kollarını açar, alamayan başını eğer; ikisi de tabelaya bakar
      const gl = step01(st.finT, 0.6, 1.2), good = pl >= 0 && pl < 3 ? 1 : 0;
      if (pl >= 0) mix(q, good ? V_OUT : SLUMP, gl * (good ? 0.85 : 0.6));
      const br = Math.sin(st.finT * 3.6);
      if (!s.poz) q[I.hx] += Math.sin(st.finT * 1.3) * 0.02;
      if (wMood > 0.01) {
        const S = (pl === 0 ? WIN : good ? PODIUM : (seed * 7) % 2 < 1 ? LOSE : LOSE2)[side];
        const m2 = tmp2; along(m2, S.K, seq(S, st.moodT));
        if (good) { // sevinçte dizlerde yaylanma: kollar yukarıdayken küçük sıçrayışlar
          const h = clamp((m2[H(0, 1)] + m2[H(1, 1)]) * 1.5, 0, 1), b = Math.abs(Math.sin(st.moodT * 6.2));
          m2[I.hy] -= (1 - b) * 0.07 * h; m2[I.hz] -= (1 - b) * 0.04 * h; m2[I.cp] += (1 - b) * 0.05 * h;
          for (let i = 0; i < 2; i++) { m2[H(i, 1)] += (b - 0.5) * 0.05 * h; m2[L(i, 0)] += Math.sin(st.moodT * 6.2 + i) * 0.12 * h; }
        } else { // üzülünce ağır nefes ve baş sallama
          const dn2 = clamp((m2[I.dp] - 0.5) * 2, 0, 1);
          m2[I.dw] += Math.sin(st.moodT * 3.4) * 0.22 * dn2 * step01(Math.sin(st.moodT * 0.9), -0.2, 0.4);
        }
        mix(q, m2, wMood);
      }
      if (!s.poz) { q[I.cp] -= br * 0.03; for (let i = 0; i < 2; i++) q[SH(i)] += br * 0.05; }
      if (s.poz) { // ana menü: nefes, ağırlığı bir bacaktan öbürüne alma, arada etrafa bakış
        const k = ease(step01(st.stopT, 0.7, 1.8)), sm = Math.sin(time * 0.62), n = Math.sin(time * 1.9), b0 = Math.sin(time * 0.37) * 0.7 + Math.sin(time * 0.83) * 0.3, bak = Math.sign(b0) * step01(Math.abs(b0), 0.45, 0.95);
        q[I.hx] += sm * 0.025 * k; q[I.hr] += sm * 0.035 * k; q[I.hy] += (n * 0.006 + sm * 0.012) * k; q[I.cr] -= sm * 0.03 * k; q[I.cw] += (sm * 0.05 + bak * 0.08) * k; q[I.dw] += bak * 0.38 * k;
        q[I.cp] -= n * 0.025 * k; for (let i = 0; i < 2; i++) { q[H(i, 1)] += n * 0.01 * k; q[SH(i)] += n * 0.035 * k; }
      }
      if (wStop > 0.01) mix(q, STOP[st.stopDir], wStop);
      // kayaklar önce döner, gövde arkadan gelir
      if (wYaw > 0.001) turnPose(q, st.stopDir * (s.poz ? 1.4 - 1.02 * don : 1.2) * wYaw);
      if (s.poz && s.yamac) { // kayaklar yamaca yapışık kalır, gövde yamaca yaslanıp dik durur
        const e = s.yamac * ease(wYaw); q[I.hz] -= q[I.hy] * Math.tan(e);
        for (const [p, r2, w2] of [[I.hp, I.hr, I.hw], [I.cp, I.cr, I.cw], [I.dp, I.dr, I.dw]]) { q[p] -= e * Math.cos(q[w2]); q[r2] -= e * Math.sin(q[w2]); }
      }
      if (don > 0 && don < 1) { const h = Math.sin(Math.PI * don) ** 2 * 0.07; q[I.hy] += h * 1.3; q[F(0, 1)] += h; q[F(1, 1)] += h; } // küçük bir sıçramayla öne döner
      mix(P, q, wRise);
    }

    // --- kaza ---
    if (crashing) {
      const t = st.crT, K = CR[st.crDir], q = tmp;
      if (t < K[0][0]) { q.set(K[0][1]); const u = t / K[0][0]; mix(P, q, u * u * (2 - u)); }
      else { along(q, K, Math.min(t, K[5][0])); mix(q, P, step01(t, 0.9, CR_END)); P.set(q); }
      const j = step01(t, 0.2, 0.3) * (1 - step01(t, 0.6, 0.75)); // kayarken gövde kar tümseklerinde sarsılır
      P[I.hy] += Math.abs(Math.sin(time * 27)) * 0.014 * j; P[I.cr] += Math.sin(time * 23) * 0.03 * j; P[F(0, 1)] += Math.abs(Math.sin(time * 19)) * 0.02 * j; P[F(1, 1)] += Math.abs(Math.sin(time * 22)) * 0.03 * j;
    }

    // --- ikincil hareket: tümsek ve iniş emme, fren/hızlanma salınımı, kar titreşimi, kol ataleti ---
    const gnd = 1 - wAir, calm = crashing || launching ? 0.3 : fin ? 0.5 : 1;
    const chat = (Math.sin(time * 23 + seed) * 0.6 + Math.sin(time * 37 + seed * 3) * 0.4) * speed * 0.004 * (s.drift ? 2.2 : 1) * gnd;
    const cx = clamp(spring(comp, 0, aUp * 0.075 + chat, 120, 0.5, dt), -0.06, 0.3);
    const fx = clamp(spring(fore, 0, -aFwd * 0.05, 45, 0.6, dt), -0.22, 0.28);
    P[I.hy] -= cx * calm; P[I.hz] -= cx * 0.35 * calm; P[I.cp] += (cx * 0.6 + fx) * calm; P[I.hp] += (cx * 0.5 + fx * 0.4) * calm; // bacaklar emer, gövde sakin kalır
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

// ---------------- iskelet ----------------
const ARM0 = new THREE.Vector3(0, -Math.SQRT1_2, Math.SQRT1_2); // kolun temel yönü: öne ve aşağı
const GRIP = [0.0, 0.115, -0.05]; // baton sapının avuçtaki yeri (el kemiği uzayı)
// o: { grip, ankleH } başka gövdenin avuç merkezi (el kemiği uzayı) ve ayak bileği yüksekliği
export function createRig(group, model, B, o = {}) {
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
  const ankleH = o.ankleH ?? R.LeftFoot.p.y - 0.02, grip = o.grip || GRIP;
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

  function ik(l, root, target, minD, soft = 0) {
    dir.subVectors(target, root);
    const full = l.la + l.lb, len = dir.length(), da = full * 0.88, ds = full * 0.1;
    // yumuşak uzanma: kol tam açılırken dirsek bir anda kilitlenmez
    const D = clamp(soft && len > da ? lerp(len, da + ds * (1 - Math.exp((da - len) / ds)), soft) : len, minD, full * 0.995); dir.normalize();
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
  const ZA = new THREE.Vector3(0, 0, 1), sho = [0, 0]; // köprücük kemiği kalkışı
  const wrist = [0, 1].map(() => ({ on: false, tw: 0, sw: V() }));
  out.solve = (P, ground, hold, dt = 1 / 60) => {
    out.ground = ground; sho[0] = P[SH(0)]; sho[1] = P[SH(1)];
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
      for (let i = 0; i < 2; i++) { const s = side[i], k = s + 'Shoulder'; R[k].d.copy(qc).multiply(qt.setFromAxisAngle(ZA, (i ? -1 : 1) * sho[i])); carry(k, 'Spine2'); carry(s + 'Arm', k); }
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
      // dirsek yönü: kol öne-aşağı bakarken dirsek geride, aşağıda ve hafif dışta; kol başka yöne döndükçe
      // aynı dönüşle taşınır (dirsek hiçbir yerde bir anda ters dönmez)
      t3.set(sd * P[H(i, 0)], P[H(i, 1)], P[H(i, 2)]).normalize();
      qf.setFromUnitVectors(ARM0, t3);
      pole.set(sd * 0.5, -0.6, -0.6).applyQuaternion(qf).applyQuaternion(qt);
      t2.add(R[a.a].wp); if (ground) t2.y = Math.max(0.07, t2.y);
      if (held && hold.hand === i) {
        skiPoint(hold, grabK); t3.subVectors(grabK, R[a.a].wp).normalize(); grabK.addScaledVector(t3, -0.06); // avuç payı
        t2.lerp(grabK, hold.w);
      }
      const gx = t2.x, gy = t2.y, gz = t2.z;
      ik(a, t1.copy(R[a.a].wp), grabS.copy(t2), 0.16, held && hold.hand === i ? 1 - hold.w : 1);
      if (held && hold.hand === i) out.gap = Math.hypot(R[a.c].wp.x - gx, R[a.c].wp.y - gy, R[a.c].wp.z - gz);
      write(a.a, sk); write(a.b, a.a);
      // el batonu kavrar: ön kol kendi ekseninde döner, bilek sınırlı kadar batona doğru bükülür
      dir.subVectors(R[a.c].wp, R[a.b].wp).normalize();
      pole.set(sd * P[L(i, 0)], P[L(i, 1)], P[L(i, 2)]).normalize();
      const H0 = R[a.c]; H0.d.copy(R[a.b].d);
      t1.set(0, 0, 1).applyQuaternion(H0.q).applyQuaternion(H0.d);
      t2.copy(t1).addScaledVector(dir, -t1.dot(dir)).normalize(); t3.copy(pole).addScaledVector(dir, -pole.dot(dir));
      const pw = Math.min(1, t3.length() * 2); t3.normalize();
      // bilek açıları zamanla yumuşar; ters yöne sıçramasın diye önceki açıya en yakın çözüm seçilir
      const g = wrist[i], kw = g.on ? 1 - Math.exp(-dt * 16) : 1; g.on = true;
      let tw = Math.atan2(hinge.crossVectors(t2, t3).dot(dir), t2.dot(t3));
      if (tw - g.tw > Math.PI) tw -= Math.PI * 2; else if (tw - g.tw < -Math.PI) tw += Math.PI * 2;
      g.tw += (clamp(tw, -1.5, 1.5) * pw - g.tw) * kw; tw = g.tw;
      R[a.b].d.premultiply(qt.setFromAxisAngle(dir, tw * 0.5)); write(a.b, a.a);
      H0.d.premultiply(qt.setFromAxisAngle(dir, tw)); t1.applyQuaternion(qt);
      const an = Math.acos(clamp(t1.dot(pole), -1, 1));
      hinge.crossVectors(t1, pole); if (hinge.lengthSq() > 1e-6) hinge.normalize().multiplyScalar(Math.min(an, 0.7)); else hinge.set(0, 0, 0);
      g.sw.lerp(hinge, kw); const sa = g.sw.length();
      if (sa > 1e-4) H0.d.premultiply(qt.setFromAxisAngle(t3.copy(g.sw).divideScalar(sa), sa));
      write(a.c, a.b);
      out.grip[i].set(sd * grip[0], grip[1], grip[2]).applyQuaternion(H0.q).applyQuaternion(H0.d).add(H0.wp);
    }
  };
  return out;
}
