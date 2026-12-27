# sprout-growth

Turns a Stellar account's Soroswap swaps and live Reflector prices into plant states.
**Stellar Testnet only.** It reads public data: it never signs, holds keys or moves funds.

Not on npm yet. Requires Node.js 22.12 or newer.

## Example

```ts
import { getPositions, getPrice, isStale, plantState, TESTNET } from "sprout-growth";

const positions = await getPositions("G… or C… account");
const xlm = positions.find((position) => position.asset === TESTNET.xlm);
const now = await getPrice("XLM");

if (!xlm?.entryPrice || !now || isStale(now.timestamp)) {
  // Dormant: show no growth rather than a guess.
} else {
  const { state, change } = plantState({ entryPrice: xlm.entryPrice, price: now.price });
}
```

## States

| Change since planting | State |
| --- | --- |
| +20% or more | `blooming` |
| +5% or more, below +20% | `growing` |
| between −5% and +5%, both excluded | `sprout` |
| −5% or less, above −20% | `wilting` |
| −20% or less | `rotten` |

Pass `thresholds` to override any of them. A price is stale when it is missing or more
than 15 minutes old; pass `maxAge` in seconds to change that.

## Two prices per position

- `entryPrice` is the average **oracle** price at planting. Use it for `plantState`.
- `paidPrice` and `cost` are what the swaps **actually paid**. Show them next to the plant.

They differ because testnet pools are not arbitraged. On 2026-12-27 the USDC/XLM pool
priced XLM at 0.385 USDC and the oracle at 0.115, so growth measured from the paid price
would start every new plant at about −70%.

Prices have 14 decimals and amounts use the token's own decimals, all as `bigint`.
`valueInQuote` converts an amount and a price to USDC units.

## Store the history

Testnet forgets quickly:

- Stellar RPC keeps events for about 7 days.
- Reflector returned prices from 6 hours ago but not from 23 hours ago (2026-12-27).
  Without a stored price, an older planting has `entryPrice: null`.

So save each swap with its oracle price soon after it happens, and pass it back:

```ts
const { swaps, latestLedger } = await getSwaps(account);
for (const swap of swaps) {
  swap.referencePrice = (await getPriceAt("XLM", swap.timestamp))?.price;
}
// Store swaps and latestLedger. Amounts are bigint, which JSON.stringify rejects.

await getPositions(account, { history: storedSwaps });
```

Stored swaps win over the RPC's copy of the same swap, so none is counted twice.

## Limits

- Only swaps through the Soroswap router are seen. Transfers in or out are not, so a
  position can differ from the account's balance.
- A swap belongs to the account that receives the tokens; the event does not name the payer.
- `incomplete: true` means the known swaps do not explain the whole position, for example
  when older history is missing. Its cost is then not reliable.

## Development

```bash
npm test                # offline
npm run test:testnet    # live testnet
npm run build
```

MIT
