// Oyunun ana dosyası: ağ, kontroller, yarış döngüsü, arayüz
import { EK } from './uyum.js'; // İLK import kalmalı: sayfa ile kod uyuşmuyorsa gerisi hiç çalışmaz
import { MAPS, SPEEDS, OBSTACLES, getMap, locate, tuneMap, buildTrack, trackSteps } from './tracks.js';
import { createPlayer, stepPlayer, stepBullet, stepButtonSteer, botInput, angWrap, driftLevel } from './sim.js';
import { loadPhysics, physicsReady, PhysWorld, FX } from './physics.js';
import { World } from './world.js';
import { parcali } from './adim.js';
import { Sfx } from './audio.js';
import { Net } from './net.js';
import { TRICKS } from './tricks.js';
import { loadProfile, saveProfile, placeReward, lookOf, randomLook } from './profile.js';
import { BOT_NAMES, START_IN } from './room.js';
import { createGardirop } from './gardirop.js';
import { acik } from './features.js';
import { rakipHizi, rakipKur } from './denge.js';
import { LEVELS, levelMapId, levelDifficulty, missionText, missionProgress, evalMission } from './levels.js';
import { yildizMaske, yildizi, say, bolumKaydet, gecildi, kalanDeneme, denemeSay, siradakiNo, rekor, HayaletKayit, hayaletAc, hayaletOku, gorevIsle, arkadasIsle } from './ilerleme.js';
import { createMenu, sureYaz, yildizlar } from './menu.js';
import { gunBilgi, gunHaritasi } from './gunluk.js';
import { createMeydan, linkKodu, meydanHaritasi, pistAyni } from './meydan.js';
import { createArkadas, arkKodu } from './arkadas.js';
import { createSiralama } from './siralama.js';
import { Ders } from './ders.js';
import { Kursu } from './kutlama.js';
import { Olcum, olcumHtml, olcumMetni } from './olcum.js';
import { gonder, istatistikAyar, istatistikHazir, istatistikKur, yarisBasla, yarisBirak, yarisBitti } from './istatistik.js';
import { ik, altin } from './simge.js';
import { titre, titresimAc } from './titresim.js';
import { watchUpdates } from './update.js';
import { sakla } from './saklama.js';
import { cev, dil, dilSec, sayi } from './dil.js';
import { Tempo } from './tempo.js';
import { dosya } from './dosya.js';
import { K, iz, kareBas, baslat, ozet, bitir as kayitBitir } from './kayit.js';
import { yukleme } from './perf.js';
import { iskeletSaat } from './takim.js';
import { autoLevel, autoReport, clearLowMem, cokmeIzi, crashSafe, gfxQuality, lowMem } from './assets.js';

const $ = (id) => document.getElementById(id);
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const COLORS = ['#e63946', '#1d7bf2', '#2bb673', '#f4a100', '#9b5de5', '#ff6fb5', '#00b8c4', '#ff7a1a'];
const ITEM_COLOR = { speed: 0xffc531, ghost: 0x9fe8ff, bullet: 0xff4d4d };
const ITEM_NAME = { speed: 'HIZ!', ghost: 'HAYALET MODU', bullet: 'MERMİ' };

// ---------------- Ayarlar ----------------
const settings = Object.assign({ name: '', color: COLORS[Math.floor(Math.random() * COLORS.length)], sens: 24, invert: false, sound: true, center: 0, autoCenter: true, btnFeel: 'normal', efekt: 1, muzik: 0.7, boy: 'normal', solak: false, titresim: true, yardim: false, kayit: true },
  JSON.parse(localStorage.getItem('buzkayagi') || '{}'));
if (settings.sound === false) { settings.efekt = settings.muzik = 0; settings.sound = true; } // eski kayıt: tek ses düğmesi vardı
const saveSettings = () => localStorage.setItem('buzkayagi', JSON.stringify(settings));

const profile = loadProfile();
const world = new World($('game'));
const sfx = new Sfx();
const shop = createGardirop({
  profile, world, sfx, getColor: () => settings.color,
  onChange: () => { updateWallet(); if (joined && socket.id) join(); },
  toast: (m) => { const el = $('connInfo'); flashMsg(m); },
});
function updateWallet() { for (const id of ['menuGold', 'shopGold', 'gorevGold']) { const el = $(id); if (el) el.textContent = sayi(profile.gold); } }
let flashT = 0;
function flashMsg(m) {
  const el = $('tiltWarn');
  el.textContent = m; el.classList.remove('hidden'); el.style.background = 'rgba(20,60,120,.92)';
  clearTimeout(flashT); flashT = setTimeout(() => { el.classList.add('hidden'); el.style.background = ''; }, 2200);
}
sfx.setLevels(settings.efekt, settings.muzik); sfx.sade = lowMem();
titresimAc(settings.titresim);
const olcum = new Olcum();
let kursu = null; // sonuç ekranının arkasındaki kürsü
// ses ilk dokunuşta açılır; menüde müzik başlar
const sesAc = () => { sfx.unlock(); if (!sfx.istenen && !race) sfx.music('menu'); };
// yarışta ses açıkken her dokunuşta çalışmasın
for (const ad of ['pointerdown', 'touchend', 'keydown']) addEventListener(ad, () => { if (race && sfx.ctx && sfx.ctx.state === 'running') return; sesAc(); }, { capture: true, passive: true });

// ---------------- Ağ (telefonlar arası, sunucusuz) ----------------
const socket = new Net();
let myId = null;
let room = null;
let joined = false;
let arkadas = null, gidenNo = null; // arkadaşlar (aşağıda kurulur); odaya bildirilen arkadaş numaram

socket.on('disconnect', () => {
  if (!joined) return;
  joined = false;
  leaveToMenu(cev('Oda kapandı ya da bağlantı koptu. Odayı kuran kişi uygulamadan çıkmış olabilir.'));
});
socket.on('full', () => { joined = false; leaveToMenu(cev('Oda dolu (en fazla 8 kişi).')); });
socket.on('hello', (d) => {
  myId = d.id; room = d.room; join(); renderLobby();
  if (race || hazirlik) yarisEsitle(d);
});
// kopan bağlantı: oyuncu kaymayı sürdürür, bağlantı arkada yenilenir
socket.on('kopuyor', () => { if (race) toast(cev('Bağlantı koptu, yenileniyor')); else flashMsg(cev('Bağlantı koptu, yenileniyor')); });
socket.on('bagland', () => { if (race) toast(cev('Yeniden bağlandın'), '#7dffb5'); else flashMsg(cev('Yeniden bağlandın')); });
socket.on('devraldin', () => { if (!race) { flashMsg(cev('Odayı artık sen yönetiyorsun')); if (socket.hizliOda) hizliKur(); } });
socket.durumAl = () => ({
  room,
  yaris: race && !race.bekliyor && track ? {
    raceId: race.id, roster: [...race.entries.values()].map((e) => e.ro), finish: race.finishList,
    boxes: track.boxes.map(() => true), boxTypes: track.boxes.map((b) => b.type), kalan: race.finishDeadline ? Math.max(500, race.finishDeadline - performance.now()) : 0,
  } : null,
});
// Yeniden bağlanan ya da odayı devralan telefon yarışı kurucunun bildiği duruma getirir.
function yarisEsitle(d) {
  const y = d.yaris;
  if (!y || (race && race.id !== y.raceId)) {
    if (hazirlik || (race && race.bekliyor) || !d.sonuc || !race || d.sonuc.raceId !== race.id) { hazirlik = null; yukleKapat(); if (race) yarisKapat(); $('veil').classList.remove('on'); show('lobby'); checkRotate(); }
    else socket.fire('results', d.sonuc);
    return;
  }
  const an = () => performance.now() + y.startIn;
  if (hazirlik) { if (y.at) hazirlik.startAt = an(); return; }
  if (race.bekliyor) { if (y.at) { race.bekliyor = false; race.startAt = an(); } return; }
  for (const id of [...race.entries.keys()]) if (id !== 'hayalet' && !y.ids.includes(id)) socket.fire('leftRace', { ids: [id] });
  race.finishList = y.finish; race.finishDeadline = y.kalan ? performance.now() + y.kalan : 0;
  for (const b of track.boxes) { b.active = !y.kapali.includes(b.i); world.setBoxActive(b.i, b.active); }
  const kurucu = room.hostId === myId;
  for (const e of race.entries.values()) {
    if (e.ro.bot) { if (e.local !== kurucu) botDevri(e, kurucu); }
    if (e.local && e.st.finished && !y.finish.some((f) => f.pid === e.ro.id)) socket.emit('finish', { pid: e.ro.id, time: e.st.finishTime });
  }
}
// bilgisayar rakiplerini odayı yöneten telefon sürer; oda el değiştirince olduğu yerden yeni telefon sürdürür
function botDevri(e, benim) {
  if (race.pw) race.pw.remove(e.ro.id);
  e.ro.owner = benim ? myId : room.hostId; e.local = benim; e.govde = null;
  const s = e.st, v = e.view;
  if (benim) {
    Object.assign(s, { x: v.x, z: v.z, heading: v.heading, vdir: v.vdir, speed: v.speed, vx: v.vx, vz: v.vz, prog: v.prog, trackD: v.prog, hint: Math.max(0, Math.min(track.N - 1, Math.round(v.prog / 2))), y: undefined });
    const f = race.finishList.find((x) => x.pid === e.ro.id);
    if (f) { s.finished = true; s.finishTime = f.time; }
  } else { e.net = null; e.view = { x: s.x, z: s.z, heading: s.heading, vdir: s.vdir, speed: s.speed, steer: 0, drift: 0, ghost: false, spin: 0, wobble: false, boost: 0, prog: s.prog, lap: 0, vx: s.vx, vz: s.vz }; }
}
socket.on('room', (r) => { room = r; renderLobby(); onHazirla(); });

function leaveToMenu(msg) {
  socket.close();
  hazirlik = null;
  yukleKapat();
  if (race) { yarisBirak('koptu', yarisDurum()); yarisKapat(); kursuKaldir(); }
  $('connInfo').textContent = msg || '';
  show(msg ? 'ark' : 'menu');
  checkRotate();
}

// ---------------- Giriş ekranı ----------------
$('name').value = settings.name;
function renderColors() {
  const box = $('colors');
  box.innerHTML = '';
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.style.background = c;
    if (c === settings.color) b.className = 'sel';
    b.setAttribute('aria-label', c);
    b.onclick = () => { settings.color = c; saveSettings(); renderColors(); sfx.play('tap'); };
    box.appendChild(b);
  }
}
renderColors();

function join() {
  joined = true;
  gidenNo = arkadas ? arkadas.no : 0;
  socket.emit('join', { v: 2, name: settings.name || cev('Kayakçı'), color: settings.color, look: lookOf(profile), no: gidenNo });
}

// Yönlendirme: 'tilt' telefonu eğerek, 'btn' ekrandaki sol/sağ tuşlarla. İlk oyunda bir kez sorulur.
const btnMode = () => settings.control === 'btn';
function setControl(v) {
  settings.control = v; saveSettings();
  releaseSteer();
  document.body.classList.toggle('btnMode', btnMode());
}
let askControlDone = null;
function askControl() {
  $('controlAsk').classList.remove('hidden');
  return new Promise((r) => { askControlDone = r; });
}
for (const b of $('controlAsk').querySelectorAll('button')) {
  b.onclick = () => { setControl(b.dataset.v); $('controlAsk').classList.add('hidden'); if (askControlDone) askControlDone(); askControlDone = null; };
}

async function prepare() {
  if (!settings.control) await askControl(); // seçim de bir dokunuş: iOS sensör izni hemen ardından istenebilir
  adYaz();
  sfx.unlock();
  if (!btnMode()) await requestTilt();
  tryFullscreen();
}
function adYaz() { settings.name = $('name').value.trim().slice(0, 14) || cev('Kayakçı'); saveSettings(); }
$('name').onchange = adYaz;
function busy(on, msg) {
  $('hostBtn').disabled = $('joinBtn').disabled = $('hizliBtn').disabled = on;
  $('connInfo').textContent = msg || '';
}

$('hostBtn').onclick = async () => {
  await prepare();
  busy(true, cev('Oda kuruluyor…'));
  try {
    await socket.host();
    busy(false);
    show('lobby');
  } catch (e) {
    busy(false, cev('Oda kurulamadı. İnternet bağlantını kontrol et. ({0})', e.type || e.message));
  }
};

$('joinBtn').onclick = async () => {
  const code = $('code').value.trim().toUpperCase();
  if (code.length < 4) { $('connInfo').textContent = cev('Arkadaşının ekranındaki 4 haneli oda kodunu yaz.'); return; }
  await prepare();
  busy(true, cev('Odaya bağlanılıyor…'));
  try {
    await socket.join(code);
    busy(false);
    show('lobby');
  } catch (e) {
    busy(false, e.message);
  }
};
$('code').addEventListener('input', () => { $('code').value = $('code').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });
const davet = /^#[A-Za-z0-9]{4}$/.test(location.hash); // davet linkiyle gelen doğrudan katılma ekranını görür
if (davet) $('code').value = location.hash.slice(1).toUpperCase();

$('leaveBtn').onclick = () => { joined = false; leaveToMenu(''); };
$('shareBtn').onclick = async () => {
  const url = SITE() + '#' + socket.code;
  const text = `${cev('Ski Cross odama gel! Oda kodu: {0}', socket.code)}\n${url}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Ski Cross', text, url });
    else { await navigator.clipboard.writeText(text); $('shareBtn').lastElementChild.textContent = cev('Kopyalandı'); }
  } catch (e) { /* vazgeçildi */ }
};

const EKRAN = ['menu', 'ark', 'profil', 'gorev', 'lobby', 'results', 'settings', 'shop', 'solo', 'dur', 'olcum', 'gizlilik', 'gunYaris', 'meydan', 'kisi'];
const UYGULAMA = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); // iPhone/Android uygulaması içinde
let curScreen = 'menu', shopReturn = 'menu', settingsReturn = 'menu';
function show(screen) {
  if (screen === 'shop' && curScreen !== 'shop') { shopReturn = curScreen; shop.show(); }
  if (screen !== 'shop' && shop.open) shop.hide();
  if (screen === 'settings' && curScreen !== 'settings' && curScreen !== 'olcum' && curScreen !== 'gizlilik') settingsReturn = curScreen;
  if (screen !== 'results' && !(screen === 'shop' && curScreen === 'results')) kursuKaldir();
  curScreen = screen;
  onHazirla();
  if (!race) setTimeout(gonder, 900);
  updateWallet(); if (screen === 'menu') siradakiYaz();
  for (const s of EKRAN) $(s).classList.toggle('hidden', s !== screen);
  $('hud').classList.toggle('hidden', screen !== 'hud' && !(race && (screen === 'dur' || screen === 'settings')));
  document.body.dataset.ekran = screen;
  if (!race && sfx.istenen !== 'menu' && sfx.ctx) sfx.music('menu');
  menuSahne(); if (arkadas) arkadas.durum();
}

// iPhone Safari tam ekran API'sini desteklemez: tek yol Ana Ekrana ekleyip oradan açmak.
const isIOS = /iPhone|iPod/.test(navigator.userAgent);
const standalone = window.navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
if (isIOS && !standalone && !UYGULAMA) $('iosHint').classList.remove('hidden');
function tryFullscreen() {
  const el = document.documentElement;
  if (!el.requestFullscreen && el.webkitRequestFullscreen && !document.webkitFullscreenElement) { try { el.webkitRequestFullscreen(); } catch (e) { /* yok */ } return; }
  if (el.requestFullscreen && !document.fullscreenElement) {
    el.requestFullscreen({ navigationUI: 'hide' }).then(() => {
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    }).catch(() => {});
  }
}

// ---------------- Lobi ----------------
function isHost() { return room && room.hostId === myId; }
function renderLobby() {
  if (!room) return;
  $('roomCode').textContent = socket.code || '';
  const pl = $('playerList');
  pl.innerHTML = '';
  for (const p of room.players) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="dot" style="background:${p.color}"></span><span></span>${p.id === room.hostId ? `<span class="tag">${cev('KURUCU')}</span>` : ''}`;
    li.children[1].textContent = p.name + (p.id === myId ? cev(' (sen)') : '');
    const ek = arkadas && !soloMode && arkadas.ekTus(p, myId, arkIstek); if (ek) li.appendChild(ek);
    pl.appendChild(li);
  }
  for (let i = 0; i < room.bots; i++) {
    const li = document.createElement('li');
    li.innerHTML = '<span class="dot" style="background:#889"></span><span>Bot</span>';
    pl.appendChild(li);
  }
  const host = isHost();
  const ml = $('mapList');
  ml.innerHTML = '';
  for (const m of MAPS) {
    const b = document.createElement('button');
    b.className = 'map' + (m.id === room.mapId ? ' sel' : '');
    b.innerHTML = `<b></b><span></span>`;
    b.children[0].textContent = cev(m.name);
    b.children[1].textContent = cev(m.desc);
    b.disabled = !host;
    b.onclick = () => socket.emit('config', { mapId: m.id });
    ml.appendChild(b);
  }
  $('botsVal').textContent = room.bots;
  for (const [id, key] of [['speedSeg', 'speed'], ['obstSeg', 'obst']]) {
    markSeg(id, room[key] || 'normal');
    for (const b of $(id).children) b.disabled = !host;
  }
  $('raceSetNote').textContent = host ? cev('Herkes bu ayarla yarışır.') : cev('Kurucu seçer, herkes aynı ayarla yarışır.');
  document.querySelectorAll('.step').forEach((b) => { b.disabled = !host; });
  $('startBtn').classList.toggle('hidden', !host);
  $('startBtn').disabled = room.phase !== 'lobby';
  $('lobby').classList.toggle('hizli', socket.hizliOda); if (arkadas) arkadas.lobi();
  $('lobbyNote').textContent = room.phase !== 'lobby'
    ? cev('Yarış sürüyor, bir sonrakine katılacaksın.')
    : socket.hizliOda ? cev('Oyuncu bekleniyor. Yarış kendiliğinden başlar.') : host ? cev('Kurucusun: haritayı seç ve başlat. Yalnızsan bot ekleyebilirsin.') : cev('Kurucu yarışı başlatınca başlayacak.');
}
document.querySelectorAll('.step').forEach((b) => {
  b.onclick = () => {
    const k = b.dataset.k, d = Number(b.dataset.d);
    socket.emit('config', { [k]: (room[k] || 0) + d });
  };
});
for (const [id, key, list] of [['speedSeg', 'speed', SPEEDS], ['obstSeg', 'obst', OBSTACLES]]) {
  for (const o of list) { const b = document.createElement('button'); b.dataset.v = o.id; $(id).appendChild(b); }
  $(id).onclick = (e) => { if (e.target.dataset.v && isHost()) socket.emit('config', { [key]: e.target.dataset.v }); };
}
function lobiSecenekleri() { for (const [id, list] of [['speedSeg', SPEEDS], ['obstSeg', OBSTACLES]]) list.forEach((o, i) => { $(id).children[i].textContent = cev(o.name); }); }
lobiSecenekleri();
$('startBtn').onclick = async () => {
  const t = await pistBekle(room.mapId, room.speed, room.obst);
  if (!t) return;
  if (isHost()) socket.emit('start', { boxTypes: t.boxes.map((b) => b.type) }); else yukleKapat();
};

