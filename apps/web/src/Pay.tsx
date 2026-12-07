import { useMutation } from "@tanstack/react-query";
import { StrKey } from "@stellar/stellar-sdk";
import { useState } from "react";
import { parseUsdc } from "./payment.ts";

export function Pay({ destination, name }: { destination: string; name: string }) {
  const [address, setAddress] = useState("");
  const [amount, setAmount] = useState("");
  const storageKey = `boleta-usdc:testnet-payment:${destination}`;
  const [hash, setHash] = useState(() => {
    const saved = sessionStorage.getItem(storageKey);
    return saved && /^[a-f0-9]{64}$/.test(saved) ? saved : "";
  });

  function rememberPayment(transactionHash: string) {
    sessionStorage.setItem(storageKey, transactionHash);
    setHash(transactionHash);
  }

  function newPayment() {
    sessionStorage.removeItem(storageKey);
    setHash("");
    setAmount("");
    setStatus("pendiente");
    payment.reset();
    check.reset();
  }
  const [status, setStatus] = useState<"confirmado" | "pendiente" | "fallido">("pendiente");
  const wallet = useMutation({
    mutationFn: async () => (await import("./wallet.ts")).connectWallet(),
    onSuccess: setAddress,
  });
  const payment = useMutation({
    mutationFn: async () => {
      const units = parseUsdc(amount.trim());
      return (await import("./wallet.ts")).submitPayment(address, destination, units, rememberPayment);
    },
  });
  const check = useMutation({
    mutationFn: async () => (await import("./wallet.ts")).checkPayment(hash),
    onSuccess: setStatus,
  });

  return <section className="card mx-auto max-w-xl">
    <h1>Pagar en USDC</h1>
    <p className="muted">Stellar Testnet · Fondos de prueba</p>
    {!StrKey.isValidMuxedContract(destination) ? <p role="alert">El enlace de cobro no es válido.</p> :
      <form className="grid gap-4" onSubmit={(event) => {
        event.preventDefault();
        if (address && !hash && !payment.isPending) payment.mutate();
      }}>
        <dl>
          <dt>Punto de venta indicado en el enlace</dt><dd>{name || "Sin nombre"}</dd>
          <dt>Dirección de cobro</dt><dd className="mono">{destination}</dd>
        </dl>
        <p className="muted">Comprueba la dirección W con el comercio antes de firmar.</p>
        {address ? <p className="mono">Billetera: {address}</p> :
          <button type="button" disabled={wallet.isPending} onClick={() => wallet.mutate()}>
            {wallet.isPending ? "Conectando…" : "Conectar billetera"}
          </button>}
        <label>Monto en USDC
          <input type="text" inputMode="decimal" required placeholder="0.00" maxLength={40} value={amount}
            disabled={payment.isPending || Boolean(hash)} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <button disabled={!address || Boolean(hash) || payment.isPending}>
          {payment.isPending ? "Procesando…" : "Firmar y enviar"}
        </button>
        {(wallet.error || payment.error) && <p role="alert">{(wallet.error || payment.error)?.message}</p>}
      </form>}
    {hash && <div className="mt-5 grid gap-3">
      <p role="status">Estado en Stellar: {status}</p>
      <p className="mono">{hash}</p>
      <a href={`https://stellar.expert/explorer/testnet/tx/${hash}`} target="_blank" rel="noreferrer">Abrir en explorador</a>
      <button disabled={check.isPending || payment.isPending || status !== "pendiente"} onClick={() => check.mutate()}>
        {check.isPending ? "Consultando…" : "Verificar en Stellar"}
      </button>
      {check.error && <p role="alert">{check.error.message}</p>}
      {status !== "pendiente" && <button type="button" className="secondary" onClick={newPayment}>Preparar otro pago</button>}
    </div>}
  </section>;
}
