import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { encodeMuxedContractAddress } from "@stellar/stellar-sdk";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { RequestError, request } from "./api.ts";
import type { Point, Session, PaymentsPage } from "./api.ts";
import { formatUsdc, payUrl } from "./payment.ts";

function PointQr({ point }: { point: Point }) {
  const destination = encodeMuxedContractAddress(point.treasury, BigInt(point.muxedId));
  const link = payUrl(destination, point.name, location.href);
  const qr = useQuery({ queryKey: ["qr", link], queryFn: () => QRCode.toDataURL(link, { width: 240, margin: 3 }) });
  return <div className="grid gap-3">
    {qr.data && <img src={qr.data} alt={`QR de cobro de ${point.name}`} width="240" height="240" />}
    {qr.error && <p role="alert">El QR no está disponible. Puedes abrir el enlace de cobro.</p>}
    <p className="mono">{destination}</p>
    <a href={link} target="_blank" rel="noreferrer">Abrir enlace de cobro</a>
  </div>;
}

export function Dashboard({ session, onExit }: { session: Session; onExit: () => void }) {
  const client = useQueryClient();
  const [selected, setSelected] = useState("");
  const points = useQuery({
    queryKey: ["points"],
    queryFn: ({ signal }) => request<{ items: Point[] }>("/points-of-sale", { token: session.accessToken, signal }),
  });
  const payments = useInfiniteQuery({
    queryKey: ["payments"],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => request<PaymentsPage>(
      pageParam === null ? "/payments" : `/payments?before=${encodeURIComponent(pageParam)}`,
      { token: session.accessToken, signal },
    ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    refetchInterval: 15_000,
  });
  const createPoint = useMutation({
    mutationFn: (body: { muxedId: string; name: string }) => request("/points-of-sale", { token: session.accessToken, body }),
    onSuccess: (_, point) => {
      setSelected(point.muxedId);
      void client.invalidateQueries({ queryKey: ["points"] });
    },
  });
  const expired = [points.error, payments.error, createPoint.error].some(
    (error) => error instanceof RequestError && error.status === 401,
  );
  useEffect(() => { if (expired) onExit(); }, [expired, onExit]);
  const names = new Map(points.data?.items.map((point) => [point.muxedId, point.name]));
  const active = points.data?.items.find((point) => point.muxedId === selected) ?? points.data?.items[0];
  const rows = payments.data?.pages.flatMap((page) => page.items) ?? [];

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
      <h1>Conciliación de pagos</h1>
      <button className="secondary" onClick={onExit}>Cerrar sesión</button>
    </div>
    <div className="dashboard">
      <section className="card">
        <h2>Puntos de venta</h2>
        {points.isPending && <p role="status">Cargando puntos…</p>}
        {points.error && <p role="alert">{points.error.message}</p>}
        {active && <>
          <label>Punto de cobro
            <select value={active.muxedId} onChange={(event) => setSelected(event.target.value)}>
              {points.data?.items.map((point) => <option key={point.muxedId} value={point.muxedId}>{point.name}</option>)}
            </select>
          </label>
          <PointQr point={active} />
        </>}
        {points.isSuccess && !active && <p className="muted">Todavía no hay puntos de venta.</p>}
        {session.role === "admin" && <form className="grid gap-3 mt-5" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const values = new FormData(form);
          createPoint.mutate({ name: String(values.get("name")), muxedId: String(values.get("id")) }, {
            onSuccess: () => form.reset(),
          });
        }}>
          <label>Nombre<input name="name" required maxLength={100} /></label>
          <label>ID muxed<input name="id" required inputMode="numeric" pattern="0|[1-9][0-9]{0,19}" /></label>
          <button disabled={createPoint.isPending}>Registrar punto de venta</button>
          {createPoint.error && <p role="alert">{createPoint.error.message}</p>}
        </form>}
      </section>

      <section className="card min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2>Pagos recibidos</h2>
          <button className="secondary" disabled={payments.isFetching} onClick={() => void payments.refetch()}>Actualizar</button>
        </div>
        {payments.isPending && <p role="status">Cargando pagos…</p>}
        {payments.error && <p role="alert">{payments.error.message}</p>}
        {payments.isSuccess && rows.length === 0 && <p className="muted">Aún no hay pagos conciliados.</p>}
        {rows.length > 0 && <div className="overflow-x-auto"><table>
          <caption className="sr-only">Pagos conciliados en Stellar Testnet</caption>
          <thead><tr><th>Punto</th><th>USDC</th><th>Fecha</th><th>Comprobante de prueba</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}>
            <td>{names.get(row.muxedId) ?? row.muxedId}</td>
            <td className="tabular-nums">{formatUsdc(row.amount)}</td>
            <td><a href={`https://stellar.expert/explorer/testnet/tx/${row.transactionHash}`} target="_blank" rel="noreferrer">
              {new Date(row.ledgerClosedAt).toLocaleString("es-PE", { timeZone: "America/Lima" })}
            </a></td>
            <td>{row.receipt?.reference ?? "Pendiente"}</td>
          </tr>)}</tbody>
        </table></div>}
        {payments.hasNextPage && <button className="secondary mt-4" disabled={payments.isFetching}
          onClick={() => void payments.fetchNextPage()}>Cargar más</button>}
      </section>
    </div>
  </>;
}