// ---------------- Eğim (direksiyon) ----------------
// Telefon yatay tutulur, direksiyon gibi çevrilir. Ham sensör verisi sıçrama elemesi + alçak
// geçiren filtreden geçer; ortada yumuşak ölü bölge ve hassas bir tepki eğrisi vardır
// (az eğim = geniş dönüş, çok eğim = keskin dönüş).
const tilt = { ok: false, raw: 0, f: 0, init: false, last: 0, state: 'idle', center: null };
async function requestTilt() {
  if (!window.isSecureContext) { tiltProblem('insecure'); return; }
  if (typeof DeviceOrientationEvent === 'undefined') { tiltProblem('none'); return; }
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r !== 'granted') { tiltProblem('denied'); return; }
    }
  } catch (e) {
    // iOS: izin yalnızca bir dokunuşla istenebilir; reddedilmişse ya da hata olursa bildir
    if (String(e && e.name) === 'NotAllowedError') { tiltProblem('denied'); return; }
  }
  tilt.state = 'asked';
  // izin verildi ama birkaç saniyede veri gelmediyse uyar (masaüstü ya da sensörsüz cihaz)
  setTimeout(() => { if (!tilt.ok && isTouch()) tiltProblem('nodata'); }, 2500);
}
const isTouch = () => 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const TILT_MSG = {
  insecure: 'Eğim sensörü yalnızca güvenli (https) bağlantıda çalışır. Oyunu https:// ile başlayan linkten aç.',
  none: 'Bu tarayıcı eğim sensörünü desteklemiyor. Safari (iPhone) veya Chrome (Android) ile aç.',
  denied: 'Hareket sensörü izni verilmedi, direksiyon çalışmaz. iPhone: sayfayı yenile ve sorulduğunda "İzin Ver"e bas (gerekirse Ayarlar › Safari › Hareket ve Yön Erişimi\'ni aç).',
  nodata: 'Eğim sensöründen veri gelmiyor. Telefonun hareket sensörü kapalı olabilir; sayfayı yenileyip tekrar dene.',
};
function tiltProblem(kind) {
  if (tilt.ok && kind === 'nodata') return;
  tilt.state = kind;
  const w = $('tiltWarn');
  if (w) {
    w.textContent = cev(TILT_MSG[kind]); w.classList.remove('hidden');
    clearTimeout(tiltProblem.t); tiltProblem.t = setTimeout(() => w.classList.add('hidden'), 9000);
  }
}
function screenAngle() {
  if (screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle;
  return typeof window.orientation === 'number' ? window.orientation : 0;
}
// Yatay tutulan telefonun direksiyon açısı (derece). Sağa çevirme = pozitif.
function rawWheel(e) {
  const a = ((screenAngle() % 360) + 360) % 360;
  let b = e.beta;
  // telefon dik konumu geçince Euler açısı takla atar, düzelt
  if (b > 90) b = 180 - b; else if (b < -90) b = -180 - b;
  if (a === 90) return b;
  if (a === 270) return -b;
  return e.gamma; // dikey tutuluyorsa (yedek)
}
window.addEventListener('deviceorientation', (e) => {
  if (e.beta == null) return;
  const w = rawWheel(e);
  if (!tilt.ok) {
    tilt.ok = true;
    if (tilt.state !== 'denied') $('tiltWarn')?.classList.add('hidden');
  }
  if (!tilt.init) { tilt.raw = tilt.f = w; tilt.init = true; tilt.last = performance.now(); return; }
  // sıçrama elemesi: tek örnekte 35°'den büyük sıçrama sensör hatasıdır, sınırla
  tilt.raw += Math.max(-35, Math.min(35, w - tilt.raw));
});
// Alçak geçiren filtre (zaman sabiti ~35 ms, hızlı çevirişte ~15 ms): titreşimi alır, tepkiyi geciktirmez
function filterTilt() {
  const now = performance.now();
  const dt = Math.min(0.1, (now - tilt.last) / 1000);
  tilt.last = now;
  // hızlı hareketlerde filtre gevşer (tepki), dururken sıkılaşır (titreme yok)
  const speed = Math.abs(tilt.raw - tilt.f) / Math.max(dt, 1e-3);
  const tau = speed > 90 ? 0.015 : 0.035;
  tilt.f += (tilt.raw - tilt.f) * (1 - Math.exp(-dt / tau));
  return tilt.f;
}
function wheelAngle() { return tilt.ok ? tilt.f : 0; }
const tiltCenter = () => (tilt.center ?? settings.center);
function tiltSteer() {
  if (!tilt.ok) return 0;
  let deg = filterTilt() - tiltCenter();
  if (settings.invert) deg = -deg;
  const DZ = 1.2; // yumuşak ölü bölge: ortada titreme direksiyona geçmez
  const m = Math.max(0, Math.abs(deg) - DZ) / Math.max(4, settings.sens - DZ);
  const x = Math.min(1, m);
  // tepki eğrisi: küçük eğimde ince ayar, büyük eğimde tam dönüş
  return Math.sign(deg) * x * (0.7 + 0.3 * x);
}
// Yarış başında: geri sayımın son saniyesindeki ortalama tutuş nötr kabul edilir
const autoCal = { sum: 0, n: 0 };
function autoCalibrate(phase) {
  if (!settings.autoCenter || !tilt.ok) return;
  if (phase === 'reset') { autoCal.sum = 0; autoCal.n = 0; tilt.center = null; return; }
  if (phase === 'sample') { autoCal.sum += filterTilt(); autoCal.n++; return; }
  if (phase === 'apply' && autoCal.n > 10) {
    const c = autoCal.sum / autoCal.n;
    if (Math.abs(c - settings.center) < 35) tilt.center = c;
  }
}

$('tiltTest').onclick = async () => {
  await requestTilt();
  const t = setInterval(() => {
    if ($('lobby').classList.contains('hidden')) return clearInterval(t);
    $('tiltVal').textContent = tilt.ok ? cev('Direksiyon: {0}%', (tiltSteer() * 100).toFixed(0)) : cev(TILT_MSG[tilt.state] || 'Sensör verisi bekleniyor…');
  }, 100);
};

// ---------------- Dokunma ve klavye ----------------
const input = { brake: false, tapQueued: false, boostQueued: false, itemQueued: false, jumpQueued: false, keySteer: 0, btnSteer: 0, aim: 0, aiming: false };
const touches = new Map();
// Basınca: yeterli hız ve eğim varsa drift başlar (ikinci basış gerekmez); basılı tutup eğim yoksa fren.
// Telefonu tutarken ekrana değen parmak kayakçıyı çıkışta tutmasın: sayım sırasında ve çıkıştan sonraki 2 saniyede
// başlayan dokunuş ile ekranın yan kenarına değen avuç fren sayılmaz (kalkıp yeniden basınca sayılır).
const FREN_KENAR = 24; // px
function pressStart(id, x) {
  const kenar = x !== undefined && (x < FREN_KENAR || x > innerWidth - FREN_KENAR);
  touches.set(id, !kenar && !(race && performance.now() < race.startAt + 2000));
  frenBak(); input.tapQueued = true;
}
function pressEnd(id) { touches.delete(id); frenBak(); }
function frenBak() { input.brake = [...touches.values()].includes(true); }
// Android bazen parmağın kalktığını bildirmez (sistem hareketi, ekran dönmesi): ekranda olmayan dokunuşlar silinir
function dokunusEsle(e) {
  const ekranda = new Set([...e.touches].map((t) => 't' + t.identifier));
  for (const id of touches.keys()) if (id[0] === 't' && !ekranda.has(id)) touches.delete(id);
  frenBak();
}
const canvas = $('game');
canvas.addEventListener('touchstart', (e) => { e.preventDefault(); for (const t of e.changedTouches) pressStart('t' + t.identifier, t.clientX); }, { passive: false });
canvas.addEventListener('touchend', (e) => { e.preventDefault(); for (const t of e.changedTouches) pressEnd('t' + t.identifier); }, { passive: false });
canvas.addEventListener('touchcancel', (e) => { for (const t of e.changedTouches) pressEnd('t' + t.identifier); });
for (const n of ['touchstart', 'touchend', 'touchcancel']) window.addEventListener(n, dokunusEsle, { passive: true, capture: true });
window.addEventListener('blur', () => { touches.clear(); frenBak(); });
canvas.addEventListener('mousedown', () => pressStart('m'));
window.addEventListener('mouseup', () => { if (touches.has('m')) pressEnd('m'); });
function bindBtn(el, fn) {
  el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false });
  el.addEventListener('mousedown', (e) => { e.stopPropagation(); fn(); });
}
bindBtn($('boostBtn'), () => { input.boostQueued = true; });
bindBtn($('jumpBtn'), () => { input.jumpQueued = true; });
// Güç tuşu: mermide joystick gibi basılı tut, sağa/sola kaydırarak nişan al, bırakınca ateş et.
// Diğer güçler dokununca hemen kullanılır.
const AIM_MAX = 0.75, AIM_PX = 70;
let aimTouch = null;
function myItem() { const e = race && race.entries.get(myId); return e ? e.st.item : null; }
function aimStart(id, x) {
  if (myItem() !== 'bullet') { input.itemQueued = true; return; }
  aimTouch = { id, x0: x };
  input.aiming = true; input.aim = 0;
  $('itemBtn').classList.add('aiming');
}
function aimMove(id, x) {
  if (!aimTouch || aimTouch.id !== id) return;
  const dx = Math.max(-AIM_PX, Math.min(AIM_PX, x - aimTouch.x0));
  input.aim = (dx / AIM_PX) * AIM_MAX;
  $('aimKnob').style.transform = `translateX(${dx * 0.45}px)`;
}
function aimEnd(id) {
  if (!aimTouch || aimTouch.id !== id) return;
  aimTouch = null;
  input.itemQueued = true; // bırakınca ateş
  input.aiming = false;
  $('itemBtn').classList.remove('aiming');
  $('aimKnob').style.transform = '';
}
{
  const b = $('itemBtn');
  b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); const t = e.changedTouches[0]; aimStart('t' + t.identifier, t.clientX); }, { passive: false });
  window.addEventListener('touchmove', (e) => { if (!aimTouch) return; for (const t of e.changedTouches) aimMove('t' + t.identifier, t.clientX); }, { passive: true });
  window.addEventListener('touchend', (e) => { if (!aimTouch) return; for (const t of e.changedTouches) aimEnd('t' + t.identifier); });
  window.addEventListener('touchcancel', (e) => { if (!aimTouch) return; for (const t of e.changedTouches) aimEnd('t' + t.identifier); });
  b.addEventListener('mousedown', (e) => { e.stopPropagation(); aimStart('m', e.clientX); });
  window.addEventListener('mousemove', (e) => aimMove('m', e.clientX));
  window.addEventListener('mouseup', () => aimEnd('m'));
}
// Sol/sağ yönlendirme tuşları (tuş modu). Parmak tuşun dışına kaysa da bırakana kadar basılı sayılır.
const steerHeld = new Map(); // dokunuş -> -1 | 1
function releaseSteer(id) {
  if (id === undefined) steerHeld.clear(); else steerHeld.delete(id);
  const dirs = [...steerHeld.values()];
  $('leftBtn').classList.toggle('on', dirs.includes(-1));
  $('rightBtn').classList.toggle('on', dirs.includes(1));
}
for (const [el, dir] of [[$('leftBtn'), -1], [$('rightBtn'), 1]]) {
  const press = (id) => { steerHeld.set(id, dir); el.classList.add('on'); };
  el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); for (const t of e.changedTouches) press('t' + t.identifier); }, { passive: false });
  for (const n of ['touchend', 'touchcancel']) el.addEventListener(n, (e) => { for (const t of e.changedTouches) releaseSteer('t' + t.identifier); });
  el.addEventListener('mousedown', (e) => { e.stopPropagation(); press('m'); });
}
window.addEventListener('mouseup', () => releaseSteer('m'));
window.addEventListener('blur', () => releaseSteer());
document.body.classList.toggle('btnMode', btnMode());
// Kısa dokunuş küçük düzeltme, basılı tutmak giderek sertleşen dönüş; bırakınca hızla ortalanır.
function buttonSteer(dt) {
  const dirs = new Set(steerHeld.values());
  input.btnSteer = stepButtonSteer(input.btnSteer, dirs.size === 1 ? [...dirs][0] : 0, dt, settings.btnFeel);
  return input.btnSteer;
}

const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (keys.has(e.code)) return;
  keys.add(e.code);
  if (e.code === 'Space') { pressStart('k'); e.preventDefault(); }
  if (e.code === 'ShiftLeft' || e.code === 'ArrowUp' || e.code === 'KeyW') input.boostQueued = true;
  if (e.code === 'KeyE' || e.code === 'ControlLeft' || e.code === 'KeyF') input.itemQueued = true;
  if (e.code === 'KeyJ' || e.code === 'KeyZ' || e.code === 'ArrowDown') input.jumpQueued = true;
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space') pressEnd('k');
});
function steerInput() {
  let k = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) k -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) k += 1;
  input.keySteer += (k - input.keySteer) * 0.25;
  if (k !== 0 || Math.abs(input.keySteer) > 0.02) return input.keySteer;
  const s = btnMode() ? buttonSteer(FIXED) : tiltSteer();
  return settings.yardim ? Math.max(-1, Math.min(1, s + donusYardimi() * (1 - Math.min(1, Math.abs(s) * 1.6)))) : s;
}

// Dönüş yardımı: oyuncu elini gevşetince kayakçı pistin yönüne hafifçe döner; oyuncunun kendi dönüşü hep baskındır
function donusYardimi() {
  const e = race && race.entries.get(myId); if (!e || !track) return 0;
  const st = e.st, s = track.samples[Math.max(0, Math.min(track.N - 1, Math.round((st.trackD + 8 + st.speed * 0.5) / 2)))];
  return Math.max(-0.45, Math.min(0.45, -angWrap(Math.atan2(s.x - st.x, s.z - st.z) - st.heading) * 1.1));
}

