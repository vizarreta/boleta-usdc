import { once } from "node:events";
import { Pool } from "pg";
import { PgBoss } from "pg-boss";
import { z } from "zod";
import { mockIssuer } from "./issuer.ts";
import { receiptProcessor } from "./processor.ts";

const database = z.url({ protocol: /^postgres(?:ql)?$/ }).safeParse(process.env.DATABASE_URL);

if (!database.success) {
  console.error("Configura DATABASE_URL");
  process.exitCode = 1;
} else {
  const queue = "mock-receipts";
  const pool = new Pool({ connectionString: database.data, connectionTimeoutMillis: 10_000 });
  const boss = new PgBoss(database.data);
  const shutdown = new AbortController();
  process.once("SIGINT", () => shutdown.abort());
  process.once("SIGTERM", () => shutdown.abort());
  boss.on("error", () => console.error("Error en la cola de comprobantes"));
  const processReceipts = receiptProcessor(pool, mockIssuer);

  try {
    await pool.query("SELECT 1");
    await boss.start();
    await boss.createQueue(queue);
    await boss.work(queue, async () => {
      await processReceipts();
    });
    await boss.schedule(queue, "* * * * *");
    await boss.send(queue, {});
    console.log("Worker de comprobantes listo");
    if (!shutdown.signal.aborted) await once(shutdown.signal, "abort");
  } catch {
    console.error("No se pudo iniciar el worker de comprobantes");
    process.exitCode = 1;
  } finally {
    try {
      await boss.stop();
    } finally {
      await pool.end();
    }
  }
}
