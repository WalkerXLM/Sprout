import type { Quote, SproutWallet, WalletErrorCode } from "sprout-wallet";

export type { Quote };

/** What the app needs from sprout-wallet. Tests inject a fake one. */
export type Wallet = Pick<
  SproutWallet,
  "account" | "restore" | "create" | "fund" | "balance" | "quote" | "swap"
>;

/** The wallet code is large, so it loads apart from the first screen. */
export const loadWallet = async (): Promise<Wallet> => {
  // smart-account-kit expects Node's global Buffer, also while it loads.
  const { Buffer } = await import("buffer");
  globalThis.Buffer ??= Buffer as unknown as typeof globalThis.Buffer;
  const { SproutWallet } = await import("sprout-wallet");
  return new SproutWallet({ relayUrl: "/api/relay" });
};

export type Created = Awaited<ReturnType<Wallet["create"]>>;

const MESSAGES: Record<WalletErrorCode, string> = {
  "no-wallet": "Todavía no tienes un jardín en este navegador. Créalo con tu passkey.",
  "invalid-amount": "Ese monto es demasiado pequeño o no es válido. Prueba con otro.",
  "insufficient-balance": "El monto es mayor que tu saldo. No se hizo la operación.",
  "quote-expired": "La cotización venció antes de firmar. Revisa la nueva y vuelve a firmar.",
  "minimum-too-low":
    "El mínimo a recibir queda por debajo de la tolerancia máxima de 3 %. No se hizo la operación.",
  "price-moved":
    "La cotización se movió más que tu tolerancia. La operación no se hizo y tu saldo no cambió.",
  "funding-failed":
    "No pudimos enviarte los USDC de prueba. Tu jardín sigue creado: inténtalo otra vez en un momento.",
  network:
    "Stellar Testnet no confirmó la operación. Revisa tu saldo y tu historial antes de intentarlo de nuevo.",
};
const CANCELLED = "Cancelaste la passkey o se agotó el tiempo. No se firmó nada.";
const UNKNOWN = "Algo falló y no pudimos terminar. Revisa tu conexión e inténtalo otra vez.";

export function messageFor(error: unknown): string {
  for (let e = error; e instanceof Error || e instanceof DOMException; e = (e as Error).cause) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string" && Object.hasOwn(MESSAGES, code)) {
      return MESSAGES[code as WalletErrorCode];
    }
    if (e.name === "NotAllowedError" || e.message.includes("NotAllowedError")) return CANCELLED;
  }
  return UNKNOWN;
}
