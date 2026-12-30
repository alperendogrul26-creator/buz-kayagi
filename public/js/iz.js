// Koşu izi: saniyede 10 nokta (yer, yükseklik, yön, hız). Ağdan giden kısa yazıya çevirir ve geri açar; sunucu da bununla okur.
// Her değer bir öncekinin gidişinden tahmin edilir, yalnız aradaki fark yazılır: 60 saniyelik koşu ~4 KB tutar.
export const HZ = 10, ALAN = 5;
export function izPaketle(v) {
  const b = [], n = v.length / ALAN | 0;
  for (let k = 0; k < ALAN; k++) {
    let a = 0, d = 0;
    for (let i = 0; i < n; i++) { const x = v[i * ALAN + k], f = x - a - d; d = x - a; a = x; let z = f < 0 ? -f * 2 - 1 : f * 2; while (z > 127) { b.push(z % 128 + 128); z = Math.floor(z / 128); } b.push(z); }
  }
  let s = ''; const u = Uint8Array.from(b); for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096));
  return n + '.' + btoa(s);
}
export function izAc(t) {
  const m = /^(\d{1,4})\.([A-Za-z0-9+/=]+)$/.exec(t); if (!m) return null;
  let s; try { s = atob(m[2]); } catch (e) { return null; }
  const n = +m[1], v = new Int32Array(n * ALAN); let p = 0;
  for (let k = 0; k < ALAN; k++) {
    let a = 0, d = 0;
    for (let i = 0; i < n; i++) { let z = 0, c = 1, b; do { if (p >= s.length || c > 2 ** 32) return null; b = s.charCodeAt(p++); z += (b & 127) * c; c *= 128; } while (b > 127); d += z % 2 ? -(z + 1) / 2 : z / 2; a += d; v[i * ALAN + k] = a; }
  }
  return p === s.length ? v : null;
}
