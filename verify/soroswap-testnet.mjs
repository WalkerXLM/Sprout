import {
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  scValToNative,
} from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";

const server = new Server("https://soroban-testnet.stellar.org");
const SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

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
  if (!r.result?.retval) return { ok: false, err: JSON.stringify(r).slice(0, 300) };
  return { ok: true, value: scValToNative(r.result.retval) };
}

for (const [name, id] of Object.entries({ XLM, USDC })) {
  console.log(name, "symbol:", JSON.stringify(await sim(id, "symbol")));
  console.log(name, "decimals:", JSON.stringify(await sim(id, "decimals")));
  console.log(name, "name:", JSON.stringify(await sim(id, "name")));
}

const base = "https://api.soroswap.finance";
const headers = { "Content-Type": "application/json" };
const body = {
  assetIn: USDC,
  assetOut: XLM,
  amount: "500000000",
  tradeType: "EXACT_IN",
  protocols: ["soroswap"],
  slippageBps: 100,
};

for (const auth of [false, true]) {
  const h = auth ? { ...headers, Authorization: "Bearer " } : headers;
  const res = await fetch(`${base}/quote?network=testnet`, {
    method: "POST",
    headers: h,
    body: JSON.stringify(body),
  });
  const text = await res.text();
  console.log(`quote auth=${auth} status=${res.status}`, text.slice(0, 1500));
}
