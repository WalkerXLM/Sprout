import { Address, Contract, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { WalletError } from "./errors.js";
import { TESTNET } from "./testnet.js";

export const DEFAULT_SLIPPAGE_BPS = 100;
export const MAX_SLIPPAGE_BPS = 300;
/** Seconds that a quote can be signed for. */
export const QUOTE_LIFETIME = 60;

export interface Quote {
  /** Token contract sold. */
  from: string;
  /** Token contract bought. */
  to: string;
  amountIn: bigint;
  /** Expected amount at the time of the quote. */
  amountOut: bigint;
  /** The swap fails, with no change but the network fee, if it would return less. */
  minimum: bigint;
  slippageBps: number;
  /** Unix seconds. */
  quotedAt: number;
}

export function minimumReceived(amountOut: bigint, slippageBps = DEFAULT_SLIPPAGE_BPS): bigint {
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > MAX_SLIPPAGE_BPS) {
    throw new RangeError(`slippageBps must be a whole number from 0 to ${MAX_SLIPPAGE_BPS}`);
  }
  // Round up, so the user never gets less than the tolerance they accepted.
  return (amountOut * BigInt(10_000 - slippageBps) + 9_999n) / 10_000n;
}

/** Checks to run right before signing. */
export function assertCanSwap(quote: Quote, balance: bigint, now: number): void {
  if (quote.amountIn <= 0n) throw new WalletError("invalid-amount", "The amount must be positive");
  if (quote.amountIn > balance) {
    throw new WalletError("insufficient-balance", "The amount is above the balance");
  }
  if (now - quote.quotedAt > QUOTE_LIFETIME) {
    throw new WalletError("quote-expired", "The quote has expired");
  }
  if (quote.minimum < minimumReceived(quote.amountOut, MAX_SLIPPAGE_BPS)) {
    throw new WalletError("minimum-too-low", "The minimum is below the allowed tolerance");
  }
}

export const invoke = (contract: string, method: string, ...args: xdr.ScVal[]) => {
  const { body } = new Contract(contract).call(method, ...args);
  if (body.type !== "invokeHostFunction") throw new TypeError("Unexpected operation");
  return body.invokeHostFunctionOp.hostFunction;
};
export const address = (id: string) => Address.fromString(id).toScVal();
export const i128 = (value: bigint) => nativeToScVal(value, { type: "i128" });
export const pathOf = (...ids: string[]) => xdr.ScVal.scvVec(ids.map(address));

/** Router call that sells `amountIn` and pays the result to `account`. */
export const swapCall = (
  { from, to, amountIn, minimum }: Quote,
  account: string,
  deadline: number,
): xdr.HostFunction =>
  invoke(
    TESTNET.router,
    "swap_exact_tokens_for_tokens",
    i128(amountIn),
    i128(minimum),
    pathOf(from, to),
    address(account),
    nativeToScVal(BigInt(deadline), { type: "u64" }),
  );

interface CallTree {
  subInvocations: readonly CallTree[];
}

/** Number of calls in an authorization. The account needs one context rule for each. */
export const countCalls = (call: CallTree): number =>
  call.subInvocations.reduce((total, child) => total + countCalls(child), 1);
