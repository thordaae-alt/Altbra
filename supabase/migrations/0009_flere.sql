-- En pårørende kan følge flere, for eksempel mormor og farmor. Hver har sin egen krets, og kretsene ser aldri hverandre.
-- Appen sier hvem en forespørsel gjelder i headeren «x-circle». Den gir aldri tilgang i seg selv: medlemskapet sjekkes alltid.
alter table public.members drop constraint members_pkey;
alter table public.members add primary key (user_id, circle_id);

create function private.wanted() returns uuid language plpgsql stable set search_path = '' as $$
begin return (nullif(current_setting('request.headers', true), '')::json->>'x-circle')::uuid;
exception when others then return null; end $$;

create or replace function private.family_circle() returns public.circles language plpgsql stable set search_path = '' as $$
declare c public.circles; w uuid := private.wanted(); u uuid := private.uid();
begin
  -- Er det flere å velge mellom, må det sies hvem det gjelder. Vi gjetter aldri.
  if w is null and (select count(*) from public.members where user_id = u) > 1 then raise exception 'velg_person'; end if;
  select x.* into c from public.circles x join public.members m on m.circle_id = x.id where m.user_id = u and (w is null or x.id = w);
  if c.id is null then raise exception 'ikke_tilgang'; end if;
  return c;
end $$;
create function private.pick_circle(u uuid) returns public.circles language plpgsql stable set search_path = '' as $$
declare c public.circles; w uuid := private.wanted();
begin
  select * into c from public.circles where senior_id = u;
  if c.id is null then
    select x.* into c from public.circles x join public.members m on m.circle_id = x.id where m.user_id = u
      order by coalesce(x.id = w, false) desc, m.joined_at, x.id limit 1;
  end if;
  return c;
end $$;
-- Statusen regnes ut fra klokken, ikke fra om varselet er sendt. Da viser appen riktig selv om et varsel feiler.
create function private.status_of(c public.circles) returns text language sql stable set search_path = '' as $$
  select case
    when exists (select 1 from public.checkins k where k.circle_id = c.id and k.day = private.local_day(c.tz)) then 'ok'
    when c.senior_id is null then 'ikke_koblet'
    when not private.is_active(c) then 'pause'
    when private.app_now() < private.deadline_at(c) then 'venter'
    when private.app_now() < private.deadline_at(c) + make_interval(mins => c.grace_minutes) then 'paminnet'
    else 'ikke_svart' end $$;


create or replace function private.base_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.uid(); c public.circles; r text; d date; k public.checkins; a public.alerts; s text;
begin
  c := private.pick_circle(u); r := case when c.senior_id = u then 'senior' else 'family' end;
  if c.id is null then return jsonb_build_object('role', null); end if;
  d := private.local_day(c.tz);
  select * into k from public.checkins where circle_id = c.id and day = d;
  select * into a from public.alerts where circle_id = c.id and day = d;
  s := private.status_of(c);
  return jsonb_build_object('role', r, 'status', s, 'day', d, 'seniorName', c.senior_name,
    'morning', to_char(c.morning, 'HH24.MI'), 'deadline', to_char(c.deadline, 'HH24.MI'),
    'alertAt', to_char(c.deadline + make_interval(mins => c.grace_minutes), 'HH24.MI'), 'timesPending', c.next_times is not null,
    'pausedUntil', case when c.paused_until >= d then c.paused_until end,
    'checkedAt', to_char(k.at at time zone c.tz, 'HH24.MI'),
    'canUndo', coalesce(k.at > private.app_now() - interval '10 minutes', false),
    'family', (select coalesce(jsonb_agg(name order by joined_at), '[]') from public.members where circle_id = c.id),
    'greeting', c.greeting, 'greetingFrom', c.greeting_from)
  || case when r = 'senior' then '{}'::jsonb else jsonb_build_object(
    'me', (select name from public.members where user_id = u and circle_id = c.id),
    'times', jsonb_build_object(
      'morning', to_char(coalesce((c.next_times->>'morning')::time, c.morning), 'HH24.MI'),
      'deadline', to_char(coalesce((c.next_times->>'deadline')::time, c.deadline), 'HH24.MI'),
      'alert', to_char(coalesce((c.next_times->>'alert')::time, c.deadline + make_interval(mins => c.grace_minutes)), 'HH24.MI')),
    'seniorPhone', c.senior_phone, 'neighbourName', c.neighbour_name, 'neighbourPhone', c.neighbour_phone,
    'handledBy', a.handled_by,
    'lastAnswer', (select to_char(at at time zone c.tz, 'DD.MM "kl." HH24.MI') from public.checkins where circle_id = c.id and day < d order by day desc limit 1),
    'phone', case when s = 'ikke_svart' then jsonb_build_object('seen', to_char(c.last_seen_at at time zone c.tz, 'DD.MM "kl." HH24.MI'), 'battery', c.battery) end,
    'days', (select jsonb_agg(jsonb_build_object('day', g::date, 'at', to_char(x.at at time zone c.tz, 'HH24.MI'), 'late', x.late) order by g)
      from generate_series(d - 6, d, interval '1 day') g left join public.checkins x on x.circle_id = c.id and x.day = g::date)) end;
