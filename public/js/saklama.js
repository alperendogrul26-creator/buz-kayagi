// İnen dosyaları telefonda saklar (sw.js): sonraki açılışta ana ekranın görselleri ağdan yeniden inmez.
let basladi = false;
export function sakla() {
  if (basladi || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  basladi = true;
  const S = navigator.serviceWorker;
  S.register('sw.js', { updateViaCache: 'none' }).then(() => S.ready).then((r) => {
    const L = performance.getEntriesByType('resource').map((x) => x.name).filter((u) => u.startsWith(location.origin) && /[?&]h=/.test(u));
    if (r.active) r.active.postMessage({ sakla: [...new Set(L)] });
  }).catch(() => { /* saklanamadı: dosyalar olağan yoldan iner */ });
}
