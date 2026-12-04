#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
raffle_id="33333333-3333-4333-8333-333333333333"
same_key="dddddddd-dddd-4ddd-8ddd-dddddddddddd"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "
  insert into public.raffles(id,title,total,min_qty,max_qty,price_usd,rate,status,paused,pick_mode)
  values ('$raffle_id','Concurrent smoke',10000,1,100,1,1,'activa',false,'random')
"

# 32 compras diferentes, enviadas al mismo tiempo.
pids=()
for i in $(seq 1 32); do
  key="$(printf 'cccccccc-cccc-4ccc-8ccc-%012x' "$i")"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -Atc "
    select public.create_order_idempotent(
      '$key','$raffle_id','V-12345678','Concurrent Buyer','04141234567','—',1,'Pago Móvil',NULL
    )
  " > "$tmp_dir/order-$i.out" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done

# Ocho reintentos simultáneos con la misma clave deben devolver un solo pedido.
pids=()
for i in $(seq 1 8); do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -Atc "
    select public.create_order_idempotent(
      '$same_key','$raffle_id','V-12345678','Idempotent Buyer','04141234567','—',1,'Pago Móvil',NULL
    )
  " > "$tmp_dir/retry-$i.out" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done

distinct_ids="$(cat "$tmp_dir"/retry-*.out | sed '/^[[:space:]]*$/d' | sort -u | wc -l | tr -d ' ')"
if [[ "$distinct_ids" != "1" ]]; then
  echo "Idempotency concurrency failed: expected 1 order id, got $distinct_ids"
  cat "$tmp_dir"/retry-*.out
  exit 1
fi

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c '
DO $test$
DECLARE
  v_raffle uuid := ''33333333-3333-4333-8333-333333333333'';
  v_orders bigint;
  v_tickets bigint;
  v_unique bigint;
  v_reserved bigint;
  v_order_shards bigint;
  v_ticket_partitions bigint;
  v_idempotent_order uuid;
  v_outbox bigint;
BEGIN
  SELECT count(*) INTO v_orders FROM public.orders
  WHERE raffle_id=v_raffle AND status=''pendiente'';
  SELECT count(*) INTO v_tickets FROM public.tickets WHERE raffle_id=v_raffle;
  SELECT count(DISTINCT num) INTO v_unique FROM public.tickets WHERE raffle_id=v_raffle;
  SELECT coalesce(sum(reserved_count),0) INTO v_reserved
  FROM public.raffle_inventory_shards WHERE raffle_id=v_raffle;
  SELECT count(DISTINCT inventory_shard) INTO v_order_shards
  FROM public.orders WHERE raffle_id=v_raffle;
  SELECT count(DISTINCT tableoid) INTO v_ticket_partitions
  FROM public.tickets WHERE raffle_id=v_raffle;

  SELECT order_id INTO v_idempotent_order
  FROM public.purchase_idempotency
  WHERE idempotency_key=''dddddddd-dddd-4ddd-8ddd-dddddddddddd'';
  SELECT count(*) INTO v_outbox FROM public.purchase_outbox
  WHERE aggregate_id=v_idempotent_order;

  IF v_orders <> 33 OR v_tickets <> 33 OR v_unique <> 33 OR v_reserved <> 33 THEN
    RAISE EXCEPTION ''Concurrent purchase invariant failed: orders %, tickets %, unique %, reserved %'',
      v_orders,v_tickets,v_unique,v_reserved;
  END IF;
  IF v_order_shards < 12 OR v_ticket_partitions < 12 THEN
    RAISE EXCEPTION ''Shard distribution too narrow: order shards %, ticket partitions %'',
      v_order_shards,v_ticket_partitions;
  END IF;
  IF v_idempotent_order IS NULL OR v_outbox <> 1 THEN
    RAISE EXCEPTION ''Concurrent same-key retries created duplicate outbox events'';
  END IF;
END;
$test$;
'
echo "PASS: 32 concurrent reservations, 8 same-key retries, no duplicate tickets, distributed shards."
