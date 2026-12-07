# ADR 002. Límites del monorepo y persistencia de pagos

**Estado** · Aceptado para el diseño del MVP.

| Ruta objetivo | Responsabilidad |
| --- | --- |
| contracts/treasury | Custodia del USDC en Testnet, retiros autorizados y mantenimiento del TTL. |
| packages/bindings | Bindings generados a partir del contrato. |
| packages/shared | Tipos y reglas de dominio independientes de HTTP y la red. |
| services/indexer | Lee el RPC, decodifica los eventos y persiste los pagos y el cursor. |
| services/api | Administra los puntos de venta y expone los pagos con autenticación y autorización por recurso. |
| services/worker | Procesa trabajos y genera comprobantes mediante un adaptador simulado. |
| apps/web | Panel de conciliación, QR y cliente demo de pago. |

El indexador guardará los pagos y actualizará el cursor en una transacción de PostgreSQL. La identidad de red, la generación de datos de Testnet y el ID de evento forman la clave de deduplicación. Si el cursor queda fuera de la retención del proveedor, el servicio registrará el hueco y detendrá el avance hasta recuperar los eventos o confirmar el nuevo punto de partida.

La creación de un trabajo de emisión partirá de una fila de outbox persistida con el pago. El worker usará la identidad del pago para que el reintento no duplique el comprobante.

## Criterio de aceptación del MVP

Un pago de USDC en Testnet llega a la tesorería mediante un destino W, queda asociado al punto de venta correspondiente, se visualiza en el panel y produce un comprobante simulado. Tras reprocesar el mismo evento se conserva un pago y un comprobante.
