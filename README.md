# Sprout

A self-custody, gamified Stellar portfolio. Buying an asset plants a seed; selling
harvests it. Each plant grows or wilts with the asset's market price against the
price the user planted at.

**Status: in development.** [`sprout-growth`](packages/growth/README.md) works against
testnet and is not on npm yet. The app's passkey wallet can sign up, fund, plant and
harvest on testnet. The garden app and `sprout-plants` are in progress. The
testnet dependencies were verified on 2026-12-02 and the evidence is in
[`docs/testnet-readiness.md`](docs/testnet-readiness.md).

## Asset catalog

Checked on testnet on 2026-12-27. Two assets have both a live price and a pool:

| Asset | Role | Reflector price, 19:50 UTC | Contract |
| --- | --- | --- | --- |
| XLM | Seed | US$0.1152 | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |
| USDC | Pays for plantings | US$0.9997 | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |

The Soroswap USDC/XLM pool holds about 798,000 USDC and 2,074,000 XLM. Price impact of a
planting, before the pool fee: 0.0005% for 5 USDC, 0.006% for 50 and 0.06% for 500.

The pool sells XLM at about 0.386 USDC, over three times the oracle price, because nobody
arbitrages testnet. Plants therefore grow from the oracle price at planting.

## What is verified

| Dependency | Result |
| --- | --- |
| Soroban RPC | `soroban-testnet.stellar.org` responds |
| Reflector SEP-40 | Live testnet prices for XLM, USDC, BTC, ETH, EURC |
| Testnet USDC | SAC `CBIELTK6…`, issuer `GBBD47IF…`, 7 decimals |
| Soroswap | Router and factory respond; the router has no `get_aggregator`. The hosted API needs a key, so the app calls the router |
| Smart Account Kit | Testnet WASM hash, WebAuthn verifier and Friendbot funding confirmed |
| Passkey-signed swap | Both directions on testnet, 2026-12-27, with a software passkey |
| Stellar Channels | Sponsored a sign-up and a planting on testnet, 2026-12-27 |

Full addresses, prices and raw output: [`docs/testnet-readiness.md`](docs/testnet-readiness.md).

## Repository layout

```
docs/                 testnet readiness and product notes
packages/growth/      sprout-growth: positions, cost basis, Reflector, plant state
packages/relay/       Cloudflare Worker that sponsors network fees (not published)
packages/wallet/      passkey wallet, testnet funding and swaps for the app (not published)
verify/               reproduction scripts for every testnet check
```

Planned:

```
app/                  PWA garden app (testnet)
packages/plants/      sprout-plants: <Plant/> and <Garden/>
examples/             minimal integration used in CI
```

## Develop

```bash
npm install
npm run typecheck
npm run build
npm test                # offline
npm run test:testnet    # live testnet
```

## Reproduce the checks

Requires Node.js 22.12 or newer.

```bash
npm install
npm run verify:reflector
npm run verify:soroswap
npm run verify:pool
npm run verify:reserves
npm run verify:passkey-swap   # creates a testnet account and swaps
```

## Network

Testnet only. Sprout never holds funds, never holds keys, and charges no fee.
There is no production deployment in this sprint.

## License

MIT — see [LICENSE](LICENSE).
