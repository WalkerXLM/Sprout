import { describe, expect, test } from "vitest";
import { isStale, plantState, valueInQuote } from "../src/state.js";

const ONE = 10n ** 14n;
const at = (percent: string) => {
  // Exact 14-decimal price for an entry of 1.0, from a decimal percentage.
  const negative = percent.startsWith("-");
  const [whole = "0", fraction = ""] = percent.replace("-", "").split(".");
  const scaled = BigInt(whole + fraction.padEnd(12, "0"));
  return negative ? ONE - scaled : ONE + scaled;
};

describe("plantState", () => {
  test.each([
    ["20", "blooming"],
    ["19.999999999999", "growing"],
    ["5", "growing"],
    ["4.999999999999", "sprout"],
    ["0", "sprout"],
    ["-4.999999999999", "sprout"],
    ["-5", "wilting"],
    ["-19.999999999999", "wilting"],
    ["-20", "rotten"],
    ["-100", "rotten"],
  ])("%s%% is %s", (percent, state) => {
    expect(plantState({ entryPrice: ONE, price: at(percent) }).state).toBe(state);
  });

  test("reports the change in percent", () => {
    expect(plantState({ entryPrice: ONE, price: at("12.34") }).change).toBe(12.34);
    expect(plantState({ entryPrice: ONE, price: at("-7.5") }).change).toBe(-7.5);
  });

  test("uses custom thresholds", () => {
    const thresholds = { blooming: 50, growing: 0.5, wilting: -1, rotten: -2.5 };
    const state = (percent: string) =>
      plantState({ entryPrice: ONE, price: at(percent), thresholds }).state;
    expect(state("20")).toBe("growing");
    expect(state("0.5")).toBe("growing");
    expect(state("-1")).toBe("wilting");
    expect(state("-2.5")).toBe("rotten");
  });

  test("fills missing thresholds with the defaults", () => {
    const thresholds = { blooming: 30 };
    expect(plantState({ entryPrice: ONE, price: at("25"), thresholds }).state).toBe("growing");
    expect(plantState({ entryPrice: ONE, price: at("-20"), thresholds }).state).toBe("rotten");
  });

  test("rejects thresholds that are out of order", () => {
    expect(() =>
      plantState({ entryPrice: ONE, price: ONE, thresholds: { growing: 25 } }),
    ).toThrow(RangeError);
  });

  test("rejects an entry price of zero", () => {
    expect(() => plantState({ entryPrice: 0n, price: ONE })).toThrow(RangeError);
  });

  test("rejects a negative price", () => {
    expect(() => plantState({ entryPrice: ONE, price: -1n })).toThrow(RangeError);
  });
});

describe("isStale", () => {
  const now = 1_798_398_900;

  test("a price exactly 15 minutes old is still fresh", () => {
    expect(isStale(now - 900, 900, now)).toBe(false);
  });

  test("a price older than 15 minutes is stale by default", () => {
    expect(isStale(now - 901, undefined, now)).toBe(true);
  });

  test("honours a custom maximum age", () => {
    expect(isStale(now - 61, 60, now)).toBe(true);
  });

  test("a missing price is stale", () => {
    expect(isStale(null, 900, now)).toBe(true);
    expect(isStale(undefined, 900, now)).toBe(true);
  });
});

describe("valueInQuote", () => {
  test("bridges 14-decimal prices and 7-decimal tokens", () => {
    // 100 XLM at 0.115 USD, with USDC at 1 USD, is 11.5 USDC.
    expect(valueInQuote({ amount: 100_0000000n, price: 11_500_000_000_000n })).toBe(11_5000000n);
  });

  test("supports an asset with other decimals", () => {
    expect(
      valueInQuote({ amount: 2n * 10n ** 18n, assetDecimals: 18, price: 3n * ONE }),
    ).toBe(6_0000000n);
  });

  test("divides by the quote asset's own price", () => {
    expect(
      valueInQuote({ amount: 10_0000000n, price: ONE, quotePrice: 2n * ONE }),
    ).toBe(5_0000000n);
  });
});
