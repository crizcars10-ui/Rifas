-- Rifas: integridad transaccional, permisos y auditoría
-- Proyecto: dyzlprijwoxyxvynlkai
-- Esta migración se ejecuta SOLO después de revisar el preflight.
-- No elimina tablas antiguas ni vistas materializadas.

begin;


-- Registro global de referencias de pago. orders está particionada por fecha,
-- por lo que un UNIQUE global sobre ref no es posible en esa tabla.
create table if not exists public.payment_reference_claims (
  ref_key text primary key,
  order_id uuid not null,
  raffle_id uuid not null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists payment_reference_claims_order_idx
  on public.payment_reference_claims(order_id);
alter table public.payment_reference_claims enable row level security;
revoke all on public.payment_reference_claims from public,anon,authenticated;

do $$
begin
  if exists (
    select 1 from public.orders
    where ref is not null and btrim(ref)<>'' and status<>'cancelado'
    group by lower(btrim(ref)) having count(*)>1
  ) then
    raise exception 'ABORTADO: hay referencias de pago repetidas en pedidos activos.';
  end if;
end $$;

insert into public.payment_reference_claims(ref_key,order_id,raffle_id,created_at)
select lower(btrim(o.ref)),o.id,o.raffle_id,o.created_at
from public.orders o
where o.ref is not null and btrim(o.ref)<>'' and o.status<>'cancelado'
on conflict(ref_key) do nothing;

-- 1) Preflight: no crear el índice único si los datos ya están duplicados.
do $$
begin
  if exists (
    select 1 from public.tickets
    group by raffle_id, num having count(*) > 1
  ) then
    raise exception 'ABORTADO: existen boletos duplicados por (raffle_id,num). Resolver duplicados antes de continuar.';
  end if;

  if exists (
    select 1 from public.tickets t
    left join public.raffles r on r.id=t.raffle_id
    where r.id is null or t.num < 0 or t.num >= r.total
  ) then
    raise exception 'ABORTADO: existen boletos huérfanos o fuera del rango de su rifa.';
  end if;

  if exists (
    select 1 from public.tickets t
    left join public.orders o on o.id=t.order_id
    where o.id is null
  ) then
    raise exception 'ABORTADO: existen boletos cuyo pedido no existe.';
  end if;
end $$;

-- 2) Garantía física contra dos compras del mismo número.
create unique index if not exists tickets_raffle_num_uq
  on public.tickets (raffle_id, num);

create index if not exists tickets_order_id_idx
  on public.tickets (order_id);

create index if not exists ticket_history_raffle_num_time_idx
  on public.ticket_history (raffle_id, ticket_num, created_at desc);

create index if not exists orders_raffle_status_created_idx
  on public.orders (raffle_id, status, created_at desc);

-- 3) Reserva de boletos: la restricción UNIQUE arbitra las carreras concurrentes.
-- No recorre generate_series(0,total-1) para cada compra.
create or replace function public.create_order(
  r uuid, ced text, nm text, ph text, st text,
  q integer, mth text, pick integer[] default null
) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_raffle public.raffles%rowtype;
  v_order_id uuid;
  v_nums integer[] := '{}'::integer[];
  v_added integer;
  v_attempt integer := 0;
  v_currency_amount numeric;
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
  for key share;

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

  v_currency_amount := q * v_raffle.price_usd * v_raffle.rate;

  insert into public.orders (
    raffle_id, cedula, name, phone, state, qty, method, status,
    amount_bs, amount_currency, currency, fx_rate_snapshot,
    requested_nums, expires_at, created_at, updated_at
  ) values (
    r, btrim(ced), btrim(nm), btrim(ph), coalesce(nullif(btrim(st),''),'—'),
    q, btrim(mth), 'pendiente', v_currency_amount,
    q * v_raffle.price_usd, 'VES', v_raffle.rate,
    pick, clock_timestamp() + interval '30 minutes', clock_timestamp(), clock_timestamp()
  ) returning id into v_order_id;

  if v_raffle.pick_mode='choose' then
    insert into public.tickets(raffle_id,order_id,num)
    select r,v_order_id,x from unnest(pick) x
    on conflict (raffle_id,num) do nothing
    ;
    select coalesce(array_agg(t.num order by t.num),'{}'::integer[])
      into v_nums from public.tickets t where t.raffle_id=r and t.order_id=v_order_id;
  else
    -- Muestreo acotado con reintentos; cada inserción compite mediante UNIQUE.
    while cardinality(v_nums) < q and v_attempt < 6 loop
      v_attempt := v_attempt + 1;
      insert into public.tickets(raffle_id,order_id,num)
      select r,v_order_id,c.num
      from (
        select distinct floor(random()*v_raffle.total)::integer as num
        from generate_series(1, greatest((q-cardinality(v_nums))*40, 200)) g
      ) c
      where not exists (
        select 1 from public.tickets t
        where t.raffle_id=r and t.num=c.num
      )
      order by random()
      limit (q-cardinality(v_nums))
      on conflict (raffle_id,num) do nothing;

      select count(*) into v_added
      from public.tickets t where t.raffle_id=r and t.order_id=v_order_id;
      select coalesce(array_agg(t.num order by t.num),'{}'::integer[])
        into v_nums from public.tickets t
        where t.raffle_id=r and t.order_id=v_order_id;
    end loop;
  end if;

  if cardinality(v_nums) <> q then
    raise exception 'No se pudieron reservar todos los boletos. Intenta nuevamente.' using errcode='P0005';
  end if;

  update public.raffles
  set reserved_count = reserved_count + q
  where id=r;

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
$$;

