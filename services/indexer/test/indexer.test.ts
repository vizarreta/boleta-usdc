import assert from "node:assert/strict";
import test from "node:test";
import { indexPage } from "../src/reconcile.ts";
import type { Payment, PaymentPage, ReconciliationStore } from "../src/reconcile.ts";

const payment: Payment = {
  eventId: "event-1",
  amount: (1n << 100n) + 1n,
  muxedId: (1n << 64n) - 1n,
  ledger: 400,
  transactionHash: "b".repeat(64),
  payer: "payer",
  ledgerClosedAt: "2026-12-07T00:00:00Z",
};

test("persists a page and its cursor together, preserving large integers", async () => {
  const page: PaymentPage = { cursor: "next", payments: [payment] };
  const advanced = await indexPage({ read: async (cursor) => {
    assert.equal(cursor, "previous");
    return page;
  } }, {
    checkpoint: async () => "previous",
    commit: async (expected, submitted) => {
      assert.equal(expected, "previous");
      assert.deepEqual(submitted, page);
      return true;
    },
  });
  assert.equal(advanced, true);
});

test("persists the RPC cursor after a sparse page", async () => {
  assert.equal(await indexPage({ read: async () => ({ cursor: "next", payments: [] }) }, {
    checkpoint: async () => null,
    commit: async (expected, page) => expected === null && page.cursor === "next",
  }), true);
});

test("stops without committing on RPC errors and rejects stuck payment pages", async () => {
  const store: ReconciliationStore = {
    checkpoint: async () => "previous",
    commit: async () => { throw new Error("unexpected write"); },
  };
  await assert.rejects(indexPage({ read: async () => { throw new Error("retention gap"); } }, store), /retention gap/);
  await assert.rejects(indexPage({ read: async () => ({ cursor: "previous", payments: [payment] }) }, store), /sin avanzar/);
  assert.equal(await indexPage({ read: async () => ({ cursor: "previous", payments: [] }) }, store), false);
});

test("tolerates a checkpoint already advanced by another process", async () => {
  assert.equal(await indexPage({ read: async () => ({ cursor: "next", payments: [payment] }) }, {
    checkpoint: async () => "previous",
    commit: async () => false,
  }), false);
});
