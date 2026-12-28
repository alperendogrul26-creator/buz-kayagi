// Telefonlar arası doğrudan bağlantı (WebRTC, PeerJS).
// Bir telefon "Oda kur" der ve oda kodunu alır, diğerleri kodla katılır.
// Odayı kuran telefon aynı zamanda oyunun "sunucusu"dur.
// Bağlantı koparsa katılan aynı kimlikle geri bağlanır; kurucu gerçekten gittiyse listedeki sıradaki telefon odayı devralır.
import { Room } from './room.js';
import { cev } from './dil.js';

const PREFIX = 'buzkayagi-v2-';
const CODE_CHARS = 'ABCDEFGHJKLMNPRSTUVYZ23456789';

const HIZLI = ['HIZ1', 'HIZ2', 'HIZ3', 'HIZ4', 'HIZ5', 'HIZ6']; // hızlı yarışın herkese açık odaları (arkadaş kodlarında I ve 1 yoktur, karışmaz)
const EN_COK = 8;
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

function peerOptions() {
  const h = location.hostname;
  const local = !window.Capacitor && (h === 'localhost' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h));
  const opts = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } };
  // Bilgisayardaki sunucudan açıldıysa (yerel ağ modu) onun eşleştirme servisini kullan; internet gerekmez.
  if (local) Object.assign(opts, { host: h, port: Number(location.port) || (location.protocol === 'https:' ? 443 : 80), path: '/peerjs', secure: location.protocol === 'https:' });
  return opts;
}

export function randomCode() {
  let c = '';
  for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return c;
}

export class Net {
  constructor() {
    this.handlers = new Map();
    this.id = null;
    this.peer = null;
    this.kapi = null;       // devralınan odada eski kodu dinleyen ikinci bağlantı
    this.conns = new Map(); // host: peerId -> conn
    this.conn = null;       // client: host bağlantısı
    this.room = null;
    this.isHost = false;
    this.code = null;
    this.hizliOda = false;
    this.kurucu = null;     // client: kurucunun kimliği
    this.uyeler = [];       // odadakilerin kimlikleri, katılma sırasıyla; devralma sırası da budur
    this.kurtariyor = false;
    this.oturum = 0;        // her oda değişiminde artar; eski odadan kalan bekleyen işler kendini bırakır
    this.durumAl = () => ({}); // yarışın bu telefondaki hâli (main.js), devralırken gerekir
    this.saat = [];         // client: kurucunun saatiyle fark ölçümleri { rtt, fark }
    this.volatile = { emit: (e, d) => this.emit(e, d) };
  }

  on(ev, fn) { if (!this.handlers.has(ev)) this.handlers.set(ev, []); this.handlers.get(ev).push(fn); }
  fire(ev, d) {
    const r = ev === 'room' ? d : ev === 'hello' ? d.room : null;
    if (r) this.uyeler = r.players.map((p) => p.id);
    for (const fn of this.handlers.get(ev) || []) { try { fn(d); } catch (e) { console.error(e); } }
  }

  // Kurucunun saatindeki bir anı bu telefonun saatine çevirir; en az gecikmeli ölçüm en doğrusudur. Ölçüm yoksa null.
  yerelAn(at) {
    if (this.isHost) return at;
    if (!Number.isFinite(at) || !this.saat.length) return null;
    return at - this.saat.reduce((a, b) => (b.rtt < a.rtt ? b : a)).fark;
  }
  saatOlc(d) {
    const now = performance.now(), rtt = now - (d && d.t);
    if (!(rtt >= 0) || !Number.isFinite(d.h)) return;
    this.saat.push({ rtt, fark: d.h - (d.t + rtt / 2) });
    if (this.saat.length > 20) this.saat.shift();
  }

  close() {
    // isteyerek ayrılan haber verir: karşıdakiler geri dönmesini beklemez
    if (this.isHost) for (const c of this.conns.values()) { if (c.open) c.send({ e: 'kurucuGitti' }); } else if (this.conn && this.conn.open) this.conn.send({ e: 'ayril' });
    const eski = [this.peer, this.kapi];
    setTimeout(() => { for (const p of eski) try { p && p.destroy(); } catch (e) { /* yok */ } }, 250); // haber yola çıksın
    if (this.room) this.room.kapat();
    this.oturum++;
    this.saat = []; this.uyeler = [];
    clearInterval(this.hb); clearTimeout(this.kapiT);
    this.peer = this.kapi = this.conn = this.kurucu = null; this.conns.clear(); this.room = null; this.isHost = false; this.id = null; this.kurtariyor = false; this.hizliOda = false;
  }

