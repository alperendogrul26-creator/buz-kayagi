// Titreşim. Android tarayıcıda doğrudan, iPhone'da yalnız uygulama (Capacitor Haptics) içinde çalışır; Safari'de titreşim yoktur.
let acik = true;
export const titresimAc = (v) => { acik = v; };
// ms: süre ya da [süre, ara, süre]; 40 ms altı hafif, 80 ms altı orta, üstü sert vuruş sayılır
export function titre(ms) {
  if (!acik) return;
  const H = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
  if (H) { const m = Math.max(...[ms].flat()); H.impact({ style: m < 40 ? 'LIGHT' : m < 80 ? 'MEDIUM' : 'HEAVY' }).catch(() => {}); return; }
  if (navigator.vibrate) navigator.vibrate(ms);
}
