const scale = 10_000_000n;
const maxI128 = (1n << 127n) - 1n;

export function parseUsdc(value: string): bigint {
  if (value.length > 40 || !/^\d+(?:[.,]\d{1,7})?$/.test(value)) {
    throw new Error("Ingresa un monto con hasta 7 decimales.");
  }
  const [integer, fraction = ""] = value.split(/[.,]/);
  const units = BigInt(integer) * scale + BigInt(fraction.padEnd(7, "0"));
  if (units <= 0n || units > maxI128) throw new Error("El monto está fuera del rango permitido.");
  return units;
}

export function formatUsdc(value: string): string {
  const units = BigInt(value);
  const fraction = (units % scale).toString().padStart(7, "0").replace(/0+$/, "").padEnd(2, "0");
  return `${units / scale}.${fraction}`;
}

export function payUrl(destination: string, name: string, base: string): string {
  const url = new URL(base);
  url.search = new URLSearchParams({ pay: destination, name }).toString();
  url.hash = "";
  return url.toString();
}
