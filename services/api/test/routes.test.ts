import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/auth.ts";
import type { Principal } from "../src/auth.ts";
import type { ApiStore } from "../src/postgres.ts";

test("login issues a bearer token and operator routes enforce the current scope", async () => {
  let active = true;
  const operator: Principal = { id: "7", role: "operator", generation: "run-1", muxedId: "17" };
  const password = "test-password-only";
  const passwordHash = await hashPassword(password);
  const store: ApiStore = {
    findLogin: async (username) => username === "operator" ? { ...operator, passwordHash } : undefined,
    findPrincipal: async (id) => active && id === operator.id ? operator : undefined,
    payments: async (user, id) => {
      assert.deepEqual(user, operator);
      assert.equal(id, "999");
      return [];
    },
    points: async () => [],
    createPoint: async () => { throw new Error("operator cannot create points"); },
  };
  const app = await buildApp(store, Buffer.alloc(32, 7), ["http://localhost:5173"]);
  try {
    const unauthenticated = await app.inject({ method: "GET", url: "/payments/999" });
    assert.equal(unauthenticated.statusCode, 401);

    const login = await app.inject({
      method: "POST", url: "/auth/login", payload: { username: "operator", password },
    });
    assert.equal(login.statusCode, 200);
    const headers = { authorization: `Bearer ${login.json<{ accessToken: string }>().accessToken}` };
    const foreign = await app.inject({ method: "GET", url: "/payments/999", headers });
    assert.equal(foreign.statusCode, 404);
    const forbidden = await app.inject({ method: "POST", url: "/points-of-sale", headers });
    assert.equal(forbidden.statusCode, 403);
    active = false;
    const revoked = await app.inject({ method: "GET", url: "/payments/999", headers });
    assert.equal(revoked.statusCode, 401);
  } finally {
    await app.close();
  }
});
