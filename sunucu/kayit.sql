-- Adsız oyun kaydı: tablolar, yazma işlevi, saklama süresi. Oyuncu numarası, ad ve IP adresi tutulmaz.
create table if not exists public.kayit_olay (
  id bigint generated always as identity primary key,
  at timestamptz not null,
  tur text not null,
  yer text not null,          -- canli | deneme | uygulama
  surum text not null,
  cihaz text not null,
  os text not null,
  ekran text not null,
  dil text not null,
  eski boolean not null,      -- kayıt başlamadan önce de oynayan oyuncu
  veri jsonb not null
);
create index if not exists kayit_olay_tur_at on public.kayit_olay (tur, at);
create index if not exists kayit_olay_bolum on public.kayit_olay ((veri->>'b')) where tur in ('basla', 'bitti', 'birak');
-- aynı gönderimin iki kez yazılmasını önler
create table if not exists public.kayit_parti (id uuid primary key, at timestamptz not null default now());

alter table public.kayit_olay enable row level security;
alter table public.kayit_parti enable row level security;
revoke all on public.kayit_olay, public.kayit_parti from anon, authenticated;

-- p: oyunun gönderdiği paket (public/js/istatistik.js). Bilinmeyen olay ve alan yazılmaz. Dönen: yazılan olay sayısı
create or replace function public.kayit_yaz(p jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer := 0;
begin
  if jsonb_typeof(p->'o') is distinct from 'array' or jsonb_array_length(p->'o') > 60 or p->>'yer' is null or p->>'yer' not in ('canli', 'deneme', 'uygulama') then return -1; end if;
  -- ücretsiz sunucunun yeri dolmasın: 350 MB'ta yazma durur, okuma sürer
  if pg_catalog.pg_total_relation_size('public.kayit_olay') > 350 * 1024 * 1024 then return 0; end if;
  insert into public.kayit_parti (id) values ((p->>'id')::uuid) on conflict do nothing;
  if not found then return 0; end if;
  insert into public.kayit_olay (at, tur, yer, surum, cihaz, os, ekran, dil, eski, veri)
  select now() - make_interval(secs => least(greatest(coalesce((o->>'once')::numeric, 0), 0), 2592000)::double precision),
    o->>'tur', p->>'yer', left(coalesce(p->>'v', ''), 12), left(coalesce(p->>'cihaz', ''), 12), left(coalesce(p->>'os', ''), 14), left(coalesce(p->>'ekran', ''), 16), left(coalesce(p->>'dil', ''), 2), coalesce((p->>'eski')::boolean, false),
    (select coalesce(jsonb_object_agg(k, case when jsonb_typeof(v) = 'string' then to_jsonb(left(v #>> '{}', 160)) else v end), '{}'::jsonb)
     from jsonb_each(o) as e(k, v)
     where (k in ('cesit','b','h','kontrol','kal','nasil','m','nerede','ekran','son','gt') and jsonb_typeof(v) = 'string')
        or (k in ('ilk','gun','gunilk','sure','uyg','dene','kisi','gecik','ders','sira','ok','y','sn','fark','kaza','fps','enk','tk','pr','yuzde','yaris','acildi','sonOk','gv','gh') and jsonb_typeof(v) = 'number'))
  from jsonb_array_elements(p->'o') as o
  where jsonb_typeof(o) = 'object' and o->>'tur' in ('acilis', 'basla', 'bitti', 'birak', 'cikis', 'hata', 'cokme');
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.kayit_yaz(jsonb) from public, anon, authenticated;
grant execute on function public.kayit_yaz(jsonb) to service_role;

-- 6 aydan eski kayıtlar silinir (gizlilik metnindeki söz)
create or replace function public.kayit_temizle() returns void language sql security definer set search_path = '' as $$
  delete from public.kayit_olay where at < now() - interval '180 days';
  delete from public.kayit_parti where at < now() - interval '40 days';
$$;
revoke all on function public.kayit_temizle() from public, anon, authenticated;
