# Validación y alcance del MVP

## Entrega

Boleta-USDC concilia transferencias USDC de Stellar Testnet por punto de venta. Incluye tesorería, indexador, base de datos, API con JWT, panel web, cobro por QR y emisión simulada mediante un worker. Cada QR identifica la caja que recibe el pago. La integración fiscal, la asignación automática a una venta individual y el uso en Mainnet quedan fuera de este alcance.

## Pruebas y puesta en marcha

| Comprobación | Evidencia esperada | Estado |
| --- | --- | --- |
| Pruebas unitarias sin dependencias externas | 10 casos aprobados | Ejecutado localmente con Node 24 |
| Decodificador XDR, login y prueba de integración PostgreSQL | CI verde con PostgreSQL 16 y Node 22 | Preparado, ejecución pendiente |
| Contrato treasury | CI verde, pruebas de autorización y WASM compilado | Pendiente de resolver dependencias |
| Navegador y cobro con billetera | QR abierto desde un dispositivo y transacción USDC confirmada en Testnet | Pendiente |
| Conciliación completa | Hash del pago, fila de pago y exactamente un comprobante simulado | Pendiente de ejecución en Testnet |

La integración automatizada utiliza un evento de pago sintético. Reproduce el evento con otro cursor, procesa el outbox concurrentemente y consulta la API con dos operadores. GitHub Actions ejecuta esta integración con una base efímera. Para ejecutarla en local, usa una base dedicada, aplica los dos archivos SQL del README, instala las dependencias de los tres servicios y ejecuta npm test en services/api con BOLETA_TEST_DATABASE_URL configurada.

Para aceptar el MVP, despliega treasury en Testnet, registra el punto y la generación, inicia indexador, API, worker y web, y paga un importe pequeño de prueba desde el QR. Conserva el ID del contrato, el hash de transferencia y la referencia MOCK que aparece en el panel. Compara el monto, la caja y el hash entre Stellar y la API.

## Modelo de amenazas

| Riesgo | Control y límite |
| --- | --- |
| Un operador consulta pagos de otra caja | La API vuelve a consultar cuenta, rol y caja en cada solicitud. PostgreSQL filtra por generación y punto. La prueba de integración espera HTTP 404 para otro operador. |
| Uso de un token robado | El JWT expira a los 15 minutos, vive en memoria en el panel y se invalida operativamente al desactivar la cuenta. Sirve el panel y la API mediante TLS cuando salgan del entorno local. |
| Sustitución del QR | El enlace identifica la caja sin firma. Se muestra la dirección W para cotejarla antes de firmar. Distribuye los QR por un canal controlado por el comercio. |
| Pago repetido tras una respuesta incierta | El cliente guarda el hash en la pestaña antes de enviar y permite consultar su estado tras recargar. La conciliación deduplica eventos, pero dos transacciones firmadas distintas siguen siendo dos pagos. |
| Reprocesamiento o reinicio de Testnet | Pago y cursor se guardan en una transacción. El evento se deduplica dentro de su generación. Un reinicio de Testnet requiere una nueva generación. |
| Retiros indebidos o pérdida de la clave administradora | Soroban exige autorización del administrador en los retiros. Esta implementación fija el administrador al desplegar y la verificación con OpenZeppelin sigue pendiente. |
| Emisión duplicada | La referencia simulada deriva del ID del pago. El worker bloquea filas pendientes y guarda el comprobante y su marca de procesamiento juntos. |
