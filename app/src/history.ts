import { type OraclePrice, type Swap, TESTNET, getPriceAt, getSwaps, isStale } from "sprout-growth";

// Testnet forgets: the RPC keeps swaps for about 7 days and Reflector keeps prices for less
// than one. The browser keeps both, or plants would fall dormant the day after planting.
const keyOf = (account: string) => `sprout:history:${account}`;

export function loadHistory(account: string): Swap[] {
  try {
    const stored = localStorage.getItem(keyOf(account));
    if (!stored) return [];
    return JSON.parse(stored, (_, value) =>
      typeof value === "string" && /^\d+n$/.test(value) ? BigInt(value.slice(0, -1)) : value,
    );
  } catch {
    return [];
  }
}

export function saveHistory(account: string, swaps: readonly Swap[]): void {
  try {
    localStorage.setItem(
      keyOf(account),
      JSON.stringify(swaps, (_, value) => (typeof value === "bigint" ? `${value}n` : value)),
    );
  } catch {
    // Storage can be full or blocked. The garden still works from the network.
  }
}

/** Read new swaps, add the oracle price of each planting and store the result. */
export async function syncHistory(account: string) {
  const { swaps, latestLedger } = await getSwaps(account);
  const known = new Map([...swaps, ...loadHistory(account)].map((swap) => [swap.id, swap]));
  const priced = await Promise.all(
    [...known.values()].map(async (swap) => {
      if (swap.referencePrice !== undefined || swap.path.at(-1) !== TESTNET.xlm) return swap;
      const found = await getPriceAt("XLM", swap.timestamp).catch(() => null);
      return found ? { ...swap, referencePrice: found.price } : swap;
    }),
  );
  saveHistory(account, priced);
  return { swaps: priced, latestLedger };
}

const ATTEMPTS = 6;

/**
 * Store a swap that has just succeeded. `price` is the oracle price read when signing, for
 * when the oracle cannot give the one of that moment. False if the swap is not listed yet.
 */
export async function recordSwap(
  account: string,
  hash: string,
  price: OraclePrice | null,
  delay = 2000,
): Promise<boolean> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, delay));
    const result = await syncHistory(account).catch(() => null);
    const swap = result?.swaps.find(({ txHash }) => txHash === hash);
    if (!result || !swap) continue;
    if (
      swap.referencePrice === undefined &&
      swap.path.at(-1) === TESTNET.xlm &&
      price &&
      !isStale(price.timestamp, undefined, swap.timestamp)
    ) {
      const priced = { ...swap, referencePrice: price.price };
      saveHistory(account, result.swaps.map((other) => (other === swap ? priced : other)));
    }
    return true;
  }
  return false;
}
