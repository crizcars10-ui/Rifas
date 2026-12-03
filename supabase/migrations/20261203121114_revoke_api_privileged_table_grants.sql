-- Restrict destructive/structural table privileges for API roles.
-- Existing SELECT/INSERT/UPDATE/DELETE grants and RLS policies are preserved.
begin;

revoke truncate, references, trigger, maintain
on all tables in schema public
from anon, authenticated;

-- Objects created by the postgres migration owner must receive no implicit
-- Data API grants. Each future table/RPC must be explicitly granted after RLS
-- and authorization have been reviewed.
alter default privileges for role postgres in schema public
revoke all on tables from anon, authenticated;

alter default privileges for role postgres in schema public
revoke all on sequences from anon, authenticated;

alter default privileges for role postgres in schema public
revoke all on functions from anon, authenticated;

commit;
