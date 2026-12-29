// Menü ekranları: dağ haritası üstünde bölümler, görevler, profil ve arkadaş sıralaması.
import { LEVELS, levelScore, missionText, hedefSure } from './levels.js';
import { YILDIZ, yildizi, say, toplamYildiz, rekor, gorevler, gorevAl, HAFTA, haftaAl, alinacak, arkadaslar } from './ilerleme.js';
import { saveProfile } from './profile.js';
import { cev } from './dil.js';
import { ik, altin, kacis } from './simge.js';

const $ = (id) => document.getElementById(id);
export const sureYaz = (ms) => { const s = ms / 1000, m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`; };
export const yildizlar = (maske, sinif = '') => `<span class="yildizlar ${sinif}">${YILDIZ.map(([, b]) => ik('yildiz', maske & b ? 'dolu' : 'bos')).join('')}</span>`;

// ---------------- dağ haritası ----------------
const W = 2600, H = 340; // haritanın kendi ölçüsü (px); ekrana yükseklikten ölçeklenir
// her dağın gökyüzü ve sırt rengi: harita, pistin gerçek havasını andırır
const HAVA = { kartal: ['#7fc0f5', '#e9f5ff', '#5b88b8'], park: ['#5fb4f5', '#eefaff', '#6fa4d2'], orman: ['#8fb6d6', '#eef5fa', '#3f6a63'], zirve: ['#f59a6a', '#ffe3cf', '#a06a8c'], kanyon: ['#ef7d5e', '#ffd9b8', '#8a4a52'], yilan: ['#1a2f66', '#6d8fd0', '#223a73'], firtina: ['#8a9db4', '#dfe7ee', '#66788e'], buzul: ['#5cc4e8', '#eafbff', '#4d8fb5'] };
// 25 durak soldan sağa, aşağıdan zirveye çıkar; bölümler arası boşluk biraz geniş
const DURAK = (() => {
  let x = 90, on = null; const L = LEVELS.map((lv) => { if (on && lv.base !== on) x += 46; on = lv.base; const o = { x }; x += 88; return o; }), son = L[L.length - 1].x;
  L.forEach((o, i) => { const t = o.x / son; o.y = H - 82 - t * 118 + Math.sin(i * 1.7) * 26; }); return L;
})();
const EN = DURAK[DURAK.length - 1].x + 330;

function dagCiz() {
  const grup = []; LEVELS.forEach((lv, i) => { const g = grup[grup.length - 1]; if (!g || g.base !== lv.base) grup.push({ base: lv.base, ad: lv.chap, a: i, b: i }); else g.b = i; });
  grup.forEach((g, i) => { g.x0 = i ? (DURAK[g.a - 1].x + DURAK[g.a].x) / 2 : 0; g.x1 = i < grup.length - 1 ? (DURAK[g.b].x + DURAK[g.b + 1].x) / 2 : EN; });
  const sirt = (taban, gen, adim, s) => { let d = `M0 ${H}`; for (let x = 0; x <= EN; x += adim) { const t = x / EN, n = Math.sin(x * 0.011 + s) * 0.5 + Math.sin(x * 0.027 + s * 2.3) * 0.3 + Math.sin(x * 0.061 + s * 5) * 0.2; d += `L${x} ${(taban - t * 90 - Math.abs(n) * gen).toFixed(0)}`; } return `${d}L${EN} ${H}Z`; };
  const dur = (g, i) => { const o = ((g.x0 + g.x1) / 2 / EN).toFixed(4); return (c) => `<stop offset="${o}" stop-color="${HAVA[g.base][c]}"/>`; };
  const gr = (id, c) => `<linearGradient id="${id}">${grup.map((g, i) => dur(g, i)(c)).join('')}</linearGradient>`;
  let agac = ''; for (let i = 0, x = 14; x < EN; i++, x += 19 + (i * 37 % 29)) { const t = x / EN, y = H - 14 - t * 66 + (i * 53 % 23), b = 13 + (i * 29 % 12); if (Math.abs(x - EN * 0.62) > 10) agac += `M${x} ${y - b * 2}l${b * 0.62} ${b * 1.1}h${-b * 0.3}l${b * 0.42} ${b * 0.9}h${-b * 1.5}l${b * 0.42} ${-b * 0.9}h${-b * 0.3}z`; }
  const yol = DURAK.map((o, i) => { if (!i) return `M${o.x - 60} ${o.y + 26}Q${o.x - 26} ${o.y + 20} ${o.x} ${o.y}`; const a = DURAK[i - 1], m = (a.x + o.x) / 2; return `C${m} ${a.y} ${m} ${o.y} ${o.x} ${o.y}`; }).join('');
  return `<svg class="dag" viewBox="0 0 ${EN} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs>${gr('hG', 0)}${gr('hU', 1)}${gr('hS', 2)}<linearGradient id="hK" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c9def3"/></linearGradient><linearGradient id="hP" x2="0" y2="1"><stop offset=".1" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".8"/></linearGradient></defs>
    <rect width="${EN}" height="${H}" fill="url(#hG)"/><rect width="${EN}" height="${H * 0.7}" fill="url(#hP)" opacity=".55"/>
    <path d="${sirt(218, 120, 34, 1.2)}" fill="url(#hS)" opacity=".5"/><path d="${sirt(262, 96, 26, 4.1)}" fill="url(#hS)" opacity=".85"/>
    <path d="${sirt(286, 34, 40, 2.6)}" fill="url(#hK)"/>
    <path d="${agac}" fill="#1f4a55"/><path d="${yol}" fill="none" stroke="#0a1a3a" stroke-opacity=".22" stroke-width="17" stroke-linecap="round" transform="translate(0 4)"/><path d="${yol}" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round"/><path d="${yol}" fill="none" stroke="#1f6bff" stroke-width="4" stroke-dasharray="1 13" stroke-linecap="round"/></svg>`
    + grup.map((g) => `<span class="hAd" style="left:${((g.x0 + g.x1) / 2 / EN * 100).toFixed(2)}%">${cev(g.ad)}</span>`).join('');
}

