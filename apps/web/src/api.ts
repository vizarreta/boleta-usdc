export interface Session {
  accessToken: string;
  expiresIn: number;
  role: "admin" | "operator";
}

export interface Point {
  muxedId: string;
  name: string;
  treasury: string;
}

export interface Payment {
  id: string;
  muxedId: string;
  amount: string;
  transactionHash: string;
  ledgerClosedAt: string;
  receipt: { kind: "mock"; reference: string; issuedAt: string } | null;
}

export interface PaymentsPage {
  items: Payment[];
  nextCursor: string | null;
}

export class RequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const api = (import.meta.env.VITE_API_URL || "http://127.0.0.1:3000").replace(/\/$/, "");

export async function request<T>(path: string, options: { token?: string; body?: object; signal?: AbortSignal } = {}): Promise<T> {
  const headers = new Headers();
  if (options.token) headers.set("Authorization", `Bearer ${options.token}`);
  if (options.body) headers.set("Content-Type", "application/json");
  const response = await fetch(api + path, {
    method: options.body ? "POST" : "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new RequestError(response.status, data?.error ?? "No se pudo completar la solicitud.");
  return data as T;
}
