// Kayakların savurduğu kar: ışık alan toz öbekleri + hızla uzayan tek tek taneler, tek çizim çağrısı.
// Hareket köşe gölgelendiricisinde doğuş anından hesaplanır; işlemci yalnız yeni doğan tanecikleri yazar.
// Öbek görseli (assets/kar_tozu.webp, tools/kar_tozu.py): R sağdan, G üstten, B soldan gelen ışık, A yoğunluk.
import * as THREE from 'three';

const TOZ = 420, TANE = 700, MAX = TOZ + TANE;

// taneciğin şu anki yeri: t yaş, k ömür payı, e hava direnci, h zeminden yükseklik, p dünya konumu (gölge de aynı hesabı kullanır)
const YOL = `attribute vec4 aP, aV, aB, aG; uniform float uT; uniform vec3 uKam, uGun;`;
const HAREKET = `bool toz = aB.z > 0.0;
          float g = aB.z > 1.0 ? 9.0 : toz ? 5.5 : 12.0, e = exp(-aB.w * t), s = (1.0 - e) / aB.w; // hava direnci
          vec2 yol = aV.xz * s; float h = aG.z + aV.y * t - 0.5 * g * t * t;    // h: zeminden yükseklik
          vec3 p = vec3(aP.x + yol.x, aP.y + dot(aG.xy, yol) + h, aP.z + yol.y);
`;