end $$;

create or replace function public.get_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.uid(); c public.circles := private.pick_circle(u);
begin
  if c.id is null then return jsonb_build_object('role', null); end if;
  return private.base_state() || jsonb_build_object('callButton', c.call_button,
      'pausedFrom', case when c.paused_until >= private.local_day(c.tz) then c.paused_from end)
    || case when c.senior_id is not distinct from u then jsonb_build_object('seniorName', case when c.greet_label then c.senior_name else c.own_name end)
      else jsonb_build_object('circleId', c.id, 'ownName', c.own_name, 'greetLabel', c.greet_label, 'smsReady', (select sms_on from private.settings),
      'smsContacts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'phone', phone) order by created_at), '[]') from public.sms_contacts where circle_id = c.id),
      -- Alle denne pårørende følger, i den rekkefølgen de ble lagt til.
      'people', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.senior_name, 'status', private.status_of(x),
          'checkedAt', (select to_char(k.at at time zone x.tz, 'HH24.MI') from public.checkins k where k.circle_id = x.id and k.day = private.local_day(x.tz)),
          'deadline', to_char(x.deadline, 'HH24.MI'), 'pausedUntil', case when private.local_day(x.tz) between x.paused_from and x.paused_until then x.paused_until end,
          'handledBy', (select a.handled_by from public.alerts a where a.circle_id = x.id and a.day = private.local_day(x.tz))) order by m.joined_at, x.id)
        from public.members m join public.circles x on x.id = m.circle_id where m.user_id = u)) end;
end $$;

