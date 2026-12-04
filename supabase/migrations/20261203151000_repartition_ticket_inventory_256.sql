-- Repartición física del inventario en 256 shards.
-- Ejecutar en ventana de mantenimiento: el inventario actual se bloquea brevemente
-- durante el copiado y el cambio de nombre. No elimina el inventario anterior.
-- Preflight obligatorio: comprobar espacio libre y que las 256 particiones caben
-- en los límites operativos del proyecto antes de aplicar.

set local lock_timeout = '3s';
set local statement_timeout = '120s';

lock table public.tickets in access exclusive mode;

do $$
begin
  if exists (
    select 1 from public.tickets
    group by raffle_id,num having count(*) > 1
  ) then
    raise exception 'ABORTADO: hay boletos duplicados por rifa y número.';
  end if;

  if exists (
    select 1 from public.tickets t
    left join public.raffles r on r.id=t.raffle_id
    where r.id is null or t.num < 0 or t.num >= r.total
  ) then
    raise exception 'ABORTADO: hay boletos huérfanos o fuera del rango de su rifa.';
  end if;
end;
$$;

create table public.tickets_sharded (
  id uuid not null default gen_random_uuid(),
  raffle_id uuid not null references public.raffles(id) on delete cascade,
  order_id uuid not null,
  num integer not null,
  created_at timestamptz default now(),
  constraint tickets_sharded_pkey primary key (raffle_id,num)
) partition by hash (raffle_id,num);

do $$
declare
  i integer;
begin
  for i in 0..255 loop
    execute format(
      'create table public.tickets_sharded_p%s partition of public.tickets_sharded for values with (modulus 256, remainder %s)',
      lpad(i::text,3,'0'), i
    );
  end loop;
end;
$$;

create index tickets_sharded_order_id_idx
  on public.tickets_sharded(order_id);

insert into public.tickets_sharded(id,raffle_id,order_id,num,created_at)
select id,raffle_id,order_id,num,created_at
from public.tickets;

do $$
declare
  v_old bigint;
  v_new bigint;
begin
  select count(*) into v_old from public.tickets;
  select count(*) into v_new from public.tickets_sharded;
  if v_old <> v_new then
    raise exception 'ABORTADO: el inventario copiado (%) no coincide con el original (%).',v_new,v_old;
  end if;
end;
$$;

alter table public.tickets_sharded enable row level security;
create policy tickets_staff_read
  on public.tickets_sharded
  for select
  to authenticated
  using (
    public.has_admin_permission('tickets.read')
    or public.has_admin_permission('tickets.manage')
  );
revoke all on public.tickets_sharded from public,anon,authenticated,service_role;\ngrant select on public.tickets_sharded to authenticated;

alter table public.tickets rename to tickets_legacy_20261204;
alter table public.tickets_sharded rename to tickets;

-- La copia antigua se conserva como respaldo de solo propietario, no como API.
revoke all on public.tickets_legacy_20261204 from public,anon,authenticated,service_role;

-- Las funciones SQL conservan planes ligados al OID de la tabla anterior.
-- Se recrean después del intercambio para que apunten al nuevo padre.
create or replace function public.get_taken_tickets(r uuid)
returns integer[]
language sql
stable security definer
set search_path = pg_catalog, public
as $$
  select coalesce(array_agg(t.num order by t.num),'{}'::integer[])
  from public.tickets t
  join public.orders o on o.id=t.order_id
  where t.raffle_id=r and o.status in ('pendiente','aprobado')
    and exists (
      select 1 from public.raffles rf
      where rf.id=r and rf.pick_mode='choose' and rf.total<=10000
    );
$$;

create or replace function public.my_orders(ced text, ph text default null)
returns table(
  id uuid, raffle text, raffle_id uuid, qty integer, status text,
  amount_bs numeric, amount_currency numeric, currency text,
  nums integer[], total integer, created_at timestamptz
)
language sql
stable security definer
set search_path = pg_catalog, public
as $$
  select
    o.id,r.title,o.raffle_id,o.qty,o.status,o.amount_bs,o.amount_currency,o.currency,
    coalesce(active.nums,history.nums,'{}'::integer[]),r.total,o.created_at
  from public.orders o
  join public.raffles r on r.id=o.raffle_id
  left join lateral (
    select array_agg(t.num order by t.num) as nums
    from public.tickets t
    where t.raffle_id=o.raffle_id and t.order_id=o.id
  ) active on true
  left join lateral (
    select array_agg(distinct nums_source.num order by nums_source.num) as nums
    from (
      select e.num from public.ticket_events e
      where e.raffle_id=o.raffle_id and e.order_id=o.id and e.event_type<>'status_change'
      union
      select h.ticket_num from public.ticket_history h
      where h.raffle_id=o.raffle_id and h.order_id=o.id
    ) nums_source
  ) history on true
  where length(btrim(coalesce(ced,''))) between 4 and 40
    and regexp_replace(o.cedula,'[^[:alnum:]]','','g')
        = regexp_replace(btrim(ced),'[^[:alnum:]]','','g')
    and length(regexp_replace(coalesce(ph,''),'[^0-9]','','g')) between 10 and 15
    and regexp_replace(coalesce(o.phone,''),'[^0-9]','','g')
        = regexp_replace(coalesce(ph,''),'[^0-9]','','g')
  order by o.created_at desc
  limit 50;
$$;

create or replace function public.raffle_sold(r uuid)
returns integer
language sql
stable security definer
set search_path = pg_catalog, public
as $$
  select count(*)::integer
  from public.tickets t
  join public.orders o on o.id=t.order_id
  where t.raffle_id=r and o.status='aprobado';
$$;

create or replace function public.ticket_owner_public(r uuid,n integer)
returns table(status text,display_name text)
language sql
stable security definer
set search_path = pg_catalog, public
as $$
  select o.status,
         case when o.status='aprobado' then split_part(btrim(o.name),' ',1) else null end
  from public.tickets t
  join public.orders o on o.id=t.order_id and o.raffle_id=t.raffle_id
  where t.raffle_id=r and t.num=n and o.status in ('pendiente','aprobado')
  limit 1;
$$;

create or replace function public.tickets_available(p_raffle_id uuid)
returns setof integer
language sql
set search_path = pg_catalog, public
as $$
  select generate_series(0,(select total-1 from public.raffles where id=p_raffle_id))
  except
  select num from public.tickets where raffle_id=p_raffle_id;
$$;

notify pgrst, 'reload schema';
