import {
  Account,
  Asset,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Server, assembleTransaction } from "@stellar/stellar-sdk/rpc";
import {
  IndexedDBStorage,
  SmartAccountKit,
  type SmartAccountConfig,
  type StorageAdapter,
} from "smart-account-kit";
import { WalletError } from "./errors.js";
import {
  DEFAULT_SLIPPAGE_BPS,
  type Quote,
  address,
  assertCanSwap,
  countCalls,
  i128,
  invoke,
  minimumReceived,
  pathOf,
  swapCall,
} from "./swap.js";
import { TESTNET } from "./testnet.js";

/** Testnet USDC that a new wallet receives: 50 USDC. */
export const STARTER_USDC = 50_0000000n;
// Sold by the fee account to obtain the starter USDC; the rest pays network fees.
const STARTER_XLM = 200_0000000n;
const DEADLINE = 300;
// RouterInsufficientOutputAmount in the Soroswap router.
const INSUFFICIENT_OUTPUT = 507;

export interface FeeAccountStore {
  load(): string | null;
  save(secret: string): void;
}

export interface WalletOptions {
  storage?: StorageAdapter;
  /**
   * Keeps the testnet account that pays network fees. It is random, funded by Friendbot
   * and never holds the user's assets. Stellar Channels should replace it.
   */
  feeAccount?: FeeAccountStore;
  /**
   * Sprout relay that has Stellar Channels pay the network fee. Without it, or when its
   * quota runs out, the fee account pays.
   */
  relayUrl?: string;
  rpId?: string;
  allowedOrigins?: string[];
  /** Replaces the browser's WebAuthn in tests. */
  webAuthn?: SmartAccountConfig["webAuthn"];
}

const FEE_ACCOUNT_KEY = "sprout:testnet-fee-account";
const browserFeeAccount: FeeAccountStore = {
  load: () => localStorage.getItem(FEE_ACCOUNT_KEY),
  save: (secret) => localStorage.setItem(FEE_ACCOUNT_KEY, secret),
};

// Read-only simulations need a source account, but not one that exists.
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export interface Submitted {
  hash: string;
  /** True when Stellar Channels paid the network fee, false when the fee account did. */
  sponsored: boolean;
}

const now = () => Math.floor(Date.now() / 1000);

export class SproutWallet {
  private readonly server = new Server(TESTNET.rpcUrl);
  private readonly storage: StorageAdapter;
  private readonly feeAccount: FeeAccountStore;
  private readonly kit: SmartAccountKit;
  private readonly relayUrl: string | undefined;
  private payer: Keypair | null = null;

  constructor({ storage, feeAccount, relayUrl, ...webauthn }: WalletOptions = {}) {
    this.storage = storage ?? new IndexedDBStorage();
    this.feeAccount = feeAccount ?? browserFeeAccount;
    this.relayUrl = relayUrl;
    this.kit = new SmartAccountKit({
      rpcUrl: TESTNET.rpcUrl,
      networkPassphrase: Networks.TESTNET,
      accountWasmHash: TESTNET.accountWasmHash,
      webauthnVerifierAddress: TESTNET.webauthnVerifier,
      rpName: "Sprout",
      storage: this.storage,
      ...webauthn,
    });
  }

  /** Contract id (C…) of the connected wallet. */
  get account(): string | null {
    return this.kit.contractId ?? null;
  }

  /** Reconnect to the wallet last used in this browser, without a passkey prompt. */
  async restore(): Promise<string | null> {
    await this.kit.connectWallet();
    return this.account;
  }

