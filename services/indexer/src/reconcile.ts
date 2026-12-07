export interface Payment {
  eventId: string;
  muxedId: bigint;
  amount: bigint;
  payer: string;
  ledger: number;
  transactionHash: string;
  ledgerClosedAt: string;
}

export interface PaymentPage {
  cursor: string;
  payments: Payment[];
}

export interface EventSource {
  read(cursor: string | null): Promise<PaymentPage>;
}

export interface ReconciliationStore {
  checkpoint(): Promise<string | null>;
  commit(expected: string | null, page: PaymentPage): Promise<boolean>;
}

export async function indexPage(source: EventSource, store: ReconciliationStore): Promise<boolean> {
  const checkpoint = await store.checkpoint();
  const page = await source.read(checkpoint);
  if (page.cursor === checkpoint) {
    if (page.payments.length > 0) throw new Error("El RPC devolvió pagos sin avanzar el cursor");
    return false;
  }

  return store.commit(checkpoint, page);
}
