-- Alt bra? Database. Klientene har ingen direkte tilgang til tabellene, bare til funksjonene nederst.
create schema if not exists private;
revoke all on schema private from public;

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  senior_name text not null check (char_length(senior_name) between 1 and 40),
  senior_phone text check (char_length(senior_phone) <= 20),
  neighbour_name text check (char_length(neighbour_name) <= 40),
  neighbour_phone text check (char_length(neighbour_phone) <= 20),
  tz text not null default 'Europe/Oslo',
  deadline time not null default '10:00',
  grace_minutes int not null default 30 check (grace_minutes between 10 and 240),
  paused_until date,
  senior_id uuid unique,
  consent_at timestamptz,
  battery int check (battery between 0 and 100),
  last_seen_at timestamptz,
  greeting text check (char_length(greeting) <= 200),
  greeting_from text,
  created_at timestamptz not null default now()
);
create table public.members (
  user_id uuid primary key,
  circle_id uuid not null references public.circles on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  joined_at timestamptz not null default now()
);
create index on public.members (circle_id);
create table public.push_tokens (
  token text primary key,
  user_id uuid not null,
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);
create table public.pairing_codes (
  code text primary key,
  circle_id uuid not null references public.circles on delete cascade,
  role text not null check (role in ('senior','family')),
  expires_at timestamptz not null
);
create table public.code_attempts (user_id uuid not null, at timestamptz not null default now());
create index on public.code_attempts (user_id, at);
create table public.checkins (
  circle_id uuid not null references public.circles on delete cascade,
  day date not null,
  at timestamptz not null,
  late boolean not null default false,
  primary key (circle_id, day)
);
create table public.alerts (
  circle_id uuid not null references public.circles on delete cascade,
  day date not null,
  handled_by text,
  notified int not null default 0,
  last_notified_at timestamptz,
  resolved_at timestamptz,
  primary key (circle_id, day)
);
create table public.outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  title text not null,
  body text not null,
  created_at timestamptz not null,
  claimed_at timestamptz,
  attempts int not null default 0,
  sent_at timestamptz
);
create index on public.outbox (created_at) where sent_at is null;

alter table public.circles enable row level security;
alter table public.members enable row level security;
alter table public.push_tokens enable row level security;
alter table public.pairing_codes enable row level security;
alter table public.code_attempts enable row level security;
alter table public.checkins enable row level security;
alter table public.alerts enable row level security;
alter table public.outbox enable row level security;
revoke all on all tables in schema public from anon, authenticated;

create function private.app_now() returns timestamptz language sql stable as $$ select now() $$;
create function private.local_day(tz text) returns date language sql stable as $$ select (private.app_now() at time zone tz)::date $$;
create function private.deadline_at(c public.circles) returns timestamptz language sql stable as $$
  select (private.local_day(c.tz) + c.deadline) at time zone c.tz $$;
create function private.is_active(c public.circles) returns boolean language sql stable as $$
  select c.senior_id is not null and c.consent_at is not null
    and (c.paused_until is null or private.local_day(c.tz) > c.paused_until)
    and c.consent_at < private.deadline_at(c) $$;

create function private.uid() returns uuid language plpgsql stable as $$
begin
  if auth.uid() is null then raise exception 'ikke_innlogget'; end if;
  return auth.uid();
end $$;

create function private.family_circle() returns public.circles language plpgsql stable as $$
declare c public.circles;
begin
  select x.* into c from public.circles x join public.members m on m.circle_id = x.id where m.user_id = private.uid();
  if c.id is null then raise exception 'ikke_tilgang'; end if;
  return c;
end $$;
create function private.senior_circle() returns public.circles language plpgsql stable as $$
declare c public.circles;
begin
  select * into c from public.circles where senior_id = private.uid();
  if c.id is null then raise exception 'ikke_tilgang'; end if;
  return c;
end $$;

create function private.notify_family(c uuid, t text, b text) returns void language sql as $$
  insert into public.outbox (user_id, title, body, created_at)
  select user_id, t, b, private.app_now() from public.members where circle_id = c $$;

