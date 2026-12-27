import type { Swap } from "sprout-growth";
import { TESTNET } from "sprout-growth";
import type { GardenPlant } from "sprout-plants";

// Made-up numbers, one plant for each state. Only shown under the "Demostración" banner.
const PRICE = 12_000_000_000_000n;
const DAY = 86_400;
const ENTRIES = [9_800, 11_050, 11_890, 13_530, 16_440, null];
const USDC_PAID = 50_0000000n;

export function demoPlants(now = Math.floor(Date.now() / 1000)): GardenPlant[] {
  const timestamp = now - 120;
  return ENTRIES.map((entry, i) => {
    const paid = BigInt(entry ?? 12_000) * 1_000_000_000n;
    return {
      id: `ejemplo-${i + 1}`,
      asset: TESTNET.xlm,
      symbol: "XLM",
      amount: (USDC_PAID * 10n ** 14n) / paid,
      cost: USDC_PAID,
      paidPrice: paid,
      entryPrice: entry === null ? null : paid,
      incomplete: false,
      price: { price: PRICE, timestamp },
      quotePrice: { price: 10n ** 14n, timestamp },
    };
  });
}

export function demoSwaps(now = Math.floor(Date.now() / 1000)): Swap[] {
  const planted = demoPlants(now).map(({ amount, cost }, i) => ({
    id: `demo-${i}`,
    txHash: "",
    timestamp: now - (i + 2) * DAY,
    path: [TESTNET.usdc, TESTNET.xlm],
    amounts: [cost, amount],
  }));
  const harvest = {
    id: "demo-h",
    txHash: "",
    timestamp: now - DAY,
    path: [TESTNET.xlm, TESTNET.usdc],
    amounts: [200_0000000n, 24_0000000n],
  };
  return [harvest, ...planted];
}
