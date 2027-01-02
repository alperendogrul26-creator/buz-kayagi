// Ana menü filminin ilk karesi, kayakçısız: her bölümün kendi menü yeri (assets/afis/<bölüm>_d.webp dik, _y.webp yatay). Sahne hazır olana kadar
// bu görüntü durur, film onun üstünden başlar. Pist, menü kamerası, ışık ya da zemin değişirse yeniden çek:
//   node tools/menu/ilk_kare.mjs <lib.mjs yolu> <public klasörü> <çıkış klasörü> <port> <bölüm no ...>   (İngilizce için başına DIL=en)   sonra: python3 tools/menu/ilk_kare.py <çıkış klasörü>
const [lib, kok, cik, port, ...N] = process.argv.slice(2), { serve, launch, open } = await import(lib), s = await serve(kok, +port), b = await launch();
const DIL = process.env.DIL || 'tr', ID = (await import('node:fs')).readFileSync(`${kok}/js/levels.js`, 'utf8').match(/^ {2}L\('\w+'/gm).map((x) => x.slice(5, -1));
for (const n of N) {
  const lv = {}; /* hazırlık küçük pencerede: hızlı */ ID.slice(0, +n).forEach((i) => { lv[i] = { done: true, y: 7 }; });
  const p = await open(b, +port, { gfx: 'high', w: 92, h: 200, dpr: 2.3, lv, set: { lang: DIL } });
  await p.addStyleTag({ content: '@media (orientation:portrait){:root{--ust:59px!important;--alt:30px!important}} @media (orientation:landscape){:root{--sol:62px!important;--sag:62px!important;--alt:21px!important}}' });
  await p.waitForFunction(() => { __T.step(16.667); return document.body.classList.contains('canli'); }, null, { timeout: 90000, polling: 30 });
  await p.addStyleTag({ content: '#menu,#denemeBilgi,#poster,#jenerik{opacity:0!important;transition:none!important}' });
  await p.evaluate(() => { const W = __game.world, u = W.updateSkier; W.updateSkier = function (id, ...a) { if (id !== '__preview') return u.call(this, id, ...a); this.skiers.get(id).root.visible = false; }; });
  for (const [ek, w, h] of [['d', 402, 874], ['y', 874, 402]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
    await p.evaluate(async () => { const W = __game.world; for (let k = 0; k < 4; k++) { W.menuBasla(); if (W.snow) W.snow.visible = false; window.__nodraw = k < 2; __T.step(16.667); await new Promise((r) => setTimeout(r, 30)); } });
    await p.screenshot({ path: `${cik}/${ID[n]}_${ek}${DIL === 'en' ? '_en' : ''}.png` });
  }
  console.log(ID[n]); await p.context().close();
}
await b.close(); s.close();
