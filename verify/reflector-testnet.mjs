import {
  Address,
  Asset,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";

const RPC = "https://soroban-testnet.stellar.org";
const server = new Server(RPC);

const REFLECTOR = {
  dex: "CAVLP5DH2GJPZMVO7IJY4CVOD5MWEFTJFVPD2YY2FQXOQHRGHK4D6HLP",
  cex: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
  fiat: "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W",
};

const ASSETS = {
  XLM: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  USDC: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
};

const keypairSession = Address.fromString(
  "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
);

// SEP-40 Asset enum: Stellar(Address) | Other(Symbol)
function assetScVal(kind, value) {
  if (kind === "Stellar") {
    return xdr.ScVal.scvVec([
      xdr.ScVal.scvSymbol("Stellar"),
      Address.fromString(value).toScVal(),
    ]);
  }
  return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), nativeToScVal(value, { type: "symbol" })]);
}

async function call(method, args, contractId) {
  const contract = new Contract(contractId);
  let account;
  try {
    account = await server.getAccount(keypairSession.toString());
  } catch {
    account = null;
  }
  // simulation only needs a valid source; use a random funded-like address
  const source = account ?? new (await import("@stellar/stellar-sdk")).Account(
    keypairSession.toString(),
    "0",
  );
  const tx = new TransactionBuilder(source, {
    fee: "1000000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (!sim.result || !sim.result.retval) {
    return { ok: false, error: JSON.stringify(sim).slice(0, 400) };
  }
  return { ok: true, value: scValToNative(sim.result.retval) };
}

const out = [];
for (const [name, id] of Object.entries(ASSETS)) {
  for (const [oracleName, oracleId] of Object.entries(REFLECTOR)) {
    const args = [assetScVal("Stellar", id)];
    const decimals = await call("decimals", [], oracleId).catch((e) => ({ ok: false, error: String(e) }));
    const price = await call("lastprice", args, oracleId).catch((e) => ({ ok: false, error: String(e) }));
    out.push({ asset: name, oracle: oracleName, contract: oracleId, decimals, price });
  }
}

console.log(JSON.stringify(out, null, 2));
