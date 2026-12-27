import * as growth from "sprout-growth";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseAmount, timeAgo } from "../src/format";
import { loadHistory, recordSwap, saveHistory, syncHistory } from "../src/history";
import { messageFor } from "../src/wallet";

vi.mock("sprout-growth", async (original) => ({
  ...(await original<typeof growth>()),
  getSwaps: vi.fn(),
  getPriceAt: vi.fn(),
}));

const planting = {
  id: "0001",
  txHash: "aa",
  timestamp: 1_800_000_000,
  path: [growth.TESTNET.usdc, growth.TESTNET.xlm],
  amounts: [50_000_000n, 130_000_000n],
};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(growth.getSwaps).mockReset().mockResolvedValue({ swaps: [planting], latestLedger: 9 });
  vi.mocked(growth.getPriceAt).mockReset().mockResolvedValue({ price: 11n, timestamp: 1 });
});

describe("parseAmount", () => {
  it.each([
    ["10", 100_000_000n],
    ["10,5", 105_000_000n],
    ["0,0000001", 1n],
    [" 1.250,75 ", 12_507_500_000n],
    ["10.5", 105_000_000n],
    ["9007199254740993,1234567", 90_071_992_547_409_931_234_567n],
  ])("reads %s", (text, value) => expect(parseAmount(text)).toBe(value));

  it.each(["", "abc", "-5", "1,2,3", "1,12345678", "1e5", "."])("rejects %s", (text) =>
    expect(parseAmount(text)).toBeNull(),
  );
});

it("says how old a price is", () => {
  expect(timeAgo(1000, 1030)).toBe("hace menos de 1 min");
  expect(timeAgo(1000, 1125)).toBe("hace 2 min");
  expect(timeAgo(1000, 1000 + 7300)).toBe("hace 2 h");
});

describe("history", () => {
  it("keeps bigints through storage, by account", () => {
    saveHistory("A", [{ ...planting, referencePrice: 12n }]);
    expect(loadHistory("A")).toEqual([{ ...planting, referencePrice: 12n }]);
    expect(loadHistory("B")).toEqual([]);
  });

  it("survives broken storage", () => {
    localStorage.setItem("sprout:history:A", "{nope");
    expect(loadHistory("A")).toEqual([]);
  });

  it("stores the oracle price of each new planting, and keeps it", async () => {
    await syncHistory("A");
    expect(loadHistory("A")[0]?.referencePrice).toBe(11n);
    vi.mocked(growth.getPriceAt).mockResolvedValue(null);
    vi.mocked(growth.getSwaps).mockResolvedValue({ swaps: [], latestLedger: 10 });
    expect((await syncHistory("A")).swaps).toEqual([{ ...planting, referencePrice: 11n }]);
  });

  it("falls back to the price read when planting", async () => {
    vi.mocked(growth.getPriceAt).mockResolvedValue(null);
    const timestamp = planting.timestamp - 100;
    expect(await recordSwap("A", "aa", { price: 13n, timestamp })).toBe(true);
    expect(loadHistory("A")[0]?.referencePrice).toBe(13n);
  });

  it("does not use a price that was stale when planting", async () => {
    vi.mocked(growth.getPriceAt).mockResolvedValue(null);
    await recordSwap("A", "aa", { price: 13n, timestamp: planting.timestamp - 901 });
    expect(loadHistory("A")[0]?.referencePrice).toBeUndefined();
  });

  it("reports a swap the network does not list yet", async () => {
    expect(await recordSwap("A", "zz", null, 0)).toBe(false);
  });
});

describe("messageFor", () => {
  it.each([
    "no-wallet",
    "invalid-amount",
    "insufficient-balance",
    "quote-expired",
    "minimum-too-low",
    "price-moved",
    "funding-failed",
    "network",
  ])("explains %s", (code) => {
    const text = messageFor(Object.assign(new Error("English"), { code }));
    expect(text).not.toBe(messageFor(new Error("other")));
    expect(text).not.toContain("English");
  });

  it("recognises a cancelled passkey, also when wrapped", () => {
    const cancelled = new DOMException("x", "NotAllowedError");
    expect(messageFor(cancelled)).toMatch(/cancelaste/i);
    expect(messageFor(new Error("kit", { cause: cancelled }))).toMatch(/cancelaste/i);
  });
});
