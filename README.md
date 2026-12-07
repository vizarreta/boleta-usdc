# boleta-usdc
USDC payment reconciliation per point of sale with CAP-84 muxed contract addresses and electronic receipts on Stellar Testnet

## Contrato treasury

El contrato custodia un único Stellar Asset Contract (SAC) configurado al
desplegar. Los depósitos se hacen directamente mediante el SAC, que emite
los eventos CAP-84 con el identificador de punto de venta. La tesorería
comparte un saldo entre esos destinos y la conciliación ocurre fuera de la cadena.

| Función | Comportamiento |
| --- | --- |
| balance | Consulta el saldo real en unidades mínimas del activo. |
| withdraw | Requiere autorización del administrador y transfiere al destino indicado. |
| maintain | Requiere autorización del administrador y extiende el TTL de la instancia cuando cae bajo el umbral configurado. |

El administrador y el activo se fijan en el constructor. Esta versión
usa autorización nativa de Soroban, sin rotación de administrador. La
integración con OpenZeppelin queda pendiente de resolver con SDK 30.
La configuración reside en instance storage y los balances pertenecen al SAC.

Desde la raíz del repositorio, con Rust, el target wasm32v1-none y
Stellar CLI 30.0.1 instalados:

```sh
cargo fmt --manifest-path contracts/treasury/Cargo.toml --check
cargo test --manifest-path contracts/treasury/Cargo.toml
cd contracts/treasury
stellar contract build
```

Para preparar un despliegue de prueba, verifica primero el emisor de USDC y
su SAC en Stellar Testnet. Usa una identidad de Testnet con fondos y una
dirección de administrador que controles. Define ADMIN_ADDRESS y USDC_SAC con esos valores.
Conserva el ID del contrato y
el hash de la transacción de despliegue junto con la evidencia de pruebas.

```sh
stellar contract deploy --network testnet --source testnet-deployer \
  --wasm target/wasm32v1-none/release/boleta_treasury.wasm \
  -- --admin "$ADMIN_ADDRESS" --asset "$USDC_SAC"
```

El archivo de GitHub Actions ejecuta el chequeo de formato, las pruebas
del contrato, la compilación WASM y el escaneo de secretos con Gitleaks.

## Indexador de Stellar Testnet

Usa Node 22.18 o posterior de la serie 22 y PostgreSQL 16. Desde la raíz,
aplica el esquema con psql usando la URL de la base que configurará el servicio.

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f services/indexer/sql/001_indexer.sql
cd services/indexer
npm install
npm run check
npm test
```

Copia .env.example a .env dentro de services/indexer. Configura la dirección
base de la tesorería (C…) y el primer ledger del que se deben leer pagos.
Usa una generación distinta después de un reinicio de Testnet. En una misma
generación, conserva la tesorería y el ledger inicial con los que se creó.

Antes de publicar un QR, registra el identificador muxed de cada punto de
venta. Para preparar una prueba sin la API, inserta en PostgreSQL la
generación y el punto de venta con estos comandos parametrizados en psql.
Las variables generation, sac, treasury, start_ledger, muxed_id y pos_name
se pasan mediante -v. Usa para sac el contrato USDC de Circle derivado para
Stellar Testnet con el SDK.

```sql
BEGIN;
INSERT INTO stellar_streams (generation, sac, treasury, start_ledger)
VALUES (:'generation', :'sac', :'treasury', :'start_ledger')
ON CONFLICT (generation) DO NOTHING;

INSERT INTO points_of_sale (generation, muxed_id, name)
SELECT generation, :'muxed_id'::numeric, :'pos_name'
FROM stellar_streams
WHERE generation = :'generation' AND sac = :'sac' AND treasury = :'treasury'
  AND start_ledger = :'start_ledger'::bigint;
