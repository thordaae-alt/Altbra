-- Abonnementssiden skal kunne si når prøvetiden er over, og når det fornyes.
create or replace function private.pay_state(c uuid, u uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('on', (select pay_on from private.settings), 'covered', private.covered(c),
    'ended', coalesce(private.paid_until(c) <= private.app_now(), false),
    'stops', to_char((private.paid_until(c) + interval '7 days') at time zone 'Europe/Oslo', 'YYYY-MM-DD'),
    'mine', exists (select 1 from public.purchase_links l join public.purchases p on p.id = l.purchase_id where l.user_id = u and p.kind = 'sub' and p.revoked_at is null and greatest(p.expires_at, p.grace_until) > private.app_now()),
    'flere', private.has_flere(u), 'owner', exists (select 1 from public.members where user_id = u and owner))
  || coalesce((select jsonb_build_object('until', to_char(p.expires_at at time zone 'Europe/Oslo', 'YYYY-MM-DD'), 'trial', p.trial, 'renews', p.auto_renew is distinct from false, 'yearly', p.product = 'no.altbra.aar')
    from public.members m join public.purchase_links l on l.user_id = m.user_id join public.purchases p on p.id = l.purchase_id
    where m.circle_id = c and p.kind = 'sub' and p.revoked_at is null order by greatest(p.expires_at, p.grace_until) desc limit 1), '{}') $$;
