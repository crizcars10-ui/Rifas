create or replace function public.admin_set_user_role(p_user_id uuid,p_role_key text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_role uuid; v_old text[]; v_email text;
begin
 if not public.has_admin_permission('roles.manage') then raise exception 'Se requiere permiso para administrar accesos' using errcode='42501'; end if;
 if p_user_id is null or p_user_id=auth.uid() then raise exception 'No puedes modificar tu propio acceso desde esta operación' using errcode='22023'; end if;
 if p_role_key='owner' then raise exception 'El rol propietario no se puede asignar desde el panel' using errcode='42501'; end if;
 select id into v_role from public.admin_roles where role_key=p_role_key;
 if v_role is null then raise exception 'Rol no válido' using errcode='22023'; end if;
 select email into v_email from auth.users where id=p_user_id;
 if v_email is null then raise exception 'El usuario debe existir previamente en Auth' using errcode='P0002'; end if;
 select coalesce(array_agg(r.role_key order by r.role_key),'{}'::text[]) into v_old from public.admin_user_roles ur join public.admin_roles r on r.id=ur.role_id where ur.user_id=p_user_id;
 if 'owner'=any(v_old) or exists(select 1 from public.admin_users where user_id=p_user_id and role='owner') then raise exception 'El rol propietario requiere un procedimiento de transferencia protegido' using errcode='42501'; end if;
 delete from public.admin_user_roles where user_id=p_user_id;
 insert into public.admin_user_roles(user_id,role_id,assigned_by) values(p_user_id,v_role,auth.uid());
 insert into public.admin_access_audit(actor_id,target_user_id,previous_roles,new_roles) values(auth.uid(),p_user_id,v_old,array[p_role_key]);
 return jsonb_build_object('ok',true,'user_id',p_user_id,'email',v_email,'role',p_role_key);
end;
$$;
revoke all on function public.admin_set_user_role(uuid,text) from public,anon;
grant execute on function public.admin_set_user_role(uuid,text) to authenticated;
create or replace function public.admin_revoke_user_access(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_old text[];
begin
 if not public.has_admin_permission('roles.manage') then raise exception 'Se requiere permiso para administrar accesos' using errcode='42501'; end if;
 if p_user_id is null or p_user_id=auth.uid() then raise exception 'No puedes revocar tu propio acceso desde esta operación' using errcode='22023'; end if;
 if exists(select 1 from public.admin_users where user_id=p_user_id and role='owner') then raise exception 'El acceso del propietario no se puede revocar desde el panel' using errcode='42501'; end if;
 select coalesce(array_agg(r.role_key order by r.role_key),'{}'::text[]) into v_old from public.admin_user_roles ur join public.admin_roles r on r.id=ur.role_id where ur.user_id=p_user_id;
 if cardinality(v_old)=0 then return jsonb_build_object('ok',true,'removed',false); end if;
 delete from public.admin_user_roles where user_id=p_user_id;
 insert into public.admin_access_audit(actor_id,target_user_id,previous_roles,new_roles) values(auth.uid(),p_user_id,v_old,'{}'::text[]);
 return jsonb_build_object('ok',true,'removed',true,'previous_roles',v_old);
end;
$$;
revoke all on function public.admin_revoke_user_access(uuid) from public,anon;
grant execute on function public.admin_revoke_user_access(uuid) to authenticated;