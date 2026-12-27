import { nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { describe, expect, test } from "vitest";
import {
  buildPositions,
  getPositions,
  getSwaps,
  type PositionsServer,
  type Swap,
} from "../src/positions.js";
import { fakeOracle, none, priceData, u32 } from "./fake-server.js";

const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const OTHER = "CBQJ34WEV2SMJFHXKG6UDBMWBYFWNEX6XXPVRAJSWUZMLRPARDWEEDVL";
const ALICE = "GC6CRYZ6Z7PLQ3KH7H35EVX3YX7SJQHMI2IJSHGLVPX7U4SX2SK5Q3HD";
const BOB = "CC2IVOQS2UTTWPGNREG22ILBRW4JUW2V4LGN3ND6SU53C4EIBXSGTPRQ";
const ONE = 10n ** 14n;

let sequence = 0;
const swap = (path: string[], amounts: bigint[], extra: Partial<Swap> = {}): Swap => ({
  id: String(++sequence).padStart(19, "0") + "-0000000004",
  txHash: `tx${sequence}`,
  timestamp: 1_798_000_000 + sequence,
  path,
  amounts,
  ...extra,
});

describe("buildPositions", () => {
  test("averages the cost across several plantings", () => {
    const [position] = buildPositions([
      swap([USDC, XLM], [10_0000000n, 100_0000000n]),
      swap([USDC, XLM], [30_0000000n, 100_0000000n]),
    ]);
    expect(position).toMatchObject({
      asset: XLM,
      amount: 200_0000000n,
      cost: 40_0000000n,
      paidPrice: ONE / 5n,
      incomplete: false,
    });
  });

  test("a partial harvest keeps the average and lowers the cost", () => {
    const [position] = buildPositions([
      swap([USDC, XLM], [10_0000000n, 100_0000000n]),
      swap([USDC, XLM], [30_0000000n, 100_0000000n]),
      swap([XLM, USDC], [50_0000000n, 99_0000000n]),
    ]);
    expect(position).toMatchObject({
      amount: 150_0000000n,
      cost: 30_0000000n,
      paidPrice: ONE / 5n,
    });
  });

  test("a full harvest removes the plant, and a replanting starts afresh", () => {
    const history = [
      swap([USDC, XLM], [10_0000000n, 100_0000000n]),
      swap([XLM, USDC], [100_0000000n, 20_0000000n]),
    ];
    expect(buildPositions(history)).toEqual([]);
    const [position] = buildPositions([
      ...history,
      swap([USDC, XLM], [50_0000000n, 100_0000000n]),
    ]);
    expect(position).toMatchObject({ cost: 50_0000000n, paidPrice: ONE / 2n });
  });

  test("a swap through several pools counts only its two ends", () => {
    const positions = buildPositions([
      swap([USDC, OTHER, XLM], [10_0000000n, 777n, 40_0000000n]),
    ]);
    expect(positions).toHaveLength(1);
    expect(positions[0]).toMatchObject({ asset: XLM, amount: 40_0000000n, cost: 10_0000000n });
  });

  test("handles assets whose decimals differ from the quote's", () => {
    const [position] = buildPositions(
      [swap([USDC, OTHER], [10_0000000n, 2n * 10n ** 18n])],
      { decimals: { [OTHER]: 18 } },
    );
    expect(position?.paidPrice).toBe(5n * ONE);
  });

  test("weights the oracle price at planting by amount", () => {
    const [position] = buildPositions([
      swap([USDC, XLM], [1n, 300n], { referencePrice: 10n * ONE }),
      swap([USDC, XLM], [1n, 100n], { referencePrice: 30n * ONE }),
      swap([XLM, USDC], [200n, 1n], { referencePrice: 99n * ONE }),
    ]);
    expect(position?.entryPrice).toBe(15n * ONE);
  });

  test("has no entry price when one planting lacks its oracle price", () => {
    const [position] = buildPositions([
      swap([USDC, XLM], [1n, 300n], { referencePrice: 10n * ONE }),
      swap([USDC, XLM], [1n, 100n]),
    ]);
    expect(position?.entryPrice).toBeNull();
  });

  test("flags a position that sold more than its known plantings", () => {
    const [position] = buildPositions([
      swap([XLM, USDC], [50n, 10n]),
      swap([USDC, XLM], [10n, 100n]),
    ]);
    expect(position).toMatchObject({ amount: 100n, incomplete: true });
  });

  test("a swap that skips the quote asset leaves the bought asset without a cost", () => {
    const positions = buildPositions([
      swap([USDC, XLM], [10n, 100n], { referencePrice: ONE }),
      swap([XLM, OTHER], [40n, 7n]),
    ]);
    expect(positions).toMatchObject([
      { asset: XLM, amount: 60n, cost: 6n, incomplete: false },
      { asset: OTHER, amount: 7n, incomplete: true, entryPrice: null },
    ]);
  });

  test("orders swaps by ledger position, not by array order", () => {
    const buy = swap([USDC, XLM], [10n, 100n]);
    const sell = swap([XLM, USDC], [40n, 9n]);
    expect(buildPositions([sell, buy])).toMatchObject([{ amount: 60n, incomplete: false }]);
  });
});

const event = (ledger: number, to: string, path: string[], amounts: bigint[]) => ({
  id: `${(BigInt(ledger) << 32n).toString().padStart(19, "0")}-0000000004`,
  txHash: `tx${ledger}`,
  ledger,
  ledgerClosedAt: "2026-12-27T18:35:45Z",
  topic: [],
  value: xdr.ScVal.scvMap(
    [
      ["amounts", xdr.ScVal.scvVec(amounts.map((a) => nativeToScVal(a, { type: "i128" })))],
      ["path", xdr.ScVal.scvVec(path.map((p) => nativeToScVal(p, { type: "address" })))],
      ["to", nativeToScVal(to, { type: "address" })],
    ].map(
      ([key, val]) =>
        new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key as string), val: val as xdr.ScVal }),
    ),
  ),
});

