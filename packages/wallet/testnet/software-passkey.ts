import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import type { WalletOptions } from "../src/index.js";

export const ORIGIN = "http://localhost";
const sha256 = (data: Buffer | string) => createHash("sha256").update(data).digest();

/**
 * Software authenticator for tests: a random P-256 key that answers WebAuthn requests.
 * `prompts` records what a person would have been asked to confirm.
 */
export function softwarePasskey() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const id = randomBytes(32).toString("base64url");
  const prompts: string[] = [];
  const clientData = (type: string, challenge: string) =>
    Buffer.from(JSON.stringify({ type, challenge, origin: ORIGIN, crossOrigin: false }));
  const base = { id, rawId: id, type: "public-key" as const, clientExtensionResults: {} };

  const webAuthn: NonNullable<WalletOptions["webAuthn"]> = {
    async startRegistration({ optionsJSON }) {
      prompts.push("create");
      return {
        ...base,
        response: {
          clientDataJSON: clientData("webauthn.create", optionsJSON.challenge).toString("base64url"),
          attestationObject: "",
          publicKey: publicKey.export({ format: "der", type: "spki" }).toString("base64url"),
          publicKeyAlgorithm: -7,
          transports: ["internal"],
        },
      };
    },
    async startAuthentication({ optionsJSON }) {
      prompts.push("sign");
      const client = clientData("webauthn.get", optionsJSON.challenge);
      // Flags 0x05: user present and user verified.
      const data = Buffer.concat([
        sha256(optionsJSON.rpId ?? "localhost"),
        Buffer.from([0x05, 0, 0, 0, 0]),
      ]);
      const signature = sign("sha256", Buffer.concat([data, sha256(client)]), privateKey);
      return {
        ...base,
        response: {
          clientDataJSON: client.toString("base64url"),
          authenticatorData: data.toString("base64url"),
          signature: signature.toString("base64url"),
        },
      };
    },
  };
  return { webAuthn, prompts };
}
