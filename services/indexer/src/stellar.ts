import { Address, Asset, Networks, StrKey, xdr } from "@stellar/stellar-sdk";
import { z } from "zod";
import type { EventSource, Payment, PaymentPage } from "./reconcile.ts";

export const usdcSac = new Asset(
  "USDC",
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
).contractId(Networks.TESTNET);

const ledger = z.number().int().min(1).max(4294967295);
const eventSchema = z.object({
  type: z.string(),
  contractId: z.string().optional(),
  id: z.string().min(1),
  ledger,
  ledgerClosedAt: z.iso.datetime({ offset: true }),
  txHash: z.string().regex(/^[0-9a-f]{64}$/i),
  topic: z.array(z.string()),
  value: z.string(),
  inSuccessfulContractCall: z.boolean().optional(),
});
type RpcEvent = z.infer<typeof eventSchema>;

const eventsPage = z.object({
  oldestLedger: ledger,
  cursor: z.string().min(1),
  events: z.array(eventSchema),
});

export function decodePayment(event: RpcEvent, treasury: string): Payment | null {
  if (event.type !== "contract" || event.contractId !== usdcSac || event.inSuccessfulContractCall === false) {
    return null;
  }

  const [action, payer, target] = event.topic.map((topic) => xdr.ScVal.fromXDR(topic, "base64"));
  if (event.topic.length < 3 || event.topic.length > 4 || action?.switch().name !== "scvSymbol" ||
      action.sym().toString() !== "transfer" || payer?.switch().name !== "scvAddress" ||
      target?.switch().name !== "scvAddress" || Address.fromScVal(target).toString() !== treasury) {
    return null;
  }

  const value = xdr.ScVal.fromXDR(event.value, "base64");
  if (value.switch().name !== "scvMap") return null;
  const fields = value.map() ?? [];
  const get = (name: string) => fields.find((entry) => entry.key().switch().name === "scvSymbol" &&
    entry.key().sym().toString() === name)?.val();
  const muxed = get("to_muxed_id");
  if (!muxed) return null;

  const amount = get("amount");
  if (muxed.switch().name !== "scvU64" || amount?.switch().name !== "scvI128") {
    throw new Error(`Tipos XDR inesperados para el evento de pago ${event.id}`);
  }

  const parts = amount.i128();
  const units = (BigInt(parts.hi().toString()) << 64n) + BigInt(parts.lo().toString());
  if (units <= 0n) return null;

  return {
    eventId: event.id,
    muxedId: BigInt(muxed.u64().toString()),
    amount: units,
    payer: Address.fromScVal(payer).toString(),
    ledger: event.ledger,
    transactionHash: event.txHash,
    ledgerClosedAt: event.ledgerClosedAt,
  };
}

export function stellarTestnet(endpoint: string, treasury: string, startLedger: number): EventSource {
  if (!StrKey.isValidContract(treasury)) throw new Error("TREASURY_CONTRACT debe ser una dirección C válida");

  async function rpc(method: string, params: object = {}): Promise<unknown> {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) throw new Error(`Stellar RPC HTTP ${response.status}`);
    const body = z.object({
      result: z.unknown().optional(),
      error: z.object({ code: z.number(), message: z.string() }).optional(),
    }).parse(await response.json());
    if (body.error) throw new Error(`Stellar RPC ${method}: ${body.error.code} ${body.error.message}`);
    return body.result;
  }

  return {
    async read(cursor): Promise<PaymentPage> {
      const network = z.object({ passphrase: z.literal(Networks.TESTNET) }).parse(await rpc("getNetwork"));
      if (network.passphrase !== Networks.TESTNET) throw new Error("Se requiere Stellar Testnet");

      const health = z.object({ oldestLedger: ledger, latestLedger: ledger }).parse(await rpc("getHealth"));
      if (cursor === null && (startLedger < health.oldestLedger || startLedger > health.latestLedger)) {
        throw new Error(`El ledger inicial ${startLedger} queda fuera del rango ${health.oldestLedger}–${health.latestLedger}`);
      }

      const page = eventsPage.parse(await rpc("getEvents", {
        ...(cursor === null ? { startLedger } : {}),
        filters: [{ type: "contract", contractIds: [usdcSac] }],
        pagination: { limit: 100, ...(cursor === null ? {} : { cursor }) },
      }));

      return {
        cursor: page.cursor,
        payments: page.events.flatMap((event) => {
          const payment = decodePayment(event, treasury);
          return payment === null ? [] : [payment];
        }),
      };
    },
  };
}
