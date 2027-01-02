// Ana menünün açılış görüntüsü (assets/menu.webp yatay, menu_d.webp dikey): oyunun kendi ana menü sahnesinden çekilir.
//   node tools/menu/afis.mjs <lib.mjs yolu> <public klasörü> <çıkış klasörü> d|y     sonra: cwebp ya da PIL ile küçült, tools/surum.py
const [lib, kok, cik, yon] = process.argv.slice(2), { serve, launch, open } = await import(lib), port = yon === 'd' ? 8491 : 8492, s = await serve(kok, port), b = await launch();
const [w, h, dpr] = yon === 'd' ? [402, 874, 2.3] : [874, 402, 1.9], p = await open(b, port, { gfx: 'high', w, h, dpr, lv: {}, set: { lang: 'en' } });
await p.addStyleTag({ content: '@media (orientation:portrait){:root{--ust:59px!important;--alt:30px!important}} @media (orientation:landscape){:root{--sol:62px!important;--sag:62px!important;--alt:21px!important}}' });
await p.waitForFunction(() => { __T.step(16.667); return document.body.classList.contains('canli'); }, null, { timeout: 200000, polling: 40 });
await p.evaluate(async () => { window.__nodraw = true; for (let k = 0; k < 110; k++) { window.__nodraw = k < 108; __T.step(33); if (k % 10 === 0) await new Promise((r) => setTimeout(r, 0)); } });
await p.addStyleTag({ content: '#menu,#denemeBilgi,#poster{opacity:0!important}' }); await p.waitForTimeout(700); await p.screenshot({ path: `${cik}/afis_${yon}.png` }); await b.close(); s.close();
