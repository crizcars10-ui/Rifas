-- Restores the public counter the storefront calls.
-- Counts only unexpired pending tickets. Returns an integer, no buyer data.

create or replace function public.raffle_reserved(r uuid)
returns integer
language sql
stable
security definer
set search_path to pg_catalog, public
as $$
  select count(*)::integer
  from public.tickets t
  join public.orders o on o.id = t.order_id
  where t.raffle_id = r
    and o.status = 'pendiente'
    and (o.expires_at is null or o.expires_at > now());
$$;

revoke all on function public.raffle_reserved(uuid) from public;
grant execute on function public.raffle_reserved(uuid) to anon, authenticated;
