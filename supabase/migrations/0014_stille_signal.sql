-- 1) Ett abonnement: opptil fire å følge, og opptil ti pårørende rundt hver.
create or replace function public.create_circle(p_my_name text, p_own_name text, p_senior_name text, p_morning time, p_deadline time, p_alert time,
  p_senior_phone text default null, p_neighbour_name text default null, p_neighbour_phone text default null, p_greet_label boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c uuid; u uuid := private.uid();
begin
  perform private.check_times(p_morning, p_deadline, p_alert);
  if exists (select 1 from public.circles where senior_id = u) then raise exception 'allerede_koblet'; end if;
  if (select count(*) from public.members where user_id = u) >= 4 then raise exception 'for_mange'; end if;
  -- Den første er med i abonnementet. Å sette opp flere låses opp én gang.
  if (select pay_on from private.settings) and exists (select 1 from public.members where user_id = u and owner) and not private.has_flere(u) then raise exception 'mangler_flere'; end if;
  insert into public.circles (own_name, senior_name, morning, deadline, grace_minutes, senior_phone, neighbour_name, neighbour_phone, greet_label)
    values (trim(p_own_name), coalesce(nullif(trim(p_senior_name),''), trim(p_own_name)), p_morning, p_deadline, extract(epoch from p_alert - p_deadline)::int / 60,
      nullif(trim(p_senior_phone),''), nullif(trim(p_neighbour_name),''), nullif(trim(p_neighbour_phone),''), coalesce(p_greet_label, false))
    returning id into c;
  insert into public.members (user_id, circle_id, name, joined_at, owner) values (u, c, trim(p_my_name), private.app_now(), true);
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
    perform 1 from public.circles where id = k.circle_id for update;
    if (select count(*) from public.members where user_id = u) >= 4 then return 'for_mange'; end if;
    if (select count(*) from public.members where circle_id = k.circle_id) >= 10 then return 'familien_full'; end if;
    insert into public.members (user_id, circle_id, name, joined_at) values (u, k.circle_id, trim(p_name), private.app_now());
  end if;
  delete from public.pairing_codes where code = k.code;
  return 'ok';
end $$;

-- 2) Nye tider skal aldri gi falsk alarm, og aldri skjule en ekte. De tas i bruk når dagens svar er gitt,
--    under en pause, eller når verken den gamle fristen eller det nye spørsmålet har vært ennå.
create function private.times_ready(c public.circles) returns boolean language sql stable set search_path = '' as $$
  select c.next_times is not null and (c.senior_id is null
    or exists (select 1 from public.checkins k where k.circle_id = c.id and k.day = private.local_day(c.tz))
    or coalesce(private.local_day(c.tz) between c.paused_from and c.paused_until, false)
    or ((private.app_now() at time zone c.tz)::time < (c.next_times->>'morning')::time
      and (private.app_now() < private.deadline_at(c) or not private.is_active(c)))) $$;
create or replace function private.apply_times(p_circle uuid) returns void language sql set search_path = '' as $$
  update public.circles c set morning = (next_times->>'morning')::time, deadline = (next_times->>'deadline')::time,
    grace_minutes = extract(epoch from (next_times->>'alert')::time - (next_times->>'deadline')::time)::int / 60, next_times = null
  where id = p_circle and private.times_ready(c) $$;

-- 3) Stille signal: telefonen til den som bor alene henter endringer selv, uten lyd og uten at noe vises.
alter table public.circles add column nudge_at timestamptz, add column nudged_at timestamptz;
create function private.mark_nudge() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.senior_id is not null and (
    (new.next_times is not null and new.next_times is distinct from old.next_times)
    or (new.paused_from, new.paused_until, new.senior_name, new.own_name, new.greet_label, new.lapse_notice, new.resumed_at)
      is distinct from (old.paused_from, old.paused_until, old.senior_name, old.own_name, old.greet_label, old.lapse_notice, old.resumed_at))
    then new.nudge_at := private.app_now(); end if;
  return new;
end $$;
create trigger mark_nudge before update on public.circles for each row execute function private.mark_nudge();

create function public.server_claim_nudges() returns table (token text) language sql security definer set search_path = '' as $$
  -- Apple lover ikke at stille signaler kommer fram. Venter nye tider fortsatt, prøver vi igjen hver tredje time.
  with c as (update public.circles x set nudge_at = null, nudged_at = private.app_now() where senior_id is not null
    and (nudge_at is not null or (private.times_ready(x) and coalesce(nudged_at < private.app_now() - interval '3 hours', true))) returning senior_id)
  select t.token from c join public.push_tokens t on t.user_id = c.senior_id $$;
-- Som heartbeat, men uten å si at noen har brukt telefonen.
-- Svarer med de nye tidene i samme kall, så telefonen ikke kan ende med gamle påminnelser fordi nettet falt ut midt i.
create function public.sync_times() returns jsonb language plpgsql security definer set search_path = '' as $$
begin perform private.apply_times((select id from public.circles where senior_id = private.uid())); return public.get_state()::jsonb; end $$;
revoke execute on function public.server_claim_nudges(), public.sync_times() from public, anon, authenticated;
grant execute on function public.server_claim_nudges() to service_role;
grant execute on function public.sync_times() to authenticated;
revoke execute on function private.mark_nudge(), private.apply_times(uuid), private.times_ready(public.circles) from public, anon, authenticated;
