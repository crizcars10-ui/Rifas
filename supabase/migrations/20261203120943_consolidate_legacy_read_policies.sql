-- Consolidate legacy read policies and retain administrator write access.
-- This migration was applied after split_legacy_admin_rls_policies.

alter policy "Users can view own orders" on public.orders_old
using (
  (select public.is_admin())
  or email = ((select auth.jwt()) ->> 'email')
  or phone = ((select auth.jwt()) ->> 'phone')
);

drop policy if exists admin_all_orders on public.orders_old;

create policy admin_orders_insert
on public.orders_old for insert to authenticated
with check ((select public.is_admin()));

create policy admin_orders_update
on public.orders_old for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy admin_orders_delete
on public.orders_old for delete to authenticated
using ((select public.is_admin()));

alter policy "Users can view own tickets" on public.tickets_old
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.orders_old o
    where o.id = tickets_old.order_id
      and (
        o.email = ((select auth.jwt()) ->> 'email')
        or o.phone = ((select auth.jwt()) ->> 'phone')
      )
  )
);

drop policy if exists admin_all_tickets on public.tickets_old;

create policy admin_tickets_update
on public.tickets_old for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy admin_tickets_delete
on public.tickets_old for delete to authenticated
using ((select public.is_admin()));
