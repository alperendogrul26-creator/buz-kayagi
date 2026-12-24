// İşi parçalara bölme: uzun hazırlıklar üreteç (function*) olarak yazılır, her `yield` ara verilebilecek yerdir.
// Böylece harita, menü açıkken ekran donmadan arka planda kurulur; acele varsa tek seferde de bitirilebilir.
export function bitir(g) { let r; do r = g.next(); while (!r.done); return r.value; }

export const nefes = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// pace(): iki parça arasında beklenecek süre (ms); iptal(): true dönerse iş yarıda bırakılır (undefined döner)
export async function parcali(g, iptal, pace) {
  for (;;) {
    const t = performance.now(), sure = pace() ? 8 : 32; // yükleme ekranı açıkken daha uzun parçalar: daha çabuk biter
    let r;
    do r = g.next(); while (!r.done && performance.now() - t < sure);
    if (r.done) return r.value;
    await nefes(pace());
    if (iptal()) return undefined;
  }
}
