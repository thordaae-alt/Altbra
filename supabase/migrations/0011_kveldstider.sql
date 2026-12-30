-- «time + 4 timer» går rundt midnatt, så alle påminnelser fra kl. 20 ble avvist. Regn med differansen i stedet.
create or replace function private.check_times(m time, d time, a time) returns void language plpgsql immutable set search_path = '' as $$
begin
  if m is null or d is null or a is null or m < '05:00' or a > '23:00' or d < m or a - d < interval '15 minutes' or a - d > interval '4 hours'
    then raise exception 'ugyldig_tid'; end if;
end $$;
