---
name: boleta-usdc-dev
description: Aplica la arquitectura, el stack y la seguridad de Boleta-USDC al planificar, implementar, probar o documentar treasury, la conciliación USDC, el indexador, el worker, la API, los comprobantes y la app web del MVP en Stellar Testnet.
---

# Boleta-USDC

Concilia pagos USDC por punto de venta mediante direcciones muxed de contratos (CAP-84) y emite comprobantes electrónicos en Stellar Testnet. Aplica arquitectura hexagonal y separa el dominio de los adaptadores de Stellar, PostgreSQL, HTTP y emisión.

## Stack objetivo

- contracts/treasury usa Rust, soroban-sdk v30, Stellar CLI v30+, wasm32v1-none y OpenZeppelin Stellar Contracts.
- services/api, services/indexer y services/worker usan Node.js 22 LTS, TypeScript estricto, PostgreSQL 16 y Drizzle ORM. Usa Fastify y Zod en la API, y pg-boss en el worker.
- packages/bindings y packages/shared alojan los bindings, tipos y utilidades. Para integrar Stellar en JavaScript, usa @stellar/stellar-sdk 17.3.0 o posterior.
- apps/web usa React, Vite, TypeScript, Tailwind, TanStack Query y @creit.tech/stellar-wallets-kit.

Antes de implementar, comprueba versiones y firmas en los manifiestos, lockfiles y documentación oficial. Registra lo pendiente como UNVERIFIED en docs/assumptions.md y documenta incompatibilidades antes de cambiar el stack acordado.

## Reglas del MVP

- Aplica #[contract] a un struct sin campos. Trata las direcciones W como MuxedAddress. Obtén la dirección base con MuxedAddress::address() cuando se requiera Address. Mantén W fuera de las claves de storage y conserva el identificador muxed por separado para conciliación.
- Extiende explícitamente el TTL en instance y en las entradas persistent que deban conservarse. Usa require_auth en operaciones sensibles, aritmética checked_* para montos y saldos y pruebas de autorización negativa.
- Valida las entradas con Zod, aplica rate limiting y limita CORS a los orígenes permitidos. Verifica el permiso sobre cada recurso consultado o modificado por identificador para prevenir IDOR.
- Haz idempotentes la indexación, la conciliación y la emisión. Empieza con un adaptador simulado de comprobantes.
- Usa variables de entorno para secretos y valores ficticios en .env.example. Mantén datos sensibles y credenciales reales fuera del repositorio y ejecuta gitleaks en CI.

## Fases

0. Verifica versiones y APIs, registra supuestos y ADRs, y define el árbol del monorepo.
1. Implementa treasury, pruebas y CI. Despliega en Testnet si el encargo lo autoriza.
2. Implementa el indexador, la base de datos y la conciliación idempotente.
3. Implementa la API, autenticación, RBAC y el adaptador simulado de comprobantes.
4. Implementa el frontend, el QR y el cliente demo de pago.
5. Ejecuta pruebas E2E, refuerza la seguridad y completa el modelo de amenazas, la documentación y el SOW.

Al construir el MVP por fases, espera «continúa» después de cada fase, salvo autorización para avanzar por varias fases. En tareas puntuales, completa el alcance solicitado. Al cerrar una fase, resume resultados, archivos afectados, comandos de ejecución y prueba, evidencia disponible, riesgos, supuestos y siguiente paso. Incluye IDs de contrato, hashes o resultados de pruebas cuando correspondan.
