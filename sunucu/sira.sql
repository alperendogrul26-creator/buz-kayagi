-- Günlük yarış ve dünya sıralaması. Oyuncuyu telefonda üretilen gizli anahtarın özeti tanıtır; e-posta, gerçek ad ve IP adresi tutulmaz.
-- Adsız oyun kaydıyla (kayit.sql) hiçbir bağı yoktur. Bütün işlevleri yalnız uç işlev (sira/index.ts) çağırır.
create table if not exists public.oyuncu (
  id bigint generated always as identity primary key,
  anahtar text not null unique,          -- sha-256
  ad text not null,
  at timestamptz not null default now(),
  son timestamptz not null default now(),
  engel boolean not null default false   -- hile yapan: sıralamada görünmez
);
-- yarışın başladığı an: süre, bundan sonra geçen zamandan uzun olamaz; her koşu bir kez kullanılır
create table if not exists public.kosu (id uuid primary key default gen_random_uuid(), gun integer not null, at timestamptz not null default now(), bitti boolean not null default false);
create index if not exists kosu_at on public.kosu (at);
create table if not exists public.derece (
  gun integer not null,
  oyuncu bigint not null references public.oyuncu (id) on delete cascade,
  ms integer not null,
  at timestamptz not null default now(),
  deneme integer not null default 1,
  look jsonb,
  iz text,                               -- koşunun izi; yalnız ilk 20'nin saklanır
  primary key (gun, oyuncu)
);
create index if not exists derece_sira on public.derece (gun, ms, at);
create index if not exists derece_oyuncu on public.derece (oyuncu);
alter table public.oyuncu enable row level security;
alter table public.kosu enable row level security;
alter table public.derece enable row level security;
revoke all on public.oyuncu, public.kosu, public.derece from anon, authenticated;

-- gün Türkiye saatiyle gece yarısı değişir (public/js/gunluk.js ile aynı)
create or replace function public.sira_gun(t timestamptz default now()) returns integer language sql stable set search_path = '' as $$
  select floor((extract(epoch from t) + 10800) / 86400)::integer $$;

-- bir günün ilk n kişisi: [[ad, ms, ben], ...]
create or replace function public.sira_ilk(g integer, ben bigint, n integer) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_array(x.ad, x.ms, case when x.id = ben then 1 else 0 end) order by x.ms, x.at), '[]'::jsonb)
  from (select o.id, o.ad, d.ms, d.at from public.derece d join public.oyuncu o on o.id = d.oyuncu where d.gun = g and not o.engel order by d.ms, d.at limit n) x $$;
create or replace function public.sira_toplam(g integer) returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.derece d join public.oyuncu o on o.id = d.oyuncu where d.gun = g and not o.engel $$;
-- oyuncunun o günkü yeri: { sira, ms }
create or replace function public.sira_yer(g integer, ben bigint) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ms', b.ms, 'sira', 1 + (select count(*) from public.derece d join public.oyuncu o on o.id = d.oyuncu where d.gun = g and not o.engel and (d.ms, d.at) < (b.ms, b.at)))
  from public.derece b where b.gun = g and b.oyuncu = ben $$;

