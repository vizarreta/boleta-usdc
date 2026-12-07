import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { paymentScope } from "./auth.ts";
import type { Principal } from "./auth.ts";

type UserRow = Principal & { passwordHash: string };

type PaymentRow = {
  id: string;
  muxedId: string;
  amount: string;
  transactionHash: string;
  ledgerClosedAt: Date;
  receiptReference: string | null;
  receiptIssuedAt: Date | null;
};

export function apiStore(pool: Pool) {
  const db = drizzle(pool);
  const users = sql`
    SELECT id::text, role, generation, muxed_id::text AS "muxedId", password_hash AS "passwordHash"
    FROM api_users WHERE active
  `;

  async function payments(user: Principal, id?: string, before?: string) {
    const scope = paymentScope(user);
    const { rows } = await db.execute<PaymentRow>(sql`
      SELECT p.id::text, p.muxed_id::text AS "muxedId", p.amount::text,
        p.transaction_hash AS "transactionHash", p.ledger_closed_at AS "ledgerClosedAt",
        r.reference AS "receiptReference", r.issued_at AS "receiptIssuedAt"
      FROM stellar_payments p LEFT JOIN mock_receipts r ON r.payment_id = p.id
      WHERE p.generation = ${scope.generation}
        AND (${scope.muxedId}::numeric IS NULL OR p.muxed_id = ${scope.muxedId}::numeric)
        AND (${id ?? null}::bigint IS NULL OR p.id = ${id ?? null}::bigint)
        AND (${before ?? null}::bigint IS NULL OR p.id < ${before ?? null}::bigint)
      ORDER BY p.id DESC LIMIT ${id ? 1 : 51}
    `);
    return rows.map(({ receiptReference, receiptIssuedAt, ...payment }) => ({
      ...payment,
      receipt: receiptReference === null ? null : {
        kind: "mock" as const,
        reference: receiptReference,
        issuedAt: receiptIssuedAt,
      },
    }));
  }

  return {
    async findLogin(username: string) {
      const { rows } = await db.execute<UserRow>(sql`${users} AND username = ${username}`);
      return rows[0];
    },
    async findPrincipal(id: string): Promise<Principal | undefined> {
      const { rows } = await db.execute<Principal>(sql`
        SELECT id::text, role, generation, muxed_id::text AS "muxedId"
        FROM api_users WHERE active AND id = ${id}::bigint
      `);
      return rows[0];
    },
    payments,
    async points(user: Principal) {
      const scope = paymentScope(user);
      const { rows } = await db.execute<{ muxedId: string; name: string; treasury: string }>(sql`
        SELECT p.muxed_id::text AS "muxedId", p.name, s.treasury
        FROM points_of_sale p JOIN stellar_streams s USING (generation)
        WHERE p.generation = ${scope.generation}
          AND (${scope.muxedId}::numeric IS NULL OR p.muxed_id = ${scope.muxedId}::numeric)
        ORDER BY p.muxed_id
      `);
      return rows;
    },
    async createPoint(generation: string, point: { muxedId: string; name: string }) {
      const { rows } = await db.execute(sql`
        INSERT INTO points_of_sale (generation, muxed_id, name)
        VALUES (${generation}, ${point.muxedId}::numeric, ${point.name})
        ON CONFLICT (generation, muxed_id) DO NOTHING RETURNING muxed_id
      `);
      return rows.length === 1;
    },
  };
}
export type ApiStore = ReturnType<typeof apiStore>;