-- 4) Cambios de estado seguros: solo administradores; no se intenta asignar NULL
-- a tickets.order_id (columna NOT NULL). Al cancelar se registra y luego se libera.
create or replace function public.set_order_status(
  oid uuid, st text, reason text default null
) returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders%rowtype;
  v_actor uuid := auth.uid();
  v_ticket_count integer;
begin
  if coalesce(auth.role(),'postgres') not in ('service_role','postgres') and not public.is_admin() then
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
    update public.raffles
    set reserved_count=greatest(reserved_count-v_order.qty,0),
        sold_count=sold_count+v_order.qty,
        sold=sold+v_order.qty
    where id=v_order.raffle_id;

    insert into public.ticket_history(raffle_id,ticket_num,action,order_id,buyer_name,buyer_cedula,buyer_phone,metadata)
    select v_order.raffle_id,t.num,'approved',oid,v_order.name,v_order.cedula,v_order.phone,
           jsonb_build_object('approved_by',v_actor)
    from public.tickets t where t.raffle_id=v_order.raffle_id and t.order_id=oid;

    insert into public.ticket_events(raffle_id,num,order_id,buyer_name,buyer_cedula,buyer_phone,event_type,actor_id)
    select v_order.raffle_id,t.num,oid,v_order.name,v_order.cedula,v_order.phone,'aprobado',v_actor
    from public.tickets t where t.raffle_id=v_order.raffle_id and t.order_id=oid;

  elsif v_order.status='pendiente' and st='cancelado' then
    update public.raffles
    set reserved_count=greatest(reserved_count-v_order.qty,0)
    where id=v_order.raffle_id;

    insert into public.ticket_history(raffle_id,ticket_num,action,order_id,buyer_name,buyer_cedula,buyer_phone,metadata)
    select v_order.raffle_id,t.num,'cancelled',oid,v_order.name,v_order.cedula,v_order.phone,
           jsonb_build_object('reason',coalesce(reason,'Cancelado por administrador'))
    from public.tickets t where t.raffle_id=v_order.raffle_id and t.order_id=oid;

    insert into public.ticket_events(raffle_id,num,order_id,buyer_name,buyer_cedula,buyer_phone,event_type,reason,actor_id)
    select v_order.raffle_id,t.num,oid,v_order.name,v_order.cedula,v_order.phone,'cancelado',
           coalesce(reason,'Cancelado por administrador'),v_actor
    from public.tickets t where t.raffle_id=v_order.raffle_id and t.order_id=oid;

    delete from public.tickets where raffle_id=v_order.raffle_id and order_id=oid;

  elsif v_order.status='aprobado' and st='cancelado' then
    update public.raffles
    set sold_count=greatest(sold_count-v_order.qty,0),
        sold=greatest(sold-v_order.qty,0)
    where id=v_order.raffle_id;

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
$$;

-- 5) Expiración en lotes, sin advisory lock de sesión ni UPDATE inválido.
create or replace function public.clean_expired_orders()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  if coalesce(auth.role(),'postgres') not in ('service_role','postgres') and not public.is_admin() then
    raise exception 'No autorizado' using errcode='42501';
  end if;

  for v_id in
    select id from public.orders
    where status='pendiente' and expires_at < clock_timestamp()
    order by expires_at
    for update skip locked
    limit 500
  loop
    perform public.set_order_status(v_id,'cancelado','Expiró sin comprobante');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- 6) Adjuntar comprobante mediante RPC. No se concede UPDATE directo de orders.
