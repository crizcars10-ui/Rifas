create table if not exists public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  role_key text not null unique,
  label text not null,
  description text not null default '',
  is_system boolean not null default true,
  created_at timestamptz not null default now(),
  constraint admin_roles_key_check check (role_key ~ '^[a-z][a-z0-9_]{1,40}$')
);
create table if not exists public.admin_permissions (
  id uuid primary key default gen_random_uuid(),
  permission_key text not null unique,
  module_key text not null,
  action_key text not null,
  label text not null,
  created_at timestamptz not null default now(),
  constraint admin_permissions_key_check check (permission_key ~ '^[a-z][a-z0-9_.]{2,80}$')
);
create table if not exists public.admin_role_permissions (
  role_id uuid not null references public.admin_roles(id) on delete cascade,
  permission_id uuid not null references public.admin_permissions(id) on delete cascade,
  primary key(role_id,permission_id)
);
create table if not exists public.admin_user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.admin_roles(id) on delete restrict,
  assigned_by uuid references auth.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key(user_id,role_id)
);
create table if not exists public.admin_access_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  previous_roles text[] not null default '{}',
  new_roles text[] not null default '{}',
  created_at timestamptz not null default now()
);
insert into public.admin_roles(role_key,label,description) values
 ('owner','Propietario','Acceso total y administración de accesos'),
 ('administrator','Administrador','Administración general sin control de propietarios'),
 ('operations','Operaciones','Gestión operativa de rifas, pedidos y boletos'),
 ('payments','Pagos','Revisión y resolución de comprobantes'),
 ('finance','Finanzas','Lectura de métricas e informes financieros'),
 ('support','Atención','Consulta de compradores y soporte'),
 ('auditor','Auditor','Consulta de reportes e historial sin acciones destructivas')
on conflict(role_key) do update set label=excluded.label,description=excluded.description;
insert into public.admin_permissions(permission_key,module_key,action_key,label) values
 ('dashboard.view','dashboard','view','Ver centro de operaciones'),
 ('raffles.read','raffles','read','Consultar rifas'),
 ('raffles.manage','raffles','manage','Crear y modificar rifas'),
 ('orders.read','orders','read','Consultar pedidos'),
 ('payments.review','payments','review','Aprobar o cancelar pagos'),
 ('tickets.read','tickets','read','Consultar boletos'),
 ('tickets.manage','tickets','manage','Regenerar y gestionar boletos'),
 ('buyers.read','buyers','read','Consultar compradores'),
 ('finance.read','finance','read','Consultar finanzas'),
 ('draws.manage','draws','manage','Ejecutar sorteos y gestionar ganadores'),
 ('promos.manage','promos','manage','Gestionar promociones'),
 ('notifications.manage','notifications','manage','Gestionar notificaciones'),
 ('support.manage','support','manage','Gestionar soporte'),
 ('reports.read','reports','read','Consultar informes'),
 ('audit.read','audit','read','Consultar bitácora e historial'),
 ('security.manage','security','manage','Gestionar controles de seguridad'),
 ('settings.manage','settings','manage','Editar configuración general'),
 ('themes.manage','themes','manage','Gestionar perfiles de temas'),
 ('maintenance.manage','maintenance','manage','Activar o desactivar mantenimiento'),
 ('roles.manage','roles','manage','Asignar roles y permisos'),
 ('automation.manage','automation','manage','Gestionar automatizaciones'),
 ('monitoring.read','monitoring','read','Consultar monitorización')
on conflict(permission_key) do update set module_key=excluded.module_key,action_key=excluded.action_key,label=excluded.label;
insert into public.admin_role_permissions(role_id,permission_id)
select r.id,p.id from public.admin_roles r cross join public.admin_permissions p
where r.role_key='owner' on conflict do nothing;
insert into public.admin_role_permissions(role_id,permission_id)
select r.id,p.id from public.admin_roles r cross join public.admin_permissions p
where r.role_key='administrator' and p.permission_key not in ('roles.manage','security.manage')
on conflict do nothing;
insert into public.admin_role_permissions(role_id,permission_id)
select r.id,p.id from public.admin_roles r join public.admin_permissions p
 on p.permission_key = any(case r.role_key
  when 'operations' then array['dashboard.view','raffles.read','raffles.manage','orders.read','tickets.read','tickets.manage','draws.manage','reports.read','audit.read','monitoring.read']
  when 'payments' then array['dashboard.view','raffles.read','orders.read','payments.review','tickets.read','buyers.read','reports.read','audit.read']
  when 'finance' then array['dashboard.view','orders.read','finance.read','reports.read']
  when 'support' then array['dashboard.view','raffles.read','orders.read','tickets.read','buyers.read','support.manage']
  when 'auditor' then array['dashboard.view','raffles.read','orders.read','tickets.read','buyers.read','finance.read','reports.read','audit.read','monitoring.read']
  else array[]::text[] end)
