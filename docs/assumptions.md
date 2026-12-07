# Supuestos y verificación del MVP

## Protocolo y herramientas

| Componente | Estado | Evidencia o comprobación pendiente |
| --- | --- | --- |
| Stellar Testnet | Verificado documentalmente | Stellar publica que Testnet corre Protocol 30. Confirmar RPC y ledger disponibles al desplegar. |
| CAP-84 | Verificado documentalmente | Una dirección W combina el contrato C y un identificador u64. El SAC registra to_muxed_id en los datos del evento. |
| Soroban Rust SDK | Verificado documentalmente | soroban-sdk 30.0.0. El SDK documenta un destino MuxedAddress para transfer y el acceso a la dirección base con address(). |
| Stellar CLI | Publicado, pendiente en local | Objetivo v30.0.1. El ejecutable stellar no se encontró en PATH. |
| SDK de Stellar para JavaScript | Publicado, pendiente en local | Objetivo inicial 17.4.0. Stellar lista 17.3.0 como versión con soporte de Protocol 30. |
| OpenZeppelin Stellar Contracts | UNVERIFIED | Verificar manifiesto y resolución de stellar-access contra SDK 30. El upstream registra una actualización a SDK 30. La v0.9.0-rc.1 es preliminar y requiere comprobación antes de seleccionarla. |
| Rust y WASM | Verificado en local | Rust y Cargo 1.100.0. El target wasm32v1-none está instalado. |
| Node.js | Pendiente en local | El entorno ejecuta Node 24.14.1 y npm 11.11.0. El proyecto conserva Node 22 como objetivo. |
| PostgreSQL 16 | UNVERIFIED | El cliente de Docker está instalado, pero el motor Linux no respondió. Verificar la base y las migraciones cuando se implemente el indexador. |
| Dependencias de aplicación | UNVERIFIED | Fastify, Zod, Drizzle, pg-boss, React, Vite, Tailwind, TanStack Query y Wallets Kit se fijarán en sus manifiestos y lockfiles al incorporar cada servicio. Las consultas directas a npm y crates.io fallaron por DNS. |

## Datos e integraciones

- El emisor de USDC de Stellar Testnet publicado por Circle es GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5. Derivar el ID del SAC para la red objetivo y contrastarlo con RPC antes de aceptar pagos.
- UNVERIFIED. Capturar un evento real de pago CAP-84 para validar los topics, incluido el topic SEP-11 si aparece, los tipos XDR y la forma del cursor.
- UNVERIFIED. Probar qué billeteras firman la invocación del SAC con destino W en Testnet.
- Los comprobantes del MVP se emitirán con un adaptador simulado. La integración fiscal requiere un proveedor y un alcance propios.

## Fuentes primarias

- [Guía de actualización de Stellar Protocol 30](https://stellar.org/blog/developers/bell-protocol-30-upgrade-guide)
- [Soroban Rust SDK v30](https://stellar.org/blog/developers/soroban-rust-sdk-v30)
- [Código fuente de la interfaz de tokens Soroban](https://docs.rs/soroban-sdk/latest/src/soroban_sdk/token.rs.html)
- [CAP-84](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0084.md)
- [USDC en redes de prueba](https://developers.circle.com/stablecoins/usdc-contract-addresses)
- [OpenZeppelin Stellar Contracts](https://github.com/OpenZeppelin/stellar-contracts/releases)
- [Actualización a Soroban SDK 30 en OpenZeppelin](https://github.com/OpenZeppelin/stellar-contracts/issues/996)

## Estado de la fase 1

Se implementaron la custodia, los retiros autorizados y el mantenimiento
de TTL con la autorización nativa del SDK. OpenZeppelin sigue pendiente
de comprobar con SDK 30. Antes de habilitar un despliegue, compilar y
ejecutar las pruebas del contrato en un entorno que pueda resolver el registro.
El intento local con red falló al resolver index.crates.io y la caché
sin conexión carece de ml-dsa para soroban-env-host. Quedan pendientes el
WASM, el lockfile resuelto y la evidencia de ejecución en Testnet.

## Estado de la fase 2

El indexador usa el RPC getEvents con XDR base64 y persiste el cursor opaco
que devuelve cada página. Un error de RPC detiene el proceso antes de
actualizar el cursor. PostgreSQL registra pagos, generación de Testnet,
puntos de venta y una entrada de emisión por pago.

Las cuatro pruebas del caso de uso se ejecutaron localmente con Node 24.
UNVERIFIED. Instalación y chequeo de TypeScript con el SDK 17.4.0, transacción
en PostgreSQL 16 y pago CAP-84 real. npm no pudo resolver registry.npmjs.org
y el motor de Docker local sigue sin estar disponible para PostgreSQL.

- [Eventos y paginación de Stellar RPC](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getEvents)
- [Drizzle con PostgreSQL](https://orm.drizzle.team/docs/get-started-postgresql)

## Estado de la fase 3

Se implementaron el login JWT, la autorización por rol y punto de venta,
la creación de puntos por administradores y el worker pg-boss para
comprobantes simulados. Pasaron las pruebas unitarias de scrypt, alcance
de consulta e identidad del comprobante. UNVERIFIED. La prueba HTTP de
Fastify, el chequeo de TypeScript y la transacción de emisión en PostgreSQL
quedan pendientes porque npm no resuelve su registro y Docker no está
disponible en este entorno.

- [Fastify JWT](https://github.com/fastify/fastify-jwt)
- [pg-boss](https://pgboss.io/introduction)

## Estado de la fase 4

El panel web usa React, Vite, Tailwind y TanStack Query. El cliente
construye una transferencia USDC a un destino W, verifica Testnet en el
RPC y pide la firma mediante Stellar Wallets Kit. Las pruebas locales de
montos y enlaces pasaron. UNVERIFIED. Instalación y compilación del frontend,
visualización en navegador, billetera y pago de punta a punta en Testnet.
npm devolvió ENOTFOUND al consultar el paquete de Wallets Kit.

- [Stellar SDK JavaScript y soporte CAP-84](https://github.com/stellar/js-stellar-sdk/releases/tag/v17.3.0)
- [Stellar Wallets Kit](https://stellarwalletskit.dev/)
