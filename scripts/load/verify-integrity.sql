-- Solo lectura. Ejecutar en el proyecto Supabase de STAGING después de k6.
-- Todas las consultas deben devolver cero filas o diferencias = 0.

-- 1) No debe haber números duplicados dentro de una rifa.
select raffle_id,num,count(*) as copies
from public.tickets
where raffle_id='YOUR_STAGING_RAFFLE_UUID'::uuid
group by raffle_id,num
having count(*)>1;

-- 2) No debe haber boletos activos asociados a pedidos cancelados o expirados.
select t.raffle_id,t.num,t.order_id,o.status,o.expires_at
from public.tickets t
join public.orders o on o.id=t.order_id
where t.raffle_id='YOUR_STAGING_RAFFLE_UUID'::uuid
  and (o.status='cancelado'
   or (o.status='pendiente' and o.expires_at is not null and o.expires_at<=now()))
limit 100;

-- 3) La cantidad de boletos reservados por pedido debe coincidir con qty.
select o.id,o.raffle_id,o.status,o.qty,count(t.id) as allocated
from public.orders o
left join public.tickets t on t.order_id=o.id and t.raffle_id=o.raffle_id
where o.raffle_id='YOUR_STAGING_RAFFLE_UUID'::uuid
  and o.status in ('pendiente','aprobado')
group by o.id,o.raffle_id,o.status,o.qty
having count(t.id)<>o.qty
limit 100;

-- 4) Los contadores de reservas deben reconciliar con pedidos pendientes vigentes.
select r.id,r.title,r.reserved_count,
       coalesce(sum(o.qty) filter(where o.status='pendiente' and (o.expires_at is null or o.expires_at>now())),0) as expected_reserved
from public.raffles r
left join public.orders o on o.raffle_id=r.id
where r.id='YOUR_STAGING_RAFFLE_UUID'::uuid
group by r.id,r.title,r.reserved_count
having r.reserved_count<>coalesce(sum(o.qty) filter(where o.status='pendiente' and (o.expires_at is null or o.expires_at>now())),0);

-- 5) Los contadores de vendidos deben reconciliar con pedidos aprobados.
select r.id,r.title,r.sold_count,r.sold,
       coalesce(sum(o.qty) filter(where o.status='aprobado'),0) as expected_sold
from public.raffles r
left join public.orders o on o.raffle_id=r.id
where r.id='YOUR_STAGING_RAFFLE_UUID'::uuid
group by r.id,r.title,r.sold_count,r.sold
having r.sold_count<>coalesce(sum(o.qty) filter(where o.status='aprobado'),0)
    or r.sold<>coalesce(sum(o.qty) filter(where o.status='aprobado'),0);

-- 6) No debe haber boletos sin pedido válido.
select t.id,t.raffle_id,t.num,t.order_id
from public.tickets t
left join public.orders o on o.id=t.order_id and o.raffle_id=t.raffle_id
where t.raffle_id='YOUR_STAGING_RAFFLE_UUID'::uuid and o.id is null
limit 100;

-- 7) Referencias reclamadas deben apuntar a un pedido no cancelado y conservar la clave normalizada.
select c.ref_key,c.order_id,o.status,o.ref
from public.payment_reference_claims c
left join public.orders o on o.id=c.order_id
where c.raffle_id='YOUR_STAGING_RAFFLE_UUID'::uuid
  and (o.id is null or o.status='cancelado' or lower(btrim(o.ref))<>c.ref_key)
limit 100;
-- 8) Después de k6-ticket-contention.js debe existir exactamente una asignación
-- para el número de prueba. Reemplaza TEST_TICKET_NUMBER por el número usado.
select raffle_id,num,count(*) as allocations
from public.tickets
where raffle_id='YOUR_STAGING_RAFFLE_UUID'::uuid
  and num=TEST_TICKET_NUMBER
group by raffle_id,num;

