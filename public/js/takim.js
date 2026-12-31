// Parçalı kayakçı: dokuz yuvadan seçilen eşyalar tek ağda ve tek doku çiftinde birleşir.
// Böylece kayakçı başına kaç eşya olursa olsun ekran kartına tek çizim gider.
//  - loadTakim: iskelet ve hafif eşya paketi (yarış); ayrıntılı paket yalnız mağaza açılınca iner
//  - createTakimSkier: seçilen görünümü giydirir
import * as THREE from 'three';
import { useLod } from './perf.js';
import { createRig, createSkierAnim, P0 } from './skieranim.js';

// an: world.render her karede artırır; erken: iskelet verisi karenin başında yüklensin (kapalıyken three.js'in olağan yolu)
export const iskeletSaat = { an: 0, erken: true };
import { CAM, gorunum } from './esya.js';
import { dosya } from './dosya.js';
import { uFilm } from './film.js';

const yol = (ad) => dosya('takim/' + ad); // içerik damgalı adres: telefon yeni kodla eski eşya dosyasını karıştırmaz
const POLE_LEN = 1.02; // tutma yerinden batonun ucuna

// ---------------- paket ----------------
// [u32 başlık boyu][json][ikili]: konum 16 bit, normal 16 bit, doku konumu 16 bit; esnek parçada kemik ve ağırlık
async function paketOku(ad) {
  const r = await fetch(yol(ad));
  if (!r.ok) throw new Error(ad + ' ' + r.status);
  const B = await r.arrayBuffer(), n = new DataView(B).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(B, 4, n)));
  const parca = new Map();
  for (const m of J.parca) {
    let o = 4 + n + m.o;
    const al = (T, k) => { const a = new T(B, o, k); o += a.byteLength; return a; };
    const p = { ad: m.n, v: m.v, kemik: m.k, a: m.a, b: m.b, c: m.c, d: m.d, pos: al(Uint16Array, m.v * 3), nor: al(Int16Array, m.v * 3), uv: al(Uint16Array, m.v * 2) };
    if (m.k < 0) { p.ji = al(Uint8Array, m.v * 4); p.jw = al(Uint8Array, m.v * 4); }
    p.kademe = [al(Uint16Array, m.i)];
    // uzakta sadeleşen gözlük kayışı kasktan içeri kaçmasın: baş ekseninden 1 mm dışarı
    if (m.n.startsWith('s_') && ad === 'kayakci.bin') { const z = J.iskelet.yer[J.iskelet.ad.indexOf('Head')][2] + J.iskelet.kafa[2], k = 1.01; p.a[0] *= k; p.b[0] *= k; p.a[2] = z + (p.a[2] - z) * k; p.b[2] *= k; }
    parca.set(m.n, p);
  }
  return { iskelet: J.iskelet, parca };
}

// uzak hâl: birbirine ekranda bir pikselden yakın köşeler birleşir (perf.js addLodIndex ile aynı ölçü, parça başına)
// 3. ve 4. hâl: 30 ve 44 metreden uzaktaki rakip ile gölge için (gölge haritasının bir noktası 3 cm). [hücre, doku koordinatı bölmesi]
const HUCRE = [[1.85 / 120, 11], [1.85 / 72, 11], [1.85 / 40, 12], [1.85 / 28, 13]], KAD = HUCRE.length + 1;
function kademeler(p) {
  if (p.kademe.length > 1) return p.kademe;
  const I = p.kademe[0];
  for (const [h, ub] of HUCRE) {
    const temsil = new Map(), es = new Uint16Array(p.v), L = [];
    for (let i = 0; i < p.v; i++) {
      const k = [0, 1, 2].map((j) => Math.round((p.a[j] + p.pos[i * 3 + j] / 65535 * p.b[j]) / h)).join() + ',' + (p.uv[i * 2] >> ub) + ',' + (p.uv[i * 2 + 1] >> ub);
      if (!temsil.has(k)) temsil.set(k, i);
      es[i] = temsil.get(k);
    }
    for (let t = 0; t < I.length; t += 3) { const a = es[I[t]], b = es[I[t + 1]], c = es[I[t + 2]]; if (a !== b && b !== c && a !== c) L.push(a, b, c); }
    p.kademe.push(new Uint16Array(L));
  }
  return p.kademe;
}

// ---------------- doku düzeni ----------------
// Birleşik dokuda her eşyanın yeri (2048 × 1152 birim; gerçek çözünürlük ölçekle değişir)
const EN = 2048, BOY = 1152, PAY = 2;
const BOLGE = {
  govde: [0, 0, 1024, 1024], kask: [1024, 0, 1024, 512], bot: [1024, 512, 512, 512], maske: [1536, 512, 512, 256], goz: [1536, 768, 512, 128],
  cam: [1536, 896, 256, 64], kristal: [1792, 896, 128, 128], kayak: [0, 1024, 1024, 64], kayis: [1024, 1024, 1024, 64], saft: [0, 1088, 1024, 32], sap: [1536, 960, 256, 64],
};
// düz renkli küçük parçalar: her biri 16 × 16'lık bir kare. [pürüz, metal]
const DUZ = { lastik: [0.62, 0], astar: [0.95, 0], bant: [0.85, 0], cerceve: [0.24, 0], parca: [0.18, 0], celik: [0.22, 1], kopuk: [0.38, 0], tuy: [1, 0], ic: [0.9, 0], toka: [0.3, 0.75], yan: [0.25, 0], bag: [0.17, 0] };
Object.keys(DUZ).forEach((k, i) => { BOLGE['d_' + k] = [16 + i * 32, 1128, 16, 16]; });

// eşyaları ağ parçalarına çevirir: [parça adı, dokudaki yeri]
function parcalar(G) {
  const k = G.kask.e, y = k.sekil === 'bere', t = k.sekil === 'pelus', s = G.kayak.e.sekil, b = G.baton.e.sekil, g = G.gozluk.e, cer = g.sekil === 'klasik' ? 'd_cerceve' : 'goz';
  const L = [['govde', 'govde'], ['el_0', 'govde'], ['el_1', 'govde'], ['core', 'd_astar'], ['buff', 'maske'], ['h_' + k.sekil, 'kask'], [(t ? 's2_' : 't_') + k.sekil, t ? 'kask' : 'd_lastik'], ['l_' + k.sekil, 'd_astar'], ['s_' + k.sekil, 'kayis'],
    ['gf_' + g.sekil, cer], ['gh_' + g.sekil, cer], ['gl_' + g.sekil, 'cam']];
  const tepe = { bar: [['bar_yaris', 'd_parca'], ['barm_yaris', 'd_celik']], mohawk: [['top_mohawk', 'kask']], ayi: [['ear_ayi', 'kask'], ['earin_ayi', 'kask']], tilki: [['ear_tilki', 'kask'], ['earin_tilki', 'kask']], kristal: [['top_kristal', 'kristal']], ponpon: [['ponpon', 'kask']] };
  for (const q of k.top || []) L.push(...tepe[q]);
  for (const i of [0, 1]) {
    L.push(['bt_k' + i, 'bot'], ['kt_' + s + i, 'kayak'], ['ks_' + s + i, 'd_yan'], ['ke_' + s + i, 'd_celik'],
      ['kp' + i, 'd_lastik'], ['kg' + i, 'd_bag'], ['kc' + i, 'd_lastik'], ['bs_' + b + i, 'saft'], ['bg' + i, 'sap'], ['bk' + i, 'sap'], ['bm' + i, 'd_celik']);
  }
  return L;
}

