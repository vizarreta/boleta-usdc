import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import type { ReconciliationStore } from "./reconcile.ts";

export async function postgresStore(
  pool: Pool,
  generation: string,
  sac: string,
  treasury: string,
  startLedger: number,
): Promise<ReconciliationStore> {
  const db = drizzle(pool);
  await db.execute(sql`
    INSERT INTO stellar_streams (generation, sac, treasury, start_ledger)
    VALUES (${generation}, ${sac}, ${treasury}, ${startLedger})
    ON CONFLICT (generation) DO NOTHING
  `);

  return {
    async checkpoint() {
      const { rows } = await db.execute<{ cursor: string | null }>(sql`
        SELECT cursor FROM stellar_streams
        WHERE generation = ${generation} AND sac = ${sac} AND treasury = ${treasury}
          AND start_ledger = ${startLedger}
      `);
      const stream = rows[0];
      if (!stream) throw new Error("La generación ya tiene otra configuración de Stellar");
      return stream.cursor;
    },

    async commit(expected, page) {
      return db.transaction(async (transaction) => {
        const { rows } = await transaction.execute(sql`
          UPDATE stellar_streams SET cursor = ${page.cursor}
          WHERE generation = ${generation} AND sac = ${sac} AND treasury = ${treasury}
            AND start_ledger = ${startLedger} AND cursor IS NOT DISTINCT FROM ${expected}::text
          RETURNING generation
        `);
        if (rows.length === 0) return false;

        for (const payment of page.payments) {
          await transaction.execute(sql`
            WITH inserted AS (
              INSERT INTO stellar_payments
                (generation, event_id, muxed_id, ledger, transaction_hash, payer, amount, ledger_closed_at)
              SELECT ${generation}, ${payment.eventId}, ${payment.muxedId.toString()}::numeric,
                ${payment.ledger}, ${payment.transactionHash}, ${payment.payer},
                ${payment.amount.toString()}::numeric, ${payment.ledgerClosedAt}::timestamptz
              WHERE EXISTS (
                SELECT 1 FROM points_of_sale
                WHERE generation = ${generation} AND muxed_id = ${payment.muxedId.toString()}::numeric
              )
              ON CONFLICT (generation, event_id) DO NOTHING
              RETURNING id
            )
            INSERT INTO receipt_outbox (payment_id) SELECT id FROM inserted
          `);
        }
        return true;
      });
    },
  };
}
