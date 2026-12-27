// End-to-end check on Stellar Testnet: create a passkey smart account (C…), fund it
// with Friendbot XLM, then harvest and plant through Soroswap with passkey signatures.
//
// The passkey here is a software P-256 key that answers WebAuthn requests, so the
// script runs unattended. The contracts verify it exactly like a device passkey, but it
// does not prove that a person confirmed anything. Keys are random and never stored.
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import {
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Server, assembleTransaction } from "@stellar/stellar-sdk/rpc";
import { MemoryStorage, SmartAccountKit } from "smart-account-kit";

const RPC = "https://soroban-testnet.stellar.org";
const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const ROUTER = "CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD";
const ACCOUNT_WASM = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
const WEBAUTHN_VERIFIER = "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F";
const ORIGIN = "http://localhost";
const SLIPPAGE_BPS = 100n; // 1%

const sha256 = (data) => createHash("sha256").update(data).digest();
const b64 = (data) => Buffer.from(data).toString("base64url");
const server = new Server(RPC);

/** Minimal software authenticator with the interface Smart Account Kit expects. */
function softwarePasskey() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const [x, y] = [Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")];
  const id = randomBytes(32);
  const clientData = (type, challenge) =>
    Buffer.from(JSON.stringify({ type, challenge, origin: ORIGIN, crossOrigin: false }));
  // Flags: user present and user verified; 0x40 adds the credential.
  const authData = (rpId, flags, extra = Buffer.alloc(0)) =>
    Buffer.concat([sha256(rpId), Buffer.from([flags, 0, 0, 0, 0]), extra]);

  return {
    async startRegistration({ optionsJSON }) {
      const cose = Buffer.concat([
        Buffer.from("a5010203262001215820", "hex"), x, Buffer.from("225820", "hex"), y,
      ]);
      const credential = Buffer.concat([Buffer.alloc(16), Buffer.from([0, id.length]), id, cose]);
      const data = authData(optionsJSON.rp.id, 0x45, credential);
      const attestation = Buffer.concat([
        Buffer.from("a363666d74646e6f6e656761747453746d74a068617574684461746158", "hex"),
        Buffer.from([data.length]), data,
      ]);
      return {
        id: b64(id), rawId: b64(id), type: "public-key", clientExtensionResults: {},
        response: {
          clientDataJSON: b64(clientData("webauthn.create", optionsJSON.challenge)),
          attestationObject: b64(attestation),
          authenticatorData: b64(data),
          publicKey: b64(publicKey.export({ format: "der", type: "spki" })),
          publicKeyAlgorithm: -7,
          transports: ["internal"],
        },
      };
    },
    async startAuthentication({ optionsJSON }) {
      const client = clientData("webauthn.get", optionsJSON.challenge);
      const data = authData(optionsJSON.rpId, 0x05);
      const signature = sign("sha256", Buffer.concat([data, sha256(client)]), privateKey);
      return {
        id: b64(id), rawId: b64(id), type: "public-key", clientExtensionResults: {},
        response: {
          clientDataJSON: b64(client), authenticatorData: b64(data), signature: b64(signature),
        },
      };
    },
  };
}

async function simulate(func, source) {
  const tx = new TransactionBuilder(await server.getAccount(source), {
    fee: BASE_FEE, networkPassphrase: Networks.TESTNET,
  }).addOperation(Operation.invokeHostFunction({ func, auth: [] })).setTimeout(60).build();
  const result = await server.simulateTransaction(tx);
  if (result.error) throw new Error(result.error);
  return result.result;
}

/** Submit a call and its signed authorizations; `payer` only provides sequence and fees. */
async function submit(func, auth, payer) {
  const tx = new TransactionBuilder(await server.getAccount(payer.publicKey()), {
    fee: BASE_FEE, networkPassphrase: Networks.TESTNET,
  }).addOperation(Operation.invokeHostFunction({ func, auth })).setTimeout(60).build();
  const simulation = await server.simulateTransaction(tx);
  if (simulation.error) throw new Error(simulation.error);
  const ready = assembleTransaction(tx, simulation).build();
  ready.sign(payer);
  const sent = await server.sendTransaction(ready);
  if (sent.status !== "PENDING") throw new Error(`Rejected: ${JSON.stringify(sent.errorResult ?? sent.status)}`);
  const done = await server.pollTransaction(sent.hash, { attempts: 40 });
  if (done.status !== "SUCCESS") throw new Error(`Transaction ${sent.hash}: ${done.status}`);
  return { hash: sent.hash, ledger: done.ledger };
}

