-- Telefonnumrene kan legges inn og endres etter oppsettet.
create function public.set_phones(p_senior_phone text, p_neighbour_name text, p_neighbour_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.circles set senior_phone = nullif(trim(p_senior_phone),''), neighbour_name = nullif(trim(p_neighbour_name),''), neighbour_phone = nullif(trim(p_neighbour_phone),'')
  where id = (private.family_circle()).id;
end $$;
revoke execute on function public.set_phones from public, anon, authenticated;
grant execute on function public.set_phones to authenticated;
