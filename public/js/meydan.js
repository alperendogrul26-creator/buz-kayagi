// Meydan okuma: bitirdiğin koşuyu linkle gönderirsin; linki açan aynı pistte, senin hayaletinle yarışır. Sunucu tarafı: sunucu/meydan.sql.
// Koşu yalnız "Meydan oku" tuşuna basılınca gider. Pist, günlük yarışın günü ('gun') ya da bir bölümdür ('bolum').
import { D, yaz, sor, anahtar, adSor, satir, pistKarti, yer } from './siralama.js';
import { gunBilgi, gunHaritasi } from './gunluk.js';
import { LEVELS, levelMapId } from './levels.js';
import { MAPS } from './tracks.js';
import { izPaketle, izAc } from './iz.js';
import { lookOf } from './profile.js';
import { sureYaz } from './menu.js';
import { cev } from './dil.js';
import { ik, kacis } from './simge.js';

const $ = (id) => document.getElementById(id);
const M = () => (D.mey ||= { gor: {} }); // gor: kendi meydan okumalarında görülen deneyen sayısı, bekle: gönderilememiş sonuç, var: en az bir kez kullanıldı
const HARF = 'abcdefghjkmnpqrstuvwxyz23456789';
const kodUret = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => HARF[b % HARF.length]).join('');
export const linkKodu = (h) => { const m = /^#m([a-z0-9]{8})$/.exec(h); return m && m[1]; };

function pistBilgi({ tur, no }) {
  if (tur === 'gun') { const g = gunBilgi(+no); return { base: g.base, ad: g.tur.ad, alt: cev(g.tur.ne) }; }
  const lv = LEVELS.find((l) => l.id === no); return lv ? { base: MAPS.find((m) => m.id === lv.base), ad: lv.name, alt: cev('{0}. bölüm', LEVELS.indexOf(lv) + 1) } : null;
}
export const meydanHaritasi = ({ tur, no }) => (tur === 'gun' ? gunHaritasi(+no) : levelMapId(LEVELS.find((l) => l.id === no), true));
// pist, meydan okunduğu günden beri değişmişse iz tutmaz
export const pistAyni = (imza, t) => { const i = String(imza).split(':'); return Math.abs(+i[1] - t.N) <= 1 && Math.abs(+i[2] - t.finishD) <= 3 && +i[3] === t.obstacles.length; };

export function createMeydan({ profile, sfx, basla, goster, ekranda, sigdir, adres, ark }) { // ark(): arkadaşlar (arkadas.js)
  let hedef = null; // meydan okunacak arkadaş: { no, ad }
  let son = null, A = null, durum = ''; // son: sonuç ekranındaki koşu; A: açık meydan okuma
  const baslik = (m) => { const b = pistBilgi(m); return `${yer(b.base)}, ${cev(b.ad)}`; };

  // ---------------- meydan oku ----------------
  function kosu(lv, ms, v, imza) { // yarış bitti
    const g = lv.gunluk ? { tur: 'gun', no: String(lv.gun) } : lv.meydan ? { tur: lv.meydan.tur, no: lv.meydan.no } : { tur: 'bolum', no: lv.id };
    son = { ...g, ms: Math.round(ms), imza, iz: izPaketle(v), look: lookOf(profile) };
    etiket();
  }
  const etiket = () => { $('meydanOku').lastElementChild.textContent = hedef ? cev('Meydan oku: {0}', hedef.ad) : cev('Meydan oku'); };
  const linkNot = (t, kotu) => { $('linkNot').textContent = t; $('linkNot').classList.toggle('kotu', !!kotu); };
  let gonderen = null; // linki gönderilecek meydan okuma
  function linkEkrani(m, hazir) {
    const b = pistBilgi(m); gonderen = m;
    $('linkPist').innerHTML = pistKarti(b.base, b.ad, `${cev('Süren')} <strong>${sureYaz(m.ms)}</strong>`);
    arkCiz(m); $('linkTamam').disabled = !hazir; $('linkTamam').lastElementChild.textContent = cev('Linki gönder'); linkNot(hazir ? '' : cev('Link hazırlanıyor…')); $('linkSor').classList.remove('hidden');
  }
  async function oku() {
    const s = son; if (!s) return;
    if (!D.ad && !(await adSor())) return;
    linkEkrani(s, s.hazir); if (!s.hazir) s.yuk ||= yukle(s);
  }
  // arkadaşlar: her birine tek dokunuşla, oyunun içinden gider
  function arkCiz(m) {
    const L = [...ark().L].sort((a, b) => (b[0] === hedef?.no) - (a[0] === hedef?.no)); m.gitti ||= new Set();
    $('linkP').classList.toggle('arkli', L.length > 0); $('linkP').classList.toggle('wide', L.length > 0);
    $('linkArk').innerHTML = L.length ? L.map((x) => { const v = m.gitti.has(x[0]); return `<li><i class="nokta${x[2] < 0 ? ' acik' : ''}"></i><span>${kacis(x[1])}</span><button class="big ${v ? 'koyu' : 'oynaB'}" data-no="${x[0]}" ${v ? 'disabled' : ''}>${v ? ik('tamam') : ''}<span>${cev(v ? 'Gönderildi' : 'Gönder')}</span></button></li>`; }).join('') : '';
    for (const b of $('linkArk').querySelectorAll('button')) b.onclick = () => { sfx.play('tap'); arkYolla(m, +b.dataset.no, b); };
  }
  async function arkYolla(m, no, b) {
    b.disabled = true; linkNot('');
    if (!m.hazir) { await (m.yuk ||= yukle(m)); if (!m.hazir) { m.yuk = null; b.disabled = false; return; } }
    const j = await ark().yolla(no, 'meydan', m.kod);
    if (j.hata) { b.disabled = false; if (gonderen === m) linkNot(cev(ark().HATA[j.hata] || ark().HATA.ag), 1); return; }
    m.gitti.add(no); if (hedef?.no === no) { hedef = null; etiket(); } if (gonderen === m) arkCiz(m);
  }
  async function yukle(s) {
    s.kod ||= kodUret(); $('linkTamam').disabled = true; linkNot(cev('Link hazırlanıyor…'));
    try {
      const { tur, no, ms, imza, iz, look, kod } = s, j = await sor('meydanAc', { k: anahtar(), ad: D.ad, tur, no, ms, imza, iz, look, kod }, 15000);
      if (j.hata) { if (j.hata === 'kod') s.kod = null; if (gonderen === s) linkNot(cev(j.hata === 'surum' ? 'Oyunun yeni sürümü var. Oyunu kapatıp açınca meydan okuyabilirsin.' : j.hata === 'cok' ? 'Bugün çok fazla meydan okudun. Yarın yine dene.' : 'Bu koşuyla meydan okunamadı.'), 1); return; }
      s.hazir = true; M().var = 1; M().gor[s.kod] = 0; yaz(); if (gonderen === s) { $('linkTamam').disabled = false; linkNot(''); }
    } catch (e) { if (gonderen === s) { linkNot(cev('Bağlantı kurulamadı. İnternetini kontrol et.'), 1); $('linkTamam').disabled = false; $('linkTamam').lastElementChild.textContent = cev('Tekrar dene'); } }
  }
  $('linkVaz').onclick = () => { gonderen = null; $('linkSor').classList.add('hidden'); };
  $('linkTamam').onclick = async () => {
    const s = gonderen; if (!s) return; sfx.play('tap');
    if (!s.hazir) { $('linkTamam').lastElementChild.textContent = cev('Linki gönder'); s.yuk = yukle(s); return; }
    const url = adres() + '#m' + s.kod, text = cev('Ski Cross\'ta sana meydan okuyorum! {0}, sürem {1}. Geçebilir misin?', baslik(s), sureYaz(s.ms));
    try {
      if (navigator.share) { await navigator.share({ text, url }); $('linkVaz').onclick(); } else { await navigator.clipboard.writeText(text + '\n' + url); linkNot(cev('Link kopyalandı. Arkadaşına yapıştır.')); }
    } catch (e) { if (e.name !== 'AbortError') linkNot(url); } // paylaşma kapalıysa link elle kopyalanır
  };

  // ---------------- meydan okuma ekranı ----------------
  function ac(kod, m = null) { A = m && m.iz ? m : null; durum = 'bekle'; goster('meydan'); ciz(); getir(kod); }
  async function getir(kod) {
    try { const j = await sor('meydan', { k: D.k || '', kod }); if (j.hata || !pistBilgi(j)) { durum = 'yok'; A = null; } else { A = j; durum = ''; if (j.benim) { M().gor[kod] = j.liste.length - 1; yaz(); } } } catch (e) { durum = A ? '' : 'ag'; }
    A ||= null; if (A) A.kod = kod; $('mTekrar').dataset.kod = kod; if (ekranda() === 'meydan') ciz();
  }
  const benimSure = (m) => { const x = m.liste.find((q) => q[2]); return x ? x[1] : null; };
  function ciz() {
    const m = A; $('mGovde').classList.toggle('hidden', !m); $('mBos').classList.toggle('hidden', !!m);
    $('mBas').textContent = !m || m.benim ? cev('Meydan okuma') : cev('{0} sana meydan okuyor', m.ad);
    if (!m) { $('mBosYazi').textContent = cev(durum === 'bekle' ? 'Meydan okuma geliyor…' : durum === 'ag' ? 'Bağlantı kurulamadı. İnternetini kontrol et.' : durum === 'eski' ? 'Bu pist o günden beri değişti, meydan okuma artık oynanamıyor.' : 'Bu meydan okuma bulunamadı. Linkler 30 gün sonra silinir.'); $('mTekrar').classList.toggle('hidden', durum !== 'ag'); return; }
    const b = pistBilgi(m), en = benimSure(m), f = en != null && !m.benim ? (en - m.ms) / 1000 : null;
    $('mSol').innerHTML = `${pistKarti(b.base, b.ad, b.alt)}
      <div class="istat gySay"><div>${ik('bayrak')}<b>${sureYaz(m.ms)}</b><small>${cev(m.benim ? 'Senin süren' : 'Rakibin süresi')}</small></div>${m.benim ? `<div>${ik('grup')}<b>${m.liste.length - 1}</b><small>${cev('Deneyen')}</small></div>` : `<div>${ik('sure')}<b>${en ? sureYaz(en) : '-'}</b><small>${cev('En iyi süren')}</small></div><div>${ik('kupa')}<b class="${f == null ? '' : f < 0 ? 'iyi' : 'kotu'}">${f == null ? '-' : (f < 0 ? '-' : '+') + Math.abs(f).toFixed(2)}</b><small>${cev('Fark')}</small></div>`}</div>
      <button id="mBasla" class="big oynaB">${ik(m.benim ? 'paylas' : 'oyna')}<span>${cev(m.benim ? 'Linki gönder' : en ? 'Tekrar yarış' : 'Yarışa başla')}</span></button>
      <p class="small">${cev(m.benim ? 'Linki açan arkadaşın aynı pistte senin hayaletinle yarışır.' : 'Aynı pist, botsuz. Yanında onun hayaleti kayar.')}</p>`;
    $('mListe').innerHTML = `<ol class="results gy">${m.liste.map((x, i) => satir(i + 1, x[0], x[1], x[2])).join('')}</ol>${m.liste.length < 2 ? `<p class="bos">${cev(m.benim ? 'Henüz deneyen yok.' : 'İlk deneyen sen ol.')}</p>` : ''}`;
    $('mBasla').onclick = () => { sfx.play('pick'); if (m.benim) linkEkrani({ ...m, hazir: true }, true); else basla(yarisi(m)); };
  }
  $('mTekrar').onclick = () => { sfx.play('tap'); durum = 'bekle'; ciz(); getir($('mTekrar').dataset.kod); };
  const yarisi = (m) => { const b = pistBilgi(m); return { id: 'meydan', meydan: m, name: b.ad, base: b.base.id, bots: 0, mission: null }; };
  // yanında kayacak hayalet
  const rakip = (lv) => { const m = lv.meydan, v = izAc(m.iz); return v ? { ad: m.ad, ms: m.ms, look: m.look, v } : null; };

  // ---------------- sonuç ----------------
  const not = (h) => { $('gyNot').innerHTML = h; };
  const listeYaz = (L) => { $('resultList').className = 'results gy'; $('resultList').innerHTML = L.map((x, i) => satir(i + 1, x[0], x[1], x[2])).join(''); };
  function sonuc(lv, ms) { // önce telefonda bilinenler yazılır, sunucunun listesi gelince yenilenir
    const m = lv.meydan; ms = Math.round(ms); const L = m.liste.filter((x) => !x[2]), en = Math.min(ms, benimSure(m) ?? Infinity);
    listeYaz([...L, [D.ad || cev('Kayakçı'), en, 1, 0]].sort((a, b) => a[1] - b[1])); not(''); gonder(m, ms);
  }
  async function gonder(m, ms) {
    const s = son;
    if (!D.ad) { not(`<button id="mGir" class="big">${ik('grup')}<span>${cev('Sonucumu gönder')}</span></button>`); sigdir(); $('mGir').onclick = async () => { sfx.play('tap'); if (await adSor()) gonder(m, ms); }; return; }
    const p = { kod: m.kod, tur: m.tur, no: m.no, ms, imza: s.imza, iz: s.iz };
    try {
      const j = await sor('meydanBitir', { ...p, k: anahtar(), ad: D.ad }, 15000); M().var = 1; M().bekle = null; yaz(); if (son !== s) return;
      if (j.hata) not(`<p class="kotu">${ik('kapat')}<span>${cev(j.hata === 'yok' ? 'Bu meydan okuma artık yok.' : 'Bu süre meydan okumaya yazılamadı.')}</span></p>`); else { m.liste = j.liste; listeYaz(j.liste); not(`<p class="iyi">${ik('tamam')}<span>${cev('Sonucun gönderildi')}</span></p>`); }
    } catch (e) { M().bekle = p; yaz(); if (son === s) not(`<p class="fark">${ik('sure')}<span>${cev('Bağlantı yok. Sonucun saklandı, internet gelince gönderilir.')}</span></p>`); }
    sigdir();
  }

  // ---------------- meydan okumalarım ----------------
  const ozet = ([tur, no, ms]) => { const b = pistBilgi({ tur, no }); return b ? `${cev(b.ad)}, ${sureYaz(ms)}` : ''; };
  const yeni = () => (M().L || []).filter((m) => m.benim && m.n > (M().gor[m.kod] || 0)).length;
  function rozet() { const n = yeni() + (ark() ? ark().okunmamis() : 0), e = $('arkRozet'); e.textContent = n; e.classList.toggle('hidden', !n); }
  function listeCiz() {
    const L = M().L || [];
    $('mListem').innerHTML = L.length ? L.map((m) => {
      const b = pistBilgi(m); if (!b) return ''; const en = benimSure(m), o = m.liste.find((x) => !x[2]), f = m.benim ? (o ? (o[1] - m.ms) / 1000 : null) : en != null ? (m.ms - en) / 1000 : null; // artı: ben öndeyim
      const y = f == null ? cev('Henüz deneyen yok') : cev(f >= 0 ? '{0}: {1} sn öndesin' : '{0}: {1} sn geridesin', kacis(m.benim ? o[0] : m.ad), Math.abs(f).toFixed(2));
      return `<button class="mSatir" data-kod="${m.kod}">${ik(m.benim ? 'paylas' : 'bayrak')}<span><b>${yer(b.base)}, ${cev(b.ad)}</b><small class="${f == null ? '' : f >= 0 ? 'iyi' : 'kotu'}">${y}${m.n > 1 && m.benim ? ` · ${cev('{0} kişi denedi', m.n)}` : ''}</small></span>${m.benim && m.n > (M().gor[m.kod] || 0) ? `<i class="rozet">${cev('Yeni')}</i>` : ''}${ik('ileri')}</button>`;
    }).join('') : `<p class="bos">${cev('Bir yarışı bitirince sonuç ekranında "Meydan oku" tuşuna bas, linki arkadaşına gönder. Sonucu burada görürsün.')}</p>`;
    for (const x of $('mListem').querySelectorAll('[data-kod]')) x.onclick = () => { sfx.play('tap'); ac(x.dataset.kod); };
  }
  async function yenile(geldi) { // geldi: arkadaştan meydan okuma geldi
    if (geldi) M().var = 1; const b = M().bekle;
    if (b && D.ad) try { await sor('meydanBitir', { ...b, k: anahtar(), ad: D.ad }, 15000); M().bekle = null; yaz(); } catch (e) { /* sonraki açılışta */ }
    if (!M().var || !D.k) return;
    try { const once = M().L || []; M().L = (await sor('meydanlar', { k: D.k })).meydan; denenen(once); yaz(); if (ekranda() === 'ark') listeCiz(); rozet(); } catch (e) { /* internet yok: eldeki liste kalır */ }
  }
  // meydan okumamı biri denedi: kart çıkar
  function denenen(once) {
    for (const m of M().L) {
      if (!m.benim || m.n <= (M().gor[m.kod] || 0)) continue;
      const e = once.find((q) => q.kod === m.kod), x = m.liste.find((q) => !q[2] && !(e && e.liste.some((w) => w[0] === q[0] && w[1] === q[1]))); if (!x) continue;
      const f = (x[1] - m.ms) / 1000; ark()?.kart({ tur: 'denedi', ad: x[0], v: m.kod, s: `${ozet([m.tur, m.no, x[1]])} (${cev(f >= 0 ? '{0} sn öndesin' : '{0} sn geridesin', Math.abs(f).toFixed(2))})` });
    }
  }
  return { ozet, hedefle: (h) => { hedef = h; }, kosu, oku, ac, eski: () => { A = null; durum = 'eski'; goster('meydan'); ciz(); }, yarisi, rakip, sonuc, rozet, ekran: () => { listeCiz(); yenile(); }, yenile, kapat: () => { son = null; }, get acik() { return A; } };
}
