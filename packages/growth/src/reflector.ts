import {
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { PRICE_DECIMALS } from "./state.js";
import { TESTNET, testnetServer } from "./testnet.js";

export interface OraclePrice {
  /** Price in USD with `PRICE_DECIMALS` decimals. */
  price: bigint;
  /** When the oracle recorded it, in Unix seconds. */
  timestamp: number;
}

export type ReflectorServer = Pick<Server, "simulateTransaction">;

export interface ReflectorOptions {
  server?: ReflectorServer;
  /** Contract id of a SEP-40 oracle keyed by symbol. */
  oracle?: string;
}

// Simulations need a source account, but not one that exists.
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

const symbolAsset = (symbol: string) =>
  xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(symbol)]);

async function read(
  method: string,
  args: xdr.ScVal[],
  { server = testnetServer(), oracle = TESTNET.oracle }: ReflectorOptions,
): Promise<unknown> {
  const transaction = new TransactionBuilder(new Account(NOBODY, "0"), {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(new Contract(oracle).call(method, ...args))
    .setTimeout(30)
    .build();
  const response = await server.simulateTransaction(transaction);
  if ("error" in response) throw new Error(`Oracle ${method} failed: ${response.error}`);
  if (!response.result) throw new Error(`Oracle ${method} returned no result`);
  return scValToNative(response.result.retval);
}

async function readPrice(
  method: string,
  args: xdr.ScVal[],
  options: ReflectorOptions,
): Promise<OraclePrice | null> {
  const [data, decimals] = await Promise.all([
    read(method, args, options) as Promise<{ price: bigint; timestamp: bigint } | null>,
    read("decimals", [], options) as Promise<number>,
  ]);
  if (!data) return null;
  return {
    price: (data.price * 10n ** BigInt(PRICE_DECIMALS)) / 10n ** BigInt(decimals),
    timestamp: Number(data.timestamp),
  };
}

/** Latest price of a symbol such as "XLM", or null if the oracle does not have one. */
export function getPrice(
  symbol: string,
  options: ReflectorOptions = {},
): Promise<OraclePrice | null> {
  return readPrice("lastprice", [symbolAsset(symbol)], options);
}

/**
 * Price of a symbol at a past Unix time, or null if the oracle no longer has it.
 * Reflector keeps less than a day of history on testnet, so store what you need.
 */
export function getPriceAt(
  symbol: string,
  timestamp: number,
  options: ReflectorOptions = {},
): Promise<OraclePrice | null> {
  return readPrice(
    "price",
    [symbolAsset(symbol), nativeToScVal(BigInt(timestamp), { type: "u64" })],
    options,
  );
}
