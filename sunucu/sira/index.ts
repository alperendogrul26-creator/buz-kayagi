// Günlük yarış, dünya sıralaması, meydan okuma ve arkadaşlar: oyunun isteklerini denetler, veritabanındaki sira_* işlevlerini çağırır (sira.sql, meydan.sql, arkadas.sql).
// Girişsiz çalışır (verify_jwt kapalı); oyuncuyu telefonda duran gizli anahtar tanıtır, burada yalnız özeti (sha-256) saklanır.
// Adres bilgisi (IP) ve tarayıcı kimliği okunmaz, yazılmaz.
import { izAc } from "../../public/js/iz.js";
import { gunNo } from "../../public/js/gunluk.js";
import { adDuzelt } from "./ad.js";
import { denetle, pistKur } from "./denet.js";

const YENI = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default as string | undefined;
const ESKI = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); // eski anahtar 2027'de kalkıyor: yalnız yenisi yoksa
const KAPI = Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/";
const BAS: Record<string, string> = YENI ? { apikey: YENI } : { apikey: ESKI!, authorization: `Bearer ${ESKI}` };
const EN_BUYUK = 90_000; // bayt
const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "cache-control": "no-store" };
const bos = (status: number) => new Response(null, { status, headers: H });
const yanit = (v: Record<string, unknown>) => new Response(JSON.stringify({ ...v, an: Date.now() }), { headers: { ...H, "content-type": "application/json" } });

