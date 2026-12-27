# Sprout

A self-custody, gamified Stellar portfolio. Buying an asset plants a seed; selling
harvests it. Each plant grows or wilts with the asset's market price against the
price the user planted at.

**Status: in development.** [`sprout-growth`](packages/growth/README.md) works against
testnet and is not on npm yet. The garden app and `sprout-plants` are not started. The
testnet dependencies were verified on 2026-12-02 and the evidence is in
[`docs/testnet-readiness.md`](docs/testnet-readiness.md).

## What is verified

| Dependency | Result |
| --- | --- |
| Soroban RPC | `soroban-testnet.stellar.org` responds |
| Reflector SEP-40 | Live testnet prices for XLM, USDC, BTC, ETH, EURC |
| Testnet USDC | SAC `CBIELTK6…`, issuer `GBBD47IF…`, 7 decimals |
| Soroswap | Router, factory and aggregator respond; USDC/XLM pool has ~990k USDC |
| Smart Account Kit | Testnet WASM hash, WebAuthn verifier and Friendbot funding confirmed |
| Passkey-signed swap | Both directions on testnet, 2026-12-27, with a software passkey |
| Stellar Channels | Testnet endpoint live; API key required |

Full addresses, prices and raw output: [`docs/testnet-readiness.md`](docs/testnet-readiness.md).

## Repository layout

```
docs/                 testnet readiness and product notes
packages/growth/      sprout-growth: positions, cost basis, Reflector, plant state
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
