# Pruebas de concurrencia — Rifas

Este paquete contiene una prueba k6 del RPC real `create_order`. Está preparada para ejecutarse **solo contra un proyecto Supabase de staging**, nunca contra producción.

## Protecciones obligatorias

El script se detiene antes de enviar tráfico si no se cumplen todas estas condiciones:

- `LOAD_TEST_ENV=staging`
- `LOAD_TEST_CONFIRM=YES`
- Variables `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `LOAD_TEST_RAFFLE_ID`
- Rechazo explícito de la URL de producción y del ID del proyecto Supabase de producción conocidos

No guardes claves en el repositorio. Usa variables de entorno o un gestor de secretos.

## Preparación del entorno

1. Crea un proyecto Supabase separado para staging, con el mismo esquema, migraciones, políticas y funciones que producción.
2. Crea una rifa exclusiva de pruebas, con inventario suficiente, estado activo, modo de selección aleatoria (`pick_mode='random'`), precio simbólico y cantidad mínima compatible con `LOAD_TEST_QTY`.
3. Configura un tiempo de reserva corto. El RPC crea órdenes pendientes reales en staging y consume reservas; no adjunta comprobantes ni aprueba pagos.
4. Asegúrate de que el proyecto de staging no contenga datos personales reales.
5. Ejecuta primero con baja concurrencia y escala progresivamente.

## Ejecución

```bash
k6 run scripts/load/k6-create-order.js
```

Variables necesarias:

```bash
export LOAD_TEST_ENV=staging
export LOAD_TEST_CONFIRM=YES
export SUPABASE_URL=https://YOUR-STAGING-PROJECT.supabase.co
export SUPABASE_ANON_KEY=YOUR_STAGING_ANON_KEY
export LOAD_TEST_RAFFLE_ID=YOUR_STAGING_RAFFLE_UUID
export LOAD_TEST_QTY=1
```

El escenario escala de 10 a 500 usuarios virtuales. Mide tasa de error, latencias p95/p99, órdenes creadas y rechazadas.

## Prueba de colisión sobre el mismo boleto

Usa una segunda rifa exclusiva con `pick_mode='choose'` y un número que esté libre. Configura además:

```bash
export LOAD_TEST_TICKET_NUM=123
k6 run scripts/load/k6-ticket-contention.js
```

Esta prueba escala hasta 500 usuarios virtuales intentando reservar exactamente el mismo número. El criterio esperado es **una sola reserva exitosa** y el resto de respuestas como conflictos controlados (4xx), sin respuestas 5xx. El umbral `successful_ticket_claims count==1` hace fallar el test si no hay exactamente un ganador de la carrera.

No ejecutes la prueba si el número ya está ocupado. Las órdenes generadas permanecen pendientes hasta su vencimiento (30 minutos en la lógica actual) y deben limpiarse en staging después de recoger la evidencia.

## Criterios iniciales

- Errores HTTP inferiores al 2%.
- p95 inferior a 2 segundos.
- p99 inferior a 5 segundos.
- Éxito de creación superior al 98%.

Estos umbrales son objetivos iniciales, no resultados garantizados ni una certificación de capacidad.

## Validación posterior obligatoria

Reemplaza `YOUR_STAGING_RAFFLE_UUID` en `scripts/load/verify-integrity.sql` por el UUID de la rifa de prueba y ejecuta el archivo en staging. Comprueba:

- No existen boletos duplicados por rifa.
- La cantidad de reservas coincide con órdenes pendientes no vencidas.
- No hay órdenes huérfanas ni asignaciones parciales.
- Los contadores de vendidos/reservados coinciden con el detalle transaccional.
- Las referencias reclamadas coinciden con pedidos válidos.

La prueba no marca automáticamente la carga como aprobada. Conserva el resumen de k6 y los resultados de las consultas SQL de integridad como evidencia.
