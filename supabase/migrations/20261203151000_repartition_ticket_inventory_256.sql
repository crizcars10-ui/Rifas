-- Repartición física del inventario en 256 shards.
-- Ejecutar en ventana de mantenimiento: el inventario actual se bloquea brevemente
-- durante el copiado y el cambio de nombre. No elimina el inventario anterior.
-- Preflight obligatorio: comprobar espacio libre y que las 256 particiones caben
-- en los límites operativos del proyecto antes de aplicar.

set local lock_timeout = '3s';
set local statement_timeout = '120s';

create or replace function public.secure_random_integer(p_max integer)
returns integer
language plpgsql
volatile
set search_path = pg_catalog
as $function$
declare
  v_bytes bytea;
  v_value bigint;
  v_limit bigint;
begin
  if p_max is null or p_max < 1 then
    raise exception 'p_max must be a positive integer';
  end if;

  v_limit := (4294967296 / p_max) * p_max;
  loop
    v_bytes := extensions.gen_random_bytes(4);
    v_value :=
      get_byte(v_bytes,0)::bigint * 16777216 +
      get_byte(v_bytes,1)::bigint * 65536 +
      get_byte(v_bytes,2)::bigint * 256 +
      get_byte(v_bytes,3)::bigint;
    if v_value < v_limit then
      return (v_value % p_max)::integer;
    end if;
  end loop;
end;
$function$;

revoke all on function public.secure_random_integer(integer) from public, anon, authenticated;

-- Bloqueo en el mismo orden de los flujos de compra y regeneración.
-- Impide que entren nuevas reservas mientras se copian inventario y contadores.
lock table public.raffles in access exclusive mode;
lock table public.orders in access exclusive mode;
lock table public.tickets in access exclusive mode;

-- Contadores de reserva y venta distribuidos: ninguna compra actualiza la fila
-- caliente de raffles. Cada pedido queda ligado a uno de los 256 shards.
alter table public.orders
  add column if not exists inventory_shard smallint not null default 0;