export class KarPuskurtme {
  constructor(tex) {
    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.instanceCount = MAX;
    // aP: doğuş yeri + anı, aV: hız (dikeyi zemine göre) + ömür, aB: boy, tohum, yoğunluk (tane kümesinde 1 + yoğunluk, tek tanede -1), hava direnci, aG: zeminin eğimi, doğuş yüksekliği, güneş
    this.A = ['aP', 'aV', 'aB', 'aG'].map((ad) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(ad, a); return a; });
    this.sil();
    this.uni = { uT: { value: 0 }, uMap: { value: tex }, uKam: { value: new THREE.Vector3() }, uGun: { value: new THREE.Vector3(0, 1, 0) }, uIsik: { value: new THREE.Color(1, 1, 1) }, uGolge: { value: new THREE.Color(0.4, 0.55, 0.85) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uni, transparent: true, depthWrite: false,
      vertexShader: YOL + `
        varying vec2 vU; varying vec3 vL; varying vec4 vD; varying float vH;
        void main(){
          float t = uT - aP.w, k = t / max(aV.w, 0.001); vD = vec4(0.0); vU = vec2(0.0); vL = vec3(0.0); vH = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // ömrü biten çizilmez
          if (k < 0.0 || k >= 1.0) return;
          ` + HAREKET + `vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z;
          vec3 hiz = vec3(aV.x * e, dot(aG.xy, aV.xz) * e + aV.y - g * t, aV.z * e) - uKam; // kameraya göre hız: tane bu yönde uzar
          vec2 w = (viewMatrix * vec4(hiz, 0.0)).xy; float wl = length(w); vec2 a = wl > 0.3 ? w / wl : vec2(1.0, 0.0);
          float boy, en, kume = step(1.0001, aB.z);
          if (toz) { en = aB.x * (0.45 + 1.1 * sqrt(k)); boy = en * (1.0 + min(wl * 0.13, kume > 0.5 ? 1.3 : 1.6)); float r = (aB.y - 0.5) * 1.1, c = cos(r), z = sin(r); a = vec2(a.x * c - a.y * z, a.x * z + a.y * c); }
          else { en = max(aB.x * (1.0 - 0.4 * k), d * 0.0018); boy = en + min(wl * 0.009, 0.14); }
          vec2 b = vec2(-a.y, a.x), q = position.xy;
          mv.xy += a * q.x * boy + b * q.y * en;
          // güneşin görselin kendi eksenlerindeki yönü
          vec3 l = (viewMatrix * vec4(uGun, 0.0)).xyz; vL = vec3(dot(l.xy, a), dot(l.xy, b), l.z);
          float yak = smoothstep(0.7, 1.9, d);
          vD = vec4(k, toz ? (aB.z - kume) * yak * smoothstep(0.0, 0.07, t) : yak, aG.w, toz ? 1.0 + kume : 0.0);
          vH = (h + (a.y * q.x * boy + b.y * q.y * en)) * 1.0; // kesişme çizgisi görünmesin: zemine değen yer yumuşar
          if (toz) { vU = (vec2(floor(fract(aB.y * 7.31) * 4.0), kume) + 0.5 + q * vec2(0.97, -0.97)) * vec2(0.25, 0.5); } else vU = q * 2.0;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uIsik, uGolge; varying vec2 vU; varying vec3 vL; varying vec4 vD; varying float vH;
        void main(){ vec3 c; float a;
          if (vD.w > 0.5) {
            vec4 m = texture2D(uMap, vU);
            // toz yumuşakça incelir; tane kümesinde taneler birer birer söner
            float sn = vD.x * vD.x; a = vD.w > 1.5 ? smoothstep(sn * 0.8, sn * 0.8 + 0.35, m.a) : min(m.a * 1.35, 1.0) * (1.0 - sn);
            a *= vD.y * smoothstep(-0.04, 0.16, vH);
            if (a < 0.012) discard;
            float yan = vL.x > 0.0 ? m.r * vL.x : -m.b * vL.x, ust = vL.y > 0.0 ? m.g * vL.y : -(1.0 - m.g) * vL.y * 0.6;
            float on = max(vL.z, 0.0) * 0.75 + max(-vL.z, 0.0) * (1.0 - m.a) * 0.9; // güneş arkadaysa düz aydınlık, karşıdaysa ince yer parlar
            // dipteki kar üsttekinin gölgesinde kalır: beyaz karın üstünde bile hacmi seçilir
            float dip = smoothstep(-0.05, 0.55, vH + (m.g - 0.5) * 0.25);
            // uGolge zemindeki karın gölge rengi, uIsik güneşin ona kattığı: güneşte de gölgede de pistle aynı ton
            float isk = (0.22 + 0.78 * smoothstep(0.0, 0.7, yan * 1.1 + ust + on * 0.8)) * mix(0.3, 1.0, dip); // ortası koyu halka gibi durmasın
            if (vD.w > 1.5) isk = 0.7 + 0.5 * m.g * dip;
            c = uGolge * (0.84 + 0.5 * isk) + uIsik * vD.z * (0.35 + 2.0 * isk);
          } else {
            float r = length(vU); a = smoothstep(1.0, 0.45, r) * vD.y * (1.0 - vD.x * vD.x * vD.x) * smoothstep(-0.03, 0.02, vH);
            if (a < 0.02) discard;
            c = uGolge * 1.1 + uIsik * vD.z * (1.1 + 0.9 * smoothstep(-0.6, 0.6, vU.y));
          }
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.name = 'karPuskurtme'; this.mesh.renderOrder = 2;
    // savrulan karın pistteki gölgesi: beyaz karın üstünde beyaz karı seçtiren budur. Rengi zeminin kendi gölge rengi, gölgeli yerde kendiliğinden kaybolur
    const gg = new THREE.InstancedBufferGeometry(); gg.index = geo.index; for (const k in geo.attributes) gg.setAttribute(k, geo.attributes[k]);
    gg.instanceCount = TOZ;
    this.golge = new THREE.Mesh(gg, new THREE.ShaderMaterial({
      uniforms: this.uni, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: YOL + `varying vec2 vU; varying float vA;
        void main(){ float t = uT - aP.w, k = t / max(aV.w, 0.001); vU = position.xy * 2.0; vA = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          if (k < 0.0 || k >= 1.0 || aG.w < 0.05) return;
          ` + HAREKET + `h = max(h, 0.0);
          float al = min(h / max(uGun.y - dot(aG.xy, uGun.xz), 0.1), 2.2); // ışık boyunca zemine iniş
          vec2 y = normalize(aV.xz + 0.001), q = position.xy * aB.x * (0.8 + 1.3 * sqrt(k)) * 1.3;
          vec2 o = y * q.x * 1.5 + vec2(-y.y, y.x) * q.y, m = yol - uGun.xz * al + o;
          vA = min(aB.z, 1.0) * aG.w * (1.0 - k * k) * 0.42 * smoothstep(0.0, 0.06, t) * smoothstep(1.6, 0.3, h);
          gl_Position = projectionMatrix * viewMatrix * vec4(aP.x + m.x, aP.y + dot(aG.xy, m) + 0.03, aP.z + m.y, 1.0); }`,
      fragmentShader: `uniform vec3 uGolge; varying vec2 vU; varying float vA;
        void main(){ float r = 1.0 - min(dot(vU, vU), 1.0), a = r * vA; if (a < 0.004) discard; gl_FragColor = vec4(uGolge * 0.92, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.golge.frustumCulled = false; this.golge.name = 'karGolge'; this.golge.renderOrder = 1; this.mesh.add(this.golge);
    this.toz = 0; this.tane = 0;
    this._k = new THREE.Vector3(); this._ilk = true;
  }

  sil() { const v = this.A[1].array; for (let i = 3; i < v.length; i += 4) v[i] = 0; this.A[1].needsUpdate = true; this.kirli = null; }

  // yer: doğuş noktası, z0: zeminin yüksekliği, gx/gz: zeminin eğimi, h: zeminden yükseklik, vy: zemine göre dikey hız
  ekle(toz, x, z0, z, gx, gz, h, vx, vy, vz, omur, boy, yogun, direnc, gunes) {
    const i = toz ? this.toz : TOZ + this.tane, k = i * 4, [P, V, B, G] = this.A.map((a) => a.array);
    if (toz) this.toz = (this.toz + 1) % TOZ; else this.tane = (this.tane + 1) % TANE;
    P[k] = x; P[k + 1] = z0; P[k + 2] = z; P[k + 3] = this.uni.uT.value;
    V[k] = vx; V[k + 1] = vy; V[k + 2] = vz; V[k + 3] = omur;
    B[k] = boy; B[k + 1] = Math.random(); B[k + 2] = toz ? yogun : -1; B[k + 3] = Math.max(0.05, direnc);
    G[k] = gx; G[k + 1] = gz; G[k + 2] = h; G[k + 3] = gunes;
    const K = this.kirli ||= [MAX, -1, MAX, -1], o = toz ? 0 : 2;
    if (i < K[o]) K[o] = i; if (i > K[o + 1]) K[o + 1] = i;
  }

  // yalnız yeni yazılan aralık ekran kartına gider
  adim(dt, zaman, kamera, gun, isik, golge) {
    const u = this.uni; u.uT.value = zaman; u.uGun.value.copy(gun); u.uIsik.value.copy(isik); u.uGolge.value.copy(golge);
    if (dt > 0) { u.uKam.value.subVectors(kamera.position, this._k).divideScalar(dt); if (this._ilk || u.uKam.value.lengthSq() > 14400) u.uKam.value.set(0, 0, 0); this._ilk = false; }
    this._k.copy(kamera.position);
    if (!this.kirli) return;
    const K = this.kirli;
    for (const a of this.A) { for (const o of [0, 2]) if (K[o + 1] >= 0) a.addUpdateRange(K[o] * 4, (K[o + 1] - K[o] + 1) * 4); a.needsUpdate = true; }
    this.kirli = null;
  }
}
