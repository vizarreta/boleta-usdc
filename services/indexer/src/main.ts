import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import { z } from "zod";
import { postgresStore } from "./postgres.ts";
import { indexPage } from "./reconcile.ts";
import { stellarTestnet, usdcSac } from "./stellar.ts";

const config = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
  STELLAR_RPC_URL: z.url({ protocol: /^https$/ }).default("https://soroban-testnet.stellar.org"),
  STELLAR_GENERATION: z.string().trim().min(1),
  STELLAR_START_LEDGER: z.coerce.number().int().min(1).max(4294967295),
  TREASURY_CONTRACT: z.string().trim().min(1),
  POLL_INTERVAL_MS: z.coerce.number().int().min(1000).max(60000).default(5000),
}).safeParse(process.env);

if (!config.success) {
  console.error("Configuración inválida:", config.error.issues.map(({ path }) => path.join(".")).join(", "));
  process.exitCode = 1;
} else {
  const settings = config.data;
  const shutdown = new AbortController();
  process.once("SIGINT", () => shutdown.abort());
  process.once("SIGTERM", () => shutdown.abort());
  const pool = new Pool({ connectionString: settings.DATABASE_URL, connectionTimeoutMillis: 10_000 });

  try {
    const source = stellarTestnet(settings.STELLAR_RPC_URL, settings.TREASURY_CONTRACT, settings.STELLAR_START_LEDGER);
    const store = await postgresStore(
      pool, settings.STELLAR_GENERATION, usdcSac, settings.TREASURY_CONTRACT, settings.STELLAR_START_LEDGER,
    );
    while (!shutdown.signal.aborted) {
      await indexPage(source, store);
      await delay(settings.POLL_INTERVAL_MS, undefined, { signal: shutdown.signal });
    }
  } catch (error) {
    if (!shutdown.signal.aborted) {
      console.error(error instanceof Error ? error.message : "Error inesperado del indexador");
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}
