import { Address, Keypair, Operation, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { describe, expect, test } from "vitest";
import { type Env, handle } from "../src/index.js";

const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const OTHER = "CBQJ34WEV2SMJFHXKG6UDBMWBYFWNEX6XXPVRAJSWUZMLRPARDWEEDVL";
const ROUTER = "CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD";
const ACCOUNT = "CCNWMFWJ7V4N24YEPHQEPUTSZIKMSIZTIY7M62DIPU6FTJYKLP77OZ26";
const WASM = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
const KEY = "test-key";
const ORIGIN = "https://sprout.example.workers.dev";

const funcOf = (operation: xdr.Operation) =>
  (operation.body as any).invokeHostFunctionOp.hostFunction.toXDR("base64") as string;
const invoke = (contract: string, method: string, path = [USDC, XLM]) =>
  funcOf(
    Operation.invokeContractFunction({
      contract,
      function: method,
      args: [
        nativeToScVal(5n, { type: "i128" }),
        nativeToScVal(1n, { type: "i128" }),
        xdr.ScVal.scvVec(path.map((id) => Address.fromString(id).toScVal())),
        Address.fromString(ACCOUNT).toScVal(),
        nativeToScVal(1n, { type: "u64" }),
      ],
    }),
  );
const deploy = (wasm: string) =>
  funcOf(
    Operation.createCustomContract({
      address: Address.fromString(Keypair.random().publicKey()),
      wasmHash: Buffer.from(wasm, "hex"),
      salt: Buffer.alloc(32),
    }),
  );
const swap = invoke(ROUTER, "swap_exact_tokens_for_tokens");

function setup(reply: () => Response = () => Response.json({ success: true, data: { hash: "abc" } })) {
  const sent: { url: string; init: RequestInit }[] = [];
  const env: Env = {
    CHANNELS_API_KEY: KEY,
    ASSETS: { fetch: async () => new Response("page") },
  };
  const send = (async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return reply();
  }) as unknown as typeof fetch;
  const post = (body: unknown, headers: Record<string, string> = { origin: ORIGIN }) =>
    handle(
      new Request(`${ORIGIN}/api/relay`, { method: "POST", headers, body: JSON.stringify(body) }),
      env,
      send,
    );
  return { env, send, sent, post };
}

describe("relay", () => {
  test("sponsors a Soroswap swap and keeps the key on the server", async () => {
    const { post, sent } = setup();
    const response = await post({ func: swap, auth: ["AAAA"] });
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ success: true, hash: "abc" });
    expect(text).not.toContain(KEY);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe("https://channels.openzeppelin.com/testnet");
    expect(new Headers(sent[0]?.init.headers).get("authorization")).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(String(sent[0]?.init.body))).toEqual({
      params: { func: swap, auth: ["AAAA"] },
    });
  });

  test("sponsors the creation of a Sprout smart account", async () => {
    const { post, sent } = setup();
    expect((await post({ func: deploy(WASM), auth: ["AAAA"] })).status).toBe(200);
    expect(sent).toHaveLength(1);
  });

  test.each([
    ["another contract", invoke(OTHER, "swap_exact_tokens_for_tokens")],
    ["another router function", invoke(ROUTER, "add_liquidity")],
    ["a token outside the catalog", invoke(ROUTER, "swap_exact_tokens_for_tokens", [USDC, OTHER])],
    ["another contract's code", deploy("00".repeat(32))],
  ])("refuses to pay for %s", async (_, func) => {
    const { post, sent } = setup();
    expect((await post({ func, auth: [] })).status).toBe(403);
    expect(sent).toHaveLength(0);
  });

  test.each([{}, { func: "not xdr", auth: [] }, { func: swap }, { func: swap, auth: [1] }, null])(
    "rejects the malformed body %j",
    async (body) => {
      const { post, sent } = setup();
      expect((await post(body)).status).toBe(400);
      expect(sent).toHaveLength(0);
    },
  );

  test("refuses calls from other sites", async () => {
    const { post, sent } = setup();
    expect((await post({ func: swap, auth: [] }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post({ func: swap, auth: [] }, {})).status).toBe(403);
    expect(sent).toHaveLength(0);
  });

  test.each([
    [429, {}, "quota"],
    [400, { data: { code: "FEE_LIMIT_EXCEEDED" } }, "quota"],
    [503, { data: { code: "POOL_CAPACITY" } }, "quota"],
    [401, { message: `bad ${KEY}` }, "unavailable"],
    [400, { data: { code: "SIMULATION_FAILED" } }, "rejected"],
  ])("answers a %s from Channels without leaking details", async (status, body, error) => {
    const { post } = setup(() => Response.json({ success: false, ...body }, { status }));
    const response = await post({ func: swap, auth: [] });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ success: false, error });
  });

  test("answers when Channels cannot be reached", async () => {
    const { post } = setup(() => {
      throw new TypeError("network");
    });
    expect(await (await post({ func: swap, auth: [] })).json()).toEqual({
      success: false,
      error: "unavailable",
    });
  });

  test("serves the app for every other path", async () => {
    const { env, send } = setup();
    const response = await handle(new Request(`${ORIGIN}/jardin`), env, send);
    expect(await response.text()).toBe("page");
  });

  test("only accepts POST on the relay", async () => {
    const { env, send } = setup();
    expect((await handle(new Request(`${ORIGIN}/api/relay`), env, send)).status).toBe(405);
  });
});
