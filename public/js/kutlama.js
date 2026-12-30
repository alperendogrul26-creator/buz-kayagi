// Yarış sonu kürsüsü: ilk üç kayakçı bitiş kapısının önünde, basamakların üstünde durur. Sonuç ekranının arkasında çizilir.
import * as THREE from 'three';
import { kursuYeri } from './vista.js';

const BOY = [1.0, 0.68, 0.44], YAN = [0, -1.75, 1.75], RENK = [0xffc400, 0xe6edf7, 0xd98a45];

export class Kursu {
  // list: [{ color, look, name }] ilk üç, dereceye göre
  // yalniz: günlük yarış; oyuncu tek başına koştuğu için basamakta sıra numarası yerine kar tanesi durur
  constructor(world, list, yalniz = false) {
    this.world = world; this.t = 0; this.n = list.length;
    const T = world.track, s = T.samples[Math.min(T.N - 2, Math.round((T.finishD + 13) / 2))];
    // kapıya doğru değil, kapı arkada kalacak biçimde: kayakçılar pistten geleni karşılar gibi aşağı bakar
    this.s = s; this.bas = Math.atan2(s.tx, s.tz);
    const at = this.at = (ileri, yan) => [s.x + s.tx * ileri + s.nx * yan, s.z + s.tz * ileri + s.nz * yan];
    const G = this.G = new THREE.Group(), y = (x, z) => T.heightAt(x, z);
    this.y0 = Math.max(...[[0, 0], [1, 0], [-1, 0], [0, 2.6], [0, -2.6]].map(([a, b]) => y(...at(a, b))));
    this.yer = list.map((k, i) => {
      const [x, z] = at(0, YAN[i]), h = BOY[i] + 1.2;
      const kutu = new THREE.Mesh(new THREE.BoxGeometry(1.7, h, 1.5), new THREE.MeshStandardMaterial({ color: 0x10264d, roughness: 0.45 })), ust = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.09, 1.56), new THREE.MeshStandardMaterial({ color: yalniz ? 0xe6edf7 : RENK[i], roughness: 0.35, metalness: 0.25 }));
      const no = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: rakam(yalniz ? 0 : i + 1), transparent: true, toneMapped: false }));
      kutu.position.set(x, this.y0 + BOY[i] - h / 2, z); ust.position.set(x, this.y0 + BOY[i] - 0.03, z); kutu.rotation.y = ust.rotation.y = no.rotation.y = this.bas;
      const [nx, nz] = at(0.765, YAN[i]); no.position.set(nx, this.y0 + BOY[i] - 0.5, nz); no.scale.setScalar(Math.min(1, BOY[i] / 0.8 + 0.1));
      for (const m of [kutu, ust]) { m.castShadow = m.receiveShadow = true; }
      G.add(kutu, ust, no);
      world.addSkier('kursu' + i, k.color, '', true, k.look);
      return { x, z, y: this.y0 + BOY[i] };
    });
    world.scene.add(G); kursuYeri.value.set(s.x, s.z, 1);
    world.celebrate();
  }
  ciz(dt, bos) {
    const W = this.world, c = W.camera; this.t += dt;
    this.yer.forEach((p, i) => W.updateSkier('kursu' + i, { x: p.x, z: p.z, y: p.y, heading: this.bas, vdir: this.bas, speed: 0, steer: 0, drift: 0, fin: true, place: i, duz: true, kursu: true }, dt));
    // kamera kürsünün önünde yavaşça gidip gelir; panelin kapatmadığı alana ortalanır
    const cw = innerWidth, ch = innerHeight, fw = Math.max(80, bos.x1 - bos.x0), fh = Math.max(80, bos.y1 - bos.y0), T = 2 * Math.tan(20 * Math.PI / 180);
    const R = Math.max(5, Math.min(24, Math.max(4.6 * ch / (T * 0.86 * fh), 6 * ch / (T * 0.92 * fw)))) * (1 + 0.35 * Math.exp(-this.t * 1.6)), a = this.bas + Math.sin(this.t * 0.25) * 0.28;
    const cy = this.y0 + 1.35, x = this.s.x + Math.sin(a) * R, z = this.s.z + Math.cos(a) * R;
    c.position.set(x, Math.max(cy + R * 0.12, W._h(x, z) + 0.8), z); c.lookAt(this.s.x, cy, this.s.z);
    if (c.fov !== 40) c.fov = 40;
    c.setViewOffset(cw, ch, cw / 2 - (bos.x0 + bos.x1) / 2, ch / 2 - (bos.y0 + bos.y1) / 2, cw, ch);
    return { x: this.s.x, y: this.y0, z: this.s.z };
  }
  kaldir() {
    this.yer.forEach((p, i) => this.world.removeSkier('kursu' + i));
    this.world.scene.remove(this.G); kursuYeri.value.z = 0;
    this.G.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  }
}
const _r = {};
function rakam(n) {
  if (_r[n]) return _r[n];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = '800 italic 118px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (n) g.fillText(String(n), 60, 70);
  else { g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.translate(64, 64); for (let i = 0; i < 6; i++, g.rotate(Math.PI / 3)) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -50); g.moveTo(-14, -44); g.lineTo(0, -30); g.lineTo(14, -44); g.stroke(); } }
  const t = _r[n] = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
