import { z } from "zod";

export const postgresUrl = z.url({ protocol: /^postgres(?:ql)?$/ });
export const username = z.string().trim().min(3).max(64).regex(/^[a-z0-9._-]+$/);
export const password = z.string().min(12).max(128);

function decimalId(max: bigint) {
  return z.string().max(max.toString().length).regex(/^(0|[1-9]\d*)$/)
    .refine((value) => /^\d+$/.test(value) && BigInt(value) <= max);
}

export const paymentId = decimalId(9223372036854775807n).refine((value) => value !== "0");
export const muxedId = decimalId(18446744073709551615n);
export const newUser = z.discriminatedUnion("role", [
  z.object({ role: z.literal("admin"), username, password, generation: z.string().trim().min(1).max(80) }),
  z.object({ role: z.literal("operator"), username, password, generation: z.string().trim().min(1).max(80), muxedId }),
]);
