export type WalletErrorCode =
  | "no-wallet"
  | "invalid-amount"
  | "insufficient-balance"
  | "quote-expired"
  | "minimum-too-low"
  | "price-moved"
  | "funding-failed"
  | "network";

/** Error with a stable code, so the app can explain it in the user's language. */
export class WalletError extends Error {
  constructor(
    readonly code: WalletErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "WalletError";
  }
}