  /** Create a passkey and its smart account. Asks for the passkey once. */
  async create(userName: string): Promise<Submitted & { account: string }> {
    // Start the passkey prompt first: browsers require it to follow the user's click.
    const wallet = await this.kit.createWallet("Sprout", userName, { autoSubmit: false });
    if (!wallet.relayerPayload) throw new WalletError("network", "The kit built no deployment");
    const { hash, ledger, sponsored } = await this.submitSponsored(
      xdr.HostFunction.fromXDR(wallet.relayerPayload.func, "base64"),
      wallet.relayerPayload.auth.map((entry) =>
        xdr.SorobanAuthorizationEntry.fromXDR(entry, "base64"),
      ),
    );
    // The kit only connects to wallets whose creation it can check on chain.
    await this.storage.update(wallet.credentialId, {
      deploymentStatus: "deployed",
      creationTransactionHash: hash,
      creationLedger: ledger,
    });
    await this.kit.connectWallet({
      contractId: wallet.contractId,
      credentialId: wallet.credentialId,
    });
    return { account: wallet.contractId, hash, sponsored };
  }

  /**
   * Send 50 testnet USDC to the wallet. The fee account buys them with Friendbot XLM and
   * transfers them, so the wallet's own swap history starts empty.
   */
  async fund(): Promise<{ hash: string }> {
    const account = this.requireAccount();
    const payer = await this.requirePayer();
    const usdc = new Asset("USDC", TESTNET.usdcIssuer);
    try {
      await this.send(payer, Operation.changeTrust({ asset: usdc }));
      const quote = await this.quote(TESTNET.xlm, TESTNET.usdc, STARTER_XLM);
      if (quote.minimum < STARTER_USDC) throw new Error("The pool returns too little USDC");
      await this.submit(swapCall(quote, payer.publicKey(), now() + DEADLINE));
      const { hash } = await this.submit(
        invoke(
          TESTNET.usdc,
          "transfer",
          address(payer.publicKey()),
          address(account),
          i128(STARTER_USDC),
        ),
      );
      return { hash };
    } catch (cause) {
      throw new WalletError("funding-failed", "Testnet funding failed", { cause });
    }
  }

  async balance(token: string): Promise<bigint> {
    return this.read(invoke(token, "balance", address(this.requireAccount())));
  }

  async quote(
    from: string,
    to: string,
    amountIn: bigint,
    slippageBps = DEFAULT_SLIPPAGE_BPS,
  ): Promise<Quote> {
    if (amountIn <= 0n) throw new WalletError("invalid-amount", "The amount must be positive");
    const amounts = await this.read<bigint[]>(
      invoke(TESTNET.router, "router_get_amounts_out", i128(amountIn), pathOf(from, to)),
    );
    const amountOut = amounts.at(-1) ?? 0n;
    const minimum = minimumReceived(amountOut, slippageBps);
    if (minimum <= 0n) throw new WalletError("invalid-amount", "The amount is too small");
    return { from, to, amountIn, amountOut, minimum, slippageBps, quotedAt: now() };
  }

  /** Sign a quote with the passkey and swap. */
  async swap(quote: Quote): Promise<Submitted> {
    const account = this.requireAccount();
    assertCanSwap(quote, await this.balance(quote.from), now());
    const func = swapCall(quote, account, now() + DEADLINE);
    try {
      const { auth } = await this.simulate(func);
      const signed: xdr.SorobanAuthorizationEntry[] = [];
      for (const entry of auth) {
        // Rule 0 is the account's default rule, which holds the passkey.
        const contextRuleIds = Array<number>(countCalls(entry.rootInvocation)).fill(0);
        signed.push(await this.kit.signAuthEntry(entry, { contextRuleIds }));
      }
      const { hash, sponsored } = await this.submitSponsored(func, signed);
      return { hash, sponsored };
    } catch (cause) {
      if (cause instanceof Error && cause.message.includes(`#${INSUFFICIENT_OUTPUT}`)) {
        throw new WalletError("price-moved", "The price moved past the tolerance", { cause });
      }
      throw cause;
    }
  }

  private requireAccount(): string {
    if (!this.account) throw new WalletError("no-wallet", "No wallet is connected");
    return this.account;
  }

