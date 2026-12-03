-- Remove redundant policies created during consolidation.
-- The earlier split migration already provides the same administrator CRUD permissions.
drop policy if exists admin_orders_insert on public.orders_old;
drop policy if exists admin_orders_update on public.orders_old;
drop policy if exists admin_orders_delete on public.orders_old;
drop policy if exists admin_tickets_update on public.tickets_old;
drop policy if exists admin_tickets_delete on public.tickets_old;
