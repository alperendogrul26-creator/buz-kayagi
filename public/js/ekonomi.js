// Altınla alınan eşyalar. Oyun geliştirilirken her şey açıktır; mağazaya çıkarken HEPSI_ACIK kapatılır.
export const HEPSI_ACIK = true;
// Kademeye göre fiyat (Sıradan, Nadir, Epik, Efsanevi). Bir yarış ortalama 150-250, günlük görevler 200-300 altın verir:
// Nadir bir eşya bir oturumda, Efsanevi bir eşya yaklaşık bir haftada alınır.
export const FIYAT = [0, 400, 1200, 3000];

export const sahip = (p, yuva, e) => HEPSI_ACIK || !FIYAT[e.sev] || !!(p.alinan && p.alinan[yuva + ':' + e.id]) || p.kutu.cikan.includes(yuva + ':' + e.id);
export function satinAl(p, yuva, e) {
  if (p.gold < FIYAT[e.sev]) return false;
  p.gold -= FIYAT[e.sev]; (p.alinan ||= {})[yuva + ':' + e.id] = 1;
  return true;
}
