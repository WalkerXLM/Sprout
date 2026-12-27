// Runs against live Stellar Testnet with a software passkey.
import { MemoryStorage } from "smart-account-kit";
import { expect, test } from "vitest";
import { STARTER_USDC, SproutWallet, TESTNET } from "../src/index.js";
import { ORIGIN, softwarePasskey } from "./software-passkey.js";

test("sign up, fund, plant and harvest", { timeout: 180_000 }, async () => {
  const { webAuthn, prompts } = softwarePasskey();
  let secret: string | null = null;
  const options = {
    storage: new MemoryStorage(),
    feeAccount: { load: () => secret, save: (value: string) => void (secret = value) },
    rpId: "localhost",
    allowedOrigins: [ORIGIN],
    webAuthn,
  };
  const wallet = new SproutWallet(options);
  const { account } = await wallet.create("test");
  expect(account).toMatch(/^C[A-Z2-7]{55}$/);
  expect(prompts).toEqual(["create"]);

  await wallet.fund();
  expect(await wallet.balance(TESTNET.usdc)).toBe(STARTER_USDC);
  expect(await wallet.balance(TESTNET.xlm)).toBe(0n);

  // A minimum above what the pool pays must fail and change nothing.
  const fair = await wallet.quote(TESTNET.usdc, TESTNET.xlm, 5_0000000n);
  const tooHigh = { ...fair, minimum: fair.amountOut * 2n };
  await expect(wallet.swap(tooHigh)).rejects.toMatchObject({ code: "price-moved" });
  expect(await wallet.balance(TESTNET.usdc)).toBe(STARTER_USDC);
  expect(prompts).toEqual(["create"]);

  await wallet.swap(await wallet.quote(TESTNET.usdc, TESTNET.xlm, 5_0000000n));
  expect(prompts).toEqual(["create", "sign"]);
  const xlm = await wallet.balance(TESTNET.xlm);
  expect(xlm).toBeGreaterThanOrEqual(fair.minimum);
  expect(await wallet.balance(TESTNET.usdc)).toBe(STARTER_USDC - 5_0000000n);

  // The same browser reconnects without asking for the passkey.
  const reopened = new SproutWallet(options);
  expect(await reopened.restore()).toBe(account);
  expect(prompts).toEqual(["create", "sign"]);

  await reopened.swap(
    await reopened.quote(TESTNET.xlm, TESTNET.usdc, xlm / 2n),
  );
  expect(await reopened.balance(TESTNET.xlm)).toBe(xlm - xlm / 2n);
});