export function createMenu({ profile, sfx, basla, acikMi, uyar, cuzdan }) {
  let secili = 0;
  function bolumler() {
    const box = $('levelList'), ilk = LEVELS.findIndex((l, i) => acikMi(i) && !(yildizi(profile, l.id) & 1));
    secili = ilk < 0 ? LEVELS.length - 1 : ilk;
    $('yildizTop').textContent = `${toplamYildiz(profile)}/${LEVELS.length * 3}`;
    box.style.setProperty('--en', EN / H);
    box.innerHTML = dagCiz();
    LEVELS.forEach((lv, i) => {
      const y = yildizi(profile, lv.id), b = document.createElement('button');
      b.className = 'lvl' + (y & 1 ? ' done' : '') + (acikMi(i) ? '' : ' locked');
      b.style.left = `${DURAK[i].x / EN * 100}%`; b.style.top = `${DURAK[i].y / H * 100}%`;
      b.setAttribute('aria-label', `${i + 1}. ${cev(lv.name)}`);
      b.innerHTML = acikMi(i) ? `<b>${i + 1}</b>${say(y) ? yildizlar(y) : ''}` : ik('kilit');
      b.onclick = () => { sfx.play('tap'); sec(i, true); };
      box.appendChild(b);
    });
    sec(secili);
  }
  function sec(i, yumusak) {
    secili = i; const lv = LEVELS[i], acik = acikMi(i), y = yildizi(profile, lv.id), r = rekor(profile, lv.id), z = levelScore(lv), L = $('levelList').querySelectorAll('.lvl');
    L.forEach((b, k) => b.classList.toggle('sec', k === i));
    const metin = [missionText(lv.mission), cev(YILDIZ[1][0], sureYaz(hedefSure(lv) * 1000).slice(0, -3)), cev(YILDIZ[2][0])];
    $('bolumKart').innerHTML = `<div class="bBas"><small>${cev(lv.chap)}</small><h3>${i + 1}. ${cev(lv.name)}</h3><div class="bAlt"><span>${cev('Zorluk')} <span class="meter" role="img" aria-label="${cev('Zorluk {0}/10', z)}" style="--h:${Math.round(150 - (z - 1) * 16.5)}">${Array.from({ length: 10 }, (_, k) => `<i${k < z ? ' class="on"' : ''}></i>`).join('')}</span></span><span>${lv.bots ? cev('{0} rakip', lv.bots) : cev('tek başına')}</span></div></div>
      <ul class="bYildiz">${YILDIZ.map(([, b], k) => `<li class="${y & b ? 'var' : ''}">${ik('yildiz', y & b ? 'dolu' : 'bos')}<span>${metin[k]}</span></li>`).join('')}</ul>
      <div class="bSag">${r ? `<span class="bRekor">${ik('sure')}${sureYaz(r)}</span>` : ''}${altin(y & 1 ? Math.round(lv.reward * 0.25) : lv.reward)}<button id="bolumBasla" class="big oynaB"${acik ? '' : ' disabled'}>${ik(acik ? 'oyna' : 'kilit')}<span>${cev(acik ? 'Başla' : 'Kilitli')}</span></button></div>`;
    const h = $('harita'); h.scrollTo({ left: L[i].offsetLeft - h.clientWidth / 2, behavior: yumusak ? 'smooth' : 'auto' }); // kart dolunca haritanın boyu oturur
    $('bolumBasla').onclick = () => { sfx.play('pick'); basla(lv); };
    if (!acik && yumusak) uyar(cev('Önce önceki bölümü tamamla'));
  }

  function gorevEkrani() {
    cuzdan();
    const cubuk = (n, h) => `<div class="cubuk"><i style="width:${Math.min(100, n / h * 100)}%"></i><b>${n}/${h}</b></div>`;
    $('gunluk').innerHTML = gorevler(profile).map((q) => `<div class="gSat${q.alindi ? ' alindi' : ''}"><div><span>${q.metin}</span>${cubuk(q.n, q.hedef)}</div>${q.alindi ? ik('tamam') : q.bitti ? `<button class="big oynaB" data-g="${q.i}">${ik('altin')}<span>+${q.altin}</span></button>` : altin(q.altin)}</div>`).join('');
    const p = profile.hafta, son = HAFTA[HAFTA.length - 1].p;
    $('haftalik').innerHTML = `<p class="small">${cev('Biten her günlük görev bir adım ilerletir. Yol her pazartesi yenilenir.')}</p>${cubuk(Math.min(son, p.puan), son)}<div class="hYol">${HAFTA.map((h, i) => `<button data-h="${i}" class="${p.alindi[i] ? 'alindi' : p.puan >= h.p ? 'hazir' : ''}"${p.puan >= h.p && !p.alindi[i] ? '' : ' disabled'}><small>${h.p}</small>${ik(p.alindi[i] ? 'tamam' : 'altin')}<b>${h.a}</b></button>`).join('')}</div>`;
    const al = (n) => { if (!n) return; saveProfile(profile); sfx.play('cash'); gorevEkrani(); rozet(); };
    for (const b of $('gunluk').querySelectorAll('[data-g]')) b.onclick = () => al(gorevAl(profile, +b.dataset.g));
    for (const b of $('haftalik').querySelectorAll('[data-h]')) b.onclick = () => al(haftaAl(profile, +b.dataset.h));
  }
  function rozet() { const n = alinacak(profile); $('gorevRozet').textContent = n; $('gorevRozet').classList.toggle('hidden', !n); }
  function profilEkrani() {
    const S = profile.stats, R = LEVELS.filter((l) => rekor(profile, l.id)).length;
    $('istatistik').innerHTML = [['yildiz', 'Yıldız', `${toplamYildiz(profile)}/${LEVELS.length * 3}`], ['bayrak', 'Yarış', S.races || 0], ['kupa', 'Galibiyet', S.wins], ['trick', 'Hareket', S.tricks], ['altin', 'Toplanan altın', S.coins], ['sure', 'Rekor', R]].map(([i, ad, n]) => `<div>${ik(i)}<b>${n}</b><small>${cev(ad)}</small></div>`).join('');
  }
  function arkadasEkrani() {
    const L = arkadaslar(profile);
    $('arkListe').innerHTML = L.length ? `<ol class="results">${L.map((a, i) => `<li><span class="rk">${i + 1}</span><span class="nm">${kacis(a.ad)}</span><small>${cev('{0} yarış, {1} galibiyet', a.y, a.g)}</small><span class="t">${cev('{0} puan', a.p)}</span></li>`).join('')}</ol>` : `<p class="bos">${cev('Arkadaşlarınla yarıştıkça sıralama burada oluşur. Birinci 3, ikinci 2, üçüncü 1 puan alır.')}</p>`;
  }
  return { bolumler, gorevEkrani, profilEkrani, arkadasEkrani, rozet };
}
