// Menü ekranları: dağların film karelerinde bölümler, görevler, profil ve arkadaş sıralaması.
import { LEVELS, levelScore, missionText, hedefSure } from './levels.js';
import { YILDIZ, yildizi, say, toplamYildiz, siradakiNo, rekor, gorevler, gorevAl, HAFTA, haftaAl, alinacak, arkadaslar } from './ilerleme.js';
import { saveProfile } from './profile.js';
import { cev } from './dil.js';
import { ik, altin, kacis } from './simge.js';
import { dosya } from './dosya.js';

const $ = (id) => document.getElementById(id);
export const sureYaz = (ms) => { const s = ms / 1000, m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`; };
export const yildizlar = (maske, sinif = '') => `<span class="yildizlar ${sinif}">${YILDIZ.map(([, b]) => ik('yildiz', maske & b ? 'dolu' : 'bos')).join('')}</span>`;

// ---------------- bölüm haritası: her dağ bir film karesi, açık olan büyür ----------------
// Görseller oyunun kendi dağlarından: seritler/<harita>_d telefon dikken, _y yatayken kapalı şerit, _b açık olanın büyük görüntüsü (yalnız açılınca iner)
const DAG = LEVELS.reduce((D, lv, i) => { const g = D[D.length - 1]; if (g && g.base === lv.base) g.no.push(i); else D.push({ base: lv.base, ad: lv.chap, no: [i] }); return D; }, []);
const dagNo = (i) => DAG.findIndex((g) => g.no.includes(i));
const serit = (base, t) => `url(${dosya(`seritler/${base}_${t}.webp`)})`;

export function createMenu({ profile, sfx, basla, acikMi, uyar, cuzdan }) {
  let secili = 0, acik = -1;
  function bolumler() {
    const box = $('levelList');
    acik = -1;
    $('yildizTop').textContent = `${toplamYildiz(profile)}/${LEVELS.length * 3}`;
    box.innerHTML = DAG.map((g) => {
      const kil = !acikMi(g.no[0]), y = g.no.reduce((t, i) => t + say(yildizi(profile, LEVELS[i].id)), 0);
      return `<section class="sr${kil ? ' kil' : ''}" style="--d:${serit(g.base, 'd')};--y:${serit(g.base, 'y')}"><div class="srBuyuk"></div>
        <button class="srBas" aria-expanded="false"><span><small>${y || !kil ? cev('{0}/{1} yıldız', y, g.no.length * 3) : cev('{0} bölüm', g.no.length)}</small><b>${cev(g.ad)}</b></span>${kil ? ik('kilit') : ''}</button>
        <div class="srAc"><div class="srAd"></div><div class="srNo">${g.no.map((i) => { const y = yildizi(profile, LEVELS[i].id), a = acikMi(i); return `<button class="lvl${y & 1 ? ' done' : ''}${a ? '' : ' locked'}" aria-label="${i + 1}. ${kacis(cev(LEVELS[i].name))}">${a ? `<b>${i + 1}</b>${say(y) ? yildizlar(y) : ''}` : ik('kilit')}</button>`; }).join('')}</div><div class="srKart"></div></div></section>`;
    }).join('');
    box.querySelectorAll('.lvl').forEach((b, i) => { b.onclick = () => { sfx.play('tap'); sec(i, true); }; });
    box.querySelectorAll('.srBas').forEach((b, k) => { b.onclick = () => { sfx.play('tap'); sec(ilkSecim(DAG[k]), true); }; });
    sec(siradakiNo(profile));
  }
  // dağ açılınca seçili gelen bölüm: sıradaki o dağdaysa o, değilse yıldızı eksik ilk bölüm
  function ilkSecim(g) {
    const s = siradakiNo(profile); if (g.no.includes(s)) return s;
    return g.no.find((i) => acikMi(i) && say(yildizi(profile, LEVELS[i].id)) < 3) ?? g.no[0];
  }
  function sec(i, yumusak) {
    secili = i; const lv = LEVELS[i], ac = acikMi(i), y = yildizi(profile, lv.id), r = rekor(profile, lv.id), z = levelScore(lv), box = $('levelList'), k = dagNo(i), S = [...box.children], el = S[k];
    box.querySelectorAll('.lvl').forEach((b, n) => b.classList.toggle('sec', n === i));
    const metin = [missionText(lv.mission), cev(YILDIZ[1][0], sureYaz(hedefSure(lv) * 1000).slice(0, -3)), cev(YILDIZ[2][0])];
    if (acik >= 0 && acik !== k) S[acik].querySelector('.srKart').innerHTML = '';
    el.querySelector('.srAd').innerHTML = `<div><small>${cev(lv.chap)}</small><h3>${cev(lv.name)}</h3></div>${altin(y & 1 ? Math.round(lv.reward * 0.25) : lv.reward)}`;
    el.querySelector('.srKart').innerHTML = `<ul class="bYildiz">${YILDIZ.map(([, b], n) => `<li class="${y & b ? 'var' : ''}">${ik('yildiz', y & b ? 'dolu' : 'bos')}<span>${metin[n]}</span></li>`).join('')}</ul>
      <div class="bAlt"><span>${cev('Zorluk')} <span class="meter" role="img" aria-label="${cev('Zorluk {0}/10', z)}" style="--h:${Math.round(150 - (z - 1) * 16.5)}">${Array.from({ length: 10 }, (_, n) => `<i${n < z ? ' class="on"' : ''}></i>`).join('')}</span></span><span>${lv.bots ? cev('{0} rakip', lv.bots) : cev('tek başına')}</span>${r ? `<span class="bRekor">${ik('sure')}${sureYaz(r)}</span>` : ''}</div>
      <button id="bolumBasla" class="big oynaB"${ac ? '' : ' disabled'}>${ik(ac ? 'oyna' : 'kilit')}<span>${cev(ac ? 'Başla' : 'Kilitli')}</span></button>`;
    $('bolumBasla').onclick = () => { sfx.play('pick'); basla(lv); };
    if (acik !== k) { buyuk(el, lv.base); ac_(S, k, yumusak); }
    if (!ac && yumusak) uyar(cev('Önce önceki bölümü tamamla'));
  }
  // açık dağın büyük görüntüsü inince yumuşakça gelir; o zamana kadar şeridin kendi görüntüsü durur
  function buyuk(el, base) {
    const b = el.querySelector('.srBuyuk'); if (b.style.backgroundImage) return;
    const im = new Image(); im.src = dosya(`seritler/${base}_b.webp`);
    im.decode().catch(() => {}).then(() => { b.style.backgroundImage = serit(base, 'b'); b.classList.add('geldi'); });
  }
  // k numaralı dağı açar ve görünür yere kaydırır. Büyüme sürerken yer ölçülemez: önce son hâli bir kez ölçülür.
  function ac_(S, k, yumusak) {
    const h = $('harita'), box = $('levelList'), eski = acik, kur = (n) => S.forEach((e, j) => { e.classList.toggle('ac', j === n); e.querySelector('.srBas').setAttribute('aria-expanded', j === n); });
    box.classList.add('olc'); kur(k);
    const e = S[k], yat = h.scrollWidth > h.clientWidth + 1, yer = yat ? { left: e.offsetLeft - (h.clientWidth - e.offsetWidth) / 2 } : { top: e.offsetTop - Math.min(115, Math.max(0, h.clientHeight - e.offsetHeight) / 2) };
    if (yumusak) { kur(eski); void box.offsetHeight; }
    box.classList.remove('olc'); kur(k); acik = k;
    h.scrollTo({ ...yer, behavior: yumusak ? 'smooth' : 'auto' });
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
  function rozet() { const n = alinacak(profile); $('gorevRozet').textContent = cev(n === 1 ? '1 ödül hazır' : '{0} ödül hazır', n); $('gorevRozet').classList.toggle('hidden', !n); }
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
