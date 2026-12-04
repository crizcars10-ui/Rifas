# Arquitectura de compras y plan de publicación

## Estado

Este cambio prepara una transición de inventario y compras en una rama aislada. Las migraciones se ejecutaron en PostgreSQL 17 efímero dentro de GitHub Actions; **no se han aplicado a Supabase de producción y el Worker no se ha desplegado**.

## Flujo de compra

1. El navegador genera una clave UUID por intento de checkout y conserva la clave junto a una huella no reversible del payload. No guarda cédula, teléfono ni nombre en el almacenamiento de idempotencia.
2. `create_order_idempotent` toma un advisory transaction lock por clave, calcula SHA-256 del payload canónico de la solicitud y:
   - devuelve el pedido original si la misma clave se reintenta con el mismo payload;
   - rechaza la misma clave si el payload cambió;
   - crea pedido, reserva y evento outbox dentro de la misma transacción.
3. La asignación de boletos sigue siendo síncrona y atómica. El comprador no recibe confirmación hasta que el inventario único queda reservado en PostgreSQL.
4. El comprobante se enlaza al pedido existente. Repetir la misma referencia y URL no duplica el historial ni cancela el pedido ante errores de red ambiguos.
5. Los cambios de estado actualizan los contadores distribuidos al aprobar, cancelar, vencer o regenerar una reserva.

## Distribución del inventario

- `tickets` pasa a 256 particiones HASH por `(raffle_id, num)`.
- La clave primaria `(raffle_id, num)` conserva la garantía global de no duplicar un número dentro de una rifa.
- `raffle_inventory_shards` mantiene 256 filas por rifa con contadores de reservas y ventas. Cada pedido se asigna a un shard por hash de su UUID.
- Un trigger inicializa los 256 contadores al crear una rifa nueva.
- En inventarios holgados se usa muestreo aleatorio; cerca del agotamiento se usa una búsqueda circular indexada para no fallar por azar cuando aún quedan boletos libres. Los contadores se validan antes de reservar y cada transición comprueba que actualizó exactamente un shard.
- La UI pública y el panel consultan los totales agregados; el flujo de compra deja de actualizar una única fila caliente de `raffles`.
- La tabla anterior se conserva como `tickets_legacy_20261204` y queda sin permisos de API como respaldo temporal.

## Cola transaccional

`purchase_outbox` es una cola durable de **eventos posteriores a la compra**, con claim mediante `FOR UPDATE SKIP LOCKED`, confirmación y reintentos con backoff. Se eligió un outbox en la base existente para evitar añadir un producto de pago.

La asignación del boleto no se difiere a esa cola: se confirma en la misma transacción de la compra para no mostrar un boleto sin propietario. Todavía no hay un consumidor de eventos desplegado ni se han conectado acciones externas (notificaciones, correo o analítica); eso debe hacerse cuando se definan los efectos que se desean procesar.

## Pruebas automatizadas

El workflow crea una base PostgreSQL 17 efímera y ejecuta las dos migraciones dentro de transacciones. Después valida:

- creación, reintento y rechazo de claves idempotentes con payload distinto;
- historial de comprobantes sin duplicados;
- aprobación, cancelación y regeneración;
- unicidad de boletos y creación de 256 particiones;
- inicialización de contadores para rifas existentes y nuevas;
- asignación y regeneración cuando queda un solo boleto libre;
- reintentos del outbox con backoff;
- claim y ACK del outbox;
- 32 compras simultáneas con claves distintas y 8 reintentos simultáneos con la misma clave;
- empaquetado del Worker con Wrangler 4 en modo `--dry-run`.

Estas pruebas demuestran integridad funcional y concurrencia moderada. **No equivalen a una prueba de carga de 10 millones de boletos ni a una medición de rendimiento bajo tráfico real.**

## Orden de publicación

1. Revisar y aprobar el PR; el deploy de GitHub publica el frontend/Worker.
2. Aplicar primero el frontend actualizado. Antes de instalar la nueva RPC, la UI conserva compatibilidad con `create_order` y los contadores anteriores.
3. Aplicar las migraciones `20261203150000` y `20261203151000` en una ventana de mantenimiento breve. La migración bloquea `raffles`, `orders` y `tickets` en ese orden; `lock_timeout=3s` hace que aborte si no puede adquirir los bloqueos y `statement_timeout=120s` limita la copia.
4. Verificar conteos, permisos, funciones RPC, reservas y aprobación en la rifa activa antes de reabrir el flujo normal.
5. Mantener la tabla legacy sin permisos durante la ventana de observación. No eliminarla hasta confirmar integridad y respaldo.

No se deben ejecutar estas migraciones contra producción desde el workflow de PR. El paso de Wrangler es un dry-run y no publica el Worker.