create table if not exists public.raffle_inventory_shards (
  raffle_id uuid not null references public.raffles(id) on delete cascade,
  shard_id smallint not null check (shard_id between 0 and 255),
  reserved_count bigint not null default 0 check (reserved_count >= 0),
  sold_count bigint not null default 0 check (sold_count >= 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (raffle_id,shard_id)
);
alter table public.raffle_inventory_shards enable row level security;
revoke all on public.raffle_inventory_shards from public,anon,authenticated,service_role;

insert into public.raffle_inventory_shards(raffle_id,shard_id)
select r.id,s.shard_id
from public.raffles r
cross join generate_series(0,255) as s(shard_id)
on conflict(raffle_id,shard_id) do nothing;

-- Los pedidos existentes quedan asignados al shard 0 y sus contadores se
-- reconstruyen desde tickets + estado del pedido, no desde valores posiblemente
-- desactualizados de raffles.
with actual as (
  select r.id as raffle_id,
    count(t.num) filter (where o.status='pendiente')::bigint as reserved_count,
    count(t.num) filter (where o.status='aprobado')::bigint as sold_count
  from public.raffles r
  left join public.tickets t on t.raffle_id=r.id
  left join public.orders o on o.id=t.order_id and o.raffle_id=t.raffle_id
  group by r.id
)
update public.raffle_inventory_shards s
set reserved_count=case when s.shard_id=0 then a.reserved_count else 0 end,
    sold_count=case when s.shard_id=0 then a.sold_count else 0 end,
    updated_at=clock_timestamp()
from actual a
where a.raffle_id=s.raffle_id;

-- Toda rifa creada después del corte recibe sus 256 contadores antes de aceptar compras.
create or replace function public.initialize_raffle_inventory_shards()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $function$
begin
  insert into public.raffle_inventory_shards(raffle_id,shard_id)
  select new.id,g from generate_series(0,255) as g
  on conflict(raffle_id,shard_id) do nothing;
  return new;
end;
$function$;
revoke all on function public.initialize_raffle_inventory_shards() from public,anon,authenticated;
drop trigger if exists raffles_initialize_inventory_shards on public.raffles;
create trigger raffles_initialize_inventory_shards
after insert on public.raffles
for each row execute function public.initialize_raffle_inventory_shards();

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
    raise exception 'ABORTADO: hay boletos fuera del rango de su rifa.';
  end if;

  if exists (
    select 1
    from public.tickets t
    left join public.orders o on o.id=t.order_id and o.raffle_id=t.raffle_id
    where o.id is null
  ) then
    raise exception 'ABORTADO: hay boletos sin un pedido propietario.';
  end if;

  if exists (
    select 1
    from public.tickets t
    join public.orders o on o.id=t.order_id and o.raffle_id=t.raffle_id
    where o.status not in ('pendiente','aprobado')
  ) then
    raise exception 'ABORTADO: hay boletos asociados a pedidos que no están activos.';
  end if;

  if exists (
    select 1
    from public.orders o
    left join (
      select raffle_id,order_id,count(*)::integer as ticket_qty
      from public.tickets
      group by raffle_id,order_id
    ) t on t.raffle_id=o.raffle_id and t.order_id=o.id
    where o.status in ('pendiente','aprobado')
      and coalesce(t.ticket_qty,0) <> o.qty
  ) then
    raise exception 'ABORTADO: la cantidad de boletos no coincide con la cantidad del pedido.';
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
revoke all on public.tickets_sharded from public,anon,authenticated,service_role;
grant select on public.tickets_sharded to authenticated;

alter table public.tickets rename to tickets_legacy_20261204;
alter table public.tickets_sharded rename to tickets;

-- La copia antigua se conserva como respaldo de solo propietario, no como API.
revoke all on public.tickets_legacy_20261204 from public,anon,authenticated,service_role;

-- Las funciones SQL conservan planes ligados al OID de la tabla anterior.
-- Se recrean después del intercambio para que apunten al nuevo padre.
create or replace function private.get_taken_tickets_impl(r uuid)
returns integer[]
language sql
stable security definer
set search_path = pg_catalog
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

create or replace function public.get_taken_tickets(r uuid)
returns integer[]
language sql
stable
security invoker
set search_path = pg_catalog
as $function$
  select private.get_taken_tickets_impl($1);
$function$;
revoke all on function private.get_taken_tickets_impl(uuid) from public;
grant execute on function private.get_taken_tickets_impl(uuid) to anon, authenticated, service_role;
revoke all on function public.get_taken_tickets(uuid) from public;
grant execute on function public.get_taken_tickets(uuid) to anon, authenticated, service_role;


create or replace function public.my_orders(ced text, ph text default null)
returns table(
  id uuid, raffle text, raffle_id uuid, qty integer, status text,
  amount_bs numeric, amount_currency numeric, currency text,
  nums integer[], total integer, created_at timestamptz
)
language sql
stable security definer
set search_path = pg_catalog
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

create or replace function private.ticket_owner_public_impl(r uuid,n integer)
returns table(status text,display_name text)
language sql
stable security definer
set search_path = pg_catalog
as $$
  select o.status,
         case when o.status='aprobado' then split_part(btrim(o.name),' ',1) else null end
  from public.tickets t
  join public.orders o on o.id=t.order_id and o.raffle_id=t.raffle_id
  where t.raffle_id=r and t.num=n and o.status in ('pendiente','aprobado')
  limit 1;
$$;

create or replace function public.ticket_owner_public(r uuid,n integer)
returns table(status text,display_name text)
language sql
stable
security invoker
set search_path = pg_catalog
as $function$
  select * from private.ticket_owner_public_impl($1,$2);
$function$;
revoke all on function private.ticket_owner_public_impl(uuid,integer) from public;
grant execute on function private.ticket_owner_public_impl(uuid,integer) to anon, authenticated, service_role;
revoke all on function public.ticket_owner_public(uuid,integer) from public;
grant execute on function public.ticket_owner_public(uuid,integer) to anon, authenticated, service_role;


create or replace function public.tickets_available(p_raffle_id uuid)
returns setof integer
language sql
set search_path = pg_catalog
as $$
  select generate_series(0,(select total-1 from public.raffles where id=p_raffle_id))
  except
  select num from public.tickets where raffle_id=p_raffle_id;
$$;

create or replace function private.create_order_impl(r uuid, ced text, nm text, ph text, st text, q integer, mth text, pick integer[] DEFAULT NULL::integer[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare
  v_raffle public.raffles%rowtype;
  v_order_id uuid;
  v_nums integer[] := '{}'::integer[];
  v_added integer;
  v_attempt integer := 0;
  v_currency_amount numeric;
  v_shard smallint;
  v_shard_count integer;
  v_occupied bigint;
  v_available bigint;
  v_start integer;
  v_rows integer;
begin
  if r is null or q is null or q < 1 then
    raise exception 'Datos de compra inválidos' using errcode='22023';
  end if;
  if nullif(btrim(ced),'') is null or length(btrim(ced)) > 40
     or nullif(btrim(nm),'') is null or length(btrim(nm)) > 160
     or nullif(btrim(ph),'') is null or length(btrim(ph)) > 40
     or nullif(btrim(mth),'') is null or length(btrim(mth)) > 80 then
    raise exception 'Completa correctamente los datos del comprador' using errcode='22023';
  end if;

  select * into v_raffle
  from public.raffles
  where id=r
  for share;

  if not found then raise exception 'Rifa no encontrada' using errcode='P0001'; end if;
  if v_raffle.status <> 'activa' or v_raffle.paused then
    raise exception 'Rifa no disponible' using errcode='P0002';
  end if;
  if q < v_raffle.min_qty or q > v_raffle.max_qty then
    raise exception 'Cantidad fuera de límites para esta rifa (% - %)', v_raffle.min_qty, v_raffle.max_qty using errcode='22023';
  end if;
  if q > v_raffle.total then raise exception 'Cantidad superior al total de boletos'; end if;

  if v_raffle.pick_mode='choose' then
    if pick is null or cardinality(pick) <> q
       or (select count(distinct x) from unnest(pick) x) <> q
       or exists(select 1 from unnest(pick) x where x is null or x < 0 or x >= v_raffle.total) then
      raise exception 'Selección duplicada, incompleta o fuera de rango' using errcode='22023';
    end if;
  elsif pick is not null then
    raise exception 'Esta rifa asigna los boletos automáticamente';
  end if;

  select count(*),coalesce(sum(sold_count+reserved_count),0)
  into v_shard_count,v_occupied
  from public.raffle_inventory_shards
  where raffle_id=r;
  if v_shard_count <> 256 then
    raise exception 'Inventario distribuido no inicializado para esta rifa' using errcode='P0001';
  end if;
  v_available := greatest(v_raffle.total::bigint-v_occupied,0);
  if v_available < q then
    raise exception 'No hay suficientes boletos disponibles (% disponibles).',v_available using errcode='P0005';
  end if;

  v_currency_amount := q * v_raffle.price_usd * v_raffle.rate;

  v_order_id := gen_random_uuid();
  v_shard := mod((hashtextextended(v_order_id::text,20261203) % 256 + 256) % 256,256)::smallint;

  insert into public.orders (
    id, inventory_shard, raffle_id, cedula, name, phone, state, qty, method, status,
    amount_bs, amount_currency, currency, fx_rate_snapshot,
    requested_nums, expires_at, created_at, updated_at
  ) values (
    v_order_id, v_shard, r, btrim(ced), btrim(nm), btrim(ph), coalesce(nullif(btrim(st),''),'—'),
    q, btrim(mth), 'pendiente', v_currency_amount,
    q * v_raffle.price_usd, 'VES', v_raffle.rate,
    pick, clock_timestamp() + interval '30 minutes', clock_timestamp(), clock_timestamp()
  );

  if v_raffle.pick_mode='choose' then
    insert into public.tickets(raffle_id,order_id,num)
    select r,v_order_id,x from unnest(pick) x
    on conflict (raffle_id,num) do nothing
    ;
    select coalesce(array_agg(t.num order by t.num),'{}'::integer[])
      into v_nums from public.tickets t where t.raffle_id=r and t.order_id=v_order_id;
  else
    -- Muestreo aleatorio para inventario holgado; el índice único arbitra las carreras.
    if v_available > greatest(q::bigint*200,v_raffle.total::bigint/20) then
      while cardinality(v_nums) < q and v_attempt < 6 loop
      v_attempt := v_attempt + 1;
      insert into public.tickets(raffle_id,order_id,num)
      select r,v_order_id,c.num
      from (
        select distinct public.secure_random_integer(v_raffle.total) as num
        from generate_series(1, greatest((q-cardinality(v_nums))*40, 200)) g
      ) c
      where not exists (
        select 1 from public.tickets t
        where t.raffle_id=r and t.num=c.num
      )
      order by gen_random_uuid()
      limit (q-cardinality(v_nums))
      on conflict (raffle_id,num) do nothing;

      select count(*) into v_added
      from public.tickets t where t.raffle_id=r and t.order_id=v_order_id;
      select coalesce(array_agg(t.num order by t.num),'{}'::integer[])
        into v_nums from public.tickets t
        where t.raffle_id=r and t.order_id=v_order_id;
      end loop;
    end if;

    -- Cerca del agotamiento, búsqueda circular indexada: no falla por azar si aún hay boletos libres.
    if cardinality(v_nums) < q then
      v_start := public.secure_random_integer(v_raffle.total);
      v_attempt := 0;
      while cardinality(v_nums) < q and v_attempt < 3 loop
        v_attempt := v_attempt + 1;
        insert into public.tickets(raffle_id,order_id,num)
        select r,v_order_id,c.num
        from (
          select g.n as num from generate_series(v_start,v_raffle.total-1) g(n)
          union all
          select g.n as num from generate_series(0,v_start-1) g(n)
        ) c
        where not exists (
          select 1 from public.tickets t where t.raffle_id=r and t.num=c.num
        )
        and not c.num=any(v_nums)
        limit (q-cardinality(v_nums))
        on conflict (raffle_id,num) do nothing;

        select coalesce(array_agg(t.num order by t.num),'{}'::integer[])
          into v_nums from public.tickets t
          where t.raffle_id=r and t.order_id=v_order_id;
        v_start := (v_start + greatest(1,v_raffle.total/3)) % v_raffle.total;
      end loop;
    end if;
  end if;

  if cardinality(v_nums) <> q then
    raise exception 'No se pudieron reservar todos los boletos. Intenta nuevamente.' using errcode='P0005';
  end if;

  update public.raffle_inventory_shards
  set reserved_count = reserved_count + q, updated_at=clock_timestamp()
  where raffle_id=r and shard_id=v_shard;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'No se pudo actualizar el contador de inventario' using errcode='P0001';
  end if;

  insert into public.ticket_history(
    raffle_id,ticket_num,action,order_id,buyer_name,buyer_cedula,buyer_phone,metadata
  )
  select r,t.num,'reserved',v_order_id,btrim(nm),btrim(ced),btrim(ph),
         jsonb_build_object('method',btrim(mth))
  from public.tickets t where t.raffle_id=r and t.order_id=v_order_id;

  insert into public.ticket_events(
    raffle_id,num,order_id,buyer_name,buyer_cedula,buyer_phone,event_type,reason
  )
  select r,t.num,v_order_id,btrim(nm),btrim(ced),btrim(ph),'reservado','Reserva creada'
  from public.tickets t where t.raffle_id=r and t.order_id=v_order_id;

  return v_order_id;
end;
$function$;

create or replace function public.create_order(
  r uuid, ced text, nm text, ph text, st text,
  q integer, mth text, pick integer[] default null
) returns uuid
language sql
security invoker
set search_path = pg_catalog
as $function$
  select private.create_order_impl($1,$2,$3,$4,$5,$6,$7,$8);
$function$;
revoke all on function private.create_order_impl(uuid,text,text,text,text,integer,text,integer[]) from public;
grant execute on function private.create_order_impl(uuid,text,text,text,text,integer,text,integer[]) to anon, authenticated, service_role;
revoke all on function public.create_order(uuid,text,text,text,text,integer,text,integer[]) from public;
grant execute on function public.create_order(uuid,text,text,text,text,integer,text,integer[]) to anon, authenticated, service_role;


create or replace function private.set_order_status_impl(oid uuid, st text, reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare
  v_order public.orders%rowtype;
  v_actor uuid := auth.uid();
  v_ticket_count integer;
  v_rows integer;
begin
  if coalesce(auth.role(),'postgres') not in ('service_role','postgres') and not public.has_admin_permission('payments.review') then
    raise exception 'No autorizado' using errcode='42501';
  end if;
  if st not in ('aprobado','cancelado') then
    raise exception 'Estado no permitido' using errcode='22023';
  end if;

  select * into v_order from public.orders where id=oid for update;
  if not found then raise exception 'Pedido no encontrado' using errcode='P0006'; end if;
  if v_order.status=st then return; end if;
  if v_order.status='cancelado' then
    raise exception 'Un pedido cancelado no puede reactivarse; debe regenerarse';
  end if;
  if v_order.status not in ('pendiente','aprobado') then
    raise exception 'Transición de estado no permitida';
  end if;

  if v_order.status='pendiente' and st='aprobado' then
    select count(*)::integer into v_ticket_count
    from public.tickets t
    where t.raffle_id=v_order.raffle_id and t.order_id=oid;
    if v_ticket_count <> v_order.qty then
      raise exception 'No se puede aprobar: el pedido tiene % de % boletos reservados',
        v_ticket_count,v_order.qty;
    end if;
  end if;

  if st='cancelado' then
    delete from public.payment_reference_claims where order_id=oid;
  end if;

  update public.orders
  set status=st,
      cancel_reason=case when st='cancelado' then left(coalesce(reason,'Cancelado por administrador'),500) else null end,
      approved_at=case when st='aprobado' then clock_timestamp() else approved_at end,
      approved_by=case when st='aprobado' then v_actor else approved_by end,
      updated_at=clock_timestamp()
  where created_at=v_order.created_at and id=oid;

  if v_order.status='pendiente' and st='aprobado' then
    update public.raffle_inventory_shards
    set reserved_count=greatest(reserved_count-v_order.qty,0),
        sold_count=sold_count+v_order.qty,
        updated_at=clock_timestamp()
    where raffle_id=v_order.raffle_id
      and shard_id=coalesce(v_order.inventory_shard,0);
    get diagnostics v_rows = row_count;
    if v_rows <> 1 then
      raise exception 'No se pudo actualizar el contador de aprobación' using errcode='P0001';
    end if;

    insert into public.ticket_history(raffle_id,ticket_num,action,order_id,buyer_name,buyer_cedula,buyer_phone,metadata)
    select v_order.raffle_id,t.num,'approved',oid,v_order.name,v_order.cedula,v_order.phone,
           jsonb_build_object('approved_by',v_actor)
    from public.tickets t where t.raffle_id=v_order.raffle_id and t.order_id=oid;

    insert into public.ticket_events(raffle_id,num,order_id,buyer_name,buyer_cedula,buyer_phone,event_type,actor_id)
    select v_order.raffle_id,t.num,oid,v_order.name,v_order.cedula,v_order.phone,'aprobado',v_actor
    from public.tickets t where t.raffle_id=v_order.raffle_id and t.order_id=oid;

  elsif st='cancelado' then
    if v_order.status='pendiente' then
      update public.raffle_inventory_shards
      set reserved_count=greatest(reserved_count-v_order.qty,0),
          updated_at=clock_timestamp()
      where raffle_id=v_order.raffle_id
        and shard_id=coalesce(v_order.inventory_shard,0);
      get diagnostics v_rows = row_count;
      if v_rows <> 1 then
        raise exception 'No se pudo actualizar el contador de cancelación' using errcode='P0001';
      end if;
    else
      update public.raffle_inventory_shards
      set sold_count=greatest(sold_count-v_order.qty,0),
          updated_at=clock_timestamp()
      where raffle_id=v_order.raffle_id
        and shard_id=coalesce(v_order.inventory_shard,0);
      get diagnostics v_rows = row_count;
      if v_rows <> 1 then
        raise exception 'No se pudo actualizar el contador de cancelación' using errcode='P0001';
      end if;
    end if;

    insert into public.ticket_history(raffle_id,ticket_num,action,order_id,buyer_name,buyer_cedula,buyer_phone,metadata)
    select v_order.raffle_id,t.num,'cancelled',oid,v_order.name,v_order.cedula,v_order.phone,
           jsonb_build_object('reason',coalesce(reason,'Cancelado por administrador'))
    from public.tickets t where t.raffle_id=v_order.raffle_id and t.order_id=oid;

    insert into public.ticket_events(raffle_id,num,order_id,buyer_name,buyer_cedula,buyer_phone,event_type,reason,actor_id)
    select v_order.raffle_id,t.num,oid,v_order.name,v_order.cedula,v_order.phone,'cancelado',
           coalesce(reason,'Cancelado por administrador'),v_actor
    from public.tickets t where t.raffle_id=v_order.raffle_id and t.order_id=oid;

    delete from public.tickets where raffle_id=v_order.raffle_id and order_id=oid;
  end if;
end;
$function$;

create or replace function public.set_order_status(oid uuid, st text, reason text default null)
returns void
language sql
security invoker
set search_path = pg_catalog
as $function$
  select private.set_order_status_impl($1,$2,$3);
$function$;
revoke all on function private.set_order_status_impl(uuid,text,text) from public;
grant execute on function private.set_order_status_impl(uuid,text,text) to authenticated, service_role;
revoke all on function public.set_order_status(uuid,text,text) from public;
grant execute on function public.set_order_status(uuid,text,text) to authenticated, service_role;


create or replace function private.reassign_cancelled_order_impl(p_order_id uuid, p_preferred_num integer DEFAULT NULL::integer)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare
  v_o public.orders%rowtype;
  v_r public.raffles%rowtype;
  v_candidates integer[] := '{}'::integer[];
  v_assigned integer[] := '{}'::integer[];
  v_attempt integer := 0;
  v_needed integer;
  v_start integer;
  v_rows integer;
  v_shard_count integer;
  v_occupied bigint;
  v_available bigint;
begin
  if not public.has_admin_permission('tickets.manage') then
    raise exception 'Acceso denegado' using errcode='42501';
  end if;

  select * into v_o from public.orders where id=p_order_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_o.status <> 'cancelado' then
    raise exception 'Solo se pueden regenerar pedidos cancelados';
  end if;

  select * into v_r from public.raffles where id=v_o.raffle_id for update;
  if not found then raise exception 'Rifa no encontrada'; end if;

  select count(*),coalesce(sum(sold_count+reserved_count),0)
  into v_shard_count,v_occupied
  from public.raffle_inventory_shards
  where raffle_id=v_o.raffle_id;
  if v_shard_count <> 256 then
    raise exception 'Inventario distribuido no inicializado para esta rifa';
  end if;
  v_available := greatest(v_r.total::bigint-v_occupied,0);
  if v_available < v_o.qty then
    raise exception 'No hay suficientes boletos disponibles para regenerar el pedido';
  end if;

  if p_preferred_num is not null then
    if p_preferred_num < 0 or p_preferred_num >= v_r.total then
      raise exception 'Número fuera del rango de la rifa';
    end if;
    v_candidates := array_append(v_candidates,p_preferred_num);
  else
    select coalesce(array_agg(distinct candidate.num order by candidate.num),'{}'::integer[])
    into v_candidates
    from (
      select e.num
      from public.ticket_events e
      where e.raffle_id=v_o.raffle_id and e.order_id=v_o.id
        and e.event_type <> 'status_change'
      union
      select h.ticket_num
      from public.ticket_history h
      where h.raffle_id=v_o.raffle_id and h.order_id=v_o.id
    ) candidate;
  end if;

  select coalesce(array_agg(x order by x),'{}'::integer[])
  into v_assigned
  from unnest(v_candidates) x
  where x>=0 and x<v_r.total
    and not exists(select 1 from public.tickets t where t.raffle_id=v_o.raffle_id and t.num=x);

  -- Insertar primero los números históricos que siguen libres.
  insert into public.tickets(raffle_id,order_id,num)
  select v_o.raffle_id,v_o.id,x from unnest(v_assigned) x
  on conflict (raffle_id,num) do nothing;

  select coalesce(array_agg(t.num order by t.num),'{}'::integer[])
  into v_assigned
  from public.tickets t
  where t.raffle_id=v_o.raffle_id and t.order_id=v_o.id;

  v_needed := greatest(v_o.qty-cardinality(v_assigned),0);

  if v_available > greatest(v_o.qty::bigint*200,v_r.total::bigint/20) then
    while v_needed > 0 and v_attempt < 8 loop
      v_attempt := v_attempt+1;
      insert into public.tickets(raffle_id,order_id,num)
    select v_o.raffle_id,v_o.id,c.num
    from (
      select distinct public.secure_random_integer(v_r.total) num
      from generate_series(1,greatest(v_needed*50,250)) g
    ) c
    where not exists(
      select 1 from public.tickets t
      where t.raffle_id=v_o.raffle_id and t.num=c.num
    )
    and not c.num=any(v_assigned)
    order by gen_random_uuid()
    limit v_needed
    on conflict (raffle_id,num) do nothing;

    select coalesce(array_agg(t.num order by t.num),'{}'::integer[])
    into v_assigned
    from public.tickets t
    where t.raffle_id=v_o.raffle_id and t.order_id=v_o.id;

      v_needed := greatest(v_o.qty-cardinality(v_assigned),0);
    end loop;
  end if;

  -- Si los números históricos ya fueron ocupados, buscar circularmente los libres restantes.
  if v_needed > 0 then
    v_start := public.secure_random_integer(v_r.total);
    v_attempt := 0;
    while v_needed > 0 and v_attempt < 3 loop
      v_attempt := v_attempt + 1;
      insert into public.tickets(raffle_id,order_id,num)
      select v_o.raffle_id,v_o.id,c.num
      from (
        select g.n as num from generate_series(v_start,v_r.total-1) g(n)
        union all
        select g.n as num from generate_series(0,v_start-1) g(n)
      ) c
      where not exists (
        select 1 from public.tickets t
        where t.raffle_id=v_o.raffle_id and t.num=c.num
      )
      and not c.num=any(v_assigned)
      limit v_needed
      on conflict (raffle_id,num) do nothing;

      select coalesce(array_agg(t.num order by t.num),'{}'::integer[])
      into v_assigned
      from public.tickets t
      where t.raffle_id=v_o.raffle_id and t.order_id=v_o.id;
      v_needed := greatest(v_o.qty-cardinality(v_assigned),0);
      v_start := (v_start + greatest(1,v_r.total/3)) % v_r.total;
    end loop;
  end if;

  if cardinality(v_assigned) <> v_o.qty then
    raise exception 'No fue posible regenerar todos los boletos; no se modificó el pedido';
  end if;

  if v_o.ref is not null and btrim(v_o.ref)<>'' then
    insert into public.payment_reference_claims(ref_key,order_id,raffle_id)
    values(lower(btrim(v_o.ref)),v_o.id,v_o.raffle_id)
    on conflict(ref_key) do update
      set order_id=excluded.order_id,raffle_id=excluded.raffle_id
      where public.payment_reference_claims.order_id=excluded.order_id;
    if not found then raise exception 'La referencia del pedido ya fue utilizada por otra compra'; end if;
  end if;

  update public.orders
  set status='aprobado',cancel_reason=null,expires_at=null,
      approved_at=clock_timestamp(),approved_by=auth.uid(),updated_at=clock_timestamp()
  where created_at=v_o.created_at and id=v_o.id;

  update public.raffle_inventory_shards
  set sold_count=sold_count+v_o.qty, updated_at=clock_timestamp()
  where raffle_id=v_o.raffle_id
    and shard_id=coalesce(v_o.inventory_shard,0);
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'No se pudo actualizar el contador de regeneración' using errcode='P0001';
  end if;

  insert into public.ticket_history(
    raffle_id,ticket_num,action,order_id,buyer_name,buyer_cedula,buyer_phone,metadata
  )
  select v_o.raffle_id,x,'regenerated',v_o.id,v_o.name,v_o.cedula,v_o.phone,
         jsonb_build_object('preferred_num',p_preferred_num,'actor_id',auth.uid())
  from unnest(v_assigned) x;

  insert into public.ticket_events(
    raffle_id,num,order_id,buyer_name,buyer_cedula,buyer_phone,event_type,reason,ref,actor_id
  )
  select v_o.raffle_id,x,v_o.id,v_o.name,v_o.cedula,v_o.phone,
         'regenerado','Regeneración administrativa',v_o.ref,auth.uid()
  from unnest(v_assigned) x;

  return json_build_object(
    'ok',true,'assigned',v_assigned,'message',format('Regenerados %s boletos.',cardinality(v_assigned))
  );
end;
$function$;

create or replace function public.reassign_cancelled_order(p_order_id uuid, p_preferred_num integer default null)
returns json
language sql
security invoker
set search_path = pg_catalog
as $function$
  select private.reassign_cancelled_order_impl($1,$2);
$function$;
revoke all on function private.reassign_cancelled_order_impl(uuid,integer) from public;
grant execute on function private.reassign_cancelled_order_impl(uuid,integer) to authenticated, service_role;
revoke all on function public.reassign_cancelled_order(uuid,integer) from public;
grant execute on function public.reassign_cancelled_order(uuid,integer) to authenticated, service_role;


create or replace function private.raffle_sold_impl(r uuid)
returns integer
language sql
stable security definer
set search_path = pg_catalog
as $function$
  select coalesce(sum(sold_count),0)::integer
  from public.raffle_inventory_shards
  where raffle_id=r;
$function$;

create or replace function public.raffle_sold(r uuid)
returns integer
language sql
stable
security invoker
set search_path = pg_catalog
as $function$
  select private.raffle_sold_impl($1);
$function$;
revoke all on function private.raffle_sold_impl(uuid) from public;
grant execute on function private.raffle_sold_impl(uuid) to anon, authenticated, service_role;
revoke all on function public.raffle_sold(uuid) from public;
grant execute on function public.raffle_sold(uuid) to anon, authenticated, service_role;


create or replace function private.raffle_reserved_impl(r uuid)
returns integer
language sql
stable security definer
set search_path = pg_catalog
as $function$
  select coalesce(sum(reserved_count),0)::integer
  from public.raffle_inventory_shards
  where raffle_id=r;
$function$;

create or replace function public.raffle_reserved(r uuid)
returns integer
language sql
stable
security invoker
set search_path = pg_catalog
as $function$
  select private.raffle_reserved_impl($1);
$function$;
revoke all on function private.raffle_reserved_impl(uuid) from public;
grant execute on function private.raffle_reserved_impl(uuid) to anon, authenticated, service_role;
revoke all on function public.raffle_reserved(uuid) from public;
grant execute on function public.raffle_reserved(uuid) to anon, authenticated, service_role;


revoke all on function public.raffle_sold(uuid) from public;
revoke all on function public.raffle_reserved(uuid) from public;
grant execute on function public.raffle_sold(uuid) to anon,authenticated,service_role;
grant execute on function public.raffle_reserved(uuid) to anon,authenticated,service_role;

notify pgrst, 'reload schema';