// ---------------- Ayarlar ekranı ----------------
$('sens').value = settings.sens;
$('sensVal').textContent = `(${settings.sens}°)`;
$('invert').checked = settings.invert;
const GFX_NAME = { low: 'Düşük', mid: 'Orta', high: 'Yüksek' };
const GFX_INFO = {
  auto: 'Telefonunun gücünü yarışta ölçüp en uygun seviyeyi kendisi seçer.',
  low: 'En akıcı ve en az ısıtan ayar. Telefon takılıyor veya ısınıyorsa bunu seç.',
  mid: 'Dengeli: renkler ve gölgeler durur, çözünürlük biraz düşer, parlama efekti kapanır.',
  high: 'En iyi görüntü. Güçlü telefonlar için.',
};
// yarışta ya da 3D sahne ekrandayken hemen uygulanır; menüde pist yeni ayarla baştan hazırlanır
function grafikDegisti() {
  if (race || sahneCanli) { if (!race) pistBirak(); world.setQuality(!!race); return; }
  pistBirak(); track = null; world.dropTrack(); world.setQuality(false); onHazirla();
}
const gfxChoice = () => (settings.gfx in GFX_INFO ? settings.gfx : 'auto');
let gfxPick = null; // dokunulan ama henüz uygulanmayan seviye
let gfxDone = false;
function markSeg(id, val) {
  for (const b of $(id).children) { const on = b.dataset.v === val; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
}
function renderSettings() {
  const cur = gfxPick || gfxChoice();
  markSeg('gfxSeg', cur);
  $('fpsHigh').checked = settings.fps === 'high';
  const hz = tempo.yarisHz(true), az = tempo.yarisHz(false);
  $('fpsInfo').textContent = hz > az + 5 ? cev('Kapalıyken yarış saniyede {0} kare çizer. Açınca {1} kareye çıkar: daha akıcı, ama telefon daha çok ısınır.', az, hz)
    : cev('Bu telefonda oyun zaten saniyede en çok {0} kare çizebiliyor, bu seçenek bir şey değiştirmez.', hz);
  $('efektR').value = settings.efekt * 100; $('muzikR').value = settings.muzik * 100;
  markSeg('boySeg', settings.boy); $('solak').checked = settings.solak; $('titresim').checked = settings.titresim; $('yardim').checked = settings.yardim; $('kayitAc').checked = settings.kayit;
  markSeg('langSeg', dil());
  markSeg('ctrlSeg', btnMode() ? 'btn' : 'tilt');
  markSeg('feelSeg', settings.btnFeel);
  $('gfxInfo').textContent = cev(GFX_INFO[cur]) + (cur === 'auto' ? cev(' Şu an: {0}.', cev(GFX_NAME[autoLevel()])) : '') + (crashSafe() ? cev(' Oyun çöktüğü için bellek tasarrufu açıldı; kapatmak istersen Yüksek\'e basıp uygula.') : lowMem() ? cev(' Bu telefonda çökmeyi önleyen bellek tasarrufu açık.') : '');
  // çökme sonrası tasarruf açıkken Yüksek'e yeniden dokunmak da bir değişikliktir
  const pending = !!gfxPick && (gfxPick !== gfxChoice() || (gfxPick === 'high' && crashSafe()));
  $('gfxApply').classList.toggle('hidden', !pending);
  $('gfxDone').classList.toggle('hidden', pending || !gfxDone);
  $('abortBtn').classList.toggle('hidden', !race || !!soloMode || !isHost());
}
function openSettings() { gfxPick = null; gfxDone = false; $('langNote').classList.add('hidden'); show('settings'); renderSettings(); }
$('gfxSeg').onclick = (e) => {
  const v = e.target.dataset.v;
  if (!v) return;
  gfxPick = v; gfxDone = false;
  renderSettings();
};
$('gfxApply').onclick = () => {
  const b = $('gfxApply');
  if (b.disabled || !gfxPick) return;
  b.disabled = true; b.textContent = cev('Uygulanıyor…');
  setTimeout(() => { // önce yazı görünsün, sonra sahne değişsin
    settings.gfx = gfxPick; saveSettings();
    if (gfxPick === 'high') clearLowMem(); // oyuncu yüksek grafiği seçerse çökme sonrası tasarrufu da kaldır
    gfxPick = null;
    try { grafikDegisti(); gfxDone = true; } finally { b.disabled = false; b.textContent = cev('Uygula'); renderSettings(); }
  }, 60);
};
$('fpsHigh').onchange = () => { settings.fps = $('fpsHigh').checked ? 'high' : 'normal'; saveSettings(); renderSettings(); };
$('efektR').oninput = () => { settings.efekt = $('efektR').value / 100; sfx.unlock(); sfx.setLevels(settings.efekt, settings.muzik); saveSettings(); };
$('efektR').onchange = () => sfx.play('coin');
$('muzikR').oninput = () => { settings.muzik = $('muzikR').value / 100; sfx.unlock(); sfx.setLevels(settings.efekt, settings.muzik); saveSettings(); };
// tuşların boyu ve hangi elde durduğu
function tusDuzeni() { document.body.dataset.boy = settings.boy; document.body.classList.toggle('solak', settings.solak); }
tusDuzeni();
$('boySeg').onclick = (e) => { const v = e.target.dataset.v; if (!v) return; settings.boy = v; saveSettings(); tusDuzeni(); renderSettings(); };
$('solak').onchange = () => { settings.solak = $('solak').checked; saveSettings(); tusDuzeni(); };
$('titresim').onchange = () => { settings.titresim = $('titresim').checked; titresimAc(settings.titresim); saveSettings(); titre(40); };
$('yardim').onchange = () => { settings.yardim = $('yardim').checked; saveSettings(); };
$('kayitAc').onchange = () => { settings.kayit = $('kayitAc').checked; saveSettings(); istatistikAyar(); };
$('gizlilikBtn').onclick = () => { sfx.play('tap'); $('siraSil').classList.toggle('hidden', !sira.kayitli()); show('gizlilik'); };
$('siraSil').onclick = async () => {
  const b = $('siraSil'); if (!b.dataset.emin) { b.dataset.emin = 1; b.textContent = cev('Emin misin? Silmek için bir daha dokun'); setTimeout(() => { delete b.dataset.emin; b.textContent = cev('Sıralamadaki kaydımı sil'); }, 4000); return; }
  b.disabled = true; const ok = await sira.sil(); b.disabled = false; if (ok) { b.classList.add('hidden'); arkadas.sil(); } flashMsg(cev(ok ? 'Sıralamadaki kaydın silindi' : 'Bağlantı kurulamadı. İnternetini kontrol et.'));
};
$('gizlilikGeri').onclick = () => { show('settings'); renderSettings(); };
$('olcumBtn').onclick = () => { $('olcumListe').innerHTML = olcumHtml(); show('olcum'); };
$('olcumGeri').onclick = () => { show('settings'); renderSettings(); };
$('olcumKopya').onclick = async () => { try { await navigator.clipboard.writeText(olcumMetni()); flashMsg(cev('Kopyalandı')); } catch (e) { flashMsg(cev('Kopyalanamadı')); } };
// Yazılar hemen değişir. Pistteki tabelalar pistle birlikte kurulur: yarışta değilsek pist yeni dilde baştan hazırlanır.
$('langSeg').onclick = (e) => {
  const v = e.target.dataset.v;
  if (!v || v === dil()) return;
  const adsiz = [$('name').value, settings.name].map((ad) => ad === cev('Kayakçı')); // kendi adını yazmamış oyuncu
  settings.lang = v; dilSec(v);
  if (adsiz[0]) $('name').value = cev('Kayakçı');
  if (adsiz[1]) settings.name = cev('Kayakçı');
  saveSettings();
  $('connInfo').textContent = '';
  lobiSecenekleri(); arkadas.ciz(); renderLobby(); renderSettings();
  hudAir = null; // zıplama tuşunun yazısı yenilensin
  $('langNote').classList.toggle('hidden', !race);
  if (!race) { pistBirak(); track = null; world.dropTrack(); canli(false); }
};
$('ctrlSeg').onclick = (e) => {
  const v = e.target.dataset.v;
  if (!v) return;
  setControl(v);
  if (!btnMode()) requestTilt();
  renderSettings();
};
$('feelSeg').onclick = (e) => {
  const v = e.target.dataset.v;
  if (!v) return;
  settings.btnFeel = v; saveSettings();
  renderSettings();
};
$('sens').oninput = () => { settings.sens = Number($('sens').value); $('sensVal').textContent = `(${settings.sens}°)`; saveSettings(); };
$('invert').onchange = () => { settings.invert = $('invert').checked; saveSettings(); };
$('autoCenter').checked = settings.autoCenter;
$('autoCenter').onchange = () => { settings.autoCenter = $('autoCenter').checked; tilt.center = null; saveSettings(); };
$('calibBtn').onclick = async () => {
  await requestTilt();
  if (!tilt.ok) { $('calibBtn').textContent = cev('Sensör verisi yok'); setTimeout(() => { $('calibBtn').textContent = cev('Direksiyonu ortala'); }, 1500); return; }
  settings.center = filterTilt(); tilt.center = null; saveSettings();
  $('calibBtn').textContent = cev('Ortalandı');
  setTimeout(() => { $('calibBtn').textContent = cev('Direksiyonu ortala'); }, 1200);
};
bindBtn($('menuBtn'), () => duraklat());
$('settingsBtn').onclick = openSettings;
$('lobbySettings').onclick = openSettings;
$('closeSettings').onclick = () => show(!race && (settingsReturn === 'dur' || settingsReturn === 'hud') ? (soloMode ? soloEkrani() : 'lobby') : settingsReturn);
$('abortBtn').onclick = () => { socket.emit('abort'); };
$('backLobby').onclick = () => { if (soloMode) soloGeri(); else { show('lobby'); renderLobby(); if (socket.hizliOda && isHost()) hizliKur(); } };
$('shopBtn').onclick = async () => { if (await sahneBekle()) show('shop'); };
for (const [id, ekran, once] of [['arkBtn', 'ark', () => { menu.arkadasEkrani(); meydan.ekran(); arkadas.ekran(); }], ['gorevBtn', 'gorev', () => menu.gorevEkrani()], ['profilBtn', 'profil', () => menu.profilEkrani()], ['gyBtn', 'gunYaris', () => sira.ac()], ['gyGeri', 'menu'], ['arkGeri', 'menu'], ['gorevGeri', 'menu'], ['profilGeri', 'menu', () => { adYaz(); }]])
  $(id).onclick = () => { sfx.play('tap'); if (once) once(); show(ekran); };
$('shopClose').onclick = () => show(shopReturn === 'shop' ? 'menu' : shopReturn);
updateWallet();

function checkRotate() {
  const portrait = window.innerHeight > window.innerWidth && 'ontouchstart' in window;
  $('rotate').classList.toggle('hidden', !(portrait && race));
}
window.addEventListener('resize', checkRotate);

// ---------------- Yarış ----------------
let race = null;
let track = null;
let bulletSeq = 0;
let lastSend = 0;

// Yarış iki adımda başlar: 'hazirlan' gelince her telefon pistini kurar ve ilk kareleri perde arkasında çizer, sonra
// 'hazir' der. Kurucu herkesi bekleyip 'race' ile ortak başlama anını gönderir; yavaş telefon geride kalmaz.
let hazirlik = null; // pisti arka planda kurulan yarış: { r, startAt }
socket.on('hazirlan', async (r) => {
  if (!joined) return;
  const h = hazirlik = { r, startAt: null };
  bekleme.no++; // sürmekte olan başka bir pist beklemesi varsa bırakılır
  yukleAc(); $('yukle').classList.add('yaris');
  let t = null;
  for (let i = 0; i < 2 && !t && hazirlik === h; i++) t = await pistHazirla(r.mapId, r.speed, r.obst);
  if (hazirlik !== h) return;
  hazirlik = null;
  startRace(r);
  if (h.startAt != null) race.startAt = h.startAt; // hazırlık çok uzun sürdü, sayım başlamış
  else { race.bekliyor = true; race.bekleT = performance.now(); }
});
socket.on('hazirDurum', (d) => {
  if (!race || !race.bekliyor || !race.hazirDedi || d.raceId !== race.id || !d.bekle.length) return;
  const n = d.bekle.length;
  $('yukleYazi').textContent = cev('{0} bekleniyor', n > 2 ? cev('{0} ve {1} kişi', d.bekle.slice(0, 2).join(', '), n - 2) : d.bekle.join(', '));
});
socket.on('race', (r) => {
  if (!joined) return;
  // pistin kurulması ya da mesajın gecikmesi başlama anını kaydırmasın
  const startAt = Math.min(performance.now() + r.startIn, socket.yerelAn(r.at) ?? Infinity);
  if (hazirlik && hazirlik.r.raceId === r.raceId) { hazirlik.startAt = startAt; return; }
  if (!(race && race.bekliyor && race.id === r.raceId)) startRace(r);
  race.bekliyor = false;
  race.startAt = startAt;
});

// ---------------- Pist hazırlığı ----------------
// Menü hemen gelsin diye pist açılışta kurulmaz: oyuncu menüdeyken, büyük olasılıkla oynayacağı pist arka planda
// küçük parçalar hâlinde kurulur (ekran donmaz). Yarış, pist ve bütün görseller hazır olunca başlar.
const pist = { key: null, track: null, p: null, sira: 0, acele: false };
const pistKey = (id, speed, obst) => [id, speed || 'normal', obst || 'normal', gfxQuality(), dil()].join('|');
let sahneCanli = false; // 3D sahne çiziliyor mu; değilse menünün arkasında durağan görüntü durur
function canli(on) { sahneCanli = on; document.body.classList.toggle('canli', on); }
function pistBirak() { pist.sira++; pist.key = pist.track = pist.sahne = pist.p = null; }
// Giriş jeneriği menüyü örterken dokunulacak bir şey yoktur (jenerik kodsuz oynar): hazırlık ara vermeden yürür, jenerik bitince ana ekran hazır olur.
const ortulu = () => !!document.getElementById('jenerik');

function pistHazirla(id, speed, obst) {
  const key = pistKey(id, speed, obst);
  if (pist.key === key) return pist.p;
  pistBirak();
  const sira = pist.sira, iptal = () => sira !== pist.sira, map = tuneMap(getMap(id), speed, obst);
  pist.key = key;
  world.onIndir(map.id); // gökyüzü, uzak dağlar ve çevre parçaları da öbür dosyalarla birlikte insin
  // kayakçıların desen dosyaları da insin: kendi kayakçın hemen, rakipler ana ekranın sahnesi hazır olunca
  const desen = (bot) => world.assets.takimSoz.then((T) => { if (T && !iptal()) T.onIndir(lookOf(profile).g, bot); });
  desen([]);
  return pist.p = (async () => {
    canli(false); track = null;
    const pace = () => (pist.acele || ortulu() ? 0 : 6);
    const t = await parcali(trackSteps(map), iptal, pace);
    if (iptal()) return null;
    await parcali(world.onHazirlik(), iptal, pace);
    await world.assets.promise;
    if (iptal() || !await world.loadTrackYavas(t, iptal, pace)) return null;
    pist.sahne = track = t; menuSahne();
    const bot = Math.max(3, room ? room.bots : 0); desen(BOT_NAMES.slice(0, bot).map((ad, i) => randomLook('bot' + i + ad).g));
    await loadPhysics(); // 1,6 MB: ana ekran beklemez (görseller önce insin), yarış bekler
    if (iptal()) return null;
    pist.track = t;
    return t;
  })().catch((e) => { console.warn('pist hazırlığı', e); if (!iptal()) pistBirak(); return null; });
}

// Oyuncu menüde ya da lobideyken sıradaki pisti hazırlar. Yarışılmış pist ekranda duruyorsa menüde ona dokunulmaz.
let hazirlaT = 0;
function onHazirla() {
  clearTimeout(hazirlaT);
  hazirlaT = setTimeout(() => {
    if (race || bekleme.on || document.hidden) return;
    if (curScreen === 'lobby' && room && !soloMode) pistHazirla(room.mapId, room.speed, room.obst);
    else if ((curScreen === 'menu' || curScreen === 'solo') && !sahneCanli) { if (!pist.key) pistHazirla(levelMapId(siradakiBolum())); }
  }, curScreen === 'lobby' ? 900 : 0);
}
document.addEventListener('visibilitychange', onHazirla);
// durağan menüde (Düşük grafik) kayakçı sahnesi açılmaz: inen dosyalar yine saklansın, yarışa denk gelirse sonraya kalır
const saklaSonra = () => setTimeout(() => (race ? saklaSonra() : sakla()), 20000); saklaSonra();
// Menüde pist hazır olunca durağan görüntünün yerini oyuncunun kendi kayakçısı alır. Düşük grafikte ve az bellekte görüntü durur.
const kayakciliMenu = () => gfxQuality() !== 'low' && !crashSafe() && !race && !bekleme.on && ['menu', 'ark', 'profil', 'gorev', 'gunYaris'].includes(curScreen);
let menude = false;
function menuSahne() {
  if (kayakciliMenu() && track && (sahneCanli || pist.sahne === track)) {
    if (!menude) world.prevRot = world.prevVel = 0;
    if (!sahneCanli) { menuIsit(); return; } // durağan görüntü dururken hazırlanır, bitince canlı sahneye geçilir
    world.setPreview(lookOf(profile), settings.color); menude = true;
  } else if (menude) { menude = false; world.menuBasla(); if (!shop.open) world.setPreview(null); }
}
// Menü sahnesinin ilk gösterimi: kayakçının dokuları ve gölgelendiricileri tek karede hazırlanınca ekran 1-2 sn donuyordu.
// Durağan görüntü ekrandayken parça parça hazırlanır; her parçanın arasında tarayıcı dokunuşlara bakabilir.
const ara = () => new Promise((r) => setTimeout(r, ortulu() ? 0 : 8));
let isinan = null;
async function menuIsit() {
  const t = track; if (isinan === t) return; isinan = t;
  const gecerli = () => track === t && !race && !sahneCanli && !shop.open;
  let tam = false;
  try {
    world.dilim = ara;
    try { world.setPreview(lookOf(profile), settings.color); } finally { world.dilim = null; }
    menude = true;
    const sk = world.skiers.get('__preview'), ayni = () => gecerli() && world.skiers.get('__preview') === sk;
    if (sk && sk.real) { await Promise.race([sk.real.hazir, new Promise((r) => setTimeout(r, 8000))]); if (ayni()) await world.onDerle(sk.root); }
    await Promise.race([camKarYukle(), new Promise((r) => setTimeout(r, 4000))]); await ara();
    for (let i = 0; i < 2 && ayni(); i++) { menuCiz(0.016); await ara(); } // ilk çizim görünmeden yapılır: kalan hazırlık burada biter
    tam = ayni() && menude;
  } catch (e) { console.warn('menü sahnesi', e); } finally { isinan = null; }
  if (tam && kayakciliMenu()) { world.menuBasla(); canli(true); performance.mark('anaekran'); istatistikHazir(performance.now()); setTimeout(() => { if (!race) sakla(); }, 3000); }
  else if (gecerli() && kayakciliMenu() && pist.sahne === t) menuSahne(); // arada menüden çıkılıp dönüldü: baştan
}
function menuCiz(dt) {
  // kayakçı dikken logo ile OYNA arasında, yatayda listenin sağında durur
  const u = $('soloBtn').getBoundingClientRect(), i = $('iosHint').offsetHeight, y = document.querySelector('.mUst').getBoundingClientRect(), dik = innerWidth <= innerHeight;
  world.render(dt, { preview: true, menu: true, dik, free: dik ? { x0: 0, x1: innerWidth, y0: y.bottom + 6, y1: Math.max(y.bottom + 90, u.top + 4) } : { x0: u.right, x1: innerWidth, y0: 0, y1: innerHeight - i } });
  if (camKar) camKarCiz(dt);
}
// Kayakçı ana ekranda kayarak durunca kar cama çarpar: ekranı kaplar, sonra önce kayakçının önünden eriyip akar (görsel tools/menu/cam_kar.py)
const CAM_KAR = dosya('cam_kar.webp'), CK = 256, EVRE = 6; // kalın parçanın erime evreleri önceden çıkarılır
let camKarIm = null, camEvre = null, camKar = null, camSoz = null;
const camKarYukle = () => camSoz || (camSoz = camKarHazirla());
async function camKarHazirla() {
  camKarIm = new Image(); camKarIm.src = CAM_KAR;
  try { await camKarIm.decode(); } catch { camSoz = null; return; } // inmediyse kar sıçramaz, sonraki gelişte yeniden denenir
  const tuval = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), a = tuval(CK * 4, CK), ac = a.getContext('2d', { willReadFrequently: true });
  ac.drawImage(camKarIm, 0, -2 * CK); const d = ac.getImageData(0, 0, CK * 4, CK), D = d.data, K = new Uint8Array(D.length / 4); for (let i = 0; i < K.length; i++) K[i] = D[i * 4 + 3];
  const e = tuval(CK * 4, CK * EVRE), ec = e.getContext('2d');
  for (let n = 0; n < EVRE; n++) {
    await ara(); const L = new Uint8Array(256), th = 0.07 + 0.83 * (n / EVRE) ** 0.8; // kalınlık eşiği: ince yerler önce erir
    for (let v = 0; v < 256; v++) { const q = Math.min(1, Math.max(0, ((v - 50) / 205 - th) / 0.2)); L[v] = 250 * q * q * (3 - 2 * q); }
    for (let i = 0; i < K.length; i++) D[i * 4 + 3] = L[K[i]];
    ec.putImageData(d, 0, CK * n);
  }
  camEvre = e;
}
world.karVur = () => {
  if (curScreen !== 'menu' || !camEvre) return;
  const W = innerWidth, H = innerHeight, m = Math.min(W, H), u = $('soloBtn').getBoundingClientRect(), dik = W <= H, R = Math.random, cx = dik ? W / 2 : (u.right + W) / 2, cy = dik ? u.top - H * 0.16 : H * 0.5, p = [];
  const ekle = (x, y, b, s, kalin) => { // t0: cama varış, t1: erimeye başlama. Kar ortadan kenara doğru çarpar, yine ortadan kenara doğru temizlenir
    const z = Math.hypot(x - cx, (y - cy) * (dik ? 0.8 : 1)) / m;
    p.push({ x, y, b, s, kalin, a: kalin ? (R() - 0.5) * 1.1 : R() * 6.28, t0: z * 0.07 + R() * 0.07, t1: 0.24 + Math.max(0, z - 0.2) * (dik ? 0.55 : 0.42) + R() * 0.22 + (kalin ? 0 : 0.1 + R() * 0.7), sn: kalin ? 0.5 + R() * 0.35 : 0.9 + R() * 0.8, k: m * (0.25 + R() * 0.5) });
  };
  const ad = m * 0.24, nx = Math.ceil(W / ad), ny = Math.ceil(H / ad);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) ekle((i + (j % 2) / 2 + (R() - 0.5) * 0.5) * W / nx, (j + (R() - 0.5) * 0.5) * H / ny, m * (0.48 + R() * 0.18), Math.floor(R() * 4), true);
  for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 16; i++) { let x, y, n = 0; do { x = R() * W; y = R() * H; } while (Math.hypot(x - cx, y - cy) < m * 0.34 && n++ < 9); ekle(x, y, m * (0.2 + R() * 0.25), Math.floor(R() * 8), false); }
  const k = $('camKar'), o = Math.min(devicePixelRatio || 1, 1.5); k.width = Math.round(W * o); k.height = Math.round(H * o);
  camKar = { p, t: 0, o, c: k.getContext('2d') };
};
function camKarCiz(dt) {
  const { p, c, o } = camKar, t = camKar.t += dt; let var1 = false;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  for (const s of p) {
    const g = Math.min(1, (t - s.t0) / 0.07), q = Math.max(0, (t - s.t1) / s.sn); if (q >= 1) continue; var1 = true; if (g <= 0) continue;
    const b = s.b * (0.7 + 0.3 * g) / 2, al = s.kalin ? 1 : g, ca = Math.cos(s.a) * o, sa = Math.sin(s.a) * o; // çarparken taneden doluya, erirken doludan taneye; erirken aşağı da kayar
    c.setTransform(ca, sa, -sa, ca, s.x * o, (s.y + s.k * q * q) * o);
    if (!s.kalin) { c.globalAlpha = al * (1 - q * q); c.drawImage(camKarIm, (s.s % 4) * CK, s.s > 3 ? CK : 0, CK, CK, -b, -b, b * 2, b * 2); continue; }
    const e = Math.max(q * EVRE, (1 - g) * (EVRE - 1)), n = Math.floor(e);
    if (e > n || !n) { c.globalAlpha = al * (1 - (e - n)); c.drawImage(camEvre, s.s * CK, n * CK, CK, CK, -b, -b, b * 2, b * 2); }
    if (e > n && n < EVRE - 1) { c.globalAlpha = al; c.drawImage(camEvre, s.s * CK, (n + 1) * CK, CK, CK, -b, -b, b * 2, b * 2); }
  }
  if (!var1) camKarSil();
}
function camKarSil() { camKar = null; const k = $('camKar'); k.width = k.height = 1; }
const siradakiBolum = () => LEVELS[siradakiNo(profile)];

// Yükleme ekranı: pist hazır olana kadar durur; oyuncu isterse geri döner.
const bekleme = { on: false, no: 0, t: 0 };
function yukleAc() {
  bekleme.on = true; pist.acele = true; loadPhysics();
  $('yukleYazi').textContent = cev('Pist hazırlanıyor');
  $('yukle').classList.remove('yaris'); $('yukle').classList.add('on');
  clearInterval(bekleme.t);
  let v = 0;
  const say = () => { v = Math.max(v, pist.track ? 1 : world.assets.ready ? 0.7 + 0.3 * world.kurulum : 0.7 * world.assets.oran()); $('yukleBar').style.transform = `scaleX(${v.toFixed(3)})`; };
  say(); bekleme.t = setInterval(say, 120);
}
function yukleKapat() { bekleme.on = false; bekleme.no++; pist.acele = false; clearInterval(bekleme.t); $('yukle').classList.remove('on'); }
$('yukleGeri').onclick = () => { if (!race) { soloMode = null; yukleKapat(); menuSahne(); } };
async function pistBekle(id, speed, obst) {
  if (bekleme.on) return null;
  yukleAc();
  const no = ++bekleme.no;
  let t = null;
  for (let i = 0; i < 2 && !t && no === bekleme.no; i++) t = await pistHazirla(id, speed, obst); // yarıda kesildiyse bir kez daha
  if (no !== bekleme.no) return null;
  if (!t) { yukleKapat(); flashMsg(cev('Pist yüklenemedi, yeniden dene')); }
  return t; // ekran yarış başlayınca kapanır (startRace, frame)
}
// mağaza kayakçıyı pistin üstünde gösterir: sahne yoksa önce hazırlanır
async function sahneBekle() {
  if (!sahneCanli) {
    const b = siradakiBolum();
    if (!await (pist.track ? pist.p : pistBekle(levelMapId(b)))) return false;
    canli(true);
  }
  yukleKapat();
  return true;
}

function freePhys() { if (race && race.pw) { race.pw.free(); race.pw = null; } }

// yarışın sahnesini boşaltır (sonuç, çıkış, kopma)
function yarisKapat() {
  freePhys(); race = null; world.updateAim(false); world.clearSkiers();
  for (const b of [...world.bullets.keys()]) world.removeBullet(b);
  world.cizgi.ayar(0, false); $('hud').classList.remove('bitti');
  sfx.sustur(false); sfx.surus(null);
}
function kursuKaldir() { if (kursu) { kursu.kaldir(); kursu = null; } }

