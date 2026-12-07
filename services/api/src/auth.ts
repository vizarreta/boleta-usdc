import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}

const dummyHash = `scrypt:${"0".repeat(32)}:${"0".repeat(128)}`;

export async function verifyPassword(password: string, stored?: string): Promise<boolean> {
  const parts = /^scrypt:([0-9a-f]{32}):([0-9a-f]{128})$/.exec(stored ?? dummyHash);
  if (!parts) return false;
  const derived = await derive(password, Buffer.from(parts[1], "hex"));
  const matches = timingSafeEqual(derived, Buffer.from(parts[2], "hex"));
  return stored !== undefined && matches;
}

export type Principal = {
  id: string;
  role: "admin" | "operator";
  generation: string;
  muxedId: string | null;
};

export function paymentScope(user: Principal) {
  if (user.role === "operator" && user.muxedId === null) {
    throw new Error("El operador necesita un punto de venta asignado");
  }
  return { generation: user.generation, muxedId: user.role === "admin" ? null : user.muxedId };
}
