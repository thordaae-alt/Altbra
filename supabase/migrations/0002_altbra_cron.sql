-- Gjelder bare Supabase-prosjektet Altbra (scnizxmjlcqhovzrocis).
create extension if not exists pg_cron;
create extension if not exists pg_net;
-- Hemmeligheten lages i databasen og vises aldri til noen.
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'altbra_cron_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'altbra_cron_secret');
  end if;
end $$;
create function public.server_check_secret(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'altbra_cron_secret' and decrypted_secret = p_secret) $$;
revoke execute on function public.server_check_secret from public, anon, authenticated;
grant execute on function public.server_check_secret to service_role;
select cron.schedule('altbra-varsler', '* * * * *', $$
  select net.http_post(
    url := 'https://scnizxmjlcqhovzrocis.supabase.co/functions/v1/send-varsler',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'altbra_cron_secret')),
    timeout_milliseconds := 50000)
$$);
