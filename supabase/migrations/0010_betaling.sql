-- Betaling. Én i familien betaler, og det dekker alle i kretsen. Den som bor alene ser aldri noe om penger.
-- Kjøp lagres bare av serveren, etter at Apples signatur er kontrollert.
alter table private.settings add column pay_on boolean not null default false; -- av til produktene er klare hos Apple
alter table public.members add column owner boolean not null default false;    -- satte opp kretsen selv
update public.members m set owner = true where joined_at = (select min(x.joined_at) from public.members x where x.circle_id = m.circle_id);
alter table public.circles add column resumed_at timestamptz, add column lapse_notice int not null default 0;     -- 0 betalt, 1 varslet om utløp, 2 stoppet

create table public.purchases (
  id text primary key,                 -- Apples originalTransactionId
  kind text not null check (kind in ('sub', 'flere')),
  product text not null,
  expires_at timestamptz, grace_until timestamptz, revoked_at timestamptz,
  trial boolean not null default false, auto_renew boolean,
  env text not null, signed_at timestamptz not null, reminded_at timestamptz
);
create table public.purchase_links (
  purchase_id text not null references public.purchases on delete cascade,
  user_id uuid not null, linked_at timestamptz not null default now(),
  primary key (purchase_id, user_id)
);
create index on public.purchase_links (user_id);
alter table public.purchases enable row level security;
alter table public.purchase_links enable row level security;
revoke all on public.purchases, public.purchase_links from anon, authenticated;

create function private.has_flere(u uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.purchase_links l join public.purchases p on p.id = l.purchase_id where l.user_id = u and p.kind = 'flere' and p.revoked_at is null) $$;
create function private.paid_until(c uuid) returns timestamptz language sql stable set search_path = '' as $$
  select max(greatest(p.expires_at, p.grace_until)) from public.members m join public.purchase_links l on l.user_id = m.user_id join public.purchases p on p.id = l.purchase_id
  where m.circle_id = c and p.kind = 'sub' and p.revoked_at is null $$;
-- Varslene går en uke etter utløp, slik at familien rekker å ordne det.
create function private.covered(c uuid) returns boolean language sql stable set search_path = '' as $$
  select not (select pay_on from private.settings) or coalesce(private.paid_until(c) + interval '7 days' > private.app_now(), false) $$;
