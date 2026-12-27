import { scValToNative, xdr } from "@stellar/stellar-sdk";
import { describe, expect, test } from "vitest";
import { TESTNET } from "../src/testnet.js";
import { assertCanSwap, countCalls, minimumReceived, swapCall, type Quote } from "../src/swap.js";

const ACCOUNT = "CCNWMFWJ7V4N24YEPHQEPUTSZIKMSIZTIY7M62DIPU6FTJYKLP77OZ26";
const NOW = 1_798_400_000;
const quote: Quote = {
  from: TESTNET.usdc,
  to: TESTNET.xlm,
  amountIn: 50_000_000n,
  amountOut: 129_440_372n,
  minimum: 128_145_968n,
  slippageBps: 100,
  quotedAt: NOW,
};

describe("minimumReceived", () => {
  test("allows 1% by default", () => {
    expect(minimumReceived(10_000n)).toBe(9_900n);
  });
  test("accepts the 3% maximum", () => {
    expect(minimumReceived(10_000n, 300)).toBe(9_700n);
  });
  test.each([301, -1, 0.5, Number.NaN])("rejects a tolerance of %s basis points", (bps) => {
    expect(() => minimumReceived(10_000n, bps)).toThrow(RangeError);
  });
  test("rounds in the user's favour", () => {
    expect(minimumReceived(101n)).toBe(100n);
  });
});

describe("assertCanSwap", () => {
  test("accepts a fresh quote covered by the balance", () => {
    expect(() => assertCanSwap(quote, 50_000_000n, NOW + 60)).not.toThrow();
  });
  test("refuses an amount above the balance", () => {
    expect(() => assertCanSwap(quote, 49_999_999n, NOW)).toThrow(/balance/);
  });
  test("refuses a quote older than a minute", () => {
    expect(() => assertCanSwap(quote, 50_000_000n, NOW + 61)).toThrow(/expired/);
  });
  test("refuses a quote whose minimum is below the 3% cap", () => {
    expect(() => assertCanSwap({ ...quote, minimum: 1n }, 50_000_000n, NOW)).toThrow(/minimum/);
  });
  test("refuses an empty amount", () => {
    expect(() => assertCanSwap({ ...quote, amountIn: 0n }, 1n, NOW)).toThrow(/amount/);
  });
});

test("the swap call pays the account and carries the quoted minimum", () => {
  const func = swapCall(quote, ACCOUNT, NOW + 300) as any;
  const invocation = func.invokeContract;
  expect(String(invocation.functionName)).toBe("swap_exact_tokens_for_tokens");
  expect(invocation.args.map((arg: xdr.ScVal) => scValToNative(arg))).toEqual([
    50_000_000n,
    128_145_968n,
    [TESTNET.usdc, TESTNET.xlm],
    ACCOUNT,
    BigInt(NOW + 300),
  ]);
});

test("counts every call in an authorization tree", () => {
  const leaf = { subInvocations: [] };
  expect(countCalls(leaf)).toBe(1);
  expect(countCalls({ subInvocations: [leaf, { subInvocations: [leaf] }] })).toBe(4);
});
