// Mağaza ekranı (parçalı kayakçı): dokuz yuva, hazır takımlar, çıkartmalar ve her eşyanın kendi renkleri.
// Dokunulan eşya kayakçıya hemen takılır. Geliştirme aşamasında bütün eşyalar açık, hiçbir şey altın ya da para istemiyor.
import { ESYA, YUVALAR, SEVIYE, CAM, PALET, TAKIMLAR, takimAc, gorunum, bul } from './esya.js';
import { STICKERS, lookOf, saveProfile } from './profile.js';
import { createKutu } from './kutu.js';
import { cev } from './dil.js';
import { ik } from './simge.js';
import { FIYAT, sahip, satinAl } from './ekonomi.js';

const $ = (id) => document.getElementById(id);
const SURUM = new URL(import.meta.url).search, RESIM = (y, id) => `assets/takim/kucuk/${y}_${id}.webp${SURUM}`;
const SEKME = ['takim', ...YUVALAR, 'cikartma'];
const AD = { takim: 'Takımlar', cikartma: 'Çıkartma', ...Object.fromEntries(YUVALAR.map((y) => [y, ESYA[y].ad])) };
// önizleme kamerası: [uzaklık, baktığı yükseklik (kayakçı boyuna göre metre), kayakçının dönüşü, ortalanacak kemikler]
// Kayakçı öne eğik durur: yakın planda başı ve elleri gövde ekseninde değildir, kamera eksene bakınca kenara kaçarlar.
const KAM = { takim: [1.14, 0.98, 0.1], kask: [0.42, 2.12, 0.1, ['Head']], gozluk: [0.36, 2.12, 0.35, ['Head']], maske: [0.4, 1.98, 0.35, ['Head']], mont: [0.62, 1.6, 0.2, ['Spine2']], pantolon: [0.66, 0.85, 0], eldiven: [0.5, 1.32, 0.3, ['LeftHand', 'RightHand']], bot: [0.44, 0.25, -0.3], kayak: [0.85, 0.35, 0.9], baton: [0.9, 0.95, 0.4], cikartma: [0.44, 2.1, -0.8, ['Head']] };