create function private.pay_state(c uuid, u uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('on', (select pay_on from private.settings), 'covered', private.covered(c),
    'ended', coalesce(private.paid_until(c) <= private.app_now(), false),
    'stops', to_char((private.paid_until(c) + interval '7 days') at time zone 'Europe/Oslo', 'YYYY-MM-DD'),
    'mine', exists (select 1 from public.purchase_links l join public.purchases p on p.id = l.purchase_id where l.user_id = u and p.kind = 'sub' and p.revoked_at is null and greatest(p.expires_at, p.grace_until) > private.app_now()),
    'flere', private.has_flere(u), 'owner', exists (select 1 from public.members where user_id = u and owner)) $$;

create or replace function private.is_active(c public.circles) returns boolean language sql stable set search_path = '' as $$
  select c.senior_id is not null and c.consent_at is not null and private.covered(c.id)
    and not coalesce(private.local_day(c.tz) between c.paused_from and c.paused_until, false)
    -- Startet tjenesten igjen etter dagens frist, begynner vi i morgen. Ellers ble det falsk alarm.
    and c.consent_at < private.deadline_at(c) and coalesce(c.resumed_at < private.deadline_at(c), true) $$;
create or replace function private.status_of(c public.circles) returns text language sql stable set search_path = '' as $$
  select case
    when c.senior_id is not null and not private.covered(c.id) then 'av'
    when exists (select 1 from public.checkins k where k.circle_id = c.id and k.day = private.local_day(c.tz)) then 'ok'
    when c.senior_id is null then 'ikke_koblet'
    when not private.is_active(c) then 'pause'
    when private.app_now() < private.deadline_at(c) then 'venter'
    when private.app_now() < private.deadline_at(c) + make_interval(mins => c.grace_minutes) then 'paminnet'
    else 'ikke_svart' end $$;

create or replace function public.create_code(p_role text) returns text language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.family_circle();
begin
  if p_role = 'senior' and not private.covered(c.id) then raise exception 'mangler_abonnement'; end if;
  return private.new_code(c.id, p_role);
end $$;

create or replace function public.create_circle(p_my_name text, p_own_name text, p_senior_name text, p_morning time, p_deadline time, p_alert time,
  p_senior_phone text default null, p_neighbour_name text default null, p_neighbour_phone text default null, p_greet_label boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c uuid; u uuid := private.uid();
begin
  perform private.check_times(p_morning, p_deadline, p_alert);
  if exists (select 1 from public.circles where senior_id = u) then raise exception 'allerede_koblet'; end if;
  if (select count(*) from public.members where user_id = u) >= 8 then raise exception 'for_mange'; end if;
  -- Den første er med i abonnementet. Å sette opp flere låses opp én gang.
  if (select pay_on from private.settings) and exists (select 1 from public.members where user_id = u and owner) and not private.has_flere(u) then raise exception 'mangler_flere'; end if;
  insert into public.circles (own_name, senior_name, morning, deadline, grace_minutes, senior_phone, neighbour_name, neighbour_phone, greet_label)
    values (trim(p_own_name), coalesce(nullif(trim(p_senior_name),''), trim(p_own_name)), p_morning, p_deadline, extract(epoch from p_alert - p_deadline)::int / 60,
      nullif(trim(p_senior_phone),''), nullif(trim(p_neighbour_name),''), nullif(trim(p_neighbour_phone),''), coalesce(p_greet_label, false))
    returning id into c;
  insert into public.members (user_id, circle_id, name, joined_at, owner) values (u, c, trim(p_my_name), private.app_now(), true);
  return c;
end $$;

create or replace function public.get_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.uid(); c public.circles := private.pick_circle(u);
begin
  if c.id is null then return jsonb_build_object('role', null); end if;
  return private.base_state() || jsonb_build_object('callButton', c.call_button,
      'pausedFrom', case when c.paused_until >= private.local_day(c.tz) then c.paused_from end)
    || case when c.senior_id is not distinct from u then jsonb_build_object('seniorName', case when c.greet_label then c.senior_name else c.own_name end)
      else jsonb_build_object('pay', private.pay_state(c.id, u), 'circleId', c.id, 'ownName', c.own_name, 'greetLabel', c.greet_label, 'smsReady', (select sms_on from private.settings),
      'smsContacts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'phone', phone) order by created_at), '[]') from public.sms_contacts where circle_id = c.id),
      -- Alle denne pårørende følger, i den rekkefølgen de ble lagt til.
      'people', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.senior_name, 'status', private.status_of(x),
          'checkedAt', (select to_char(k.at at time zone x.tz, 'HH24.MI') from public.checkins k where k.circle_id = x.id and k.day = private.local_day(x.tz)),
          'deadline', to_char(x.deadline, 'HH24.MI'), 'pausedUntil', case when private.local_day(x.tz) between x.paused_from and x.paused_until then x.paused_until end,
          'handledBy', (select a.handled_by from public.alerts a where a.circle_id = x.id and a.day = private.local_day(x.tz))) order by m.joined_at, x.id)
        from public.members m join public.circles x on x.id = m.circle_id where m.user_id = u)) end;
end $$;