-- p: { k, gun, lider }. Yarış başlıyor: bilet ve günün birincisi (oyunda zaten varsa izi yeniden gönderilmez)
create or replace function public.sira_basla(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare g integer := public.sira_gun(); b bigint; r record; k uuid; l jsonb;
begin
  if (p->>'gun')::integer is distinct from g then return jsonb_build_object('hata', 'gun'); end if;
  if pg_catalog.pg_total_relation_size('public.kosu') > 60 * 1024 * 1024 then return jsonb_build_object('hata', 'dolu'); end if;
  select id into b from public.oyuncu where anahtar = p->>'k';
  insert into public.kosu (gun) values (g) returning id into k;
  select d.ms, d.iz, d.look, o.ad, o.id, left(md5(o.id::text || ':' || d.ms::text), 10) as no into r
    from public.derece d join public.oyuncu o on o.id = d.oyuncu where d.gun = g and not o.engel order by d.ms, d.at limit 1;
  if found then
    l := jsonb_build_object('no', r.no, 'ad', r.ad, 'ms', r.ms, 'ben', r.id is not distinct from b);
    if r.no is distinct from p->>'lider' then l := l || jsonb_build_object('iz', r.iz, 'look', r.look); end if;
  end if;
  return jsonb_build_object('kosu', k, 'gun', g, 'lider', l);
end $$;

-- p: { k }. Günlük yarış ekranı: bugün, dün ve son yedi günün altını alınabilecek sıraları
create or replace function public.sira_liste(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g integer := public.sira_gun(); b bigint; a text; o jsonb;
begin
  select id, ad into b, a from public.oyuncu where anahtar = p->>'k';
  -- gece yarısında süren yarışlar 10 dakika daha kabul edilir; dünün sırası ondan sonra kesinleşir
  select coalesce(jsonb_agg(jsonb_build_object('gun', d.gun, 'sira', (public.sira_yer(d.gun, b)->>'sira')::integer, 'toplam', public.sira_toplam(d.gun)) order by d.gun desc), '[]'::jsonb)
    into o from public.derece d where d.oyuncu = b and d.gun between g - 7 and public.sira_gun(now() - interval '10 minutes') - 1;
  return jsonb_build_object('gun', g, 'ad', a, 'toplam', public.sira_toplam(g), 'ilk', public.sira_ilk(g, b, 100), 'ben', public.sira_yer(g, b),
    'dun', jsonb_build_object('ilk', public.sira_ilk(g - 1, b, 50), 'ben', public.sira_yer(g - 1, b)), 'odul', o);
end $$;

-- p: { k, ad }. Takma adı yazar ya da değiştirir (kötü sözü uç işlev süzer)
create or replace function public.sira_ad(p jsonb) returns jsonb language sql security definer set search_path = '' as $$
  insert into public.oyuncu as o (anahtar, ad) values (p->>'k', p->>'ad') on conflict (anahtar) do update set ad = excluded.ad, son = now()
  returning jsonb_build_object('ad', o.ad) $$;

-- p: { k, ad, kosu, gun, ms, look, iz }. İzi uç işlev denetledikten sonra çağrılır
create or replace function public.sira_bitir(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_gun integer := (p->>'gun')::integer; v_ms integer := (p->>'ms')::integer; v_kosu uuid := (p->>'kosu')::uuid; r record; b bigint; y jsonb; n integer; c jsonb;
begin
  if v_gun <> public.sira_gun() and v_gun <> public.sira_gun(now() - interval '10 minutes') then return jsonb_build_object('hata', 'gun'); end if;
  select k.gun, k.at, k.bitti into r from public.kosu k where k.id = v_kosu for update;
  if not found or r.gun <> v_gun then return jsonb_build_object('hata', 'kosu'); end if;
  select id into b from public.oyuncu where anahtar = p->>'k';
  if b is null then insert into public.oyuncu (anahtar, ad) values (p->>'k', p->>'ad') returning id into b; else update public.oyuncu set son = now() where id = b; end if;
  -- aynı koşu ikinci kez gelirse (yanıt yolda kaybolmuştu) yeniden yazılmaz, yalnız sıra döner
  if not r.bitti then
    if extract(epoch from now() - r.at) * 1000 < v_ms - 1000 then return jsonb_build_object('hata', 'sure'); end if;
    update public.kosu set bitti = true where id = v_kosu;
    insert into public.derece as d (gun, oyuncu, ms, look, iz) values (v_gun, b, v_ms, p->'look', p->>'iz')
      on conflict (gun, oyuncu) do update set deneme = d.deneme + 1,
        look = case when excluded.ms < d.ms then excluded.look else d.look end, iz = case when excluded.ms < d.ms then excluded.iz else d.iz end,
        at = case when excluded.ms < d.ms then excluded.at else d.at end, ms = least(d.ms, excluded.ms);
  end if;
  y := public.sira_yer(v_gun, b); n := (y->>'sira')::integer;
  if y is null then return jsonb_build_object('hata', 'kosu'); end if;
  if n > 20 then update public.derece set iz = null where gun = v_gun and oyuncu = b and iz is not null; end if;
  -- sonuç ekranı: birinci, iki üst, oyuncu, iki alt
  select coalesce(jsonb_agg(jsonb_build_array(x.no, x.ad, x.ms, case when x.id = b then 1 else 0 end) order by x.no), '[]'::jsonb) into c from (
    select o.id, o.ad, d.ms, row_number() over (order by d.ms, d.at) as no from public.derece d join public.oyuncu o on o.id = d.oyuncu where d.gun = v_gun and (not o.engel or o.id = b)) x
    where x.no = 1 or x.no between n - 2 and n + 2;
  return jsonb_build_object('sira', n, 'ms', (y->>'ms')::integer, 'toplam', public.sira_toplam(v_gun), 'birinci', (public.sira_ilk(v_gun, b, 1)->0->>1)::integer, 'cevre', c);
end $$;

-- p: { k }. Oyuncu kendi kaydını siler: takma adı ve bütün süreleri gider
create or replace function public.sira_sil(p jsonb) returns jsonb language sql security definer set search_path = '' as $$
  with s as (delete from public.oyuncu where anahtar = p->>'k' returning 1) select jsonb_build_object('silindi', (select count(*) from s)) $$;

-- gizlilik metnindeki süreler: koşu izi 3 gün, süreler 60 gün, oyuncu son yarışından 6 ay sonra silinir
create or replace function public.sira_temizle() returns void language sql security definer set search_path = '' as $$
  delete from public.kosu where at < now() - interval '2 days';
  update public.derece set iz = null where iz is not null and gun < public.sira_gun() - 3;
  delete from public.derece where gun < public.sira_gun() - 60;
  delete from public.oyuncu where son < now() - interval '180 days';
$$;

revoke all on function public.sira_gun(timestamptz), public.sira_ilk(integer, bigint, integer), public.sira_toplam(integer), public.sira_yer(integer, bigint), public.sira_basla(jsonb), public.sira_liste(jsonb),
  public.sira_ad(jsonb), public.sira_bitir(jsonb), public.sira_sil(jsonb), public.sira_temizle() from public, anon, authenticated;
grant execute on function public.sira_basla(jsonb), public.sira_liste(jsonb), public.sira_ad(jsonb), public.sira_bitir(jsonb), public.sira_sil(jsonb) to service_role;
select cron.schedule('sira-temizle', '25 3 * * *', 'select public.sira_temizle()');
