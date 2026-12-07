import assert from "node:assert/strict";
import test from "node:test";
import { formatUsdc, parseUsdc, payUrl } from "../src/payment.ts";

test("USDC conversion remains exact over the safe integer limit", () => {
  assert.equal(parseUsdc("9007199254740993,0000001"), 90071992547409930000001n);
  assert.equal(formatUsdc("90071992547409930000001"), "9007199254740993.0000001");
  assert.equal(formatUsdc("7000000"), "0.70");
});

test("rejects invalid, zero, negative and overflowing amounts", () => {
  for (const text of ["0", "-1", "1e5", "0.00000001", "1,1.2", "17014118346046923173168730371589"]) {
    assert.throws(() => parseUsdc(text));
  }
});

test("a QR link preserves independent destination and label fields", () => {
  const url = new URL(payUrl("Wexample", "Caja & turno #1", "https://example.com/app?obsolete=yes#top"));
  assert.equal(url.pathname, "/app");
  assert.equal(url.searchParams.get("pay"), "Wexample");
  assert.equal(url.searchParams.get("name"), "Caja & turno #1");
  assert.equal(url.searchParams.has("obsolete"), false);
  assert.equal(url.hash, "");
});