async function cagir(ad: string, p: Record<string, unknown>) {
  const r = await fetch(KAPI + ad, { method: "POST", headers: { ...BAS, "content-type": "application/json" }, body: JSON.stringify({ p }) });
  const v = await r.json();
  if (!r.ok) throw new Error(`${ad} ${v?.code} ${v?.message}`);
  return v as Record<string, unknown>;
}
const ozet = async (k: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ski-cross:" + k)))].map((b) => b.toString(16).padStart(2, "0")).join("");
// günün ya da bölümün pisti bir kez kurulur
const pistler = new Map<number | string, ReturnType<typeof pistKur>>();
const pist = (g: number | string) => { let t = pistler.get(g); if (!t) { if (pistler.size > 7) pistler.clear(); t = pistKur(g); pistler.set(g, t); } return t; };
// koşunun izi bu pistte kayılmış olabilir mi? null: olur
function kosuBak(p: any, no: number | string) {
  const t = pist(no); if (!t) return "yok";
  // oyunun eski sürümü başka bir pist kurmuş olabilir
  const i = String(p.imza || "").split(":");
  if (typeof no === "number" && i[0] !== "gun_" + no || Math.abs(+i[1] - t.N) > 1 || Math.abs(+i[2] - t.finishD) > 3 || +i[3] !== t.obstacles.length) return "surum";
  const neden = denetle(typeof p.iz === "string" ? izAc(p.iz) : null, p.ms, t);
  if (neden) { console.warn("reddedildi", no, p.ms, neden); return "iz"; }
  return null;
}
// meydan okumanın pisti: son 31 günden bir gün ya da bir bölüm
const meydanPisti = (p: any, gun: number) => p.tur === "gun" ? (/^\d{5}$/.test(String(p.no)) && +p.no <= gun && +p.no > gun - 32 ? +p.no : null) : p.tur === "bolum" && /^[a-z]\d{1,2}$/.test(String(p.no)) ? String(p.no) : null;
const KOD = /^[a-z0-9]{8}$/;
// kıyafet: yalnız bilinen alanlar, kısa yazılar
function kiyafet(x: any) {
  if (!x || typeof x !== "object" || typeof x.g !== "object" || !x.g) return null;
  const g: Record<string, unknown> = {}, renk = (c: unknown) => /^#?[0-9a-z]{1,10}$/i.test(String(c));
  for (const [y, e] of Object.entries(x.g as Record<string, any>).slice(0, 16)) if (/^[a-z]{1,12}$/i.test(y) && e && /^[\w-]{1,24}$/.test(String(e.id))) g[y] = { id: String(e.id), ...(Array.isArray(e.c) && e.c.length <= 3 && e.c.every(renk) && { c: e.c }) };
  return { g };
}

let dk = 0, say = 0; // basit sel koruması: bir çalışan dakikada en çok bu kadar istek
Deno.serve(async (q) => {
  if (q.method === "OPTIONS") return bos(204);
  if (q.method !== "POST") return bos(405);
  const m = Math.floor(Date.now() / 60_000);
  if (m !== dk) { dk = m; say = 0; }
  if (++say > 900) return bos(429);
  let p: any;
  try {
    if (Number(q.headers.get("content-length") || 0) > EN_BUYUK) return bos(400);
    const s = await q.text();
    if (s.length > EN_BUYUK) return bos(400);
    p = JSON.parse(s);
    if (!p || typeof p !== "object") return bos(400);
  } catch { return bos(400); }
  const gecerli = typeof p.k === "string" && /^[0-9a-f]{48}$/.test(p.k), gun = gunNo();
  try {
    const k = gecerli ? await ozet(p.k) : null;
    switch (p.is) {
      case "liste": return yanit(await cagir("sira_liste", { k }));
      case "basla":
        if (p.gun !== gun) return yanit({ hata: "gun" });
        return yanit(await cagir("sira_basla", { k, gun, lider: String(p.lider || "").slice(0, 12) }));
      case "ad": {
        const ad = adDuzelt(p.ad);
        if (!k) return bos(400);
        return yanit(ad ? await cagir("sira_ad", { k, ad }) : { hata: "ad" });
      }
      case "bitir": {
        const ad = adDuzelt(p.ad);
        if (!k || !/^[0-9a-f-]{36}$/.test(String(p.kosu)) || !Number.isInteger(p.gun)) return bos(400);
        if (!ad) return yanit({ hata: "ad" });
        if (p.gun !== gun && p.gun !== gun - 1) return yanit({ hata: "gun" });
        const hata = kosuBak(p, p.gun); if (hata) return yanit({ hata });
        return yanit(await cagir("sira_bitir", { k, ad, kosu: p.kosu, gun: p.gun, ms: p.ms, look: kiyafet(p.look), iz: p.iz }));
      }
      case "meydanAc": case "meydanBitir": {
        const ad = adDuzelt(p.ad), no = meydanPisti(p, gun);
        if (!k || !KOD.test(String(p.kod)) || no === null) return bos(400);
        if (!ad) return yanit({ hata: "ad" });
        const hata = kosuBak(p, no); if (hata) return yanit({ hata });
        const o = { k, ad, kod: p.kod, tur: p.tur, no: String(no), ms: p.ms };
        return yanit(p.is === "meydanAc" ? await cagir("sira_meydan_ac", { ...o, imza: String(p.imza).slice(0, 60), look: kiyafet(p.look), iz: p.iz }) : await cagir("sira_meydan_bitir", o));
      }
      case "meydan": return KOD.test(String(p.kod)) ? yanit(await cagir("sira_meydan", { k, kod: p.kod })) : bos(400);
      case "meydanlar": return k ? yanit(await cagir("sira_meydanlar", { k })) : bos(400);
      case "ark": return k ? yanit(await cagir("sira_ark", { k, son: Number.isSafeInteger(p.son) ? p.son : 0 })) : bos(400);
      case "arkGit": if (!k) return bos(400); await cagir("sira_ark_git", { k }); return bos(204);
      case "arkEkle": {
        const ad = adDuzelt(p.ad), kod = String(p.kod || "").toUpperCase();
        if (!k || !/^[A-Z0-9]{6}$/.test(kod)) return bos(400);
        return yanit(ad ? await cagir("sira_ark_ekle", { k, ad, kod }) : { hata: "ad" });
      }
      case "arkCikar": case "arkSohbet": case "arkYolla": {
        if (!k || !Number.isSafeInteger(p.no)) return bos(400);
        if (p.is === "arkCikar") return yanit(await cagir("sira_ark_cikar", { k, no: p.no, engel: p.engel === true }));
        if (p.is === "arkSohbet") return yanit(await cagir("sira_ark_sohbet", { k, no: p.no }));
        const v = String(p.v), bicim: Record<string, RegExp> = { soz: /^\d{1,2}$/, meydan: KOD, cagri: /^[A-Z0-9]{4}$/ };
        return Object.hasOwn(bicim, p.tur) && bicim[p.tur].test(v) ? yanit(await cagir("sira_ark_yolla", { k, no: p.no, tur: p.tur, v })) : bos(400);
      }
      case "sil": return k ? yanit(await cagir("sira_sil", { k })) : bos(400);
      default: return bos(400);
    }
  } catch (e) { console.error(String(e).slice(0, 300)); return bos(503); }
});
