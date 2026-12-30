// Günlük yarış ve dünya sıralaması: oyunun isteklerini denetler, veritabanındaki sira_* işlevlerini çağırır (sira.sql).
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
// günün pisti bir kez kurulur
const pistler = new Map<number, ReturnType<typeof pistKur>>();
const pist = (g: number) => { let t = pistler.get(g); if (!t) { if (pistler.size > 2) pistler.clear(); t = pistKur(g); pistler.set(g, t); } return t; };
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
        const t = pist(p.gun);
        // oyunun eski sürümü başka bir pist kurmuş olabilir
        const i = String(p.imza || "").split(":");
        if (i[0] !== "gun_" + p.gun || Math.abs(+i[1] - t.N) > 1 || Math.abs(+i[2] - t.finishD) > 3 || +i[3] !== t.obstacles.length) return yanit({ hata: "surum" });
        const neden = denetle(typeof p.iz === "string" ? izAc(p.iz) : null, p.ms, t);
        if (neden) { console.warn("reddedildi", p.gun, p.ms, neden); return yanit({ hata: "iz" }); }
        return yanit(await cagir("sira_bitir", { k, ad, kosu: p.kosu, gun: p.gun, ms: p.ms, look: kiyafet(p.look), iz: p.iz }));
      }
      case "sil": return k ? yanit(await cagir("sira_sil", { k })) : bos(400);
      default: return bos(400);
    }
  } catch (e) { console.error(String(e).slice(0, 300)); return bos(503); }
});