// ---------------- Duraklatma ----------------
// Tek oyuncuda yarış gerçekten durur; geçen süre başlama anına eklenir, saat kaldığı yerden sürer. Online yarış başkaları
// için sürdüğünden durmaz, yalnız menü açılır.
function duraklat(sessiz) {
  if (!race || race.durdu || race.myFinished || race.frame < 3) return;
  const tek = !!soloMode;
  if (sessiz && !tek) return;
  if (tek) { race.durdu = performance.now(); race.devam = 0; socket.room && socket.room.durdur(); sfx.sustur(true); }
  releaseSteer(); touches.clear(); frenBak();
  $('durBaslik').textContent = cev(tek ? 'Duraklatıldı' : 'Yarış sürüyor');
  $('durNot').textContent = tek ? '' : cev('Online yarış durmaz, kayakçın kaymaya devam eder.');
  $('durTekrar').classList.toggle('hidden', !tek);
  $('countdown').textContent = '';
  show('dur');
}
function devamEt() {
  show('hud');
  if (!race || !race.durdu) return;
  // yarış başlamadan duraklatıldıysa zaten sayım var; başladıysa 3-2-1 ile sürer
  race.devam = performance.now() + (race.durdu > race.startAt ? 3000 : 0);
}
// duraklama sürerken her karede: süre dolunca saatleri ileri alır ve true döner
function durumSurdur(now) {
  if (!race.devam) return false;
  const n = Math.ceil((race.devam - now) / 1000);
  if (n > 0) { const cd = $('countdown'); if (cd.textContent !== String(n)) { cd.textContent = n; if (sfx.sus) sfx.sustur(false); sfx.play('beep'); } return false; }
  const ara = now - race.durdu;
  race.startAt += ara; if (race.finishDeadline) race.finishDeadline += ara;
  race.durdu = race.devam = 0; last = now; $('countdown').textContent = '';
  socket.room && socket.room.devam(); sfx.sustur(false);
  return true;
}
$('durDevam').onclick = devamEt;
// deneme sürümünde: duraklatılan anın bu telefonda neye ne kadar süre harcadığını ölçer (teshis.js)
if (location.pathname.includes('/deneme') || location.search.includes('olc')) $('durOlc').classList.remove('hidden');
// "Ölçerek devam et": yarış sürer, 15 saniye boyunca her karenin süresi bölümlerine ayrılıp kaydedilir, sonra sonuç gösterilir
if (location.pathname.includes('/deneme') || location.search.includes('olc')) $('durKayit').classList.remove('hidden');
// Deneme anahtarları: yarış boyunca açık kalır; hangi parçanın telefonu yorduğunu oynayarak ayırmak için
if (location.pathname.includes('/deneme') || location.search.includes('olc')) {
  const dn = world.dn = { rakip: false, kar: false, golge: false, yazi: false }, kutu = $('durDeneme');
  const uygula = () => { $('hud').style.visibility = dn.yazi ? 'hidden' : ''; };
  for (const [k, ad] of [['rakip', 'Rakipler görünmez'], ['kar', 'Rakipler kar savurmaz'], ['golge', 'Rakipler gölgesiz'], ['yazi', 'Ekran yazıları gizli']]) {
    const b = document.createElement('button'); b.className = 'ghostBtn'; b.style.cssText = 'min-height:34px;padding:4px 10px;font-size:13px';
    const yaz = () => { b.textContent = (dn[k] ? '✓ ' : '') + cev(ad); b.style.background = dn[k] ? 'rgba(0,160,80,.7)' : ''; };
    b.onclick = () => { dn[k] = !dn[k]; yaz(); uygula(); }; yaz(); kutu.appendChild(b);
  }
  kutu.classList.remove('hidden');
}
$('durKayit').onclick = () => {
  const R = world.renderer, sm = R.shadowMap, ciz0 = sm.render, hud = $('hud'), rozet = () => document.getElementById('denemeBilgi');
  sm.render = function (a, b, c) { iz('ciz:golge'); ciz0.call(sm, a, b, c); iz('ciz:sahne'); };
  const pr0 = R.getPixelRatio();
  world._teshis = world._kayit = true; // kayıt boyunca otomatik çözünürlük karışmasın
  const V = [
    { ad: 'olağan' },
    { ad: 'yazılar gizli', ac: () => { hud.style.visibility = 'hidden'; const r = rozet(); if (r) r.style.visibility = 'hidden'; }, kapat: () => { hud.style.visibility = ''; const r = rozet(); if (r) r.style.visibility = ''; } },
    { ad: 'rakipler gizli', rakipsiz: true, ac: () => { world._rakipGizli = true; }, kapat: () => { world._rakipGizli = false; } },
    ...[1.75, 1.5].map((k) => ({ ad: `çözünürlük x${k}`, ac: () => world._setPR(k), kapat: () => world._setPR(pr0) })),
    { ad: 'bekleyerek', ac: () => { world._kip = 'bekle'; }, kapat: () => { world._kip = null; } },
  ];
  devamEt();
  baslat(V, window.__kayitBlok || 110, 4, async () => {
    if (R.getPixelRatio() !== pr0) world._setPR(pr0);
    sm.render = ciz0; world._teshis = world._kayit = false; world._kip = null; hudHer = false; yukleme.hep = true; iskeletSaat.erken = true; world._rakipGizli = false;
    const st = race && race.entries.get(myId) && race.entries.get(myId).st;
    let gpu = ''; try { const gl = R.getContext(), gx = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl.getParameter(gx ? gx.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 40); } catch (e) { /* yok */ }
    const O = ozet({ harita: track && track.map ? track.map.name || '' : '', metre: st ? Math.round(st.trackD) : 0, pr: pr0, prTavan: world.maxPR, tasarruf: !!world.lowMem, kalite: world.quality, hz: tempo.ekranHz, boyut: `${canvas.width}×${canvas.height}`, gpu });
    if (race && !race.myFinished) duraklat(true);
    (await import('./teshis.js' + EK)).kayitGoster(O);
  });
};
$('durOlc').onclick = async () => {
  const st = race && race.entries.get(myId) && race.entries.get(myId).st;
  (await import('./teshis.js' + EK)).teshisAc(world, { harita: track && track.map ? track.map.name || '' : '', metre: st ? Math.round(st.trackD) : 0, hiz: st ? Math.round(st.speed * 3.6) : 0, prTavan: world.maxPR, tasarruf: !!world.lowMem });
};
$('durAyar').onclick = openSettings;
// adsız kayıt: yarışın bırakıldığı yer ve o ana kadarki akıcılık
// görev türü, hedefi ve kaçta kaldığı (sıra ve süre görevinde değer zaten sira ve sn alanlarındadır)
const gorevOzet = () => { const m = race.mission, p = m && m.type !== 'clean' && missionProgress(m, race); return m ? { gt: m.type, gh: m.n || 0, ...(p && { gv: p[0] }) } : {}; };
const akisOzet = (o) => (o ? { fps: o.kare, enk: o.enk, tk: o.takilma, kal: o.kalite, pr: o.pr } : {});
function yarisDurum() {
  const e = race && race.entries.get(myId); if (!e || !track) return {};
  return { yuzde: Math.max(0, Math.min(100, Math.round(100 * e.st.trackD / track.finishD))), sn: Math.max(0, Math.round((race.durdu || performance.now()) - race.startAt) / 1000 | 0), kaza: race.crashes, ...gorevOzet(), ...akisOzet(olcum.hesap(world)) };
}
$('durTekrar').onclick = () => { yarisBirak('tekrar', yarisDurum()); yarisKapat(); soloTekrar(); };
$('durCik').onclick = () => {
  yarisBirak('cik', yarisDurum());
  if (soloMode) { yarisKapat(); yukleKapat(); soloGeri(); checkRotate(); } else { joined = false; leaveToMenu(''); }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) { duraklat(true); if (!race || !race.durdu) sfx.sustur(true); } else if (!race || !race.durdu) sfx.sustur(false); });

function startRace(r) {
  freePhys(); kursuKaldir(); menude = false;
  if (world.previewAt) { world.setPreview(null); world._yeniPR = 0; }
  world._prBasla();
  // arka planda kurulmuş, henüz yarışılmamış pist hazırsa o kullanılır; değilse şimdi kurulur
  const hazir = pist.key === pistKey(r.mapId, r.speed, r.obst) && pist.track;
  pistBirak();
  track = hazir || buildTrack(tuneMap(getMap(r.mapId), r.speed, r.obst));
  if (!hazir) world.loadTrack(track);
  $('yukle').classList.add('on', 'yaris');
  canli(true);
  world.clearSkiers();
  world.resetCamera();
  for (const b of world.bullets.keys()) world.removeBullet(b);
  race = {
    id: r.raceId,
    laps: r.laps,
    startAt: performance.now() + START_IN, // asıl an 'race' ile gelir
    bekliyor: false, bekleT: 0, hazirDedi: false,
    entries: new Map(),
    bullets: new Map(),
    finishList: [],
    myFinished: false,
    acc: 0, hak: 0,
    lastCount: 4,
    frame: 0, introLen: 0,
    finishDeadline: 0,
    gold: 0, coinGold: 0, trickGold: 0, coinsGot: 0, tricks: 0, hits: 0, crashes: 0,
    zor: soloMode && !serbest() ? levelDifficulty(soloMode) : null,
  };
  for (const ro of r.roster) {
    const local = ro.id === myId || (ro.bot && ro.owner === myId);
    const st = createPlayer(ro.id, track, ro.grid);
    if (ro.bot) st.skill = (soloMode ? levelDifficulty(soloMode).bot : 0.9) + Math.random() * (soloMode ? 0.04 : 0.08);
    if (ro.bot) { const k = Number(ro.id.slice(3)) || 0; st.temel = st.skill; ro.tip = BOT_TIP[k % BOT_TIP.length]; st.yer = BOT_YER[k % BOT_YER.length];
      if (race.zor) { Object.assign(st, rakipKur(k, race.zor.n, race.zor.no, race.zor.bot)); st.skill = st.temel; } }
    const e = { ro, local, bot: ro.bot ? { tip: ro.tip } : null, st, view: null, net: null };
    race.entries.set(ro.id, e);
    world.addSkier(ro.id, ro.color, ro.bot ? cev(ro.name) : ro.name, ro.id === myId, ro.id === myId ? lookOf(profile) : ro.look || (ro.bot ? randomLook(ro.id + ro.name) : null));
    if (!local) e.view = { x: st.x, z: st.z, heading: st.heading, vdir: st.heading, speed: 0, steer: 0, drift: 0, ghost: false, spin: 0, wobble: false, boost: 0, prog: st.prog, lap: 0, vx: 0, vz: 0 };
  }
  document.body.classList.toggle('tekli', race.entries.size === 1); // tek başına yarışta sıra yazmaz
  for (const b of track.boxes) world.setBoxActive(b.i, true);
  race.coinTaken = new Uint8Array((track.coins || []).length);
  race.mission = soloMode && !serbest() ? { ...soloMode.mission, id: soloMode.id, reward: soloMode.reward } : null;
  race.turbos = 0; race.missionDone = false;
  $('missionHud').classList.toggle('hidden', !race.mission);
  if (race.mission) $('missionTxt').textContent = missionText(race.mission);
  // hayalet koşu ve ders yalnız tek oyuncuda
  const gunu = soloMode && (soloMode.gunluk ? soloMode.gun : soloMode.meydan && soloMode.meydan.tur === 'gun' ? soloMode.meydan.no : null);
  race.imza = [gunu != null ? 'gun_' + gunu : track.map.id, track.N, Math.round(track.finishD), track.obstacles.length].join(':');
  if (soloMode) { race.iz = new HayaletKayit(); race.hayalet = soloMode.meydan ? null : hayaletOku(soloMode.id, race.imza); }
  if (serbest()) gunlukKur();
  if (race.hayalet) world.addSkier('hayalet', '#9fd4ff', race.lider ? race.lider.ad : '', !race.lider, race.lider && race.lider.look || lookOf(profile));
  if (race.lider) { const e = world.skiers.get('hayalet').label; e.scale.multiplyScalar(2.6); e.material.color.setScalar(1.5); e.position.y = 3.2; } // birincinin adı oyuncunun başının üstünden okunsun
  race.ders = soloMode && soloMode.id === 'k1' && !profile.ders ? new Ders(btnMode()) : null;
  yarisBasla({ cesit: soloMode ? (soloMode.gunluk ? 'gunluk' : soloMode.meydan ? 'meydan' : 'bolum') : socket.hizliOda ? 'hizli' : 'oda', b: soloMode && !serbest() ? soloMode.id : '', h: track.map.id, kisi: race.entries.size, gecik: !!(soloMode && profile.levels[soloMode.id] && profile.levels[soloMode.id].done), ders: !!race.ders, kontrol: settings.control });
  race.boost = 0; race.gorulen = 0;
  $('hud').classList.remove('bitti');
  olcum.basla(cev(track.map.name || ''));
  sfx.music('yaris');
  updateGoldHud();
  $('lap').textContent = cev('BİTİŞE {0} m', Math.round(track.finishD));
  $('finishNote').innerHTML = '';
  setItem(null);
  input.tapQueued = input.boostQueued = input.itemQueued = input.jumpQueued = false;
  releaseSteer();
  $('veil').classList.add('on'); $('hud').classList.add('intro');
  show('hud');
  checkRotate();
  keepAwake();
}

// yarış sırasında ekranın kararmasını engelle
let wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { /* desteklenmiyor */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && race) keepAwake(); });

socket.on('state', (list) => {
  if (!race) return;
  const t = performance.now();
  for (const s of list) {
    const e = race.entries.get(s.id);
    if (!e || e.local) continue;
    e.net = { ...s, t };
  }
});
socket.on('box', (b) => { if (track && track.boxes[b.i]) { track.boxes[b.i].active = b.active; world.setBoxActive(b.i, b.active); } });
socket.on('item', (d) => {
  if (!race) return;
  const e = race.entries.get(d.pid);
  if (!e || !e.local) return;
  e.st.pendingPickup = false;
  if (!e.st.item) {
    e.st.item = d.type;
    if (d.pid === myId) {
      toast(cev(ITEM_NAME[d.type])); sfx.play('pickup');
      const ib = $('itemBtn'); ib.classList.remove('pop'); void ib.offsetWidth; ib.classList.add('pop');
    }
    world.fxPickup(e.st.x, e.st.z, ITEM_COLOR[d.type]);
    socket.emit('fx', { k: 'pickup', x: e.st.x, z: e.st.z, c: ITEM_COLOR[d.type] });
  }
});
socket.on('fire', (b) => { if (race) addBullet(b); });
socket.on('hit', (h) => {
  if (!race) return;
  const b = race.bullets.get(h.id);
  if (b) { world.burst(b.x, b.z, 0xffa53a, 40); removeBullet(h.id); }
  if (h.victim === myId) return;
});
socket.on('fx', (f) => {
  if (!race) return;
  if (f.k === 'pickup') world.fxPickup(f.x, f.z, f.c);
  else if (f.k === 'boost') world.fxBoost(f.x, f.z, f.h || 0, f.c, f.p || 2, f.s || 35);
  else world.burst(f.x, f.z, f.c || 0xffffff, f.n || 20);
});
socket.on('finishList', (l) => { if (race) race.finishList = l; });
socket.on('finishCountdown', (d) => { if (race) race.finishDeadline = performance.now() + d.ms; });
socket.on('leftRace', (d) => {
  if (hazirlik) hazirlik.r.roster = hazirlik.r.roster.filter((x) => !d.ids.includes(x.id));
  if (!race) return;
  for (const id of d.ids) { race.entries.delete(id); world.removeSkier(id); if (race.pw) race.pw.remove(id); }
});
socket.on('results', (r) => {
  if (hazirlik && r.raceId === hazirlik.r.raceId) { hazirlik = null; yukleKapat(); show('lobby'); return; } // pist kurulurken yarış bitti
  if (!race || r.raceId !== race.id) return;
  if (race.frame < 3) { $('veil').classList.remove('on'); yukleKapat(); }
  if (race.ders) race.ders.kapat();
  const myPlace = r.results.findIndex((x) => x.pid === myId) + 1, ben = r.results[myPlace - 1];
  const finished = myPlace > 0 && ben.time != null;
  $('resultList').innerHTML = '';
  r.results.forEach((x, i) => {
    const li = document.createElement('li');
    if (x.pid === myId) li.className = 'ben';
    li.innerHTML = `<span class="rk">${i + 1}</span><span class="dot" style="background:${x.color}"></span><span class="nm"></span><span class="t">${x.time == null ? cev('bitiremedi') : fmtTime(x.time)}</span>`;
    li.querySelector('.nm').textContent = oyuncuAdi(x.pid, x.name) + (x.pid === myId ? cev(' (sen)') : '');
    const ek = !soloMode && room && arkadas.ekTus(room.players.find((p) => p.id === x.pid), myId, arkIstek); if (ek) li.lastElementChild.before(ek);
    $('resultList').appendChild(li);
  });
  // ödüller: yarışta toplanan altın + takla + derece + görev
  const pr = finished ? placeReward(myPlace, r.results.length) : 0;
  const mission = race.mission ? checkMission(race, myPlace, finished) : null;
  const missionGold = mission && mission.ok ? mission.reward : 0;
  const total = race.gold + pr + missionGold, kasa0 = profile.gold;
  profile.gold += total;
  const S = profile.stats;
  S.tricks += race.tricks; S.coins += race.coinsGot; if (finished) S.races = (S.races || 0) + 1; if (myPlace === 1 && finished && r.results.length > 1) S.wins++;
  // yıldızlar, rekor, hayalet
  let kayit = null, maske = 0;
  const gunluk = soloMode && soloMode.gunluk, mey = soloMode && soloMode.meydan, tek = gunluk || mey; // tek: görevi ve yıldızı olmayan, botsuz yarış
  const meyOnde = mey && finished ? mey.ms - Math.round(ben.time) : 0; // artı: meydan okuyandan önde
  let gunOnce = null;
  if (gunluk) {
    if (finished) { const h = hayaletOku(soloMode.id, race.imza); if (!h || ben.time < h.ms) race.iz.sakla(soloMode.id, race.imza, ben.time); gunOnce = sira.bitti(soloMode, ben.time, race.iz.v, race.imza); } else sira.kapat();
  } else if (soloMode && !mey) {
    maske = yildizMaske(soloMode, { bitti: finished, gorev: mission.ok, ms: finished ? ben.time : 0, kaza: race.crashes });
    if (finished) { kayit = bolumKaydet(profile, soloMode, maske, ben.time); if (!kayit.onceki || kayit.yeniRekor || !race.hayalet) race.iz.sakla(soloMode.id, race.imza, ben.time); }
    if (!mission.ok) denemeSay(profile, soloMode.id);
    if (race.ders || soloMode.id === 'k1') profile.ders = true;
  } else arkadasIsle(profile, r.results);
  if (soloMode && finished) meydan.kosu(soloMode, ben.time, race.iz.v, race.imza); else meydan.kapat();
  const biten = gorevIsle(profile, { yaris: finished ? 1 : 0, takla: race.tricks, altin: race.coinsGot, turbo: race.turbos, isabet: race.hits, temiz: finished && !race.crashes ? 1 : 0, birinci: finished && (meyOnde > 0 || (myPlace === 1 && r.results.length > 1)) ? 1 : 0, yildiz: kayit ? say(kayit.yeni) : 0, nitro: race.boost });
  saveProfile(profile);
  $('sonucBas').textContent = !finished ? cev('Yarış bitti') : myPlace === 1 && r.results.length > 1 ? cev('KAZANDIN!') : r.results.length > 1 ? cev('{0}. oldun', myPlace) : cev('Bitirdin!');
  $('sonucYildiz').innerHTML = soloMode && !tek ? yildizlar(maske, 'buyuk') : '';
  $('gyNot').innerHTML = ''; $('resultList').className = 'results';
  if (gunluk) { $('resultList').innerHTML = ''; if (finished) $('sonucBas').textContent = fmtTime(ben.time); }
  if (mey) { $('resultList').innerHTML = ''; if (finished) $('sonucBas').textContent = cev(meyOnde > 0 ? 'KAZANDIN!' : 'Kaybettin'); }
  // birinciye çok az kaldıysa bunu söyle; görev yapılmadıysa sonraki bölümün ne zaman açılacağını da
  const li = soloMode && !tek ? LEVELS.indexOf(soloMode) : -2, fark = finished && myPlace > 1 && r.results[0].time != null ? (ben.time - r.results[0].time) / 1000 : 0, kd = mission && !mission.ok && LEVELS[li + 1] ? kalanDeneme(profile, soloMode.id) : 0;
  $('sonucNot').innerHTML = [mission ? `<p class="${mission.ok ? 'iyi' : 'kotu'}">${ik(mission.ok ? 'tamam' : 'kapat')}<span>${mission.text}</span></p>` : '',
    fark > 0 && fark < 10 ? `<p class="fark">${ik('kupa')}<span>${cev('Birinciliği {0} sn farkla kaçırdın', fark.toFixed(2))}</span></p>` : '',
    kd ? `<p class="fark">${ik('ileri')}<span>${cev(kd === 1 ? 'Bir yarış daha: sonraki bölüm açılır' : '{0} yarış daha: sonraki bölüm açılır', kd)}</span></p>` : '',
    mey && finished ? `<p class="${meyOnde > 0 ? 'iyi' : 'fark'}">${ik('bayrak')}<span>${cev(meyOnde > 0 ? 'Rakibinden {0} sn öndesin' : 'Rakibin {0} sn önde', Math.abs(meyOnde / 1000).toFixed(2))}</span></p><p class="fark">${ik('sure')}<span>${cev('Süren')} ${fmtTime(ben.time)}</span></p>` : '',
    gunluk && finished ? `<p class="${gunOnce == null || ben.time < gunOnce ? 'iyi' : 'fark'}">${ik('sure')}<span>${gunOnce == null ? cev('Bugünkü ilk süren') : ben.time < gunOnce ? `${cev('Bugünkü en iyi süren')} <small>(-${((gunOnce - ben.time) / 1000).toFixed(2)})</small>` : cev('Bugünkü en iyi süren: {0}', sureYaz(gunOnce))}</span></p>` : '',
    kayit && kayit.yeniRekor ? `<p class="rekor">${ik('sure')}<span>${cev('Yeni rekor: {0}', sureYaz(ben.time))} <small>(-${((kayit.onceki - ben.time) / 1000).toFixed(2)})</small></span></p>` : '',
    ...biten.map((m) => `<p class="iyi">${ik('gorev')}<span>${cev('Günlük görev bitti: {0}', m)}</span></p>`)].join('');
  const sat = (ikon, ad, n) => (n ? `<div>${ik(ikon)}<span>${cev(ad)}</span><b>+${n}</b></div>` : '');
  $('rewardBox').innerHTML = `${sat('altin', 'Toplanan altın', race.coinGold)}${sat('trick', 'Takla ödülü', race.trickGold)}${sat('madalya', tek ? 'Bitirme ödülü' : 'Derece ödülü', pr)}${sat('hedef', 'Görev ödülü', missionGold)}<div class="top">${ik('altin')}<span>${cev('Kasan')}</span><b id="kasaSay">${kasa0}</b></div>`;
  setTimeout(() => { const el = $('kasaSay'); if (el) { sayarak(el, kasa0, kasa0 + total); if (total) sfx.play('cash'); } }, 900);
  if (kayit) [1, 2, 4].forEach((b, i) => { if (maske & b) setTimeout(() => { if (curScreen === 'results') sfx.play('star', { hiz: 1 + i * 0.12 }); }, 250 + i * 260); });
  if (kayit && kayit.yeniRekor) setTimeout(() => { if (curScreen === 'results') sfx.play('record'); }, 1300); else if (mission && !mission.ok) sfx.play('fail');
  $('nextLevel').classList.toggle('hidden', !(soloMode && !tek && LEVELS[li + 1] && levelUnlocked(li + 1)));
  $('retryLevel').classList.toggle('hidden', !soloMode);
  $('retryLevel').classList.toggle('oynaB', !!soloMode && !(mission && mission.ok)); $('nextLevel').classList.toggle('oynaB', !!mission && mission.ok); $('nextLevel').classList.toggle('alt', !!mission && !mission.ok); // öne çıkan tuş: görev olduysa sonraki, olmadıysa tekrar
  $('backLobby').textContent = cev(gunluk ? 'Sıralama' : mey ? 'Geri' : soloMode ? 'Bölümler' : 'Lobiye dön');
  const akis = olcum.bitir(world); world.prKaydet();
  yarisBitti({ sira: finished ? myPlace : 0, kisi: r.results.length, ...(mission && { ok: mission.ok ? 1 : 0, y: maske }), ...(finished && { sn: Math.round(ben.time / 100) / 10 }), ...(fark > 0 && { fark: +fark.toFixed(2) }), kaza: race.crashes, ...gorevOzet(), ...akisOzet(akis) });
  // kürsüye ilk üç kayakçı kendi kıyafetiyle çıkar; tek başına yarışta oyuncu tek durur
  const kisi = r.results.filter((x) => x.time != null).slice(0, 3).map((x) => { const e = race.entries.get(x.pid); return { color: x.color, name: x.name, look: x.pid === myId ? lookOf(profile) : (e && e.ro.look) || randomLook(x.pid + x.name) }; });
  yarisKapat(); kursuKaldir();
  if (mey && finished) kisi.splice(meyOnde > 0 ? 1 : 0, 0, { color: '#9fd4ff', name: mey.ad, look: mey.look || randomLook(mey.ad) }); // meydan okuyan da kürsüye çıkar
  if (kisi.length) kursu = new Kursu(world, kisi, !!gunluk);
  $('meydanOku').classList.toggle('hidden', !(soloMode && finished));
  show('results'); if (gunluk && finished) sira.gonder(); if (mey && finished) meydan.sonuc(soloMode, ben.time); sonucSigdir();
  menu.rozet();
  sfx.play(finished && !(mey && meyOnde <= 0) ? 'cheer' : 'fail');
  checkRotate();
  if (gfxChoice() === 'auto' && autoReport(world._perf)) {
    grafikDegisti();
    flashMsg(cev('Otomatik grafik: {0}', cev(GFX_NAME[world.quality])));
  }
});

