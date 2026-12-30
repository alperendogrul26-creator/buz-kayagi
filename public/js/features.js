// Çevre yenilikleri tek tek açılıp kapanabilsin diye adlandırıldı: beğenilmeyen parça OFF listesine eklenir.
// Düşük seviyede hiçbiri kullanılmaz. Karşılaştırma için: ?kapali=cit,altin
import { gfxQuality } from './assets.js';

const soru = (ad) => (new URLSearchParams(location.search).get(ad) || '').split(',').filter(Boolean);
const OFF = new Set(['duvar', 'film', ...soru('kapali')]); // film: film ışığı ve gerçek dağlar, onay bekleniyor (?ac=film); duvar: pist yanı kaya duvarları, Alpi'nin onayı bekleniyor (denemek için ?ac=duvar)
for (const ad of soru('ac')) OFF.delete(ad);
export const uFilm = { value: 0 }; // film görüntüsü açıkken 1: boya, file ve buz gölgelendiricileri daha kirli ve koyu renge geçer
export const acik = (ad) => !OFF.has(ad); // seviyeden bağımsız parçalar
export const yeni = (ad) => gfxQuality() !== 'low' && !OFF.has(ad);
