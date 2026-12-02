import {
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  scValToNative,
  xdr,
  Account,
  nativeToScVal,
} from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";

const server = new Server("https://soroban-testnet.stellar.org");

const ORACLES = {
  dex: "CAVLP5DH2GJPZMVO7IJY4CVOD5MWEFTJFVPD2YY2FQXOQHRGHK4D6HLP",
  cex: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
};

const SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

async function sim(contractId, method, args = []) {
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(new Account(SOURCE, "0"), {
    fee: "1000000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();
  const r = await server.simulateTransaction(tx);
  if (!r.result?.retval) {
    return { ok: false, err: JSON.stringify(r).slice(0, 300) };
  }
  return { ok: true, value: scValToNative(r.result.retval) };
}

for (const [name, id] of Object.entries(ORACLES)) {
  console.log(`\n=== ${name} ${id} ===`);
  const assets = await sim(id, "assets").catch((e) => ({ ok: false, err: String(e) }));
  console.log("assets:", JSON.stringify(assets).slice(0, 2000));
  const base = await sim(id, "base").catch((e) => ({ ok: false, err: String(e) }));
  console.log("base:", JSON.stringify(base));
  const admin = await sim(id, "admin").catch((e) => ({ ok: false, err: String(e) }));
  console.log("admin:", JSON.stringify(admin));
}
