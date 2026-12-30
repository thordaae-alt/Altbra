-- SMS til søsken, naboer og andre uten appen. Skjult og avslått til private.settings.sms_on er satt.
create table private.settings (one boolean primary key default true check (one), sms_on boolean not null default false);
insert into private.settings default values;
create table public.sms_contacts (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  phone text not null check (phone ~ '^\+47[49][0-9]{7}$'),
  created_at timestamptz not null default now(),
  unique (circle_id, phone)
);
create table public.sms_outbox (
  id bigint generated always as identity primary key,
  circle_id uuid references public.circles on delete cascade,
  kind text not null check (kind in ('intro','varsel','svart')),
  phone text not null, body text not null,
  created_at timestamptz not null, claimed_at timestamptz, attempts int not null default 0, sent_at timestamptz
);
create index on public.sms_outbox (created_at);
alter table public.sms_contacts enable row level security;
alter table public.sms_outbox enable row level security;
revoke all on public.sms_contacts, public.sms_outbox from anon, authenticated;
alter table public.alerts add column sms_state int not null default 0; -- 0 ingen, 1 varslet, 2 avblåst

create function public.add_sms_contact(p_name text, p_phone text) returns text
language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.family_circle(); f text; n text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
begin
  if not (select sms_on from private.settings) then return 'ikke_klar'; end if;
  if c.senior_id is null then return 'ikke_koblet'; end if;
  n := regexp_replace(n, '^(\+47|0047)?([49][0-9]{7})$', '+47\2');
  if n !~ '^\+47[49][0-9]{7}$' then return 'ugyldig_nummer'; end if;
  perform 1 from public.circles where id = c.id for update;
  if exists (select 1 from public.sms_contacts where circle_id = c.id and phone = n) then return 'finnes'; end if;
  if (select count(*) from public.sms_contacts where circle_id = c.id) >= 4 then return 'for_mange'; end if;
  -- Bremser mot misbruk. Gjelder bare velkomst-SMS, aldri varsler.
  if (select count(*) from public.sms_outbox where circle_id = c.id and kind = 'intro' and created_at > private.app_now() - interval '1 day') >= 6
    or (select count(*) from public.sms_outbox where kind = 'intro' and created_at > private.app_now() - interval '1 day') >= 300 then return 'prov_senere'; end if;
  insert into public.sms_contacts (circle_id, name, phone) values (c.id, trim(p_name), n);
  select name into f from public.members where user_id = auth.uid();
  insert into public.sms_outbox (circle_id, kind, phone, body, created_at) values (c.id, 'intro', n,
    f || ' har lagt deg til i appen Alt bra. Du får SMS hvis ' || c.senior_name || ' ikke svarer en dag. Si fra til ' || f || ' hvis du ikke vil.', private.app_now());
  return 'ok';
end $$;
create function public.remove_sms_contact(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin delete from public.sms_contacts where id = p_id and circle_id = (private.family_circle()).id; end $$;

create function private.alert_sms() returns trigger language plpgsql security definer set search_path = '' as $$
declare k text; t text; n text;
begin
  if not (select sms_on from private.settings) then return new; end if;
  select senior_name into n from public.circles where id = new.circle_id;
  if new.sms_state = 0 and new.notified > 0 and new.resolved_at is null then
    new.sms_state := 1; k := 'varsel'; t := n || ' har ikke svart i Alt bra i dag. Ring gjerne og hør om alt er bra. Haster det, ring 113.';
  elsif new.sms_state = 1 and new.resolved_at is not null then
    new.sms_state := 2; k := 'svart'; t := n || ' har svart nå, og alt er bra.';
  end if;
  if k is not null then
    insert into public.sms_outbox (circle_id, kind, phone, body, created_at)
      select new.circle_id, k, phone, t, private.app_now() from public.sms_contacts where circle_id = new.circle_id;
  end if;
  return new;
end $$;
create trigger alert_sms before update on public.alerts for each row execute function private.alert_sms();

create or replace function public.get_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.uid(); f uuid := (select circle_id from public.members where user_id = u); on_ boolean := (select sms_on from private.settings);
begin
  return private.base_state() || jsonb_build_object('callButton', coalesce((select c.call_button from public.circles c where c.senior_id = u or c.id = f limit 1), false))
    || case when f is null then '{}'::jsonb else jsonb_build_object('smsReady', on_,
      'smsContacts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'phone', phone) order by created_at), '[]') from public.sms_contacts where circle_id = f)) end;
end $$;

create function public.server_claim_sms() returns table (id bigint, phone text, body text)
language sql security definer set search_path = '' as $$
  delete from public.sms_outbox where created_at < private.app_now() - interval '7 days';
  update public.sms_outbox o set claimed_at = private.app_now(), attempts = attempts + 1
    where o.id in (select q.id from public.sms_outbox q where q.sent_at is null and q.attempts < 5 and q.created_at > private.app_now() - interval '2 hours'
      and (q.claimed_at is null or q.claimed_at < private.app_now() - interval '2 minutes') order by q.kind = 'intro', q.id limit 50 for update skip locked)
    returning o.id, o.phone, o.body $$;
create function public.server_sms_sent(p_ids bigint[]) returns void language sql security definer set search_path = '' as $$
  update public.sms_outbox set sent_at = private.app_now() where id = any(p_ids) $$;

revoke execute on function public.add_sms_contact, public.remove_sms_contact, public.get_state, public.server_claim_sms, public.server_sms_sent from public, anon, authenticated;
grant execute on function public.add_sms_contact, public.remove_sms_contact, public.get_state to authenticated;
grant execute on function public.server_claim_sms, public.server_sms_sent to service_role;