create or replace function public.attach_proof(oid uuid, rf text, url text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_order public.orders%rowtype; v_claimed integer;
begin
  if oid is null or nullif(btrim(rf),'') is null or length(btrim(rf)) > 120 then
    raise exception 'Referencia o pedido inválido' using errcode='22023';
  end if;
  if url is null or length(url)>300 or url !~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]{1,180}$' then
    raise exception 'Ruta de comprobante inválida' using errcode='22023';
  end if;

  select * into v_order from public.orders where id=oid for update;
  if not found or v_order.status <> 'pendiente'
     or v_order.expires_at < clock_timestamp() then
    raise exception 'Pedido no encontrado, vencido o no editable';
  end if;
  if split_part(url,'/',1) <> v_order.raffle_id::text then
    raise exception 'El comprobante no corresponde a esta rifa';
  end if;
  delete from public.payment_reference_claims
  where order_id=oid and ref_key<>lower(btrim(rf));
  insert into public.payment_reference_claims(ref_key,order_id,raffle_id)
  values(lower(btrim(rf)),oid,v_order.raffle_id)
  on conflict(ref_key) do update
    set order_id=excluded.order_id, raffle_id=excluded.raffle_id
    where public.payment_reference_claims.order_id=excluded.order_id;
  get diagnostics v_claimed = row_count;
  if v_claimed=0 then raise exception 'Referencia duplicada'; end if;

  update public.orders
  set ref=btrim(rf),proof_url=url,updated_at=clock_timestamp()
  where created_at=v_order.created_at and id=oid;

  insert into public.ticket_history(raffle_id,ticket_num,action,order_id,buyer_name,buyer_cedula,metadata)
  select v_order.raffle_id,t.num,'proof_attached',oid,v_order.name,v_order.cedula,
         jsonb_build_object('ref',btrim(rf))
  from public.tickets t where t.raffle_id=v_order.raffle_id and t.order_id=oid;
end;
$$;

-- 7) RPC de auditoría con la forma JSON que consume el panel de administración.
drop function if exists public.ticket_status(uuid,integer);

create function public.ticket_status(r uuid,n integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $fn$
declare
  v_total integer;
  v_active record;
  v_last record;
  v_history jsonb;
  v_free boolean;
begin
  if not public.is_admin() then raise exception 'No autorizado' using errcode='42501'; end if;
  select total into v_total from public.raffles where id=r;
  if not found or n is null or n<0 or n>=v_total then
    raise exception 'Rifa o número inválido' using errcode='22023';
  end if;

  select t.order_id,o.status,o.name,o.cedula,o.phone,o.cancel_reason,o.ref
  into v_active
  from public.tickets t join public.orders o on o.id=t.order_id
  where t.raffle_id=r and t.num=n and o.status in ('pendiente','aprobado')
  limit 1;
  v_free := not found;

  select h.order_id,h.action,h.buyer_name,h.buyer_cedula,h.buyer_phone,h.created_at,
         o.cancel_reason,h.reason,h.ref,o.ref as order_ref
  into v_last
  from (
    select e.order_id,e.event_type as action,e.buyer_name,e.buyer_cedula,e.buyer_phone,
           e.created_at,e.reason,e.ref
    from public.ticket_events e
    where e.raffle_id=r and e.num=n and e.event_type <> 'status_change'
    union all
    select th.order_id,th.action,th.buyer_name,th.buyer_cedula,th.buyer_phone,
           th.created_at,null::text,null::text
    from public.ticket_history th
    where th.raffle_id=r and th.ticket_num=n
      and not exists (
        select 1 from public.ticket_events e
        where e.raffle_id=th.raffle_id and e.num=th.ticket_num
          and e.order_id=th.order_id and e.event_type <> 'status_change'
      )
  ) h
  left join public.orders o on o.id=h.order_id
  order by h.created_at desc limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'name',coalesce(h.buyer_name,o.name,'—'),
    'status',case h.action
      when 'reserved' then 'pendiente' when 'reservado' then 'pendiente'
      when 'purchased' then 'pendiente'
      when 'approved' then 'aprobado' when 'aprobado' then 'aprobado'
      when 'cancelled' then 'cancelado' when 'cancelado' then 'cancelado'
      when 'regenerated' then 'regenerado' when 'regenerado' then 'regenerado'
      else h.action end,
    'cedula',coalesce(h.buyer_cedula,o.cedula),
    'phone',coalesce(h.buyer_phone,o.phone),
    'created_at',h.created_at,
    'cancel_reason',coalesce(o.cancel_reason,h.reason),
    'ref',coalesce(h.ref,o.ref)
  ) order by h.created_at desc),'[]'::jsonb)
  into v_history
  from (
    select e.order_id,e.event_type as action,e.buyer_name,e.buyer_cedula,e.buyer_phone,
           e.created_at,e.reason,e.ref
    from public.ticket_events e
    where e.raffle_id=r and e.num=n and e.event_type <> 'status_change'
    union all
    select th.order_id,th.action,th.buyer_name,th.buyer_cedula,th.buyer_phone,
           th.created_at,null::text,null::text
    from public.ticket_history th
    where th.raffle_id=r and th.ticket_num=n
      and not exists (
        select 1 from public.ticket_events e
        where e.raffle_id=th.raffle_id and e.num=th.ticket_num
          and e.order_id=th.order_id and e.event_type <> 'status_change'
      )
  ) h
  left join public.orders o on o.id=h.order_id;

  return jsonb_build_object(
    'free',v_free,
    'status',case when v_free then coalesce(v_last.action,'libre') else v_active.status end,
    'order_id',case when not v_free then v_active.order_id else v_last.order_id end,
    'name',case when not v_free then v_active.name else v_last.buyer_name end,
    'cedula',case when not v_free then v_active.cedula else v_last.buyer_cedula end,
    'phone',case when not v_free then v_active.phone else v_last.buyer_phone end,
    'cancel_reason',coalesce(v_last.cancel_reason,v_last.reason),
    'ref',case when not v_free then v_active.ref else coalesce(v_last.ref,v_last.order_ref) end,
    'message',case when v_free then 'El boleto no tiene una reserva o venta activa.' else null end,
    'history',v_history
  );
