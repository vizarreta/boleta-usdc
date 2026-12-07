import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { verifyPassword } from "./auth.ts";
import type { ApiStore } from "./postgres.ts";
import { muxedId, paymentId, username } from "./validation.ts";

const issuer = "boleta-usdc-api";
const audience = "boleta-usdc-web";
const expiresIn = 900;
const claims = z.object({
  sub: paymentId,
  iss: z.literal(issuer),
  aud: z.literal(audience),
  exp: z.number().int(),
});
const credentials = z.object({ username, password: z.string().min(1).max(128) });
const pointData = z.object({ muxedId, name: z.string().trim().min(1).max(100) });

export async function buildApp(store: ApiStore, secret: Buffer, origins: string[]) {
  const app = Fastify({ bodyLimit: 16_384, logger: { redact: ["req.headers.authorization"] } });
  await app.register(cors, {
    origin: origins,
    methods: ["GET", "POST"],
    allowedHeaders: ["Authorization", "Content-Type"],
  });
  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
  await app.register(jwt, { secret, sign: { algorithm: "HS256" }, verify: { algorithms: ["HS256"] } });

  app.addHook("onSend", async (request, reply, payload) => {
    if (request.routeOptions.url !== "/health") reply.header("Cache-Control", "no-store");
    return payload;
  });

  async function authenticate(request: FastifyRequest) {
    try {
      const decoded = claims.safeParse(await request.jwtVerify());
      if (!decoded.success || decoded.data.exp <= Math.floor(Date.now() / 1000)) return undefined;
      return decoded.data.sub;
    } catch {
      return undefined;
    }
  }

  async function principal(request: FastifyRequest) {
    const id = await authenticate(request);
    return id ? store.findPrincipal(id) : undefined;
  }

  app.get("/health", async () => ({ status: "ok" }));

  app.post("/auth/login", { config: { rateLimit: { max: 8, timeWindow: "1 minute" } } }, async (request, reply) => {
    const body = credentials.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: "Credenciales inválidas" });

    const user = await store.findLogin(body.data.username);
    const matches = await verifyPassword(body.data.password, user?.passwordHash);
    if (!matches || !user) return reply.code(401).send({ error: "Credenciales inválidas" });

    const accessToken = app.jwt.sign({
      sub: user.id,
      iss: issuer,
      aud: audience,
      exp: Math.floor(Date.now() / 1000) + expiresIn,
    });
    reply.header("Cache-Control", "no-store");
    return { accessToken, tokenType: "Bearer", expiresIn, role: user.role };
  });

  app.get("/payments", async (request, reply) => {
    const user = await principal(request);
    if (!user) return reply.code(401).send({ error: "Autenticación requerida" });
    const query = z.object({ before: paymentId.optional() }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "Cursor inválido" });

    const results = await store.payments(user, undefined, query.data.before);
    const items = results.slice(0, 50);
    return { items, nextCursor: results.length > 50 ? items[items.length - 1].id : null };
  });

  app.get("/payments/:id", async (request, reply) => {
    const user = await principal(request);
    if (!user) return reply.code(401).send({ error: "Autenticación requerida" });
    const params = z.object({ id: paymentId }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Identificador inválido" });
    const [payment] = await store.payments(user, params.data.id);
    if (!payment) return reply.code(404).send({ error: "Pago no encontrado" });
    return payment;
  });

  app.get("/points-of-sale", async (request, reply) => {
    const user = await principal(request);
    if (!user) return reply.code(401).send({ error: "Autenticación requerida" });
    return { items: await store.points(user) };
  });

  app.post("/points-of-sale", async (request, reply) => {
    const user = await principal(request);
    if (!user) return reply.code(401).send({ error: "Autenticación requerida" });
    if (user.role !== "admin") return reply.code(403).send({ error: "Se requiere el rol admin" });

    const body = pointData.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: "Punto de venta inválido" });
    if (!(await store.createPoint(user.generation, body.data))) {
      return reply.code(409).send({ error: "El punto de venta ya existe" });
    }
    return reply.code(201).send(body.data);
  });

  app.setErrorHandler((error, request, reply) => {
    const status = typeof error.statusCode === "number" ? error.statusCode : 500;
    if (status >= 500) {
      request.log.error({ code: error.code }, "Error interno de la API");
      return reply.code(500).send({ error: "Error interno" });
    }
    return reply.code(status).send({ error: status === 429 ? "Demasiadas solicitudes" : "Solicitud inválida" });
  });

  return app;
}
