-- senior_name er det familien kaller henne («Mamma»). own_name er det hun heter («Bjørg»),
-- og brukes i SMS til naboer og, hvis familien ikke velger noe annet, på hennes egen telefon.
alter table public.circles add column own_name text check (char_length(own_name) between 1 and 40);
update public.circles set own_name = senior_name;
alter table public.circles alter column own_name set not null;
-- Familien velger hvilket av navnene som står på hennes telefon.
alter table public.circles add column greet_label boolean not null default false;

drop function public.create_circle(text, text, time, time, time, text, text, text);
create function public.create_circle(p_my_name text, p_own_name text, p_senior_name text, p_morning time, p_deadline time, p_alert time,
  p_senior_phone text default null, p_neighbour_name text default null, p_neighbour_phone text default null, p_greet_label boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare c uuid; u uuid := private.uid();
begin
  perform private.check_times(p_morning, p_deadline, p_alert);
  if exists (select 1 from public.members where user_id = u) or exists (select 1 from public.circles where senior_id = u)
    then raise exception 'allerede_koblet'; end if;
  insert into public.circles (own_name, senior_name, morning, deadline, grace_minutes, senior_phone, neighbour_name, neighbour_phone, greet_label)
    values (trim(p_own_name), coalesce(nullif(trim(p_senior_name),''), trim(p_own_name)), p_morning, p_deadline, extract(epoch from p_alert - p_deadline)::int / 60,
      nullif(trim(p_senior_phone),''), nullif(trim(p_neighbour_name),''), nullif(trim(p_neighbour_phone),''), coalesce(p_greet_label, false))
    returning id into c;
  insert into public.members (user_id, circle_id, name, joined_at) values (u, c, trim(p_my_name), private.app_now());
end $$;

create function public.set_names(p_own_name text, p_senior_name text, p_greet_label boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.circles set own_name = trim(p_own_name), senior_name = coalesce(nullif(trim(p_senior_name),''), trim(p_own_name)), greet_label = coalesce(p_greet_label, false)
  where id = (private.family_circle()).id;
end $$;

create or replace function public.get_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.uid(); f uuid := (select circle_id from public.members where user_id = u); on_ boolean := (select sms_on from private.settings); c public.circles;
begin
  select * into c from public.circles x where x.senior_id = u or x.id = f limit 1;
  return private.base_state() || jsonb_build_object('callButton', coalesce(c.call_button, false),
      'pausedFrom', case when c.paused_until >= private.local_day(c.tz) then c.paused_from end)
    || case when c.id is null then '{}'::jsonb when f is null then jsonb_build_object('seniorName', case when c.greet_label then c.senior_name else c.own_name end)
      else jsonb_build_object('ownName', c.own_name, 'greetLabel', c.greet_label, 'smsReady', on_,
      'smsContacts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'phone', phone) order by created_at), '[]') from public.sms_contacts where circle_id = f)) end;
end $$;

create or replace function public.add_sms_contact(p_name text, p_phone text) returns text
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
  if (select count(*) from public.sms_outbox where circle_id = c.id and kind = 'intro' and created_at > private.app_now() - interval '1 day') >= 6
    or (select count(*) from public.sms_outbox where kind = 'intro' and created_at > private.app_now() - interval '1 day') >= 300 then return 'prov_senere'; end if;
  insert into public.sms_contacts (circle_id, name, phone) values (c.id, trim(p_name), n);
  select name into f from public.members where user_id = auth.uid();
  insert into public.sms_outbox (circle_id, kind, phone, body, created_at) values (c.id, 'intro', n,
    f || ' har lagt deg til i appen Alt bra. Du får SMS hvis ' || c.own_name || ' ikke svarer en dag. Si fra til ' || f || ' hvis du ikke vil.', private.app_now());
  return 'ok';
end $$;

create or replace function private.alert_sms() returns trigger language plpgsql security definer set search_path = '' as $$
declare k text; t text; n text;
begin
  if not (select sms_on from private.settings) then return new; end if;
  select own_name into n from public.circles where id = new.circle_id;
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
revoke execute on function public.create_circle, public.set_names, public.get_state, public.add_sms_contact from public, anon, authenticated;
grant execute on function public.create_circle, public.set_names, public.get_state, public.add_sms_contact to authenticated;
