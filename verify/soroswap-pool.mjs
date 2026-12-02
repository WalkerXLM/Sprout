import {
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  Address,
  scValToNative,
} from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";

const server = new Server("https://soroban-testnet.stellar.org");
const SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const FACTORY = "CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY";
const ROUTER = "CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD";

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
    return { ok: false, err: (r.error || JSON.stringify(r)).slice(0, 500) };
  }
  return { ok: true, value: scValToNative(r.result.retval) };
}

const a = Address.fromString(XLM).toScVal();
const b = Address.fromString(USDC).toScVal();

console.log("factory.get_pair(XLM,USDC):", JSON.stringify(await sim(FACTORY, "get_pair", [a, b])));
console.log("factory.get_pair(USDC,XLM):", JSON.stringify(await sim(FACTORY, "get_pair", [b, a])));
console.log("factory.all_pairs_length:", JSON.stringify(await sim(FACTORY, "all_pairs_length")));
console.log("router.get_factory:", JSON.stringify(await sim(ROUTER, "get_factory")));
console.log("router.get_aggregator:", JSON.stringify(await sim(ROUTER, "get_aggregator")));
