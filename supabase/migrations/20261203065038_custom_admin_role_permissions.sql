create table if not exists public.admin_role_permission_audit (
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 role_key text not null,
 previous_permissions text[] not null default '{}',
 new_permissions text[] not null default '{}',
 created_at timestamptz not null default now()
);
alter table public.admin_role_permission_audit enable row level security;
revoke all on public.admin_role_permission_audit from anon,authenticated;
create or replace function public.admin_access_snapshot()
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare v jsonb;
begin
 if not public.has_admin_permission('roles.manage') then raise exception 'Se requiere permiso para administrar accesos' using errcode='42501'; end if;
 select jsonb_build_object(
  'roles',(select coalesce(jsonb_agg(jsonb_build_object('key',r.role_key,'label',r.label,'description',r.description,'permissions',coalesce((select jsonb_agg(p.permission_key order by p.permission_key) from public.admin_role_permissions rp join public.admin_permissions p on p.id=rp.permission_id where rp.role_id=r.id),'[]'::jsonb)) order by r.label),'[]'::jsonb) from public.admin_roles r),
  'permissions_catalog',(select coalesce(jsonb_agg(jsonb_build_object('key',p.permission_key,'module',p.module_key,'action',p.action_key,'label',p.label) order by p.module_key,p.permission_key),'[]'::jsonb) from public.admin_permissions p),
  'users',(select coalesce(jsonb_agg(jsonb_build_object('user_id',u.id,'email',u.email,'roles',coalesce((select jsonb_agg(r.role_key order by r.role_key) from public.admin_user_roles ur join public.admin_roles r on r.id=ur.role_id where ur.user_id=u.id),'[]'::jsonb)) order by u.email),'[]'::jsonb) from auth.users u where exists(select 1 from public.admin_user_roles ur where ur.user_id=u.id)),
  'audit',(select coalesce(jsonb_agg(jsonb_build_object('actor_id',a.actor_id,'target_user_id',a.target_user_id,'previous_roles',a.previous_roles,'new_roles',a.new_roles,'created_at',a.created_at) order by a.created_at desc),'[]'::jsonb) from (select * from public.admin_access_audit order by created_at desc limit 40) a),
  'permission_audit',(select coalesce(jsonb_agg(jsonb_build_object('actor_id',a.actor_id,'role_key',a.role_key,'previous_permissions',a.previous_permissions,'new_permissions',a.new_permissions,'created_at',a.created_at) order by a.created_at desc),'[]'::jsonb) from (select * from public.admin_role_permission_audit order by created_at desc limit 40) a)
 ) into v;
 return v;
end;
$$;
revoke all on function public.admin_access_snapshot() from public,anon;
grant execute on function public.admin_access_snapshot() to authenticated;
create or replace function public.admin_update_role_permissions(p_role_key text,p_permissions text[])
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_role uuid; v_old text[]; v_new text[];
begin
 if not public.has_admin_permission('roles.manage') then raise exception 'Se requiere permiso para administrar accesos' using errcode='42501'; end if;
 if p_role_key='owner' then raise exception 'Los permisos del propietario son inmutables' using errcode='42501'; end if;
 select id into v_role from public.admin_roles where role_key=p_role_key;
 if v_role is null then raise exception 'Rol no válido' using errcode='22023'; end if;
 v_new:=coalesce((select array_agg(distinct x order by x) from unnest(coalesce(p_permissions,'{}'::text[])) x),'{}'::text[]);
 if exists(select 1 from unnest(v_new) x where not exists(select 1 from public.admin_permissions p where p.permission_key=x)) then raise exception 'La lista contiene permisos desconocidos' using errcode='22023'; end if;
 select coalesce(array_agg(p.permission_key order by p.permission_key),'{}'::text[]) into v_old from public.admin_role_permissions rp join public.admin_permissions p on p.id=rp.permission_id where rp.role_id=v_role;
 delete from public.admin_role_permissions where role_id=v_role;
 insert into public.admin_role_permissions(role_id,permission_id) select v_role,p.id from public.admin_permissions p where p.permission_key=any(v_new);
 insert into public.admin_role_permission_audit(actor_id,role_key,previous_permissions,new_permissions) values(auth.uid(),p_role_key,v_old,v_new);
 return jsonb_build_object('ok',true,'role',p_role_key,'permissions',v_new);
end;
$$;
revoke all on function public.admin_update_role_permissions(text,text[]) from public,anon;
grant execute on function public.admin_update_role_permissions(text,text[]) to authenticated;
revoke all on function public.draw_cryptographic_winner(uuid) from public,anon,authenticated;