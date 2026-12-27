import { StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { type ReflectorOptions, getPriceAt } from "./reflector.js";
import { PRICE_DECIMALS } from "./state.js";
import { TESTNET, testnetServer } from "./testnet.js";

/** One Soroswap swap. Plain data, so an app can store it and pass it back as history. */
export interface Swap {
  /** Event id from Stellar RPC. Unique, and sorts in ledger order. */
  id: string;
  txHash: string;
  /** Unix seconds. */
  timestamp: number;
  /** Token contracts, from the one sold to the one bought. */
  path: string[];
  /** Amount at each step of `path`, in each token's smallest unit. */
  amounts: bigint[];
  /** Oracle price of the bought asset at the time, with `PRICE_DECIMALS` decimals. */
  referencePrice?: bigint;
}

export interface Position {
  /** Token contract of the asset held. */
  asset: string;
  amount: bigint;
  /** What the remaining amount cost, in the quote asset's smallest unit. */
  cost: bigint;
  /** Average price paid in the swaps, with `PRICE_DECIMALS` decimals. */
  paidPrice: bigint;
  /**
   * Average oracle price at planting, with `PRICE_DECIMALS` decimals. This is the
   * price to give `plantState`. Null when a planting has no known oracle price.
   */
  entryPrice: bigint | null;
  /** True when the known swaps do not explain the whole position. */
  incomplete: boolean;
}

export interface BuildOptions {
  /** Asset that plantings are paid with. Defaults to testnet USDC. */
  quote?: string;
  /** Decimals by token contract. Defaults to 7. */
  decimals?: Record<string, number>;
}

interface Holding {
  amount: bigint;
  cost: bigint;
  /** Sum of amount × reference price, or null once a planting lacks one. */
  reference: bigint | null;
  incomplete: boolean;
}

/** Rebuild positions from swaps, using the average cost method. */
export function buildPositions(
  swaps: readonly Swap[],
  { quote = TESTNET.usdc, decimals = {} }: BuildOptions = {},
): Position[] {
  const holdings = new Map<string, Holding>();
  const holdingOf = (asset: string) => {
    let holding = holdings.get(asset);
    if (!holding) {
      holding = { amount: 0n, cost: 0n, reference: 0n, incomplete: false };
      holdings.set(asset, holding);
    }
    return holding;
  };

  for (const { path, amounts, referencePrice } of [...swaps].sort(byId)) {
    const [sold, bought] = [path[0], path.at(-1)];
    const [amountIn, amountOut] = [amounts[0], amounts.at(-1)];
    if (sold === undefined || bought === undefined) continue;
    if (amountIn === undefined || amountOut === undefined) continue;

    if (sold !== quote) {
      const holding = holdingOf(sold);
      if (amountIn > holding.amount) holding.incomplete = true;
      if (amountIn >= holding.amount) {
        holding.amount = 0n;
        holding.cost = 0n;
        holding.reference = 0n;
      } else {
        const left = holding.amount - amountIn;
        holding.cost = (holding.cost * left) / holding.amount;
        if (holding.reference !== null) {
          holding.reference = (holding.reference * left) / holding.amount;
        }
        holding.amount = left;
      }
    }

    if (bought !== quote) {
      const holding = holdingOf(bought);
      holding.amount += amountOut;
      if (sold === quote) holding.cost += amountIn;
      else holding.incomplete = true;
      holding.reference =
        holding.reference === null || referencePrice === undefined
          ? null
          : holding.reference + amountOut * referencePrice;
    }
  }

  const quoteDecimals = decimals[quote] ?? 7;
  return [...holdings]
    .filter(([, { amount }]) => amount > 0n)
    .map(([asset, { amount, cost, reference, incomplete }]) => ({
      asset,
      amount,
      cost,
      paidPrice:
        (cost * 10n ** BigInt(PRICE_DECIMALS + (decimals[asset] ?? 7))) /
        (amount * 10n ** BigInt(quoteDecimals)),
      entryPrice: reference === null ? null : reference / amount,
      incomplete,
    }));
}

const byId = (a: Swap, b: Swap) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export type PositionsServer = Pick<
  Server,
  "getEvents" | "getHealth" | "simulateTransaction"
>;

export interface SwapOptions {
  server?: PositionsServer;
  /** Soroswap router contract. */
  router?: string;
  /** First ledger to read. Defaults to the oldest one the RPC still has. */
  fromLedger?: number;
}

const SWAP_TOPICS = [
  xdr.ScVal.scvString("SoroswapRouter").toXDR("base64"),
  xdr.ScVal.scvSymbol("swap").toXDR("base64"),
];
const PAGE_SIZE = 1000;
// The oldest ledger can expire between two calls, so start slightly after it.
const EXPIRY_MARGIN = 10;

const ledgerOf = (cursor: string) => Number(BigInt(cursor.split("-")[0] ?? "0") >> 32n);

/**
 * Read an account's Soroswap swaps from Stellar RPC, which keeps about 7 days on
 * testnet. To go further back, store the result and continue from `latestLedger`.
 *
 * A swap belongs to the account that receives the tokens: the router's event does
 * not say who paid. Swaps made outside the router are not seen.
 */
export async function getSwaps(
  account: string,
  { server = testnetServer(), router = TESTNET.router, fromLedger }: SwapOptions = {},
): Promise<{ swaps: Swap[]; latestLedger: number }> {
  if (!StrKey.isValidEd25519PublicKey(account) && !StrKey.isValidContract(account)) {
    throw new TypeError("account must be a G… or C… address");
  }
  const { oldestLedger } = await server.getHealth();
  if (fromLedger !== undefined && fromLedger < oldestLedger) {
    throw new RangeError(
      `The RPC no longer has ledger ${fromLedger}; its oldest is ${oldestLedger}`,
    );
  }

  const filters = [
    { type: "contract" as const, contractIds: [router], topics: [SWAP_TOPICS] },
  ];
  const swaps: Swap[] = [];
  let page = await server.getEvents({
    startLedger: fromLedger ?? oldestLedger + EXPIRY_MARGIN,
    filters,
    limit: PAGE_SIZE,
  });
  for (;;) {
    for (const event of page.events) {
      const { to, path, amounts } = scValToNative(event.value) as {
        to: string;
        path: string[];
        amounts: bigint[];
      };
      if (to !== account) continue;
      swaps.push({
        id: event.id,
        txHash: event.txHash,
        timestamp: Math.floor(Date.parse(event.ledgerClosedAt) / 1000),
        path,
        amounts,
      });
    }
    // Each response covers a limited range of ledgers, so an empty page is not the end.
    if (page.events.length < PAGE_SIZE && ledgerOf(page.cursor) >= page.latestLedger) break;
    page = await server.getEvents({ cursor: page.cursor, filters, limit: PAGE_SIZE });
  }
  return { swaps, latestLedger: page.latestLedger };
}

export interface PositionsOptions
  extends SwapOptions,
    BuildOptions,
    Pick<ReflectorOptions, "oracle"> {
  /** Swaps stored earlier. They win over the RPC's copy of the same swap. */
  history?: readonly Swap[];
  /** Oracle symbol by token contract. Defaults to testnet XLM. */
  symbols?: Record<string, string>;
}

/** Rebuild an account's positions from its testnet swaps and any stored history. */
export async function getPositions(
  account: string,
  {
    server = testnetServer(),
    router,
    fromLedger,
    oracle,
    history = [],
    symbols = { [TESTNET.xlm]: "XLM" },
    quote = TESTNET.usdc,
    decimals,
  }: PositionsOptions = {},
): Promise<Position[]> {
  const { swaps } = await getSwaps(account, { server, router, fromLedger });
  const known = new Map([...swaps, ...history].map((swap) => [swap.id, swap]));
  const priced = await Promise.all(
    [...known.values()].map(async (swap) => {
      const bought = swap.path.at(-1);
      const symbol = bought === undefined ? undefined : symbols[bought];
      if (swap.referencePrice !== undefined || bought === quote || !symbol) return swap;
      const found = await getPriceAt(symbol, swap.timestamp, { server, oracle });
      return found ? { ...swap, referencePrice: found.price } : swap;
    }),
  );
  return buildPositions(priced, { quote, decimals });
}
