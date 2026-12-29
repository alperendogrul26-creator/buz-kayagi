// Oda mantığı. Odayı kuran telefonda çalışır (sunucu yok).
// send(id, event, data): tek kişiye, broadcast(event, data, exceptId): herkese.

const COLORS = ['#e63946', '#1d7bf2', '#2bb673', '#f4a100', '#9b5de5', '#ff6fb5', '#00b8c4', '#ff7a1a'];
export const BOT_NAMES = ['Kartopu', 'Buzkıran', 'Çığ', 'Ayaz', 'Tipi', 'Kırağı', 'Poyraz'];
const MAX_PLAYERS = 8;

export const START_IN = 8200; // ms: yaklaşık 5 sn önden tanıtım çekimi, sonra 3-2-1
const BEKLE_EN_COK = 20000; // ms: pisti hazır olmayan telefon en fazla bu kadar beklenir
// ms: alınan özel güç bu kadar sonra aynı yerde yeniden çıkar. Birkaç saniye geriden gelen de alabilsin diye kısa:
// yarışta sıradaki rakip çoğunlukla 1-3 sn geridedir, daha uzun sürede güç yine öndekine kalır.
const GUC_YENILE = 1000;
export class Room {
  constructor(hostId, send, broadcast) {
    this.send = send;
    this.broadcast = broadcast;
    this.s = {
      phase: 'lobby', hostId, mapId: 'yamac', laps: 3, bots: 0, speed: 'normal', obst: 'normal',
      players: new Map(), raceId: 0, roster: [], boxes: [], finish: [], finishTimer: null,
      yaris: null, bekle: new Set(), bekleT: null, // hazırlık: yarış bilgisi, pisti henüz hazır olmayanlar
    };
  }

  publicRoom() {
    const s = this.s;
    return { phase: s.phase, hostId: s.hostId, mapId: s.mapId, laps: s.laps, bots: s.bots, speed: s.speed, obst: s.obst, players: [...s.players.values()] };
  }
  sendRoom() { this.broadcast('room', this.publicRoom()); }

  connect(id) { this.send(id, 'hello', { id, room: this.publicRoom() }); }

  // Herkesin telefonu pisti hazırlayınca (ya da süre dolunca) geri sayım bütün telefonlarda aynı anda başlar.
  hazirBak() {
    const s = this.s;
    if (s.phase !== 'hazirlik') return;
    if (s.bekle.size) { this.broadcast('hazirDurum', { raceId: s.raceId, bekle: s.roster.filter((r) => s.bekle.has(r.id)).map((r) => r.name) }); return; }
    clearTimeout(s.bekleT);
    s.phase = 'countdown';
    this.broadcast('race', { ...s.yaris, roster: s.roster, startIn: START_IN, at: performance.now() + START_IN });
    this.sendRoom();
    const rid = s.raceId;
    setTimeout(() => { if (s.raceId === rid && s.phase === 'countdown') { s.phase = 'race'; this.sendRoom(); } }, START_IN);
  }

  endRace() {
    const s = this.s;
    if (s.phase === 'lobby') return;
    clearTimeout(s.bekleT);
    s.bekle.clear();
    clearTimeout(s.finishTimer);
    s.finishTimer = null;
    const done = new Set(s.finish.map((f) => f.pid));
    const results = s.finish.concat(s.roster.filter((r) => !done.has(r.id)).map((r) => ({ pid: r.id, name: r.name, color: r.color, time: null })));
    this.broadcast('results', { raceId: s.raceId, results });
    s.phase = 'lobby';
    s.roster = [];
    s.finish = [];
    this.sendRoom();
  }

  disconnect(id) {
    const s = this.s;
    if (!s.players.has(id)) return;
    s.players.delete(id);
    s.bekle.delete(id);
    if (s.phase !== 'lobby') {
      s.roster = s.roster.filter((r) => r.id !== id);
      this.broadcast('leftRace', { ids: [id] });
      if (!s.roster.length || s.roster.every((x) => s.finish.some((f) => f.pid === x.id))) this.endRace();
    }
    this.sendRoom();
    this.hazirBak();
  }