on conflict do nothing;
insert into public.admin_user_roles(user_id,role_id,assigned_by)
select au.user_id,r.id,au.user_id
from public.admin_users au
join public.admin_roles r on r.role_key=case when au.role in ('owner','administrator','operations','payments','finance','support','auditor') then au.role else 'administrator' end
on conflict do nothing;
alter table public.admin_roles enable row level security;
alter table public.admin_permissions enable row level security;
alter table public.admin_role_permissions enable row level security;
alter table public.admin_user_roles enable row level security;
alter table public.admin_access_audit enable row level security;
revoke all on public.admin_roles,public.admin_permissions,public.admin_role_permissions,public.admin_user_roles,public.admin_access_audit from anon,authenticated;
create or replace function public.has_admin_permission(p_permission text)
returns boolean language sql stable security definer set search_path = pg_catalog, public as $$
 select coalesce(auth.uid() is not null and (
   exists(select 1 from public.admin_users au where au.user_id=auth.uid() and au.role='owner')
   or exists(select 1 from public.admin_user_roles ur join public.admin_role_permissions rp on rp.role_id=ur.role_id join public.admin_permissions p on p.id=rp.permission_id where ur.user_id=auth.uid() and p.permission_key=p_permission)
 ),false);
$$;
revoke all on function public.has_admin_permission(text) from public,anon;
grant execute on function public.has_admin_permission(text) to authenticated;
create or replace function public.admin_my_permissions()
returns text[] language sql stable security definer set search_path = pg_catalog, public as $$
 select case when exists(select 1 from public.admin_users au where au.user_id=auth.uid() and au.role='owner')
 then coalesce((select array_agg(permission_key order by permission_key) from public.admin_permissions),'{}'::text[])
 else coalesce((select array_agg(distinct p.permission_key order by p.permission_key) from public.admin_user_roles ur join public.admin_role_permissions rp on rp.role_id=ur.role_id join public.admin_permissions p on p.id=rp.permission_id where ur.user_id=auth.uid()),'{}'::text[]) end;
$$;
revoke all on function public.admin_my_permissions() from public,anon;
grant execute on function public.admin_my_permissions() to authenticated;
create or replace function public.admin_access_snapshot()
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare v jsonb;
begin
 if not public.has_admin_permission('roles.manage') then raise exception 'Se requiere permiso para administrar accesos' using errcode='42501'; end if;
 select jsonb_build_object(
  'roles',(select coalesce(jsonb_agg(jsonb_build_object('key',r.role_key,'label',r.label,'description',r.description,'permissions',coalesce((select jsonb_agg(p.permission_key order by p.permission_key) from public.admin_role_permissions rp join public.admin_permissions p on p.id=rp.permission_id where rp.role_id=r.id),'[]'::jsonb)) order by r.label),'[]'::jsonb) from public.admin_roles r),
  'users',(select coalesce(jsonb_agg(jsonb_build_object('user_id',u.id,'email',u.email,'roles',coalesce((select jsonb_agg(r.role_key order by r.role_key) from public.admin_user_roles ur join public.admin_roles r on r.id=ur.role_id where ur.user_id=u.id),'[]'::jsonb)) order by u.email),'[]'::jsonb) from auth.users u where exists(select 1 from public.admin_user_roles ur where ur.user_id=u.id))
 ) into v;
 return v;
