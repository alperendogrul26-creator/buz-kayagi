// Telefonlar arası doğrudan bağlantı (WebRTC, PeerJS).
// Bir telefon "Oda kur" der ve oda kodunu alır, diğerleri kodla katılır.
// Odayı kuran telefon aynı zamanda oyunun "sunucusu"dur.
import { Room } from './room.js';

const PREFIX = 'buzkayagi-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPRSTUVYZ23456789';

function peerOptions() {
  const h = location.hostname;
  const local = h === 'localhost' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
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
    this.conns = new Map(); // host: peerId -> conn
    this.conn = null;       // client: host bağlantısı
    this.room = null;
    this.isHost = false;
    this.code = null;
    this.volatile = { emit: (e, d) => this.emit(e, d) };
  }

  on(ev, fn) { if (!this.handlers.has(ev)) this.handlers.set(ev, []); this.handlers.get(ev).push(fn); }
  fire(ev, d) { for (const fn of this.handlers.get(ev) || []) { try { fn(d); } catch (e) { console.error(e); } } }

  close() {
    clearInterval(this.hb);
    try { this.peer && this.peer.destroy(); } catch (e) { /* yok */ }
    this.peer = null; this.conn = null; this.conns.clear(); this.room = null; this.isHost = false; this.id = null;
  }

  // ---------- Oda kur ----------
  host(tries = 0) {
    return new Promise((resolve, reject) => {
      const code = randomCode();
      const peer = new window.Peer(PREFIX + code, peerOptions());
      let opened = false;
      peer.on('open', (id) => {
        opened = true;
        this.peer = peer; this.id = id; this.isHost = true; this.code = code;
        this.room = new Room(id, (to, e, d) => this.sendTo(to, e, d), (e, d, except) => this.broadcast(e, d, except));
        peer.on('connection', (conn) => this.acceptConn(conn));
        peer.on('disconnected', () => { if (this.peer === peer) peer.reconnect(); });
        this.room.connect(id);
        // kalp atışı: katılanlar kurucunun hâlâ orada olduğunu anlasın
        this.hb = setInterval(() => this.broadcast('hb', 0, this.id), 1500);
        resolve(code);
      });
      peer.on('error', (err) => {
        if (!opened) {
          peer.destroy();
          if (err.type === 'unavailable-id' && tries < 5) this.host(tries + 1).then(resolve, reject);
          else reject(err);
        } else console.warn('peer', err.type);
      });
    });
  }

  acceptConn(conn) {
    conn.on('open', () => {
      this.conns.set(conn.peer, conn);
      this.room.connect(conn.peer);
    });
    conn.on('data', (m) => { if (m && typeof m.e === 'string') this.room.handle(conn.peer, m.e, m.d); });
    const gone = () => { if (this.conns.get(conn.peer) === conn) { this.conns.delete(conn.peer); this.room.disconnect(conn.peer); } };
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
  join(code) {
    code = String(code || '').trim().toUpperCase();
    return new Promise((resolve, reject) => {
      const peer = new window.Peer(undefined, peerOptions());
      let done = false;
      const fail = (msg) => { if (!done) { done = true; peer.destroy(); reject(new Error(msg)); } };
      const timer = setTimeout(() => fail('Odaya bağlanılamadı (zaman aşımı).'), 15000);
      peer.on('open', (id) => {
        const conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: true });
        const lost = () => { if (this.conn === conn) { this.conn = null; clearInterval(this.hb); this.fire('disconnect', {}); } };
        conn.on('open', () => {
          done = true; clearTimeout(timer);
          this.peer = peer; this.id = id; this.conn = conn; this.code = code;
          this.lastRecv = performance.now();
          this.hb = setInterval(() => { if (performance.now() - this.lastRecv > 7000) lost(); }, 1000);
          resolve(code);
        });
        conn.on('data', (m) => { this.lastRecv = performance.now(); if (m && typeof m.e === 'string' && m.e !== 'hb') this.fire(m.e, m.d); });
        conn.on('close', lost);
        conn.on('iceStateChanged', (st) => { if (st === 'failed' || st === 'closed') lost(); });
      });
      peer.on('error', (err) => {
        if (err.type === 'peer-unavailable') fail('Bu kodla bir oda bulunamadı.');
        else if (!done) fail('Bağlantı hatası: ' + err.type);
        else if (err.type === 'network' || err.type === 'disconnected') { /* eşleştirme servisi koptu, oyun bağlantısı sürebilir */ }
      });
    });
  }

  emit(e, d) {
    if (this.isHost) { const id = this.id; queueMicrotask(() => this.room && this.room.handle(id, e, d)); return; }
    if (this.conn && this.conn.open) this.conn.send({ e, d });
  }
}