const call = (id, method, ...args) =>
  new Contract(id).call(method, ...args).body.value.hostFunction;
const i128 = (value) => nativeToScVal(value, { type: "i128" });
const path = (...ids) => xdr.ScVal.scvVec(ids.map((id) => Address.fromString(id).toScVal()));

const payer = Keypair.random();
const passkey = softwarePasskey();
const storage = new MemoryStorage();
const kit = new SmartAccountKit({
  rpcUrl: RPC, networkPassphrase: Networks.TESTNET, accountWasmHash: ACCOUNT_WASM,
  webauthnVerifierAddress: WEBAUTHN_VERIFIER, rpId: "localhost", rpName: "Sprout",
  allowedOrigins: [ORIGIN], webAuthn: passkey, storage,
});
const link = ({ hash }) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
const balance = async (token) =>
  scValToNative((await simulate(call(token, "balance", Address.fromString(kit.contractId).toScVal()), payer.publicKey())).retval);

// The account checks one context rule per authorized call: the swap and the token
// transfer inside it. Rule 0 is the default rule, which holds the passkey.
const calls = (invocation) =>
  1 + invocation.subInvocations.reduce((total, child) => total + calls(child), 0);

async function swap(from, to, amount, { tamper = false } = {}) {
  const quote = scValToNative((await simulate(call(ROUTER, "router_get_amounts_out", i128(amount), path(from, to)), payer.publicKey())).retval);
  const minimum = (quote.at(-1) * (10_000n - SLIPPAGE_BPS)) / 10_000n;
  const deadline = nativeToScVal(BigInt(Math.floor(Date.now() / 1000) + 300), { type: "u64" });
  const func = call(ROUTER, "swap_exact_tokens_for_tokens", i128(amount), i128(minimum), path(from, to), Address.fromString(kit.contractId).toScVal(), deadline);
  const { auth } = await simulate(func, payer.publicKey());
  const signed = [];
  for (const entry of auth) {
    const contextRuleIds = Array(calls(entry.rootInvocation)).fill(0);
    signed.push(await kit.signAuthEntry(entry, { contextRuleIds }));
  }
  // The passkey signed the minimum it was shown, so a lower one must be refused.
  const args = [i128(amount), i128(tamper ? 1n : minimum), path(from, to), Address.fromString(kit.contractId).toScVal(), deadline];
  return submit(tamper ? call(ROUTER, "swap_exact_tokens_for_tokens", ...args) : func, signed, payer);
}

const funded = await fetch(`https://friendbot.stellar.org?addr=${payer.publicKey()}`);
if (!funded.ok) throw new Error(`Friendbot: ${funded.status}`);

const wallet = await kit.createWallet("Sprout", "verify", { autoSubmit: false });
const { func, auth } = wallet.relayerPayload;
const created = await submit(
  xdr.HostFunction.fromXDR(func, "base64"),
  auth.map((entry) => xdr.SorobanAuthorizationEntry.fromXDR(entry, "base64")),
  payer,
);
console.log("smart account:", wallet.contractId);
console.log("created:", link(created));
// The kit only connects to wallets whose creation it can check on chain.
await storage.update(wallet.credentialId, {
  deploymentStatus: "deployed",
  creationTransactionHash: created.hash,
  creationLedger: created.ledger,
});
await kit.connectWallet({ contractId: wallet.contractId, credentialId: wallet.credentialId });

const funding = await kit.fundWallet(XLM);
if (!funding.success) throw new Error(funding.error.message);
console.log("funded with XLM:", link(funding));

console.log("harvest XLM -> USDC:", link(await swap(XLM, USDC, 100_0000000n)));
console.log("plant USDC -> XLM:", link(await swap(USDC, XLM, 5_0000000n)));
const refused = await swap(USDC, XLM, 5_0000000n, { tamper: true }).then(() => false, (error) => /Auth/.test(error.message));
if (!refused) throw new Error("A swap that the passkey did not sign was accepted");
console.log("swap changed after signing: refused");
console.log("balances:", { USDC: await balance(USDC), XLM: await balance(XLM) });
