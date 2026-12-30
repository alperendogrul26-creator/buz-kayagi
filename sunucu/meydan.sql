-- Meydan okuma: bir koşunun izi 8 harfli kodla saklanır, linki açan aynı pistte o izle yarışır. sira.sql'den sonra kurulur.
create table if not exists public.meydan (
  kod text primary key,
  oyuncu bigint not null references public.oyuncu (id) on delete cascade,
  tur text not null check (tur in ('gun', 'bolum')),
  no text not null,                      -- gün numarası ya da bölüm kimliği
  ms integer not null,
  imza text not null,                    -- pistin sürümü: değişirse iz tutmaz
  look jsonb,
  iz text not null,
  at timestamptz not null default now()
);
create index if not exists meydan_oyuncu on public.meydan (oyuncu, at);
create index if not exists meydan_at on public.meydan (at);
create table if not exists public.meydan_kosu (
  kod text not null references public.meydan (kod) on delete cascade,
  oyuncu bigint not null references public.oyuncu (id) on delete cascade,
  ms integer not null,
  at timestamptz not null default now(),
  primary key (kod, oyuncu)
);
create index if not exists meydan_kosu_oyuncu on public.meydan_kosu (oyuncu, at);
alter table public.meydan enable row level security;
alter table public.meydan_kosu enable row level security;
revoke all on public.meydan, public.meydan_kosu from anon, authenticated;

-- oyuncunun numarası; yoksa takma adıyla açılır
create or replace function public.sira_oyuncu(p jsonb) returns bigint language sql security definer set search_path = '' as $$
  insert into public.oyuncu as o (anahtar, ad) values (p->>'k', p->>'ad') on conflict (anahtar) do update set son = now() returning o.id $$;

-- bir meydan okumanın süreleri: meydan okuyan ve deneyenler, en iyiden: [[ad, ms, ben, okuyan], ...]
create or replace function public.meydan_liste(v_kod text, ben bigint) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_array(x.ad, x.ms, case when x.id = ben then 1 else 0 end, x.okuyan) order by x.ms, x.okuyan desc, x.at), '[]'::jsonb) from (
    select o.id, o.ad, q.ms, q.at, q.okuyan from (
      select m.oyuncu, m.ms, m.at, 1 as okuyan from public.meydan m where m.kod = v_kod
      union all select k.oyuncu, k.ms, k.at, 0 from public.meydan_kosu k where k.kod = v_kod) q
    join public.oyuncu o on o.id = q.oyuncu where not o.engel or o.id = ben order by q.ms limit 30) x $$;

-- p: { k, ad, kod, tur, no, ms, imza, look, iz }. İzi uç işlev denetledikten sonra çağrılır
create or replace function public.sira_meydan_ac(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare b bigint; v_kod text := p->>'kod'; sahip bigint;
begin
  if pg_catalog.pg_total_relation_size('public.meydan') > 150 * 1024 * 1024 then return jsonb_build_object('hata', 'dolu'); end if;
  b := public.sira_oyuncu(p);
  select m.oyuncu into sahip from public.meydan m where m.kod = v_kod;
  if found then return case when sahip = b then jsonb_build_object('kod', v_kod) else jsonb_build_object('hata', 'kod') end; end if; -- yanıtı yolda kaybolan istek yeniden gelebilir
  if (select count(*) from public.meydan m where m.oyuncu = b and m.at > now() - interval '1 day') >= 30 then return jsonb_build_object('hata', 'cok'); end if;
  insert into public.meydan (kod, oyuncu, tur, no, ms, imza, look, iz) values (v_kod, b, p->>'tur', p->>'no', (p->>'ms')::integer, p->>'imza', p->'look', p->>'iz');
  return jsonb_build_object('kod', v_kod);
end $$;

-- p: { k, kod }. Linki açan görür
create or replace function public.sira_meydan(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r record; b bigint;
begin
  select m.*, o.ad into r from public.meydan m join public.oyuncu o on o.id = m.oyuncu where m.kod = p->>'kod' and not o.engel;
  if not found then return jsonb_build_object('hata', 'yok'); end if;
  select id into b from public.oyuncu where anahtar = p->>'k';
  return jsonb_build_object('kod', r.kod, 'ad', r.ad, 'tur', r.tur, 'no', r.no, 'ms', r.ms, 'imza', r.imza, 'look', r.look, 'iz', r.iz, 'benim', r.oyuncu is not distinct from b, 'liste', public.meydan_liste(r.kod, b));
end $$;

-- p: { k, ad, kod, tur, no, ms }. İzi uç işlev denetledikten sonra çağrılır; meydan okuyan kendi linkinde yarışırsa süresi yazılmaz
create or replace function public.sira_meydan_bitir(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; b bigint;
begin
  select m.kod, m.oyuncu into r from public.meydan m where m.kod = p->>'kod' and m.tur = p->>'tur' and m.no = p->>'no';
  if not found then return jsonb_build_object('hata', 'yok'); end if;
  b := public.sira_oyuncu(p);
  if b <> r.oyuncu and ((select count(*) from public.meydan_kosu k where k.kod = r.kod) < 200 or exists (select 1 from public.meydan_kosu k where k.kod = r.kod and k.oyuncu = b)) then
    insert into public.meydan_kosu as k (kod, oyuncu, ms) values (r.kod, b, (p->>'ms')::integer)
      on conflict (kod, oyuncu) do update set at = case when excluded.ms < k.ms then now() else k.at end, ms = least(k.ms, excluded.ms);
  end if;
  return jsonb_build_object('liste', public.meydan_liste(r.kod, b));
end $$;

-- p: { k }. Oyuncunun yaptığı ve denediği son 20 meydan okuma; n: kaç kişi denedi
create or replace function public.sira_meydanlar(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare b bigint; c jsonb;
begin
  select id into b from public.oyuncu where anahtar = p->>'k';
  select coalesce(jsonb_agg(jsonb_build_object('kod', x.kod, 'tur', x.tur, 'no', x.no, 'ms', x.ms, 'ad', x.ad, 'benim', x.oyuncu = b, 'n', x.n, 'liste', public.meydan_liste(x.kod, b)) order by x.son desc), '[]'::jsonb) into c from (
    select m.kod, m.tur, m.no, m.ms, m.oyuncu, o.ad, count(k.oyuncu) as n, greatest(m.at, max(k.at)) as son from public.meydan m join public.oyuncu o on o.id = m.oyuncu left join public.meydan_kosu k on k.kod = m.kod
      where (m.oyuncu = b or exists (select 1 from public.meydan_kosu q where q.kod = m.kod and q.oyuncu = b)) and not o.engel group by m.kod, o.ad order by son desc limit 20) x;
  return jsonb_build_object('meydan', c);
end $$;

revoke all on function public.sira_oyuncu(jsonb), public.meydan_liste(text, bigint), public.sira_meydan_ac(jsonb), public.sira_meydan(jsonb), public.sira_meydan_bitir(jsonb), public.sira_meydanlar(jsonb) from public, anon, authenticated;
grant execute on function public.sira_meydan_ac(jsonb), public.sira_meydan(jsonb), public.sira_meydan_bitir(jsonb), public.sira_meydanlar(jsonb) to service_role;

-- gizlilik metnindeki süre: meydan okuma 30 gün sonra silinir (deneyenlerin süreleriyle birlikte)
create or replace function public.meydan_temizle() returns void language sql security definer set search_path = '' as $$
  delete from public.meydan where at < now() - interval '30 days' $$;
revoke all on function public.meydan_temizle() from public, anon, authenticated;
select cron.schedule('meydan-temizle', '35 3 * * *', 'select public.meydan_temizle()');
