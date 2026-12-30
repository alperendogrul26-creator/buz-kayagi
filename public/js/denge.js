// Tek oyunculu yarışta rakiplerin oyuncuya göre hızlanıp yavaşlaması (odalardaki botlar main.js'teki eski kuralla sürer).
// Kural: geride kalan rakip ancak yarışın ilk yarısında ve az hızlanır; son bölümde kimse yakalamak için hızlanmaz, iyi süren kazanır.
// Oyuncu yavaşsa rakipler onu ilk bölümlerde çok, son bölümlerde az bekler.
const sinir = (v, a, b) => Math.max(a, Math.min(b, v));
const TAVAN = 1.03; // rakip en çok bu güçle sürer (1 = oyuncunun kendi son hızı)
// Rakipler farklı güçtedir: bir lider, birkaç orta, bir zayıf. [liderden ne kadar yavaş, yarış içinde oyuncudan kaç metre önde durmaya çalışır]
const KADRO = [[0, 16], [0.015, 8], [0.03, -4], [0.045, -10], [0.055, 2], [0.07, -18], [0.085, -28]];

// k: rakibin sırası, n: rakip sayısı, bolum: bölüm numarası (lider her bölümde başka biri olsun), guc: liderin gücü
export function rakipKur(k, n, bolum, guc) { const [az, yer] = KADRO[(k + bolum) % n]; return { temel: guc * (1 - az) + (Math.random() - 0.5) * 0.012, yer }; }

// st.temel: rakibin kendi gücü, st.yer: oyuncudan kaç metre önde durmaya çalıştığı; fark0: şu an kaç metre önde olduğu
// kalan: yarışın kalan payı (1 başta, 0 bitişte); t: bölümün sırası (0 ilk .. 1 son). Rakibin o anki gücünü döndürür.
export function rakipHizi(st, fark0, kalan, t) {
  // yarışın içinde yer yer önde, bitişe doğru oyuncunun yanında ya da (ilk bölümlerde) biraz gerisinde
  const son = -10 * (1 - t), yer = st.yer > son ? son + (st.yer - son) * Math.min(1, kalan / 0.5) : st.yer, fark = yer - fark0;
  const yakala = 0.1 * sinir((kalan - 0.3) / 0.25, 0, 1), bekle = 0.26 - 0.2 * t;
  return Math.min(TAVAN, st.temel * (1 + sinir(fark / 80, -bekle, yakala)));
}