end;
$fn$;

-- 8) Contador real desde inventario activo; no depende de vistas materializadas antiguas.
create or replace function public.raffle_sold(r uuid)
returns integer
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select count(*)::integer
  from public.tickets t
  join public.orders o on o.id=t.order_id
  where t.raffle_id=r and o.status='aprobado';
$$;

-- Reconcile denormalized counters from the authoritative active inventory.
update public.raffles r
set sold_count = coalesce((
      select count(*) from public.tickets t join public.orders o on o.id=t.order_id
      where t.raffle_id=r.id and o.status='aprobado'
    ),0),
    sold = coalesce((
      select count(*) from public.tickets t join public.orders o on o.id=t.order_id
      where t.raffle_id=r.id and o.status='aprobado'
    ),0),
    reserved_count = coalesce((
      select count(*) from public.tickets t join public.orders o on o.id=t.order_id
      where t.raffle_id=r.id and o.status='pendiente'
    ),0);


-- 11) RPC de comprobación de referencia: evita SELECT público sobre órdenes/PII.
create or replace function public.order_reference_exists(p_ref text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists(
    select 1 from public.payment_reference_claims c
    where c.ref_key=lower(btrim(p_ref))
  );
$$;

-- 12) Consulta de compras por cédula sin exponer acceso directo a orders.
-- La salida no incluye cédula, teléfono ni correo; los números se leen del inventario
-- activo o de la bitácora si el pedido fue cancelado.
-- Reemplaza la función conservando su firma pública y dependencias.
create or replace function public.my_orders(ced text)
returns table(
  id uuid, raffle text, raffle_id uuid, qty integer, status text,
  amount_bs numeric, amount_currency numeric, currency text,
  nums integer[], total integer, created_at timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select o.id, r.title, o.raffle_id, o.qty, o.status,
         o.amount_bs, o.amount_currency, o.currency,
         coalesce(active.nums, history.nums, '{}'::integer[]),
         r.total, o.created_at
  from public.orders o
  join public.raffles r on r.id=o.raffle_id
  left join lateral (
    select array_agg(t.num order by t.num) nums
    from public.tickets t
    where t.raffle_id=o.raffle_id and t.order_id=o.id
  ) active on true
  left join lateral (
    select array_agg(distinct nums_source.num order by nums_source.num) nums
    from (
      select e.num
      from public.ticket_events e
      where e.raffle_id=o.raffle_id and e.order_id=o.id
        and e.event_type <> 'status_change'
      union
      select h.ticket_num
      from public.ticket_history h
      where h.raffle_id=o.raffle_id and h.order_id=o.id
    ) nums_source
  ) history on true
  where length(btrim(coalesce(ced,''))) between 4 and 40
    and regexp_replace(o.cedula,'[^[:alnum:]]','','g')
        = regexp_replace(btrim(ced),'[^[:alnum:]]','','g')
  order by o.created_at desc
  limit 50;
$$;

-- 13) Inventario ocupado real, no vista materializada antigua.
create or replace function public.get_taken_tickets(r uuid)
returns integer[]
language sql
stable
security definer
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


