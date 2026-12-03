insert into public.admin_permissions(permission_key,module_key,action_key,label)
values('orders.view','orders','view','Abrir la bandeja de pedidos')
on conflict(permission_key) do update set module_key=excluded.module_key,action_key=excluded.action_key,label=excluded.label;

insert into public.admin_role_permissions(role_id,permission_id)
select r.id,p.id from public.admin_roles r join public.admin_permissions p on p.permission_key='orders.view'
where r.role_key in ('administrator','operations','payments','support','auditor')
on conflict do nothing;

delete from public.admin_role_permissions rp
using public.admin_roles r,public.admin_permissions p
where rp.role_id=r.id and rp.permission_id=p.id and r.role_key='finance' and p.permission_key='orders.read';
