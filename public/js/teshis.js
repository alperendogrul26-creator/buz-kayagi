// "Bu anı ölç": yarış duraklatılmışken ekrandaki sahne parça parça yeniden çizilir, her parçanın bu telefonda
// kaç milisaniye tuttuğu ölçülür. Bilgisayardaki ölçüm telefonun ekran kartını göstermediği için var; yalnız deneme sürümünde açılır.
import { cev } from './dil.js';

const kare = () => new Promise((r) => requestAnimationFrame(r));

// Ölçüm oyunun kendi temposunda yapılır: ekranın her yenilenişinde tek kare çizilir, bitmesi beklenir ve ekrana verilir.
// (İlk sürüm kareleri arka arkaya, ekrana vermeden çiziyordu; telefon o durumda ekran kartını yavaşlattığı için
// sonuçlar tutarsızdı.) Her parça için kareler sırayla "parça gizli" ve "parça açık" çizilir: fark aynı saniyede ölçülür.
export async function teshis(world, ek, ilerleme) {
  const F = world._sonOdak; if (!F) return null;
  const R = world.renderer, gl = R.getContext(), S = world.scene, y2 = (v) => Math.round(v * 100) / 100;
  const pr0 = R.getPixelRatio(), O = { at: Date.now(), ...ek, golge: world.golge ? (world.golge.hazir ? 4 : 16) : 0, pr: pr0, boyut: `${gl.drawingBufferWidth}×${gl.drawingBufferHeight}`, kalite: world.quality, yarisKare: world._ar ? y2(world._ar.ema) : 0 };
  const C = world.cizgi, eski = { hiz: C.hiz, ruz: C.ruz, ruzH: C.ruzH, p: C.p, blurS: world.blurS || 0, oto: R.info.autoReset };
  world._teshis = true; world._kip = 'bekle'; R.info.autoReset = false;
  // tek kare: [komutların verilmesi ms, ekran kartının bitirmesi ms, çizim sayısı, üçgen]
  const ciz = () => { R.info.reset(); world._teshisIc = true; const a = performance.now(); world.render(0, F); const t = performance.now() - a; world._teshisIc = false; return [t - world._bekleMs, world._bekleMs, R.info.render.calls, R.info.render.triangles]; };
  // ac/kapat sırayla: n çift kare. Dönen: açıkken ve kapalıyken ortalamalar
  const cift = async (ac, kapat, n = 30, isin = 2) => {
    const A = [0, 0, 0, 0], B = [0, 0, 0, 0];
    for (let i = -isin; i < n; i++) {
      await kare(); ac(); const a = ciz(); await kare(); kapat(); const b = ciz();
      if (i >= 0) for (let k = 0; k < 4; k++) { A[k] += a[k] / n; B[k] += b[k] / n; }
    }
    return [A, B];
  };
  const fark = ([A, B]) => ({ gpu: y2(B[1] - A[1]), cpu: y2(B[0] - A[0]), cizim: Math.round(B[2] - A[2]), ucgen: Math.round((B[3] - A[3]) / 1000) });
  try {
    C.hiz = 0; C.ruz = C.ruzH = 0; C.p = 0; world.blurS = 0;
    ilerleme(cev('Ölçülüyor: sahnenin tamamı'));
    { const [A] = await cift(() => {}, () => {}, 40); O.taban = { cpu: y2(A[0]), gpu: y2(A[1]), cizim: Math.round(A[2]), ucgen: Math.round(A[3] / 1000) }; }
    // sahne tamamen gizli: geriye son işlem (parlama, kenar yumuşatma, renk) ve beklemenin kendi süresi kalır
    { const g = S.children.filter((c) => c.visible); const r = await cift(() => { for (const c of g) c.visible = false; }, () => { for (const c of g) c.visible = true; }); O.bos = { cpu: y2(r[0][0]), gpu: y2(r[0][1]) }; }
    const V = [];
    { const sm = R.shadowMap; V.push(['gölge çizimi', fark(await cift(() => { sm.autoUpdate = false; }, () => { sm.autoUpdate = true; sm.needsUpdate = true; }))]); sm.autoUpdate = true; }
    if (world.composer && world.composer.bloom) { const P = world.composer, b = P.bloom; V.push(['parlama', fark(await cift(() => { P.bloom = null; }, () => { P.bloom = b; }))]); P.bloom = b; }
    { const f = fark(await cift(() => { world.blurS = 0; }, () => { world.blurS = 0.055; })); V.push(['hız bulanıklığı', f]); world.blurS = 0; }
    { const f = fark(await cift(() => { C.hiz = 0; C.ruz = C.ruzH = 0; }, () => { C.hiz = 0.85; C.ruz = C.ruzH = 1; })); V.push(['hız ve rüzgâr çizgileri', f]); C.hiz = 0; C.ruz = C.ruzH = 0; }
    // NEDENLER: parça yerinde kalır, yalnız gölgelendiricisinin bir bölümü çıkarılır (ilk kareler derleme içindir, sayılmaz)
    const N = [], neden = async (ad, yalin, tam) => { ilerleme(cev('Ölçülüyor: nedenler {0}', N.length + 1)); try { const f = fark(await cift(yalin, tam, 30, 4)); N.push([ad, f.gpu, f.cpu]); } catch (e) { N.push([ad + ' (ölçülemedi)', 0, 0]); } tam(); };
    {
      const sm = R.shadowMap, gunes = world.sun, P = world.composer, zemin = []; S.traverse((o) => { if (o.isMesh && o.name === 'arazi') zemin.push(o); });
      // gölge haritası çizilmeden: yalnız yüzeylerin gölgeyi okuması (her pikselde 16 okuma)
      // aynı gölge, eski yolla (16 okuma) ve yeni yolla (4 okuma): yeni yolun bu telefondaki kazancı
      if (world.golge && world.golge.hazir) { await neden('gölgeyi süzme: 16 okuma yerine 4', () => { world.golge.kapali = false; }, () => { world.golge.kapali = true; }); world.golge.kapali = false; }
      if (gunes && gunes.castShadow) { sm.autoUpdate = false; await neden('gölgeyi okuma: bütün yüzeyler', () => { gunes.castShadow = false; }, () => { gunes.castShadow = true; }); sm.autoUpdate = true; sm.needsUpdate = true; }
      if (zemin.length) {
        const m0 = zemin[0].material, tak = (m) => () => { for (const z of zemin) z.material = m; };
        await neden('gölgeyi okuma: yalnız zemin', () => { for (const z of zemin) z.receiveShadow = false; }, () => { for (const z of zemin) z.receiveShadow = true; });
        if (world._araziYap && world.quality !== 'low') {
          for (const q of ['mid', 'low']) if (q !== world.quality) { const m = world._araziYap(q); await neden('zemin gölgelendiricisi: ' + (q === 'mid' ? 'Orta' : 'Düşük') + ' hali', tak(m), tak(m0)); m.dispose(); }
        }
        { const m = new m0.constructor({ color: 0xe6eef8, roughness: 1, metalness: 0 }); await neden('zemin gölgelendiricisi: dokusuz, yalnız ışık', tak(m), tak(m0)); m.dispose(); }
      }
      // doku süzmesi: eğik bakılan yüzeyde (zemin) her okuma 8 örneğe kadar çıkar. Ayar doğrudan ekran kartına yazılır, doku yeniden yüklenmez.
      const ax = R.extensions.get('EXT_texture_filter_anisotropic');
      if (ax) {
        const yaz = (L, v) => () => { for (const t of L) { const w = R.properties.get(t).__webglTexture; if (!w) continue; R.state.bindTexture(gl.TEXTURE_2D, w); gl.texParameterf(gl.TEXTURE_2D, ax.TEXTURE_MAX_ANISOTROPY_EXT, v || t.anisotropy); } };
        const A = world.assets, kar = [A.snowDiff, A.snowNor, A.snowRough].filter((t) => t && t.anisotropy > 1), hepsi = new Set();
        S.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k in m) { const t = m[k]; if (t && t.isTexture && !t.isCubeTexture && !t.isRenderTargetTexture && !t.isDepthTexture && t.anisotropy > 1) hepsi.add(t); } });
        if (kar.length) for (const v of [1, 2, 4]) await neden('zemin dokuları: yön süzmesi 8 yerine ' + v, yaz(kar, v), yaz(kar, 0));
        if (kar[1]) { await neden('zemin: yalnız renk ve pürüz dokusu 8 yerine 2', yaz([kar[0], kar[2]].filter(Boolean), 2), yaz(kar, 0)); }
        if (hepsi.size) await neden('bütün dokular: yön süzmesi kapalı (' + hepsi.size + ' doku)', yaz([...hepsi], 1), yaz([...hepsi], 0));
      }
      if (S.environment) { const e = S.environment; await neden('çevre ışığı: bütün yüzeyler', () => { S.environment = null; }, () => { S.environment = e; }); }
      if (P && P.mat) {
        const yap = (t) => { const m = P.mat.clone(); m.uniforms = P.mat.uniforms; m.defines = { ...P.mat.defines, [t]: '' }; return m; }, tak = (m) => () => { P.quad.material = m; };
        for (const [ad, t] of [['son geçiş: kenar yumuşatma', 'OLCUM_DUZ'], ['son geçiş: tümü (yalın kopyaya göre)', 'OLCUM_KOPYA']]) { const m = yap(t); await neden(ad, tak(m), tak(P.mat)); m.dispose(); }
      }
    }
    O.neden = N.sort((a, b) => b[1] - a[1]);
    // çözünürlük kare kare değiştirilemez (her değişim bellek ayırır): blok halinde
    if (pr0 > 1.5) {
      ilerleme(cev('Ölçülüyor: çözünürlük'));
      const blok = async (n) => { let s = 0; for (let i = -3; i < n; i++) { await kare(); const a = ciz(); if (i >= 0) s += a[1] / n; } return s; };
      const a = await blok(14); world._setPR(1.5); const b = await blok(24); world._setPR(pr0); const c = await blok(14);
      V.push(['çözünürlük x' + pr0 + ' yerine x1.5', { gpu: y2((a + c) / 2 - b), cpu: 0, cizim: 0, ucgen: 0 }]);
    }
    // parçalar: aynı adı taşıyan ağlar birlikte gizlenir
    const kayakci = new Set(); for (const [, s] of world.skiers) if (s.root) kayakci.add(s.root);
    const G = new Map(), ekle = (ad, o, u) => { let g = G.get(ad); if (!g) G.set(ad, g = { L: [], u: 0 }); g.L.push(o); g.u += u; };
    const ucgen = (o) => { let u = 0; o.traverse((x) => { const g = x.geometry; if (g && (x.isMesh || x.isPoints)) u += (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3 * (x.isInstancedMesh ? x.count : isFinite(g.instanceCount) ? g.instanceCount : 1); }); return u; };
    const gez = (o) => { if (!o.visible) return; if (kayakci.has(o)) { ekle('kayakçılar', o, ucgen(o)); return; }
      if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { const m = Array.isArray(o.material) ? o.material[0] : o.material; ekle(o.name || '(' + (o.isSprite ? 'Sprite' : m ? m.type.replace('Material', '') : o.type) + ')', o, ucgen(o)); return; }
      if (o.name && o.children.length) { ekle(o.name, o, ucgen(o)); return; }
      for (const c of o.children) gez(c); };
    for (const c of S.children) gez(c);
    // en çok üçgen ya da en çok ağ taşıyan 17 parça tek tek, kalanı birlikte
    const KAC = 30, sira = [...G].sort((a, b) => (b[1].u + b[1].L.length * 2000) - (a[1].u + a[1].L.length * 2000)), tek = sira.slice(0, KAC), kalan = sira.slice(KAC).flatMap(([, g]) => g.L);
    if (kalan.length) tek.push(['(kalan ' + (sira.length - KAC) + ' parça)', { L: kalan }]);
    let i = 0;
    for (const [ad, g] of tek) { ilerleme(cev('Ölçülüyor: parçalar {0}/{1}', ++i, tek.length)); V.push([ad, fark(await cift(() => { for (const o of g.L) o.visible = false; }, () => { for (const o of g.L) o.visible = true; }, 24))]); for (const o of g.L) o.visible = true; }
    O.parcalar = V.map(([ad, f]) => [ad, f.gpu, f.cpu, f.cizim, f.ucgen]).sort((a, b) => (b[1] + b[2]) - (a[1] + a[2]));
    { const [A] = await cift(() => {}, () => {}, 20); O.tabanSon = { cpu: y2(A[0]), gpu: y2(A[1]) }; } // baştaki ölçümden uzaksa telefonun durumu değişmiştir
  } finally { Object.assign(C, { hiz: eski.hiz, ruz: eski.ruz, ruzH: eski.ruzH, p: eski.p }); world.blurS = eski.blurS; if (R.getPixelRatio() !== pr0) world._setPR(pr0); R.shadowMap.autoUpdate = true; R.info.autoReset = eski.oto; world._teshis = false; world._kip = null; world.render(0, F); }
  try { const gx = gl.getExtension('WEBGL_debug_renderer_info'); O.gpu = String(gl.getParameter(gx ? gx.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 40); } catch (e) { /* yok */ }
  return O;
}