/** Serves events in pages, the way Stellar RPC does. */
function fakeRpc(pages: ReturnType<typeof event>[][], oracle = fakeOracle(() => none()).server) {
  const requests: any[] = [];
  const latestLedger = 1000;
  const server = {
    ...oracle,
    async getHealth() {
      return { oldestLedger: 100, latestLedger };
    },
    async getEvents(request: any) {
      const index = requests.push(request) - 1;
      const last = index >= pages.length - 1;
      const ledger = last ? latestLedger : 200 + index;
      return {
        events: pages[index] ?? [],
        latestLedger,
        cursor: `${((BigInt(ledger) << 32n) + 5n).toString().padStart(19, "0")}-4294967295`,
      };
    },
  } as unknown as PositionsServer;
  return { server, requests };
}

describe("getSwaps", () => {
  test("keeps only the account's swaps, across every page", async () => {
    const { server, requests } = fakeRpc([
      [event(150, ALICE, [USDC, XLM], [1n, 2n]), event(151, BOB, [USDC, XLM], [3n, 4n])],
      [],
      [event(300, ALICE, [XLM, USDC], [1n, 1n])],
    ]);
    const { swaps, latestLedger } = await getSwaps(ALICE, { server });
    expect(swaps.map((s: Swap) => s.txHash)).toEqual(["tx150", "tx300"]);
    expect(swaps[0]).toMatchObject({
      path: [USDC, XLM],
      amounts: [1n, 2n],
      timestamp: 1_798_396_545,
    });
    expect(latestLedger).toBe(1000);
    expect(requests).toHaveLength(3);
  });

  test("works for a contract account", async () => {
    const { server } = fakeRpc([[event(151, BOB, [USDC, XLM], [3n, 4n])]]);
    expect((await getSwaps(BOB, { server })).swaps).toHaveLength(1);
  });

  test("starts from the requested ledger", async () => {
    const { server, requests } = fakeRpc([[]]);
    await getSwaps(ALICE, { server, fromLedger: 640 });
    expect(requests[0].startLedger).toBe(640);
  });

  test("refuses to skip ledgers the RPC no longer keeps", async () => {
    const { server } = fakeRpc([[]]);
    await expect(getSwaps(ALICE, { server, fromLedger: 50 })).rejects.toThrow(/no longer/);
  });

  test("rejects an invalid account", async () => {
    const { server } = fakeRpc([[]]);
    await expect(getSwaps("alice", { server })).rejects.toThrow(/account/);
  });
});

describe("getPositions", () => {
  test("merges stored history without counting a swap twice", async () => {
    const live = event(150, ALICE, [USDC, XLM], [10n, 100n]);
    const { server } = fakeRpc([[live]]);
    const stored: Swap = {
      id: live.id,
      txHash: live.txHash,
      timestamp: 1,
      path: [USDC, XLM],
      amounts: [10n, 100n],
      referencePrice: 7n * ONE,
    };
    const older: Swap = { ...stored, id: "0000000000000000001-0000000001", txHash: "old" };
    const positions = await getPositions(ALICE, { server, history: [stored, older] });
    expect(positions).toMatchObject([{ asset: XLM, amount: 200n, entryPrice: 7n * ONE }]);
  });

  test("asks the oracle for the price at planting when it was not stored", async () => {
    const { server: oracle } = fakeOracle(({ method }) =>
      method === "decimals" ? u32(14) : priceData(3n * ONE, 1n),
    );
    const { server } = fakeRpc([[event(150, ALICE, [USDC, XLM], [10n, 100n])]], oracle);
    expect(await getPositions(ALICE, { server })).toMatchObject([{ entryPrice: 3n * ONE }]);
  });

  test("leaves the entry price empty when the oracle has forgotten it", async () => {
    const { server: oracle } = fakeOracle(({ method }) =>
      method === "decimals" ? u32(14) : none(),
    );
    const { server } = fakeRpc([[event(150, ALICE, [USDC, XLM], [10n, 100n])]], oracle);
    expect(await getPositions(ALICE, { server })).toMatchObject([{ entryPrice: null }]);
  });
});
