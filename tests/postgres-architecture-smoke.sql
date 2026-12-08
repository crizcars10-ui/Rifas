\set ON_ERROR_STOP on

DO $$
DECLARE
  v_raffle uuid := '11111111-1111-4111-8111-111111111111';
  v_new_raffle uuid := '22222222-2222-4222-8222-222222222222';
  v_order uuid;
  v_replay uuid;
  v_choose_order uuid;
  v_event record;
  v_outbox_status text;
  v_outbox_attempts integer;
  v_available_at timestamptz;
  v_count bigint;
  v_num integer;
  v_nums integer[];
  v_owner record;
  v_reserved bigint;
  v_sold bigint;
  v_key uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_choose_key uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_nearfull_raffle uuid := '44444444-4444-4444-8444-444444444444';
  v_nearfull_order uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  v_nearfull_purchase uuid;
  v_regen_raffle uuid := '55555555-5555-4555-8555-555555555555';
  v_cancelled_order uuid := '66666666-6666-4666-8666-666666666666';
  v_filled_order uuid := '77777777-7777-4777-8777-777777777777';
  v_i integer;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public'
      AND p.proname = ANY(ARRAY[
        'create_order_idempotent','attach_proof','create_order',
        'get_taken_tickets','ticket_owner_public','set_order_status',
        'reassign_cancelled_order','raffle_sold','raffle_reserved'
      ])
      AND p.prosecdef
  ) THEN
    RAISE EXCEPTION 'Una RPC pública sigue ejecutándose como SECURITY DEFINER';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='private' AND p.proname='create_order_impl' AND p.prosecdef
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='private' AND p.proname='create_order_idempotent_impl' AND p.prosecdef
  ) THEN
    RAISE EXCEPTION 'Faltan implementaciones privadas SECURITY DEFINER';
  END IF;

  IF public.secure_random_integer(1) <> 0 THEN
    RAISE EXCEPTION 'secure_random_integer(1) no devolvió cero';
  END IF;
  FOR v_i IN 1..100 LOOP
    v_num := public.secure_random_integer(1000);
    IF v_num < 0 OR v_num >= 1000 THEN
      RAISE EXCEPTION 'secure_random_integer devolvió un valor fuera de rango: %',v_num;
    END IF;
  END LOOP;

  SELECT count(*) INTO v_count
  FROM public.raffle_inventory_shards WHERE raffle_id=v_raffle;
  IF v_count <> 256 THEN RAISE EXCEPTION 'Rifa preexistente no recibió 256 contadores: %',v_count; END IF;

  v_order := public.create_order_idempotent(
    v_key,v_raffle,'V-12345678','Comprador Prueba','04141234567','—',2,'Pago Móvil',NULL
  );
  v_replay := public.create_order_idempotent(
    v_key,v_raffle,'V-12345678','Comprador Prueba','04141234567','—',2,'Pago Móvil',NULL
  );
  IF v_order <> v_replay THEN RAISE EXCEPTION 'La repetición no devolvió el mismo pedido'; END IF;

  SELECT count(*) INTO v_count FROM public.orders WHERE id=v_order;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Se creó más de un pedido para la misma clave'; END IF;
  SELECT count(*) INTO v_count FROM public.tickets WHERE raffle_id=v_raffle AND order_id=v_order;
  IF v_count <> 2 THEN RAISE EXCEPTION 'La reserva no creó exactamente 2 boletos: %',v_count; END IF;
  SELECT count(*) INTO v_count FROM public.purchase_outbox WHERE aggregate_id=v_order;
  IF v_count <> 1 THEN RAISE EXCEPTION 'La compra no produjo un único evento outbox'; END IF;

  SELECT sum(reserved_count),sum(sold_count) INTO v_reserved,v_sold
  FROM public.raffle_inventory_shards WHERE raffle_id=v_raffle;
  IF v_reserved <> 2 OR v_sold <> 0 THEN RAISE EXCEPTION 'Contadores incorrectos después de reservar: %, %',v_reserved,v_sold; END IF;

  BEGIN
    PERFORM public.create_order_idempotent(
      v_key,v_raffle,'V-12345678','Comprador Prueba','04141234567','—',3,'Pago Móvil',NULL
    );
    RAISE EXCEPTION 'La clave aceptó un payload diferente';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    NULL;
  END;

  PERFORM public.attach_proof(v_order,'REF-SMOKE-001',v_raffle::text || '/comprobante.png');
  PERFORM public.attach_proof(v_order,'REF-SMOKE-001',v_raffle::text || '/comprobante.png');
  SELECT count(*) INTO v_count FROM public.ticket_history
  WHERE order_id=v_order AND action='proof_attached';
  IF v_count <> 2 THEN RAISE EXCEPTION 'El reintento duplicó el historial del comprobante: %',v_count; END IF;

  PERFORM public.set_order_status(v_order,'aprobado',NULL);
  IF public.raffle_sold(v_raffle) <> 2 OR public.raffle_reserved(v_raffle) <> 0 THEN
    RAISE EXCEPTION 'Contadores incorrectos después de aprobar';
  END IF;

  PERFORM public.set_order_status(v_order,'cancelado','Prueba de integración');
  IF public.raffle_sold(v_raffle) <> 0 OR public.raffle_reserved(v_raffle) <> 0 THEN
    RAISE EXCEPTION 'Contadores incorrectos después de cancelar';
  END IF;

  PERFORM public.reassign_cancelled_order(v_order,NULL);
  SELECT count(*) INTO v_count FROM public.tickets WHERE raffle_id=v_raffle AND order_id=v_order;
  IF v_count <> 2 OR public.raffle_sold(v_raffle) <> 2 THEN
    RAISE EXCEPTION 'La regeneración no restauró boletos y contador de venta';
  END IF;

  SELECT num INTO v_num FROM public.tickets WHERE raffle_id=v_raffle AND order_id=v_order LIMIT 1;
  BEGIN
    INSERT INTO public.tickets(raffle_id,order_id,num)
    VALUES(v_raffle,gen_random_uuid(),v_num);
    RAISE EXCEPTION 'Se permitió un boleto duplicado en particiones distintas';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  SELECT * INTO v_event FROM public.claim_purchase_outbox('integration-smoke',10);
  IF v_event.event_id IS NULL THEN RAISE EXCEPTION 'No se pudo reclamar el evento outbox'; END IF;
  IF NOT public.retry_purchase_outbox(v_event.event_id,'integration-smoke','temporary integration failure') THEN
    RAISE EXCEPTION 'No se pudo reintentar el evento outbox';
  END IF;
  SELECT status,attempts,available_at INTO v_outbox_status,v_outbox_attempts,v_available_at
  FROM public.purchase_outbox WHERE event_id=v_event.event_id;
  IF v_outbox_status <> 'pending' OR v_outbox_attempts <> 1 OR v_available_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'El reintento del outbox no aplicó backoff y estado pending';
  END IF;
  UPDATE public.purchase_outbox SET available_at=clock_timestamp()
  WHERE event_id=v_event.event_id;
  SELECT * INTO v_event FROM public.claim_purchase_outbox('integration-retry',10);
  IF v_event.event_id IS NULL THEN RAISE EXCEPTION 'No se pudo reclamar el evento después del backoff'; END IF;
  IF NOT public.ack_purchase_outbox(v_event.event_id,'integration-retry') THEN
    RAISE EXCEPTION 'No se pudo confirmar el evento después del reintento';
  END IF;

  INSERT INTO public.raffles(id,title,total,min_qty,max_qty,price_usd,rate,status,paused,pick_mode)
  VALUES(v_new_raffle,'Fixture nueva',10000,1,100,1,1,'activa',false,'choose');
  SELECT count(*) INTO v_count FROM public.raffle_inventory_shards WHERE raffle_id=v_new_raffle;
  IF v_count <> 256 THEN RAISE EXCEPTION 'El trigger no creó los 256 contadores de una rifa nueva'; END IF;

  v_choose_order := public.create_order_idempotent(
    v_choose_key,v_new_raffle,'V-87654321','Comprador Elegido','04141234568','—',2,'Zelle',ARRAY[2,5]
  );
  v_replay := public.create_order_idempotent(
    v_choose_key,v_new_raffle,'V-87654321','Comprador Elegido','04141234568','—',2,'Zelle',ARRAY[5,2]
  );
  IF v_choose_order <> v_replay THEN RAISE EXCEPTION 'El orden de números alteró la idempotencia'; END IF;

  SELECT nums INTO v_nums
  FROM public.my_orders('V-12345678','04141234567')
  WHERE id=v_order;
  IF cardinality(v_nums) <> 2 THEN RAISE EXCEPTION 'my_orders no devolvió el historial del pedido'; END IF;

  SELECT num INTO v_num FROM public.tickets
  WHERE raffle_id=v_raffle AND order_id=v_order LIMIT 1;
  SELECT * INTO v_owner FROM public.ticket_owner_public(v_raffle,v_num);
  IF v_owner.status <> 'aprobado' OR v_owner.display_name <> 'Comprador' THEN
    RAISE EXCEPTION 'ticket_owner_public no resolvió el propietario aprobado';
  END IF;

  SELECT public.get_taken_tickets(v_new_raffle) INTO v_nums;
  IF cardinality(v_nums) <> 2 OR NOT (2 = ANY(v_nums)) OR NOT (5 = ANY(v_nums)) THEN
    RAISE EXCEPTION 'get_taken_tickets no reflejó los números elegidos';
  END IF;
  SELECT count(*) INTO v_count FROM public.tickets_available(v_new_raffle);
  IF v_count <> 9998 THEN RAISE EXCEPTION 'tickets_available devolvió un inventario incorrecto: %',v_count; END IF;

  -- Compra con solo un boleto libre: debe encontrarlo sin depender del azar.
  INSERT INTO public.raffles(id,title,total,min_qty,max_qty,price_usd,rate,status,paused,pick_mode)
  VALUES(v_nearfull_raffle,'Near-full purchase',1000,1,1000,1,1,'activa',false,'random');
  INSERT INTO public.orders(
    id,inventory_shard,raffle_id,cedula,name,phone,state,qty,method,status,
    amount_bs,amount_currency,currency,fx_rate_snapshot,requested_nums,expires_at,created_at,updated_at
  ) VALUES(
    v_nearfull_order,0,v_nearfull_raffle,'V-11111111','Near Full','04141111111','—',999,
    'Fixture','aprobado',999,999,'VES',1,NULL,NULL,clock_timestamp(),clock_timestamp()
  );
  INSERT INTO public.tickets(raffle_id,order_id,num)
  SELECT v_nearfull_raffle,v_nearfull_order,n FROM generate_series(0,998) n;
  UPDATE public.raffle_inventory_shards SET sold_count=999
  WHERE raffle_id=v_nearfull_raffle AND shard_id=0;
  v_nearfull_purchase := public.create_order_idempotent(
    'ffffffff-ffff-4fff-8fff-ffffffffffff',v_nearfull_raffle,
    'V-22222222','Last Ticket','04142222222','—',1,'Pago Móvil',NULL
  );
  SELECT num INTO v_num FROM public.tickets
  WHERE raffle_id=v_nearfull_raffle AND order_id=v_nearfull_purchase;
  IF v_num <> 999 OR public.raffle_sold(v_nearfull_raffle) <> 999
     OR public.raffle_reserved(v_nearfull_raffle) <> 1 THEN
    RAISE EXCEPTION 'La asignación circular no encontró el último boleto libre: %',v_num;
  END IF;

  -- Regeneración cuyo número histórico ya fue ocupado: debe asignar el último número libre.
  INSERT INTO public.raffles(id,title,total,min_qty,max_qty,price_usd,rate,status,paused,pick_mode)
  VALUES(v_regen_raffle,'Near-full regeneration',1000,1,1000,1,1,'activa',false,'random');
  INSERT INTO public.orders(
    id,inventory_shard,raffle_id,cedula,name,phone,state,qty,method,status,
    amount_bs,amount_currency,currency,fx_rate_snapshot,requested_nums,expires_at,created_at,updated_at,cancel_reason
  ) VALUES
    (v_cancelled_order,1,v_regen_raffle,'V-33333333','Cancelled Buyer','04143333333','—',1,
     'Fixture','cancelado',1,1,'VES',1,NULL,NULL,clock_timestamp(),clock_timestamp(),'smoke'),
    (v_filled_order,0,v_regen_raffle,'V-44444444','Filled Buyer','04144444444','—',999,
     'Fixture','aprobado',999,999,'VES',1,NULL,NULL,clock_timestamp(),clock_timestamp(),NULL);
  INSERT INTO public.tickets(raffle_id,order_id,num)
  SELECT v_regen_raffle,v_filled_order,n FROM generate_series(0,998) n;
  INSERT INTO public.ticket_history(raffle_id,ticket_num,action,order_id,buyer_name,buyer_cedula,buyer_phone,metadata)
  VALUES(v_regen_raffle,500,'reserved',v_cancelled_order,'Cancelled Buyer','V-33333333','04143333333','{}'::jsonb);
  INSERT INTO public.ticket_events(raffle_id,num,order_id,buyer_name,buyer_cedula,buyer_phone,event_type,reason)
  VALUES(v_regen_raffle,500,v_cancelled_order,'Cancelled Buyer','V-33333333','04143333333','reservado','Historical ticket');
  UPDATE public.raffle_inventory_shards SET sold_count=999
  WHERE raffle_id=v_regen_raffle AND shard_id=0;
  PERFORM public.reassign_cancelled_order(v_cancelled_order,NULL);
  SELECT num INTO v_num FROM public.tickets
  WHERE raffle_id=v_regen_raffle AND order_id=v_cancelled_order;
  IF v_num <> 999 OR public.raffle_sold(v_regen_raffle) <> 1000 THEN
    RAISE EXCEPTION 'La regeneración circular no encontró el último boleto libre: %',v_num;
  END IF;

  SELECT count(*) INTO v_count FROM pg_inherits WHERE inhparent='public.tickets'::regclass;
  IF v_count <> 256 THEN RAISE EXCEPTION 'La tabla tickets no tiene 256 particiones: %',v_count; END IF;
END;
$$;

-- Verifica que los wrappers públicos funcionan con el rol real de compradores anónimos.
SET ROLE anon;
WITH created AS (
  SELECT public.create_order_idempotent(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    '11111111-1111-4111-8111-111111111111',
    'V-99887766','Comprador Anónimo','041499887766','—',1,'Pago Móvil',NULL
  ) AS order_id
)
SELECT public.attach_proof(
  order_id,
  'REF-ANON-001',
  '11111111-1111-4111-8111-111111111111/comprobante-anon.png'
) FROM created;
RESET ROLE;

SELECT 'PASS' AS integration_result,
       (SELECT count(*) FROM pg_inherits WHERE inhparent='public.tickets'::regclass) AS ticket_partitions,
       (SELECT count(*) FROM public.raffle_inventory_shards WHERE raffle_id='11111111-1111-4111-8111-111111111111') AS counters_per_existing_raffle;
