create index if not exists idx_admin_access_audit_actor on public.admin_access_audit(actor_id);
create index if not exists idx_admin_access_audit_target on public.admin_access_audit(target_user_id);
create index if not exists idx_admin_role_permission_audit_actor on public.admin_role_permission_audit(actor_id);
create index if not exists idx_admin_role_permissions_permission on public.admin_role_permissions(permission_id);
create index if not exists idx_admin_user_roles_role on public.admin_user_roles(role_id);
