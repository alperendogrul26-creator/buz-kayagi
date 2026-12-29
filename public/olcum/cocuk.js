// Ölçüm sayfasının içinde çalışan sürüm: kendi kendine bir yarış başlatır, kayakçıyı bot sürer, kaçan kareleri sayar, sonucu üst sayfaya yollar.
(() => {
  const Q = new URLSearchParams(location.search), V = Q.get('v') || '', SURE = +(Q.get('sure') || 35) * 1000, EL = Q.get('el') === '1'; // EL: yarışı oyuncu sürer, kendi kıyafeti ve kontrol ayarıyla
  // canlı ve deneme kayıtlarına dokunmaz: kendi öneki, her yarışta temiz başlar
  const P = 'oto_', S = Storage.prototype, L = window.localStorage, get = S.getItem, set = S.setItem, del = S.removeItem;
  for (const k of Object.keys(L)) if (k.startsWith(P)) del.call(L, k);
  S.getItem = function (k) { return get.call(this, P + k); }; S.setItem = function (k, v) { return set.call(this, P + k, v); }; S.removeItem = function (k) { return del.call(this, P + k); };
  for (const k of Object.keys(sessionStorage)) if (k.startsWith(P)) del.call(sessionStorage, k);
  const gercek = (k) => { try { return JSON.parse(get.call(L, 'deneme_' + k) || get.call(L, k)) || {}; } catch (e) { return {}; } }, eskiP = EL ? gercek('buzkayagi_profile') : {}, eskiA = EL ? gercek('buzkayagi') : {};
  const lv = {}; for (const i of 'k1 k2 k3 k4 p1 p2 p3 p4 s1 s2 s3 z1 z2 z3 c1 c2 c3 u1 u2 u3 t1 t2 e1 e2 e3'.split(' ')) lv[i] = { done: true };
  localStorage.setItem('buzkayagi_profile', JSON.stringify({ ...eskiP, levels: lv, ders: true }));
  localStorage.setItem('buzkayagi', JSON.stringify({ control: 'btn', name: 'Sen', color: '#e63946', ...eskiA, gfx: 'high', sound: V !== 'sessiz' }));
  sessionStorage.setItem('buzkayagi_jenerik', '1');
  // aynı tohum: her çalıştırmada aynı yarışa yakın bir yarış
  let s = 777; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // ses: bağlam üst sayfada, dokunuşla açılmıştır (iPhone dokunuşsuz ses açtırmaz)
  const ctx = V !== 'sessiz' && parent !== window && parent.sesAl ? parent.sesAl() : null;
  window.AudioContext = window.webkitAudioContext = ctx ? function () { return ctx; } : undefined;
  if (V === 'yazisiz') addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#hud{display:none!important}'; document.head.appendChild(e); });
  // Aç-kapa testi (EL): yarış 4 saniyelik bölümlere ayrılır, her bölümde beş şüphelinin her biri ya eski/olağan ya da düzeltilmiş/kapalıdır.
  // 16 satırlık yarım çok etkenli düzen: her şüpheli bölümlerin yarısında açık, öbürlerinden bağımsız; satır sırası her yarışta karışık.
  // bit 1 tuş düzeltmesi, 2 göstergeler durur, 4 rakipler görünmez, 8 hız çizgileri ve bulanıklık kapalı, 16 erken gönderme kapalı
  const BOL = 4000, RAS = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n, SATIR = [...Array(16).keys()].map((i) => i | (((i & 1) ^ (i >> 1 & 1) ^ (i >> 2 & 1) ^ (i >> 3 & 1)) << 4));
  for (let i = 15; i > 0; i--) { const j = RAS(i + 1); [SATIR[i], SATIR[j]] = [SATIR[j], SATIR[i]]; }
  if (EL) addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = `.tusEski .hudBtn{transition:transform .09s ease-out,filter .09s ease-out;will-change:auto}.tusEski .hudBtn::after{display:none}.tusEski .hudBtn:active,.tusEski .hudBtn.on{filter:brightness(1.22)}.tusEski .steerBtn .ic{position:static}
.tusEski .steerBtn.on{color:#fff;background:radial-gradient(ellipse 78% 46% at 50% 10%,rgba(255,255,255,.55),rgba(255,255,255,0) 100%),linear-gradient(180deg,#4db4ff,#1668d8);box-shadow:inset 0 0 0 1.5px #fff,0 0 0 5px rgba(120,200,255,.32),0 5px 14px rgba(5,18,40,.38);filter:none}`; document.head.appendChild(e); });
  const B = { no: -1, bit: 0, t0: 0, L: [], cizgi: null };
  const bolum = (G, no) => {
    const W = G.world, b = B.bit = SATIR[no % 16], dn = W.dn ||= {}; B.no = no; B.t0 = performance.now(); B.L.push([b, 0, 0, 0, 0, 0]);
    if (!B.cizgi) { B.cizgi = W.cizgi.ciz.bind(W.cizgi); W.cizgi.ciz = (...a) => { if (!(B.bit & 8)) B.cizgi(...a); }; let v = W.blur.enabled; Object.defineProperty(W.blur, 'enabled', { get: () => v && !(B.bit & 8), set: (x) => { v = x; } }); }
    document.body.classList.toggle('tusEski', !(b & 1)); dn.donuk = !!(b & 2); dn.rakip = !!(b & 4); W._kip = b & 16 ? 'yok' : null;
  };
  const yolla = (o) => parent.postMessage({ oto: 1, ...o }, '*');
  addEventListener('error', (e) => { if (e.message) yolla({ hata: String(e.message).slice(0, 160) }); });

  const D = { ara: [], js: 0, n: 0, kac: [], son: 0, sonJs: 0, sn: {}, bitti: false, gec: 0, kJs: 0, kGec: 0, gecik: 0, pr: 0, prSay: 0, iz: [], yakin: {}, durum: {} };
  // elle oynarken: parmağın değdiği ve kalktığı an
  const T0 = { n: 0, son: -1e9, bas: -1e9, say: 0 };
  for (const ad of ['touchstart', 'touchend', 'touchcancel']) addEventListener(ad, (e) => { T0.n = e.touches.length; T0.son = performance.now(); if (ad === 'touchstart') { T0.say++; T0.bas = T0.son; if (B.no >= 0) B.L[B.no][3]++; } }, { capture: true, passive: true });
  const raf = window.requestAnimationFrame.bind(window);
  const ben = (G, r) => { const e = r.entries.get(G.myId); return e && e.st; };
  window.requestAnimationFrame = (g) => raf((t) => {
    if (D.kapali) return;
    const G = window.__game, T = G && G.tempo, c = T && T.cizilen, a = performance.now(); g(t);
    if (!T || g.name !== 'frame' || T.cizilen === c) return;
    const js = performance.now() - a, gec = Math.max(0, a - t), r = G.race;
    if (D.basla && r && !D.bitti) {
      const gecen = t - r.startAt, ara = t - D.son;
      if (gecen > 3000 && ara < 1000) {
        const st = ben(G, r) || {}, kacti = ara > 27; let y = 0;
        for (const e of r.entries.values()) if (e.ro.id !== G.myId) { const v = e.local ? e.st : e.view; if (v && (v.x - st.x) ** 2 + (v.z - st.z) ** 2 < 900) y++; }
        if (EL) { const no = Math.floor((gecen - 3000) / BOL); if (no !== B.no && no >= 0 && no < 60 && no > B.no) { while (B.L.length < no) B.L.push([-1, 0, 0, 0, 0, 0]); bolum(G, no); } if (B.no >= 0 && a - B.t0 > 500) { const o = B.L[B.no]; o[1]++; o[5] += js; if (kacti) { o[2]++; if (a - T0.bas < 17) o[4]++; } } }
        D.n++; D.js += js; D.ara.push(ara); const sn = Math.floor(gecen / 1000); D.sn[sn] = (D.sn[sn] || 0) + 1;
        for (const [k, v] of [['yakin' + Math.min(2, y), 1], ['boost', st.boostT > 0 || st.itemBoostT > 0 || st.turboT > 0], ['koridor', st.draftT > 0], ['hava', !!st.air], ['uzunJs', D.sonJs > 8], ...(EL ? [['dokunma', a - T0.son < 130], ['basili', T0.n > 0], ['parmakYok', !T0.n && a - T0.son >= 130], ['kaza', st.crashT > 0 || st.spinT > 0], ['drift', !!st.drifting], ['t' + Math.min(6, Math.floor(gecen / 10000)), 1]] : [])]) if (v) { const o = D.durum[k] ||= [0, 0]; o[0]++; if (kacti) o[1]++; }
        const pr = G.world.renderer.getPixelRatio(); if (D.pr && pr !== D.pr) D.prSay++; D.pr = pr; D.gec += gec; if (ara > 20) D.gecik++;
        if (kacti) { D.kac.push(Math.round(st.trackD || 0)); D.kJs += D.sonJs; D.kGec += gec; if (EL && D.iz.length < 90) D.iz.push([Math.round(st.trackD || 0), Math.round(ara), Math.round(D.sonJs), Math.round(gec), Math.min(999, Math.round(a - T0.son)), (T0.n > 0) + 2 * (st.boostT > 0 || st.itemBoostT > 0 || st.turboT > 0) + 4 * (st.crashT > 0) + 8 * !!st.air + 16 * (st.draftT > 0) + 32 * Math.min(3, y), B.bit].join()); }
        if ((!EL && gecen > 3000 + SURE) || r.myFinished) { if (EL) { D.bitti = true; setTimeout(() => bitir(G), 1500); } else bitir(G); }
      }
    }
    D.son = t; D.sonJs = js;
  });
  function bitir(G) {
    D.bitti = true; const A = D.ara.slice().sort((a, b) => a - b), top = A.reduce((x, y) => x + y, 0), sn = Object.entries(D.sn).slice(1, -1).map((x) => x[1]);
    const W = G.world, R = W.renderer;
    yolla({ sonuc: { kare: D.n, kacan: +(100 * D.kac.length / D.n).toFixed(2), ort: +(top / D.n).toFixed(2), p95: Math.round(A[Math.floor(D.n * 0.95)]), enUzun: Math.round(A[D.n - 1]), enDusuk: sn.length ? Math.min(...sn) : 0, js: +(D.js / D.n).toFixed(2), pr: R.getPixelRatio(), boyut: R.domElement.width + 'x' + R.domElement.height, ses: ctx ? ctx.state : 'yok',
      durum: Object.fromEntries(Object.entries(D.durum).map(([k, v]) => [k, v[0] + '/' + v[1]])), gecik: +(100 * D.gecik / D.n).toFixed(2), gec: +(D.gec / D.n).toFixed(2), ...(D.kac.length ? { kJs: +(D.kJs / D.kac.length).toFixed(1), kGec: +(D.kGec / D.kac.length).toFixed(1) } : {}), ...(EL ? { surum: '6f21426', bol: B.L.map((o) => { o[5] = o[1] ? +(o[5] / o[1]).toFixed(1) : 0; return o.join(); }), iz: D.iz, coz: D.prSay, dokunus: T0.say, kontrol: G.settings && G.settings.control } : { yer: D.kac.slice(0, 120) }) } });
  }
  // üst sayfa bu sürümü kaldırmadan önce ekran kartı belleğini bıraktırır
  const TUVAL = new Set(), gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...a) { TUVAL.add(this); return gc.apply(this, a); };
  window.otoKapat = () => {
    D.kapali = true;
    try { const R = __game.world.renderer; R.setAnimationLoop(null); R.forceContextLoss(); R.dispose(); } catch (e) { /* hazır değildi */ }
    for (const c of TUVAL) { try { c.width = c.height = 0; } catch (e) { /* aktarılmış tuval */ } } TUVAL.clear();
  };
  let asama = 0, t0 = performance.now();
  const z = setInterval(() => {
    const G = window.__game; if (!G) return;
    if (asama === 0 && G.world && G.world.assets && G.world.assets.ready && performance.now() - t0 > 1500) {
      asama = 1; yolla({ durum: 'yarış kuruluyor' });
      G.world._adaptRes = () => {}; // çözünürlük ölçüm boyunca sabit kalsın
      document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      if (G.bolum) G.bolum(0); else { document.getElementById('soloBtn').click(); document.querySelectorAll('#levelList .lvl')[0].click(); }
    } else if (asama === 1 && G.race && G.race.entries && G.race.entries.get(G.myId)) { asama = 2; if (!EL) G.race.entries.get(G.myId).bot = {}; D.basla = true; yolla({ durum: 'yarış' }); clearInterval(z); }
  }, 200);
})();