  // ---------- Oda kur ----------
  host(tries = 0, sabit = null) {
    return new Promise((resolve, reject) => {
      const code = sabit || randomCode(), no = this.oturum;
      const peer = new window.Peer(PREFIX + code, peerOptions());
      let opened = false;
      peer.on('open', (id) => {
        if (opened) return;
        if (no !== this.oturum) { peer.destroy(); return; }
        opened = true;
        this.peer = peer; this.id = id; this.code = code;
        this.room = new Room(id, (to, e, d) => this.sendTo(to, e, d), (e, d, except) => this.broadcast(e, d, except));
        this._kurucuOl();
        this.room.connect(id);
        resolve(code);
      });
      this._dinle(peer);
      peer.on('error', (err) => {
        if (!opened) {
          peer.destroy();
          if (err.type === 'unavailable-id' && !sabit && tries < 5) this.host(tries + 1).then(resolve, reject);
          else reject(err);
        }
      });
    });
  }

  // bu telefona gelen bağlantılar ve eşleştirme servisinden kopma
  _dinle(peer) {
    peer.on('connection', (conn) => {
      if (this.isHost) { this.acceptConn(conn); return; }
      // kurucu değiliz: arayan, kurucuyu kaybetmiş bir oda arkadaşı. Biz de kaybettiysek devralma bitene dek bekler.
      const cevapla = () => { if (this.isHost) this.acceptConn(conn); else if (this.kurtariyor) setTimeout(() => conn.open && cevapla(), 300); else { conn.send({ e: 'degil' }); setTimeout(() => conn.close(), 400); } };
      if (conn.open) cevapla(); else conn.on('open', cevapla);
    });
    let ara = 1000;
    peer.on('open', () => { ara = 1000; });
    peer.on('disconnected', () => { setTimeout(() => { if ((this.peer === peer || this.kapi === peer) && !peer.destroyed && peer.disconnected) peer.reconnect(); }, ara); ara = Math.min(15000, ara * 2); });
    peer.on('error', (err) => {
      if (err.type === 'peer-unavailable' && peer.aranan) for (const [id, yok] of peer.aranan) if (String(err.message).includes(id)) yok('yok');
    });
  }

  _kurucuOl() {
    this.isHost = true; this.conn = null; this.kurucu = this.id;
    clearInterval(this.hb);
    let tik = performance.now();
    // kalp atışı: katılanlar kurucunun hâlâ orada olduğunu anlasın
    this.hb = setInterval(() => {
      const now = performance.now(), dondu = now - tik;
      tik = now;
      if (dondu > 7000 && this.uyeler.length > 1 && this.room && !this.kurtariyor) { this._geriDon(); return; } // telefon arka plandaydı, oda bu arada devredilmiş olabilir
      this.broadcast('hb', 0, this.id);
    }, 1500);
  }

  acceptConn(conn) {
    const ac = () => {
      if (!this.room) return;
      const eski = this.conns.get(conn.peer);
      this.conns.set(conn.peer, conn);
      if (eski && eski !== conn) eski.close();
      this.room.connect(conn.peer);
    };
    if (conn.open) ac(); else conn.on('open', ac);
    conn.on('data', (m) => {
      if (!m || !this.room) return;
      if (m.e === 'saat') conn.send({ e: 'saat', d: { t: m.d, h: performance.now() } });
      else if (m.e === 'ayril') { if (this.conns.get(conn.peer) === conn) { this.conns.delete(conn.peer); this.room.disconnect(conn.peer); } }
      else if (typeof m.e === 'string' && this.conns.get(conn.peer) === conn) this.room.handle(conn.peer, m.e, m.d);
    });
    const gone = () => { if (this.conns.get(conn.peer) === conn) { this.conns.delete(conn.peer); if (this.room) this.room.koptu(conn.peer); } };
    conn.on('close', gone);
    conn.on('error', gone);
    // ICE koparsa
    conn.on('iceStateChanged', (st) => { if (st === 'failed' || st === 'closed') gone(); });
  }

  sendTo(to, e, d) {
    if (to === this.id) { queueMicrotask(() => this.fire(e, d)); return; }
    const c = this.conns.get(to);
    if (c && c.open) c.send({ e, d });
  }

  broadcast(e, d, except) {
    for (const [id, c] of this.conns) if (id !== except && c.open) c.send({ e, d });
    if (except !== this.id) queueMicrotask(() => this.fire(e, d));
  }

  // ---------- Tek oyuncu: internetsiz, oda bu telefonda ----------
  offline() {
    this.close();
    this.id = 'solo'; this.isHost = true; this.code = null;
    this.room = new Room(this.id, (to, e, d) => this.sendTo(to, e, d), (e, d, except) => this.broadcast(e, d, except));
    this.room.connect(this.id);
  }