-- ---------- Bare for serveren ----------
create function public.server_save_purchase(p jsonb, p_user uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid; tok uuid := nullif(p->>'token', '')::uuid; o text := p->>'id'; off uuid[];
begin
  select array_agg(m.circle_id) into off from public.members m where m.user_id in (p_user, tok) and not private.covered(m.circle_id);
  insert into public.purchases as x (id, kind, product, expires_at, grace_until, revoked_at, trial, auto_renew, env, signed_at)
    values (o, case when p->>'product' = 'no.altbra.flere' then 'flere' else 'sub' end, p->>'product', (p->>'expires')::timestamptz, (p->>'grace')::timestamptz, (p->>'revoked')::timestamptz,
      coalesce((p->>'trial')::boolean, false), (p->>'autoRenew')::boolean, p->>'env', (p->>'signed')::timestamptz)
  on conflict (id) do update set product = excluded.product, expires_at = excluded.expires_at, grace_until = coalesce(excluded.grace_until, x.grace_until), revoked_at = excluded.revoked_at,
      trial = excluded.trial, auto_renew = coalesce(excluded.auto_renew, x.auto_renew), signed_at = excluded.signed_at
    where excluded.signed_at >= x.signed_at; -- en gammel melding skal aldri overskrive en nyere
  foreach u in array array[p_user, tok] loop
    if u is not null and exists (select 1 from auth.users where id = u) then
      insert into public.purchase_links values (o, u, private.app_now()) on conflict (purchase_id, user_id) do update set linked_at = excluded.linked_at;
    end if;
  end loop;
  -- Samme Apple-konto kan brukes på noen få telefoner, ikke deles fritt.
  delete from public.purchase_links where purchase_id = o and user_id not in (select l.user_id from public.purchase_links l where l.purchase_id = o order by l.linked_at desc, l.user_id limit 5);
  update public.circles set resumed_at = private.app_now(), lapse_notice = 0 where id = any(off) and private.covered(id);
end $$;

create function private.nice_day(t timestamptz) returns text language sql stable set search_path = '' as $$
  select extract(day from t at time zone 'Europe/Oslo')::int || '. ' || (array['januar','februar','mars','april','mai','juni','juli','august','september','oktober','november','desember'])[extract(month from t at time zone 'Europe/Oslo')::int] $$;

create function private.tick_pay() returns void language plpgsql set search_path = '' as $$
declare c public.circles; r record; t timestamptz; h int := extract(hour from private.app_now() at time zone 'Europe/Oslo');
begin
  if not (select pay_on from private.settings) or h < 9 or h >= 20 then return; end if;
  -- Tre dager før prøvetiden er over, så det er god tid til å si opp.
  for r in update public.purchases set reminded_at = private.app_now() where kind = 'sub' and trial and auto_renew is distinct from false and reminded_at is null and revoked_at is null
      and expires_at between private.app_now() and private.app_now() + interval '3 days' returning * loop
    insert into public.outbox (user_id, title, body, created_at) select user_id, 'Prøvetiden er snart over', 'Abonnementet starter ' || private.nice_day(r.expires_at) || '. Vil du ikke fortsette, kan du si opp i App Store før det.', private.app_now()
      from public.purchase_links where purchase_id = r.id;
  end loop;
  for c in select * from public.circles where senior_id is not null for update skip locked loop
    t := private.paid_until(c.id);
    if t > private.app_now() then
      if c.lapse_notice <> 0 then update public.circles set lapse_notice = 0 where id = c.id; end if;
    elsif not private.covered(c.id) then
      if c.lapse_notice < 2 then
        update public.circles set lapse_notice = 2 where id = c.id;
        perform private.notify_family(c.id, 'Varslene om ' || c.senior_name || ' er stoppet', 'Dere får ikke lenger beskjed. Åpne appen for å starte igjen.');
      end if;
    elsif c.lapse_notice = 0 then
      update public.circles set lapse_notice = 1 where id = c.id;
      perform private.notify_family(c.id, 'Abonnementet er avsluttet', 'Varslene om ' || c.senior_name || ' stopper ' || private.nice_day(t + interval '7 days') || '. Åpne appen for å fortsette.');
    end if;
  end loop;
end $$;
alter function public.server_tick() set schema private;
alter function private.server_tick() rename to tick_alerts;
create function public.server_tick() returns int language plpgsql security definer set search_path = '' as $$
begin
  -- En feil i betalingsdelen skal aldri hindre et varsel.
  begin perform private.tick_pay(); exception when others then raise warning 'tick_pay: %', sqlerrm; end;
  return private.tick_alerts();
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.create_circle, public.create_code, public.get_state, public.server_save_purchase, public.server_tick from public, anon, authenticated;
grant execute on function public.create_circle, public.create_code, public.get_state to authenticated;
grant execute on function public.server_save_purchase, public.server_tick to service_role;
