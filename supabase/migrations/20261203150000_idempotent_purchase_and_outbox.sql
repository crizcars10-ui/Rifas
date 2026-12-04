-- Compra idempotente y cola transaccional de eventos.
-- Esta migración es aditiva: no cambia pedidos existentes ni el inventario actual.
-- Aplicar después de desplegar el frontend compatible con create_order_idempotent.

set local lock_timeout = '3s';
set local statement_timeout = '60s';

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

do $function$
begin
  if to_regprocedure('extensions.digest(text,text)') is null then
    raise exception 'Se requiere pgcrypto.digest(text,text) en el esquema extensions para idempotencia SHA-256.';
  end if;
end;
$function$;

create table if not exists public.purchase_idempotency (
  idempotency_key uuid primary key,
  request_hash text not null check (length(request_hash) = 64),
  order_id uuid not null,
  raffle_id uuid not null references public.raffles(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists purchase_idempotency_order_idx
  on public.purchase_idempotency(order_id);
alter table public.purchase_idempotency enable row level security;
revoke all on public.purchase_idempotency from public, anon, authenticated;

create table if not exists public.purchase_outbox (
  event_id uuid primary key default gen_random_uuid(),
  event_type text not null,
  aggregate_id uuid not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending','processing','done','dead')),
  attempts integer not null default 0 check (attempts >= 0),
  available_at timestamptz not null default clock_timestamp(),
  locked_at timestamptz,
  locked_by text,
  last_error text,
  created_at timestamptz not null default clock_timestamp(),
  processed_at timestamptz
);
create index if not exists purchase_outbox_ready_idx
  on public.purchase_outbox(available_at, created_at)
  where status in ('pending','processing');
alter table public.purchase_outbox enable row level security;
revoke all on public.purchase_outbox from public, anon, authenticated;

-- La llave serializa solamente reintentos de la misma operación.
-- La reserva real sigue ocurriendo en create_order, dentro de esta misma transacción.
create or replace function private.create_order_idempotent_impl(
  p_idempotency_key uuid,
  r uuid, ced text, nm text, ph text, st text,
  q integer, mth text, pick integer[] default null
) returns uuid
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_hash text;
  v_existing_hash text;
  v_existing_order uuid;
  v_order_id uuid;
begin
  if p_idempotency_key is null then
    raise exception 'Falta la clave de idempotencia' using errcode='22023';
  end if;

  v_hash := encode(extensions.digest(jsonb_build_object(
    'raffle_id',r,'cedula',btrim(coalesce(ced,'')),
    'name',btrim(coalesce(nm,'')),'phone',btrim(coalesce(ph,'')),
    'state',coalesce(nullif(btrim(st),''),'—'),
    'qty',q,'method',btrim(coalesce(mth,'')),'pick',(select array_agg(x order by x) from unnest(pick) as u(x))
  )::text, 'sha256'),'hex');

  perform pg_advisory_xact_lock(
    hashtextextended(p_idempotency_key::text, 20261203)
  );

  select request_hash, order_id
    into v_existing_hash, v_existing_order
  from public.purchase_idempotency
  where idempotency_key = p_idempotency_key;

  if found then
    if v_existing_hash <> v_hash then
      raise exception 'La clave de compra ya fue utilizada con otros datos. Inicia una nueva compra.'
        using errcode='22023';
    end if;
    return v_existing_order;
  end if;

  v_order_id := public.create_order(r,ced,nm,ph,st,q,mth,pick);

  insert into public.purchase_idempotency(
    idempotency_key, request_hash, order_id, raffle_id
  ) values (
    p_idempotency_key, v_hash, v_order_id, r
  );

  insert into public.purchase_outbox(event_type,aggregate_id,payload)
  values (
    'purchase.reserved',
    v_order_id,
    jsonb_build_object('order_id',v_order_id,'raffle_id',r,'quantity',q)
  );

  return v_order_id;
end;
$$;

revoke all on function private.create_order_idempotent_impl(uuid,uuid,text,text,text,text,integer,text,integer[])
  from public;
grant execute on function private.create_order_idempotent_impl(uuid,uuid,text,text,text,text,integer,text,integer[])
  to anon, authenticated, service_role;

create or replace function public.create_order_idempotent(
  p_idempotency_key uuid,
  r uuid, ced text, nm text, ph text, st text,
  q integer, mth text, pick integer[] default null
) returns uuid
language sql
security invoker
set search_path = pg_catalog
as $function$
  select private.create_order_idempotent_impl($1,$2,$3,$4,$5,$6,$7,$8,$9);
$function$;

revoke all on function public.create_order_idempotent(uuid,uuid,text,text,text,text,integer,text,integer[]) from public;
grant execute on function public.create_order_idempotent(uuid,uuid,text,text,text,text,integer,text,integer[])
  to anon, authenticated, service_role;

-- Evita duplicar eventos de historial cuando el cliente repite el mismo attach
-- después de perder la respuesta HTTP.
create or replace function private.attach_proof_impl(oid uuid, rf text, url text)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_order public.orders%rowtype;
  v_claimed integer;
begin
  if oid is null or nullif(btrim(rf),'') is null or length(btrim(rf)) > 120 then
    raise exception 'Referencia o pedido inválido' using errcode='22023';
  end if;
  if url is null or length(url)>300
     or url !~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]{1,180}$' then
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

  if v_order.ref = btrim(rf) and v_order.proof_url = url then
    return;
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

  insert into public.ticket_history(
    raffle_id,ticket_num,action,order_id,buyer_name,buyer_cedula,metadata
  )
  select v_order.raffle_id,t.num,'proof_attached',oid,v_order.name,v_order.cedula,
         jsonb_build_object('ref',btrim(rf))
  from public.tickets t
  where t.raffle_id=v_order.raffle_id and t.order_id=oid;
end;
$function$;

revoke all on function private.attach_proof_impl(uuid,text,text) from public;
grant execute on function private.attach_proof_impl(uuid,text,text) to anon, authenticated, service_role;

create or replace function public.attach_proof(oid uuid, rf text, url text)
returns void
language sql
security invoker
set search_path = pg_catalog
as $function$
  select private.attach_proof_impl($1,$2,$3);
$function$;

revoke all on function public.attach_proof(uuid,text,text) from public;
grant execute on function public.attach_proof(uuid,text,text) to anon, authenticated, service_role;

-- Cola duradera para efectos posteriores a la reserva (notificaciones,
-- sincronización y tareas administrativas). La asignación de boletos no se
-- difiere: permanece atómica y síncrona para no vender boletos sin reservarlos.
create or replace function public.claim_purchase_outbox(
  p_worker_id text, p_limit integer default 25
)
returns table(event_id uuid,event_type text,aggregate_id uuid,payload jsonb,attempts integer)
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if nullif(btrim(p_worker_id),'') is null then
    raise exception 'Identificador de trabajador requerido' using errcode='22023';
  end if;
  return query
  with picked as (
    select o.event_id
    from public.purchase_outbox o
    where (
      o.status='pending'
      or (o.status='processing' and o.locked_at < clock_timestamp()-interval '2 minutes')
    ) and o.available_at <= clock_timestamp()
    order by o.created_at
    for update skip locked
    limit greatest(1,least(coalesce(p_limit,25),100))
  ), updated as (
    update public.purchase_outbox o
    set status='processing', attempts=o.attempts+1,
        locked_at=clock_timestamp(), locked_by=p_worker_id
    from picked p
    where o.event_id=p.event_id
    returning o.event_id,o.event_type,o.aggregate_id,o.payload,o.attempts
  )
  select u.event_id,u.event_type,u.aggregate_id,u.payload,u.attempts
  from updated u;
end;
$$;

create or replace function public.ack_purchase_outbox(
  p_event_id uuid, p_worker_id text
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare v_rows integer;
begin
  update public.purchase_outbox
  set status='done',processed_at=clock_timestamp(),locked_at=null,locked_by=null,last_error=null
  where event_id=p_event_id and status='processing' and locked_by=p_worker_id;
  get diagnostics v_rows=row_count;
  return v_rows=1;
end;
$$;

create or replace function public.retry_purchase_outbox(
  p_event_id uuid, p_worker_id text, p_error text
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare v_rows integer;
begin
  update public.purchase_outbox
  set status=case when attempts>=12 then 'dead' else 'pending' end,
      available_at=clock_timestamp() + make_interval(secs => least(900, (2 ^ least(attempts,10))::integer)),
      locked_at=null,locked_by=null,last_error=left(coalesce(p_error,'Error sin detalle'),1000)
  where event_id=p_event_id and status='processing' and locked_by=p_worker_id;
  get diagnostics v_rows=row_count;
  return v_rows=1;
end;
$$;

revoke all on function public.claim_purchase_outbox(text,integer) from public,anon,authenticated;
revoke all on function public.ack_purchase_outbox(uuid,text) from public,anon,authenticated;
revoke all on function public.retry_purchase_outbox(uuid,text,text) from public,anon,authenticated;
grant execute on function public.claim_purchase_outbox(text,integer) to service_role;
grant execute on function public.ack_purchase_outbox(uuid,text) to service_role;
grant execute on function public.retry_purchase_outbox(uuid,text,text) to service_role;

notify pgrst, 'reload schema';
