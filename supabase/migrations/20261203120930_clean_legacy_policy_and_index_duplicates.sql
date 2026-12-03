-- Remove byte-for-byte duplicate indexes from archived legacy tables.
drop index if exists public.idx_orders_expires;
drop index if exists public.idx_orders_pending_not_expired;
drop index if exists public.idx_orders_raffle_status_created;
drop index if exists public.idx_tickets_order;

-- Remove duplicate admin-wide policies; the surviving policies are equivalent or broader.
drop policy if exists "Admins can manage all orders" on public.orders_old;
drop policy if exists "Admins can manage all tickets" on public.tickets_old;

-- Evaluate JWT claims once per statement instead of once per scanned row.
alter policy "Users can view own orders" on public.orders_old
using (
  email = ((select auth.jwt()) ->> 'email')
  or phone = ((select auth.jwt()) ->> 'phone')
);

alter policy "Users can view own tickets" on public.tickets_old
using (
  exists (
    select 1
    from public.orders_old o
    where o.id = tickets_old.order_id
      and (
        o.email = ((select auth.jwt()) ->> 'email')
        or o.phone = ((select auth.jwt()) ->> 'phone')
      )
  )
);
