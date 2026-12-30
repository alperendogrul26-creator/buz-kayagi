// Arkadaşlar: kodla ya da linkle eklenir; hazır mesaj, yarışa çağrı ve meydan okuma oyunun içinden gider. Sunucu tarafı: sunucu/arkadas.sql.
// Bir şey gelince sunucu gizli kanala boş bir haber yollar, oyun da listesini kendi anahtarıyla ister. Kanal kurulamazsa liste aralıklarla istenir.
// Yarış sürerken bağlantı kapalıdır; gelenler yarış bitince gösterilir.
import { D, yaz, sor, sorAdres, anahtar, adSor } from './siralama.js';
import { cev } from './dil.js';
import { ik, kacis } from './simge.js';

const $ = (id) => document.getElementById(id);
// yayımlanabilir anahtar gizli değildir: yalnız kanala bağlanmaya yarar, tablolar dışarıya kapalıdır
const CANLI = 'wss://wfkuyeevlnknvjkfqoqf.supabase.co/realtime/v1/websocket?apikey=sb_publishable_Ol_nk9UEi1g8ouzU4TH9iA_QItdc4ij&vsn=1.0.0';
const canliAdres = () => window.__canliAdres || (window.__siraAdres || !sorAdres() ? '' : CANLI);
export const SOZ = ['Yarışa var mısın?', 'Rövanş isterim!', 'İyi yarıştı!', 'Tebrikler!', 'Beni geçemezsin!', 'Birazdan geliyorum', 'Şu an oynayamam', 'Görüşürüz!']; // sıra değişmez: mesaj, sözün numarasıdır; yenisi sona eklenir
const A = () => (D.ark ||= { L: [], son: 0 }); // kod: arkadaş kodum, no: numaram, kanal: haber kanalı, L: [[no, ad, kaç sn önce (-1 açık), okunmamış]], son: gösterilen son mesaj
export const arkKodu = (h) => { const m = /^#a([a-z0-9]{6})$/i.exec(h); return m && m[1].toUpperCase(); };
const CAGRI_MS = 175e3;

export function createArkadas({ sfx, goster, ekranda, bos, oda, odadakiler, odaKur, katil, meydan, meydanSec, uyar, adres, degisti }) {
  let ws = null, katildi = false, atis = 0, ara = 0, araT = 0, planT = 0, sonIstek = 0, istek = null, yine = false;
  const gorunur = () => document.visibilityState !== 'hidden', kayitli = () => !!(D.ad && D.k && A().kod);
  const bul = (no) => A().L.find((x) => x[0] === no), acik = (x) => x && x[2] < 0;

  // ---------------- sunucu ----------------
  function yenile() {
    if (!D.ad || !D.k || !bos()) return Promise.resolve(false);
    if (istek) { yine = true; return istek; }
    sonIstek = Date.now();
    istek = (async () => {
      const a = A(), ilk = !a.kod, once = new Set(a.L.map((x) => x[0]));
      let j = await sor('ark', { k: anahtar(), son: a.son });
      if (j.hata === 'yok') { await sor('ad', { k: anahtar(), ad: D.ad }); j = await sor('ark', { k: anahtar(), son: a.son }); } // uzun süre girmeyenin kaydı silinmiş olabilir
      if (j.hata) return false;
      Object.assign(a, { no: j.no, kod: j.kod, kanal: j.kanal, L: j.ark });
      if (!ilk) for (const x of j.ark) if (!once.has(x[0]) && x[0] !== eklenen) kart({ tur: 'yeni', no: x[0], ad: x[1] });
      gelen(j.mesaj); yaz(); ciz(); return true;
    })().catch(() => false).finally(() => { istek = null; if (yine) { yine = false; yenile(); } });
    return istek;
  }
  function gelen(L) {
    const a = A(); let eski = 0;
    for (const [id, no, ad, tur, v, sn, ek] of L) {
      a.son = Math.max(a.son, id);
      if (ekranda() === 'kisi' && kisi === no) { sohbet(); if (tur === 'soz') continue; }
      if (tur === 'cagri') { cagri[no] = { kod: v, son: Date.now() + CAGRI_MS - sn * 1000 }; kart({ tur, no, ad, v, son: cagri[no].son }); } else if (sn > 180) eski++; else if (tur !== 'meydan' || ek) kart({ tur, no, ad, v, ek });
    }
    if (eski) kart({ tur: 'eski', n: eski });
    if (L.some((m) => m[3] === 'meydan')) meydan().yenile(1);
  }
  const cagri = {}; // gelen, hâlâ geçerli çağrılar
  const cagriVar = (no) => (cagri[no] && cagri[no].son > Date.now() && acik(bul(no)) ? cagri[no].kod : null);
  // kartım (kodum) yoksa takma ad sorulur ve açılır
  async function kartim() { if (!D.ad && !(await adSor())) return false; return !!A().kod || yenile(); }
  async function yolla(no, tur, v) {
    try { const j = await sor('arkYolla', { k: anahtar(), no, tur, v: String(v) }); if (j.hata === 'yok') yenile(); return j.hata ? j : { tamam: 1, acik: j.acik }; } catch (e) { return { hata: 'ag' }; }
  }
  const HATA = { ag: 'Bağlantı kurulamadı. İnternetini kontrol et.', cok: 'Çok fazla gönderdin. Biraz sonra yine dene.', yok: 'Bu oyuncu artık arkadaş listende değil.' };

  // ---------------- haber kanalı ----------------
  const gerek = () => gorunur() && bos() && kayitli();
  function canliAc() {
    const u = canliAdres(); if (ws || !u || !A().kanal || !gerek()) return;
    let w; try { w = ws = new WebSocket(u); } catch (e) { ws = null; return; }
    const kanal = `realtime:ark-${A().kanal}`; let no = 0;
    const gonder = (event, payload, topic) => { if (w.readyState === 1) w.send(JSON.stringify({ topic, event, payload, ref: String(++no), join_ref: topic === kanal ? '1' : null })); };
    w.onopen = () => { gonder('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } }, kanal); clearInterval(atis); atis = setInterval(() => gonder('heartbeat', {}, 'phoenix'), 25000); };
    w.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (ws !== w || m.topic !== kanal) return;
      if (m.event === 'phx_reply' && m.payload.status === 'ok') { if (!katildi) { katildi = true; ara = 0; plan(); } } else if (m.event === 'broadcast') { yenile(); meydan().yenile(); } else if (m.event === 'phx_error' || m.event === 'phx_close' || m.event === 'phx_reply') w.close();
    };
    w.onclose = () => { if (ws !== w) return; ws = null; katildi = false; clearInterval(atis); ara = Math.min(6e4, (ara || 2500) * 2); clearTimeout(araT); araT = setTimeout(canliAc, ara); plan(); };
  }
  function canliKapat() { clearTimeout(araT); clearTimeout(planT); clearInterval(atis); katildi = false; const w = ws; ws = null; if (w) try { w.close(); } catch (e) { /* kapalı */ } }
  // kanal açıkken liste dakikada bir yenilenir (çevrimiçi görünmek için de gerekir), açık değilken 20 saniyede bir
  function plan() { clearTimeout(planT); if (gerek()) planT = setTimeout(() => { yenile(); plan(); }, katildi ? 6e4 : 2e4); }
  // ekran değişti, oyun öne geldi ya da arkaya gitti
  function durum() {
    if (gerek()) { if (Date.now() - sonIstek > 15000) yenile(); canliAc(); plan(); } else canliKapat();
    ilerle();
  }
  document.addEventListener('visibilitychange', () => { if (!gorunur() && kayitli() && sorAdres()) try { navigator.sendBeacon(sorAdres(), JSON.stringify({ is: 'arkGit', k: D.k })); } catch (e) { /* haber gitmezse iki dakikada çevrimdışı görünür */ } if (gorunur()) sonIstek = 0; durum(); });

  // ---------------- gelen kart ----------------
  const K = []; let ustte = null, kartT = 0;
  function kart(k) {
    if (k.tur === 'cagri') { const i = K.findIndex((x) => x.tur === 'cagri' && x.no === k.no); if (i >= 0) K.splice(i, 1); } if (K.length < 8) K.push(k);
    if (ustte && ['soz', 'yeni'].includes(ustte.tur)) { clearTimeout(kartT); kartT = setTimeout(() => { kapatKart(); ilerle(); }, Math.max(0, ustte.cikti + 2000 - Date.now())); } else ilerle(); // haber kartı, sıradakini 2 saniyeden çok bekletmez
  }
  const KART = {
    cagri: (k) => ({ i: 'oyna', b: cev('{0} seni yarışa çağırıyor', k.ad), t: 'Katıl', f: () => katil(k.v), ms: 25000 }),
    meydan: (k) => ({ i: 'bayrak', b: cev('{0} sana meydan okuyor', k.ad), s: meydan().ozet(k.ek), t: 'Bak', f: () => meydan().ac(k.v), ms: 14000 }),
    soz: (k) => ({ i: 'mesaj', b: k.ad, s: cev(SOZ[k.v] || '…'), t: 'Yanıtla', f: () => ac(k.no), ms: 7000 }),
    yeni: (k) => ({ i: 'grup', b: cev('{0} arkadaşın oldu', k.ad), t: 'Bak', f: () => ac(k.no), ms: 7000 }),
    eski: (k) => ({ i: 'mesaj', b: cev(k.n === 1 ? 'Yeni mesajın var' : '{0} yeni mesajın var', k.n), t: 'Bak', f: () => { const x = A().L.find((q) => q[3]); if (x) ac(x[0]); else liste(); }, ms: 9000 }),
    denedi: (k) => ({ i: 'bayrak', b: cev('{0} meydan okumanı denedi', k.ad), s: k.s, t: 'Bak', f: () => meydan().ac(k.v), ms: 14000 }),
    istek: (k) => ({ i: 'grup', b: cev('{0} arkadaşın olmak istiyor', k.ad), t: 'Ekle', f: () => ekle(k.v), ms: 25000 }),
  };
  function ilerle() {
    const e = $('haber'); if (!e) return;
    if (!bos()) { if (ustte) { if (ustte.tur !== 'soz') K.unshift(ustte); kapatKart(); } return; }
    if (ustte) return;
    let k; do k = K.shift(); while (k && k.son && k.son < Date.now()); if (!k) return;
    const o = KART[k.tur](k); ustte = k; k.cikti = Date.now();
    e.innerHTML = `${ik(o.i)}<span><b>${kacis(o.b)}</b>${o.s ? `<small>${kacis(o.s)}</small>` : ''}</span><button class="hTus">${cev(o.t)}</button><button class="hKap" aria-label="${cev('Kapat')}">${ik('kapat')}</button>`;
    e.classList.remove('hidden'); sfx.play('pick');
    e.querySelector('.hTus').onclick = () => { sfx.play('tap'); kapatKart(); o.f(); };
    e.querySelector('.hKap').onclick = () => { sfx.play('tap'); kapatKart(); ilerle(); };
    clearTimeout(kartT); kartT = setTimeout(() => { kapatKart(); ilerle(); }, o.ms);
  }
  function kapatKart() { clearTimeout(kartT); ustte = null; $('haber').classList.add('hidden'); }

  // ---------------- liste ----------------
  const gunYaz = (sn) => { const g = new Date(); g.setHours(0, 0, 0, 0); const d = Math.ceil((g - (Date.now() - sn * 1000)) / 864e5); return sn > 9e7 ? '' : cev(d <= 0 ? 'Bugün oynadı' : d === 1 ? 'Dün oynadı' : '{0} gün önce oynadı', d); };
  const hal = (x) => (cagriVar(x[0]) ? cev('Seni yarışa çağırıyor') : acik(x) ? cev('Şu an oyunda') : gunYaz(x[2]));
  const okunmamis = () => A().L.reduce((n, x) => n + x[3], 0);
  function ciz() {
    const L = A().L;
    $('aListem').innerHTML = L.length ? L.map((x) => `<button class="mSatir" data-no="${x[0]}"><i class="nokta${acik(x) ? ' acik' : ''}"></i><span><b>${kacis(x[1])}</b><small class="${acik(x) ? 'iyi' : ''}">${hal(x)}</small></span>${x[3] ? `<em class="rozet">${x[3]}</em>` : ''}${ik('ileri')}</button>`).join('')
      : `<p class="bos">${cev('Arkadaşını ekle: oyunun içinden yarışa çağır, meydan oku, mesaj gönder.')}</p>`;
    for (const b of $('aListem').querySelectorAll('[data-no]')) b.onclick = () => { sfx.play('tap'); ac(+b.dataset.no); };
    if (ekranda() === 'kisi') kisiCiz(); meydan().rozet(); degisti();
  }
  function liste() { goster('ark'); $('arkSeg').children[0].click(); }

  // ---------------- arkadaş ekle ----------------
  let eklenen = 0;
  const ekNot = (t, iyi) => { $('ekNot').textContent = t; $('ekNot').classList.toggle('kotu', !iyi); };
  async function ekleAc(kod = '') {
    if (!D.ad && !(await adSor())) return;
    $('ekKod').value = kod; ekNot('', 1); $('ekBenim').textContent = A().kod || '······'; $('ekPaylas').disabled = !A().kod; $('arkEkle').classList.remove('hidden');
    if (!A().kod) { if (await yenile()) { $('ekBenim').textContent = A().kod; $('ekPaylas').disabled = false; canliAc(); plan(); } else ekNot(cev(HATA.ag)); }
  }
  async function ekle(kod) {
    if (!D.ad && !(await adSor())) return false;
    try {
      const j = await sor('arkEkle', { k: anahtar(), ad: D.ad, kod });
      if (j.hata) { const t = cev({ yok: 'Bu kodla bir oyuncu bulunamadı.', kendin: 'Bu senin kodun. Arkadaşının kodunu yaz.', dolu: 'Arkadaş listesi dolu.', cok: 'Bugün çok fazla kod denedin. Yarın yine dene.' }[j.hata] || HATA.ag); if ($('arkEkle').classList.contains('hidden')) uyar(t); else ekNot(t); return false; }
      const once = bul(j.no); eklenen = j.no; await yenile(); eklenen = 0; $('arkEkle').classList.add('hidden');
      if (once) uyar(cev('{0} zaten arkadaşın', j.ad)); else kart({ tur: 'yeni', no: j.no, ad: j.ad });
      canliAc(); plan(); return true;
    } catch (e) { if ($('arkEkle').classList.contains('hidden')) uyar(cev(HATA.ag)); else ekNot(cev(HATA.ag)); return false; }
  }
  $('ekBtn').onclick = () => { sfx.play('tap'); ekleAc(); };
  $('ekKapat').onclick = () => { sfx.play('tap'); $('arkEkle').classList.add('hidden'); };
  $('ekKod').oninput = () => { $('ekKod').value = $('ekKod').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); ekNot('', 1); };
  $('ekForm').onsubmit = async (e) => {
    e.preventDefault(); const b = $('ekTamam'), kod = $('ekKod').value; if (b.disabled) return; sfx.play('tap');
    if (kod.length < 6) { ekNot(cev('Arkadaşının 6 harfli kodunu yaz.')); return; }
    b.disabled = true; await ekle(kod); b.disabled = false;
  };
  $('ekPaylas').onclick = async () => {
    sfx.play('tap'); const url = `${adres()}#a${A().kod}`, text = cev('Ski Cross\'ta arkadaş olalım! Kodum: {0}', A().kod);
    try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text}\n${url}`); ekNot(cev('Link kopyalandı. Arkadaşına yapıştır.'), 1); } } catch (e) { if (e.name !== 'AbortError') ekNot(url, 1); }
  };

  // ---------------- arkadaş ekranı ----------------
  let kisi = 0, S = null; // açık arkadaş ve mesajları
  function ac(no) { if (!bul(no)) { liste(); return; } kisi = no; S = null; goster('kisi'); kisiCiz(); sozCiz(); sohbet(); }
  function kisiCiz() {
    const x = bul(kisi); if (!x) { if (ekranda() === 'kisi') liste(); return; }
    $('kiAd').textContent = x[1]; $('kiHal').innerHTML = `<i class="nokta${acik(x) ? ' acik' : ''}"></i>${hal(x)}`;
    const c = cagriVar(kisi); $('kiCagir').lastElementChild.textContent = cev(c ? 'Çağrıya katıl' : 'Yarışa çağır');
  }
  const mesajYaz = ([, tur, v, , ek]) => (tur === 'soz' ? cev(SOZ[v] || '…') : tur === 'cagri' ? cev('Yarışa çağrı') : ek ? `${cev('Meydan okuma')}: ${meydan().ozet(ek)}` : cev('Meydan okuma (süresi doldu)'));
  function sozCiz() {
    const L = $('kiMesaj');
    L.innerHTML = !S ? `<p class="bos">${cev('Mesajlar geliyor…')}</p>` : S.length ? S.map((m, i) => `<${m[1] === 'meydan' && m[4] ? 'button' : 'p'} class="balon${m[0] ? ' ben' : ''}" data-i="${i}">${m[1] === 'soz' ? '' : ik(m[1] === 'cagri' ? 'oyna' : 'bayrak')}<span>${kacis(mesajYaz(m))}</span></${m[1] === 'meydan' && m[4] ? 'button' : 'p'}>`).join('') : `<p class="bos">${cev('Henüz mesaj yok.')}</p>`;
    for (const b of L.querySelectorAll('button')) b.onclick = () => { sfx.play('tap'); meydan().ac(S[b.dataset.i][2]); };
    L.scrollTop = L.scrollHeight;
  }
  async function sohbet() {
    const no = kisi;
    try { const j = await sor('arkSohbet', { k: anahtar(), no }); if (no !== kisi) return; if (j.hata) { yenile(); return; } S = j.mesaj; const x = bul(no); if (x) x[3] = 0; yaz(); meydan().rozet(); if (ekranda() === 'kisi') sozCiz(); } catch (e) { if (no === kisi && !S) $('kiMesaj').innerHTML = `<p class="bos">${cev(HATA.ag)}</p>`; }
  }
  const sozler = () => { $('kiSoz').innerHTML = SOZ.map((s, i) => `<button data-i="${i}">${cev(s)}</button>`).join(''); };
  $('kiSoz').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; sfx.play('tap'); b.disabled = true; const no = kisi, i = b.dataset.i, m = [1, 'soz', i, 0, null]; S = [...(S || []), m]; sozCiz();
    const j = await yolla(no, 'soz', i); if (j.hata) { S = (S || []).filter((q) => q !== m); if (no === kisi) sozCiz(); uyar(cev(HATA[j.hata] || HATA.ag)); } setTimeout(() => { b.disabled = false; }, 1200);
  };
  $('kiCagir').onclick = () => { sfx.play('pick'); const c = cagriVar(kisi); if (c) { delete cagri[kisi]; katil(c); } else cagir(kisi); };
  $('kiMeydan').onclick = () => { sfx.play('pick'); const x = bul(kisi); meydan().hedefle({ no: x[0], ad: x[1] }); meydanSec(x[1]); };
  $('kiGeri').onclick = () => { sfx.play('tap'); liste(); };
  for (const [id, yazi, engel] of [['kiCikar', 'Arkadaşlıktan çıkar', false], ['kiEngel', 'Engelle', true]]) $(id).onclick = async () => {
    const b = $(id); sfx.play('tap'); if (!b.dataset.emin) { b.dataset.emin = 1; b.textContent = cev('Emin misin? Bir daha dokun'); setTimeout(() => { delete b.dataset.emin; b.textContent = cev(yazi); }, 4000); return; }
    const no = kisi, x = bul(no); b.disabled = true;
    try { const j = await sor('arkCikar', { k: anahtar(), no, engel }); if (!j.hata) { A().L = A().L.filter((q) => q[0] !== no); yaz(); uyar(cev(engel ? '{0} engellendi' : '{0} listenden çıkarıldı', x ? x[1] : '')); liste(); ciz(); } } catch (e) { uyar(cev(HATA.ag)); }
    b.disabled = false;
  };

  // ---------------- yarışa çağır ----------------
  const cagrilan = new Map(); // bu odaya çağrılanlar: no -> zaman
  async function cagir(no) {
    const x = bul(no); if (!x) return;
    const kod = oda() || await odaKur(); if (!kod) return;
    cagrilan.set(no, { kod, t: Date.now() }); lobi();
    const j = await yolla(no, 'cagri', kod);
    if (j.hata) { cagrilan.delete(no); uyar(cev(HATA[j.hata] || HATA.ag)); } else if (!j.acik) uyar(cev('{0} şu an oyunda değil. 3 dakika içinde oyunu açarsa çağrını görür.', x[1]));
    lobi(); setTimeout(lobi, 31000);
  }
  // lobide çağrılabilecek arkadaşlar: önce oyunda olanlar
  function lobi() {
    const e = $('lobiArk'), kod = oda(), L = kod ? A().L.filter((x) => !odadakiler().includes(x[0])).slice(0, 8) : [];
    e.classList.toggle('hidden', !L.length); if (!L.length) return;
    $('lobiArkL').innerHTML = L.map((x) => { const c = cagrilan.get(x[0]), son = c && c.kod === kod && Date.now() - c.t < 30000; return `<li><i class="nokta${acik(x) ? ' acik' : ''}"></i><span>${kacis(x[1])}</span><button class="ghostBtn" data-no="${x[0]}" ${son ? 'disabled' : ''}>${cev(son ? 'Çağrıldı' : 'Çağır')}</button></li>`; }).join('');
    for (const b of $('lobiArkL').querySelectorAll('button')) b.onclick = () => { sfx.play('tap'); cagir(+b.dataset.no); };
  }

  // ---------------- odadaki oyuncuyu ekleme: istek odanın içinden gider, karşıdaki kabul edince kodumla eklenir ----------------
  const istenen = new Set();
  // odadaki oyuncu eklenebilir mi: arkadaşım değilse ve oyunun sürümü bunu biliyorsa
  const eklenir = (p, ben) => p && p.id !== ben && Number.isSafeInteger(p.no) && p.no !== A().no && !bul(p.no);
  function ekTus(p, ben, gonder) { // tuş ya da null
    if (!eklenir(p, ben)) return null;
    const b = document.createElement('button'), ciz = () => { const v = istenen.has(p.id); b.disabled = v; b.innerHTML = v ? `${ik('tamam')}<span>${cev('İstendi')}</span>` : `${ik('arti')}<span>${cev('Ekle')}</span>`; };
    b.className = 'ekT'; b.setAttribute('aria-label', cev('{0} oyuncusunu arkadaş ekle', p.name)); ciz();
    b.onclick = async (e) => { e.stopPropagation(); sfx.play('tap'); if (!(await kartim())) { if (D.ad) uyar(cev(HATA.ag)); return; } istenen.add(p.id); ciz(); gonder({ to: p.id, ad: D.ad, kod: A().kod }); };
    return b;
  }
  const istendi = new Set();
  function istekGeldi(d) { if (!d || !/^[A-Z0-9]{6}$/.test(d.kod) || istendi.has(d.kod)) return; istendi.add(d.kod); kart({ tur: 'istek', ad: String(d.ad || '').slice(0, 14) || cev('Kayakçı'), v: d.kod }); }

  sozler();
  return { ciz: () => { sozler(); ciz(); }, ac, durum, yenile, ekleAc, yolla, cagir, lobi, ekTus, istekGeldi, okunmamis, kart, ekran: () => { ciz(); yenile(); }, get L() { return A().L; }, get no() { return A().no || 0; }, sil: () => { canliKapat(); K.length = 0; ciz(); }, HATA, get _() { return { ws, katildi, K, ustte, cagri }; } };
}
