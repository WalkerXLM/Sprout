import { Address, scValToNative, xdr } from "@stellar/stellar-sdk";

export interface Env {
  /** Worker secret. Testnet key for Stellar Channels. */
  CHANNELS_API_KEY: string;
  /** The built app. */
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const CHANNELS_URL = "https://channels.openzeppelin.com/testnet";
const MAX_BODY = 50_000;

// Stellar Testnet only. Sources and checks: docs/testnet-readiness.md.
const ROUTER = "CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD";
const CATALOG = new Set([
  "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC", // XLM
  "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA", // USDC
]);
const ACCOUNT_WASM = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";

/** Why a sponsorship failed. The app pays the fee itself on "quota" and "unavailable". */
export type RelayError = "bad-request" | "not-allowed" | "quota" | "unavailable" | "rejected";

const fail = (status: number, error: RelayError) =>
  Response.json({ success: false, error }, { status });

/** Only Sprout's own operations are sponsored: a catalog swap or a new smart account. */
function isSponsored(func: xdr.HostFunction): boolean {
  if (func.type === "hostFunctionTypeInvokeContract") {
    const { contractAddress, functionName, args } = func.invokeContract;
    const path = args[2] && scValToNative(args[2]);
    return (
      Address.fromScAddress(contractAddress).toString() === ROUTER &&
      String(functionName) === "swap_exact_tokens_for_tokens" &&
      Array.isArray(path) &&
      path.every((token) => CATALOG.has(token))
    );
  }
  if (func.type === "hostFunctionTypeCreateContractV2") {
    const { executable } = func.createContractV2;
    return (
      executable.type === "contractExecutableWasm" &&
      Buffer.from(executable.wasmHash.toBytes()).toString("hex") === ACCOUNT_WASM
    );
  }
  return false;
}

async function relay(request: Request, env: Env, send: typeof fetch): Promise<Response> {
  if (request.method !== "POST") return fail(405, "bad-request");
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return fail(403, "not-allowed");
  }

  let func: string;
  let auth: string[];
  let allowed: boolean;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return fail(400, "bad-request");
    ({ func, auth } = JSON.parse(text));
    if (!Array.isArray(auth) || !auth.every((entry) => typeof entry === "string")) {
      return fail(400, "bad-request");
    }
    allowed = isSponsored(xdr.HostFunction.fromXDR(func, "base64"));
  } catch {
    return fail(400, "bad-request");
  }
  if (!allowed) return fail(403, "not-allowed");

  try {
    const response = await send(CHANNELS_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${env.CHANNELS_API_KEY}`,
      },
      body: JSON.stringify({ params: { func, auth } }),
    });
    const result = (await response.json()) as {
      success?: boolean;
      data?: { hash?: string; code?: string };
    };
    if (response.ok && result.success && result.data?.hash) {
      return Response.json({ success: true, hash: result.data.hash });
    }
    const code = result.data?.code;
    if (response.status === 429 || code === "FEE_LIMIT_EXCEEDED" || code === "POOL_CAPACITY") {
      return fail(502, "quota");
    }
    const refused = response.status === 401 || response.status === 403 || response.status >= 500;
    return fail(502, refused ? "unavailable" : "rejected");
  } catch {
    return fail(502, "unavailable");
  }
}

export async function handle(
  request: Request,
  env: Env,
  send: typeof fetch = fetch,
): Promise<Response> {
  return new URL(request.url).pathname === "/api/relay"
    ? relay(request, env, send)
    : env.ASSETS.fetch(request);
}

export default { fetch: (request: Request, env: Env) => handle(request, env) };