-- Exponer únicamente el estado y el nombre de pila; nunca cédula, teléfono,
-- correo ni UUID del pedido. La función antigua ticket_owner queda cerrada.
create or replace function public.ticket_owner_public(r uuid,n integer)
returns table(status text, display_name text)
language sql
stable
security definer
set search_path = pg_catalog, public
as $ticket_public$
  select o.status,
         case when o.status='aprobado'
              then split_part(btrim(o.name),' ',1)
              else null end as display_name
  from public.tickets t
  join public.orders o
    on o.id=t.order_id and o.raffle_id=t.raffle_id
  where t.raffle_id=r and t.num=n
    and o.status in ('pendiente','aprobado')
  limit 1;
$ticket_public$;

revoke all on function public.ticket_owner(uuid,integer) from public,anon,authenticated;
revoke all on function public.ticket_owner_public(uuid,integer) from public;
grant execute on function public.ticket_owner_public(uuid,integer) to anon,authenticated;

-- 14) El cliente solo puede preguntar si una referencia está usada.
revoke all on function public.order_reference_exists(text) from public;
grant execute on function public.order_reference_exists(text) to anon,authenticated;
revoke all on function public.my_orders(text) from public;
grant execute on function public.my_orders(text) to anon,authenticated;
revoke all on function public.get_taken_tickets(uuid) from public;
grant execute on function public.get_taken_tickets(uuid) to anon,authenticated;


-- 15) Endurecer funciones auxiliares SECURITY DEFINER antiguas.
-- attach_order_extra sigue siendo RPC público del flujo de compra; su identificador
-- UUID actúa como capacidad de edición limitada a pedidos pendientes y recientes.
alter function public.attach_order_extra(uuid,text,text,numeric,integer[])
  set search_path = pg_catalog, public;

-- Estas funciones son triggers internos; nadie debe invocarlas como RPC.
revoke all on function public.log_order_status_change() from public,anon,authenticated;
revoke all on function public.log_order_ticket_action() from public,anon,authenticated;
revoke all on function public.log_ticket_action() from public,anon,authenticated;
alter function public.log_order_status_change() set search_path = pg_catalog, public;
alter function public.log_order_ticket_action() set search_path = pg_catalog, public;
alter function public.log_ticket_action() set search_path = pg_catalog, public;


-- 16) Regeneración administrativa consistente con inventario único e historial.
create or replace function public.reassign_cancelled_order(
  p_order_id uuid, p_preferred_num integer default null
) returns json
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_o public.orders%rowtype;
  v_r public.raffles%rowtype;
  v_candidates integer[] := '{}'::integer[];
  v_assigned integer[] := '{}'::integer[];
  v_attempt integer := 0;
  v_needed integer;
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado' using errcode='42501';
  end if;

  select * into v_o from public.orders where id=p_order_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_o.status <> 'cancelado' then
    raise exception 'Solo se pueden regenerar pedidos cancelados';
  end if;

  select * into v_r from public.raffles where id=v_o.raffle_id for update;
  if not found then raise exception 'Rifa no encontrada'; end if;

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

  while v_needed > 0 and v_attempt < 8 loop
    v_attempt := v_attempt+1;
    insert into public.tickets(raffle_id,order_id,num)
    select v_o.raffle_id,v_o.id,c.num
    from (
      select distinct floor(random()*v_r.total)::integer num
      from generate_series(1,greatest(v_needed*50,250)) g
    ) c
    where not exists(
      select 1 from public.tickets t
      where t.raffle_id=v_o.raffle_id and t.num=c.num
    )
    and not c.num=any(v_assigned)
    order by random()
    limit v_needed
    on conflict (raffle_id,num) do nothing;

    select coalesce(array_agg(t.num order by t.num),'{}'::integer[])
    into v_assigned
    from public.tickets t
    where t.raffle_id=v_o.raffle_id and t.order_id=v_o.id;

    v_needed := greatest(v_o.qty-cardinality(v_assigned),0);
  end loop;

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

  update public.raffles
  set sold_count=sold_count+v_o.qty,sold=sold+v_o.qty
  where id=v_o.raffle_id;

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
$$;
revoke all on function public.reassign_cancelled_order(uuid,integer) from public,anon;
grant execute on function public.reassign_cancelled_order(uuid,integer) to authenticated,service_role;

