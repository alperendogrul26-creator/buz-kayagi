// Ana menüde kayarak duran kayakçının kameraya savurduğu kar bulutu. Bulut önceden parçacık hesabıyla üretilir (tools/menu/kar_bulut.py),
// burada tek bir tam ekran üçgenle, hesabın yapıldığı kameradan geri yansıtılır: telefon tanecik hesabı yapmaz, çizim çağrısı birdir.
// Görsel (assets/kar_bulut.webp, gri): 8 sütunlu 256'lık kareler; 6 sıra yoğunluk, 6 sıra ışık, son sıra cam lekesi (2 kare) ve doku (1 kare).
import * as THREE from 'three';

const KARE = 48, GEN = 1.25, SIK = 1.4; // üretim betiğiyle aynı: karelerin gördüğü açı ve ortaya sıkıştırma
const kareNo = (f) => (f < 0.06 + 32 / 30 ? (f - 0.06) * 30 : 32 + (f - 0.06 - 32 / 30) * 13); // ilk saniye 30, sonrası 13 kare
const sin = (v) => Math.min(1, Math.max(0, v)), yum = (a, b, v) => { const t = sin((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const KAR_SURE = 2.8; // frenin başından cam temizlenene kadar (sn)

export class KarBulut {
  constructor(resim) {
    const t = this.tex = new THREE.Texture(resim); t.format = THREE.RedFormat; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = false; t.unpackAlignment = 1; t.needsUpdate = true;
    const v3 = () => ({ value: new THREE.Vector3() });
    this.uni = { uMap: { value: t }, uK: { value: new THREE.Vector4() }, uC: { value: new THREE.Vector4() }, uM: { value: new THREE.Vector4() }, uO: { value: new THREE.Vector4() }, uS: { value: new THREE.Vector3(1, 0, 0) }, uF: v3(), uR: v3(), uU: v3(), uIsik: { value: new THREE.Color() }, uGolge: { value: new THREE.Color() } };
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.uni, transparent: true, depthWrite: false, depthTest: false,
      vertexShader: `uniform vec3 uF, uR, uU; varying vec3 vI; varying vec2 vE;
        void main(){ vec4 g = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0); vec3 d = mat3(transpose(viewMatrix)) * (g.xyz / g.w);
          vI = vec3(dot(d, uR), dot(d, uU), dot(d, uF)); vE = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      // uK: iki kare ve aradaki oran, bulutun yoğunluk çarpanı; uC: cam lekesi eşiği, ortadan temizlenme, yayılma ölçeği, ayna; uM: kayakçının ekrandaki yeri, en/boy, dik mi; uO, uS.x: kaynak (kayaklar) oyunda ve hesapta nerede görünüyor, uS.y: kamera karın içinde, uS.z: bulutun eteği yerden kameraya doğru yuvarlanır
      fragmentShader: `uniform sampler2D uMap; uniform vec4 uK, uC, uM, uO; uniform vec3 uS, uIsik, uGolge; varying vec3 vI; varying vec2 vE;
        const vec2 H = vec2(1.0 / 8.0, 1.0 / 13.0);
        float al(float n, vec2 u, float s){ return texture2D(uMap, (vec2(mod(n, 8.0), floor(n / 8.0) + s) + clamp(u, 0.004, 0.996)) * H).r; }
        float doku(vec2 p){ return texture2D(uMap, (vec2(2.0, 12.0) + clamp(fract(p), 0.004, 0.996)) * H).r; }
        float cam(vec2 g){ return texture2D(uMap, (clamp(g, 0.003, 0.997) * vec2(2.0, 1.0) * vec2(1.0, 0.99) + vec2(0.0, 12.005)) * H).r; }
        void main(){
          vec2 s = vI.xy / max(vI.z, 0.05) / ${GEN.toFixed(2)}; s = uO.zw + (s - uO.xy) * uS.x; vec2 q = s; s.y += uS.z * smoothstep(0.25, -0.65, s.y - uO.w); s.x *= uC.w; s = clamp(s, -1.0, 1.0);
          vec2 u = 0.5 + 0.5 * vec2(1.0, -1.0) * s * ${(1 + SIK).toFixed(2)} / (1.0 + ${SIK.toFixed(2)} * abs(s));
          float a = mix(al(uK.x, u, 0.0), al(uK.y, u, 0.0), uK.z), l = mix(al(uK.x, u, 6.0), al(uK.y, u, 6.0), uK.z);
          // ince doku: bulut yaklaştıkça büyüyen iki kat kar tozu; yalnız yarı saydam yeri kırar
          float n = doku(q * 2.3 * uC.z + 0.13) * 0.55 + doku(q.yx * 6.1 * uC.z + 0.41) * 0.45, t = -log(1.0 - a * 0.995) * uK.w + uS.y * 2.6;
          a = 1.0 - exp(-t * (0.35 + 1.3 * n)); l = clamp(l + (n - 0.5) * 0.4 + uS.y * 0.12 + uK.x * 0.004, 0.0, 1.0);
          // cama yapışan kar: kalınlığı eşikten geçer, ince yerinden erir, önce kayakçının önü açılır
          vec2 e = (vE - uM.xy) * vec2(uM.z, 1.0), g = uM.w > 0.5 ? vec2(vE.y, vE.x) : vE; float kal = cam(g);
          float es = uC.x + uC.y * (1.0 - smoothstep(0.1, 0.75, length(e))), c = smoothstep(es, es + 0.34, kal) * 0.95;
          // ışık sol üstten: kalınlığın eğimi yüzeyi kabartır, taneli doku düz beyazı kırar
          vec2 o = uM.w > 0.5 ? vec2(0.0035, -0.007) : vec2(-0.0035, 0.007); float lc = clamp(0.52 + (kal - cam(g + o)) * 1.5 + (doku(g * vec2(7.0, 3.5)) - 0.5) * 0.45 + 0.2 * kal, 0.0, 1.0);
          float A = 1.0 - (1.0 - a) * (1.0 - c); if (A < 0.004) discard;
          float L = mix(l, lc, c / A); gl_FragColor = vec4(uGolge * (0.72 + 0.4 * L) + uIsik * (0.02 + 1.25 * L * L), A);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 50; this.mesh.name = 'karBulut'; this._a = new THREE.Vector3();
  }

  // f: frenin başından geçen süre; m: kayakçının durduğu yer, a: kameranın yönü, yK/yH: sanal kameranın ve baktığı noktanın yüksekliği
  ciz(f, m, a, yan, yK, yH, yer, oran, isik, golge, kayak, kam) {
    const M = this.mesh, U = this.uni; M.visible = f > 0.03 && f < KAR_SURE; if (!M.visible) return;
    const F = U.uF.value.set(-Math.sin(a) * 3, yH - yK, -Math.cos(a) * 3).normalize(); U.uR.value.crossVectors(F, this._a.set(0, 1, 0)).normalize(); U.uU.value.crossVectors(U.uR.value, F);
    // oyunun kamerası hesaptakinden uzakta olabilir: bulut kayakların göründüğü yere oturtulur, kameraya çarpınca fark kalmaz
    const o = U.uO.value, yakin = yum(0.5, 0.85, f), iz = (x, y, z) => { const v = this._a.set(kayak.x - x, kayak.y - y, kayak.z - z), d = v.dot(F); return [v.dot(U.uR.value) / d / GEN, v.dot(U.uU.value) / d / GEN, d]; };
    const g = iz(kam.x, kam.y, kam.z), h = iz(m.x + Math.sin(a) * 3, yK, m.z + Math.cos(a) * 3); o.set(g[0], g[1], h[0] + (g[0] - h[0]) * yakin, h[1] + (g[1] - h[1]) * yakin);
    const k = Math.min(KARE - 1.001, Math.max(0, kareNo(f))), i = Math.floor(k), tepe = Math.exp(-(((f - 0.98) / 0.17) ** 2));
    U.uS.value.set(1 + (g[2] / h[2] - 1) * (1 - yakin), tepe, 0.95 * yum(0.6, 0.92, f));
    U.uK.value.set(i, i + 1, k - i, sin(f / 0.08) * (1 + 2 * tepe) * (1 - yum(1.1, 2.1, f)));
    // cam lekesi: bulut kameraya çarparken yapışır, sonra erir
    const vur = yum(0.72, 1.0, f), er = yum(1.08, KAR_SURE, f);
    U.uC.value.set(1.02 - 0.84 * vur + 0.84 * er, 0.75 * yum(1.05, 1.7, f), 1.5 / (0.5 + 1.3 * Math.max(0, f)), yan);
    U.uM.value.set(yer[0], yer[1], oran, oran < 1 ? 1 : 0); U.uIsik.value.copy(isik); U.uGolge.value.copy(golge);
  }
}
