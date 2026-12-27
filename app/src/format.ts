/** Read an amount typed in es-CL ("1.250,75") or with a decimal point, as 7-decimal units. */
export function parseAmount(text: string): bigint | null {
  let value = text.trim();
  if (value.includes(",") || /^\d{1,3}(\.\d{3}){2,}$/.test(value)) {
    value = value.replaceAll(".", "").replace(",", ".");
  }
  const match = /^(\d+)(?:\.(\d{1,7}))?$/.exec(value);
  if (!match) return null;
  return BigInt(match[1]! + (match[2] ?? "").padEnd(7, "0"));
}

export function timeAgo(timestamp: number, now = Date.now() / 1000): string {
  const minutes = Math.floor((now - timestamp) / 60);
  if (minutes < 1) return "hace menos de 1 min";
  if (minutes < 60) return `hace ${minutes} min`;
  if (minutes < 48 * 60) return `hace ${Math.floor(minutes / 60)} h`;
  return `hace ${Math.floor(minutes / 1440)} días`;
}

export const formatDay = (timestamp: number) =>
  new Date(timestamp * 1000).toLocaleDateString("es-CL", { day: "numeric", month: "short" });

export const shortAccount = (account: string) => `${account.slice(0, 4)}…${account.slice(-4)}`;

const EXPERT = "https://stellar.expert/explorer/testnet";
export const txUrl = (hash: string) => `${EXPERT}/tx/${hash}`;
export const accountUrl = (account: string) =>
  `${EXPERT}/${account.startsWith("C") ? "contract" : "account"}/${account}`;
