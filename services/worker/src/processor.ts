import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import type { ReceiptIssuer } from "./issuer.ts";

export function receiptProcessor(pool: Pool, issuer: ReceiptIssuer) {
  const db = drizzle(pool);
  return async () => db.transaction(async (transaction) => {
    const { rows } = await transaction.execute<{ id: string }>(sql`
      SELECT payment_id::text AS id FROM receipt_outbox
      WHERE processed_at IS NULL ORDER BY created_at, payment_id LIMIT 100
      FOR UPDATE SKIP LOCKED
    `);

    for (const payment of rows) {
      const receipt = await issuer.issue(payment.id);
      await transaction.execute(sql`
        INSERT INTO mock_receipts (payment_id, reference) VALUES (${payment.id}::bigint, ${receipt.reference})
        ON CONFLICT (payment_id) DO NOTHING
      `);
      await transaction.execute(sql`
        UPDATE receipt_outbox SET processed_at = now() WHERE payment_id = ${payment.id}::bigint
      `);
    }
    return rows.length;
  });
}
