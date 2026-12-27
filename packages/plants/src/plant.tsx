import {
  type OraclePrice,
  type PlantState,
  type Thresholds,
  isStale,
  plantState,
  valueInQuote,
} from "sprout-growth";
import { PlantDrawing } from "./drawing.js";
import { formatAmount, formatChange } from "./format.js";
import { DEFAULT_LABELS, type PlantLabels } from "./labels.js";

export interface PlantInput {
  /** Token amount in its smallest unit. */
  amount: bigint;
  assetDecimals?: number;
  /** Oracle price at planting, from `getPositions`. Null when it is not known. */
  entryPrice: bigint | null;
  /** Current oracle price, from `getPrice`. */
  price: OraclePrice | null;
  /** Current oracle price of USDC. Leave it out to count 1 USDC as 1 USD. */
  quotePrice?: OraclePrice | null;
  thresholds?: Partial<Thresholds>;
  /** Seconds after which a price is stale. */
  maxAge?: number;
  /** Unix seconds. Defaults to the current time. */
  now?: number;
}

export interface PlantReading {
  /** Null when dormant. */
  state: PlantState | null;
  /** Percent since planting. Null when dormant. */
  change: number | null;
  /** USDC, in its smallest unit. Null without a recent price. */
  value: bigint | null;
  dormant: "price" | "entry" | null;
}

/** What can honestly be said about a plant with the prices at hand. */
export function readPlant({
  amount,
  assetDecimals,
  entryPrice,
  price,
  quotePrice,
  thresholds,
  maxAge,
  now,
}: PlantInput): PlantReading {
  if (!price || isStale(price.timestamp, maxAge, now)) {
    return { state: null, change: null, value: null, dormant: "price" };
  }
  const quoteKnown =
    quotePrice === undefined || (quotePrice && !isStale(quotePrice.timestamp, maxAge, now));
  const value = quoteKnown
    ? valueInQuote({ amount, assetDecimals, price: price.price, quotePrice: quotePrice?.price })
    : null;
  if (!entryPrice) return { state: null, change: null, value, dormant: "entry" };
  return { ...plantState({ entryPrice, price: price.price, thresholds }), value, dormant: null };
}

/** State name with its colour. The name is always text, never colour alone. */
export function StateTag({
  state,
  labels,
}: {
  state: PlantState | null;
  labels?: Partial<PlantLabels>;
}) {
  const key = state ?? "dormant";
  return (
    <span className={`sprout-tag sprout-tag--${key}`}>{{ ...DEFAULT_LABELS, ...labels }[key]}</span>
  );
}

export const changeTone = (change: number | null) =>
  change === null || change === 0 ? "flat" : change > 0 ? "gain" : "loss";

export interface PlantProps extends PlantInput {
  /** Name shown for the asset, such as "XLM". */
  asset: string;
  labels?: Partial<PlantLabels>;
  locale?: string;
}

/** A position drawn as a daisy, always with its USDC value and change beside it. */
export function Plant({ asset, labels, locale, ...input }: PlantProps) {
  const text = { ...DEFAULT_LABELS, ...labels };
  const { state, change, value, dormant } = readPlant(input);
  return (
    <span className="sprout-plant">
      <PlantDrawing
        state={state ?? "sprout"}
        dormant={!state}
        label={`${text.species}: ${text[state ?? "dormant"]}`}
      />
      <span className="sprout-plant__name">
        <span className="sprout-plant__asset">{asset}</span>
        <span className="sprout-plant__species">{text.species}</span>
        <StateTag state={state} labels={labels} />
      </span>
      <span className="sprout-plant__numbers">
        <span className="sprout-plant__value">
          {`${value === null ? "—" : formatAmount(value, 7, locale)} USDC`}
        </span>
        <span className={`sprout-plant__change sprout-${changeTone(change)}`}>
          {change === null ? "— %" : formatChange(change, locale)}
        </span>
        {dormant && (
          <span className="sprout-plant__reason">
            {dormant === "price" ? text.staleReason : text.entryReason}
          </span>
        )}
      </span>
    </span>
  );
}
