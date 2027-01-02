// Yayın denetimi: sayfa (index.html) ile kod (js/) birbirini tutuyor mu? Uyuşmazlıkta 1 ile çıkar, yayın iş akışı durur.
// Damgalanmış klasörde (pages.yml):  node --experimental-vm-modules tools/denetim.mjs --damgali public
// Çalışma kopyasında (damgasız):     node --experimental-vm-modules tools/denetim.mjs public
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const K = path.resolve(process.argv.at(-1)), damgali = process.argv.includes('--damgali'), H = [];
const oku = (y) => fs.readFileSync(path.join(K, y), 'utf8'), varMi = (y) => fs.existsSync(path.join(K, y));
const sayfa = oku('index.html').replace(/<!--[\s\S]*?-->/g, ''), J = Object.fromEntries(fs.readdirSync(path.join(K, 'js')).filter((f) => f.endsWith('.js')).sort().map((f) => [f, oku('js/' + f)]));
const damga = (/src="js\/main\.js(?:\?v=(\w+))?"/.exec(sayfa) || [])[1] || '';
if (damgali && !damga) H.push('index.html: main.js damgasız, damga adımı çalışmamış');

// 1. sayfanın çağırdığı dosyalar var mı, hepsi aynı damgayı taşıyor mu
for (const [, ad, v = ''] of sayfa.matchAll(/(?:src|href)="(js\/[\w.]+\.js|style\.css)(?:\?v=(\w+))?"/g)) {
  if (v !== damga) H.push(`index.html: ${ad} damgası ${v || 'yok'}, main.js damgası ${damga || 'yok'}`);
  if (!varMi(ad)) H.push(`index.html: ${ad} dosyası yok`);
}
for (const [, , icerik] of sayfa.matchAll(/<script(\s+defer)?>([\s\S]*?)<\/script>/g)) { try { new vm.Script(icerik); } catch (e) { H.push(`index.html: sayfadaki betikte yazım hatası: ${e.message}`); } }
// 2. sonradan çağrılan dosyalar da damgalı olmalı
const koruma = 'surum.js' in J || /uyum\.js|surum\.js/.test(J['main.js'] || ''), onden = new Set([...sayfa.matchAll(/rel="modulepreload" href="js\/([\w.]+\.js)/g)].map((m) => m[1])), sonradan = new Set();
const satirlar = (s) => s.split('\n').map((x) => x.replace(/(^|\s)\/\/.*$/, ''));
for (const [ad, s] of Object.entries(J)) satirlar(s).forEach((satir, i) => {
  for (const m of satir.matchAll(/\bimport\(\s*['"`]\.\/([\w.]+\.js)['"`]([^)]*)\)/g)) { sonradan.add(m[1]); if (koruma && !/\bEK\b/.test(m[2])) H.push(`js/${ad}:${i + 1}: ${m[1]} damgasız çağrılıyor; import('./${m[1]}' + EK) yaz (js/surum.js)`); }
});
// 3. açılış koruması yerinde mi
if (koruma) {
  const ilk = (f) => (/^import .*/m.exec(J[f] || '') || [''])[0];
  for (const [f, g] of [['main.js', 'uyum.js'], ['dil.js', 'surum.js'], ['uyum.js', 'surum.js']]) if (!ilk(f).includes(`'./${g}`)) H.push(`js/${f}: ilk import ${g} olmalı`);
  if (ilk('surum.js')) H.push('js/surum.js: hiçbir şey import etmemeli');
  if (!/window\.__surum/.test(sayfa)) H.push('index.html: açılış koruması betiği yok');
}
// 4. dosyalar tarayıcıdaki gibi birbirine bağlanır (çalıştırılmaz): yazım hatası, eksik dosya, eksik export burada çıkar
if (vm.SourceTextModule) {
  const harita = JSON.parse((/<script type="importmap">([\s\S]*?)<\/script>/.exec(sayfa) || [, '{"imports":{}}'])[1]).imports, M = new Map();
  const ac = (f) => { if (!M.has(f)) M.set(f, new vm.SourceTextModule(fs.readFileSync(f, 'utf8'), { identifier: path.relative(K, f) })); return M.get(f); };
  const bagla = (ad, m) => {
    let y = ad.split('?')[0]; const k = Object.keys(harita).filter((x) => ad === x || (x.endsWith('/') && ad.startsWith(x))).sort((a, b) => b.length - a.length)[0];
    const f = k ? path.join(K, harita[k].split('?')[0], ad.slice(k.length)) : path.join(K, path.dirname(m.identifier), y);
    if (!k && !/^\.\.?\//.test(y)) throw new Error(`${ad} importmap'te yok`);
    return ac(f);
  };
  for (const g of ['dil.js', 'main.js', ...sonradan]) { try { const m = ac(path.join(K, 'js', g)); if (m.status === 'unlinked') await m.link(bagla); } catch (e) { H.push(`js/${g} bağlanamadı: ${String(e.message).replaceAll(K + '/', '').split('\n')[0]}${(/^(.*?\.js:\d+)/.exec(e.stack || '') || ['', ''])[1] && ` (${(/^(.*?\.js:\d+)/.exec(e.stack))[1]})`}`); } }
  // bağlanan her dosyanın çağırdığı adres: damga ve ön yükleme listesi
  for (const [f, m] of M) for (const ad of m.moduleRequests ? m.moduleRequests.map((x) => x.specifier) : m.dependencySpecifiers) {
    const d = /^\.\/([\w.]+\.js)(?:\?v=(\w+))?$/.exec(ad); if (!d || path.dirname(f) !== path.join(K, 'js')) continue;
    if ((d[2] || '') !== damga) H.push(`js/${path.basename(f)}: ${d[1]} damgası ${d[2] || 'yok'}, main.js damgası ${damga || 'yok'}`);
    if (!onden.has(d[1])) H.push(`js/${path.basename(f)}: ${d[1]} index.html modulepreload listesinde yok`);
  }
} else console.log('::warning::denetim: node --experimental-vm-modules ile çalıştırılmadı, dosyalar bağlanarak denenmedi');
for (const [, y] of (J['dosya.js'] || '').matchAll(/'\.\.\/(vendor\/[\w./-]+)/g)) if (!varMi(y)) H.push(`js/dosya.js: ${y} dosyası yok`);
// 5. kodun $('ad').x diye doğrudan kullandığı öğe sayfada var mı; kodun kurdukları ve aynı satırda önce varlığına bakılanlar sayılmaz
const tum = Object.values(J).join('\n'), kurulan = new Set(), yok = new Map();
for (const r of [/\bid=\\?["']?([\w-]+)/g, /\.id\s*=\s*['"`]([\w-]+)/g, /setAttribute\(['"]id['"],\s*['"`]([\w-]+)/g, /\bid:\s*['"`]([\w-]+)/g]) for (const m of (sayfa + tum).matchAll(r)) kurulan.add(m[1]);
for (const [dosya, s] of Object.entries(J)) { const ham = s.split('\n'); satirlar(s).forEach((satir, i) => {
  if (/denetim-atla/.test(ham[i])) return;
  for (const [, ad] of satir.matchAll(/(?:\$|getElementById)\('([\w-]+)'\)\./g)) if (!kurulan.has(ad) && !new RegExp(`(?:if \\(|&& |\\|\\| |\\(|! ?|\\? )(?:\\$|document\\.getElementById)\\('${ad}'\\)(?!\\.)`).test(satir)) yok.set(ad, `js/${dosya}:${i + 1}`);
}); }
if (yok.size) H.push(`kodun kullandığı ama sayfada olmayan öğe: ${[...yok].map(([a, y]) => `${a} (${y})`).join(', ')}. Bilerekse satırın sonuna // denetim-atla yaz`);

const ad = path.relative('.', K) || '.';
console.log(H.length ? H.map((x) => `${ad}: ${x}`).join('\n') : `${ad}: sayfa ile kod uyumlu (damga ${damga || 'yok'}, ${Object.keys(J).length} dosya)`);
process.exit(H.length ? 1 : 0);
