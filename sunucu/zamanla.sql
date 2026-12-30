-- her gece 03:10 (UTC): eski kayıtları sil
create extension if not exists pg_cron;
select cron.schedule('kayit-temizle', '10 3 * * *', 'select public.kayit_temizle()');
