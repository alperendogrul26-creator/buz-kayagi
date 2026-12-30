// uzak ağaç kartlarını oyunun kendi 3D ladinlerinden pişirir: node agacbak.mjs <public> <port> <çıktı.png>
import { serve, launch, open } from '/tmp/rutin/lib.mjs'; import fs from 'fs'; const [kok, port, cikti] = process.argv.slice(2); const s = await serve(kok, +port), b = await launch(); const p = await open(b, +port, { gfx: 'high', w: 400, h: 200, q: '?boru=0&gost=0&ac=duvar' }); p.setDefaultTimeout(100000);
await p.waitForFunction(() => window.__game && window.__game.world.assets.ready, null, { polling: 200 });
const R = await p.evaluate(async (KARE) => { const THREE = await import('three'), A = __game.world.assets; const W = 512 * 2, H = 1024 * 2; const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H, false); r.setClearColor(0, 0); r.toneMapping = THREE.NoToneMapping; const out = [];
  const pair = [A.firGeos[0], A.firGeos[1], A.firGeos[2]];
  for (let t = 0; t < 3; t++) for (let v = 0; v < 2; v++) { const sc = new THREE.Scene(); const fo = A.fir.foliage.clone(); fo.onBeforeCompile = A.fir.foliage.onBeforeCompile; fo.defines = { ...A.fir.foliage.defines }; delete fo.defines.FIR_SWAY; fo.alphaTest = 0.36; fo.color.setRGB(1, 1, 1); const f = new THREE.Mesh(pair[t].foliage, fo), g = new THREE.Mesh(pair[t].trunk, A.fir.trunk); sc.add(f, g);
    // her yönden gelen yumuşak gök ışığı + yukarı-önden zayıf güneş: kart her saatte kullanılabilir
    sc.add(new THREE.HemisphereLight(0xe8f1ff, 0x54687e, 2.9)); const d = new THREE.DirectionalLight(0xffffff, 0.8); d.position.set(v ? 4 : 1.6, 5, v ? -1.6 : 4); sc.add(d);
    const F = KARE.f[t], w = F * 0.64, c = new THREE.OrthographicCamera(-w / 2, w / 2, F + KARE.b[t], KARE.b[t], 0.1, 60); if (v) c.position.set(30, 0, 0); else c.position.set(0, 0, 30); c.lookAt(0, 0, 0); r.render(sc, c); out.push(r.domElement.toDataURL('image/png')); }
  return out; }, { f: JSON.parse(process.env.FRAME), b: JSON.parse(process.env.BOTTOM) });
R.forEach((u, i) => fs.writeFileSync(`${cikti}${i}.png`, Buffer.from(u.split(',')[1], 'base64'))); await b.close(); s.close();
