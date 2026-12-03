-- Preserve legacy admin CRUD while removing overlapping ALL policies.
-- Owner access is merged into the existing SELECT policy; write access remains explicit.

alter policy "Users can view own orders" on public.orders_old
using (
  (select public.is_admin())
  or email = ((select auth.jwt()) ->> 'email')
  or phone = ((select auth.jwt()) ->> 'phone')
);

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

drop policy if exists admin_all_orders on public.orders_old;
drop policy if exists admin_all_tickets on public.tickets_old;

create policy admin_insert_orders_old
on public.orders_old for insert to authenticated
with check ((select public.is_admin()));

create policy admin_update_orders_old
on public.orders_old for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy admin_delete_orders_old
on public.orders_old for delete to authenticated
using ((select public.is_admin()));

create policy admin_update_tickets_old
on public.tickets_old for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy admin_delete_tickets_old
on public.tickets_old for delete to authenticated
using ((select public.is_admin()));
