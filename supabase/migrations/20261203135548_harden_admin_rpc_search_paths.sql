-- SECURITY DEFINER functions must resolve system objects from pg_catalog first.
-- Both routines already enforce explicit admin permissions in their bodies.
BEGIN;

ALTER FUNCTION public.admin_search_buyers(text)
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.ticket_history(uuid, integer)
  SET search_path = pg_catalog, public;

COMMIT;
