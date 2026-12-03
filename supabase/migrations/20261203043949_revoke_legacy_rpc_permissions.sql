-- Cerrar RPC heredadas que ya no usa la aplicación actual.
-- La firma de dos argumentos de draw_cryptographic_winner conserva su validación de administrador.
set local lock_timeout = '3s';
set local statement_timeout = '30s';

alter function public.can_use_read_replica(text) set search_path = pg_catalog, public;
alter function public.draw_cryptographic_winner(uuid) set search_path = pg_catalog, public;
alter function public.get_taken_tickets_range(uuid,integer,integer) set search_path = pg_catalog, public;
alter function public.refresh_mv_raffle_revenue() set search_path = pg_catalog, public;
alter function public.refresh_mv_raffle_stats() set search_path = pg_catalog, public;
alter function public.refresh_mv_taken_tickets() set search_path = pg_catalog, public;
alter function public.refresh_mv_top_buyers() set search_path = pg_catalog, public;
alter function public.storage_abort_multipart_upload(uuid) set search_path = pg_catalog, public;
alter function public.storage_complete_multipart_upload(uuid,jsonb) set search_path = pg_catalog, public;
alter function public.storage_create_multipart_upload(text,text,text,integer) set search_path = pg_catalog, public;
alter function public.storage_list_parts(uuid) set search_path = pg_catalog, public;
alter function public.ticket_owner(uuid,integer) set search_path = pg_catalog, public;
alter function public.tickets_available(uuid) set search_path = pg_catalog, public;

-- El overload antiguo podía finalizar rifas sin validar is_admin().
revoke all on function public.draw_cryptographic_winner(uuid) from public,anon,authenticated;

-- Endpoints antiguos que no usa la aplicación actual.
revoke all on function public.get_taken_tickets_range(uuid,integer,integer) from public,anon,authenticated;
revoke all on function public.refresh_mv_raffle_revenue() from public,anon,authenticated;
revoke all on function public.refresh_mv_raffle_stats() from public,anon,authenticated;
revoke all on function public.refresh_mv_taken_tickets() from public,anon,authenticated;
revoke all on function public.refresh_mv_top_buyers() from public,anon,authenticated;
revoke all on function public.storage_abort_multipart_upload(uuid) from public,anon,authenticated;
revoke all on function public.storage_complete_multipart_upload(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.storage_create_multipart_upload(text,text,text,integer) from public,anon,authenticated;
revoke all on function public.storage_list_parts(uuid) from public,anon,authenticated;

-- Las tareas internas pueden seguir llamándolas con service_role.
grant execute on function public.refresh_mv_raffle_revenue() to service_role;
grant execute on function public.refresh_mv_raffle_stats() to service_role;
grant execute on function public.refresh_mv_taken_tickets() to service_role;
grant execute on function public.refresh_mv_top_buyers() to service_role;
grant execute on function public.storage_abort_multipart_upload(uuid) to service_role;
grant execute on function public.storage_complete_multipart_upload(uuid,jsonb) to service_role;
grant execute on function public.storage_create_multipart_upload(text,text,text,integer) to service_role;
grant execute on function public.storage_list_parts(uuid) to service_role;

notify pgrst, 'reload schema';
