-- Raporlar: dışarıya kapalı "rapor" şemasında durur, yalnız proje sahibi okur. Deneme linki ayrı sayılır (yer sütunu).
create schema if not exists rapor;
revoke all on schema rapor from public, anon, authenticated;

-- Bölüm bölüm: kaç yeni oyuncu ulaştı, kaçı geçti, kaçıncı denemede, kaç yarış yarıda kaldı
create or replace view rapor.bolum as
with b as (
  select yer, veri->>'b' as bolum,
    count(*) filter (where tur = 'basla') as yaris,
    count(*) filter (where tur = 'basla' and (veri->>'dene')::numeric = 1 and not eski) as gelen,
    count(*) filter (where tur = 'bitti' and (veri->>'ok')::numeric = 1 and not veri ? 'gecik' and not eski) as gecen,
    count(*) filter (where tur = 'bitti' and (veri->>'ok')::numeric = 1 and (veri->>'dene')::numeric = 1 and not eski) as ilkte_gecen,
    round(avg((veri->>'dene')::numeric) filter (where tur = 'bitti' and (veri->>'ok')::numeric = 1 and not veri ? 'gecik'), 1) as gecis_denemesi,
    count(*) filter (where tur = 'bitti') as biten,
    count(*) filter (where tur = 'birak') as birakilan,
    round(avg((veri->>'sira')::numeric) filter (where tur = 'bitti' and (veri->>'sira')::numeric > 0), 1) as ort_sira,
    round((percentile_cont(0.5) within group (order by (veri->>'yuzde')::numeric) filter (where tur = 'birak'))::numeric) as birakma_yeri
  from public.kayit_olay where tur in ('basla', 'bitti', 'birak') and coalesce(veri->>'b', '') <> '' group by 1, 2),
s as (select id, no from unnest(array['k1','k2','k3','k4','p1','p2','p3','p4','s1','s2','s3','z1','z2','z3','c1','c2','c3','u1','u2','u3','t1','t2','e1','e2','e3']) with ordinality as x(id, no))
select b.yer, s.no, b.bolum, b.gelen, b.gecen, b.ilkte_gecen, b.gecis_denemesi, b.yaris, b.biten, b.birakilan, b.yaris - b.biten - b.birakilan as donmeyen, b.birakma_yeri, b.ort_sira,
  round(100.0 * lead(b.gelen) over (partition by b.yer order by s.no) / nullif(b.gelen, 0)) as sonraki_yuzde
from b join s on s.id = b.bolum order by b.yer, s.no;

-- Oyundan en son nerede çıkıldı
create or replace view rapor.cikis as
select yer, veri->>'ekran' as ekran, coalesce(veri->>'b', veri->>'son', '') as bolum, (veri->>'sonOk')::numeric as gorev, count(*) as n, round(avg((veri->>'yaris')::numeric), 1) as yaris, round(avg((veri->>'sn')::numeric)) as sn
from public.kayit_olay where tur = 'cikis' group by 1, 2, 3, 4 order by n desc;

-- Gün gün: açılış, yeni oyuncu, ertesi gün dönen
create or replace view rapor.gun as
with g as (select yer, (at at time zone 'Europe/Istanbul')::date as gun,
    count(*) as acilis, count(*) filter (where veri ? 'gunilk') as oyuncu, count(*) filter (where veri ? 'ilk' and not eski) as yeni,
    count(*) filter (where veri ? 'gunilk' and (veri->>'gun')::numeric = 1 and not eski) as d1, count(*) filter (where veri ? 'gunilk' and (veri->>'gun')::numeric = 7 and not eski) as d7,
    round((percentile_cont(0.5) within group (order by (veri->>'sure')::numeric))::numeric, 1) as acilis_sn
  from public.kayit_olay where tur = 'acilis' group by 1, 2)
select g.*, round(100.0 * g.d1 / nullif(o.yeni, 0)) as d1_yuzde from g left join g o on o.yer = g.yer and o.gun = g.gun - 1 order by g.yer, g.gun desc;

-- Telefon türüne göre akıcılık
create or replace view rapor.akicilik as
select yer, cihaz, os, ekran, veri->>'h' as harita, veri->>'kal' as kalite, count(*) as yaris, round(avg((veri->>'fps')::numeric)) as fps, round(avg((veri->>'enk')::numeric)) as en_kotu, round(avg((veri->>'tk')::numeric), 1) as takilma, count(*) filter (where (veri->>'fps')::numeric < 45) as yavas
from public.kayit_olay where tur in ('bitti', 'birak') and veri ? 'fps' group by 1, 2, 3, 4, 5, 6 order by fps;

create or replace view rapor.hata as
select yer, tur, coalesce(veri->>'m', 'Oyun kendiliğinden kapandı') as yazi, veri->>'nerede' as nerede, coalesce(veri->>'b', '') as bolum, count(*) as n, string_agg(distinct cihaz || ' ' || os, ', ') as cihazlar, max(surum) as surum, max(at) as son
from public.kayit_olay where tur in ('hata', 'cokme') group by 1, 2, 3, 4, 5 order by n desc;

-- Görevler: hedefin kaçta kaldığı. az_kala: hedefin en az dörtte üçüne gelip yapamayan yarışlar
create or replace view rapor.gorev as
select yer, veri->>'b' as bolum, veri->>'gt' as gorev, max((veri->>'gh')::numeric) as hedef, count(*) as yaris, count(*) filter (where (veri->>'ok')::numeric = 1) as yapilan,
  round((percentile_cont(0.5) within group (order by (veri->>'gv')::numeric))::numeric) as ortanca, max((veri->>'gv')::numeric) as en_cok,
  count(*) filter (where (veri->>'ok')::numeric = 0 and (veri->>'gv')::numeric >= 0.75 * (veri->>'gh')::numeric) as az_kala
from public.kayit_olay where tur = 'bitti' and veri ? 'gv' and coalesce(veri->>'b', '') <> '' group by 1, 2, 3 order by 1, 2;
