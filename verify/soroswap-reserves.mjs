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
const PAIR = "CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS";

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
  if (!r.result?.retval) return { ok: false, err: (r.error || JSON.stringify(r)).slice(0, 400) };
  return { ok: true, value: scValToNative(r.result.retval) };
}

const big = (v) => (typeof v === "bigint" ? v.toString() : v);
console.log("token_0:", JSON.stringify(await sim(PAIR, "token_0")));
console.log("token_1:", JSON.stringify(await sim(PAIR, "token_1")));
console.log("get_reserves:", JSON.stringify(await sim(PAIR, "get_reserves"), (k, v) => big(v)));
console.log("fee:", JSON.stringify(await sim(PAIR, "get_fee")));
console.log("total_supply:", JSON.stringify(await sim(PAIR, "total_supply"), (k, v) => big(v)));
