# Prueba de concurrencia para reservas

Este test usa k6 contra el RPC público create_order. Ejecutarlo **solo en un proyecto Supabase de staging**, con una rifa desechable y después de aplicar la migración de hardening.

## Requisitos
- k6 instalado.
- SUPABASE_URL del proyecto de staging.
- SUPABASE_ANON_KEY (nunca service_role).
- RAFFLE_ID de una rifa activa de pruebas.
- `LOAD_TEST_ENV=staging` y `LOAD_TEST_CONFIRM=YES` (bloqueo obligatorio).
- QTY debe estar dentro de min_qty/max_qty de esa rifa. La rifa debe tener capacidad suficiente.

## Ejecución gradual

```bash
SUPABASE_URL="https://TU-PROYECTO.supabase.co" \
SUPABASE_ANON_KEY="TU_ANON_KEY" \
RAFFLE_ID="UUID-DE-RIFA-STAGING" \
QTY=1 VUS=25 DURATION=2m \
k6 run tests/load/raffle-concurrency.js
```

Repite aumentando gradualmente VUS (25, 50, 100, 250, 500). No saltes directamente a millones de VUs. Registra p95/p99, tasa de errores, throughput y conexiones/CPU de Postgres. Un test de 500 VUs no demuestra que 10 millones de usuarios simultáneos sean soportables.

## Limpieza de pedidos de prueba

Después del test, desde SQL Editor de staging ejecuta:

```sql
select public.set_order_status(id, 'cancelado', 'Limpieza de prueba k6')
from public.orders
where cedula like 'LOAD-%'
  and status in ('pendiente', 'aprobado');
```

La limpieza registra los eventos y libera los números. No ejecutes esta consulta en producción.

## Interpretación
- HTTP 409/400: revisar disponibilidad y validaciones del RPC.
- HTTP 401/403: revisar grants, RLS y clave pública.
- HTTP 5xx o timeouts: revisar logs Postgres, pooler y capacidad del proyecto.
- Duplicados activos de (raffle_id,num): el test debe terminar con cero; el índice único los impide.
