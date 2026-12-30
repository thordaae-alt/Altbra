-- Mamma har bare «Alt bra» fra start. Pårørende kan slå på «Kan noen ringe meg?».
alter table public.circles add column call_button boolean not null default false;
alter function public.get_state() set schema private;
alter function private.get_state() rename to base_state;
revoke execute on function private.base_state() from public, anon, authenticated;
create function public.get_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.uid();
begin
  return private.base_state() || jsonb_build_object('callButton', coalesce((select c.call_button from public.circles c
    where c.senior_id = u or c.id = (select m.circle_id from public.members m where m.user_id = u) limit 1), false));
end $$;
create function public.set_call_button(p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin update public.circles set call_button = p_on where id = (private.family_circle()).id; end $$;
revoke execute on function public.get_state, public.set_call_button from public, anon, authenticated;
grant execute on function public.get_state, public.set_call_button to authenticated;
