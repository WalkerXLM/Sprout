<p align="center">
  <a href="https://sprout.sproutxlm.workers.dev"><img src="app/public/og.png" alt="Sprout: your garden on Stellar. Five daisies, from blooming to rotten" width="760"></a>
</p>

<h1 align="center">Sprout</h1>

<p align="center">
  A self-custody garden on Stellar. Buying an asset plants a seed, selling harvests it,<br>
  and each plant grows or wilts with the real price change since you planted.
</p>

<p align="center">
  <a href="https://github.com/WalkerXLM/Sprout/actions/workflows/ci.yml"><img src="https://github.com/WalkerXLM/Sprout/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <img src="https://img.shields.io/badge/network-Stellar%20Testnet-2344b8" alt="Network: Stellar Testnet">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-171613" alt="License: MIT"></a>
</p>

<p align="center">
  <a href="https://sprout.sproutxlm.workers.dev"><b>Open the app</b></a> ·
  <a href="https://github.com/WalkerXLM/Sprout/releases">Releases and videos</a> ·
  <a href="docs/testnet-readiness.md">Testnet evidence</a>
</p>

> [!IMPORTANT]
> Sprout runs on **Stellar Testnet only**. Its assets have no real value, and it gives no
> investment advice.

![Landing page: Planta tu plata, with a blooming daisy](docs/images/landing.png)

## How it works

1. **Sign up with a passkey.** Your fingerprint, face or PIN controls a Stellar smart account. There is no seed phrase, and Sprout never holds your keys or funds.
2. **Plant.** Swap test USDC for XLM on Soroswap. You see the quote and the minimum received before signing.
3. **Watch it.** The plant follows the Reflector price against the one at planting, with its value and % change always beside it.
4. **Harvest** all or part of it whenever you want. Sprout charges no fees and never prompts you to trade.

| Sign up | Plant |
| --- | --- |
| ![Sign-up screen with the passkey button](docs/images/sign-up.png) | ![Planting 10 USDC, with the quote and the minimum received](docs/images/plant.jpg) |
| **Garden** | **History** |
| ![A garden with one new plant, worth 2.98 USDC at the oracle price](docs/images/garden.png) | ![History with one planting and its transaction link](docs/images/history.png) |

## Plant states

| Change since planting | State | In the app |
| --- | --- | --- |
| +20% or more | Blooming | Florece |
| +5% or more, below +20% | Growing | Crece |
| Between −5% and +5% | Sprout | Brote |
| −5% or less, above −20% | Wilting | Marchita |
| −20% or less | Rotten | Podrida |
| No oracle price from the last 15 minutes, or none at planting | Dormant | Dormida |

<details>
<summary>See every state in the app's demo garden (made-up data)</summary>

![Demo garden with a plant in each state](docs/images/states.png)

</details>

## Architecture

```mermaid
flowchart LR
  U[Passkey] -->|signs| A[Garden app]
  A --> W[sprout-wallet]
  A --> P[sprout-plants]
  P --> G[sprout-growth]
  W -->|quotes| S[Soroswap router]
  W -->|signed call| R[Cloudflare Worker]
  R --> C[Stellar Channels pays the fee]
  C --> S
  G -->|swaps| N[Stellar RPC]
  G -->|prices| O[Reflector]
```

The Worker keeps the Channels key and only pays for catalog swaps and Sprout account
creations. If the sponsor is unavailable, a throwaway testnet account pays instead.

## Status

In development. Sign-up, funding, planting and harvesting work on testnet. The whole flow was
tested in Edge with a virtual passkey, and a [planting](https://stellar.expert/explorer/testnet/tx/a1c13fa44e470faefa5f0429f6d599836f00def666b019c1e6d92907efdd6e54) was signed with a real one.
Nothing is on npm yet.

Known limits:

- Planting history is stored in the browser. Another device can only rebuild about 7 days of it.
- There is no second passkey yet: losing an unsynced one loses access to the garden.
- XLM is the only seed for now.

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
app/                  PWA garden app (testnet)
packages/growth/      sprout-growth: positions, cost basis, Reflector, plant state
packages/plants/      sprout-plants: <Plant/> and <Garden/>
packages/relay/       Cloudflare Worker that sponsors network fees (not published)
packages/wallet/      passkey wallet, testnet funding and swaps for the app (not published)
verify/               reproduction scripts for every testnet check
```

Planned:

```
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

To run the app with sponsored fees, copy `.env.example` to `.env`, add a testnet Channels
key, then:

```bash
npm run build
npx wrangler dev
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
