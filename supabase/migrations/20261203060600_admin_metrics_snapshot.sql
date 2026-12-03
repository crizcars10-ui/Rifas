-- Read-only financial metrics for the authenticated raffle administrator.
-- Uses SECURITY INVOKER so orders RLS remains in force.
CREATE OR REPLACE FUNCTION public.admin_metrics_snapshot(
  p_from timestamptz DEFAULT date_trunc('month', now()),
  p_to timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Acceso administrativo requerido' USING ERRCODE = '42501';
  END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_from >= p_to THEN
    RAISE EXCEPTION 'Rango de fechas inválido' USING ERRCODE = '22023';
  END IF;
  IF p_to - p_from > interval '366 days' THEN
    RAISE EXCEPTION 'El rango máximo permitido es de 366 días' USING ERRCODE = '22023';
  END IF;

  SELECT jsonb_build_object(
    'from',p_from,'to',p_to,
    'orders_total',count(*),
    'orders_pending',count(*) FILTER (WHERE status='pendiente'),
    'orders_approved',count(*) FILTER (WHERE status='aprobado'),
    'orders_cancelled',count(*) FILTER (WHERE status='cancelado'),
    'approved_tickets',COALESCE(sum(qty) FILTER (WHERE status='aprobado'),0),
    'buyers_approved',count(DISTINCT cedula) FILTER (WHERE status='aprobado'),
    'gross_bs',COALESCE(sum(amount_bs) FILTER (WHERE status='aprobado'),0),
    'by_method',COALESCE((
      SELECT jsonb_object_agg(method_name,method_count) FROM (
        SELECT COALESCE(method,'Sin método') method_name,count(*) method_count
        FROM public.orders
        WHERE created_at>=p_from AND created_at<p_to AND status='aprobado'
        GROUP BY COALESCE(method,'Sin método')
      ) methods
    ),'{}'::jsonb),
    'daily',COALESCE((
      SELECT jsonb_agg(jsonb_build_object('date',day_date,'orders',order_count,'gross_bs',day_gross) ORDER BY day_date)
      FROM (
        SELECT created_at::date day_date,count(*) order_count,
          COALESCE(sum(amount_bs) FILTER (WHERE status='aprobado'),0) day_gross
        FROM public.orders
        WHERE created_at>=p_from AND created_at<p_to
        GROUP BY created_at::date
      ) days
    ),'[]'::jsonb)
  )
  INTO v_result
  FROM public.orders
  WHERE created_at>=p_from AND created_at<p_to;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_metrics_snapshot(timestamptz,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_metrics_snapshot(timestamptz,timestamptz) TO authenticated;
