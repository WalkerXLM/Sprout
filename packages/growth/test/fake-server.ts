import { nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { ReflectorServer } from "../src/reflector.js";

type Call = { method: string; args: unknown[] };

/** Answers oracle simulations with real XDR, from plain JavaScript values. */
export function fakeOracle(answer: (call: Call) => unknown) {
  const calls: Call[] = [];
  const server = {
    async simulateTransaction(tx: any) {
      const invocation = tx.operations[0].func.value ?? tx.operations[0].func.invokeContract();
      const read = (key: string) =>
        typeof invocation[key] === "function" ? invocation[key]() : invocation[key];
      const call = {
        method: String(read("functionName")),
        args: read("args").map((arg: xdr.ScVal) => scValToNative(arg)),
      };
      calls.push(call);
      const value = answer(call);
      if (value instanceof Error) return { error: value.message };
      return { result: { retval: value as xdr.ScVal } };
    },
  } as unknown as ReflectorServer;
  return { server, calls };
}

export const priceData = (price: bigint, timestamp: bigint) =>
  nativeToScVal(
    { price, timestamp },
    { type: { price: ["symbol", "i128"], timestamp: ["symbol", "u64"] } },
  );
export const u32 = (value: number) => nativeToScVal(value, { type: "u32" });
export const none = () => xdr.ScVal.scvVoid();