end;
$$;
revoke all on function public.admin_access_snapshot() from public,anon;
grant execute on function public.admin_access_snapshot() to authenticated;
create or replace function public.admin_set_user_role(p_user_id uuid,p_role_key text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_role uuid; v_old text[]; v_email text;
begin
 if not public.has_admin_permission('roles.manage') then raise exception 'Se requiere permiso para administrar accesos' using errcode='42501'; end if;
 if p_user_id is null or p_user_id=auth.uid() then raise exception 'No puedes modificar tu propio acceso desde esta operación' using errcode='22023'; end if;
 select id into v_role from public.admin_roles where role_key=p_role_key;
 if v_role is null then raise exception 'Rol no válido' using errcode='22023'; end if;
 select email into v_email from auth.users where id=p_user_id;
 if v_email is null then raise exception 'El usuario debe existir previamente en Auth' using errcode='P0002'; end if;
 select coalesce(array_agg(r.role_key order by r.role_key),'{}'::text[]) into v_old from public.admin_user_roles ur join public.admin_roles r on r.id=ur.role_id where ur.user_id=p_user_id;
 if 'owner'=any(v_old) then raise exception 'El rol propietario requiere un procedimiento de transferencia protegido' using errcode='42501'; end if;
 delete from public.admin_user_roles where user_id=p_user_id;
 insert into public.admin_user_roles(user_id,role_id,assigned_by) values(p_user_id,v_role,auth.uid());
 insert into public.admin_access_audit(actor_id,target_user_id,previous_roles,new_roles) values(auth.uid(),p_user_id,v_old,array[p_role_key]);
 return jsonb_build_object('ok',true,'user_id',p_user_id,'email',v_email,'role',p_role_key);
end;
$$;
revoke all on function public.admin_set_user_role(uuid,text) from public,anon;
grant execute on function public.admin_set_user_role(uuid,text) to authenticated;
drop policy if exists admin_all_settings on public.app_settings;
create policy settings_manage_all on public.app_settings for all to authenticated using (public.has_admin_permission('settings.manage')) with check (public.has_admin_permission('settings.manage'));
drop policy if exists admin_all_raffles on public.raffles;
create policy raffles_staff_read on public.raffles for select to authenticated using (public.has_admin_permission('raffles.read'));
create policy raffles_manage_all on public.raffles for all to authenticated using (public.has_admin_permission('raffles.manage')) with check (public.has_admin_permission('raffles.manage'));
drop policy if exists orders_admin_select on public.orders;
create policy orders_staff_read on public.orders for select to authenticated using (public.has_admin_permission('orders.read') or public.has_admin_permission('payments.review') or public.has_admin_permission('buyers.read') or public.has_admin_permission('finance.read'));
drop policy if exists tickets_admin_select on public.tickets;
create policy tickets_staff_read on public.tickets for select to authenticated using (public.has_admin_permission('tickets.read') or public.has_admin_permission('tickets.manage'));
drop policy if exists ticket_events_admin_select on public.ticket_events;
create policy ticket_events_staff_read on public.ticket_events for select to authenticated using (public.has_admin_permission('audit.read') or public.has_admin_permission('tickets.read'));
drop policy if exists ticket_history_admin_select on public.ticket_history;
create policy ticket_history_staff_read on public.ticket_history for select to authenticated using (public.has_admin_permission('audit.read') or public.has_admin_permission('tickets.read'));
do $$
declare v_def text;
begin
 select pg_get_functiondef('public.set_order_status(uuid,text,text)'::regprocedure) into v_def;
 if position('not public.is_admin()' in lower(v_def))=0 then raise exception 'No se encontró la guarda esperada de set_order_status'; end if;
 execute replace(v_def,'not public.is_admin()','not public.has_admin_permission(''payments.review'')');
 select pg_get_functiondef('public.delete_raffle_complete(uuid)'::regprocedure) into v_def;
 if position('if not public.is_admin()' in lower(v_def))=0 then raise exception 'No se encontró la guarda esperada de delete_raffle_complete'; end if;
 execute replace(v_def,'IF NOT public.is_admin()','IF NOT public.has_admin_permission(''raffles.manage'')');
 select pg_get_functiondef('public.draw_cryptographic_winner(uuid,boolean)'::regprocedure) into v_def;
 if position('if not is_admin()' in lower(v_def))=0 then raise exception 'No se encontró la guarda esperada de draw_cryptographic_winner'; end if;
 execute replace(v_def,'IF NOT is_admin()','IF NOT public.has_admin_permission(''draws.manage'')');
 select pg_get_functiondef('public.reassign_cancelled_order(uuid,integer)'::regprocedure) into v_def;
 if position('if not public.is_admin()' in lower(v_def))=0 then raise exception 'No se encontró la guarda esperada de reassign_cancelled_order'; end if;
 execute replace(v_def,'if not public.is_admin()','if not public.has_admin_permission(''tickets.manage'')');
 select pg_get_functiondef('public.admin_search_buyers(text)'::regprocedure) into v_def;
 if position('if not is_admin()' in lower(v_def))=0 then raise exception 'No se encontró la guarda esperada de admin_search_buyers'; end if;
 execute replace(v_def,'IF NOT is_admin()','IF NOT public.has_admin_permission(''buyers.read'')');
 select pg_get_functiondef('public.ticket_history(uuid,integer)'::regprocedure) into v_def;
 if position('if not is_admin()' in lower(v_def))=0 then raise exception 'No se encontró la guarda esperada de ticket_history'; end if;
 execute replace(v_def,'IF NOT is_admin()','IF NOT (public.has_admin_permission(''tickets.read'') OR public.has_admin_permission(''audit.read''))');
 select pg_get_functiondef('public.ticket_status(uuid,integer)'::regprocedure) into v_def;
 if position('if not public.is_admin()' in lower(v_def))=0 then raise exception 'No se encontró la guarda esperada de ticket_status'; end if;
 execute replace(v_def,'if not public.is_admin()','if not (public.has_admin_permission(''tickets.read'') or public.has_admin_permission(''audit.read''))');
 select pg_get_functiondef('public.admin_metrics_snapshot(timestamp with time zone,timestamp with time zone)'::regprocedure) into v_def;
 if position('not coalesce(public.is_admin(), false)' in lower(v_def))=0 then raise exception 'No se encontró la guarda esperada de admin_metrics_snapshot'; end if;
 execute replace(v_def,'NOT COALESCE(public.is_admin(), false)','NOT COALESCE(public.has_admin_permission(''finance.read''), false)');
end $$;