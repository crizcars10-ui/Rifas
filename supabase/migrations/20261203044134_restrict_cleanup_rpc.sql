set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- El job de pg_cron corre como propietario; no exponer limpieza global a usuarios autenticados.
revoke all on function public.clean_expired_orders() from public,anon,authenticated;
grant execute on function public.clean_expired_orders() to service_role;

notify pgrst, 'reload schema';
