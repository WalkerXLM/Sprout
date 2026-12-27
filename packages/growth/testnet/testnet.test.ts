// Runs against live Stellar Testnet. Fails if testnet, Reflector or Soroswap is down.
import { scValToNative } from "@stellar/stellar-sdk";
import { Server } from "@stellar/stellar-sdk/rpc";
import { expect, test } from "vitest";
import {
  TESTNET,
  getPositions,
  getPrice,
  getPriceAt,
  getSwaps,
  isStale,
  plantState,
} from "../src/index.js";

const server = new Server(TESTNET.rpcUrl);

test.each(["XLM", "USDC"])("Reflector has a fresh %s price", async (symbol) => {
  const price = await getPrice(symbol, { server });
  expect(price?.price).toBeGreaterThan(0n);
  expect(isStale(price?.timestamp)).toBe(false);
});

test("Reflector still has the XLM price from an hour ago", async () => {
  const hourAgo = Math.floor(Date.now() / 1000) - 3600;
  const price = await getPriceAt("XLM", hourAgo, { server });
  expect(price?.price).toBeGreaterThan(0n);
  expect(Math.abs((price?.timestamp ?? 0) - hourAgo)).toBeLessThanOrEqual(300);
});

test("every threshold boundary holds for the live XLM price", async () => {
  const live = await getPrice("XLM", { server });
  if (!live) throw new Error("no XLM price");
  // Scale the live price so that each percentage lands exactly on an integer.
  const entryPrice = live.price * 100n;
  const at = (percent: bigint, nudge = 0n) =>
    plantState({ entryPrice, price: live.price * (100n + percent) + nudge }).state;
  expect([at(20n), at(20n, -1n)]).toEqual(["blooming", "growing"]);
  expect([at(5n), at(5n, -1n)]).toEqual(["growing", "sprout"]);
  expect([at(-5n), at(-5n, 1n)]).toEqual(["wilting", "sprout"]);
  expect([at(-20n), at(-20n, 1n)]).toEqual(["rotten", "wilting"]);
});

test("rebuilds a real account's swaps and positions", { timeout: 60_000 }, async () => {
  const { latestLedger } = await server.getLatestLedger().then((l) => ({ latestLedger: l.sequence }));
  const fromLedger = latestLedger - 9_000;
  const { events } = await server.getEvents({
    startLedger: fromLedger,
    filters: [{ type: "contract", contractIds: [TESTNET.router] }],
    limit: 1000,
  });
  const sample = events.find((event) => scValToNative(event.topic[1]!) === "swap");
  if (!sample) throw new Error("no recent Soroswap swap on testnet to check against");
  const { to } = scValToNative(sample.value) as { to: string };

  const { swaps } = await getSwaps(to, { server, fromLedger });
  const found = swaps.find((swap) => swap.id === sample.id);
  expect(found?.txHash).toBe(sample.txHash);
  expect((await server.getTransaction(sample.txHash)).status).toBe("SUCCESS");

  for (const position of await getPositions(to, { server, fromLedger })) {
    expect(position.amount).toBeGreaterThan(0n);
  }
});