create function private.new_code(c uuid, r text) returns text language plpgsql as $$
declare v text;
begin
  delete from public.pairing_codes where expires_at < private.app_now() or (circle_id = c and role = r);
  loop
    -- gen_random_uuid gir kryptografisk tilfeldige bits
    v := lpad(((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint) % 1000000)::text, 6, '0');
    begin
      insert into public.pairing_codes values (v, c, r, private.app_now() + interval '15 minutes');
      return v;
    exception when unique_violation then null;
    end;
  end loop;
end $$;

-- ---------- Funksjoner appen kan kalle ----------
create function public.create_circle(p_my_name text, p_senior_name text, p_deadline time, p_senior_phone text default null,
  p_neighbour_name text default null, p_neighbour_phone text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c uuid; u uuid := private.uid();
begin
  if exists (select 1 from public.members where user_id = u) or exists (select 1 from public.circles where senior_id = u)
    then raise exception 'allerede_koblet'; end if;
  insert into public.circles (senior_name, deadline, senior_phone, neighbour_name, neighbour_phone)
    values (trim(p_senior_name), p_deadline, nullif(trim(p_senior_phone),''), nullif(trim(p_neighbour_name),''), nullif(trim(p_neighbour_phone),''))
    returning id into c;
  insert into public.members (user_id, circle_id, name, joined_at) values (u, c, trim(p_my_name), private.app_now());
end $$;

create function public.create_code(p_role text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  return private.new_code((private.family_circle()).id, p_role);
end $$;

-- Returnerer feilkode som tekst, slik at mislykkede forsøk blir lagret og telt.
create function public.join_with_code(p_code text, p_name text, p_consent boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare k public.pairing_codes; u uuid := private.uid();
begin
  if exists (select 1 from public.members where user_id = u) or exists (select 1 from public.circles where senior_id = u)
    then return 'allerede_koblet'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  if (select count(*) from public.code_attempts where user_id = u and at > private.app_now() - interval '15 minutes') >= 5
    then return 'for_mange_forsok'; end if;
  select * into k from public.pairing_codes where code = p_code and expires_at > private.app_now() for update;
  if k.code is null then
    insert into public.code_attempts values (u, private.app_now());
    return 'feil_kode';
  end if;
  if k.role = 'senior' then
    if not coalesce(p_consent, false) then return 'mangler_samtykke'; end if;
    update public.circles set senior_id = u, consent_at = private.app_now(), last_seen_at = private.app_now(), battery = null where id = k.circle_id;
    perform private.notify_family(k.circle_id, 'Koblet sammen', (select senior_name from public.circles where id = k.circle_id) || ' har sagt ja og er koblet til.');
  else
    insert into public.members (user_id, circle_id, name, joined_at) values (u, k.circle_id, trim(p_name), private.app_now());
  end if;
  delete from public.pairing_codes where code = k.code;
  return 'ok';
end $$;

-- p_day er dagen telefonen mener det er. Et gammelt svar som blir liggende uten nett, skal aldri telle for i dag.
create function public.check_in(p_day date, p_battery int default null) returns text
language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.senior_circle(); d date := private.local_day(c.tz); a public.alerts;
begin
  if p_day <> d then return 'feil_dag'; end if;
  insert into public.checkins values (c.id, d, private.app_now(), private.app_now() > private.deadline_at(c)) on conflict do nothing;
  update public.circles set last_seen_at = private.app_now(), battery = coalesce(p_battery, battery) where id = c.id;
  update public.alerts set resolved_at = private.app_now() where circle_id = c.id and day = d and resolved_at is null returning * into a;
  if a.circle_id is not null then
    perform private.notify_family(c.id, c.senior_name || ' har svart', 'Hun eller han trykket «Alt bra» nå.');
  end if;
  return 'ok';
end $$;

create function public.undo_check_in() returns text
language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.senior_circle();
begin
  delete from public.checkins where circle_id = c.id and day = private.local_day(c.tz) and at > private.app_now() - interval '10 minutes';
  if not found then return 'for_sent'; end if;
  update public.alerts set resolved_at = null where circle_id = c.id and day = private.local_day(c.tz);
  return 'ok';
end $$;

create function public.heartbeat(p_battery int default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.circles set last_seen_at = private.app_now(), battery = coalesce(p_battery, battery) where senior_id = private.uid();
end $$;

create function public.request_call() returns void
language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.senior_circle();
begin
  if exists (select 1 from public.outbox o join public.members m on m.user_id = o.user_id
    where m.circle_id = c.id and o.title = c.senior_name || ' vil at du ringer' and o.created_at > private.app_now() - interval '2 minutes') then return; end if;
  perform private.notify_family(c.id, c.senior_name || ' vil at du ringer', 'Ring når du kan.');
end $$;

create function public.take_alert() returns void
language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.family_circle(); n text;
begin
  select name into n from public.members where user_id = auth.uid();
  update public.alerts set handled_by = n where circle_id = c.id and day = private.local_day(c.tz) and handled_by is null;
  if found then
    insert into public.outbox (user_id, title, body, created_at)
      select user_id, n || ' følger opp', n || ' tar kontakt med ' || c.senior_name || '.', private.app_now()
      from public.members where circle_id = c.id and user_id <> auth.uid();
  end if;
end $$;

create function public.set_deadline(p_deadline time) returns void
language plpgsql security definer set search_path = '' as $$
begin update public.circles set deadline = p_deadline where id = (private.family_circle()).id; end $$;

create function public.set_pause(p_until date) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.family_circle();
begin
  if p_until > private.local_day(c.tz) + 60 then raise exception 'for_lang_pause'; end if;
  update public.circles set paused_until = p_until where id = c.id;
end $$;

create function public.send_greeting(p_text text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.circles set greeting = nullif(trim(p_text), ''), greeting_from = (select name from public.members where user_id = auth.uid())
  where id = (private.family_circle()).id;
end $$;

create function public.save_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  insert into public.push_tokens values (p_token, private.uid(), private.app_now())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = excluded.updated_at $$;

create function public.leave_circle() returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.uid(); c public.circles; cid uuid;
begin
  select * into c from public.circles where senior_id = u;
  if c.id is not null then
    update public.circles set senior_id = null, consent_at = null, battery = null, last_seen_at = null where id = c.id;
    delete from public.checkins where circle_id = c.id;
    delete from public.alerts where circle_id = c.id;
    perform private.notify_family(c.id, c.senior_name || ' har koblet fra', 'Dere får ikke lenger beskjed når ' || c.senior_name || ' svarer.');
  else
    delete from public.members where user_id = u returning circle_id into cid;
    delete from public.circles x where x.id = cid and not exists (select 1 from public.members m where m.circle_id = x.id);
  end if;
  delete from public.push_tokens where user_id = u;
end $$;

create function public.get_state() returns jsonb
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
  -- Statusen regnes ut fra klokken, ikke fra om varselet er sendt. Da viser appen riktig selv om et varsel feiler.
  s := case
    when k.day is not null then 'ok'
    when c.senior_id is null then 'ikke_koblet'
    when not private.is_active(c) then 'pause'
    when private.app_now() < dl then 'venter'
    when private.app_now() < dl + make_interval(mins => c.grace_minutes) then 'paminnet'
    else 'ikke_svart' end;
  return jsonb_build_object('role', r, 'status', s, 'day', d, 'seniorName', c.senior_name,
    'deadline', to_char(c.deadline, 'HH24.MI'), 'alertAt', to_char(c.deadline + make_interval(mins => c.grace_minutes), 'HH24.MI'),
    'pausedUntil', case when c.paused_until >= d then c.paused_until end,
    'checkedAt', to_char(k.at at time zone c.tz, 'HH24.MI'),
    'canUndo', coalesce(k.at > private.app_now() - interval '10 minutes', false),
    'family', (select coalesce(jsonb_agg(name order by joined_at), '[]') from public.members where circle_id = c.id),
    'greeting', c.greeting, 'greetingFrom', c.greeting_from)
  || case when r = 'senior' then '{}'::jsonb else jsonb_build_object(
    'me', (select name from public.members where user_id = u),
    'seniorPhone', c.senior_phone, 'neighbourName', c.neighbour_name, 'neighbourPhone', c.neighbour_phone,
    'handledBy', a.handled_by,
    'lastAnswer', (select to_char(at at time zone c.tz, 'DD.MM "kl." HH24.MI') from public.checkins where circle_id = c.id and day < d order by day desc limit 1),
    -- Batteri og siste kontakt vises bare når det mangler svar.
    'phone', case when s = 'ikke_svart' then jsonb_build_object('seen', to_char(c.last_seen_at at time zone c.tz, 'DD.MM "kl." HH24.MI'), 'battery', c.battery) end,
    'days', (select jsonb_agg(jsonb_build_object('day', g::date, 'at', to_char(x.at at time zone c.tz, 'HH24.MI'), 'late', x.late) order by g)
      from generate_series(d - 6, d, interval '1 day') g left join public.checkins x on x.circle_id = c.id and x.day = g::date)) end;
end $$;

-- ---------- Bare for serveren ----------
create function public.server_tick() returns int
language plpgsql security definer set search_path = '' as $$
declare c public.circles; a public.alerts; d date; n int := 0;
begin
  for c in select * from public.circles x where private.is_active(x)
      and private.app_now() >= private.deadline_at(x) + make_interval(mins => x.grace_minutes)
      and not exists (select 1 from public.checkins k where k.circle_id = x.id and k.day = private.local_day(x.tz))
      for update skip locked loop
    d := private.local_day(c.tz);
    insert into public.alerts (circle_id, day) values (c.id, d) on conflict do nothing;
    select * into a from public.alerts where circle_id = c.id and day = d;
    -- Opptil tre varsler, 30 minutter fra hverandre, til noen følger opp.
    if a.handled_by is null and a.notified < 3 and (a.last_notified_at is null or a.last_notified_at <= private.app_now() - interval '30 minutes') then
      perform private.notify_family(c.id, c.senior_name || ' har ikke svart',
        case when a.notified = 0 then 'Ring først. Åpne appen for å se mer.' else 'Ingen har sagt at de følger opp ennå.' end);
      update public.alerts set notified = notified + 1, last_notified_at = private.app_now() where circle_id = c.id and day = d;
      n := n + 1;
    end if;
  end loop;
  delete from public.checkins where day < current_date - 30;
  delete from public.alerts where day < current_date - 30;
  delete from public.outbox where created_at < private.app_now() - interval '7 days';
  delete from public.code_attempts where at < private.app_now() - interval '1 day';
  return n;
end $$;

create function public.server_claim() returns table (id bigint, token text, title text, body text)
language sql security definer set search_path = '' as $$
  with c as (
    update public.outbox o set claimed_at = private.app_now(), attempts = attempts + 1
    where o.id in (select q.id from public.outbox q where q.sent_at is null and q.attempts < 5 and q.created_at > private.app_now() - interval '2 hours'
      and (q.claimed_at is null or q.claimed_at < private.app_now() - interval '1 minute') order by q.id limit 100 for update skip locked)
    returning o.*)
  select c.id, t.token, c.title, c.body from c join public.push_tokens t on t.user_id = c.user_id $$;
create function public.server_sent(p_ids bigint[]) returns void language sql security definer set search_path = '' as $$
  update public.outbox set sent_at = private.app_now() where id = any(p_ids) $$;
create function public.server_drop_token(p_token text) returns void language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_circle, public.create_code, public.join_with_code, public.check_in, public.undo_check_in,
  public.heartbeat, public.request_call, public.take_alert, public.set_deadline, public.set_pause, public.send_greeting,
  public.save_push_token, public.leave_circle, public.get_state to authenticated;
grant execute on function public.server_tick, public.server_claim, public.server_sent, public.server_drop_token to service_role;
