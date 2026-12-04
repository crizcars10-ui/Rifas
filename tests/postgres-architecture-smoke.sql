\set ON_ERROR_STOP on

DO $$
DECLARE
  v_raffle uuid := '11111111-1111-4111-8111-111111111111';
  v_new_raffle uuid := '22222222-2222-4222-8222-222222222222';
  v_order uuid;
  v_replay uuid;
  v_choose_order uuid;
  v_event record;
  v_count bigint;
  v_num integer;
  v_nums integer[];
  v_owner record;
  v_reserved bigint;
  v_sold bigint;
  v_key uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_choose_key uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
BEGIN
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
  IF NOT public.ack_purchase_outbox(v_event.event_id,'integration-smoke') THEN
    RAISE EXCEPTION 'No se pudo confirmar el evento outbox';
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

  SELECT count(*) INTO v_count FROM pg_inherits WHERE inhparent='public.tickets'::regclass;
  IF v_count <> 256 THEN RAISE EXCEPTION 'La tabla tickets no tiene 256 particiones: %',v_count; END IF;
END;
$$;

SELECT 'PASS' AS integration_result,
       (SELECT count(*) FROM pg_inherits WHERE inhparent='public.tickets'::regclass) AS ticket_partitions,
       (SELECT count(*) FROM public.raffle_inventory_shards WHERE raffle_id='11111111-1111-4111-8111-111111111111') AS counters_per_existing_raffle;