  // ---------- Odaya katıl ----------
  _peerAc() {
    return new Promise((resolve, reject) => {
      const peer = new window.Peer(undefined, peerOptions());
      peer.aranan = new Map();
      this._dinle(peer);
      const t = setTimeout(() => { peer.destroy(); reject(new Error(cev('Odaya bağlanılamadı (zaman aşımı).'))); }, 15000);
      peer.on('open', () => { clearTimeout(t); resolve(peer); });
      peer.on('error', (err) => { if (!peer.open && err.type !== 'peer-unavailable') { clearTimeout(t); peer.destroy(); reject(new Error(cev('Bağlantı hatası: {0}', err.type))); } });
    });
  }

  // Bir kimliğe bağlanır ve kurucu olduğunu gösteren 'hello' mesajını bekler. Olmazsa neden: 'yok' | 'degil' | 'zaman'
  _ara(peer, hedef, ms) {
    return new Promise((resolve, reject) => {
      let bitti = false, conn = null;
      const son = (neden) => { if (bitti) return; bitti = true; clearTimeout(t); peer.aranan.delete(hedef); try { conn && conn.close(); } catch (e) { /* yok */ } reject(neden); };
      const t = setTimeout(() => son('zaman'), ms);
      peer.aranan ||= new Map(); peer.aranan.set(hedef, son);
      if (peer.destroyed) { son('zaman'); return; }
      conn = peer.connect(hedef, { serialization: 'json', reliable: true });
      if (!conn) { son('zaman'); return; } // eşleştirme servisinden kopuk
      conn.on('data', (m) => {
        if (bitti || !m) return;
        if (m.e === 'degil') son('degil');
        else if (m.e === 'hello') { bitti = true; clearTimeout(t); peer.aranan.delete(hedef); resolve({ conn, hello: m.d }); }
      });
      conn.on('close', () => son('zaman'));
    });
  }

  // bulunan kurucuya yerleşir
  _otur(peer, conn, hello) {
    this.peer = peer; this.id = peer.id; this.conn = conn; this.isHost = false; this.kurucu = conn.peer; this.saat = [];
    clearInterval(this.hb);
    this.lastRecv = performance.now();
    const lost = (gitti) => { if (this.conn !== conn) return; this.conn = null; clearInterval(this.hb); this._kurtar(gitti === true); };
    let tik = performance.now();
    const saatSor = () => { if (conn.open) conn.send({ e: 'saat', d: performance.now() }); };
    this.hb = setInterval(() => {
      const now = performance.now();
      if (now - tik > 3000) this.lastRecv = now; // telefon bir süre donmuş: gelen mesajlar sırada bekliyor, kopma sayma
      tik = now;
      if (now - this.lastRecv > 5000) { lost(); try { conn.close(); } catch (e) { /* yok */ } } else saatSor();
    }, 1000);
    saatSor();
    conn.on('data', (m) => {
      if (this.conn !== conn || !m) return;
      this.lastRecv = performance.now();
      if (m.e === 'saat') this.saatOlc(m.d);
      else if (m.e === 'kurucuGitti') lost(true);
      else if (typeof m.e === 'string' && m.e !== 'hb') this.fire(m.e, m.d);
    });
    conn.on('close', () => lost());
    conn.on('iceStateChanged', (st) => { if (st === 'failed' || st === 'closed') lost(); });
    this.fire('hello', hello);
  }

  async join(code) {
    code = String(code || '').trim().toUpperCase();
    const no = this.oturum, peer = await this._peerAc();
    let r;
    try { r = await this._ara(peer, PREFIX + code, 15000); } catch (neden) {
      peer.destroy();
      throw new Error(cev(neden === 'yok' ? 'Bu kodla bir oda bulunamadı.' : 'Odaya bağlanılamadı (zaman aşımı).'));
    }
    if (no !== this.oturum) { peer.destroy(); return code; }
    this.code = code;
    this._otur(peer, r.conn, r.hello);
    return code;
  }

  // ---------- Hızlı yarış ----------
  // Herkese açık odaların hepsi aynı anda aranır, bekleyen ilk odaya girilir. Boş oda yoksa kurulur (true döner).
  async hizli() {
    const no = this.oturum;
    for (let tur = 0; tur < 4; tur++) {
      const peer = await this._peerAc(), bos = [];
      let bulunan = null;
      await new Promise((bitti) => {
        let kalan = HIZLI.length;
        const t = setTimeout(bitti, 7500);
        HIZLI.forEach((k, i) => this._ara(peer, PREFIX + k, 7000).then(({ conn, hello }) => {
          if (!bulunan && hello.room.phase === 'lobby' && hello.room.players.length < EN_COK) { bulunan = { conn, hello, k }; clearTimeout(t); bitti(); } else conn.close();
        }, (neden) => { if (neden === 'yok') bos.push(i); }).finally(() => { if (--kalan === 0) { clearTimeout(t); bitti(); } }));
      });
      if (no !== this.oturum) { peer.destroy(); throw new Error('iptal'); }
      if (bulunan) { this.code = bulunan.k; this.hizliOda = true; this._otur(peer, bulunan.conn, bulunan.hello); return false; }
      peer.destroy();
      if (!bos.length) return this.host().then(() => (this.hizliOda = true)); // bütün açık odalar yarışta: kendi odasında botlarla başlar
      try { await this.host(0, HIZLI[Math.min(...bos)]); this.hizliOda = true; return true; } catch (e) { if (e.type !== 'unavailable-id') throw e; } // biri bizden önce kurdu: yeniden ara
    }
    await this.host(); this.hizliOda = true; return true;
  }

