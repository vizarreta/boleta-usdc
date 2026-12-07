import { Address, Asset, BASE_FEE, Contract, Networks, StrKey, Transaction, TransactionBuilder, nativeToScVal, rpc } from "@stellar/stellar-sdk";
import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";

const endpoint = import.meta.env.VITE_STELLAR_RPC_URL || "https://soroban-testnet.stellar.org";
const server = new rpc.Server(endpoint);
const usdc = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
let initialized = false;

export async function connectWallet(): Promise<string> {
  if (!initialized) {
    StellarWalletsKit.init({ modules: defaultModules() });
    StellarWalletsKit.setNetwork(Networks.TESTNET);
    initialized = true;
  }
  const { address } = await StellarWalletsKit.authModal();
  if (!StrKey.isValidEd25519PublicKey(address)) throw new Error("Selecciona una cuenta Stellar G… de Testnet.");
  return address;
}

export async function submitPayment(address: string, destination: string, units: bigint, onSigned: (hash: string) => void) {
  if (!StrKey.isValidMuxedContract(destination)) throw new Error("La dirección de cobro W… no es válida.");
  if ((await server.getNetwork()).passphrase !== Networks.TESTNET) throw new Error("El RPC debe apuntar a Stellar Testnet.");
  const account = await server.getAccount(address);
  const operation = new Contract(usdc.contractId(Networks.TESTNET)).call(
    "transfer", Address.fromString(address).toScVal(), Address.fromString(destination).toScVal(),
    nativeToScVal(units, { type: "i128" }),
  );
  const transaction = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(operation).setTimeout(120).build();
  const ready = await server.prepareTransaction(transaction);
  const { signedTxXdr } = await StellarWalletsKit.signTransaction(ready.toXDR(), {
    address, networkPassphrase: Networks.TESTNET,
  });
  const signed = TransactionBuilder.fromXDR(signedTxXdr, Networks.TESTNET);
  if (!(signed instanceof Transaction) || !signed.hash().equals(ready.hash())) {
    throw new Error("La billetera devolvió una transacción diferente.");
  }
  const hash = signed.hash().toString("hex");
  onSigned(hash);
  const response = await server.sendTransaction(signed);
  if (response.status !== "PENDING" && response.status !== "DUPLICATE") {
    throw new Error(`El RPC devolvió ${response.status}. Consulta el hash antes de intentar otro pago.`);
  }
  return hash;
}

export async function checkPayment(hash: string): Promise<"confirmado" | "pendiente" | "fallido"> {
  const result = await server.getTransaction(hash);
  if (result.status === "SUCCESS") return "confirmado";
  if (result.status === "FAILED") return "fallido";
  return "pendiente";
}
