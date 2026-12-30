-- Pause fra og med en valgt dag til og med en annen. Kan settes på forhånd.
alter table public.circles add column paused_from date;
update public.circles set paused_from = private.local_day(tz) where paused_until is not null;
create or replace function private.is_active(c public.circles) returns boolean language sql stable as $$
  select c.senior_id is not null and c.consent_at is not null
    and not coalesce(private.local_day(c.tz) between c.paused_from and c.paused_until, false)
    and c.consent_at < private.deadline_at(c) $$;
drop function public.set_pause(date);
create function public.set_pause(p_from date, p_until date) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.circles := private.family_circle(); d date := private.local_day(c.tz);
begin
  if p_from is null or p_until is null then
    update public.circles set paused_from = null, paused_until = null where id = c.id; return;
  end if;
  if p_until < p_from or p_until < d or p_until > d + 365 or p_until - p_from > 180 then raise exception 'ugyldig_pause'; end if;
  update public.circles set paused_from = p_from, paused_until = p_until where id = c.id;
end $$;
create or replace function public.get_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.uid(); f uuid := (select circle_id from public.members where user_id = u); on_ boolean := (select sms_on from private.settings); c public.circles;
begin
  select * into c from public.circles x where x.senior_id = u or x.id = f limit 1;
  return private.base_state() || jsonb_build_object('callButton', coalesce(c.call_button, false),
      'pausedFrom', case when c.paused_until >= private.local_day(c.tz) then c.paused_from end)
    || case when f is null then '{}'::jsonb else jsonb_build_object('smsReady', on_,
      'smsContacts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'phone', phone) order by created_at), '[]') from public.sms_contacts where circle_id = f)) end;
end $$;
revoke execute on function public.set_pause, public.get_state from public, anon, authenticated;
grant execute on function public.set_pause, public.get_state to authenticated;
