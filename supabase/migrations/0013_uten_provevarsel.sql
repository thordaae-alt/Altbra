-- Prøvetiden og prisen står tydelig når man starter. Familien får ikke eget varsel før den er over.
create or replace function private.tick_pay() returns void language plpgsql set search_path = '' as $$
declare c public.circles; t timestamptz; h int := extract(hour from private.app_now() at time zone 'Europe/Oslo');
begin
  if not (select pay_on from private.settings) or h < 9 or h >= 20 then return; end if;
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