  // ---------- Kopma ----------
  // Önce aynı kurucuya geri dönmeyi dener. Kurucu yoksa listedeki sıradaki telefon odayı devralır, ötekiler ona bağlanır.
  async _kurtar(gitti) {
    const no = this.oturum, peer = this.peer, eski = this.kurucu, son = performance.now() + 25000, gecerli = () => no === this.oturum;
    this.kurtariyor = true;
    this.fire('kopuyor', {});
    const sira = this.uyeler.filter((id) => id !== eski);
    let yok = gitti;
    while (gecerli() && performance.now() < son) {
      if (peer.disconnected && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* yok */ } await bekle(1200); if (!peer.open) continue; }
      const adaylar = yok ? sira.slice(0, sira.indexOf(this.id)) : [eski];
      let kurucuVar = false;
      for (const id of adaylar) {
        try {
          const { conn, hello } = await this._ara(peer, id, yok ? 6000 : 3500);
          if (!gecerli()) { conn.close(); return; }
          this.kurtariyor = false;
          this._otur(peer, conn, hello);
          this.fire('bagland', {});
          return;
        } catch (neden) {
          if (!gecerli()) return;
          if (neden === 'degil') { kurucuVar = true; break; } // o hâlâ eski kurucuya bağlı: kopan yalnız biziz
        }
      }
      if (!yok) { yok = true; continue; }
      if (!kurucuVar && peer.open) {
        // önümüzdeki kimse yanıt vermedi. Arkamızdakiler hâlâ kurucuya bağlıysa kopan biziz; değilse oda bizim.
        const arka = sira.slice(sira.indexOf(this.id) + 1, sira.indexOf(this.id) + 3);
        const yanit = await Promise.all(arka.map((id) => this._ara(peer, id, 2500).then(({ conn }) => { conn.close(); return 'degil'; }, (n) => n)));
        if (!gecerli()) return;
        if (!yanit.includes('degil')) { this._devral(eski, gitti); return; }
      }
      yok = false; gitti = false;
      await bekle(700);
    }
    if (gecerli()) { this.kurtariyor = false; this.fire('disconnect', {}); }
  }

  _devral(eski, gitti) {
    this.kurtariyor = false;
    this.room = Room.devral(this.id, (to, e, d) => this.sendTo(to, e, d), (e, d, except) => this.broadcast(e, d, except), this.durumAl(), eski, gitti);
    this._kurucuOl();
    this.room.connect(this.id);
    this.fire('devraldin', {});
    // eski oda kodu boşalınca o kodla da dinle: sonradan gelen arkadaş aynı kodla katılabilsin
    const no = this.oturum;
    const kapiAc = (deneme) => {
      if (no !== this.oturum || deneme > 8) return;
      const k = new window.Peer(PREFIX + this.code, peerOptions());
      k.on('open', () => { if (no !== this.oturum) { k.destroy(); return; } if (this.kapi !== k) { this.kapi = k; } });
      this._dinle(k);
      k.on('error', (e) => { if (e.type === 'unavailable-id') { k.destroy(); this.kapiT = setTimeout(() => kapiAc(deneme + 1), 8000); } });
    };
    kapiAc(0);
  }

  // Arka plandan dönen kurucu: oda devredildiyse yeni kurucuya katılır, değilse yönetmeyi sürdürür
  async _geriDon() {
    const no = this.oturum, peer = this.peer;
    this.kurtariyor = true;
    for (const id of this.uyeler.filter((x) => x !== this.id)) {
      try {
        const { conn, hello } = await this._ara(peer, id, 3000);
        if (no !== this.oturum) { conn.close(); return; }
        this.kurtariyor = false;
        this.room.kapat(); this.room = null; for (const c of this.conns.values()) c.close(); this.conns.clear();
        this._otur(peer, conn, hello);
        return;
      } catch (e) { if (no !== this.oturum) return; if (e === 'degil') break; }
    }
    this.kurtariyor = false;
  }

  emit(e, d) {
    if (this.isHost) { const id = this.id; queueMicrotask(() => this.room && this.room.handle(id, e, d)); return; }
    if (this.conn && this.conn.open) this.conn.send({ e, d });
  }
}