// sonuç ekranında tuşlar hep tam görünsün: yer yetmezse sıralamanın sonundan satır eksilir (birinci ve oyuncu hep kalır, ilk üç zaten kürsüde)
function sonucSigdir() {
  if (curScreen !== 'results') return;
  const p = document.querySelector('.sonucP'), li = [...$('resultList').children];
  for (const x of li) x.style.display = '';
  const ben = li.findIndex((x) => x.classList.contains('ben')), sirali = li.map((x, i) => i).slice(1).filter((i) => i !== ben).reverse();
  if ($('resultList').classList.contains('gy') && ben >= 0) sirali.sort((a, c) => Math.abs(c - ben) - Math.abs(a - ben) || c - a); // dünya sıralamasında oyuncuya en uzak satır önce eksilir
  for (const i of sirali) { if (p.scrollHeight <= p.clientHeight) break; li[i].style.display = 'none'; }
}
addEventListener('resize', sonucSigdir);

// sayıyı 0'dan yukarı sayar (kazanılan altın kasaya akar)
function sayarak(el, a, b, ms = 900) { const t0 = performance.now(); const f = () => { const t = Math.min(1, (performance.now() - t0) / ms); el.textContent = Math.round(a + (b - a) * (1 - (1 - t) ** 3)); if (t < 1) requestAnimationFrame(f); }; f(); }

function addBullet(b) {
  if (race.bullets.has(b.id)) return;
  const bb = { ...b, life: 1.8, age: 0, hint: 0 };
  race.bullets.set(b.id, bb);
  world.addBullet(b.id, bb);
}
function removeBullet(id) { race.bullets.delete(id); world.removeBullet(id); }

function collectCoins(st) {
  const C = track.coins;
  if (!C || !C.length) return;
  const fy = (st.y ?? 0) - 1; // ayak yüksekliği
  for (let i = 0; i < C.length; i++) {
    if (race.coinTaken[i]) continue;
    const c = C[i];
    const dx = c.x - st.x, dz = c.z - st.z;
    if (dx * dx + dz * dz > 2.4 * 2.4) continue;
    if (c.air ? Math.abs(c.y - (fy + 1)) > 2.6 : false) continue;
    race.coinTaken[i] = 1;
    race.coinsGot++; race.coinGold++; race.gold++;
    world.hideCoin(i);
    // art arda toplanan altının sesi giderek yükselir
    const t = performance.now(); race.seri = t - (race.seriT || 0) < 900 ? Math.min(8, (race.seri || 0) + 1) : 0; race.seriT = t;
    sfx.play('coin', { hiz: 1 + race.seri * 0.06 });
  }
  updateGoldHud();
}
function updateGoldHud() {
  if (gost.an && race) return; // oyunun tuvalinde çiziliyor
  // yalnız değişince yazılır: her karede aynı yazıyı yeniden yazmak tarayıcıya her karede yerleşim ve boyama yaptırır
  const a1 = String(profile.gold + (race ? race.gold : 0)), a2 = race && race.gold ? `(+${race.gold})` : '', e1 = $('goldNum'), e2 = $('goldRace');
  if (e1.textContent !== a1) e1.textContent = a1;
  if (e2.textContent !== a2) e2.textContent = a2;
}
let trickNameT = 0;
function showTrickName(txt, kazanc) {
  const el = $('trickName');
  el.textContent = txt; if (kazanc) el.insertAdjacentHTML('beforeend', altin('+' + kazanc)); el.classList.add('show');
  clearTimeout(trickNameT); trickNameT = setTimeout(() => el.classList.remove('show'), 1600);
}

