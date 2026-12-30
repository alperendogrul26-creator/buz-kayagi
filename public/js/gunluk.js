// Günlük yarış: her gün herkese aynı pist. Pist yalnız gün numarasından kurulur; telefon da sunucu da (sunucu/sira) aynı dosyayı kullanır.
// Gün Türkiye saatiyle gece yarısı değişir.
import { MAPS, bendRoute, registerVariant } from './tracks.js';

const GUN = 864e5, FARK = 3 * 36e5;
export const gunNo = (ms = Date.now()) => Math.floor((ms + FARK) / GUN);
export const gunSonu = (ms = Date.now()) => GUN - (ms + FARK) % GUN; // yeni yarışa kalan süre (ms)

const HARITA = ['kartal', 'yilan', 'park', 'zirve', 'firtina', 'orman', 'kanyon', 'buzul'];
// Beş gün türü sekiz haritayla döner: aynı ikili 40 günde bir gelir, o zaman da engeller ve güçler başka yerdedir.
const TURLER = [
  { id: 'klasik', ad: 'Klasik gün', ne: 'Rampa, engel ve güçler dengeli', over: { speedK: 1, obstacles: 0.5, boxGap: 60 } },
  { id: 'hiz', ad: 'Hız günü', ne: 'Çok hızlı, az engel, bol hız gücü', over: { speedK: 1.13, obstacles: 0.3, items: ['speed'], boxGap: 55 } },
  { id: 'rampa', ad: 'Rampa günü', ne: 'Bol rampa, büyük atlayışlar', over: { speedK: 1, obstacles: 0.32, ramps: 7, bigRamps: 0.6, boxGap: 70 } },
  { id: 'slalom', ad: 'Slalom günü', ne: 'Sık engel, bol manevra', over: { speedK: 0.95, obstacles: 1, boxGap: 60 } },
  { id: 'guc', ad: 'Güç günü', ne: 'Yol boyu hız ve hayalet güçleri', over: { speedK: 1.04, obstacles: 0.65, boxGap: 32 } },
];
export function gunBilgi(gun) {
  const base = MAPS.find((m) => m.id === HARITA[gun % HARITA.length]), tur = TURLER[gun % TURLER.length];
  return { gun, base, tur, mapId: 'gun_' + gun, bend: 0.94 + ((gun * 7) % 5) * 0.035 };
}
// botlar yok: mermi çıkmaz
export function gunHaritasi(gun) {
  const g = gunBilgi(gun);
  return registerVariant(g.mapId, g.base.id, { items: ['speed', 'ghost'], ...g.tur.over, pts: bendRoute(g.base.pts, g.bend) });
}

// Gün bitince sıraya göre altın. Eşyalar 400, 1200, 3000 altın; bir yarış 150-250 altın bırakır.
export const ODUL = [['Birinci', 1000], ['2. ve 3.', 600], ['4. ile 10. arası', 400], ['İlk %10', 250], ['İlk %50', 150], ['Bitiren herkes', 75]];
export function gunOdulu(sira, toplam) {
  if (!sira) return 0;
  const o = sira / Math.max(1, toplam);
  return ODUL[sira === 1 ? 0 : sira <= 3 ? 1 : sira <= 10 ? 2 : o <= 0.1 ? 3 : o <= 0.5 ? 4 : 5][1];
}
