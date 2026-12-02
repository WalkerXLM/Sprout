import {
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";

const server = new Server("https://soroban-testnet.stellar.org");
const SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const CEX = "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63";

function other(symbol) {
  return xdr.ScVal.scvVec([
    xdr.ScVal.scvSymbol("Other"),
    nativeToScVal(symbol, { type: "symbol" }),
  ]);
}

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

const symbols = ["XLM", "USDC", "BTC", "ETH", "EURC"];
const prices = {};
for (const s of symbols) {
  prices[s] = await sim(CEX, "lastprice", [other(s)]).catch((e) => ({ ok: false, err: String(e) }));
}
console.log("CEX lastprice:", JSON.stringify(prices, (k,v)=> typeof v === "bigint" ? v.toString() : v, 2));

// DEX oracle: read each asset's symbol/name to identify feeds
const DEX = "CAVLP5DH2GJPZMVO7IJY4CVOD5MWEFTJFVPD2YY2FQXOQHRGHK4D6HLP";
const assets = await sim(DEX, "assets");
const list = [];
for (const a of (assets.value || [])) {
  const addr = a[1];
  const sym = await sim(addr, "symbol").catch((e) => ({ ok: false, err: String(e) }));
  const dec = await sim(addr, "decimals").catch((e) => ({ ok: false, err: String(e) }));
  const lp = await sim(DEX, "lastprice", [
    xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Stellar"), new (await import("@stellar/stellar-sdk")).Address(addr).toScVal()]),
  ]).catch((e) => ({ ok: false, err: String(e) }));
  list.push({ addr, symbol: sym.value, decimals: dec.value, price: lp.value });
}
console.log("DEX assets:", JSON.stringify(list, (k,v)=> typeof v === "bigint" ? v.toString() : v, 2));

