import { Server } from "@stellar/stellar-sdk/rpc";

// Stellar Testnet only. Sources and checks: docs/testnet-readiness.md.
export const TESTNET = {
  rpcUrl: "https://soroban-testnet.stellar.org",
  /** Reflector CEX oracle. */
  oracle: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
  /** Soroswap router. */
  router: "CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD",
  usdc: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  xlm: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
} as const;

export const testnetServer = () => new Server(TESTNET.rpcUrl);
