-- Arkadaşlar: kod ya da linkle eklenir, hazır mesaj, yarışa çağrı ve meydan okuma gönderilir. sira.sql ve meydan.sql'den sonra kurulur.
-- Serbest yazı yoktur: mesaj, oyundaki hazır sözün numarasıdır. Arkadaşlık yalnız kodunu veren kişinin koduyla kurulur.
create table if not exists public.kart (
  oyuncu bigint primary key references public.oyuncu (id) on delete cascade,
  kod text not null unique,              -- arkadaş kodu, oyuncu kendisi verir
  kanal uuid not null unique default gen_random_uuid(), -- "yeni bir şey var" haberinin geldiği gizli kanal
  gor timestamptz not null default now(),
  acik boolean not null default true,    -- oyun şu an açık
  yanlis integer not null default 0,     -- bugün yazılan yanlış kod sayısı
  yanlis_gun integer not null default 0
);
create table if not exists public.arkadas (
  a bigint not null references public.oyuncu (id) on delete cascade,
  b bigint not null references public.oyuncu (id) on delete cascade,
  tur text not null check (tur in ('var', 'engel')), -- var: karşılıklı iki satır; engel: a, b'yi engelledi
  at timestamptz not null default now(),
  primary key (a, b)
);
create index if not exists arkadas_b on public.arkadas (b);
create table if not exists public.mesaj (
  id bigint generated always as identity primary key,
  kimden bigint not null references public.oyuncu (id) on delete cascade,
  kime bigint not null references public.oyuncu (id) on delete cascade,
  tur text not null check (tur in ('soz', 'meydan', 'cagri')), -- hazır söz numarası, meydan okuma kodu, oda kodu
  v text not null,
  okundu boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists mesaj_kime on public.mesaj (kime, kimden, id);
create index if not exists mesaj_kimden on public.mesaj (kimden, kime, id);
create index if not exists mesaj_at on public.mesaj (at);
alter table public.kart enable row level security;
alter table public.arkadas enable row level security;
alter table public.mesaj enable row level security;
revoke all on public.kart, public.arkadas, public.mesaj from anon, authenticated;

-- oyunu açık olan oyuncunun gizli kanalına boş bir haber gider; oyun haberi alınca listesini kendi anahtarıyla ister
create or replace function public.ark_haber(ben bigint) returns void language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  select 'ark-' || k.kanal into t from public.kart k where k.oyuncu = ben and k.acik and k.gor > now() - interval '5 minutes';
  if t is not null then perform realtime.send('{}'::jsonb, 'yeni', t, false); end if;
exception when others then raise warning 'haber gitmedi: %', sqlerrm; -- haber gitmezse oyun listeyi zaten aralıklarla ister
end $$;

create or replace function public.ark_mi(x bigint, y bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.arkadas where a = x and b = y and tur = 'var') $$;
-- meydan okuma mesajının yanında gösterilecek pist ve süre: [tur, no, ms]
create or replace function public.ark_ek(v_tur text, v_v text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_array(m.tur, m.no, m.ms) from public.meydan m where v_tur = 'meydan' and m.kod = v_v $$;

-- p: { k, son }. Oyun açıkken aralıklarla: kart, arkadaşlar, gelen yeni mesajlar (son: gösterilen son mesajın numarası)
-- ark: [[no, ad, kaç saniye önce (-1: şu an açık), okunmamış], ...]; mesaj: [[id, no, ad, tur, v, kaç saniye önce, ek], ...]
create or replace function public.sira_ark(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_b bigint; r record; v_kod text; l jsonb; m jsonb; h text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; u bytea;
begin
  select id into v_b from public.oyuncu where anahtar = p->>'k';
  if not found then return jsonb_build_object('hata', 'yok'); end if;
  update public.kart set gor = now(), acik = true where oyuncu = v_b returning kod, kanal into r;
  if not found then
    for i in 1..5 loop
      u := pg_catalog.uuid_send(gen_random_uuid());
      select string_agg(substr(h, 1 + get_byte(u, j) % 31, 1), '') into v_kod from generate_series(0, 5) j;
      insert into public.kart (oyuncu, kod) values (v_b, v_kod) on conflict do nothing;
      select kod, kanal into r from public.kart where oyuncu = v_b;
      exit when found;
    end loop;
  end if;
  update public.oyuncu set son = now() where id = v_b and son < now() - interval '12 hours';
  select coalesce(jsonb_agg(jsonb_build_array(x.id, x.ad, x.sn, x.yeni) order by x.sn, x.ad), '[]'::jsonb) into l from (
    select o.id, o.ad, case when k.acik and k.gor > now() - interval '150 seconds' then -1 else coalesce(extract(epoch from now() - k.gor)::integer, 99999999) end as sn,
      (select count(*) from public.mesaj q where q.kime = v_b and q.kimden = o.id and not q.okundu and q.tur <> 'cagri')::integer as yeni
    from public.arkadas a join public.oyuncu o on o.id = a.b left join public.kart k on k.oyuncu = o.id where a.a = v_b and a.tur = 'var') x;
  select coalesce(jsonb_agg(jsonb_build_array(x.id, x.kimden, x.ad, x.tur, x.v, x.sn, x.ek) order by x.id), '[]'::jsonb) into m from (
    select q.id, q.kimden, o.ad, q.tur, q.v, extract(epoch from now() - q.at)::integer as sn, public.ark_ek(q.tur, q.v) as ek from public.mesaj q join public.oyuncu o on o.id = q.kimden
      where q.kime = v_b and not q.okundu and q.id > coalesce((p->>'son')::bigint, 0) and q.at > now() - case when q.tur = 'cagri' then interval '3 minutes' else interval '7 days' end
      order by q.id desc limit 20) x;
  return jsonb_build_object('no', v_b, 'kod', r.kod, 'kanal', r.kanal, 'ark', l, 'mesaj', m);
end $$;

-- p: { k }. Oyun kapandı ya da arka plana geçti
create or replace function public.sira_ark_git(p jsonb) returns jsonb language sql security definer set search_path = '' as $$
  with s as (update public.kart set acik = false, gor = now() where oyuncu = (select id from public.oyuncu where anahtar = p->>'k') returning 1) select jsonb_build_object('n', (select count(*) from s)) $$;

-- p: { k, ad, kod }. Kodun sahibi kodunu kendisi verdiği için arkadaşlık hemen kurulur
create or replace function public.sira_ark_ekle(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_b bigint := public.sira_oyuncu(p); o record; g integer := public.sira_gun(); n integer;
begin
  perform public.sira_ark(p);
  select case when k.yanlis_gun = g then k.yanlis else 0 end into n from public.kart k where k.oyuncu = v_b;
  if n >= 30 then return jsonb_build_object('hata', 'cok'); end if;
  select q.id, q.ad into o from public.kart k join public.oyuncu q on q.id = k.oyuncu where k.kod = p->>'kod' and not q.engel
    and not exists (select 1 from public.arkadas e where e.tur = 'engel' and e.a = q.id and e.b = v_b);
  if not found then
    update public.kart set yanlis = n + 1, yanlis_gun = g where oyuncu = v_b;
    return jsonb_build_object('hata', 'yok');
  end if;
  if o.id = v_b then return jsonb_build_object('hata', 'kendin'); end if;
  if not public.ark_mi(v_b, o.id) then
    if (select count(*) from public.arkadas where a = v_b and tur = 'var') >= 100 or (select count(*) from public.arkadas where a = o.id and tur = 'var') >= 100 then return jsonb_build_object('hata', 'dolu'); end if;
    insert into public.arkadas as q (a, b, tur) values (v_b, o.id, 'var'), (o.id, v_b, 'var') on conflict (a, b) do update set tur = 'var', at = now();
    perform public.ark_haber(o.id);
  end if;
  return jsonb_build_object('no', o.id, 'ad', o.ad);
end $$;

-- p: { k, no, engel }. Arkadaşlıktan çıkarır; engel: bu kişi bir daha kodla ekleyemez
create or replace function public.sira_ark_cikar(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_b bigint; o bigint := (p->>'no')::bigint;
begin
  select id into v_b from public.oyuncu where anahtar = p->>'k';
  if v_b is null or not public.ark_mi(v_b, o) then return jsonb_build_object('hata', 'yok'); end if;
  delete from public.arkadas where (a = v_b and b = o) or (a = o and b = v_b and tur = 'var');
  delete from public.mesaj where (kimden = v_b and kime = o) or (kimden = o and kime = v_b);
  if (p->>'engel')::boolean then insert into public.arkadas (a, b, tur) values (v_b, o, 'engel'); end if;
  perform public.ark_haber(o);
  return jsonb_build_object('tamam', 1);
end $$;

-- p: { k, no, tur, v }
create or replace function public.sira_ark_yolla(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_b bigint; o bigint := (p->>'no')::bigint; s timestamptz;
begin
  select id into v_b from public.oyuncu where anahtar = p->>'k';
  if v_b is null or not public.ark_mi(v_b, o) then return jsonb_build_object('hata', 'yok'); end if;
  if p->>'tur' = 'meydan' and not exists (select 1 from public.meydan where kod = p->>'v') then return jsonb_build_object('hata', 'yok'); end if;
  if (select count(*) from public.mesaj where kimden = v_b and at > now() - interval '1 minute') >= 15 or (select count(*) from public.mesaj where kimden = v_b and at > now() - interval '1 day') >= 300 then return jsonb_build_object('hata', 'cok'); end if;
  -- yanıtı yolda kaybolan ya da iki kez basılan gönderim ikinci kez yazılmaz
  if not exists (select 1 from public.mesaj where kimden = v_b and kime = o and tur = p->>'tur' and v = p->>'v' and at > now() - case when tur = 'meydan' then interval '1 day' else interval '5 seconds' end) then
    insert into public.mesaj (kimden, kime, tur, v) values (v_b, o, p->>'tur', p->>'v');
    perform public.ark_haber(o);
  end if;
  select case when k.acik and k.gor > now() - interval '150 seconds' then null else k.gor end into s from public.kart k where k.oyuncu = o;
  return jsonb_build_object('tamam', 1, 'acik', s is null);
end $$;

-- p: { k, no }. İki arkadaşın son 30 mesajı, eskiden yeniye: [[benden mi, tur, v, kaç saniye önce, ek], ...]; gelenler okundu sayılır
create or replace function public.sira_ark_sohbet(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_b bigint; o bigint := (p->>'no')::bigint; l jsonb;
begin
  select id into v_b from public.oyuncu where anahtar = p->>'k';
  if v_b is null or not public.ark_mi(v_b, o) then return jsonb_build_object('hata', 'yok'); end if;
  update public.mesaj set okundu = true where kime = v_b and kimden = o and not okundu;
  select coalesce(jsonb_agg(jsonb_build_array(case when x.kimden = v_b then 1 else 0 end, x.tur, x.v, extract(epoch from now() - x.at)::integer, public.ark_ek(x.tur, x.v)) order by x.id), '[]'::jsonb) into l from (
    select * from public.mesaj q where (q.kimden = v_b and q.kime = o) or (q.kimden = o and q.kime = v_b) order by q.id desc limit 30) x;
  return jsonb_build_object('no', o, 'mesaj', l);
end $$;

-- meydan okumam denendi ya da geçildi: haber gelir
create or replace function public.ark_meydan_haber() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.ark_haber((select m.oyuncu from public.meydan m where m.kod = new.kod)); return null; end $$;
create or replace trigger meydan_haber after insert or update of ms on public.meydan_kosu for each row execute function public.ark_meydan_haber();

-- oyuncunun yaptığı, denediği ve arkadaşından gelen son 20 meydan okuma (meydan.sql'deki işlevin yerine geçer)
create or replace function public.sira_meydanlar(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_b bigint; c jsonb;
begin
  select id into v_b from public.oyuncu where anahtar = p->>'k';
  select coalesce(jsonb_agg(jsonb_build_object('kod', x.kod, 'tur', x.tur, 'no', x.no, 'ms', x.ms, 'ad', x.ad, 'benim', x.oyuncu = v_b, 'n', x.n, 'liste', public.meydan_liste(x.kod, v_b)) order by x.son desc), '[]'::jsonb) into c from (
    select m.kod, m.tur, m.no, m.ms, m.oyuncu, o.ad, count(k.oyuncu) as n, greatest(m.at, max(k.at)) as son from public.meydan m join public.oyuncu o on o.id = m.oyuncu left join public.meydan_kosu k on k.kod = m.kod
      where (m.oyuncu = v_b or exists (select 1 from public.meydan_kosu q where q.kod = m.kod and q.oyuncu = v_b) or exists (select 1 from public.mesaj q where q.kime = v_b and q.tur = 'meydan' and q.v = m.kod))
      and not o.engel group by m.kod, o.ad order by son desc limit 20) x;
  return jsonb_build_object('meydan', c);
end $$;

-- gizlilik metnindeki süre: mesajlar 30 gün, çağrılar 1 gün sonra silinir
create or replace function public.ark_temizle() returns void language sql security definer set search_path = '' as $$
  delete from public.mesaj where at < now() - case when tur = 'cagri' then interval '1 day' else interval '30 days' end $$;

revoke all on function public.ark_haber(bigint), public.ark_mi(bigint, bigint), public.ark_ek(text, text), public.ark_meydan_haber(), public.ark_temizle(), public.sira_ark(jsonb), public.sira_ark_git(jsonb), public.sira_ark_ekle(jsonb),
  public.sira_ark_cikar(jsonb), public.sira_ark_yolla(jsonb), public.sira_ark_sohbet(jsonb), public.sira_meydanlar(jsonb) from public, anon, authenticated;
grant execute on function public.sira_ark(jsonb), public.sira_ark_git(jsonb), public.sira_ark_ekle(jsonb), public.sira_ark_cikar(jsonb), public.sira_ark_yolla(jsonb), public.sira_ark_sohbet(jsonb), public.sira_meydanlar(jsonb) to service_role;
select cron.schedule('ark-temizle', '45 3 * * *', 'select public.ark_temizle()');
