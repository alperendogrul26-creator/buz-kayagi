// Yarışta sürekli değişen göstergeler (süre, hız, mesafe, altın, boost halkası, mini harita) sahneyle aynı tuvale, tek çizimle.
// Tarayıcı yazısı olarak kaldıklarında iPhone her değişimde katmanı yeniden boyuyor ve kareyi bu boyama bitene kadar bekletiyordu
// (telefon kaydı, 29 Ara 2026: göstergeler akarken kaçan kare %2,3, dururken %1,0). Yer, yazı tipi, renk ve gölge sayfadaki
// asıl öğelerden okunur; öğeler yerinde durur, yalnız görünmez olur (#hud.cizili, style.css).
import * as THREE from 'three';

const DORT = 1100, PAY = 3, EN = 2048, BOY = 1024; // en çok dörtgen, harf çevresindeki boşluk (piksel), harf dokusunun ölçüsü
const renk = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (m) { const a = m[1].split(',').map(Number); return [a[0], a[1], a[2], Math.round((a[3] ?? 1) * 255)]; } const h = /^#([0-9a-f]{6})/i.exec(s || ''); return h ? [0, 2, 4].map((i) => parseInt(h[1].substr(i, 2), 16)).concat(255) : [255, 255, 255, 255]; };

export class Gosterge {
  constructor() {
    const geo = this.geo = new THREE.BufferGeometry(), at = (ad, n, tip = Float32Array, norm = false) => { const a = new THREE.BufferAttribute(new tip(DORT * 4 * n), n, norm).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(ad, a); return a; };
    this.P = at('position', 3); this.U = at('aU', 4); this.K = at('aK', 2); this.R = at('aR', 4, Uint8Array, true);
    const I = new Uint16Array(DORT * 6); for (let i = 0; i < DORT; i++) I.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6); geo.setIndex(new THREE.BufferAttribute(I, 1));
    this.tuval = document.createElement('canvas'); this.tuval.width = this.tuval.height = 1; this.ctx = this.tuval.getContext('2d');
    this.doku = new THREE.CanvasTexture(this.tuval); Object.assign(this.doku, { format: THREE.RedFormat, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, premultiplyAlpha: true, flipY: false, onUpdate: () => { this.tuval.width = this.tuval.height = 1; } }); // tek kanal: beyaz harfin saydamlığı; yüklenince tuvalin belleği bırakılır
    this.uni = { uA: { value: this.doku }, uEk: { value: new THREE.Vector2(1, 1) }, uM: { value: new THREE.Vector3() }, uS: { value: 2 }, uO: { value: 1 } };
    // aK.x tür: 0 harf maskesi, 1 yay (aU: merkeze göre yer, yarıçap, yarım kalınlık; aK.y dolu oranı, eksi: yarım daire), 2 şerit (aU: yandan uzaklık, yarım en); +4: mini haritanın dairesine kırpılır
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uni, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aU, aR; attribute vec2 aK; uniform vec2 uEk; varying vec4 vU, vR; varying vec2 vK, vP;
        void main(){ vU = aU; vR = aR; vK = aK; vP = position.xy; gl_Position = vec4(position.x / uEk.x * 2.0 - 1.0, 1.0 - position.y / uEk.y * 2.0, 0.0, 1.0); }`,
      fragmentShader: `uniform sampler2D uA; uniform vec3 uM; uniform float uS, uO; varying vec4 vU, vR; varying vec2 vK, vP;
        void main(){ float a = 1.0, k = vK.x; vec4 t = texture2D(uA, vU.xy);
          if (k > 3.5) { a = clamp((uM.z - distance(vP, uM.xy)) * uS + 0.5, 0.0, 1.0); k -= 4.0; }
          if (k < 0.5) a *= t.r;
          else if (k < 1.5) { float son = vK.y * 6.2831853, aci = atan(vU.x, -vU.y); if (aci < 0.0) aci += 6.2831853;
            float d = abs(length(vU.xy) - vU.z); if (vK.y < 0.0) a *= clamp(vU.y * uS + 1.0, 0.0, 1.0); else if (vK.y < 0.999 && aci > son) d = min(distance(vU.xy, vec2(0.0, -vU.z)), distance(vU.xy, vU.z * vec2(sin(son), -cos(son))));
            a *= clamp((vU.w - d) * uS + 0.5, 0.0, 1.0); }
          else a *= clamp((vU.y - abs(vU.x)) * uS + 0.5, 0.0, 1.0);
          a *= vR.a * uO; gl_FragColor = vec4(vR.rgb * a, a); }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera();
    this.n = 0; this.bs = 1; this.bx = this.by = 0; this.op = 0; this.hedef = 1; this.sure = 0; this.acik = false; this.anahtar = ''; this.yer = null;
    // eski WebKit'te zoom verilen öğenin ölçüsü zoom'a bölünmüş döner, yenisinde ekrandaki gerçek ölçü
    const d = document.createElement('div'); d.style.cssText = 'position:absolute;visibility:hidden;width:10px;height:10px;zoom:2'; document.body.appendChild(d); this.zoomlu = d.getBoundingClientRect().width < 15; d.remove();
  }

  // Sayfadaki öğelerin yerini ve biçimini okur; ekran, çözünürlük ya da tuş düzeni değişmedikçe yeniden okumaz
  yerles(w, h, olcek, harfler, adlar) {
    const k = [w, h, olcek, document.body.className, document.body.dataset.boy, harfler, adlar.join('\n')].join('|');
    if (k === this.anahtar) return;
    this.anahtar = k; this.uni.uEk.value.set(w, h); this.uni.uS.value = olcek; this.olcek = olcek;
    const al = (id, e = document.getElementById(id)) => { const r = e.getBoundingClientRect(), g = getComputedStyle(e), c = {}; for (const q of ['fontStyle', 'fontWeight', 'fontSize', 'fontFamily', 'lineHeight', 'color', 'textShadow', 'fontVariantNumeric']) c[q] = g[q]; return { x: r.left, y: r.top, w: r.width, h: r.height, c, boy: parseFloat(c.fontSize), sat: parseFloat(c.lineHeight) || parseFloat(c.fontSize) }; };
    const Y = this.yer = {}, x = this.ctx; for (const id of ['timer', 'spdNum', 'lap', 'prog', 'minimap', 'goldNum', 'goldRace']) Y[id] = al(id);
    { const u = document.querySelector('#pos sup'); Y.pos = al('pos'); Y.ek = al('', u); Y.ek.sat = Y.ek.h; }
    { // sıralama kutusu: ölçüleri iki örnek satırdan okunur
      const S = document.getElementById('standings'), eski = S.innerHTML; S.innerHTML = '<div class="me"><b>1</b><i></i><span>A</span></div><div><b>1</b><i></i><span>A</span></div>'; const [d1, d2] = S.children, kut = (e) => e.getBoundingClientRect(), a = kut(d1), n = kut(d2), sp = d2.lastChild, no = d2.children[0], q = al('', sp), r = al('', no);
      Y.sira = { x: a.left, y: a.top, h: a.height, adim: n.top - a.top, no: kut(no).left - n.left, noY: kut(no).top - n.top, kare: kut(d2.children[1]).left - n.left, kareY: kut(d2.children[1]).top - n.top, kareEn: kut(d2.children[1]).width, ad: kut(sp).left - n.left, adY: kut(sp).top - n.top, sag: parseFloat(getComputedStyle(d2).paddingRight), zemin: renk(getComputedStyle(d2).backgroundColor), ben: renk(getComputedStyle(d1).backgroundColor), yazi: renk(getComputedStyle(d1).color) }; Y.siraNo = r; Y.siraAd = q; S.innerHTML = eski; }
    Y.halka = this._halka(); // düğme nabız atarken büyür, merkezi değişmez
    this.uni.uM.value.set(Y.minimap.x + Y.minimap.w / 2, Y.minimap.y + Y.minimap.h / 2, Y.minimap.w / 2 - 0.5);
    // harf dokusu: her yazı biçimi için dolu harfler ve ayrı gölgeleri
    this.tuval.width = EN; this.tuval.height = BOY; this.bicim = {}; this.sx = 4; this.sy = 4; this.sh = 0; this.tasti = false;
    x.fillStyle = '#fff'; x.fillRect(0, 0, 3, 3);
    for (const [ad, id, h] of [['timer', 'timer', '0123456789:.'], ['hiz', 'spdNum', '0123456789'], ['lap', 'lap', harfler], ['altin', 'goldNum', '0123456789'], ['kazanc', 'goldRace', '0123456789(+)'], ['pos', 'pos', '0123456789'], ['ek', 'ek', '/0123456789'], ['siraNo', 'siraNo', '0123456789']]) this._bicim(ad, Y[id], h);
    this._bicim('siraAd', Y.siraAd, adlar); // oyuncu adları bütün olarak basılır
    // oyuncu oku: kenarı ve içi
    const ok = (k) => { const S = olcek, B = 24 * S, [ox, oy] = this._yerAc(B, B); x.save(); x.translate(ox + B / 2, oy + B / 2); x.scale(S, S); x.beginPath(); x.moveTo(0, -8); x.lineTo(6, 6); x.lineTo(0, 3); x.lineTo(-6, 6); x.closePath(); x.lineWidth = 2; if (k) { x.fill(); x.stroke(); x.strokeStyle = '#fff'; } else { x.fill(); x.globalCompositeOperation = 'destination-out'; x.stroke(); } x.restore(); return [ox / EN, oy / BOY, (ox + B) / EN, (oy + B) / BOY]; };
    x.strokeStyle = '#fff'; this.okDis = ok(true); this.okIc = ok(false);
    // boost düğmesinin dış gölgesi: halkanın altında kalsın diye düğmeden alınıp burada çizilir; düğmenin içine düşmez
    { const d = Y.halka.d / 2 * olcek, B = Math.ceil(d * 2 + 40 * olcek), [ox, oy] = this._yerAc(B, B); x.save(); x.beginPath(); x.rect(ox, oy, B, B); x.clip(); x.shadowColor = '#fff'; x.shadowBlur = 14 * Y.halka.z * olcek; x.shadowOffsetX = 3000; x.shadowOffsetY = 5 * Y.halka.z * olcek; x.beginPath(); x.arc(ox + B / 2 - 3000, oy + B / 2, d, 0, 7); x.fill(); x.shadowColor = 'transparent'; x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(ox + B / 2, oy + B / 2, d, 0, 7); x.fill(); x.restore(); this.golgeD = [ox / EN, oy / BOY, (ox + B) / EN, (oy + B) / BOY]; this.golgeB = B / 2 / olcek; }
    this.doku.needsUpdate = true;
    // yazı tipi henüz inmemişse inince, güvenli alan payı ekran dönünce geç oturursa oturunca yeniden kurulur
    const eksik = [['timer', '0'], ['lap', harfler], ['goldNum', '0']].filter(([id, h]) => !document.fonts.check(`${Y[id].c.fontStyle} ${Y[id].c.fontWeight} 20px ${Y[id].c.fontFamily}`, h));
    if (eksik.length && this._beklenen !== k) { this._beklenen = k; Promise.all(eksik.map(([id, h]) => document.fonts.load(`${Y[id].c.fontStyle} ${Y[id].c.fontWeight} 20px ${Y[id].c.fontFamily}`, h))).then(() => { if (this.anahtar === k) this.anahtar = ''; }).catch(() => {}); }
    clearTimeout(this._t); this._t = setTimeout(() => { if (this.anahtar !== k || !document.getElementById('timer').offsetParent) return; const m = al('minimap'), t = al('lap'), o = this._halka(); if (Math.abs(m.x - Y.minimap.x) + Math.abs(m.y - Y.minimap.y) + Math.abs(t.x - Y.lap.x) + Math.abs(t.y - Y.lap.y) + Math.abs(o.x - Y.halka.x) + Math.abs(o.y - Y.halka.y) > 0.5) this.anahtar = ''; }, 700);
  }
  _halka() { const b = document.getElementById('boostBtn'), r = b.getBoundingClientRect(), c = getComputedStyle(b), z = parseFloat(c.zoom) || 1, q = this.zoomlu ? z : 1, s = (parseFloat(c.getPropertyValue('--s')) + 14) * z; return { x: (r.left + r.width / 2) * q, y: (r.top + r.height / 2) * q, r: s * 0.46, k: s * 0.03, d: s - 14 * z, z }; }
  _yerAc(w, h) {
    w = Math.ceil(w); h = Math.ceil(h); if (this.sx + w > EN - 4) { this.sx = 4; this.sy += this.sh + 2; this.sh = 0; }
    const o = [this.sx, this.sy]; if (this.sy + h > BOY - 2) this.tasti = true; this.sx += w + 2; this.sh = Math.max(this.sh, h); return o;
  }
  // eşit enli rakamın eni tuvalden ölçülemiyor, sayfadan ölçülür
  _rakamEn(c) { const d = document.createElement('span'); d.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-variant-numeric:tabular-nums'; for (const k of ['fontStyle', 'fontWeight', 'fontSize', 'fontFamily']) d.style[k] = c[k]; d.textContent = '0123456789'; document.body.appendChild(d); const w = d.getBoundingClientRect().width / 10; d.remove(); return w; }
  _bicim(ad, y, harfler) {
    const x = this.ctx, S = this.olcek, c = y.c, font = `${c.fontStyle} ${c.fontWeight} ${y.boy * S}px ${c.fontFamily}`, g = /(rgba?\([^)]+\)) (-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px/.exec(c.textShadow) || [0, 'rgba(0,0,0,0)', 0, 0, 0];
    x.font = font; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; const m0 = x.measureText('0'), ust = m0.fontBoundingBoxAscent, alt = m0.fontBoundingBoxDescent;
    const F = this.bicim[ad] = { H: {}, C: new Map(), font, taban: ((y.sat * S - (ust + alt)) / 2 + ust) / S, renk: renk(c.color), golge: renk(g[1]), sabit: /tabular/.test(c.fontVariantNumeric) ? this._rakamEn(c) : 0 };
    const bl = +g[4] * S, dy = +g[3] * S, p = Math.ceil(bl) + PAY; F.p = p / S; F.dy = dy / S;
    for (const h of new Set(harfler)) {
      if (h === ' ') { F.H[h] = { en: x.measureText(' ').width / S }; continue; }
      const m = x.measureText(h), sol = Math.ceil(Math.max(0, m.actualBoundingBoxLeft)), ge = sol + Math.ceil(Math.max(m.actualBoundingBoxRight, m.width)), yk = Math.ceil(m.actualBoundingBoxAscent), al = Math.ceil(Math.max(0, m.actualBoundingBoxDescent)), W = ge + 2 * p, B = yk + al + 2 * p;
      const [dx, dY] = this._yerAc(W, B); x.shadowColor = 'transparent'; x.fillText(h, dx + p + sol, dY + p + yk);
      const [gx, gy] = this._yerAc(W, B); if (bl > 0) { x.save(); x.beginPath(); x.rect(gx, gy, W, B); x.clip(); x.shadowColor = '#fff'; x.shadowBlur = bl; x.shadowOffsetX = 3000; x.shadowOffsetY = 0; x.fillText(h, gx + p + sol - 3000, gy + p + yk); x.restore(); }
      F.H[h] = { en: m.width / S, sol: sol / S, yk: yk / S, w: W / S, h: B / S, d: [dx / EN, dY / BOY, (dx + W) / EN, (dY + B) / BOY], g: bl > 0 ? [gx / EN, gy / BOY, (gx + W) / EN, (gy + B) / BOY] : null };
    }
  }

  basla() { this.n = 0; this.bs = 1; }
  // sonraki dörtgenler (x,y) çevresinde s kat büyür
  buyut(s, x = 0, y = 0) { this.bs = s; this.bx = x; this.by = y; }
  _kose(i, x, y, u0, u1, u2, u3, k0, k1, r) {
    const P = this.P.array, U = this.U.array, K = this.K.array, R = this.R.array; P[i * 3] = this.bx + (x - this.bx) * this.bs; P[i * 3 + 1] = this.by + (y - this.by) * this.bs; U[i * 4] = u0; U[i * 4 + 1] = u1; U[i * 4 + 2] = u2; U[i * 4 + 3] = u3; K[i * 2] = k0; K[i * 2 + 1] = k1; R[i * 4] = r[0]; R[i * 4 + 1] = r[1]; R[i * 4 + 2] = r[2]; R[i * 4 + 3] = r[3];
  }
  maske(x0, y0, x1, y1, d, r, kirp = 0) { if (this.n >= DORT) return; const i = this.n++ * 4; this._kose(i, x0, y0, d[0], d[1], 0, 0, kirp, 0, r); this._kose(i + 1, x1, y0, d[2], d[1], 0, 0, kirp, 0, r); this._kose(i + 2, x1, y1, d[2], d[3], 0, 0, kirp, 0, r); this._kose(i + 3, x0, y1, d[0], d[3], 0, 0, kirp, 0, r); }
  // düz renk dörtgen (köşeler sırayla)
  duz(p, r, kirp = 0) { if (this.n >= DORT) return; const i = this.n++ * 4, u = 1.5 / EN, v = 1.5 / BOY; for (let k = 0; k < 4; k++) this._kose(i + k, p[k * 2], p[k * 2 + 1], u, v, 0, 0, kirp, 0, r); }
  kutu(x, y, w, h, r) { if (this.n >= DORT) return; const i = this.n++ * 4, u = 1.5 / EN, v = 1.5 / BOY; this._kose(i, x, y, u, v, 0, 0, 0, 0, r); this._kose(i + 1, x + w, y, u, v, 0, 0, 0, 0, r); this._kose(i + 2, x + w, y + h, u, v, 0, 0, 0, 0, r); this._kose(i + 3, x, y + h, u, v, 0, 0, 0, 0, r); }
  yay(cx, cy, yari, kalin, oran, r, kirp = 0) { if (this.n >= DORT) return; const i = this.n++ * 4, b = yari + kalin + 1; for (let k = 0; k < 4; k++) { const x = k === 1 || k === 2 ? b : -b, y = k > 1 ? b : -b; this._kose(i + k, cx + x, cy + y, x, y, yari, kalin, 1 + kirp, oran, r); } }
  daire(cx, cy, r, c, kirp = 0) { this.yay(cx, cy, r / 2, r / 2, 1, c, kirp); }
  // yarım daire: şeridin yuvarlak ucu, (nx,ny) dışa bakar
  uc(cx, cy, nx, ny, r, c, kirp) { if (this.n >= DORT) return; const i = this.n++ * 4, b = r + 1; for (let k = 0; k < 4; k++) { const x = k === 1 || k === 2 ? b : -b, y = k > 1 ? b : -1; this._kose(i + k, cx - ny * x + nx * y, cy + nx * x + ny * y, x, y, r / 2, r / 2, 1 + kirp, -1, c); } }
  serit(ax, ay, anx, any, bx, by, bnx, bny, en, r, kirp) { if (this.n >= DORT) return; const i = this.n++ * 4, b = en + 1; this._kose(i, ax + anx * b, ay + any * b, b, en, 0, 0, 2 + kirp, 0, r); this._kose(i + 1, bx + bnx * b, by + bny * b, b, en, 0, 0, 2 + kirp, 0, r); this._kose(i + 2, bx - bnx * b, by - bny * b, -b, en, 0, 0, 2 + kirp, 0, r); this._kose(i + 3, ax - anx * b, ay - any * b, -b, en, 0, 0, 2 + kirp, 0, r); }

  // yazı: x sol kenar (hiza 0), orta (0.5); dönüş: genişlik. Önce bütün gölgeler, sonra harfler: gölge komşu harfin üstüne düşmez
  yazi(ad, t, x, y, hiza = 0, r = null) {
    const F = this.bicim[ad], S = this.olcek, L = []; let en = 0, on = '';
    for (const h of t) { const H = F.H[h]; if (!H) continue; const rakam = F.sabit && h >= '0' && h <= '9'; if (on && !F.sabit) { let k = F.C.get(on + h); if (k === undefined) { this.ctx.font = F.font; k = this.ctx.measureText(on + h).width / S - F.H[on].en - H.en; F.C.set(on + h, k); } en += k; } L.push([H, en + (rakam ? (F.sabit - H.en) / 2 : 0)]); en += rakam ? F.sabit : H.en; on = h; }
    const x0 = x - en * hiza, tb = Math.round((y + F.taban) * S) / S, yer = (H, dx) => Math.round((x0 + dx) * S) / S - H.sol - F.p;
    for (const [H, dx] of L) if (H.g) { const X = yer(H, dx), Y = tb - H.yk - F.p + F.dy; this.maske(X, Y, X + H.w, Y + H.h, H.g, F.golge); }
    for (const [H, dx] of L) if (H.d) { const X = yer(H, dx), Y = tb - H.yk - F.p; this.maske(X, Y, X + H.w, Y + H.h, H.d, r || F.renk); }
    return en;
  }
  // tek parça basılmış yazı (oyuncu adı); eni döner
  ad(t, x, y, r) { const F = this.bicim.siraAd, H = F.H[t]; if (!H) return 0; const S = this.olcek; if (r) { const X = Math.round(x * S) / S - H.sol - F.p, Y = Math.round((y + F.taban) * S) / S - H.yk - F.p; this.maske(X, Y, X + H.w, Y + H.h, H.d, r); } return H.en; }
  bitir() { for (const a of [this.P, this.U, this.K, this.R]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true; } this.geo.setDrawRange(0, this.n * 6); }

  // ayar: hedef görünürlük (0-1) ve oraya geçiş süresi (sn); 0 hemen
  gorun(hedef, sure) { this.hedef = hedef; this.sure = sure; if (!sure) this.op = hedef; }
  ciz(R, dt) {
    if (!this.acik || !this.n) return;
    if (this.op !== this.hedef) { const d = dt / Math.max(0.001, this.sure); this.op = this.op < this.hedef ? Math.min(this.hedef, this.op + d) : Math.max(this.hedef, this.op - d); }
    if (this.op <= 0) return;
    this.uni.uO.value = this.op; const ac = R.autoClear; R.autoClear = false; R.setRenderTarget(null); R.render(this.scene, this.cam); R.autoClear = ac;
  }
}