function fmtTime(ms) {
  const s = ms / 1000;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`;
}

let toastT = 0;
function checkMission(r, place, finished) {
  const m = r.mission;
  const me = r.entries.get(myId);
  const ok = evalMission(m, r, place, finished, me ? me.st.finishTime : null);
  const first = !(profile.levels[m.id] && profile.levels[m.id].done);
  return { ok, text: missionText(m), reward: ok ? (first ? m.reward : Math.round(m.reward * 0.25)) : 0, first };
}

// ---------------- Tek oyuncu ----------------
let soloMode = null;
const levelUnlocked = (i) => i === 0 || gecildi(profile, LEVELS[i - 1].id);
const menu = createMenu({ profile, sfx, basla: (lv) => startSolo(lv), acikMi: levelUnlocked, uyar: flashMsg, cuzdan: updateWallet });
menu.rozet();
const sira = createSiralama({ profile, sfx, basla: () => startSolo(gunlukYaris()), uyar: flashMsg, cuzdan: updateWallet, ekranda: () => curScreen, sigdir: () => sonucSigdir() });
// günlük yarış da tek oyunculu bir bölüm gibi oynanır: görevi, yıldızı ve rakibi yoktur
function gunlukYaris(gun = sira.gun()) { const g = gunBilgi(gun); return { id: 'gunluk', gunluk: true, gun, name: g.tur.ad, base: g.base.id, bots: 0, mission: null }; }
const serbest = () => !!(soloMode && (soloMode.gunluk || soloMode.meydan)); // görevi, yıldızı ve botu olmayan tek kişilik yarış
const soloEkrani = () => (soloMode.gunluk ? 'gunYaris' : soloMode.meydan ? 'meydan' : 'solo');
const SITE = () => (UYGULAMA ? 'https://alperendogrul26-creator.github.io/buz-kayagi/' : location.origin + location.pathname); // paylaşılan linklerin başı
const arkIstek = (d) => socket.emit('ark', d);
const odada = () => joined && room && !soloMode;
const meydan = createMeydan({ profile, sfx, ark: () => arkadas, basla: (lv) => startSolo(lv), goster: (e) => { if (soloMode && !race) leaveSolo(); show(e); }, ekranda: () => curScreen, sigdir: () => sonucSigdir(), adres: SITE });
$('meydanOku').onclick = () => { sfx.play('tap'); meydan.oku(); };
$('mGeri').onclick = () => { sfx.play('tap'); if (linkKodu(location.hash)) history.replaceState(null, '', location.pathname + location.search); meydan.rozet(); if (odada()) lobiyeDon(); else show('menu'); };
function lobiyeDon() { show('lobby'); renderLobby(); }
$('arkSeg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; sfx.play('tap'); for (const x of $('arkSeg').children) { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); $(x.dataset.v).classList.toggle('hidden', !on); } };
// oyun açıkken gelen meydan okuma linki
addEventListener('hashchange', () => { const k = linkKodu(location.hash), a = arkKodu(location.hash); if (race || joined) return; if (k) meydan.ac(k); else if (a) arkadas.ekleAc(a); });
// arkadaşlar: oda bu telefonda kurulur ya da çağrının odasına girilir
function odadanCik() { if (soloMode) leaveSolo(); else if (socket.id) { joined = false; room = null; socket.close(); } }
arkadas = createArkadas({
  sfx, ekranda: () => curScreen, bos: () => !race && !hazirlik && !bekleme.on, meydan: () => meydan, uyar: flashMsg, adres: SITE,
  goster: (e) => { if (soloMode) leaveSolo(); if (e === 'ark' && odada()) lobiyeDon(); else show(e); },
  oda: () => (odada() && !socket.hizliOda ? socket.code : null), odadakiler: () => (room ? room.players.map((p) => p.no) : []),
  odaKur: async () => { odadanCik(); show('ark'); await $('hostBtn').onclick(); return curScreen === 'lobby' ? socket.code : null; },
  katil: async (kod) => { odadanCik(); show('ark'); $('code').value = kod; await $('joinBtn').onclick(); },
  meydanSec: (ad) => { odadanCik(); show('solo'); menu.bolumler(); flashMsg(cev('Bir bölüm seç. Bitirince süren meydan okuma olarak gider: {0}', ad)); },
  degisti: () => { if (joined && !soloMode && gidenNo !== arkadas.no) join(); if (curScreen === 'lobby') renderLobby(); },
});
socket.on('ark', (d) => arkadas.istekGeldi(d));
arkadas.ciz();

async function startSolo(lv) {
  soloMode = lv;
  const bilet = lv.gunluk ? sira.bilet(lv) : null; // pist hazırlanırken
  await prepare();
  const mapId = lv.gunluk ? gunHaritasi(lv.gun) : lv.meydan ? meydanHaritasi(lv.meydan) : levelMapId(lv), tr = await pistBekle(mapId);
  if (!tr) return;
  if (lv.meydan && !pistAyni(lv.meydan.imza, tr)) { yukleKapat(); leaveSolo(); meydan.eski(); return; }
  if (bilet) { await Promise.race([bilet, new Promise((r) => setTimeout(r, 3000))]); if (soloMode !== lv) return; }
  socket.offline();
  await new Promise((r) => setTimeout(r, 60));
  socket.emit('config', { mapId, bots: lv.bots });
  await new Promise((r) => setTimeout(r, 40));
  if (soloMode !== lv) { leaveSolo(); return; } // yüklenirken geri dönüldü
  socket.emit('start', { boxTypes: tr.boxes.map((b) => b.type) });
}
function leaveSolo() {
  socket.close();
  soloMode = null; room = null; myId = null; joined = false;
}
function soloGeri() { const g = soloMode.gunluk, m = soloMode.meydan; leaveSolo(); if (m) meydan.ac(m.kod, m); else if (g) { show('gunYaris'); sira.ac(); } else { show('solo'); menu.bolumler(); } }
const soloTekrar = () => { const lv = soloMode; leaveSolo(); startSolo(lv.gunluk ? gunlukYaris() : lv); };
$('soloBtn').onclick = () => { sfx.play('pick'); show('solo'); menu.bolumler(); };
$('soloClose').onclick = () => { sfx.play('tap'); show('menu'); };
function siradakiYaz() { const l = siradakiBolum(); $('siradaki').innerHTML = `<b>${cev(l.name)}</b>${cev(l.chap)}`; }
siradakiYaz();
$('nextLevel').onclick = () => {
  const i = LEVELS.indexOf(soloMode);
  const nx = LEVELS[i + 1];
  leaveSolo();
  if (nx) startSolo(nx); else { show('solo'); menu.bolumler(); }
};
$('retryLevel').onclick = soloTekrar;
function toast(msg, color = '#fff') {
  const el = $('toast');
  el.textContent = msg;
  el.style.color = color;
  el.classList.add('show');
  toastT = 1.2;
}

function othersFor(e) {
  const out = [];
  for (const o of race.entries.values()) {
    if (o === e) continue;
    if (o.local) out.push({ id: o.ro.id, x: o.st.x, z: o.st.z, vx: o.st.vx, vz: o.st.vz, heading: o.st.heading, ghost: o.st.ghostT > 0, spin: o.st.spinT > 0 });
    else if (o.view) out.push({ id: o.ro.id, x: o.view.x, z: o.view.z, vx: o.view.vx, vz: o.view.vz, heading: o.view.heading, ghost: o.view.ghost, spin: !!o.view.spinning });
  }
  return out;
}

function handleEvents(e, ev) {
  const me = e.ro.id === myId;
  for (const v of ev) {
    switch (v.t) {
      case 'fire': {
        const id = `${myId}:${++bulletSeq}`;
        const b = { id, owner: e.ro.id, x: v.x, z: v.z, vx: v.vx, vz: v.vz };
        addBullet(b);
        socket.emit('fire', b);
        if (me) { sfx.play('shoot'); titre(25); if (race.ders) race.ders.bildir('fire'); }
        break;
      }
      case 'bump':
        if (me) {
          world.shake(v.victim ? 0.5 : 0.25);
          sfx.play('bump', { g: v.victim ? 1 : 0.75 });
          titre(v.victim ? 80 : 40);
        }
        world.burst(v.x, v.z, 0xffffff, 16);
        socket.emit('fx', { x: v.x, z: v.z, n: 16 });
        break;
      case 'crash':
        if (me) { race.crashes++; world.shake(0.8); world.darbe(1); clearTimeout(trickNameT); $('trickName').classList.remove('show'); sfx.play('crash'); toast(cev('KAZA!'), '#ff6b6b'); titre([90, 50, 120]); }
        world.burst(v.x, v.z, 0xffffff, 45); world.agacKari(v.x, v.z);
        socket.emit('fx', { x: v.x, z: v.z, n: 40 });
        break;
      case 'wall':
        if (me) { world.shake(v.hard ? 0.45 : 0.2); sfx.play('fence', { g: v.hard ? 1 : 0.6 }); titre(30); }
        world.burst(v.x, v.z, 0xffffff, v.hard ? 26 : 12);
        break;
      case 'turbo': {
        const c = TURBO_COLORS[v.level];
        world.fxBoost(e.st.x, e.st.z, e.st.heading, c, v.level, e.st.speed);
        socket.emit('fx', { k: 'boost', x: e.st.x, z: e.st.z, h: e.st.heading, c, p: v.level, s: e.st.speed });
        if (me) {
          race.turbos++;
          toast((race.perfect ? cev('MÜKEMMEL DRİFT · ') : '') + cev(['', 'TURBO!', 'SÜPER TURBO!', 'ULTRA TURBO!'][v.level]), '#' + c.toString(16).padStart(6, '0'));
          race.perfect = false;
          sfx.play('boost'); world.shake(0.15 + v.level * 0.1);
          titre(20 + v.level * 15);
        }
        break;
      }
      case 'jump':
        if (me) { sfx.play('jump'); if (race.ders) race.ders.bildir('jump'); }
        break;
      case 'trickStart':
        if (me) showTrickName(TRICKS.find((t) => t.id === v.id).name + '!');
        break;
      case 'tricks':
        if (me) {
          race.gold += v.gold; race.trickGold += v.gold; race.tricks += v.n;
          showTrickName(v.list.join(' + ') + ' ', v.gold);
          sfx.play('trick'); updateGoldHud();
          titre(25);
        }
        break;
      case 'badLanding':
        if (me) { toast(cev('KÖTÜ İNİŞ!'), '#ff8a8a'); sfx.play('badland'); titre(90); world.shake(0.4); race.crashes++; }
        break;
      case 'driftLevel':
        if (me) { sfx.play('ready'); titre(15); }
        break;
      default:
        if (v.t === 'boost' || v.t === 'itemBoost' || v.t === 'ghost') {
          const c = v.t === 'boost' ? 0x5fd8ff : v.t === 'itemBoost' ? 0xffa53a : 0xb9f0ff;
          const pw = v.t === 'itemBoost' ? 3 : v.t === 'boost' ? 2.5 : 1;
          world.fxBoost(e.st.x, e.st.z, e.st.heading, c, pw, e.st.speed);
          socket.emit('fx', { k: 'boost', x: e.st.x, z: e.st.z, h: e.st.heading, c, p: pw, s: e.st.speed });
          if (me) world.shake(0.35);
        }
        if (!me) break;
        if (race.ders) race.ders.bildir(v.t);
        if (v.t === 'driftStart') { sfx.play('drift'); race.perfect = false; }
        else if (v.t === 'barFull') { toast(cev('BOOST HAZIR!'), '#ffb347'); sfx.play('ready'); }
        else if (v.t === 'boost' || v.t === 'itemBoost') { if (v.t === 'boost') race.boost++; sfx.play('nitro'); titre(45); world.shake(0.15); }
        else if (v.t === 'ghost') { toast(cev('HAYALET MODU'), '#cfe8ff'); sfx.play('ghost'); }
        else if (v.t === 'draft') { toast(cev('RÜZGAR KORİDORU!'), '#aef'); sfx.play('draft'); world.koridorGiris(); titre(30); }
        else if (v.t === 'driftLost') toast(cev('DRİFT BOZULDU'), '#ff8a8a');
        else if (v.t === 'driftPerfect') race.perfect = true;
    }
  }
}

// ---------------- Yarışın sesi, hayalet koşu, bitiş ----------------
function sesler(st, dt, now) {
  // en yakın rakip: kayak sesi onun yönünden gelir; hızla yanımızdan geçince ayrıca geçiş sesi
  let yakin = null; const c = Math.cos(st.heading), s = Math.sin(st.heading);
  for (const e of race.entries.values()) {
    if (e.ro.id === myId) continue;
    const v = e.local ? e.st : e.view, dx = v.x - st.x, dz = v.z - st.z, d = Math.hypot(dx, dz), ileri = dx * s + dz * c, sag = dz * s - dx * c;
    if (d < 16 && (!yakin || d < yakin.d)) yakin = { d, yon: sag / 4 };
    const once = e.ileri; e.ileri = ileri;
    if (once !== undefined && once * ileri < 0 && d < 5 && now - (e.gecT || 0) > 1500) { e.gecT = now; sfx.play('pass', { yon: Math.max(-1, Math.min(1, sag / 2.5)), g: 1 - d / 7 }); }
  }
  if (st.wasAir) race.havaT = (race.havaT || 0) + dt; else { if (race.havaT > 0.3 && st.crashT <= 0) { sfx.play('land', { g: Math.min(1, 0.35 + race.havaT * 0.6) }); if (race.havaT > 0.7) titre(35); } race.havaT = 0; }
  const boost = st.boostT > 0 || st.itemBoostT > 0 || st.turboT > 0, kalan = track.finishD - st.trackD;
  sfx.surus({ hiz: st.speed, donus: Math.abs(st.steer), drift: st.drifting, hava: !!st.wasAir, basla: Math.max(0, st.trackD - (track.startD || 0)), bitise: race.myFinished ? 0 : kalan, rakip: yakin });
  sfx.tempo(race.myFinished ? 0.25 : boost ? 1 : kalan < 300 ? 0.95 : Math.min(0.6, 0.15 + (st.trackD / track.finishD) * 0.3 + (race.sira === 1 ? 0.15 : 0)));
}
// kendi en iyi koşunun izi: saydam mavi kayakçı; oyuncunun dibine girince kaybolur ki görüşü kapatmasın
function hayaletCiz(dt, ms) {
  const v = race.hayalet.an(ms); if (v.bitti && ms > 0) { world.removeSkier('hayalet'); race.hayalet = null; return; }
  world.updateSkier('hayalet', { x: v.x, z: v.z, y: v.y - 1, heading: v.heading, vdir: v.heading, speed: v.speed, steer: 0, drift: 0, ghost: true, iz: race.lider ? 0.62 : 0.42, ready: ms < 0, readyT: -ms / 1000 }, dt);
}
// günlük yarış: yanında günün birincisi kayar; yolun dörtte birinde, yarısında ve dörtte üçünde ona göre fark yazılır
function gunlukKur() {
  race.gunluk = true;
  const m = soloMode.meydan, o = m ? meydan.rakip(soloMode) : sira.lider(soloMode); if (o) { race.lider = o; race.hayalet = hayaletAc(o.v, o.ms); }
  const v = race.hayalet && race.hayalet.v, G = race.ara = { i: 0, d: [0.25, 0.5, 0.75].map((k) => track.startD + (track.finishD - track.startD) * k), t: [] };
  if (v) { let h = 0, d0 = 0; for (let i = 0, k = 0; i < v.length / 5 && k < 3; i++) { const l = locate(track, v[i * 5] / 10, v[i * 5 + 1] / 10, h); h = l.i; while (k < 3 && l.d >= G.d[k]) { G.t.push((i - (l.d - G.d[k]) / Math.max(0.1, l.d - d0)) * 100); k++; } d0 = l.d; } }
  $('missionTxt').textContent = race.hayalet ? `${m ? m.ad : race.lider ? cev('Günün birincisi {0}', race.lider.ad) : cev('En iyi süren')}: ${fmtTime(race.hayalet.ms)}` : cev('Günün ilk süresini sen yap');
  $('missionHud').className = ''; race.mhT = 0;
}
function gunlukFark(st, now) {
  const G = race.ara;
  if (G.i < 3 && st.trackD >= G.d[G.i]) {
    const t = G.t[G.i++]; if (t !== undefined) { const f = (now - race.startAt - t) / 1000; $('missionTxt').textContent = `${cev(soloMode.meydan ? 'Rakibine göre' : race.lider ? 'Birinciye göre' : 'En iyi sürene göre')} ${f > 0 ? '+' : '-'}${Math.abs(f).toFixed(2)}`; $('missionHud').className = f > 0 ? 'kotu' : 'iyi'; race.mhT = now; }
  }
  $('missionHud').classList.toggle('kis', now > race.startAt && now - Math.max(race.startAt, race.mhT) > 4000);
}
// tek oyuncuda bitince arkadakiler uzun uzun beklenmez: kalan yollarına göre süreleri yazılır, sonuç gelir
function kutlaBitir(now) {
  if (race.kapandi || now - race.bitisT < 4200) return;
  race.kapandi = true;
  const kalan = [...race.entries.values()].filter((e) => e.ro.bot && !e.st.finished);
  for (const e of kalan) { e.st.finished = true; e.st.finishTime = now - race.startAt + (track.finishD - e.st.trackD) / Math.max(12, Math.min(30, e.st.speed)) * 1000; }
  // sıra, bitişin geliş sırasıdır: önce bitirecek olan önce yazılır
  for (const e of kalan.sort((a, b) => a.st.finishTime - b.st.finishTime)) socket.emit('finish', { pid: e.ro.id, time: e.st.finishTime });
}

const FIXED = 1 / 60;
const YETISME = 3; // geride kalan telefonda kayakçı en çok bu kat hızla ilerler
// drift turbosu kademe renkleri: 0 kar tozu, 1 mavi, 2 turuncu, 3 mor
const TURBO_COLORS = [0xd8f3ff, 0x42b8ff, 0xffa53a, 0xc35bff];
function localInput(e) {
  const st = e.st;
  if (e.bot || (e.ro.id === myId && race.myFinished)) {
    e.bot = e.bot || {};
    return botInput(st, track, FIXED, e.bot);
  }
  const inp = {
    steer: steerInput(),
    brake: input.brake,
    tap: input.tapQueued,
    boost: input.boostQueued,
    item: input.itemQueued,
    jump: input.jumpQueued,
    aim: input.aim,
  };
  if (input.itemQueued && st.item === 'bullet' && input.lock) {
    // kilitliyse mermi hedefin gideceği yere (kısa öngörü)
    const L = race.entries.get(input.lock.id);
    const v = L ? (L.local ? L.st : L.view) : input.lock;
    const lead = Math.hypot(v.x - st.x, v.z - st.z) / 100;
    const tx = v.x + (v.vx || 0) * lead, tz = v.z + (v.vz || 0) * lead;
    inp.aim = st.heading - Math.atan2(tx - st.x, tz - st.z);
  }
  if (input.itemQueued) input.aim = 0;
  input.tapQueued = input.boostQueued = input.itemQueued = input.jumpQueued = false;
  return inp;
}

// oran: bu karedeki adımların kaçta kaçı bitti. Rakibin gövdesi kare başına değil adım adım taşınır; yoksa düşük kare
// hızında tek adımda metrelerce sıçrayıp çarptığı kayakçıyı savurur.
const BOT_TIP = ['driftci', 'saldirgan', 'taklaci', 'temkinli'];
const BOT_YER = [9, -7, 20, -16, 3, -28, 30]; // m: rakibin oyuncuya göre tutmaya çalıştığı yer
// Yarış çekişmeli kalsın: rakip, oyuncudan koparsa biraz hızlanır, çok öne geçerse biraz yavaşlar. Pay dardır;
// son düzlükte azalır, iyi süren yine kazanır. Tek oyunculu bölümlerin kuralı ayrıdır: denge.js
function rakipDengesi(dt) {
  let ref = null;
  for (const e of race.entries.values()) if (!e.ro.bot) { const s = e.local ? e.st : e.view, d = e.local ? s.trackD : s.prog; if (!ref || d > ref.d) ref = { d, x: s.x, z: s.z }; }
  if (!ref) return;
  const s = track.samples[Math.max(0, Math.min(track.N - 1, Math.round(ref.d / 2)))];
  ref.lat = (ref.x - s.x) * s.nx + (ref.z - s.z) * s.nz;
  const son = Math.max(0, Math.min(1, (track.finishD - ref.d) / 350)); const kalan = Math.max(0, Math.min(1, (track.finishD - ref.d) / (track.finishD - track.startD)));
  for (const e of race.entries.values()) {
    if (!e.local || !e.ro.bot || e.st.finished) continue;
    const st = e.st; e.bot.av = ref;
    if (race.zor) { st.skill += (rakipHizi(st, st.trackD - ref.d, kalan, race.zor.t) - st.skill) * Math.min(1, dt * 1.5); continue; }
    const hedef = st.yer > 0 ? st.yer * son - 6 * (1 - son) : st.yer, fark = hedef - (st.trackD - ref.d);
    const k = Math.max(-0.12, Math.min(0.2, fark / 110)) * (0.45 + 0.55 * son);
    st.skill += (Math.min(1.12, st.temel * (1 + k)) - st.skill) * Math.min(1, dt * 1.5);
  }
}
function simStep(dt, now, oran = 1) {
  const active = now >= race.startAt;
  if (active) rakipDengesi(dt);
  // gerçek fizik: motor geri sayımda hazırsa bu yarış fizikle oynanır
  if (!race.pw && !race.noPhys && physicsReady()) {
    if (active) race.noPhys = true;
    else race.pw = new PhysWorld(track);
  }
  const locals = [];
  for (const e of race.entries.values()) {
    if (e.local) locals.push({ e, p: e.st, inp: localInput(e), others: othersFor(e), ev: [] });
    else if (race.pw && e.view) {
      const v = e.view, g = e.govde ||= { x: v.x, z: v.z, x0: v.x, z0: v.z };
      if (oran >= 1 || (v.x - g.x0) ** 2 + (v.z - g.z0) ** 2 > 400) { g.x = v.x; g.z = v.z; } else { g.x = g.x0 + (v.x - g.x0) * oran; g.z = g.z0 + (v.z - g.z0) * oran; }
      if (oran >= 1) { g.x0 = v.x; g.z0 = v.z; }
      race.pw.setRemote(e.ro.id, g.x, g.z, v.ghost);
    }
  }
  if (race.pw) race.pw.step(locals, dt, active);
  else for (const L of locals) stepPlayer(L.p, L.inp, dt, track, L.others, L.ev, active);
  for (const { e, ev } of locals) {
    const st = e.st;
    handleEvents(e, ev);
    if (e.ro.id === myId && active) collectCoins(st);
    // eşya kutusu
    if (active && !st.item && !st.pendingPickup) {
      for (const b of track.boxes) {
        if (!b.active) continue;
        if ((b.x - st.x) ** 2 + (b.z - st.z) ** 2 < 2.6 * 2.6) {
          b.active = false;
          world.setBoxActive(b.i, false);
          st.pendingPickup = true;
          setTimeout(() => { st.pendingPickup = false; }, 1500);
          socket.emit('pickup', { i: b.i, pid: e.ro.id });
          world.burst(b.x, b.z, ITEM_COLOR[b.type], 24);
          break;
        }
      }
    }
    // bitiş
    if (st.trackD >= track.finishD && !st.finished) {
      st.finished = true;
      st.finishTime = now - race.startAt;
      if (race.gunluk) st.finishTime = Math.round(st.finishTime - (st.trackD - track.finishD) / Math.max(8, st.speed) * 1000); // kare hızı sıralamayı değiştirmesin
      socket.emit('finish', { pid: e.ro.id, time: st.finishTime });
      if (e.ro.id === myId) {
        race.myFinished = true; race.bitisT = now;
        world.celebrate();
        sfx.play('finish'); sfx.play('cheer'); titre([40, 60, 90]);
        $('hud').classList.add('bitti'); // tuşlar kalkar, kamera kayakçının çevresinde döner
        releaseSteer(); if (race.ders) race.ders.kapat();
      }
    }
  }
  // mermiler
  for (const [id, b] of race.bullets) {
    b.age += dt;
    if (!stepBullet(b, dt, track)) { world.burst(b.x, b.z, 0xffd27a, 10); removeBullet(id); continue; }
    for (const e of race.entries.values()) {
      if (!e.local || e.ro.id === b.owner) continue;
      const st = e.st;
      if (st.ghostT > 0 || st.spinT > 0) continue;
      if ((st.x - b.x) ** 2 + (st.z - b.z) ** 2 < 1.8 * 1.8) {
        st.spinT = 1.5;
        st.wobbleT = 0;
        if (st.drifting) { st.drifting = false; st.driftPending = 0; st.driftDir = 0; st.driftHeat = 0; }
        st.boostT = 0; st.itemBoostT = 0; st.turboT = 0;
        world.burst(b.x, b.z, 0xffa53a, 40);
        socket.emit('hit', { id, victim: e.ro.id });
        if (b.owner === myId && e.ro.id !== myId) { race.hits++; toast(cev('İSABET! {0}', race.hits), '#ffd24a'); sfx.play('hit', { g: 0.6 }); }
        removeBullet(id);
        if (e.ro.id === myId) { toast(cev('VURULDUN!'), '#ff6b6b'); sfx.play('hit'); world.shake(0.6); titre([60, 40, 60]); }
        break;
      }
    }
  }
}

function sendStates(now) {
  if (now - lastSend < 66) return;
  lastSend = now;
  const batch = [];
  for (const e of race.entries.values()) {
    if (!e.local) continue;
    const s = e.st;
    batch.push({
      id: e.ro.id,
      x: +s.x.toFixed(2), z: +s.z.toFixed(2), h: +s.heading.toFixed(3), vd: +s.vdir.toFixed(3),
      s: +s.speed.toFixed(2), vx: +s.vx.toFixed(2), vz: +s.vz.toFixed(2), st: +s.steer.toFixed(2),
      dr: s.drifting ? s.driftDir : 0, g: s.ghostT > 0 ? 1 : 0, sp: s.spinT > 0 ? 1 : 0, sa: +s.spinAngle.toFixed(2),
      w: s.wobbleT > 0 ? 1 : 0, b: s.itemBoostT > 0 ? 2 : s.boostT > 0 || s.turboT > 0 ? 1 : 0, dl: s.drifting ? driftLevel(s) : 0,
      cr: s.crashT > 0 ? 1 : 0, prog: +s.prog.toFixed(1), fin: s.finished ? 1 : 0, rp: s.onRamp > 0 ? 1 : 0,
      y: s.y != null ? +(s.y - 1).toFixed(2) : null, vy: +(s.vy || 0).toFixed(2), tr: s.trick, tp: s.trick >= 0 ? +(s.trickT / TRICKS[s.trick].dur).toFixed(2) : 0, td: s.trickDir,
    });
  }
  // tek pakette gönder (aynı anda birden fazla "volatile" paket düşebiliyor)
  if (batch.length) socket.volatile.emit('state', batch);
}

// Uzaktaki kayakçının yüksekliği. Yatay konum gibi yükseklik de paketin yaşı kadar ileri taşınır; yoksa yokuş aşağı
// inen kayakçı hep biraz önceki (daha yüksek) yerinde çizilir ve uçuyor görünür. Yerdeyken kar yüzeyine oturur.
function remoteY(n, v, age, px, pz, k, dt) {
  if (n.y == null) { v.y = null; return; }
  const h = track.heightAt, base = track.groundAt || h;
  if (n.air == null) n.air = n.y - h(n.x, n.z) > 0.15;
  let py;
  if (n.air || n.rp) {
    // havada: paketteki düşey hızla eğri; eski sürüm hız göndermezse zeminin eğimi kadar iner
    const vy = n.vy ?? (h(n.x + n.vx * 0.1, n.z + n.vz * 0.1) - h(n.x, n.z)) * 10;
    py = Math.max(n.y + vy * age - (n.air ? 0.5 * FX.G * age * age : 0), h(px, pz));
  } else py = h(px, pz);
  v.y = v.y == null || Math.abs(py - v.y) > 15 ? py : v.y + (py - v.y) * k;
  const g = h(v.x, v.z), gap = v.y - g;
  const contact = n.rp ? g - base(v.x, v.z) > 0.1 : !n.air;
  if (gap < 0) v.y = g;
  else if (contact) v.y = gap < 0.1 ? g : g + gap * Math.exp(-dt * 18); // iniş: kalan boşluk hızla kapanır
}

function updateRemotes(dt, now) {
  for (const e of race.entries.values()) {
    if (e.local || !e.net) continue;
    const n = e.net, v = e.view;
    const age = Math.min(0.3, (now - n.t) / 1000);
    const px = n.x + n.vx * age, pz = n.z + n.vz * age;
    const k = Math.min(1, dt * 12);
    if ((px - v.x) ** 2 + (pz - v.z) ** 2 > 400) { v.x = px; v.z = pz; } else { v.x += (px - v.x) * k; v.z += (pz - v.z) * k; }
    v.heading = angWrap(v.heading + angWrap(n.h - v.heading) * k);
    v.vdir = n.vd; v.vx = n.vx; v.vz = n.vz; v.speed = n.s; v.steer = n.st; v.drift = n.dr;
    v.ghost = !!n.g; v.spinning = !!n.sp; v.spin = n.sa; v.wobble = !!n.w; v.boost = n.b; v.prog = n.prog; v.crash = !!n.cr; v.dl = n.dl || 0;
    remoteY(n, v, age, px, pz, k, dt);
    v.trick = n.tr ?? -1; v.trickDir = n.td || 1;
    if (v.trick >= 0) v.trickP = Math.min(1, (v.trickP || 0) < n.tp ? n.tp + age / TRICKS[v.trick].dur : (v.trickP || 0) + dt / TRICKS[v.trick].dur); else v.trickP = 0;
  }
}

// bot adları her telefonda o telefonun dilinde görünür; oyuncu adlarına dokunulmaz
const oyuncuAdi = (id, ad) => (String(id).startsWith('bot') ? cev(ad) : ad);
function standings() {
  const list = [...race.entries.values()].map((e) => ({
    id: e.ro.id, name: oyuncuAdi(e.ro.id, e.ro.name), color: e.ro.color,
    prog: e.local ? e.st.prog : e.view.prog,
    fi: race.finishList.findIndex((f) => f.pid === e.ro.id),
  }));
  list.sort((a, b) => {
    if (a.fi >= 0 || b.fi >= 0) return (a.fi < 0 ? 1e9 : a.fi) - (b.fi < 0 ? 1e9 : b.fi);
    return b.prog - a.prog;
  });
  return list;
}

// boost halkası: 0..1 doluluk (çember pathLength=100)
// HUD'a yalnız değer değişince yazılır: aynı yazıyı her karede yeniden yazmak tarayıcıya boşuna iş çıkarır
const yaz = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };
const stil = (el, ad, v) => { const k = '_' + ad; if (el[k] !== v) { el[k] = v; el.style[ad] = v; } };
const notYaz = (h) => { if (race.notH !== h) { race.notH = h; $('finishNote').innerHTML = h; } };
function setRing(id, v) {
  const el = $(id);
  stil(el, 'strokeDasharray', `${(v * 100).toFixed(0)} 200`);
  stil(el, 'opacity', v > 0.01 ? '1' : '0'); // boşken yuvarlak uç noktası görünmesin
}
let shownItem;
function setItem(type) {
  type = type || '';
  if (type === shownItem) return;
  shownItem = type;
  $('itemIcon').setAttribute('href', type ? '#i-' + type : '');
  $('itemBtn').dataset.item = type;
  $('itemBtn').classList.toggle('has', !!type);
}
let hudT = 0;
let hudAir = false;
// Sürekli değişen göstergeler (süre, hız, halkalar, mini harita) üç karede bir, aynı karede yazılır: aradaki iki karede
// tarayıcının yeniden işleyeceği yazı kalmaz (iPhone ölçümü: yazılar gizliyken geciken kare yarıya iniyor).
let hudHer = false, hudTik = true;
// Göstergeler iPhone'da oyunun kendi tuvaline çizilir (js/gosterge.js); tuval ekrana göre çok kabaysa yazı bulanıklaşacağı için
// sayfadaki yazılara dönülür. ?gost=0 / ?gost=1 elle seçer.
const GOST = /[?&]gost=1/.test(location.search) || (!/[?&]gost=0/.test(location.search) && IOS);
const gost = { acik: GOST, an: false }, harfler = () => [...new Set(cev('BİTİŞE {0} m') + cev('BİTTİ') + '0123456789')].join('');
const GR = { iz1: [255, 140, 40, 242], iz2: [235, 245, 255, 242], zemin: [12, 24, 40, 140], cember: [255, 255, 255, 179], beyaz: [255, 255, 255, 255], siyah: [17, 17, 17, 255], kutu: [255, 210, 26, 255], sari: [255, 196, 0, 255], ray: [7, 20, 42, 128], bekle: [255, 255, 255, 217], mavi: [76, 195, 255, 255], dolu: [255, 194, 74, 255], cubuk: [8, 20, 46, 115], golge: [5, 18, 40, 97], iyi: [109, 240, 168, 255], kotu: [255, 139, 155, 255] }, posRenk = [255, 255, 255, 255];
const hexRenk = {}, hx = (h) => hexRenk[h] ||= [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
function gostAyar() {
  const G = world.gost, R = world.renderer, e = R.domElement, hud = $('hud'), c = hud.className, an = !!G && gost.acik && !!world.composer && R.getPixelRatio() >= Math.min(1.5, window.devicePixelRatio || 1) && !/\bhidden\b/.test(c);
  if (an !== gost.an) { gost.an = an; hud.classList.toggle('cizili', an); if (!an) updateGoldHud(); }
  if (!G) return false;
  G.acik = an; if (!an) return false;
  G.yerles(e.clientWidth || innerWidth, e.clientHeight || innerHeight, R.getPixelRatio(), race.harf ||= harfler(), race.adlar && race.adlar.length === race.entries.size ? race.adlar : (race.adlar = [...race.entries.values()].map((q) => oyuncuAdi(q.ro.id, q.ro.name))));
  if (G.doku.version !== G.yuklu) { G.yuklu = G.doku.version; R.initTexture(G.doku); } // harf dokusu göstergeler görünmeden önce yüklenir
  const yok = /\bintro\b/.test(c) || hud.style.visibility === 'hidden', bit = /\bbitti\b/.test(c), h = yok || bit ? 0 : 1;
  if (h !== G.hedef || yok) G.gorun(h, yok ? 0 : bit ? 0.3 : 0.18);
  return true;
}
let readyT = 0;
// süre, hız, mesafe, ilerleme çubuğu, altın ve boost halkası
function gostYaz(st, kmh, hizli, tms, fill, pend, now) {
  const G = world.gost, Y = G.yer; G.basla();
  G.yazi('timer', fmtTime(tms), Y.timer.x + Y.timer.w / 2, Y.timer.y, 0.5);
  G.yazi('hiz', String(kmh), Y.spdNum.x + Y.spdNum.w / 2, Y.spdNum.y, 0.5, hizli ? GR.sari : null);
  G.yazi('lap', st.finished ? cev('BİTTİ') : cev('BİTİŞE {0} m', Math.max(0, Math.round(track.finishD - st.trackD))), Y.lap.x, Y.lap.y);
  // sıra: değişince büyüyüp yeşil ya da kırmızı yanar; sıralama kutusu birkaç saniye görünür
  if (race.sira) {
    const t = Math.min(1, (now - (race.posT || -1e9)) / 500), k = 1 - Math.pow(1 - t, 1.65), b = race.posIyi ? 1.5 : 1.3, c = race.posIyi ? GR.iyi : GR.kotu; posRenk[0] = c[0] + (255 - c[0]) * k; posRenk[1] = c[1] + (255 - c[1]) * k; posRenk[2] = c[2] + (255 - c[2]) * k;
    G.buyut(b + (1 - b) * k, Y.pos.x, Y.pos.y + Y.pos.h / 2); if (race.siraN > 1) { const en = G.yazi('pos', String(race.sira), Y.pos.x, Y.pos.y, 0, posRenk); G.yazi('ek', '/' + race.siraN, Y.pos.x + en, Y.ek.y, 0, posRenk); } G.buyut(1);
    const hz = race.siraGor ? 1 : 0, o = race.siraOp = Math.max(0, Math.min(1, (race.siraOp || 0) + (hz ? 1 : -1) * Math.min(0.1, (now - (race.siraAn || now)) / 1000) / 0.3)); race.siraAn = now;
    if (o > 0 && race.siraL) { const q = Y.sira, al = (r) => [r[0], r[1], r[2], r[3] * o], w = q.ad + Math.max(...race.siraL.map((x) => G.ad(x.name, 0, 0))) + q.sag;
      race.siraL.forEach((x, i) => { const y = q.y + i * q.adim, ben = x.id === myId, r = al(ben ? q.yazi : GR.beyaz); G.kutu(q.x, y, w, q.h, al(ben ? q.ben : q.zemin)); G.yazi('siraNo', String(race.siraA + i + 1), q.x + q.no, y + q.noY, 0, r); G.kutu(q.x + q.kare, y + q.kareY, q.kareEn, q.kareEn, al(hx(x.color))); G.ad(x.name, q.x + q.ad, y + q.adY, r); }); }
  }
  const p = Y.prog, e = 3 * 0.21256, x = p.x + e, w = p.w - 2 * e, y = p.y, b = p.y + p.h, d = w * Math.min(1, Math.max(0, st.trackD / track.finishD)); // -12 derece eğik çubuk
  G.duz([x + e, y, x + w + e, y, x + w - e, b, x - e, b], GR.cubuk); G.duz([x + e, y, x + d + e, y, x + d - e, b, x - e, b], GR.sari);
  const a = G.yazi('altin', String(profile.gold + race.gold), Y.goldNum.x, Y.goldNum.y); if (race.gold) G.yazi('kazanc', `(+${race.gold})`, Y.goldNum.x + a + 5, Y.goldNum.y + (Y.goldNum.h - Y.goldRace.sat) / 2);
  const h = Y.halka; if (st.bar >= 1) { if (!readyT) readyT = now; } else readyT = 0;
  const f = readyT ? ((now - readyT) / 700) % 2 : 0, u = f > 1 ? 2 - f : f, o = 1 + 0.06 * u * u * (3 - 2 * u), r = h.r * o, k = h.k * o; // dolu düğmenin nabzıyla birlikte
  const gb = G.golgeB * o; G.maske(h.x - gb, h.y - gb, h.x + gb, h.y + gb, G.golgeD, GR.golge); G.yay(h.x, h.y, r, k, 1, GR.ray); if (pend > 0.01) G.yay(h.x, h.y, r, k, pend, GR.bekle); if (fill > 0.01) G.yay(h.x, h.y, r, k, fill, st.bar >= 1 ? GR.dolu : GR.mavi);
}
// mini harita: drawMinimap'in aynısı, oyunun tuvaline
function gostHarita(me) {
  const G = world.gost, M = G.yer.minimap, R = M.w / 2, cx = M.x + R, cy = M.y + R, menzil = 170, k = R / menzil, ch = Math.cos(me.heading), sh = Math.sin(me.heading), sm = track.samples;
  const X = (x, z) => cx + ((z - me.z) * sh - (x - me.x) * ch) * k, Y = (x, z) => cy - ((x - me.x) * sh + (z - me.z) * ch) * k;
  G.daire(cx, cy, R - 0.5, GR.zemin);
  // yol: 6 m aralıkla (haritada 2 piksel); aralık sabit noktalara oturur, yoksa kenar ilerledikçe titrer
  const ci = Math.max(0, Math.min(track.N - 1, Math.round(me.trackD / 2) || 0)), span = Math.ceil(menzil * 1.5 / 2), a = Math.max(0, Math.ceil((ci - span) / 3) * 3), b = Math.min(track.N - 1, ci + span), P = [];
  for (let i = a; i <= b; i += 3) P.push(X(sm[i].x, sm[i].z), Y(sm[i].x, sm[i].z));
  const n = P.length / 2, N = [];
  for (let i = 0; i < n; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), dx = P[i1 * 2] - P[i0 * 2], dy = P[i1 * 2 + 1] - P[i0 * 2 + 1], l = Math.hypot(dx, dy) || 1; N.push(-dy / l, dx / l); }
  for (const [en, r] of [[(track.half + 1) * k, GR.iz1], [track.half * k, GR.iz2]]) for (let i = 0; i + 1 < n; i++) { const j = i * 2; if (Math.hypot(P[j] - cx, P[j + 1] - cy) > R + 12 && Math.hypot(P[j + 2] - cx, P[j + 3] - cy) > R + 12) continue; G.serit(P[j], P[j + 1], N[j], N[j + 1], P[j + 2], P[j + 3], N[j + 2], N[j + 3], en, r, 4); if (!i && !a) G.uc(P[0], P[1], -N[1], N[0], en, r, 4); if (i === n - 2 && b === track.N - 1) G.uc(P[j + 2], P[j + 3], N[j + 3], -N[j + 2], en, r, 4); }
  const fs = sm[Math.min(track.N - 1, Math.round(track.finishD / 2))];
  if (Math.abs(fs.d - me.trackD) < menzil * 1.5) { // kesikli bitiş çizgisi
    const x1 = X(fs.x + fs.nx * track.half, fs.z + fs.nz * track.half), y1 = Y(fs.x + fs.nx * track.half, fs.z + fs.nz * track.half), x2 = X(fs.x - fs.nx * track.half, fs.z - fs.nz * track.half), y2 = Y(fs.x - fs.nx * track.half, fs.z - fs.nz * track.half), l = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / l, uy = (y2 - y1) / l, en = Math.max(0.75, k);
    for (let t = 0; t < l; t += 3) { const s = Math.min(l, t + 1.5), nx = -uy * en, ny = ux * en; G.duz([x1 + ux * t + nx, y1 + uy * t + ny, x1 + ux * s + nx, y1 + uy * s + ny, x1 + ux * s - nx, y1 + uy * s - ny, x1 + ux * t - nx, y1 + uy * t - ny], GR.siyah, 4); }
  }
  for (const bx of track.boxes) { if (!bx.active || Math.abs(bx.d - me.trackD) > menzil * 1.5) continue; const x = X(bx.x, bx.z), y = Y(bx.x, bx.z); if (Math.hypot(x - cx, y - cy) < R + 4) G.duz([x - 2.5, y - 2.5, x + 2.5, y - 2.5, x + 2.5, y + 2.5, x - 2.5, y + 2.5], GR.kutu, 4); }
  for (const e of race.entries.values()) { if (e.ro.id === myId) continue; const v = e.local ? e.st : e.view, x = X(v.x, v.z), y = Y(v.x, v.z); if (Math.hypot(x - cx, y - cy) > R + 6) continue; G.daire(x, y, 4, hx(e.ro.color), 4); G.yay(x, y, 4, 0.75, 1, GR.beyaz, 4); }
  const meE = race.entries.get(myId); G.maske(cx - 12, cy - 12, cx + 12, cy + 12, G.okDis, GR.beyaz); G.maske(cx - 12, cy - 12, cx + 12, cy + 12, G.okIc, meE ? hx(meE.ro.color) : GR.beyaz);
  G.yay(cx, cy, R - 1.5, 1, 1, GR.cember);
}
function updateHud(dt, now) {
  const me = race.entries.get(myId);
  if (!me) return;
  const st = me.st, donuk = !!(world.dn && world.dn.donuk), ciz = gostAyar(), an = performance.now(), tik = hudTik = !donuk && (hudHer || tempo.cizilen % 3 === 0 || (ciz && an - (race.posT || -1e9) < 600)); // donuk: ölçüm sayfası göstergeleri durdurur
  // hız göstergesi ve hız çizgileri
  const kmh = Math.round(st.speed * 3.6);
  const boosting = st.boostT > 0 || st.itemBoostT > 0 || st.turboT > 0;
  if (tik && !ciz) yaz('spdNum', String(kmh));
  if (race.gunluk) gunlukFark(st, now);
  if (race.mission) {
    const pg = missionProgress(race.mission, race, st);
    const txt = missionText(race.mission) + (pg && race.mission.type !== 'clean' ? `: ${Math.min(pg[0], pg[1])}/${pg[1]}` : ''), durum = race.mission.type === 'clean' && race.crashes ? 'kotu' : pg && race.mission.type !== 'clean' && pg[0] >= pg[1] ? 'iyi' : '';
    if (txt + durum !== race.mhTxt) { race.mhTxt = txt + durum; $('missionTxt').textContent = txt; $('missionHud').className = durum; race.mhT = now; }
    // görev yazısı başta ve ilerleyince görünür, sonra küçülür
    $('missionHud').classList.toggle('kis', now > race.startAt && now - Math.max(race.startAt, race.mhT || 0) > 5000);
    if (pg && race.mission.type !== 'clean' && pg[0] >= pg[1] && !race.missionDone) { race.missionDone = true; toast(cev('GÖREV TAMAM! Bitişe ulaş'), '#7dffb5'); sfx.play('star'); }
  }
  const inAir = st.wasAir && st.trick < 0;
  $('hud').classList.toggle('takla', st.trick >= 0);
  if (inAir !== hudAir) { hudAir = inAir; $('jumpBtn').classList.toggle('air', inAir); $('jumpLabel').textContent = cev(inAir ? 'TAKLA' : 'ZIPLA'); }
  if (!ciz) $('speedo').classList.toggle('boost', boosting);
  // hız çizgileri ve rüzgâr koridoru çizgileri sahneyle birlikte çizilir (world.cizgi): ekranı kaplayan ayrı katman yok
  world.cizgi.ayar(Math.max(0, Math.min(1, (st.speed - 42) / 28)) * 0.45 + (boosting ? 0.4 : 0), st.draftT > 0 || st.boostT > 0 || st.itemBoostT > 0);
  // geri sayım
  const left = race.startAt - now;
  if (left <= 0 && !race.gatesOpen) { race.gatesOpen = true; world.openGates(); sfx.play('gates'); titre(50); }
  $('btnHint').classList.toggle('hidden', !btnMode() || left < -1500);
  const cd = $('countdown');
  if (left > 0) {
    const n = Math.ceil(left / 1000);
    if (n <= 3) { yaz('countdown', String(n)); if (n !== race.lastCount) { race.lastCount = n; sfx.play('beep'); world.startCount(n); if (n === 1) autoCalibrate('reset'); } } else yaz('countdown', '');
    if (n === 1) autoCalibrate('sample');
  } else if (left > -900) {
    if (race.lastCount !== 0) { race.lastCount = 0; sfx.play('go'); autoCalibrate('apply'); }
    yaz('countdown', cev('BAŞLA!'));
  } else yaz('countdown', '');

  const tms = Math.max(0, st.finished ? st.finishTime : now - race.startAt);
  if (tik && !ciz) yaz('timer', fmtTime(tms));
  world.clockMs = tms; // bitişteki süre ekranı
  // boost barı
  const fill = Math.min(1, st.bar);
  const pend = Math.min(1, st.bar + st.driftPending);
  if (tik && ciz) gostYaz(st, kmh, boosting, tms, fill, pend, an);
  else if (tik) { setRing('boostFill', fill); setRing('boostPending', pend); }
  $('boostFill').classList.toggle('full', st.bar >= 1);
  $('boostBtn').classList.toggle('ready', st.bar >= 1);
  setItem(st.item);
  if (tik && !btnMode()) stil($('steerDot'), 'transform', `translateX(${(st.steer * 80).toFixed(1)}px)`);
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }

  hudT -= dt;
  if (hudT <= 0 && tik) {
    hudT = 0.2;
    const list = standings();
    const myRank = list.findIndex((x) => x.id === myId) + 1;
    race.siraN = list.length;
    const ph = `${myRank}<sup>/${list.length}</sup>`; if (!ciz && race.posH !== ph) { race.posH = ph; $('pos').innerHTML = ph; }
    if (!ciz) yaz('lap', st.finished ? cev('BİTTİ') : cev('BİTİŞE {0} m', Math.max(0, Math.round(track.finishD - st.trackD))));
    if (!ciz) stil($('progFill'), 'transform', `scaleX(${Math.min(1, st.trackD / track.finishD).toFixed(3)})`);
    // sıralama yalnız sıra değişince birkaç saniye görünür: oyuncunun önündeki, kendisi ve arkasındaki
    if (myRank !== race.sira) { if (race.sira && list.length > 1) { race.siraT = now; const iyi = race.posIyi = myRank < race.sira; race.posT = an; if (!ciz) $('pos').animate([{ transform: `scale(${iyi ? 1.5 : 1.3})`, color: iyi ? '#6df0a8' : '#ff8b9b' }, { transform: 'scale(1)', color: '#fff' }], { duration: 500, easing: 'ease-out' }); } race.sira = myRank; }
    const gor = list.length > 1 && (left > 0 || now - (race.siraT || 0) < 2600);
    race.siraGor = gor; if (!ciz) $('standings').classList.toggle('gor', gor);
    if (gor) { const a = race.siraA = Math.max(0, Math.min(list.length - 3, myRank - 2)); race.siraL = list.slice(a, a + 3); }
    if (gor && !ciz) { const a = race.siraA, sh = race.siraL.map((x, i) => `<div class="${x.id === myId ? 'me' : ''}"><b>${a + i + 1}</b><i style="background:${x.color}"></i>${escapeHtml(x.name)}</div>`).join(''); if (race.sirH !== sh) { race.sirH = sh; $('standings').innerHTML = sh; } }
    if (race.myFinished) {
      const fi = race.finishList.findIndex((f) => f.pid === myId);
      notYaz(`${fi >= 0 && list.length > 1 ? cev('{0}. OLDUN', fi + 1) : cev('BİTİRDİN')}<small>${fmtTime(st.finishTime)}${soloMode ? '' : ' · ' + cev('diğerleri bekleniyor')}</small>`);
    } else if (race.finishDeadline) {
      const s = Math.max(0, Math.ceil((race.finishDeadline - now) / 1000));
      notYaz(`<small>${cev('Yarışın bitmesine {0} sn', s)}</small>`);
    }
  }
}
// ---------------- Mini harita (sağ üst) ----------------
// Oyuncu ortada, gidiş yönü hep yukarı; çevresindeki ~170 m'lik rota bölümü.
const mini = { cv: null, ctx: null, size: 0, last: 0 };
function drawMinimap(me) {
  if (!mini.cv) {
    mini.cv = $('minimap');
    mini.ctx = mini.cv.getContext('2d');
  }
  if (!hudTik) return; // 20 kare/sn yeterli; öteki göstergelerle aynı karede
  if (gost.an) { gostHarita(me); world.gost.bitir(); return; }
  const cv = mini.cv, ctx = mini.ctx;
  const css = cv.clientWidth || 120;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (mini.size !== css * dpr) { mini.size = css * dpr; cv.width = cv.height = mini.size; }
  const S = mini.size, R = S / 2;
  const range = 170; // metre (merkezden kenara)
  const k = R / range;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.beginPath(); ctx.arc(R, R, R - 1, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(12,24,40,0.55)'; ctx.fillRect(0, 0, S, S);
  // dünya -> ekran: oyuncu merkezde, ileri yön yukarı
  const h = me.heading, ch = Math.cos(h), sh = Math.sin(h);
  const toS = (x, z) => {
    const dx = x - me.x, dz = z - me.z;
    const fwd = dx * sh + dz * ch;       // ileri
    const right = dz * sh - dx * ch;     // sağ (karakterin solu +X yönüdür)
    return [R + right * k, R - fwd * k];
  };
  // görünür rota parçası
  const sm = track.samples;
  const ci = Math.max(0, Math.min(track.N - 1, Math.round(me.trackD / 2) || 0));
  const span = Math.ceil((range * 1.5) / 2);
  const a = Math.max(0, ci - span), b = Math.min(track.N - 1, ci + span);
  const path = () => {
    ctx.beginPath();
    for (let i = a; i <= b; i += 2) { const [px, py] = toS(sm[i].x, sm[i].z); if (i === a) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  path(); ctx.strokeStyle = 'rgba(255,140,40,0.95)'; ctx.lineWidth = (track.half * 2 + 2) * k; ctx.stroke();
  path(); ctx.strokeStyle = 'rgba(235,245,255,0.95)'; ctx.lineWidth = track.half * 2 * k; ctx.stroke();
  // bitiş çizgisi
  const fs = sm[Math.min(track.N - 1, Math.round(track.finishD / 2))];
  if (Math.abs(fs.d - me.trackD) < range * 1.5) {
    const [x1, y1] = toS(fs.x + fs.nx * track.half, fs.z + fs.nz * track.half);
    const [x2, y2] = toS(fs.x - fs.nx * track.half, fs.z - fs.nz * track.half);
    ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(3, 4 * k); ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
  }
  // güçler
  for (const bx of track.boxes) {
    if (!bx.active || Math.abs(bx.d - me.trackD) > range * 1.5) continue;
    const [px, py] = toS(bx.x, bx.z);
    ctx.fillStyle = '#ffd21a'; ctx.fillRect(px - 2.5 * dpr, py - 2.5 * dpr, 5 * dpr, 5 * dpr);
  }
  // diğer oyuncular
  for (const e of race.entries.values()) {
    if (e.ro.id === myId) continue;
    const v = e.local ? e.st : e.view;
    const [px, py] = toS(v.x, v.z);
    ctx.fillStyle = e.ro.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath(); ctx.arc(px, py, 4 * dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  // ben: merkezde ok
  const meE = race.entries.get(myId);
  ctx.fillStyle = meE ? meE.ro.color : '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * dpr;
  ctx.beginPath(); ctx.moveTo(R, R - 8 * dpr); ctx.lineTo(R + 6 * dpr, R + 6 * dpr); ctx.lineTo(R, R + 3 * dpr); ctx.lineTo(R - 6 * dpr, R + 6 * dpr); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2 * dpr;
  ctx.beginPath(); ctx.arc(R, R, R - 1.5 * dpr, 0, Math.PI * 2); ctx.stroke();
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// nişan çizgisine yakın öndeki rakibi bul (nişangâh kilitlenir, mermi ona gider)
function findLock(s, dir) {
  let best = null, bs = 1e9;
  const fx = Math.sin(dir), fz = Math.cos(dir);
  for (const e of race.entries.values()) {
    if (e.ro.id === myId) continue;
    const v = e.local ? e.st : e.view;
    if (!v || (e.local ? e.st.ghostT > 0 : v.ghost)) continue;
    const dx = v.x - s.x, dz = v.z - s.z;
    const fwd = dx * fx + dz * fz;
    if (fwd < 5 || fwd > 60) continue;
    const side = Math.abs(dx * fz - dz * fx);
    if (side > 2.5 + fwd * 0.12) continue;
    const score = side * 3 + fwd * 0.2;
    if (score < bs) { bs = score; best = { x: v.x, z: v.z, id: e.ro.id }; }
  }
  return best;
}

// ---------------- Ana döngü ----------------
let last = performance.now();
let spraySide = 0;
const tempo = new Tempo();
// Mağazada parmakla döndürürken ve sandık açılırken sahne yarıştaki gibi akar; öbür menülerde 30 kare yeter.
let sonDokunus = -1e9;
// Yarışta dinlenmez: iPhone'da parmağın her kıpırtısı boşuna iş çıkarmasın (frame başında açılıp kapanır).
let dokunusDinle = false;
const dokunusAni = () => { sonDokunus = performance.now(); };
function dokunusDinlemesi(ac) { if (ac === dokunusDinle) return; dokunusDinle = ac; for (const ad of ['pointerdown', 'pointermove']) (ac ? addEventListener : removeEventListener)(ad, dokunusAni, { passive: true, capture: true }); }
const menuTempo = () => !race && !world.sahne && !world.menuGelis && !camKar && !((shop.open || kursu) && performance.now() - sonDokunus < 1500);
// dik ekranda saat çubuğunun arkasındaki lacivert şeridin yüksekliği (style.css ile aynı ölçü): sahne onun altına sığdırılır
let gUst = null; addEventListener('resize', () => { gUst = null; });
function guvenliUst() {
  if (gUst == null) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:0;height:calc(env(safe-area-inset-top) * 1.24);visibility:hidden'; document.body.appendChild(d); gUst = d.offsetHeight; d.remove(); }
  return gUst;
}
// Yarışta sıralı düzen (yalnız iPhone ve iPad). Safari, bir karenin çizimi ekran kartında bitmeden sonraki kareye başlatmaz:
// hesap + çizim + yazılar art arda 16,7 ms'ye sığmazsa kare kaçar, küçük bir yoğunluk bile takılma olur. Burada ağır çizim
// ekran dışına, ekrana verme işinden hemen SONRA yapılır; yenilenişte yalnız hazır görüntü verilir (yaklaşık 1 ms). Böylece
// çizimin önünde bütün bir kare süresi olur. Bedeli: görüntü bir yenileniş (0,017 sn) sonra gelir. ?boru=0 / ?boru=1 elle seçer.
const BORU = /[?&]boru=1/.test(location.search) || (!/[?&]boru=0/.test(location.search) && IOS);
const boru = { acik: BORU, an: 0, ms: 0 }, kanal = new MessageChannel(); // an: sıradaki karenin anı (0: iş yok), ms: son işin süresi
const boruUygun = () => boru.acik && !!race && race.frame >= 3 && !race.durdu && !race.bekliyor && !K.on && !world._teshis && !world.sahne && !!world.composer;
kanal.port1.onmessage = () => {
  const an = boru.an; boru.an = 0;
  if (!an || !world.boru || !race || race.durdu) return; // arada duraklatıldı ya da yarış bitti: sonraki yenileniş olağan yoldan çizer
  const a = performance.now(); kare(an); boru.ms = performance.now() - a;
};
function frame(now) {
  requestAnimationFrame(frame);
  const menu = menuTempo();
  dokunusDinlemesi(!race);
  if (boru.an) return; // önceki karenin çizimi sırada bekliyor
  if (!tempo.ciz(now, menu, settings.fps === 'high')) { if (world.boru && world._tuvalBos) world.sunum(); return; }
  world.boru = boruUygun();
  if (!world.boru) world._sunulacak = null; // duraklatma öncesinden kalan görüntü sonradan gösterilmesin
  if (world.boru && world.sunum()) { boru.an = now; kanal.port2.postMessage(0); return; }
  kare(now);
  if (world.boru) world.sunum(true); // sıralı düzenin ilk karesi hemen gösterilir
}
function kare(now) {
  if (K.on) { if (!race || race.myFinished || (race.durdu && K.F.length)) kayitBitir(); else if (!race.durdu) kareBas(now); }
  world.kareMs = tempo.kareMs; world.menude = !race;
  let gecen = Math.max(0, (now - last) / 1000); const onceki = last; // son kareden beri geçen gerçek süre
  let dt = Math.min(0.05, gecen);
  last = now;
  if (camKar && curScreen !== 'menu') camKarSil(); // kar camdayken menüden çıkıldı
  if (!race) {
    // menüde arka plan olarak yavaşça dönen kamera
    if (!sahneCanli || !track) return; // durağan görüntü var: pist arka planda kuruluyor
    if (shop.open) {
      // panelin kapatmadığı alan: yatayda solda, dikeyde üstte
      const r = document.querySelector('.shopPanel').getBoundingClientRect();
      // dik ekranda üstte saat çubuğu ve ipucu yazısı var: kayakçı onların altında kalan alana sığar
      const free = r.top > innerHeight * 0.25 ? { x0: 0, x1: innerWidth, y0: Math.min(r.top - 120, document.querySelector('.spinHint').getBoundingClientRect().bottom), y1: r.top } : { x0: 0, x1: Math.max(80, r.left), y0: 0, y1: innerHeight };
      world.render(dt, { preview: true, free }); return;
    }
    if (kursu && curScreen === 'results') {
      const r = document.querySelector('.sonucP').getBoundingClientRect();
      world.render(dt, { kursu, free: r.top > innerHeight * 0.25 ? { x0: 0, x1: innerWidth, y0: Math.min(r.top - 120, guvenliUst()), y1: r.top } : { x0: 0, x1: Math.max(80, r.left), y0: 0, y1: innerHeight - ($('meydanOku').classList.contains('hidden') ? 0 : 56) } }); return; // alttaki tuş kürsüyü örtmesin
    }
    if (menude) {
      // açık bir panel varsa sahne durağan kalır
      if (curScreen !== 'menu') return;
      menuCiz(dt);
      return;
    }
    if (curScreen !== 'menu') return; // panelin arkasında hareket etmeyen sahne: telefon boşuna ısınmaz
    // kamera pistin üstünde yavaşça süzülür (eskiden yarış hızında uçuyordu: zayıf telefonda menü takılıyordu)
    const s = track.samples[Math.floor((now / 700) % track.N)];
    world.render(dt, { x: s.x, z: s.z, heading: Math.atan2(s.tx, s.tz), vdir: Math.atan2(s.tx, s.tz), speed: 20, boost: 0 });
    return;
  }
  if (race.durdu && !durumSurdur(now)) return; // duraklatıldı: son görüntü ekranda kalır
  if (race.bekliyor) {
    if (race.hazirDedi) return; // bu telefon hazır, öbürleri bekleniyor
    race.startAt = now + START_IN;
  }
  olcum.y && now > race.startAt && !race.myFinished && olcum.kare(now, race.entries.get(myId)?.st.trackD || 0, world.renderer.getPixelRatio(), world.kareMs);
  // derste ağır çekim: yarış saati de aynı oranda yavaşlar
  if (race.ders) {
    const st = race.entries.get(myId).st, i = Math.max(0, Math.min(track.N - 1, Math.round(st.trackD / 2))), a = track.samples[i], b = track.samples[Math.min(track.N - 1, i + 18)];
    const k = race.ders.adim(Math.min(gecen, 0.1), st, (now - race.startAt) / 1000, Math.abs(angWrap(Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz))));
    if (k < 1) { race.startAt += gecen * (1 - k) * 1000; gecen *= k; dt *= k; }
    if (race.ders.bitti) race.ders = null;
  }
  // Kayakçı gerçek saatle ilerler: telefon donarsa ya da kare hızı düşerse geçen süre silinmez, sonraki karelerde
  // en çok YETISME kat hızla yakalanır. Çıkıştaki donmanın tamamı, yarış ortasındakinin en çok yarım saniyesi sayılır.
  const cikis = (now - race.startAt) / 1000;
  const enCok = cikis < 0 ? 0.25 : onceki < race.startAt + 2000 ? Math.max(0.25, Math.min(6, cikis)) : 0.5;
  race.acc += Math.min(gecen, enCok);
  race.hak = race.hak % 1 + Math.min(gecen, 0.1) * YETISME / FIXED;
  iz('mantik');
  let steps = 0;
  const adimT = performance.now(), plan = Math.min(Math.floor(race.acc / FIXED + 1e-9), Math.floor(race.hak));
  while (race.acc >= FIXED && steps + 1 <= race.hak) {
    if (steps >= 5 && performance.now() - adimT > 40) break; // hesap yetişmiyorsa kareyi uzatma
    // bir önceki fizik adımının durumu: ekran yenileme hızı (120 Hz ProMotion) fizikten (60 Hz)
    // farklı olunca konumu iki adım arasında yumuşatmak için
    for (const e of race.entries.values()) if (e.local) { const s = e.st; (e.prev ||= {}); e.prev.x = s.x; e.prev.z = s.z; e.prev.y = s.y; e.prev.heading = s.heading; e.prev.vdir = s.vdir; }
    race.acc -= FIXED; steps++;
    simStep(FIXED, now - race.acc * 1000, plan > 1 ? steps / plan : 1); // adımın kendi anı: çıkış ve bitiş süresi kare hızından etkilenmez
    if (!race) return;
  }
  if (cikis > 10) race.acc = Math.min(race.acc, 0.5);
  // kamera ve efektler kayakçının aldığı yola ayak uydurur (akıcı telefonda dt değişmez)
  if (gecen > 0.05 || steps > 4 || race.acc > 0.05) dt = Math.max(dt, Math.min(0.25, Math.max(gecen, steps * FIXED)));
  const alpha = Math.max(0, Math.min(1, race.acc / FIXED));
  // fizik adımları arasında ara konum (titremesiz kamera ve kayakçı)
  const lerpA = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * alpha; };
  const ipos = (e) => {
    const s = e.st, p = e.prev;
    if (!p || (p.x - s.x) ** 2 + (p.z - s.z) ** 2 > 100) return { x: s.x, z: s.z, y: s.y, heading: s.heading, vdir: s.vdir };
    return { x: p.x + (s.x - p.x) * alpha, z: p.z + (s.z - p.z) * alpha, y: s.y != null && p.y != null ? p.y + (s.y - p.y) * alpha : s.y,
      heading: lerpA(p.heading, s.heading), vdir: lerpA(p.vdir ?? s.vdir, s.vdir) };
  };
  iz('ag');
  updateRemotes(dt, now);
  sendStates(now);
  const startIn = (race.startAt - now) / 1000;

  // görselleri güncelle
  iz('kayakci');
  for (const e of race.entries.values()) {
    let v;
    if (e.local) {
      const s = e.st, ip = ipos(e);
      v = { x: ip.x, z: ip.z, heading: ip.heading, vdir: ip.vdir, steer: s.steer, drift: s.drifting ? s.driftDir : 0, ghost: s.ghostT > 0,
        spin: s.spinAngle, wobble: s.wobbleT > 0, boost: s.itemBoostT > 0 ? 2 : s.boostT > 0 || s.turboT > 0 ? 1 : 0, speed: s.speed, full: s.bar + s.driftPending >= 1, crash: s.crashT > 0, dl: s.drifting ? driftLevel(s) : 0,
        y: ip.y != null ? ip.y - 1 : null, trick: s.trick, trickP: s.trick >= 0 ? s.trickT / TRICKS[s.trick].dur : 0, trickDir: s.trickDir };
    } else v = e.view;
    // hareketler için: start bekleyişi, bitiş ve derece
    v.ready = startIn > 0; v.readyT = startIn;
    v.ramp = e.local ? e.st.onRamp > 0 : !!(e.net && e.net.rp);
    v.fin = e.local ? e.st.finished : !!(e.net && e.net.fin);
    v.place = v.fin ? race.finishList.findIndex((f) => f.pid === e.ro.id) : -1;
    world.updateSkier(e.ro.id, v, dt);
    // driftte savrulan kar world._kayakKari'de; burada yalnız turbo kademesinin iri taneleri
    if (v.drift && v.speed > 8) {
      spraySide ^= 1;
      const back = -1.1, side = (spraySide ? 0.25 : -0.25);
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      const px = v.x + fx * back + fz * side, pz = v.z + fz * back - fx * side;
      const lv = v.dl || 0;
      // turbo kademesi: kayak kenarından kademeyle artan, yana savrulan kar taneleri (renkli kıvılcım değil)
      const slp = lv ? (world._h(v.x + fx, v.z + fz) - world._h(v.x, v.z)) * v.speed * 0.75 : 0;
      for (let k = 0; k < lv * 2; k++) {
        const out = (3 + Math.random() * (3 + lv * 2)) * (v.drift || 1);
        world.emitCrystal(px, 0.05, pz, { vx: fx * v.speed * 0.75 + fz * out, vz: fz * v.speed * 0.75 - fx * out, vy: 1.2 + Math.random() * (1.5 + lv * 0.6) + slp, life: 0.4 + Math.random() * 0.3, size: 0.1 + Math.random() * 0.1, drag: 0.6 });
      }
    }
  }
  for (const [id, b] of race.bullets) world.updateBullet(id, b);
  // sayım başlayana kadar kayakçılar önden görünür, "3" ile kamera arkaya geçer. İlk iki kare perde kapalıyken arkadan
  // çizilir ki pistin görüntüleri hazır olsun, "3" anında takılma olmasın.
  const wait = startIn - 3;
  // Perde, her şey hazır olana kadar kalkmaz (en geç 3-2-1'den az önce); o sürede sahne çizilmez.
  const hazir = race.frame >= 3 || world.prepare() || wait < 0.4 || (race.bekliyor && now - race.bekleT > 15000);
  if (race.frame < 3 && hazir && (race.frame < 2 || !race.bekliyor) && ++race.frame === 3) { race.introLen = wait > 0.7 ? wait : 0; $('veil').classList.remove('on'); yukleKapat(); }
  const intro = race.introLen && wait > 0 ? 1 - wait / race.introLen : null;
  $('hud').classList.toggle('intro', intro !== null || race.frame < 3);
  const me = race.entries.get(myId);
  if (!hazir) return;
  if (me) {
    const s = me.st, ip = me.local ? ipos(me) : s;
    if (K.on) K.b = (s.draftT > 0 ? 1 : 0) | (s.boostT > 0 || s.itemBoostT > 0 || s.turboT > 0 ? 2 : 0) | (s.air ? 4 : 0) | (steps > 1 ? 8 : 0) | (steps === 0 ? 16 : 0);
    iz('ciz');
    world.render(dt, { yol: s.trackD, ready: startIn > 0, intro, kutla: race.myFinished ? (now - race.bitisT) / 1000 : 0, x: ip.x, z: ip.z, heading: ip.heading, vdir: ip.vdir, speed: s.speed, boost: s.boostT > 0 || s.itemBoostT > 0 || s.turboT > 0, crash: s.crashT > 0, trick: s.trick >= 0 || (!!s.air && !!world.takS && world.takS > 0.3), drift: s.drifting ? s.driftDir : 0, air: !!s.air, yaw: s.yawRate || 0, y: ip.y != null ? ip.y - 1 : null });
    iz('ses');
    sesler(s, dt, now);
    if (race.iz && !s.finished && now > race.startAt) race.iz.adim(now - race.startAt, s);
    if (race.hayalet) hayaletCiz(dt, now - race.startAt);
    if (race.myFinished && soloMode) kutlaBitir(now);
    const aimOn = s.item === 'bullet' && !race.myFinished && s.spinT <= 0 && s.crashT <= 0;
    input.lock = aimOn ? findLock(s, s.heading - input.aim) : null;
    world.updateAim(aimOn, s.x, s.z, s.heading - input.aim, input.aiming, input.lock);
    iz('yazilar');
    updateHud(dt, now);
    iz('harita');
    drawMinimap(s);
    iz('bosta');
  } else world.render(dt, null);
  if (race.bekliyor && race.frame === 2 && (race.pw || !physicsReady())) {
    world.gpuBekle();
    race.hazirDedi = true;
    socket.emit('hazir', { raceId: race.id });
  }
}
requestAnimationFrame(frame);

// Hızlı yarış: herkese açık, sabit adlı birkaç oda sırayla denenir; boş oda yoksa yenisi kurulur (net.js).
$('hizliBtn').onclick = async () => {
  sfx.play('pick'); adYaz(); if (socket.id) socket.close();
  await prepare();
  show('ark'); menu.arkadasEkrani(); busy(true, cev('Rakip aranıyor…'));
  try { const kurdu = await socket.hizli(); busy(false); show('lobby'); if (kurdu) hizliKur(); } catch (e) { busy(false, cev('Bağlantı kurulamadı. İnternetini kontrol et.')); }
};
// hızlı yarışı kuran telefon: 20 saniye oyuncu bekler, boş yerleri botla doldurur, kendiliğinden başlatır
function hizliKur() {
  const H = LEVELS.map((l) => l.base), mapId = H[Math.floor(Math.random() * H.length)], oda = socket.room;
  socket.emit('config', { mapId, bots: 0 }); let kalan = 20;
  const t = setInterval(() => {
    if (socket.room !== oda || curScreen !== 'lobby' || !room) { clearInterval(t); return; }
    const n = room.players.length; if (n >= 6) kalan = Math.min(kalan, 3);
    $('lobbyNote').textContent = cev('Oyuncu bekleniyor. Yarış {0} saniye sonra başlar.', kalan);
    if (kalan-- <= 0) { clearInterval(t); socket.emit('config', { bots: Math.max(0, 6 - n) }); setTimeout(() => $('startBtn').click(), 80); }
  }, 1000);
}

if (davet) { menu.arkadasEkrani(); show('ark'); }
if (linkKodu(location.hash)) meydan.ac(linkKodu(location.hash)); // meydan okuma linkiyle gelen
if (arkKodu(location.hash)) { menu.arkadasEkrani(); show('ark'); arkadas.ekleAc(arkKodu(location.hash)); } // arkadaş linkiyle gelen
watchUpdates(() => !UYGULAMA && curScreen === 'menu' && !race && !bekleme.on && !joined && !$('hostBtn').disabled && ['controlAsk', 'haber', 'arkEkle', 'takmaSor'].every((id) => $(id).classList.contains('hidden')) && document.activeElement?.tagName !== 'INPUT');

istatistikKur({ izin: () => settings.kayit !== false, durum: yarisDurum, ekran: () => (race ? 'yaris' : curScreen), cokme: cokmeIzi, eskiOyuncu: Object.keys(profile.levels).length > 0 || (profile.stats.races || 0) > 0 });
setTimeout(istatistikHazir, 12000); setTimeout(() => { if (!race) { sira.acilis(); meydan.yenile(); arkadas.durum(); } }, 6000); // düşük grafikte kayakçılı ana ekran kurulmaz: süre yazılmadan hazır sayılır

// test/hata ayıklama için
window.__hazir = true; for (const id of window.__bekleyen || []) $(id).click(); // sayfa hazır olmadan basılan tuşlar
onHazirla();
window.__game = { socket, pist, tempo, boru, get race() { return race; }, get myId() { return myId; }, input, settings, world, profile, sfx, gost, duraklat, devamEt, bolum: (i) => startSolo(LEVELS[i]), gunluk: (g) => startSolo(gunlukYaris(g)), sira, meydan, get arkadas() { return arkadas; } };