// sonuç ekranı; ölçüm sürerken sahne görünür kalır (ekrana verilen kare ölçülüyor), yalnız küçük bir şerit çıkar
export async function teshisAc(world, ek) {
  const serit = document.createElement('div');
  serit.style.cssText = 'position:fixed;left:50%;top:calc(6px + env(safe-area-inset-top));transform:translateX(-50%);z-index:61;background:#0a1a3a;color:#fff;font:700 13px system-ui;padding:6px 14px;border-radius:10px;pointer-events:none';
  document.body.appendChild(serit);
  const ilerleme = (m) => { serit.textContent = m + ' · ' + cev('telefonu bırakma, 55 sn'); };
  ilerleme(cev('Ölçülüyor…'));
  let O = null, hata = '';
  try { O = await teshis(world, ek, ilerleme); } catch (e) { hata = String((e && e.message) || e); }
  serit.remove();
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:60;background:#0a1a3a;color:#fff;font:600 11px/1.32 ui-monospace,Menlo,monospace;padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));overflow:auto;-webkit-user-select:text;user-select:text;touch-action:pan-y';
  document.body.appendChild(d);
  if (!O) { d.textContent = hata || cev('Ölçmek için önce bir yarışta duraklat.'); d.onclick = () => d.remove(); return; }
  try { const k = 'buzkayagi_olcum', v = JSON.parse(localStorage.getItem(k)) || {}; (v.teshis ||= []).unshift(O); v.teshis.length = Math.min(v.teshis.length, 3); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* dolu */ }
  const f = (v) => (v > 0 ? '+' : '') + v.toFixed(1);
  const sol = [`${cev('SAHNE')}: ${cev('komut')} ${O.taban.cpu.toFixed(1)} + ${cev('ekran kartı')} ${O.taban.gpu.toFixed(1)} ms  (${cev('sonda')} ${O.tabanSon.cpu.toFixed(1)} + ${O.tabanSon.gpu.toFixed(1)})`,
    `${O.taban.cizim} ${cev('çizim')}, ${O.taban.ucgen} ${cev('bin üçgen')}`, `${cev('sahne gizli')}: ${O.bos.cpu.toFixed(1)} + ${O.bos.gpu.toFixed(1)} ms`,
    `${cev('yarışta kare arası')} ${O.yarisKare.toFixed(1)} ms`, `${O.kalite} x${O.pr}  ${O.boyut}`, `${O.gpu || ''}`, `${O.harita || ''} ${O.metre || ''} m  ${O.hiz || ''} km/sa`];
  const sag = [...(O.neden && O.neden.length ? [cev('NEDEN: bu bölüm çıkınca kazanılan (ekran kartı ms, komut ms)'), ...O.neden.map(([ad, g, c]) => `  ${f(g).padStart(5)} ${f(c).padStart(5)}  ${cev(ad)}`), ''] : []), cev('PARÇA KAPANINCA KAZANILAN: ekran kartı ms, komut ms, çizim, bin üçgen'), ...O.parcalar.map(([ad, g, c, n, u]) => `  ${f(g).padStart(5)} ${f(c).padStart(5)} ${String(n).padStart(4)} ${String(u).padStart(4)}  ${cev(ad)}`)];
  d.innerHTML = `<div style="margin-bottom:8px;display:flex;gap:10px"><button id="tsKopya" style="font:700 13px system-ui;padding:8px 14px">${cev('Kopyala')}</button><button id="tsKapat" style="font:700 13px system-ui;padding:8px 14px">${cev('Kapat')}</button><span style="align-self:center;opacity:.7">${cev('Kopyala deyip sohbete yapıştır.')}</span></div>
    <div style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap"><pre style="margin:0;font:inherit">${sol.join('\n')}</pre><pre style="margin:0;font:inherit">${sag.join('\n')}</pre></div>`;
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
  const sag = [cev('DENEMELER (geciken %, kaçan %, tur tur)'), ...O.deneme.map((v) => `  %${String(v.gecYuzde).padStart(2)}  %${v.kacan}  [${v.tur.join(' ')}]  ${f(v.ara)} ms  ${cev(v.ad)}${v.gpu ? `  ${cev('ekran kartı')} ${f(v.gpu.ort)} / p95 ${f(v.gpu.p95)} / ${f(v.gpu.enCok)}` : ''}`),
    '', `${cev('koridorda')}: ${f(O.koridor.ara)} ms (${O.koridor.kare})   boost: ${f(O.boost.ara)} ms (${O.boost.kare})   ${cev('düz')}: ${f(O.duz.ara)} ms (${O.duz.kare})`,
    ...(O.rakip ? ['', cev('GÖRÜNEN RAKİBE GÖRE (geciken %, kare arası, kod, ekran kartı)'), ...[['yok', 'rakip yok'], ['bir', 'bir rakip'], ['cok', 'iki ya da daha çok']].map(([k, ad]) => { const v = O.rakip[k]; return `  %${String(v.gecYuzde).padStart(4)}  ${f(v.ara)} ms  ${f(v.cagri)}  ${v.gpu == null ? '-' : f(v.gpu)}  ${cev(ad)} (${v.kare})`; })] : []),
    ...(O.yukleme ? ['', `${cev('ağaç verisi yüklenen karelerde geciken')}: %${O.yukleme.var.gecYuzde} (${O.yukleme.var.kare})   ${cev('yüklemesiz')}: %${O.yukleme.yok.gecYuzde} (${O.yukleme.yok.kare})`] : []),
    '', cev('EN UZUN KARELER'), ...O.uzun.slice(0, 6).map((u) => '  ' + Object.entries(u).map(([k, v]) => `${k} ${typeof v === 'number' && k !== 'b' ? f(v) : v}`).join('  '))];
  d.innerHTML = `<div style="margin-bottom:8px;display:flex;gap:10px"><button id="tsKopya" style="font:700 13px system-ui;padding:8px 14px">${cev('Kopyala')}</button><button id="tsKapat" style="font:700 13px system-ui;padding:8px 14px">${cev('Kapat')}</button><span style="align-self:center;opacity:.7">${cev('Kopyala deyip sohbete yapıştır.')}</span></div>
    <div style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap"><pre style="margin:0;font:inherit">${sol.join('\n')}</pre><pre style="margin:0;font:inherit">${sag.join('\n')}</pre></div>`;
  d.querySelector('#tsKapat').onclick = () => d.remove();
  d.querySelector('#tsKopya').onclick = async (e) => { try { await navigator.clipboard.writeText(JSON.stringify(O)); e.target.textContent = cev('Kopyalandı'); } catch (x) { e.target.textContent = cev('Kopyalanamadı'); } };
}
