# sprout-plants

React components that draw a Stellar Testnet position as a plant, with its USDC value and
percentage change always beside it. **Stellar Testnet only.** They read public data: they
never sign, hold keys or move funds.

Not on npm yet. Requires React 18 or newer.

## Example

```tsx
import { Garden } from "sprout-plants";
import "sprout-plants/styles.css";

<Garden account="G… or C… account" history={storedSwaps} />;
```

`history` is optional. Testnet forgets events after about 7 days, so pass the swaps you
stored; see "Store the history" in [`sprout-growth`](../growth/README.md).

To draw one plant from data you already have:

```tsx
<Plant asset="XLM" amount={amount} entryPrice={entryPrice} price={price} />
```

`price` is `getPrice("XLM")` from `sprout-growth`. Amounts and prices are `bigint`.

## Dormant plants

A plant shows as "Dormida", with no state or percentage, when its current price is missing
or older than 15 minutes (`maxAge`, in seconds), or when the oracle price at planting is
unknown. It is never a guess.

## Options

- `thresholds`: override the state boundaries.
- `labels`: override the Spanish labels.
- `locale`: number format.

`GardenView`, `useAccountGarden` and `usePrices` are the parts of `<Garden/>`, for apps that
need their own layout. Every state has a text label, so colour is never the only signal.
