// Oyunun adsız kayıtlarını alır (public/js/istatistik.js), denetler ve veritabanına yazar.
// Girişsiz çalışır (verify_jwt kapalı). İstek düz yazıdır: tarayıcı ön sorgu yapmaz, sayfa kapanırken de gider.
// Adres bilgisi (IP) ve tarayıcı kimliği okunmaz, yazılmaz.
const YENI = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default as string | undefined;
const ESKI = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); // eski anahtar 2027'de kalkıyor: yalnız yenisi yoksa
const KAPI = Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/kayit_yaz";
const BAS: Record<string, string> = YENI ? { apikey: YENI } : { apikey: ESKI!, authorization: `Bearer ${ESKI}` };
const EN_BUYUK = 24_000; // bayt
const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "cache-control": "no-store" };
const yanit = (status: number) => new Response(null, { status, headers: H });

// basit sel koruması: bir çalışan dakikada en çok bu kadar paket yazar
let dk = 0, say = 0;

Deno.serve(async (q) => {
  if (q.method === "OPTIONS") return yanit(204);
  if (q.method !== "POST") return yanit(405);
  const m = Math.floor(Date.now() / 60_000);
  if (m !== dk) { dk = m; say = 0; }
  if (++say > 600) return yanit(429);
  if (Number(q.headers.get("content-length") || 0) > EN_BUYUK) return yanit(400);
  let p: unknown;
  try {
    const s = await q.text();
    if (s.length > EN_BUYUK) return yanit(400);
    p = JSON.parse(s);
  } catch { return yanit(400); }
  try {
    const r = await fetch(KAPI, { method: "POST", headers: { ...BAS, "content-type": "application/json" }, body: JSON.stringify({ p }) });
    const v = await r.json();
    if (r.ok) return yanit(v < 0 ? 400 : 200);
    return yanit(/^(22|23)/.test(v?.code || "") ? 400 : 503); // 22/23: paket bozuk; öbürleri geçici, oyun sonra yeniden dener
  } catch { return yanit(503); }
});
