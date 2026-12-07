import { Pool } from "pg";
import { z } from "zod";
import { buildApp } from "./app.ts";
import { apiStore } from "./postgres.ts";
import { postgresUrl } from "./validation.ts";

const origin = z.url({ protocol: /^https?$/ }).refine((value) => new URL(value).origin === value);
const config = z.object({
  DATABASE_URL: postgresUrl,
  JWT_SECRET_HEX: z.string().regex(/^[a-f0-9]{64}$/i),
  CORS_ORIGINS: z.string().transform((value) => value.split(",").map((item) => item.trim()))
    .pipe(z.array(origin).min(1)),
  API_HOST: z.string().min(1).default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
}).safeParse(process.env);

if (!config.success) {
  console.error("Configuración inválida:", config.error.issues.map(({ path }) => path.join(".")).join(", "));
  process.exitCode = 1;
} else {
  const settings = config.data;
  const pool = new Pool({ connectionString: settings.DATABASE_URL, connectionTimeoutMillis: 10_000 });
  try {
    await pool.query("SELECT 1");
    const app = await buildApp(apiStore(pool), Buffer.from(settings.JWT_SECRET_HEX, "hex"), settings.CORS_ORIGINS);
    app.addHook("onClose", () => pool.end());
    await app.listen({ port: settings.API_PORT, host: settings.API_HOST });
    const stop = () => void app.close().catch(() => { process.exitCode = 1; });
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  } catch {
    console.error("No se pudo iniciar la API");
    await pool.end();
    process.exitCode = 1;
  }
}
