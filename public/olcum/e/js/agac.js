// Karlı çam ağaçları: her dal, tepeden çekilmiş gerçek iğneli ve kar öbekli dal dokusuyla (tools/cevre/dal.py) kaplı, ortası sırtlı, sarkık bir karttır.
// Yandan bakınca ince bıçak gibi görünmez; kar dalın üstünde kalır, altı koyudur.
import * as THREE from 'three';

const rng = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

// Dönen: { foliage, trunk }. aSnow: iç gölge (gövdeye yakın ve alttaki dallar koyu)
export function buildLadin(seed, H = 10, kind = 'fir', detay = 1) {
  const pine = kind === 'pine', young = kind === 'young', r = rng(seed * 7919 + 29), P = [], N = [], U = [], S = [], I = [];
  const d = new THREE.Vector3(), yn = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3();
  // a: yön, len: boy, e0: kökteki eğim, eg: uca doğru bükülme, satir: dokudaki dal, gol: iç gölge
  const dal = (y, a, len, e0, eg, satir, gol, cadir = 0.55, uc = [0, 0.42, 1], gen = 1) => {
    const b = P.length / 3, cx = Math.cos(a), cz = Math.sin(a), ters = r() < 0.5 ? 1 : -1; yn.set(-cz, 0, cx);
    for (const u of uc) {
      const R = 0.05 + u * len * Math.cos(e0 + eg * u * 0.5), Y = y + u * len * Math.sin(e0 + eg * u * 0.5), hw = len * 0.265 * gen, e = e0 + eg * u; d.set(cx * Math.cos(e), Math.sin(e), cz * Math.cos(e));
      for (const k of [-1, 0, 1]) {
        P.push(cx * R + yn.x * hw * k, Y - Math.abs(k) * hw * cadir, cz * R + yn.z * hw * k);
        n.set(cx * 0.62 + yn.x * k * 0.42, 0.74, cz * 0.62 + yn.z * k * 0.42).normalize(); N.push(n.x, n.y, n.z);
        U.push(0.02 + u * 0.965, 1 - (satir + 0.5 + k * ters * 0.485) / 3); S.push(gol * (0.42 + 0.58 * Math.min(1, u * 1.5)));
      }
    }
    for (let j = 0; j < uc.length - 1; j++) for (let k = 0; k < 2; k++) { const q = b + j * 3 + k; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
  };
  if (pine) { // sarıçam: altı çıplak gövde, dal uçlarında tepe tepe yayvan öbekler
    for (let y = H * 0.4, k = 0; y < H * 0.96; y += H * 0.047 / detay, k++) {
      const f = (y / H - 0.4) / 0.56, nb = 4, cr = Math.sqrt(Math.max(0.06, Math.sin(Math.min(1, f * 0.9 + 0.16) * 2.9)));
      for (let i = 0; i < nb; i++) { const a = k * 2.4 + i / nb * 6.283 + (r() - 0.5) * 0.7; dal(y, a, H * 0.235 * cr * (0.7 + r() * 0.55) + 0.4, 0.12 - r() * 0.55, -0.2 - r() * 0.3, 2, 0.62 + 0.38 * f, 0.55); }
    }
    for (let i = 0; i < 4; i++) dal(H * 0.93, i * 1.57 + r(), H * 0.09, 0.85, -0.5, 2, 1, 0.3);
  } else {
    const R0 = H * (young ? 0.27 : 0.285), bas = H * (young ? 0.04 : 0.085), adim = H * (young ? 0.07 : 0.041) / detay;
    for (let y = bas, k = 0; y < H * 0.95; k++) {
      const f = (y - bas) / (H - bas), nb = Math.max(4, Math.round(7 - f * 3)), of = k * 1.1 + r();
      for (let i = 0; i < nb; i++) {
        const a = of + i / nb * 6.283 + (r() - 0.5) * 0.45, len = (R0 * Math.pow(1 - f, 0.84) + 0.34) * (0.8 + r() * 0.34), sark = (young ? -0.14 : -0.36) + f * 0.2;
        dal(y + (r() - 0.5) * adim * 0.7, a, len, sark + (r() - 0.5) * 0.14, -0.26 + f * 0.2 + r() * 0.24, r() < 0.5 ? 0 : 1, 0.62 + 0.38 * f + (r() - 0.5) * 0.12, 0.66 - f * 0.1, f > 0.78 ? [0, 1] : undefined);
      }
      for (let i = 0; i < 3 && f < 0.86; i++) dal(y + adim * 0.45, of + 0.5 + i * 2.094 + r() * 0.5, (R0 * Math.pow(1 - f, 0.84) + 0.3) * 0.62, -0.62 - r() * 0.2, -0.2, r() < 0.5 ? 0 : 1, 0.5 + 0.3 * f, 0.5, [0, 1], 1.35); // gövdeyi örten iç dallar
      y += adim * (0.85 + r() * 0.3) * (1 - f * 0.5);
    }
    for (let i = 0; i < 4; i++) dal(H * (0.925 + i * 0.008), i * 1.57 + 0.4, H * 0.085, 1.2, 0.2, i % 2, 1, 0.1, [0, 1], 0.5); // tepe sürgünü
  }
  const foliage = new THREE.BufferGeometry();
  foliage.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); foliage.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); foliage.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); foliage.setAttribute('aSnow', new THREE.Float32BufferAttribute(S, 1));
  { const v = (i) => new THREE.Vector3(P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2]), a = v(0), c = v(1).sub(a).cross(v(2).sub(a)); if (c.y < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
  foliage.setIndex(I); foliage.computeBoundingSphere();
  const trunk = new THREE.CylinderGeometry(pine ? 0.07 : 0.03, H * (pine ? 0.022 : 0.018), H * 0.95, 8, 1, true).translate(0, H * 0.475 - 0.3, 0), tu = trunk.attributes.uv;
  for (let i = 0; i < tu.count; i++) tu.setXY(i, tu.getX(i) * 2, tu.getY(i) * H * 0.4);
  return { foliage, trunk };
}