  handle(id, ev, d) {
    const s = this.s;
    const isHost = id === s.hostId;
    switch (ev) {
      case 'join': {
        if (!s.players.has(id) && s.players.size >= MAX_PLAYERS) { this.send(id, 'full', {}); return; }
        const name = String((d && d.name) || 'Kayakçı').slice(0, 14);
        let color = String((d && d.color) || '');
        if (!/^#[0-9a-f]{6}$/i.test(color)) color = COLORS[s.players.size % COLORS.length];
        let look = d && d.look && typeof d.look === 'object' ? d.look : null;
        try { if (look && JSON.stringify(look).length > 1500) look = null; } catch (e) { look = null; }
        s.players.set(id, { id, name, color, look, v: Number(d && d.v) || 1 });
        this.sendRoom();
        break;
      }
      case 'config':
        if (!isHost || s.phase !== 'lobby' || !d) return;
        if (typeof d.mapId === 'string') s.mapId = d.mapId.slice(0, 20);
        if (Number.isFinite(d.laps)) s.laps = Math.max(1, Math.min(9, d.laps | 0));
        if (Number.isFinite(d.bots)) s.bots = Math.max(0, Math.min(7, d.bots | 0));
        if (['rahat', 'normal', 'hizli'].includes(d.speed)) s.speed = d.speed;
        if (['az', 'normal', 'cok'].includes(d.obst)) s.obst = d.obst;
        this.sendRoom();
        break;
      case 'start': {
        if (!isHost || s.phase !== 'lobby') return;
        s.raceId++;
        const humans = [...s.players.values()].map((p) => ({ ...p, bot: false }));
        const bots = [];
        for (let i = 0; i < s.bots; i++) {
          bots.push({ id: `bot${i}`, name: BOT_NAMES[i % BOT_NAMES.length], color: COLORS[(humans.length + i) % COLORS.length], bot: true, owner: s.hostId });
        }
        const roster = humans.concat(bots);
        for (let i = roster.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [roster[i], roster[j]] = [roster[j], roster[i]];
        }
        roster.sort((a, b) => a.bot - b.bot); // oyuncular orta kulvarlarda, botlar kenarlarda (yan duvar görüşü kapatmasın)
        roster.forEach((r, i) => { r.grid = i; });
        s.roster = roster;
        const types = (d && Array.isArray(d.boxTypes) ? d.boxTypes : []).slice(0, 128).map((t) => (['speed', 'ghost', 'bullet'].includes(t) ? t : 'speed'));
        s.boxTypes = types;
        s.boxes = types.map(() => true);
        s.finish = [];
        s.phase = 'hazirlik';
        s.yaris = { raceId: s.raceId, mapId: s.mapId, laps: s.laps, speed: s.speed, obst: s.obst };
        s.bekle = new Set(humans.filter((p) => p.v >= 2).map((p) => p.id)); // eski sürümdeki telefon "hazırım" demeyi bilmez, beklenmez
        this.broadcast('hazirlan', { ...s.yaris, roster });
        this.sendRoom();
        const rid = s.raceId;
        clearTimeout(s.bekleT);
        s.bekleT = setTimeout(() => { if (s.raceId === rid) { s.bekle.clear(); this.hazirBak(); } }, BEKLE_EN_COK);
        this.hazirBak();
        break;
      }
      case 'hazir':
        if (!d || d.raceId !== s.raceId || !s.bekle.delete(id)) return;
        this.hazirBak();
        break;
      case 'state': {
        if (!Array.isArray(d) || s.phase === 'lobby') return;
        const ok = d.filter((x) => x && (x.id === id || (isHost && String(x.id).startsWith('bot'))));
        if (ok.length) this.broadcast('state', ok, id);
        break;
      }
      case 'pickup': {
        if (!d || s.phase === 'lobby') return;
        const i = d.i | 0;
        if (!s.boxes[i]) return;
        s.boxes[i] = false;
        this.broadcast('box', { i, active: false });
        this.send(id, 'item', { pid: d.pid, type: s.boxTypes[i] || 'speed' });
        const rid = s.raceId;
        setTimeout(() => {
          if (s.raceId !== rid) return;
          s.boxes[i] = true;
          this.broadcast('box', { i, active: true });
        }, GUC_YENILE);
        break;
      }
      case 'fire': case 'hit': case 'fx':
        if (d) this.broadcast(ev, d, id);
        break;
      case 'finish': {
        if (!d || s.phase === 'lobby') return;
        const r = s.roster.find((x) => x.id === d.pid);
        if (!r || s.finish.some((f) => f.pid === d.pid)) return;
        if (r.bot ? !isHost : r.id !== id) return;
        s.finish.push({ pid: r.id, name: r.name, color: r.color, time: Number(d.time) || 0 });
        this.broadcast('finishList', s.finish);
        if (s.roster.every((x) => s.finish.some((f) => f.pid === x.id))) {
          clearTimeout(s.finishTimer);
          s.finishTimer = setTimeout(() => this.endRace(), 2500);
        } else if (!s.finishTimer) {
          s.finishTimer = setTimeout(() => this.endRace(), 40000);
          this.broadcast('finishCountdown', { ms: 40000 });
        }
        break;
      }
      case 'abort':
        if (isHost) this.endRace();
        break;
    }
  }
}
