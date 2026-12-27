# Testnet readiness — 2026-12-02

All checks below were run against Stellar Testnet on 2026-12-02.
Scripts live in [`verify/`](../verify) and can be re-run with Node.js 22+.

```bash
npm install
node verify/reflector-cex.mjs
node verify/soroswap-testnet.mjs
node verify/soroswap-pool.mjs
node verify/soroswap-reserves.mjs
```

## Results

### Soroban RPC

- Endpoint: `https://soroban-testnet.stellar.org`
- `getAccount` and `simulateTransaction` work.

### Reflector (SEP-40)

Testnet CEX oracle: `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`
Testnet DEX oracle: `CAVLP5DH2GJPZMVO7IJY4CVOD5MWEFTJFVPD2YY2FQXOQHRGHK4D6HLP`
Testnet fiat oracle: `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W`

Use the **CEX oracle** for symbols:

| Asset | SEP-40 key | Price (decimals 14) | Timestamp |
| --- | --- | --- | --- |
| XLM | `Other("XLM")` | 12235444233607 | 1796238000 |
| USDC | `Other("USDC")` | 100087924452148 | 1796238000 |
| BTC | `Other("BTC")` | 5937973369113830082 | 1796238000 |
| ETH | `Other("ETH")` | 166432464238481754 | 1796238000 |
| EURC | `Other("EURC")` | 108465174550004 | 1796238000 |

Prices are quoted per USD with 14 decimals: `price / 1e14`.
The DEX oracle is keyed to testnet SAC addresses and returned `null` for 8 of 9 assets at check time, so it is not used by Sprout.

### Testnet USDC

- Asset code: `USDC`
- Issuer: `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`
- SEP-41 contract: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`
- `decimals = 7`

### Native XLM SAC

- Contract: `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`
- `decimals = 7`

### Soroswap on testnet

| Contract | Address |
| --- | --- |
| Router | `CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD` |
| Factory | `CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY` |
| Aggregator | `CAFVGNF7WOVWGNGHHKDH2V7BR7FNPTHI46DNYVN4MGLZB4CS7QTRMXZ2` |
| USDC/XLM pair | `CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS` |

- Factory reports **929 pairs** on testnet.
- USDC/XLM reserves: **989,902.3771497 USDC** and **1,667,969.8582212 XLM**.
- A US$50 swap is roughly 0.005% of the USDC reserve, far below the 1% impact gate.

The hosted API (`https://api.soroswap.finance`) returns
`401 MISSING_CREDENTIAL` for `/quote?network=testnet` without a key.
A free key is created at `https://console.soroswap.finance/register`.
Fallback: build the router call client-side and sign the Soroban auth entry with the passkey.

### Smart Account Kit (testnet)

| Item | Value |
| --- | --- |
| Account WASM hash (v0.8.0) | `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1` |
| WebAuthn verifier | `CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F` |
| Ed25519 verifier | `CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4` |
| Threshold policy | `CAZ2WFUDXGX265LOEARFEOYYUL6F4BYWXZLGUAWZNJY3MRFPNLSZVS4S` |
| Weighted-threshold policy | `CDBYLFLUNPAYGE3AHZSMB4TFWECFCCHX6CJFMFO6HRPKK2W5PFU2LCKE` |
| Spending-limit policy | `CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5` |
| Friendbot | `https://friendbot.stellar.org` (testnet only; `fundWallet()` transfers XLM to the contract account) |

Source: `smart-account-kit` v0.8.0 testnet deployment manifest.

### Fee sponsorship

- Launchtube is discontinued.
- Replacement: **Stellar Channels** (OpenZeppelin Relayer).
- Testnet endpoint: `https://channels.openzeppelin.com/testnet`
- Without a key it returns `401`, as expected.
- The managed service covers fees under fair use; a self-hosted OpenZeppelin Relayer is the fallback.

### npm packages

| Package | Version | Notes |
| --- | --- | --- |
| `@stellar/stellar-sdk` | 17.4.0 | RPC + transaction building |
| `@soroswap/sdk` | 0.5.1 | `quote()` / `build()`; API key required |
| `smart-account-kit` | 0.11.0 | passkey smart accounts; requires `@stellar/stellar-sdk` ^17.4.0 |
| `@creit.tech/stellar-wallets-kit` | 2.8.0 | wallet adapter used by Smart Account Kit |
| `@openzeppelin/relayer-plugin-channels` | 0.21.1 | Stellar Channels client |

## Passkey-signed swap (2026-12-27)

`npm run verify:passkey-swap` creates a smart account, funds it with Friendbot XLM and
swaps in both directions through the Soroswap router, called directly without the API.

| Step | Testnet transaction |
| --- | --- |
| Smart account `CCNWMFWJ7V4N24YEPHQEPUTSZIKMSIZTIY7M62DIPU6FTJYKLP77OZ26` created | [93f98109…](https://stellar.expert/explorer/testnet/tx/93f98109ae8c3c5549be47987a92c80795979d1e22a8288ecfde2143e454074d) |
| Funded with XLM | [ad66e941…](https://stellar.expert/explorer/testnet/tx/ad66e941bd7764b72a820d4bec5f6710c0d397f994e380076b26948d4c806d1b) |
| Harvest: 100 XLM to USDC | [59c6b26a…](https://stellar.expert/explorer/testnet/tx/59c6b26a9c87961e925827a4021e04039f41692e4e08bedd9299fb48f503f6ec) |
| Plant: 5 USDC to XLM | [3734da1d…](https://stellar.expert/explorer/testnet/tx/3734da1d34fc14c337b23e70da1e10eb467ff25295d50a28204abd068574a73f) |

- The passkey is a software P-256 key answering WebAuthn requests. The contracts verify it
  like a device passkey, but no person confirmed anything. A device passkey is still to do.
- The passkey signs the Soroban authorization. A separate Friendbot-funded account pays the
  network fee, so Stellar Channels was not needed.
- Lowering the minimum received after signing makes the network refuse the swap.
- The account checks one context rule per authorized call, so a swap needs two rule ids: one
  for the router call and one for the token transfer inside it.

## Sponsored fees (2026-12-27)

Stellar Channels paid the network fee of two calls sent through `packages/relay`, the
Cloudflare Worker that keeps the key: a [smart account creation](https://stellar.expert/explorer/testnet/tx/454f52ce3c051f8c4a467096d47db60e623045da074113ff906ba9e084e14508)
and a [planting of 5 USDC](https://stellar.expert/explorer/testnet/tx/a51ce5065e6c82cb27d11ce23f102fdd5bf21246155a553731a509564e7a39c8).
The Worker ran locally. It only sponsors catalog swaps and Sprout smart accounts.

## Not verified yet

- A third catalog asset beyond XLM and USDC.
- A swap signed with a passkey held by a real device.
- Soroban RPC event retention on the specific provider used by the app.
