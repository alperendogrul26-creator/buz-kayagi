// "Bu anı ölç": yarış duraklatılmışken ekrandaki sahne parça parça yeniden çizilir, her parçanın bu telefonda
// kaç milisaniye tuttuğu ölçülür. Bilgisayardaki ölçüm telefonun ekran kartını göstermediği için var; yalnız deneme sürümünde açılır.
// Her çizimden sonra tek piksel okunur: ekran kartı işini bitirmeden süre durmaz.
import { cev } from './dil.js';

const bekle = (ms = 20) => new Promise((r) => setTimeout(r, ms));

export async function teshis(world, ek, ilerleme) {
  const F = world._sonOdak; if (!F) return null;
  const R = world.renderer, gl = R.getContext(), px = new Uint8Array(4), S = world.scene;
  const ciz = () => world.render(0, F), esle = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const olc = async (n = 10) => { for (let i = 0; i < 3; i++) { ciz(); esle(); } await bekle(); const a = performance.now(); for (let i = 0; i < n; i++) { ciz(); esle(); } return (performance.now() - a) / n; };
  const y1 = (v) => Math.round(v * 10) / 10;
  const pr0 = R.getPixelRatio(), O = { at: Date.now(), ...ek, pr: pr0, boyut: `${gl.drawingBufferWidth}×${gl.drawingBufferHeight}`, kalite: world.quality, yarisKare: world._ar ? y1(world._ar.ema) : 0 };
  world._teshis = true; world._kip = 'yok'; // ölçüm kendi bekler
  const C = world.cizgi, eski = { hiz: C.hiz, ruz: C.ruz, ruzH: C.ruzH, blurS: world.blurS || 0 };
  const sade = () => { C.hiz = 0; C.ruz = C.ruzH = 0; world.blurS = 0; };
  try {
    sade();
    ilerleme(cev('Ölçülüyor: sahnenin tamamı'));
    const taban = O.taban = y1(await olc(14));
    // yalnız komutların verilmesi (ekran kartı beklenmeden): işlemcinin çizim payı
    { for (let i = 0; i < 2; i++) ciz(); const a = performance.now(); for (let i = 0; i < 10; i++) ciz(); O.islemci = y1((performance.now() - a) / 10); esle(); }
    // çözünürlük: süre pikselle mi artıyor?
    ilerleme(cev('Ölçülüyor: çözünürlük'));
    O.cozunurluk = {};
    for (const pr of [...new Set([1, 1.5, 2, world.maxPR])].filter((p) => p <= world.maxPR + 0.01)) { world._setPR(pr); O.cozunurluk[pr] = y1(await olc(8)); }
    world._setPR(pr0); await olc(3);
    // sahne tamamen gizli: geriye son işlem (parlama, kenar yumuşatma, renk) kalır
    { const g = S.children.filter((c) => c.visible); for (const c of g) c.visible = false; O.bos = y1(await olc(8)); for (const c of g) c.visible = true; }
    { const sm = R.shadowMap; sm.autoUpdate = false; O.golgeCizimi = y1(taban - await olc(8)); sm.autoUpdate = true; sm.needsUpdate = true; }
    if (world.composer && world.composer.bloom) { const P = world.composer, b = P.bloom; P.bloom = null; O.parlama = y1(taban - await olc(8)); P.bloom = b; }
    world.blurS = 0.055; O.bulanik = y1(await olc(8) - taban); world.blurS = 0;
    C.hiz = 0.85; C.ruz = C.ruzH = 1; O.cizgi = y1(await olc(8) - taban); sade();
    // parçalar: aynı adı taşıyan ağlar birlikte gizlenir, kazanılan süre yazılır
    const kayakci = new Set(); for (const [, s] of world.skiers) if (s.root) kayakci.add(s.root);
    const G = new Map(), ekle = (ad, o, u) => { let g = G.get(ad); if (!g) G.set(ad, g = { L: [], u: 0 }); g.L.push(o); g.u += u; };
    const ucgen = (o) => { let u = 0; o.traverse((x) => { const g = x.geometry; if (g && (x.isMesh || x.isPoints)) u += (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3 * (x.isInstancedMesh ? x.count : isFinite(g.instanceCount) ? g.instanceCount : 1); }); return u; };
    const gez = (o) => { if (!o.visible) return; if (kayakci.has(o)) { ekle('kayakçılar', o, ucgen(o)); return; }
      if (o.isMesh || o.isPoints || o.isLine) { const m = Array.isArray(o.material) ? o.material[0] : o.material; ekle(o.name || '(' + (m ? m.type.replace('Material', '') : o.type) + ')', o, ucgen(o)); return; }
      if (o.name && o.children.length) { ekle(o.name, o, ucgen(o)); return; }
      for (const c of o.children) gez(c); };
    for (const c of S.children) gez(c);
    O.parcalar = []; let i = 0;
    for (const [ad, g] of G) { ilerleme(cev('Ölçülüyor: parçalar {0}/{1}', ++i, G.size)); for (const o of g.L) o.visible = false; const d = taban - await olc(6); for (const o of g.L) o.visible = true; O.parcalar.push([ad, y1(d), Math.round(g.u / 1000)]); }
    O.parcalar.sort((a, b) => b[1] - a[1]);
    O.tabanSon = y1(await olc(10)); // telefon ısındıysa baştaki ölçümden uzaklaşır
  } finally { Object.assign(C, { hiz: eski.hiz, ruz: eski.ruz, ruzH: eski.ruzH }); world.blurS = eski.blurS; if (R.getPixelRatio() !== pr0) world._setPR(pr0); R.shadowMap.autoUpdate = true; world._teshis = false; world._kip = null; ciz(); }
  try { const gx = gl.getExtension('WEBGL_debug_renderer_info'); O.gpu = String(gl.getParameter(gx ? gx.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 40); } catch (e) { /* yok */ }
  return O;
}

// sonuç ekranı: tek ekran görüntüsüne sığacak kadar sıkı
export async function teshisAc(world, ek) {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:60;background:#0a1a3a;color:#fff;font:600 11px/1.32 ui-monospace,Menlo,monospace;padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));overflow:auto;-webkit-user-select:text;user-select:text;touch-action:pan-y';
  d.innerHTML = `<div id="tsDurum" style="font-size:15px;padding:30px 0;text-align:center"></div>`;
  document.body.appendChild(d);
  const durum = d.firstChild, ilerleme = (t) => { durum.textContent = t; };
  ilerleme(cev('Ölçülüyor…')); await bekle(60);
  let O = null, hata = '';
  try { O = await teshis(world, ek, ilerleme); } catch (e) { hata = String((e && e.message) || e); }
  if (!O) { durum.textContent = hata || cev('Ölçmek için önce bir yarışta duraklat.'); d.onclick = () => d.remove(); return; }
  try { const k = 'buzkayagi_olcum', v = JSON.parse(localStorage.getItem(k)) || {}; (v.teshis ||= []).unshift(O); v.teshis.length = Math.min(v.teshis.length, 3); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* dolu */ }
  const s = (v) => (v > 0 ? '+' : '') + v.toFixed(1);
  const sol = [
    `${cev('SAHNE')} ${O.taban.toFixed(1)} ms  (${cev('sonda')} ${O.tabanSon.toFixed(1)})`,
    `${cev('yarışta kare arası')} ${O.yarisKare.toFixed(1)} ms`,
    `${cev('işlemci (çizim komutları)')} ${O.islemci.toFixed(1)} ms`,
    `${O.kalite} x${O.pr}  ${O.boyut}`, `${O.gpu || ''}`, `${O.harita || ''} ${O.metre || ''} m  ${O.hiz || ''} km/sa`,
    '', cev('ÇÖZÜNÜRLÜK'), ...Object.entries(O.cozunurluk).map(([p, v]) => `  x${p}: ${v.toFixed(1)} ms`),
    '', cev('SON İŞLEM (sahne gizli)') + ` ${O.bos.toFixed(1)} ms`,
    `${cev('gölge çizimi')} ${s(-O.golgeCizimi)}`, O.parlama != null ? `${cev('parlama')} ${s(-O.parlama)}` : '',
    `${cev('hız bulanıklığı açılınca')} ${s(O.bulanik)}`, `${cev('hız + rüzgâr çizgileri açılınca')} ${s(O.cizgi)}`,
  ];
  const sag = [cev('PARÇA GİZLENİNCE KAZANILAN (ms, bin üçgen)'), ...O.parcalar.slice(0, 22).map(([ad, ms, u]) => `  ${ms.toFixed(1).padStart(5)}  ${ad} (${u})`)];
  d.innerHTML = `<div style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap"><pre style="margin:0;font:inherit">${sol.filter((x) => x !== '').join('\n')}</pre><pre style="margin:0;font:inherit">${sag.join('\n')}</pre></div>
    <div style="margin-top:8px;display:flex;gap:10px"><button id="tsKopya" style="font:700 13px system-ui;padding:8px 14px">${cev('Kopyala')}</button><button id="tsKapat" style="font:700 13px system-ui;padding:8px 14px">${cev('Kapat')}</button><span style="align-self:center;opacity:.7">${cev('Bu ekranın görüntüsünü gönder.')}</span></div>`;
  d.querySelector('#tsKapat').onclick = () => d.remove();
  d.querySelector('#tsKopya').onclick = async (e) => { try { await navigator.clipboard.writeText(JSON.stringify(O)); e.target.textContent = cev('Kopyalandı'); } catch (x) { e.target.textContent = cev('Kopyalanamadı'); } };
}

// "Ölçerek devam et" sonucu: oynarken kaydedilen karelerin dökümü
export function kayitGoster(O) {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:60;background:#0a1a3a;color:#fff;font:600 11px/1.32 ui-monospace,Menlo,monospace;padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));overflow:auto;-webkit-user-select:text;user-select:text;touch-action:pan-y';
  document.body.appendChild(d);
  if (!O) { d.textContent = cev('Kayıt alınamadı.'); d.onclick = () => d.remove(); return; }
  try { const k = 'buzkayagi_olcum', v = JSON.parse(localStorage.getItem(k)) || {}; (v.kayit ||= []).unshift(O); v.kayit.length = Math.min(v.kayit.length, 2); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* dolu */ }
  const f = (v) => (v == null ? '-' : v.toFixed(1)), bol = (o) => Object.entries(o).filter(([k]) => k !== 'kare' && k !== 'ara').sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => `  ${f(v).padStart(5)}  ${k}`);
  const sol = [`${cev('KARE KAYDI')}  ${O.kare} ${cev('kare')}  ${O.kalite} x${O.pr}  ${O.boyut}  ${O.hz} Hz`, `${O.gpu || ''}  ${O.harita || ''} ${O.metre || ''} m`,
    `${cev('kare arası')}: ${cev('ort')} ${f(O.ara.ort)}  p95 ${f(O.ara.p95)}  ${cev('en çok')} ${f(O.ara.enCok)} ms`, `${cev('geciken kare')}: ${O.ara.gec20} / ${O.ara.sayi}  (30 ms+: ${O.ara.gec30})`,
    '', cev('ZAMANINDA GELEN KARE (ms)'), ...bol(O.zamaninda), '', cev('GECİKEN KARE (ms)') + ` (${O.gec.kare})`, ...bol(O.gec)];
  const sag = [cev('DENEMELER (geciken %, tur tur)'), ...O.deneme.map((v) => `  %${String(v.gecYuzde).padStart(2)}  [${v.tur.join(' ')}]  ${f(v.ara)} ms  ${cev(v.ad)}${v.gpu ? `  ${cev('ekran kartı')} ${f(v.gpu.ort)} / p95 ${f(v.gpu.p95)} / ${f(v.gpu.enCok)}` : ''}`),
    '', `${cev('koridorda')}: ${f(O.koridor.ara)} ms (${O.koridor.kare})   boost: ${f(O.boost.ara)} ms (${O.boost.kare})   ${cev('düz')}: ${f(O.duz.ara)} ms (${O.duz.kare})`,
    '', cev('EN UZUN KARELER'), ...O.uzun.slice(0, 6).map((u) => '  ' + Object.entries(u).map(([k, v]) => `${k} ${typeof v === 'number' && k !== 'b' ? f(v) : v}`).join('  '))];
  d.innerHTML = `<div style="margin-bottom:8px;display:flex;gap:10px"><button id="tsKopya" style="font:700 13px system-ui;padding:8px 14px">${cev('Kopyala')}</button><button id="tsKapat" style="font:700 13px system-ui;padding:8px 14px">${cev('Kapat')}</button><span style="align-self:center;opacity:.7">${cev('Kopyala deyip sohbete yapıştır.')}</span></div>
    <div style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap"><pre style="margin:0;font:inherit">${sol.join('\n')}</pre><pre style="margin:0;font:inherit">${sag.join('\n')}</pre></div>`;
  d.querySelector('#tsKapat').onclick = () => d.remove();
  d.querySelector('#tsKopya').onclick = async (e) => { try { await navigator.clipboard.writeText(JSON.stringify(O)); e.target.textContent = cev('Kopyalandı'); } catch (x) { e.target.textContent = cev('Kopyalanamadı'); } };
}
