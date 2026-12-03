-- Protect public purchase-history lookups with both document and registered WhatsApp.
-- Missing phone deliberately returns no rows, so cached clients cannot fall back
-- to document-only access while the frontend deployment propagates.

DROP FUNCTION IF EXISTS public.my_orders(text);

CREATE FUNCTION public.my_orders(ced text, ph text DEFAULT NULL)
RETURNS TABLE(
  id uuid, raffle text, raffle_id uuid, qty integer, status text,
  amount_bs numeric, amount_currency numeric, currency text,
  nums integer[], total integer, created_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT o.id, r.title, o.raffle_id, o.qty, o.status,
         o.amount_bs, o.amount_currency, o.currency,
         coalesce(active.nums, history.nums, '{}'::integer[]),
         r.total, o.created_at
  FROM public.orders o
  JOIN public.raffles r ON r.id = o.raffle_id
  LEFT JOIN LATERAL (
    SELECT array_agg(t.num ORDER BY t.num) AS nums
    FROM public.tickets t
    WHERE t.raffle_id = o.raffle_id AND t.order_id = o.id
  ) active ON true
  LEFT JOIN LATERAL (
    SELECT array_agg(DISTINCT nums_source.num ORDER BY nums_source.num) AS nums
    FROM (
      SELECT e.num FROM public.ticket_events e
      WHERE e.raffle_id = o.raffle_id AND e.order_id = o.id
        AND e.event_type <> 'status_change'
      UNION
      SELECT h.ticket_num FROM public.ticket_history h
      WHERE h.raffle_id = o.raffle_id AND h.order_id = o.id
    ) nums_source
  ) history ON true
  WHERE length(btrim(coalesce(ced, ''))) BETWEEN 4 AND 40
    AND regexp_replace(o.cedula, '[^[:alnum:]]', '', 'g')
        = regexp_replace(btrim(ced), '[^[:alnum:]]', '', 'g')
    AND length(regexp_replace(coalesce(ph, ''), '[^0-9]', '', 'g')) BETWEEN 10 AND 15
    AND regexp_replace(coalesce(o.phone, ''), '[^0-9]', '', 'g')
        = regexp_replace(coalesce(ph, ''), '[^0-9]', '', 'g')
  ORDER BY o.created_at DESC
  LIMIT 50;
$function$;

REVOKE ALL ON FUNCTION public.my_orders(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.my_orders(text, text) TO anon, authenticated;