  private async requirePayer(): Promise<Keypair> {
    if (this.payer) return this.payer;
    const saved = this.feeAccount.load();
    const payer = saved ? Keypair.fromSecret(saved) : Keypair.random();
    const exists = saved
      ? await this.server.getAccount(payer.publicKey()).then(() => true, () => false)
      : false;
    if (!exists) {
      const response = await fetch(`${TESTNET.friendbotUrl}?addr=${payer.publicKey()}`);
      if (!response.ok) {
        throw new WalletError("funding-failed", `Friendbot answered ${response.status}`);
      }
      this.feeAccount.save(payer.secret());
    }
    this.payer = payer;
    return payer;
  }

  private async build(operation: xdr.Operation) {
    const payer = await this.requirePayer();
    return new TransactionBuilder(await this.server.getAccount(payer.publicKey()), {
      fee: BASE_FEE,
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(operation)
      .setTimeout(60)
      .build();
  }

  private async simulate(func: xdr.HostFunction, source = NOBODY) {
    const transaction = new TransactionBuilder(new Account(source, "0"), {
      fee: BASE_FEE,
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.invokeHostFunction({ func, auth: [] }))
      .setTimeout(60)
      .build();
    const simulation = await this.server.simulateTransaction(transaction);
    if ("error" in simulation) throw new WalletError("network", simulation.error);
    if (!simulation.result) throw new WalletError("network", "The simulation returned nothing");
    return simulation.result;
  }

  private async read<T = bigint>(func: xdr.HostFunction): Promise<T> {
    return scValToNative((await this.simulate(func)).retval) as T;
  }

  /** Submit signed calls through the relay, or from the fee account if it can't pay. */
  private async submitSponsored(func: xdr.HostFunction, auth: xdr.SorobanAuthorizationEntry[]) {
    const hash = this.relayUrl ? await this.relay(this.relayUrl, func, auth) : null;
    return hash
      ? { ...(await this.waitFor(hash)), sponsored: true }
      : { ...(await this.submit(func, auth)), sponsored: false };
  }

  /** Returns null when the relay can't pay. Signed calls run once, so retrying is safe. */
  private async relay(
    url: string,
    func: xdr.HostFunction,
    auth: xdr.SorobanAuthorizationEntry[],
  ): Promise<string | null> {
    let result: { success?: boolean; hash?: string; error?: string };
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          func: func.toXDR("base64"),
          auth: auth.map((entry) => entry.toXDR("base64")),
        }),
      });
      result = await response.json();
    } catch {
      return null;
    }
    if (result.success && result.hash) return result.hash;
    if (result.error === "rejected") throw new WalletError("network", "The relay rejected the call");
    return null;
  }

  /** Submit a call. The fee account provides the sequence number and the fee. */
  private async submit(func: xdr.HostFunction, auth?: xdr.SorobanAuthorizationEntry[]) {
    const payer = await this.requirePayer();
    const entries = auth ?? (await this.simulate(func, payer.publicKey())).auth;
    const transaction = await this.build(Operation.invokeHostFunction({ func, auth: entries }));
    const simulation = await this.server.simulateTransaction(transaction);
    if ("error" in simulation) throw new WalletError("network", simulation.error);
    const ready = assembleTransaction(transaction, simulation).build();
    ready.sign(payer);
    return this.confirm(ready);
  }

  private async send(payer: Keypair, operation: xdr.Operation) {
    const transaction = await this.build(operation);
    transaction.sign(payer);
    return this.confirm(transaction);
  }

  private async confirm(transaction: Parameters<Server["sendTransaction"]>[0]) {
    const sent = await this.server.sendTransaction(transaction);
    if (sent.status !== "PENDING") {
      throw new WalletError("network", `The network answered ${sent.status}`);
    }
    return this.waitFor(sent.hash);
  }

  private async waitFor(hash: string) {
    const result = await this.server.pollTransaction(hash, { attempts: 40 });
    if (result.status !== "SUCCESS") {
      throw new WalletError("network", `Transaction ${hash} ended as ${result.status}`);
    }
    return { hash, ledger: result.ledger };
  }
}