create or replace function public.send_greeting(p_text text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.family_circle();
begin
  update public.circles set greeting = nullif(trim(p_text), ''), greeting_from = (select name from public.members where user_id = auth.uid() and circle_id = c.id) where id = c.id;
end $$;

drop function public.create_circle(text, text, text, time, time, time, text, text, text, boolean);


create function public.create_circle(p_my_name text, p_own_name text, p_senior_name text, p_morning time, p_deadline time, p_alert time,
  p_senior_phone text default null, p_neighbour_name text default null, p_neighbour_phone text default null, p_greet_label boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c uuid; u uuid := private.uid();
begin
  perform private.check_times(p_morning, p_deadline, p_alert);
  if exists (select 1 from public.circles where senior_id = u) then raise exception 'allerede_koblet'; end if;
  if (select count(*) from public.members where user_id = u) >= 8 then raise exception 'for_mange'; end if;
  insert into public.circles (own_name, senior_name, morning, deadline, grace_minutes, senior_phone, neighbour_name, neighbour_phone, greet_label)
    values (trim(p_own_name), coalesce(nullif(trim(p_senior_name),''), trim(p_own_name)), p_morning, p_deadline, extract(epoch from p_alert - p_deadline)::int / 60,
      nullif(trim(p_senior_phone),''), nullif(trim(p_neighbour_name),''), nullif(trim(p_neighbour_phone),''), coalesce(p_greet_label, false))
    returning id into c;
  insert into public.members (user_id, circle_id, name, joined_at) values (u, c, trim(p_my_name), private.app_now());
  return c;
end $$;

create or replace function public.join_with_code(p_code text, p_name text, p_consent boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare k public.pairing_codes; u uuid := private.uid();
begin
  if exists (select 1 from public.circles where senior_id = u) then return 'allerede_koblet'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  if (select count(*) from public.code_attempts where user_id = u and at > private.app_now() - interval '15 minutes') >= 5
    then return 'for_mange_forsok'; end if;
  select * into k from public.pairing_codes where code = p_code and expires_at > private.app_now() for update;
  if k.code is null then
    insert into public.code_attempts values (u, private.app_now());
    return 'feil_kode';
  end if;
  if k.role = 'senior' then
    if exists (select 1 from public.members where user_id = u) then return 'allerede_koblet'; end if;
    if not coalesce(p_consent, false) then return 'mangler_samtykke'; end if;
    update public.circles set senior_id = u, consent_at = private.app_now(), last_seen_at = private.app_now(), battery = null where id = k.circle_id;
    perform private.notify_family(k.circle_id, 'Koblet sammen', (select senior_name from public.circles where id = k.circle_id) || ' har sagt ja og er koblet til.');
  else
    if exists (select 1 from public.members where user_id = u and circle_id = k.circle_id) then return 'allerede_koblet'; end if;
    if (select count(*) from public.members where user_id = u) >= 8 then return 'for_mange'; end if;
    insert into public.members (user_id, circle_id, name, joined_at) values (u, k.circle_id, trim(p_name), private.app_now());
  end if;
  delete from public.pairing_codes where code = k.code;
  return 'ok';
end $$;

create or replace function public.take_alert() returns void
language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.family_circle(); n text;
begin
  select name into n from public.members where user_id = auth.uid() and circle_id = c.id;
  update public.alerts set handled_by = n where circle_id = c.id and day = private.local_day(c.tz) and handled_by is null;
  if found then
    insert into public.outbox (user_id, title, body, created_at)
      select user_id, n || ' følger opp', n || ' tar kontakt med ' || c.senior_name || '.', private.app_now()
      from public.members where circle_id = c.id and user_id <> auth.uid();
  end if;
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
  select name into f from public.members where user_id = auth.uid() and circle_id = c.id;
  insert into public.sms_outbox (circle_id, kind, phone, body, created_at) values (c.id, 'intro', n,
    f || ' har lagt deg til i appen Alt bra. Du får SMS hvis ' || c.own_name || ' ikke svarer en dag. Si fra til ' || f || ' hvis du ikke vil.', private.app_now());
  return 'ok';
end $$;

create or replace function public.leave_circle() returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.uid(); c public.circles;
begin
  select * into c from public.circles where senior_id = u;
  if c.id is not null then
    update public.circles set senior_id = null, consent_at = null, battery = null, last_seen_at = null where id = c.id;
    delete from public.checkins where circle_id = c.id;
    delete from public.alerts where circle_id = c.id;
    perform private.notify_family(c.id, c.senior_name || ' har koblet fra', 'Dere får ikke lenger beskjed når ' || c.senior_name || ' svarer.');
  else
    c := private.family_circle();
    delete from public.members where user_id = u and circle_id = c.id;
    delete from public.circles x where x.id = c.id and not exists (select 1 from public.members m where m.circle_id = x.id);
  end if;
  -- Følger man fortsatt noen, må varslene om dem komme fram.
  if not exists (select 1 from public.members where user_id = u) then delete from public.push_tokens where user_id = u; end if;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.create_circle, public.join_with_code, public.get_state, public.take_alert, public.send_greeting, public.add_sms_contact, public.leave_circle from public, anon, authenticated;
grant execute on function public.create_circle, public.join_with_code, public.get_state, public.take_alert, public.send_greeting, public.add_sms_contact, public.leave_circle to authenticated;
