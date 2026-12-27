import { describe, expect, test } from "vitest";
import { getPrice, getPriceAt } from "../src/reflector.js";
import { fakeOracle, none, priceData, u32 } from "./fake-server.js";

describe("getPrice", () => {
  test("reads lastprice for the symbol, with the feed's timestamp", async () => {
    const { server, calls } = fakeOracle(({ method }) =>
      method === "decimals" ? u32(14) : priceData(11_503_272_547_321n, 1_798_398_900n),
    );
    expect(await getPrice("XLM", { server })).toEqual({
      price: 11_503_272_547_321n,
      timestamp: 1_798_398_900,
    });
    expect(calls).toContainEqual({ method: "lastprice", args: [["Other", "XLM"]] });
  });

  test("rescales an oracle that uses other decimals", async () => {
    const { server } = fakeOracle(({ method }) =>
      method === "decimals" ? u32(7) : priceData(1_150_000n, 1n),
    );
    expect((await getPrice("XLM", { server }))?.price).toBe(11_500_000_000_000n);
  });

  test("returns null when the oracle has no price", async () => {
    const { server } = fakeOracle(({ method }) => (method === "decimals" ? u32(14) : none()));
    expect(await getPrice("AQUA", { server })).toBeNull();
  });

  test("throws when the oracle call fails, instead of reporting no price", async () => {
    const { server } = fakeOracle(({ method }) =>
      method === "decimals" ? u32(14) : new Error("HostError"),
    );
    await expect(getPrice("XLM", { server })).rejects.toThrow("HostError");
  });
});

describe("getPriceAt", () => {
  test("asks the oracle for the price at a past time", async () => {
    const { server, calls } = fakeOracle(({ method }) =>
      method === "decimals" ? u32(14) : priceData(5n, 1_798_397_700n),
    );
    expect(await getPriceAt("XLM", 1_798_397_799, { server })).toEqual({
      price: 5n,
      timestamp: 1_798_397_700,
    });
    expect(calls).toContainEqual({
      method: "price",
      args: [["Other", "XLM"], 1_798_397_799n],
    });
  });
});
