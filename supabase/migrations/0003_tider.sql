-- Pårørende velger når mamma får første beskjed, når hun påminnes og når de selv varsles.
-- Nye tider ligger i «next_times» til mammas telefon har hentet dem. Ellers kunne familien
-- blitt varslet før hun hadde fått påminnelsen.
alter table public.circles add column morning time not null default '08:00', add column next_times jsonb;

create function private.check_times(m time, d time, a time) returns void language plpgsql immutable set search_path = '' as $$
begin
  if m is null or d is null or a is null or m < '05:00' or a > '23:00' or d < m or a < d + interval '15 minutes' or a > d + interval '4 hours'
    then raise exception 'ugyldig_tid'; end if;
end $$;

create function private.apply_times(p_circle uuid) returns void language sql set search_path = '' as $$
  update public.circles set morning = (next_times->>'morning')::time, deadline = (next_times->>'deadline')::time,
    grace_minutes = extract(epoch from (next_times->>'alert')::time - (next_times->>'deadline')::time)::int / 60, next_times = null
  where id = p_circle and next_times is not null $$;

drop function public.set_deadline(time);
create function public.set_times(p_morning time, p_deadline time, p_alert time) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.family_circle();
begin
  perform private.check_times(p_morning, p_deadline, p_alert);
  update public.circles set next_times = jsonb_build_object('morning', p_morning, 'deadline', p_deadline, 'alert', p_alert) where id = c.id;
  if c.senior_id is null then perform private.apply_times(c.id); end if;
end $$;

drop function public.create_circle(text, text, time, text, text, text);
create function public.create_circle(p_my_name text, p_senior_name text, p_morning time, p_deadline time, p_alert time,
  p_senior_phone text default null, p_neighbour_name text default null, p_neighbour_phone text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c uuid; u uuid := private.uid();
begin
  perform private.check_times(p_morning, p_deadline, p_alert);
  if exists (select 1 from public.members where user_id = u) or exists (select 1 from public.circles where senior_id = u)
    then raise exception 'allerede_koblet'; end if;
  insert into public.circles (senior_name, morning, deadline, grace_minutes, senior_phone, neighbour_name, neighbour_phone)
    values (trim(p_senior_name), p_morning, p_deadline, extract(epoch from p_alert - p_deadline)::int / 60,
      nullif(trim(p_senior_phone),''), nullif(trim(p_neighbour_name),''), nullif(trim(p_neighbour_phone),''))
    returning id into c;
  insert into public.members (user_id, circle_id, name, joined_at) values (u, c, trim(p_my_name), private.app_now());
end $$;

create or replace function public.heartbeat(p_battery int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  update public.circles set last_seen_at = private.app_now(), battery = coalesce(p_battery, battery) where senior_id = private.uid() returning id into c;
  perform private.apply_times(c);
end $$;

create or replace function public.get_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.uid(); c public.circles; r text; d date; k public.checkins; a public.alerts; s text; dl timestamptz;
begin
  select * into c from public.circles where senior_id = u; r := 'senior';
  if c.id is null then
    select x.* into c from public.circles x join public.members m on m.circle_id = x.id where m.user_id = u; r := 'family';
  end if;
  if c.id is null then return jsonb_build_object('role', null); end if;
  d := private.local_day(c.tz); dl := private.deadline_at(c);
  select * into k from public.checkins where circle_id = c.id and day = d;
  select * into a from public.alerts where circle_id = c.id and day = d;
  s := case
    when k.day is not null then 'ok'
    when c.senior_id is null then 'ikke_koblet'
    when not private.is_active(c) then 'pause'
    when private.app_now() < dl then 'venter'
    when private.app_now() < dl + make_interval(mins => c.grace_minutes) then 'paminnet'
    else 'ikke_svart' end;
  return jsonb_build_object('role', r, 'status', s, 'day', d, 'seniorName', c.senior_name,
    'morning', to_char(c.morning, 'HH24.MI'), 'deadline', to_char(c.deadline, 'HH24.MI'),
    'alertAt', to_char(c.deadline + make_interval(mins => c.grace_minutes), 'HH24.MI'), 'timesPending', c.next_times is not null,
    'pausedUntil', case when c.paused_until >= d then c.paused_until end,
    'checkedAt', to_char(k.at at time zone c.tz, 'HH24.MI'),
    'canUndo', coalesce(k.at > private.app_now() - interval '10 minutes', false),
    'family', (select coalesce(jsonb_agg(name order by joined_at), '[]') from public.members where circle_id = c.id),
    'greeting', c.greeting, 'greetingFrom', c.greeting_from)
  || case when r = 'senior' then '{}'::jsonb else jsonb_build_object(
    'me', (select name from public.members where user_id = u),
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

revoke execute on function public.set_times, public.create_circle from public, anon, authenticated;
grant execute on function public.set_times, public.create_circle to authenticated;