export function createGardirop({ profile, world, sfx, getColor, onChange }) {
  let sek = 'takim', acik = false, bolum = 0, kaydet = 0;
  const G = profile.gard, look = () => lookOf(profile);
  const secili = (y) => bul(y, G.equip[y]);
  const anahtar = (y) => y + ':' + secili(y).id;

  const goster = () => {
    world.setPreview(look(), getColor(), true);
    const A = world.assets;
    if (!A.ready) A.promise.then(() => { if (acik) { world.setPreview(look(), getColor(), true); render(); yakin(); } });
  };
  // yakın plan modelleri ilk açılışta iner; gelince kayakçı ayrıntılı hâliyle yenilenir
  const yakin = () => { const T = world.assets.takim; if (T && !T.yakin) T.yakinYukle().then((ok) => { if (ok && acik) world.setPreview(look(), getColor(), true); }); };
  const kamera = (y) => { [world.prevZoomT, world.prevLookT] = KAM[y]; world.prevRotT = KAM[y][2]; world.prevOdak = KAM[y][3] || null; };
  // renk kaydırırken her adımda kayıt ve ağ mesajı gitmesin
  const degisti = () => { goster(); clearTimeout(kaydet); kaydet = setTimeout(() => { kaydet = 0; saveProfile(profile); onChange(); }, 250); };
  const simdiKaydet = () => { if (kaydet) { clearTimeout(kaydet); kaydet = 0; saveProfile(profile); onChange(); } };

  const kart = (kod, resim, ad, sev, on, fiyat) => `<button class="kart${on ? ' on' : ''}" data-k="${kod}" style="--sev:${SEVIYE[sev][1]}"><img src="${resim}" alt="" loading="lazy" draggable="false"><span>${ad}</span>${fiyat ? `<em>${fiyat}</em>` : ''}</button>`;

  function render() {
    $('shopGold').textContent = profile.gold;
    const T = $('shopTabs'), L = $('shopList'), C = $('shopColors'), kay = T.scrollLeft;
    T.innerHTML = SEKME.map((y) => `<button data-t="${y}" class="${y === sek ? 'on' : ''}">${y === 'takim' ? `<i>${ik('takim')}</i>` : y === 'cikartma' ? `<i>${ik('cikartma')}</i>` : `<img src="${RESIM(y, secili(y).id)}" alt="" draggable="false">`}${cev(AD[y])}</button>`).join('');
    T.scrollLeft = kay;
    for (const b of T.children) b.onclick = () => { if (sek === b.dataset.t) return; sek = b.dataset.t; bolum = 0; kamera(sek); render(); L.scrollTop = 0; $('shop').querySelector('.shopPanel').scrollTop = 0; };
    const on = T.querySelector('.on'); if (on && (on.offsetLeft < T.scrollLeft || on.offsetLeft + on.offsetWidth > T.scrollLeft + T.clientWidth)) T.scrollLeft = on.offsetLeft - 40;
    L.className = 'raf'; C.innerHTML = '';
    if (sek === 'takim') return takimlar(L);
    if (sek === 'cikartma') return cikartmalar(L);
    L.innerHTML = ESYA[sek].items.map((e) => kart(e.id, RESIM(sek, e.id), cev(e.ad), e.sev, e.id === secili(sek).id, sahip(profile, sek, e) ? 0 : FIYAT[e.sev])).join('');
    for (const b of L.children) b.onclick = () => { if (G.equip[sek] === b.dataset.k) return; const e = bul(sek, b.dataset.k); if (!sahip(profile, sek, e) && !satinAl(profile, sek, e)) return b.classList.add('yetmez'); G.equip[sek] = b.dataset.k; bolum = 0; render(); degisti(); };
    renkler(C);
  }

  function takimlar(L) {
    const ayni = (t) => YUVALAR.every((y) => { const s = t[y]; return s.id === G.equip[y] && String(s.c || '') === String(G.renk[y + ':' + s.id] || ''); });
    L.innerHTML = Object.entries(TAKIMLAR).map(([ad, t]) => { const a = takimAc(t), sev = Math.max(...YUVALAR.map((y) => bul(y, a[y].id).sev)); return kart(ad, RESIM('kask', a.kask.id), cev(ad), sev, ayni(a)); }).join('');
    for (const b of L.children) b.onclick = () => { const a = takimAc(TAKIMLAR[b.dataset.k]); for (const y of YUVALAR) { G.equip[y] = a[y].id; const k = y + ':' + a[y].id; if (a[y].c) G.renk[k] = a[y].c; else delete G.renk[k]; } render(); degisti(); };
    $('shopColors').innerHTML = `<p class="small">${cev('Takımın her parçası sonradan ayrı ayrı değişir, her parçanın rengi de değişir.')}</p><div class="renkAlt"><button data-r="1">${ik('karistir')}${cev('Rastgele karıştır')}</button></div>`;
    $('shopColors').querySelector('[data-r]').onclick = () => {
      const sec = (l) => l[Math.floor(Math.random() * l.length)];
      for (const y of YUVALAR) { const e = sec(ESYA[y].items); G.equip[y] = e.id; delete G.renk[y + ':' + e.id]; }
      render(); degisti();
    };
  }

  function renkler(C) {
    const e = secili(sek), k = anahtar(sek), simdi = gorunum(look().g, getColor())[sek].c, ch = e.ch.map((ad, i) => [ad, i]).filter(([ad]) => ad);
    if (!ch.some(([, i]) => i === bolum)) bolum = ch[0][1];
    const cam = (h) => { const [, a, b, c] = CAM[h]; return `linear-gradient(90deg,${a},${b} 50%,${c})`; }, lens = sek === 'gozluk' && bolum === 1;
    const dolgu = (i) => (sek === 'gozluk' && i === 1 ? cam(simdi[i]) : simdi[i]);
    const bas = `<button class="sw def" data-v="1" title="${cev('Kendi renkleri')}"${G.renk[k] ? '' : ' disabled'}>↺</button>`;
    C.innerHTML = `<div class="bolum">${ch.map(([ad, i]) => `<button data-b="${i}" class="${i === bolum ? 'on' : ''}"><i style="background:${dolgu(i)}"></i>${cev(ad)}</button>`).join('')}</div><div class="swatches">${bas}`
      + (lens ? Object.keys(CAM).map((h) => `<button class="sw${simdi[1] === h ? ' on' : ''}" data-c="${h}" style="background:${cam(h)}" title="${cev(CAM[h][0])}"></button>`).join('')
        : PALET.map((h) => `<button class="sw${simdi[bolum] === h ? ' on' : ''}" data-c="${h}" style="background:${h}" aria-label="${h}"></button>`).join('') + `<label class="sw ozel" title="${cev('Başka renk')}"><input type="color" value="${simdi[bolum]}"></label>`)
      + '</div>';
    const boya = (h, ciz = true) => { const c = (G.renk[k] || [null, null, null]).slice(); c[bolum] = h; G.renk[k] = c; if (ciz) render(); degisti(); };
    for (const b of C.querySelectorAll('[data-b]')) b.onclick = () => { bolum = +b.dataset.b; render(); };
    for (const b of C.querySelectorAll('[data-c]')) b.onclick = () => boya(b.dataset.c);
    const o = C.querySelector('input'); if (o) { o.oninput = () => boya(o.value, false); o.onchange = () => render(); }
    C.querySelector('[data-v]').onclick = () => { delete G.renk[k]; render(); degisti(); };
  }

  function cikartmalar(L) {
    L.className = 'raf cik';
    const ap = profile.applied, var_ = (n, id) => (ap[n] || []).includes(id);
    L.innerHTML = STICKERS.map((s) => `<div class="kart cik${var_('helmet', s.id) || var_('skis', s.id) ? ' on' : ''}"><b>${s.e}</b><span>${cev(s.name)}</span><div><button data-n="helmet" data-s="${s.id}" class="${var_('helmet', s.id) ? 'on' : ''}">${cev('Kask')}</button><button data-n="skis" data-s="${s.id}" class="${var_('skis', s.id) ? 'on' : ''}">${cev('Kayak')}</button></div></div>`).join('');
    for (const b of L.querySelectorAll('[data-n]')) b.onclick = () => {
      const l = ap[b.dataset.n] || (ap[b.dataset.n] = []), i = l.indexOf(b.dataset.s);
      if (i >= 0) l.splice(i, 1); else { if (l.length >= 3) l.shift(); l.push(b.dataset.s); }
      kamera(b.dataset.n === 'skis' ? 'kayak' : 'cikartma');
      render(); degisti();
    };
    $('shopColors').innerHTML = `<p class="small">${cev('Kaska ve kayaklara en çok üçer çıkartma yapışır.')}${secili('kask').sekil === 'pelus' ? cev(' Tüylü kasklarda çıkartma tüyün altında kalır.') : ''}</p>`;
  }

  const kutu = createKutu({ profile, world, sfx, tak: (y, id) => { G.equip[y] = id; sek = y; bolum = 0; kamera(y); render(); degisti(); } });
  $('shopKutu').onclick = () => kutu.show();

  // kayakçıyı parmakla/fareyle döndür (panelin dışında sürükle)
  const scr = $('shop');
  let drag = null;
  scr.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.shopPanel')) return;
    drag = { x: e.clientX, t: performance.now() }; world.prevVel = 0; world.prevRotT = null;
    scr.setPointerCapture?.(e.pointerId);
  });
  scr.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, now = performance.now(), dtm = Math.max(1, now - drag.t);
    world.prevRot = (world.prevRot || 0) + dx * 0.012; world.prevVel = (dx * 0.012) / (dtm / 1000) * 0.6;
    drag.x = e.clientX; drag.t = now;
  });
  const birak = () => { if (drag && performance.now() - drag.t > 80) world.prevVel = 0; drag = null; };
  scr.addEventListener('pointerup', birak); scr.addEventListener('pointercancel', birak);

  return {
    get open() { return acik; },
    show() { acik = true; $('shop').classList.add('gard'); kamera(sek); render(); goster(); if (world.assets.ready) yakin(); },
    hide() { acik = false; simdiKaydet(); kutu.hide(); world.setPreview(null); },
    render,
  };
}
