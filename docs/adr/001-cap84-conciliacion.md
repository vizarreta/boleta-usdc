# ADR 001. Direcciones CAP-84 para la conciliación por punto de venta

**Estado** · Aceptado para el diseño del MVP.

## Decisión

Cada punto de venta tendrá un identificador u64 asociado a una dirección W de la misma tesorería. El cliente construirá una invocación de transfer al Stellar Asset Contract de USDC con ese destino. La tesorería recibirá el saldo en su dirección base C y el indexador leerá el identificador del evento de transferencia del SAC.

El indexador aceptará transferencias exitosas emitidas por el SAC configurado, con destino a la tesorería y un to_muxed_id conocido. Los montos se conservarán como enteros en unidades mínimas y los IDs como enteros sin signo. En JSON se representarán con cadenas decimales para conservar precisión.

Usar una W por punto de venta permite conciliar por caja. Si el negocio necesita identificar cada venta de manera inequívoca, deberá reservar un identificador por orden o vincular una referencia adicional a la operación. Mientras tanto, los pagos de importe idéntico en un mismo punto se registrarán como eventos distintos y no se asignarán automáticamente a una orden específica.

## Verificación

- Dos direcciones W con la misma tesorería y distintos IDs producen dos registros separados.
- Un evento con otro SAC, otro destino, sin ID o con un ID desconocido se descarta como pago conciliable.
- Repetir una página de eventos conserva la cantidad de pagos y comprobantes.

## Referencias

- [CAP-84 y representación de eventos](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0084.md)
- [RPC getEvents](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getEvents)