-- Sustituir el limpiador auxiliar antiguo: expiración también libera inventario.
create or replace function public.clean_expired_orders_for_raffle(r uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_id uuid; v_qty integer; v_released integer := 0;
begin
  for v_id,v_qty in
    select id,qty from public.orders
    where raffle_id=r and status='pendiente'
      and expires_at is not null and expires_at<clock_timestamp()
    order by expires_at
    for update skip locked
    limit 500
  loop
    perform public.set_order_status(v_id,'cancelado','Expiró sin comprobante');
    v_released := v_released + v_qty;
  end loop;
  return v_released;
end;
$$;

-- 17) Cerrar RPCs internas obsoletas que podían forzar escaneos masivos.
revoke all on function public.tickets_available(uuid) from public,anon,authenticated;
revoke all on function public.clean_expired_orders_for_raffle(uuid) from public,anon,authenticated;
revoke all on function public.allocate_free_tickets(uuid,integer,integer[]) from public,anon,authenticated;

-- Leaderboards e historial son endpoints públicos deliberados, pero con search_path fijo.
alter function public.top_buyers(uuid) set search_path = pg_catalog, public;
alter function public.raffle_history(integer) set search_path = pg_catalog, public;

-- 18) Programar expiración automática si pg_cron está instalado.
-- No instala extensiones ni genera servicios/cargos externos.
do $$
begin
  if to_regclass('cron.job') is not null then
    if not exists (select 1 from cron.job where jobname='rifas-expire-orders') then
      perform cron.schedule(
        'rifas-expire-orders',
        '* * * * *',
        'select public.clean_expired_orders();'
      );
    end if;
  end if;
end;
$$;

-- 9) RLS: datos personales y pedidos solo visibles por administradores.
alter table public.orders enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_history enable row level security;
alter table public.ticket_events enable row level security;

drop policy if exists orders_admin_select on public.orders;
create policy orders_admin_select on public.orders
  for select to authenticated using ((select public.is_admin()));

drop policy if exists tickets_admin_select on public.tickets;
create policy tickets_admin_select on public.tickets
  for select to authenticated using ((select public.is_admin()));

drop policy if exists ticket_history_admin_select on public.ticket_history;
create policy ticket_history_admin_select on public.ticket_history
  for select to authenticated using ((select public.is_admin()));

drop policy if exists ticket_events_admin_select on public.ticket_events;
create policy ticket_events_admin_select on public.ticket_events
  for select to authenticated using ((select public.is_admin()));

revoke all on public.orders,public.tickets,public.ticket_history,public.ticket_events from anon,authenticated;
grant select on public.orders,public.tickets to authenticated;
grant select on public.ticket_history,public.ticket_events to authenticated;

-- 10) RPC grants mínimos.
revoke all on function public.create_order(uuid,text,text,text,text,integer,text,integer[]) from public;
grant execute on function public.create_order(uuid,text,text,text,text,integer,text,integer[]) to anon,authenticated;

revoke all on function public.set_order_status(uuid,text,text) from public,anon;
grant execute on function public.set_order_status(uuid,text,text) to authenticated,service_role;

revoke all on function public.clean_expired_orders() from public,anon;
grant execute on function public.clean_expired_orders() to authenticated,service_role;

revoke all on function public.attach_proof(uuid,text,text) from public;
grant execute on function public.attach_proof(uuid,text,text) to anon,authenticated;

revoke all on function public.ticket_status(uuid,integer) from public,anon;
grant execute on function public.ticket_status(uuid,integer) to authenticated;

revoke all on function public.raffle_sold(uuid) from public;
grant execute on function public.raffle_sold(uuid) to anon,authenticated;

commit;

-- POSTCHECKS (ejecutar después de aplicar):
-- select count(*) from (select raffle_id,num from public.tickets group by 1,2 having count(*)>1) d;
-- select p.proname,p.prosecdef,p.proconfig,p.proacl from pg_proc p join pg_namespace n on n.oid=p.pronamespace
-- where n.nspname='public' and p.proname in ('create_order','set_order_status','clean_expired_orders','attach_proof','ticket_status');
-- select relname,relrowsecurity from pg_class where oid in
-- ('public.orders'::regclass,'public.tickets'::regclass,'public.ticket_history'::regclass,'public.ticket_events'::regclass);
