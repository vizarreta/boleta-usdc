import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { Pool } from "pg";
import { indexPage } from "../../indexer/src/reconcile.ts";
import { postgresStore } from "../../indexer/src/postgres.ts";
import { receiptProcessor } from "../../worker/src/processor.ts";
import { mockIssuer } from "../../worker/src/issuer.ts";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/auth.ts";
import { apiStore } from "../src/postgres.ts";

const database = process.env.BOLETA_TEST_DATABASE_URL;

test("reconciles a duplicate event once and exposes its receipt only in the assigned scope", {
  skip: database ? false : "requires a disposable PostgreSQL database",
}, async () => {
  const pool = new Pool({ connectionString: database, connectionTimeoutMillis: 10_000 });
  const app = await buildApp(apiStore(pool), Buffer.alloc(32, 7), ["http://localhost:5173"]);
  const run = randomUUID();
  const password = "integration-test-only";
  try {
    const store = await postgresStore(pool, run, "test-sac", "test-treasury", 100);
    await pool.query("INSERT INTO points_of_sale (generation, muxed_id, name) VALUES ($1, 17, 'Caja 17'), ($1, 18, 'Caja 18')", [run]);

    const hash = await hashPassword(password);
    for (const id of [17, 18]) {
      await pool.query(
        "INSERT INTO api_users (username, password_hash, role, generation, muxed_id) VALUES ($1, $2, 'operator', $3, $4)",
        [`operator-${id}-${run}`, hash, run, id],
      );
    }

    const event = {
      eventId: "event-001", muxedId: 17n, amount: 9007199254740993n,
      payer: "test-payer", ledger: 100, transactionHash: "a".repeat(64), ledgerClosedAt: "2026-01-01T00:00:00Z",
    };
    assert.equal(await indexPage({ read: async () => ({ cursor: "page-1", payments: [event] }) }, store), true);
    assert.equal(await indexPage({ read: async () => ({ cursor: "page-2", payments: [event] }) }, store), true);
    assert.equal(await store.checkpoint(), "page-2");

    const outbox = await pool.query(`
      SELECT p.id::text, o.processed_at FROM receipt_outbox o
      JOIN stellar_payments p ON o.payment_id = p.id WHERE p.generation = $1
    `, [run]);
    assert.equal(outbox.rowCount, 1);
    const { id, processed_at: processedAt } = outbox.rows[0];
    assert.equal(processedAt, null);

    const processReceipts = receiptProcessor(pool, mockIssuer);
    await Promise.all([processReceipts(), processReceipts()]);
    await processReceipts();
    const receipts = await pool.query("SELECT reference FROM mock_receipts WHERE payment_id = $1", [id]);
    assert.deepEqual(receipts.rows, [{ reference: `MOCK-${id}` }]);

    async function login(point: number) {
      const response = await app.inject({
        method: "POST", url: "/auth/login", payload: { username: `operator-${point}-${run}`, password },
      });
      assert.equal(response.statusCode, 200);
      return { authorization: `Bearer ${response.json<{ accessToken: string }>().accessToken}` };
    }

    const allowed = await app.inject({ method: "GET", url: `/payments/${id}`, headers: await login(17) });
    assert.equal(allowed.statusCode, 200);
    assert.equal(allowed.headers["cache-control"], "no-store");
    assert.equal(allowed.json().amount, event.amount.toString());
    assert.equal(allowed.json().receipt.reference, `MOCK-${id}`);

    const denied = await app.inject({ method: "GET", url: `/payments/${id}`, headers: await login(18) });
    assert.equal(denied.statusCode, 404);
  } finally {
    await app.close();
    await pool.end();
  }
});
