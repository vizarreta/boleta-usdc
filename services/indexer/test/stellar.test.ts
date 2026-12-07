import assert from "node:assert/strict";
import test from "node:test";
import { Address, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { decodePayment, usdcSac } from "../src/stellar.ts";

test("decodes the CAP-84 event map and preserves the large muxed ID and amount", () => {
  const treasury = StrKey.encodeContract(Buffer.alloc(32, 3));
  const payer = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 4));
  const muxedId = (1n << 64n) - 1n;
  const amount = (1n << 90n) + 1n;
  const key = (name: string) => nativeToScVal(name, { type: "symbol" });
  const value = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({ key: key("amount"), val: nativeToScVal(amount, { type: "i128" }) }),
    new xdr.ScMapEntry({ key: key("to_muxed_id"), val: nativeToScVal(muxedId, { type: "u64" }) }),
  ]);
  const event = {
    type: "contract", contractId: usdcSac, id: "event-1", ledger: 1,
    ledgerClosedAt: "2026-01-01T00:00:00Z", txHash: "a".repeat(64),
    topic: [key("transfer"), Address.fromString(payer).toScVal(), Address.fromString(treasury).toScVal()]
      .map((field) => field.toXDR("base64")),
    value: value.toXDR("base64"),
  };
  const payment = decodePayment(event, treasury);
  assert.equal(payment?.muxedId, muxedId);
  assert.equal(payment?.amount, amount);
  assert.equal(payment?.payer, payer);
  assert.equal(decodePayment({ ...event, contractId: treasury }, treasury), null);
  assert.equal(decodePayment({ ...event, inSuccessfulContractCall: false }, treasury), null);
  assert.equal(decodePayment(event, StrKey.encodeContract(Buffer.alloc(32, 5))), null);
});
