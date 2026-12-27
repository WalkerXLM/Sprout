/** Decimals of every price in this package. Matches Reflector's own scale. */
export const PRICE_DECIMALS = 14;

/** Prices older than this many seconds are stale unless the caller says otherwise. */
export const DEFAULT_MAX_AGE = 15 * 60;

export type PlantState = "blooming" | "growing" | "sprout" | "wilting" | "rotten";

/** Percent change since planting at which each state starts, bounds included. */
export interface Thresholds {
  blooming: number;
  growing: number;
  wilting: number;
  rotten: number;
}

export const DEFAULT_THRESHOLDS: Readonly<Thresholds> = {
  blooming: 20,
  growing: 5,
  wilting: -5,
  rotten: -20,
};

export interface PlantStateInput {
  /** Price when planted. Same scale as `price`. */
  entryPrice: bigint;
  price: bigint;
  thresholds?: Partial<Thresholds>;
}

export interface PlantStateResult {
  state: PlantState;
  /** Change since planting, in percent, cut to 4 decimals. */
  change: number;
}

// Thresholds are compared as integers in millionths of a percent, so a price
// sitting exactly on a boundary never depends on floating-point rounding.
const PERCENT_SCALE = 1_000_000;

export function plantState({
  entryPrice,
  price,
  thresholds,
}: PlantStateInput): PlantStateResult {
  if (entryPrice <= 0n) throw new RangeError("entryPrice must be greater than zero");
  if (price < 0n) throw new RangeError("price must not be negative");

  const limits = { ...DEFAULT_THRESHOLDS, ...thresholds };
  if (
    !(
      limits.blooming > limits.growing &&
      limits.growing > limits.wilting &&
      limits.wilting > limits.rotten
    )
  ) {
    throw new RangeError("thresholds must satisfy blooming > growing > wilting > rotten");
  }

  const difference = price - entryPrice;
  const left = difference * 100n * BigInt(PERCENT_SCALE);
  const bound = (percent: number) => BigInt(Math.round(percent * PERCENT_SCALE)) * entryPrice;

  let state: PlantState = "sprout";
  if (left >= bound(limits.blooming)) state = "blooming";
  else if (left >= bound(limits.growing)) state = "growing";
  else if (left <= bound(limits.rotten)) state = "rotten";
  else if (left <= bound(limits.wilting)) state = "wilting";

  return { state, change: Number((difference * 1_000_000n) / entryPrice) / 10_000 };
}

/** True when a price is missing or older than `maxAge` seconds. Times are Unix seconds. */
export function isStale(
  timestamp: number | null | undefined,
  maxAge: number = DEFAULT_MAX_AGE,
  now: number = Math.floor(Date.now() / 1000),
): boolean {
  return timestamp == null || now - timestamp > maxAge;
}

export interface ValueInput {
  /** Token amount in its smallest unit. */
  amount: bigint;
  assetDecimals?: number;
  /** Asset price, with `PRICE_DECIMALS` decimals. */
  price: bigint;
  /** Price of the quote asset on the same scale. Defaults to exactly 1. */
  quotePrice?: bigint;
  quoteDecimals?: number;
}

/** Value of a token amount in the quote asset's smallest unit, rounded down. */
export function valueInQuote({
  amount,
  assetDecimals = 7,
  price,
  quotePrice = 10n ** BigInt(PRICE_DECIMALS),
  quoteDecimals = 7,
}: ValueInput): bigint {
  return (
    (amount * price * 10n ** BigInt(quoteDecimals)) /
    (quotePrice * 10n ** BigInt(assetDecimals))
  );
}