COMMIT;
```

Arranca con npm start. El indexador acepta transferencias del SAC de USDC
dirigidas a la tesorería e identificadas con un punto de venta registrado.
Guarda los pagos, el cursor y las entradas de emisión en una transacción.
Si RPC rechaza un cursor, el proceso termina conservando el cursor anterior.
El worker que consumirá las entradas de emisión se implementará en otra fase.

Tras efectuar un pago de prueba, consulta stellar_payments y receipt_outbox
para comprobar que cada pago tiene una sola entrada pendiente. Cambiar la
generación inicia un historial nuevo, por ejemplo después de un reinicio de
Testnet. Para recuperar un hueco de retención del RPC, recupera primero los
eventos faltantes desde una fuente que conserve ese historial.

## API y comprobantes de prueba

Aplica el esquema del indexador y luego el de la API. Ejecuta estos comandos
desde la raíz del repositorio con Node 22.18+ de la serie 22 y PostgreSQL 16.

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f services/api/sql/002_api.sql
cd services/api
npm install
npm run check
npm test
```

Copia .env.example a .env en services/api y configura la conexión y los
orígenes web. Genera JWT_SECRET_HEX con
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
y guárdalo únicamente en el entorno local. El token de acceso dura 15 minutos.

Crea la cuenta inicial con npm run user:create. Define BOLETA_USERNAME,
BOLETA_PASSWORD, STELLAR_GENERATION y BOLETA_ROLE en el entorno al ejecutar
el comando. La generación debe existir en stellar_streams. Usa el rol admin
para administrar los puntos de la generación. Para el rol operator, añade
BOLETA_MUXED_ID con un punto de venta existente. Retira BOLETA_PASSWORD del
entorno una vez creada la cuenta.

Inicia la API con npm start. Los cuerpos y respuestas usan JSON. Envía el
token de acceso con Authorization: Bearer TOKEN en las rutas protegidas.

| Método y ruta | Uso |
| --- | --- |
| POST /auth/login | Acepta username y password. Devuelve accessToken, tokenType, expiresIn y role. |
| GET /points-of-sale | Lista los puntos visibles y la dirección base de la tesorería. |
| POST /points-of-sale | Crea un punto mediante muxedId y name. Requiere admin. |
| GET /payments | Lista pagos visibles. Usa el valor de nextCursor como parámetro before para paginar. |
| GET /payments/:id | Consulta un pago visible, incluido su comprobante de prueba cuando esté listo. |

En una terminal aparte, entra a services/worker, copia su .env.example a
.env con la misma base de datos y ejecuta npm install, npm run check y
npm start. La primera ejecución de pg-boss necesita permiso para crear
su esquema. El worker programa un lote cada minuto y encola el primer lote
al iniciar. Un pago pendiente conserva receipt igual a null hasta que su
comprobante simulado se registra con una referencia MOCK. La emisión y la
marca de procesamiento se confirman en la misma transacción.

Para desactivar una cuenta, marca api_users.active como false. La API
consulta la cuenta en cada solicitud protegida y aplica su ámbito actual.

## Panel web y cobro por QR

Desde la raíz, entra a apps/web, copia .env.example a .env y configura
VITE_API_URL para la API. Añade el origen exacto de la web a CORS_ORIGINS
en services/api. En desarrollo el origen será http://127.0.0.1:5173.

```sh
cd apps/web
npm install
npm test
npm run build
npm run dev
```

Inicia sesión en el panel, abre o registra un punto de venta y usa su enlace
de cobro o QR. El enlace abre el cliente de pago sin pedir una cuenta del
panel. Si escaneas desde otro dispositivo, sirve la web en una dirección
accesible para ese dispositivo. Un QR generado en 127.0.0.1 solo abre la web
en el equipo que la ejecuta.

En el cliente, revisa la dirección W, conecta una billetera Stellar de
Testnet con USDC de prueba y XLM para comisiones, ingresa el monto y autoriza
la transacción. Usa Verificar en Stellar para consultar el hash. El panel
mostrará el pago cuando el indexador lo procese y el comprobante simulado
cuando lo emita el worker.

El QR usa un enlace HTTPS de la aplicación al servirla con TLS. Su contenido
identifica el punto de venta y no fija un monto ni constituye una orden de
venta. La página distingue la confirmación en Stellar de la conciliación
en el panel.

## Validación final

Consulta [el alcance, las pruebas y el modelo de amenazas](docs/validacion-mvp.md).
La integración automatizada usa PostgreSQL 16 y un evento sintético. La
aceptación de punta a punta requiere además un pago real de prueba en Stellar
Testnet y su comprobante simulado visible en el panel.
