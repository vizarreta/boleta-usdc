import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, paymentScope, verifyPassword } from "../src/auth.ts";
import { mockIssuer } from "../../worker/src/issuer.ts";

test("passwords are salted and invalid credentials are rejected", async () => {
  const first = await hashPassword("test-password-only");
  const second = await hashPassword("test-password-only");
  assert.notEqual(first, second);
  assert.equal(await verifyPassword("test-password-only", first), true);
  assert.equal(await verifyPassword("incorrect", first), false);
  assert.equal(await verifyPassword("test-password-only"), false);
});

test("operators require an assigned point in their own generation", () => {
  const operator = { id: "1", role: "operator", generation: "run-1", muxedId: "17" } as const;
  assert.deepEqual(paymentScope(operator), { generation: "run-1", muxedId: "17" });
  assert.throws(() => paymentScope({ ...operator, muxedId: null }), /asignado/);
  assert.deepEqual(paymentScope({ ...operator, role: "admin" }), { generation: "run-1", muxedId: null });
});

test("the mock receipt identifier is stable across retries and preserves the payment ID", async () => {
  const first = await mockIssuer.issue("9223372036854775807");
  assert.equal(first.reference, "MOCK-9223372036854775807");
  assert.deepEqual(await mockIssuer.issue("9223372036854775807"), first);
});