function birlestir(paket, liste) {
  const P = liste.map(([ad, yer]) => ({ p: paket.parca.get(ad), yer })).filter((q) => q.p);
  const n = P.reduce((s, q) => s + q.p.v, 0), pos = new Float32Array(n * 3), nor = new Int16Array(n * 4), uv = new Float32Array(n * 2), ji = new Uint8Array(n * 4), jw = new Uint8Array(n * 4);
  const adet = Array.from({ length: KAD }, (_, k) => P.reduce((s, q) => s + kademeler(q.p)[k].length, 0)), idx = new (n > 65535 ? Uint32Array : Uint16Array)(adet.reduce((s, x) => s + x, 0));
  const bas = adet.map((_, k) => adet.slice(0, k).reduce((s, x) => s + x, 0)), w = [...bas];
  let o = 0;
  for (const { p, yer } of P) {
    const [bx, by, bw, bh] = BOLGE[yer], duz = yer.startsWith('d_'), don = yer === 'saft'; // baton deseni dokuda yatık durur
    for (let i = 0; i < p.v; i++) {
      const j = o + i;
      for (let k = 0; k < 3; k++) { pos[j * 3 + k] = p.a[k] + p.pos[i * 3 + k] / 65535 * p.b[k]; nor[j * 4 + k] = p.nor[i * 3 + k]; }
      let u = 0.5, v = 0.5;
      if (!duz) { u = p.c[0] + p.uv[i * 2] / 65535 * p.d[0]; v = p.c[1] + p.uv[i * 2 + 1] / 65535 * p.d[1]; if (don) [u, v] = [v, u]; }
      uv[j * 2] = (bx + PAY + u * (bw - 2 * PAY)) / EN; uv[j * 2 + 1] = (by + PAY + v * (bh - 2 * PAY)) / BOY;
      if (p.kemik >= 0) { ji[j * 4] = p.kemik; jw[j * 4] = 255; } else for (let k = 0; k < 4; k++) { ji[j * 4 + k] = p.ji[i * 4 + k]; jw[j * 4 + k] = p.jw[i * 4 + k]; }
    }
    for (let k = 0; k < KAD; k++) { const L = p.kademe[k]; for (let i = 0; i < L.length; i++) idx[w[k]++] = L[i] + o; }
    o += p.v;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(ji, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(jw, 4, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, adet[0]);
  g.userData.lod = bas.map((b, k) => [b, adet[k]]);
  return g;
}

// ---------------- doku birleştirici ----------------
// Desen sayfası: R ikinci rengin, G üçüncü rengin payı, kalanı birinci renk; B parlaklık. Renkler sRGB'de karışır.
const VS = 'varying vec2 v; uniform vec2 pay; void main(){ v = (uv - pay) / (1.0 - 2.0 * pay); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const ORTAK = `precision highp float; varying vec2 v; uniform sampler2D m, n, r, z; uniform vec3 a, b, c; uniform float isik;
  vec3 lin(vec3 x){ return mix(x / 12.92, pow((x + 0.055) / 1.055, vec3(2.4)), step(0.04045, x)); }
  vec3 mix3(vec3 k, vec3 a, vec3 b, vec3 c){ return min((a * max(0.0, 1.0 - k.r - k.g) + b * k.r + c * k.g) * k.b * 2.0, vec3(1.0)); }\n`;
// renk dokusu: rgb renk, a ışıma payı
const RENK = {
  desen: 'void main(){ vec3 k = texture2D(m, v).rgb; gl_FragColor = vec4(lin(mix3(k, a, b, c)), k.g * isik); }',
  kask: 'void main(){ vec3 k = texture2D(m, v).rgb; float p = texture2D(r, v).b; gl_FragColor = vec4(mix(lin(mix3(k, a, b, c)), lin(vec3(0.150, 0.155, 0.170) * k.b * 2.0), p), k.g * isik); }', // p: kulaklık ve iç kumaş, kask rengine boyanmaz
  yatik: 'void main(){ vec3 k = texture2D(m, v.yx).rgb; gl_FragColor = vec4(lin(mix3(k, a, b, c)), 0.0); }',
  duz: 'void main(){ gl_FragColor = vec4(lin(a), 0.0); }',
  kristal: 'void main(){ vec3 k = mix(b * vec3(0.16, 0.32, 0.62), mix(b, vec3(1.0), 0.30), v.x) * (0.62 + 0.55 * (1.0 - v.y)); gl_FragColor = vec4(lin(min(k, vec3(1.0))), (0.10 + 0.55 * pow(max(0.0, 1.0 - v.x), 1.5)) * 0.8); }',
  cam: 'void main(){ float t = abs(v.x - 0.5) * 2.0; vec3 k = t < 0.46 ? mix(a, b, t / 0.46) : mix(b, c, (t - 0.46) / 0.54); k *= 0.30 + 1.05 * texture2D(m, v).r; k = mix(k * 0.80, k * 0.92 + 0.08, 1.0 - v.y); gl_FragColor = vec4(lin(k), 0.0); }',
  govde: `uniform sampler2D m1, m2, m3; uniform vec3 a1, b1, c1, a2, b2, c2, a3, b3, c3; uniform vec3 isiklar;
    void main(){ vec3 w = texture2D(z, v).rgb; w /= max(0.001, w.r + w.g + w.b); vec3 k1 = texture2D(m1, v).rgb, k2 = texture2D(m2, v).rgb, k3 = texture2D(m3, v).rgb;
      vec3 t = w.r * mix3(k1, a1, b1, c1) + w.g * mix3(k2, a2, b2, c2) + w.b * mix3(k3, a3, b3, c3);
      gl_FragColor = vec4(lin(min(t * texture2D(n, v).r * 2.0, vec3(1.0))), dot(w * vec3(k1.g, k2.g, k3.g), isiklar)); }`,
};
// yüzey dokusu: rg kabartma, b pürüz, a metal. cila: vernikli yerlerde (r.r) pürüz bu değere iner
const YUZEY = {
  duz: 'uniform float puruz, metal; void main(){ gl_FragColor = vec4(0.5, 0.5, puruz, metal); }',
  kabart: 'uniform float puruz, metal, guc; void main(){ gl_FragColor = vec4(0.5 + (texture2D(n, v).xy - 0.5) * guc, puruz, metal); }',
  kask: 'uniform float metal, guc, cila, cilaVar; void main(){ vec3 q = texture2D(r, v).rgb; gl_FragColor = vec4(0.5 + (texture2D(n, v).xy - 0.5) * guc, mix(q.g, cila, q.r * cilaVar), metal * q.r); }',
  govde: 'void main(){ gl_FragColor = vec4(texture2D(n, v).xy, texture2D(r, v).g, 0.0); }',
};
const V3 = (h) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const parlak = (h) => { const v = V3(h); return v.x * 0.3 + v.y * 0.59 + v.z * 0.11; };

class Birlestirici {
  constructor(renderer) {
    this.R = renderer; this.mat = {}; this.geo = new Map();
    this.kam = new THREE.OrthographicCamera(0, EN, BOY, 0, -1, 1); this.kam.position.z = 0;
    this.bos = new THREE.DataTexture(new Uint8Array([0, 0, 128, 255]), 1, 1); this.bos.needsUpdate = true;
    this.lekeGeo = new THREE.PlaneGeometry(1, 1);
  }
  malzeme(tur, ad, u) {
    const k = tur + ad, U = {}; for (const q in u) U[q] = { value: u[q] };
    const kod = (tur === 'r' ? RENK : YUZEY)[ad];
    return new THREE.ShaderMaterial({ name: 'takim-' + k, uniforms: U, vertexShader: VS, fragmentShader: ORTAK + kod, depthTest: false, depthWrite: false, toneMapped: false });
  }
  dortgen(yer) {
    if (!this.geo.has(yer)) { const [x, y, w, h] = BOLGE[yer], g = new THREE.PlaneGeometry(w, h); g.translate(x + w / 2, y + h / 2, 0); this.geo.set(yer, g); }
    return this.geo.get(yer);
  }
  hedef(k, srgb) {
    const t = new THREE.WebGLRenderTarget(Math.round(EN * k), Math.round(BOY * k), { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace });
    t.texture.anisotropy = Math.min(4, this.R.capabilities.getMaxAnisotropy());
    return t;
  }
  // liste: [yer, tür, ad, değerler] ya da hazır ağ. temiz değilse dokunun kalanı olduğu gibi durur
  ciz(hedef, liste, temiz) {
    const S = new THREE.Scene(), R = this.R, once = R.getRenderTarget(), gol = R.shadowMap.autoUpdate, ac = R.autoClear, mats = [];
    liste.forEach((q, i) => {
      let o = q;
      if (Array.isArray(q)) { const [yer, tur, ad, u] = q, [, , w, h] = BOLGE[yer]; o = new THREE.Mesh(this.dortgen(yer), this.malzeme(tur, ad, { pay: new THREE.Vector2(PAY / w, PAY / h), ...u })); }
      o.frustumCulled = false; o.renderOrder = i; mats.push(o.material); S.add(o);
    });
    R.shadowMap.autoUpdate = false; R.autoClear = temiz;
    R.setRenderTarget(hedef); R.render(S, this.kam); R.setRenderTarget(once);
    R.shadowMap.autoUpdate = gol; R.autoClear = ac;
    for (const m of mats) m.dispose();
  }
}

// ---------------- varlık ----------------
export class Takim {
  constructor(renderer, paket, az) {
    Object.assign(this, { renderer, az, iskelet: paket.iskelet, parca: paket.parca, sayfalar: new Map(), bekleyen: 0, indi: new Set(), yakin: null });
    this.B = new Birlestirici(renderer);
  }
  // desen sayfası; tam: 2048'lik hâli (kendi kayakçın ve mağaza), yoksa yarım boy
  sayfa(ad, tam) {
    const k = (tam ? 't/' : 't1/') + ad;
    if (!this.sayfalar.has(k)) {
      const o = { t: null }; this.bekleyen++;
      o.p = new Promise((res) => new THREE.TextureLoader().load(yol(k + '.webp'), (t) => { t.flipY = false; t.wrapS = THREE.RepeatWrapping; o.t = t; res(); }, undefined, () => { this.sayfalar.delete(k); o.t = this.B.bos; res(); })).then(() => { this.bekleyen--; });
      this.sayfalar.set(k, o);
    }
    return this.sayfalar.get(k);
  }
  // Pist kurulurken yarışta gerekecek desen dosyaları tarayıcı önbelleğine iner; yarış açılırken beklenmez.
  // benim: kendi görünümün, bot: botların görünümleri (onlar yarım boy sayfa kullanır)
  onIndir(benim, bot) {
    const L = new Set(), ekle = (kl, g) => {
      const G = gorunum(g), k = G.kask.e;
      for (const ad of ['g_bolge', 'g_golge', 'g_n', 'tn', 'tr', 'bn', 'cl', ...['mont', 'pantolon', 'eldiven'].map((y) => 'g_' + G[y].e.m), 'hm_' + k.m, 'hn_' + k.sekil, 'hr_' + k.sekil, 'tm_' + G.bot.e.m, 'bm_' + G.maske.e.m, 'km_' + G.kayak.e.m, 'sm_' + G.gozluk.e.k, 'pm_' + G.baton.e.m, 'pg', 'pn', ...(G.gozluk.e.sekil === 'klasik' ? [] : ['gm_', 'gn_', 'gr_'].map((q) => q + G.gozluk.e.sekil))]) L.add(kl + ad);
    };
    ekle(this.az ? 't1/' : 't/', benim); for (const g of bot) ekle('t1/', g);
    for (const k of L) if (!this.indi.has(k)) { this.indi.add(k); fetch(yol(k + '.webp')).then((r) => r.blob()).catch(() => this.indi.delete(k)); }
  }
  // birleştirmesi biten sayfa ekran kartında yer tutmasın; mağazada yalnız son kullanılanlar durur (renk kaydırırken yeniden yüklenmesin)
  // flush şart: çizim komutları gönderilmeden silinince bazı ekran kartlarında ardından kurulan ortam ışığı siyah kalıyordu
  sicakTut(L) {
    const S = new Set(L), gl = this.renderer.getContext(); gl.flush();
    for (const o of this.sayfalar.values()) if (o.t && o.t !== this.B.bos && !S.has(o)) o.t.dispose();
    gl.flush();
  }
  // mağaza kapanınca sayfalar bellekte durmasın (dosyalar tarayıcı önbelleğinde kalır)
  bosalt() { this.sicakTut([]); for (const [k, o] of this.sayfalar) if (o.t && o.t !== this.B.bos) this.sayfalar.delete(k); }
  async yakinYukle() {
    if (this.yakin || this.az) return !!this.yakin;
    this.yakinSoz ||= paketOku('kayakci_yakin.bin').then((p) => { this.yakin = p; return true; }).catch(() => { this.yakinSoz = null; return false; });
    return this.yakinSoz;
  }
}
export async function loadTakim(renderer, az) { return new Takim(renderer, await paketOku('kayakci.bin'), az); }

// ---------------- tüy ----------------
// Kabuk kabuk: aynı yüzey katman katman büyür, her katmanda yalnız tellerin kesiti kalır. Mağazada ve kendi kayakçında.
// doku verilirse teller gerçek kürk fotoğrafından gelir: renk birleşik dokudan, tel boyu yüzey dokusunun pürüz kanalından (hr_pelus G)
function kurk(geo, { boy, sik = 0, kayis = 0, kat, kalin = 0, doku = null }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { boy: { value: boy }, sik: { value: sik }, kay: { value: kayis }, kat: { value: kat }, kalin: { value: kalin }, kR: { value: doku && doku[0] }, kY: { value: doku && doku[1] } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float boy, kay, kat; varying vec3 vB, vY; varying float vH; varying vec2 vK;').replace('#include <begin_vertex>', `
      vH = (float(gl_InstanceID) + ${doku ? '1.0' : '0.5'}) / kat; vB = position; vY = normal; vK = uv; float L = boy;
      if (kay > 1.5) L *= kay > 2.5 ? 1.0 : mix(1.0, 0.10, smoothstep(0.25, 0.75, normal.z)); // kulak: içi kısa; 3: iç tüy
      else if (kay > 0.5) { // gözlük kayışının altında ve alında yatık
        float az = abs(atan(position.x, position.z)), yc = 0.004 + 0.012 * smoothstep(1.222, 3.1416, az);
        L *= mix(1.0, max(smoothstep(0.0205, 0.030, abs(position.y - yc)), 0.02), smoothstep(0.78, 0.95, az)) * mix(smoothstep(0.052, 0.080, position.y), 1.0, smoothstep(0.70, 0.95, az));
      }
      vec3 transformed = position + normalize(normal) * L * vH + (kay > 1.5 ? vec3(0.0, 0.40, 0.0) : vec3(0.0, -0.42, -0.10)) * L * vH * vH;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float sik, kalin; uniform sampler2D kR, kY; varying vec3 vB, vY; varying float vH; varying vec2 vK;
      vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }`)
      .replace('#include <map_fragment>', doku ? `
      float tel = (texture2D(kY, vK).b - 0.55) / 0.45, ex = tel - (0.30 + 0.66 * pow(vH, 0.75)), al = smoothstep(-0.05, 0.07, ex);
      if (al < 0.10 + 0.80 * h3(floor(gl_FragCoord.xy)).x) discard;
      diffuseColor.rgb *= texture2D(kR, vK).rgb * mix(0.62, 1.22, pow(vH, 0.7));` : `
      vec3 an = abs(vY); vec2 q = an.x > an.y && an.x > an.z ? vB.zy : an.y > an.z ? vB.xz : vB.xy;
      float tut = 0.5 + 0.5 * sin(q.x * 210.0 + sin(q.y * 170.0) * 1.7) * sin(q.y * 190.0 + sin(q.x * 150.0) * 1.9);
      q = q * sik + vH * vH * 1.6 * vec2(sin(q.y * 260.0 + q.x * 90.0), cos(q.x * 230.0));
      vec2 hc = floor(q); vec3 r = h3(hc); vec2 f = fract(q) - 0.5 - (r.xy - 0.5) * 0.55;
      float u = 0.50 + 0.50 * r.z * (0.55 + 0.45 * tut), k = kalin * (1.0 - vH / u), w = fwidth(q.x) + fwidth(q.y);
      float al = vH > u ? 0.0 : smoothstep(k + 0.5 * w, k - 0.5 * w, length(f));
      al = mix(al, clamp(3.2 * k * k, 0.0, 1.0) * step(vH, u), smoothstep(0.7, 1.6, w));
      if (al < 0.15 + 0.6 * h3(floor(gl_FragCoord.xy)).x) discard;
      diffuseColor.rgb *= mix(0.50, 1.42, pow(vH, 0.8)) * (0.88 + 0.24 * r.x) * (0.88 + 0.16 * tut);`);
  };
  m.customProgramCacheKey = () => 'takim-kurk' + (doku ? 'F' : '');
  const o = new THREE.InstancedMesh(geo, m, kat), I = new THREE.Matrix4();
  for (let i = 0; i < kat; i++) o.setMatrixAt(i, I);
  o.frustumCulled = false; o.receiveShadow = true;
  return o;
}
// tek parçanın baş uzayındaki kopyası (tüy kabuğu için)
function basGeo(A, ad, kad = 0) {
  const p = A.parca.get(ad), g = new THREE.BufferGeometry(), S = A.iskelet, K = S.yer[S.ad.indexOf('Head')].map((x, i) => x + S.kafa[i]), pos = new Float32Array(p.v * 3);
  for (let i = 0; i < p.v * 3; i++) pos[i] = p.a[i % 3] + p.pos[i] / 65535 * p.b[i % 3] - K[i % 3];
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor.slice(), 3, true)); g.setIndex(new THREE.BufferAttribute(kademeler(p)[kad].slice(), 1));
  const uv = new Float32Array(p.v * 2), [bx, by, bw, bh] = BOLGE.kask; // birleşik dokudaki yeri
  for (let i = 0; i < p.v; i++) { uv[i * 2] = (bx + PAY + (p.c[0] + p.uv[i * 2] / 65535 * p.d[0]) * (bw - 2 * PAY)) / EN; uv[i * 2 + 1] = (by + PAY + (p.c[1] + p.uv[i * 2 + 1] / 65535 * p.d[1]) * (bh - 2 * PAY)) / BOY; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ---------------- malzeme ----------------
// tek: tek eşya gösterimi { bolge: doku, no: 0 mont, 1 pantolon, -1 diğerleri }; gövdenin kalanı çizilmez
function malzeme(renk, yuzey, magaza, tek) {
  const o = { map: renk, normalMap: yuzey, roughness: 1, metalness: 1 };
  const m = magaza ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 1, clearcoatRoughness: 0.05 }) : new THREE.MeshStandardMaterial(o);
  if (tek) m.side = THREE.DoubleSide;
  m.onBeforeCompile = (s) => {
    if (tek) {
      s.uniforms.tkZ = tek.bolge; s.uniforms.tkNo = { value: tek.no };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 tkP;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntkP = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tkZ; uniform int tkNo; varying vec3 tkP;');
    }
    s.uniforms.uFilm = uFilm; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFilm;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', (tek ? `if (tkNo >= 0) { vec3 z = texture2D(tkZ, (vMapUv * vec2(${EN}.0, ${BOY}.0) - ${PAY}.0) / ${1024 - 2 * PAY}.0).rgb; if ((tkNo == 0 ? z.r : z.g) < 0.5 || (tkNo == 0 && tkP.y < 0.96) || (tkNo == 1 && abs(tkP.x) > 0.3)) discard; } if (!gl_FrontFacing) diffuseColor.rgb *= 0.22;\n` : '') + 'vec4 tkR = texture2D(map, vMapUv), tkY = texture2D(normalMap, vNormalMapUv); diffuseColor.rgb *= tkR.rgb; { float mx = max(tkR.r, max(tkR.g, tkR.b)), dy = (mx - min(tkR.r, min(tkR.g, tkR.b))) / max(mx, 0.02); diffuseColor.rgb *= mix(1.0, mix(0.62, 0.30, dy * smoothstep(0.03, 0.25, mx)), uFilm); }')   // film pozu parlak: canlı renkler pembeye kaçmasın
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tkY.b;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = tkY.a;')
      .replace('#include <normal_fragment_maps>', 'vec3 tkN = vec3(tkY.xy * 2.0 - 1.0, 0.0); tkN.z = sqrt(max(0.0, 1.0 - dot(tkN.xy, tkN.xy))); normal = normalize(tbn * tkN);')
      // ışıyan desenler + kumaşın kenarında yumuşak gök ışığı
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += tkR.rgb * tkR.a;
        { float fr = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0); totalEmissiveRadiance += (tkR.rgb * 0.6 + 0.05) * vec3(0.62, 0.74, 0.95) * fr * fr * fr * 0.22 * smoothstep(0.45, 0.7, tkY.b); }
        totalEmissiveRadiance += (tkR.rgb + 0.004) * vec3(0.92, 0.96, 1.04) * 0.26 * uFilm * smoothstep(0.30, 0.0, max(tkR.r, max(tkR.g, tkR.b)));`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        ${magaza ? 'float tkC = (1.0 - smoothstep(0.17, 0.26, tkY.b)) * (1.0 - tkY.a); material.clearcoat *= tkC; material.roughness = mix(material.roughness, 0.42, tkC);' : ''}`);
  };
  m.customProgramCacheKey = () => 'takim' + (magaza ? 'M' : '') + (tek ? 'T' : '');
  return m;
}

// ---------------- kayakçı ----------------
// o: { ben: kendi kayakçın, magaza: yakın plan, tek: yalnız bu yuvadaki eşya }
export function createTakimSkier(A, color, look, o = {}) {
  const S = A.iskelet, group = new THREE.Group(), model = new THREE.Group(), kemik = [], B = {};
  S.ad.forEach((ad, i) => {
    const b = new THREE.Bone(), p = S.par[i], y = S.yer[i]; b.name = ad;
    b.position.set(...(p < 0 ? y : y.map((x, k) => x - S.yer[p][k]))); if (S.q[ad]) b.quaternion.fromArray(S.q[ad]);
    (p < 0 ? model : kemik[p]).add(b); kemik.push(b); B[ad] = b;
  });
  const alet = ['SkiL', 'SkiR', 'PoleL', 'PoleR'].map((ad) => { const b = new THREE.Bone(); b.name = ad; group.add(b); kemik.push(b); return b; });
  group.add(model); group.updateMatrixWorld(true);
  const iskelet = new THREE.Skeleton(kemik), tam = !!(o.ben || o.magaza);
  // İskelet verisi karenin başında, çizim başlamadan ekran kartına gider (erkenYukle, world.render çağırır); three.js'in
  // çizimin ortasındaki güncellemesi o karede bir şey yapmaz. Çizimin ortasında doku yüklemek telefonda çizimi bölebilir ya da
  // önceki karenin bitmesini bekletebilir. Doku iki tane, sırayla: yazılan doku bir önceki karede kullanılmamış olur.
  const guncelle = iskelet.update.bind(iskelet); let dokular = null, sira2 = 0, erkenAn = -1;
  iskelet.update = () => { if (erkenAn !== iskeletSaat.an) guncelle(); };
  const erkenYukle = (R) => {
    if (!body || silindi || !iskeletSaat.erken) return;
    if (!dokular) { if (!iskelet.boneTexture) iskelet.computeBoneTexture(); const a = iskelet.boneTexture; dokular = [a, new THREE.DataTexture(iskelet.boneMatrices, a.image.width, a.image.height, THREE.RGBAFormat, THREE.FloatType)]; }
    group.updateWorldMatrix(true, false); group.updateMatrixWorld(true);
    iskelet.boneTexture = dokular[sira2 ^= 1]; guncelle(); erkenAn = iskeletSaat.an; R.initTexture(iskelet.boneTexture);
  };
  // [renk dokusu, yüzey dokusu] çözünürlüğü: desen ve kıvrım gölgesi renk dokusunda, o daha yüksek
  const yuksek = !A.az && !o.dusuk && !o.orta, sinir = A.renderer.capabilities.maxTextureSize / EN;
  const [rk, yk] = (o.magaza ? (A.az ? [1, 1] : yuksek ? [2, 1.5] : [1.5, 1.5]) : o.ben ? (yuksek ? [1.5, 1] : A.az || o.dusuk ? [0.75, 0.75] : [1, 1]) : yuksek ? [0.75, 0.5] : A.az ? [0.375, 0.375] : [0.5, 0.5]).map((x) => Math.min(x, sinir));
  const bolgeU = { value: A.B.bos }, renk = A.B.hedef(rk, true), yuzey = A.B.hedef(yk, false),
    mat = malzeme(renk.texture, yuzey.texture, !!o.magaza, o.tek && { bolge: bolgeU, no: ['mont', 'pantolon'].indexOf(o.tek) });
  const rig = createRig(group, model, B, { grip: S.grip, ankleH: S.ayak }), anim = createSkierAnim();
  let body = null, tuyler = [], sira = 0, silindi = false;

  // Birleşik dokunun her bölgesi neye bağlı: anahtarı değişmeyen bölge yeniden boyanmaz, sayfası da istenmez
  const sayfaTam = o.magaza ? !A.az && !o.orta : tam && !A.az, son = new Map();
  const plan = (G, look) => {
    const st = (look && look.stickers) || {}, k = G.kask, ke = k.e, y = ke.sekil === 'bere', t = ke.sekil === 'pelus', R3 = (c) => ({ a: V3(c[0]), b: V3(c[1]), c: V3(c[2]) }), im = (q) => [q.e.id, ...q.c].join();
    const cam = CAM[G.gozluk.c[1]], z = parlak(G.gozluk.c[2]) > 0.55 ? '#14171c' : '#f2f4f7', gz = G.gozluk.e, P = [];
    // r: renk dokusu, y: yüzey dokusu; sayfalar değer adı -> dosya. Botun yüzey sayfası tr: R toka (metal), G pürüz
    const r = (yer, ad, im, u = {}, s = {}, ek) => P.push({ h: 'r', yer, ad, im, u, s, ek }), yz = (yer, ad, im, u = {}, s = {}) => P.push({ h: 'y', yer, ad, im, u, s });
    r('govde', 'govde', im(G.mont) + im(G.pantolon) + im(G.eldiven), { ...Object.fromEntries(['mont', 'pantolon', 'eldiven'].flatMap((q, i) => ['a', 'b', 'c'].map((h, j) => [h + (i + 1), V3(G[q].c[j])]))), isiklar: new THREE.Vector3(G.mont.e.isik || 0, G.pantolon.e.isik || 0, G.eldiven.e.isik || 0) },
      { z: 'g_bolge', n: 'g_golge', m1: 'g_' + G.mont.e.m, m2: 'g_' + G.pantolon.e.m, m3: 'g_' + G.eldiven.e.m });
    r('kask', 'kask', im(k) + st.helmet, { ...R3(k.c), isik: ke.isik || 0 }, { m: 'hm_' + ke.m, r: 'hr_' + ke.sekil }, () => cikartmalar(A, G, 'kask', st.helmet));
    r('bot', 'desen', im(G.bot), { ...R3(G.bot.c), isik: G.bot.e.isik || 0 }, { m: 'tm_' + G.bot.e.m });
    r('maske', 'desen', im(G.maske), { ...R3(G.maske.c), isik: 0 }, { m: 'bm_' + G.maske.e.m });
    // gözlüğün çerçevesi: 1. renk çerçeve ya da deri, 2. koyu sünger ya da metal halka, 3. koyu iç kumaş. Metal gözlükte halka ana renge, deri kayış rengine boyanır
    if (gz.sekil !== 'klasik') { const deri = gz.metal ? G.gozluk.c[2] : G.gozluk.c[0], halka = gz.sekil === 'retro' ? (gz.metal ? G.gozluk.c[0] : '#8d939c') : '#1b1d22'; r('goz', 'desen', gz.sekil + deri + halka, { ...R3([deri, halka, '#1b1d22']), isik: 0 }, { m: 'gm_' + gz.sekil }); }
    r('sap', 'desen', G.baton.c[2], { ...R3([G.baton.c[2], '#1a1c21', '#15171c']), isik: 0 }, { m: 'pg' });
    r('kristal', 'kristal', k.c[1], { b: V3(k.c[1]) }); r('cam', 'cam', G.gozluk.c[1], { a: V3(cam[1]), b: V3(cam[2]), c: V3(cam[3]) }, { m: 'cl' });
    r('kayak', 'desen', im(G.kayak) + st.skis, { ...R3(G.kayak.c), isik: G.kayak.e.isik || 0 }, { m: 'km_' + G.kayak.e.m }, () => cikartmalar(A, G, 'kayak', st.skis));
    r('kayis', 'desen', G.gozluk.e.k + G.gozluk.c[2], { ...R3([G.gozluk.c[2], z, z]), isik: 0 }, { m: 'sm_' + G.gozluk.e.k });
    r('saft', 'yatik', im(G.baton), R3(G.baton.c), { m: 'pm_' + G.baton.e.m });
    const D = { lastik: '#07080a', astar: '#050506', bant: '#15171c', celik: '#c8ced6', cerceve: G.gozluk.c[0], parca: k.c[1], kopuk: k.c[1], tuy: k.c[0], ic: t ? k.c[0] : k.c[1], toka: G.bot.c[2], yan: G.kayak.c[1], bag: G.kayak.c[2] };
    for (const q in D) { r('d_' + q, 'duz', D[q], { a: V3(D[q]) }); yz('d_' + q, 'duz', 1, { puruz: DUZ[q][0], metal: DUZ[q][1] }); }
    yz('govde', 'govde', 1, {}, { n: 'g_n', r: 'g_golge' }); yz('kask', 'kask', ke.id, { guc: t ? 1.2 : 1, metal: ke.metal || 0, cila: ke.mat ? 0.45 : 0.16, cilaVar: y || t ? 0 : 1 }, { n: 'hn_' + ke.sekil, r: 'hr_' + ke.sekil });
    yz('bot', 'kask', 1, { guc: 1, metal: 0.85, cila: 0.3, cilaVar: 1 }, { n: 'tn', r: 'tr' }); yz('maske', 'kabart', 1, { puruz: 0.93, metal: 0, guc: 1 }, { n: 'bn' }); yz('sap', 'kabart', 1, { puruz: 0.62, metal: 0, guc: 1 }, { n: 'pn' });
    if (gz.sekil !== 'klasik') yz('goz', 'kask', gz.sekil, { guc: 1, metal: gz.sekil === 'retro' ? 1 : 0, cila: gz.sekil === 'retro' ? 0.3 : 0.34, cilaVar: 1 }, { n: 'gn_' + gz.sekil, r: 'gr_' + gz.sekil });
    for (const [q, p, m] of [['kristal', 0.08, 0], ['cam', 0.08, 0.85], ['kayak', 0.15, 0], ['kayis', 0.8, 0], ['saft', 0.22, 0.35]]) yz(q, 'duz', 1, { puruz: p, metal: m });
    return P.filter((q) => son.get(q.h + q.yer) !== q.im);
  };
  const boya = (P, s) => {
    for (const [h, hedef] of [['r', renk], ['y', yuzey]]) {
      const L = P.filter((q) => q.h === h); if (!L.length) continue;
      A.B.ciz(hedef, L.flatMap((q) => [[q.yer, h, q.ad, { ...q.u, ...Object.fromEntries(Object.entries(q.s).map(([k, ad]) => [k, s[ad].t])) }], ...(q.ek ? q.ek() : [])]), !son.size || h === 'y' && !son.has('y_'));
      if (h === 'y') son.set('y_', 1);
      for (const q of L) son.set(q.h + q.yer, q.im);
    }
    A.sicakTut(o.magaza ? Object.values(s) : []);
  };
  // ağ ve tüy
  let agKod = '';
  const giydir = (G) => {
    const P = o.magaza && A.yakin ? A.yakin : A, eski = body, liste = o.tek ? parcalar(G).filter(([ad]) => TEK[o.tek].test(ad)) : parcalar(G), kod = (P === A) + liste.join();
    if (kod === agKod) { for (const t of tuyler) if (t.userData.renk >= 0) t.material.color.set(G.kask.c[t.userData.renk]); return; } // yalnız renk değişti
    agKod = kod;
    const geo = birlestir(P, liste);
    body = new THREE.SkinnedMesh(geo, mat); body.name = 'Kayakci'; body.castShadow = body.receiveShadow = true;
    body.bind(iskelet, new THREE.Matrix4());
    // ekranda da gölge alanında da olmayan kayakçı çizilmez: her duruşu ve taklayı içine alan küre
    body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.9); body.frustumCulled = true;
    useLod(body, geo.userData.lod, tam ? [18, 36, 60, 90] : [11, 18, 30, 44], o.magaza ? 0 : tam ? 3 : 4);
    if (eski) { body.customDepthMaterial = eski.customDepthMaterial; body.layers.mask = eski.layers.mask; group.remove(eski); eski.geometry.dispose(); }
    group.add(body);
    for (const t of tuyler) { t.removeFromParent(); t.geometry.dispose(); t.material.dispose(); }
    tuyler = [];
    if (!tam || A.az && !o.magaza || o.dusuk || o.tek && o.tek !== 'kask') return;
    const top = G.kask.e.top || [], ek = (geo, p, renk) => { const t = kurk(geo, { ...p, kat: Math.round(p.kat * (o.magaza ? 1 : 0.5)) }); t.position.set(...S.kafa); t.userData.renk = renk; if (renk >= 0) t.material.color.set(G.kask.c[renk]); B.Head.add(t); tuyler.push(t); };
    if (G.kask.e.sekil === 'pelus') {
      const doku = [renk.texture, yuzey.texture]; // renk birleşik dokuda hazır, ayrıca boyanmaz
      ek(basGeo(P, 'h_pelus', o.magaza ? 0 : 1), { boy: 0.016, kayis: 1, kat: 20, doku }, -1);
      for (const k of ['ayi', 'tilki']) if (top.includes(k)) ek(basGeo(P, 'ear_' + k), { boy: 0.010, kat: 14, kayis: 2, doku }, -1);
      if (top.includes('tilki')) ek(basGeo(P, 'earin_tilki'), { boy: 0.007, kat: 10, kayis: 3, doku }, -1);
    }
  };
  // yeni görünüm: sayfalar inince ağ ve doku birlikte değişir (arada yarım görünüm olmaz)
  // ara: verilirse (menü sahnesi poster arkasında hazırlanırken) 2048'lik desen sayfaları ekran kartına tek tek,
  // aralarında nefes payıyla yüklenir; hepsi tek karede yüklenince ekran bir süre donuyordu
  const giy = (look, color, ara) => {
    const no = ++sira, G = gorunum(look && look.g, color), P = plan(G, look), s = {};
    for (const q of P) for (const k in q.s) s[q.s[k]] ||= A.sayfa(q.s[k], sayfaTam);
    if (o.tek) s.g_bolge ||= A.sayfa('g_bolge', sayfaTam);
    const uygula = () => { if (no !== sira || silindi) return; if (o.tek) bolgeU.value = s.g_bolge.t; boya(P, s); giydir(G); };
    const eksik = Object.values(s).filter((q) => !q.t);
    if (ara) return Promise.all(eksik.map((q) => q.p)).then(async () => {
      const R = A.renderer;
      for (const q of Object.values(s)) { if (no !== sira || silindi) return; if (q.t && q.t !== A.B.bos && !R.properties.get(q.t).__webglTexture) { R.initTexture(q.t); await ara(); } }
      if (no !== sira || silindi) return;
      if (o.tek) bolgeU.value = s.g_bolge.t; boya(P, s); await ara();
      if (no === sira && !silindi) giydir(G);
    });
    if (!eksik.length) { uygula(); return Promise.resolve(); }
    return Promise.all(eksik.map((q) => q.p)).then(uygula);
  };
  const hazir = giy(look, color, o.ara);

  const V1 = new THREE.Vector3(), VD = new THREE.Vector3(0, -1, 0);
  function place(P) {
    for (let i = 0; i < 2; i++) {
      alet[i].position.copy(rig.ski[i].p); alet[i].quaternion.copy(rig.ski[i].q);
      const h = rig.grip[i], pole = alet[2 + i], k = P0.pole + i * 3;
      V1.set((i ? -1 : 1) * P[k], P[k + 1], P[k + 2]).normalize();
      // uç karın altına inmesin: baton kara değince geriye yatar
      const minY = -(h.y - 0.02) / POLE_LEN;
      if (rig.ground && V1.y < minY) {
        const hr = Math.hypot(V1.x, V1.z) || 1e-4, y = Math.max(-1, Math.min(1, minY)), s = Math.sqrt(1 - y * y) / hr;
        V1.set(V1.x * s, y, V1.z * s);
      }
      pole.position.copy(h); pole.quaternion.setFromUnitVectors(VD, V1);
    }
  }
  return {
    group, mats: [mat], anim, rig, giy, hazir, kemik: B, erkenYukle,
    hayalet(h) { for (const t of tuyler) t.visible = !h; }, // saydamken tüy katmanları üst üste binip opak görünmesin
    update(s, dt, time, gy = 0, airH = 0) {
      const P = anim.step(s, dt, time, gy, airH);
      rig.solve(P, airH < 0.12, anim.hold, dt);
      place(P);
    },
    dispose() { silindi = true; renk.dispose(); yuzey.dispose(); if (dokular) for (const d of dokular) d.dispose(); iskelet.dispose(); mat.dispose(); for (const t of tuyler) { t.geometry.dispose(); t.material.dispose(); } },
  };
}

// ---------------- tek eşya ----------------
// Sandıktan çıkan eşya kayakçısız, havada döner: ortası [0,0,0], en büyük ölçüsü ~1
const TEK = { kask: /^(h|t|s2|l|bar|barm|top|c|ear|earin)_|^ponpon$/, gozluk: /^(gf|gh|gl|s)_/, maske: /^buff$/, mont: /^govde$/, pantolon: /^govde$/, eldiven: /^el_0$/, bot: /^bt_/, kayak: /^(k[tse]_|k[pgc]\d)/, baton: /^(bs_|b[gkm]\d)/ };
const ORTA = { kask: [[0, 1.835, 0.02], 0.36], gozluk: [[0, 1.79, 0.02], 0.3], maske: [[0, 1.63, 0.05], 0.32], mont: [[0, 1.28, 0.02], 0.86], pantolon: [[0, 0.62, 0], 0.86], eldiven: [[0.364, 1.009, 0.04], 0.27], bot: [[0, 0.17, 0.04], 0.5], kayak: [[0, 0, 0], 1.7], baton: [[0, 0, 0], 1] };
export function createEsya(A, y, id, renkler) {
  const sk = createTakimSkier(A, null, { g: { [y]: { id, c: renkler } } }, { magaza: true, tek: y }), g = new THREE.Group(), [o, b] = ORTA[y], q = (x, yy, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, yy, z, 'ZYX'));
  sk.group.traverse((n) => { // kayaklar yan yana, batonlar çarpı durur
    const i = ['SkiL', 'SkiR', 'PoleL', 'PoleR'].indexOf(n.name), s = i % 2 ? -1 : 1; if (i < 0) return;
    if (i < 2) { n.quaternion.copy(q(-Math.PI / 2, Math.PI, s * 0.045)); n.position.set(s * 0.115, -0.04, 0); } else { n.quaternion.copy(q(0, 0, s * 0.62)); n.position.set(-s * 0.32, 0.45, s * 0.03); }
  });
  sk.group.position.set(-o[0], -o[1], -o[2]); g.add(sk.group); g.scale.setScalar(1 / b);
  return { group: g, hazir: sk.hazir, dispose: sk.dispose };
}

// ---------------- çıkartmalar ----------------
// Emoji çıkartmalar kaskın yanlarına ve arkasına, kayağın üstüne basılır: yüzeydeki noktanın dokudaki karşılığı bulunur
const EMOJI = new Map();
function emojiDoku(e) {
  if (!EMOJI.has(e)) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '100px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.fillStyle = '#fff'; x.fillText(e, 64, 70);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; EMOJI.set(e, t);
  }
  return EMOJI.get(e);
}
const KASKTA = [[0.12, 0.078, -0.03], [-0.12, 0.078, -0.03], [0, 0.085, -0.15]], KAYAKTA = [[0, 0.02, 0.5], [0, 0.02, -0.42], [0, 0.02, 0.33]];
function cikartmalar(A, G, yer, l) {
  const E = (Array.isArray(l) ? l : []).filter((e) => typeof e === 'string' && e.length < 9).slice(0, 3), out = [], S = A.iskelet, K = S.yer[S.ad.indexOf('Head')].map((x, i) => x + S.kafa[i]);
  const bas = (parca, yer, hedef, boy, ust, e) => {
    const p = A.parca.get(parca), I = p.kademe[0], at = (i, k) => p.a[k] + p.pos[i * 3 + k] / 65535 * p.b[k], uv = (i, k) => p.c[k] + p.uv[i * 2 + k] / 65535 * p.d[k];
    let en = Infinity, t0 = 0;
    for (let t = 0; t < I.length; t += 3) { let d = 0; for (let k = 0; k < 3; k++) { const m = (at(I[t], k) + at(I[t + 1], k) + at(I[t + 2], k)) / 3 - hedef[k]; d += m * m; } if (d < en) { en = d; t0 = t; } }
    const [i, j, l] = [I[t0], I[t0 + 1], I[t0 + 2]], V = (q) => new THREE.Vector3(at(q, 0), at(q, 1), at(q, 2)), o = V(i), e1 = V(j).sub(o), e2 = V(l).sub(o), n = e1.clone().cross(e2).normalize();
    const du1 = uv(j, 0) - uv(i, 0), dv1 = uv(j, 1) - uv(i, 1), du2 = uv(l, 0) - uv(i, 0), dv2 = uv(l, 1) - uv(i, 1);
    const U = ust.clone().addScaledVector(n, -ust.dot(n)).normalize(), Sag = U.clone().cross(n), d11 = e1.dot(e1), d12 = e1.dot(e2), d22 = e2.dot(e2), det = d11 * d22 - d12 * d12;
    const duv = (w) => { const a = w.dot(e1), b = w.dot(e2), x = (a * d22 - b * d12) / det, y = (b * d11 - a * d12) / det; return [x * du1 + y * du2, x * dv1 + y * dv2]; };
    const [sx, sy] = duv(Sag), [ux, uy] = duv(U), [bx, by, bw, bh] = BOLGE[yer], cu = (uv(i, 0) + uv(j, 0) + uv(l, 0)) / 3, cv = (uv(i, 1) + uv(j, 1) + uv(l, 1)) / 3;
    for (const kay of yer === 'kask' ? [0, 1, -1] : [0]) { // doku dikişi kaskın arkasında: taşan kısım öbür uca da basılır
      const g = A.B.lekeGeo.clone(), P = g.attributes.position;
      for (let q = 0; q < 4; q++) { const x = P.getX(q) * boy, y = P.getY(q) * boy; P.setXYZ(q, bx + PAY + (cu + kay + sx * x + ux * y) * (bw - 2 * PAY), by + PAY + (cv + sy * x + uy * y) * (bh - 2 * PAY), 0); }
      out.push(new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'takim-cikartma', uniforms: { m: { value: emojiDoku(e) }, yer: { value: new THREE.Vector4(bx, by, bx + bw, by + bh) } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
        blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        vertexShader: 'varying vec2 v; varying vec2 p; void main(){ v = uv; p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D m; uniform vec4 yer; varying vec2 v; varying vec2 p; void main(){ if (any(lessThan(p, yer.xy)) || any(greaterThan(p, yer.zw))) discard; gl_FragColor = texture2D(m, v); }' })));
    }
  };
  if (yer === 'kask') E.forEach((e, i) => bas('h_' + G.kask.e.sekil, 'kask', KASKTA[i].map((x, k) => x + K[k]), 0.055, new THREE.Vector3(0, 1, 0), e));
  else E.forEach((e, i) => bas('kt_' + G.kayak.e.sekil + '0', 'kayak', KAYAKTA[i], 0.062, new THREE.Vector3(0, 0, 1), e));
  return out;
}
