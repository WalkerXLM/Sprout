import {
  type OraclePrice,
  type Position,
  type Swap,
  TESTNET,
  type Thresholds,
  getPositions,
  getPrice,
  getSwaps,
} from "sprout-growth";
import { useCallback, useEffect, useState } from "react";
import type { PlantLabels } from "./labels.js";
import { Plant } from "./plant.js";

const PRICE_INTERVAL = 60_000;
const SYMBOLS: Record<string, string> = { [TESTNET.xlm]: "XLM" };

export interface Prices {
  xlm: OraclePrice | null;
  usdc: OraclePrice | null;
}

/** Current oracle prices of XLM and USDC, read again every minute. */
export function usePrices(): Prices {
  const [prices, setPrices] = useState<Prices>({ xlm: null, usdc: null });
  useEffect(() => {
    let active = true;
    const latest = (symbol: string) => getPrice(symbol).catch(() => null);
    const read = async () => {
      const [xlm, usdc] = await Promise.all([latest("XLM"), latest("USDC")]);
      // After a failed read, keep the last price: it goes stale by its own timestamp.
      // The new object also renders again, so that staleness is noticed.
      if (active) setPrices((last) => ({ xlm: xlm ?? last.xlm, usdc: usdc ?? last.usdc }));
    };
    read();
    const timer = setInterval(read, PRICE_INTERVAL);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  return prices;
}

export type SwapLoader = (account: string) => Promise<{ swaps: Swap[]; latestLedger: number }>;

export interface AccountGarden {
  status: "loading" | "ready" | "error";
  positions: Position[];
  /** Newest first. */
  swaps: Swap[];
  reload: () => void;
}

/**
 * An account's positions, rebuilt from its swaps. `load` can return stored swaps too, to
 * go past what the RPC and the oracle remember. Keep it stable between renders.
 */
export function useAccountGarden(
  account: string | null,
  load: SwapLoader = getSwaps,
): AccountGarden {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<
    (Omit<AccountGarden, "reload"> & { account: string; version: number }) | null
  >(null);
  useEffect(() => {
    if (!account) return;
    let active = true;
    (async () => {
      const { swaps, latestLedger } = await load(account);
      // The swaps are at hand, so only the last ledger has to be read again.
      const positions = await getPositions(account, { history: swaps, fromLedger: latestLedger });
      const newestFirst = [...swaps].sort((a, b) => (a.id < b.id ? 1 : -1));
      if (active) {
        setResult({ account, version, status: "ready", positions, swaps: newestFirst });
      }
    })().catch(() => {
      if (active) {
        setResult({ account, version, status: "error", positions: [], swaps: [] });
      }
    });
    return () => {
      active = false;
    };
  }, [account, load, version]);
  const reload = useCallback(() => setVersion((n) => n + 1), []);
  // A result for another account must never be shown as this one's.
  // Nor an empty garden while reading again: the first planting may be on its way.
  const outdated = result?.version !== version && !result?.positions.length;
  if (!result || result.account !== account || outdated) {
    return { status: "loading", positions: [], swaps: [], reload };
  }
  return { ...result, reload };
}

export interface GardenPlant extends Position {
  id: string;
  symbol: string;
  price: OraclePrice | null;
  quotePrice: OraclePrice | null;
}

const short = (id: string) => `${id.slice(0, 4)}…${id.slice(-4)}`;

/** Join positions and prices. Assets without a known oracle symbol stay dormant. */
export const toPlants = (positions: readonly Position[], prices: Prices): GardenPlant[] =>
  positions.map((position) => ({
    ...position,
    id: position.asset,
    symbol: SYMBOLS[position.asset] ?? short(position.asset),
    price: position.asset === TESTNET.xlm ? prices.xlm : null,
    quotePrice: prices.usdc,
  }));

interface LookOptions {
  thresholds?: Partial<Thresholds>;
  maxAge?: number;
  labels?: Partial<PlantLabels>;
  locale?: string;
}

export interface GardenViewProps extends LookOptions {
  plants: readonly GardenPlant[];
  selected?: string;
  /** Makes each plant a button. */
  onSelect?: (id: string) => void;
}

/** A row of plants. Draws what it is given and reads nothing from the network. */
export function GardenView({ plants, selected, onSelect, ...look }: GardenViewProps) {
  return (
    <ul className="sprout-garden">
      {plants.map(({ id, symbol, amount, entryPrice, price, quotePrice }) => {
        const plant = (
          <Plant asset={symbol} {...{ amount, entryPrice, price, quotePrice }} {...look} />
        );
        return (
          <li key={id}>
            {onSelect ? (
              <button type="button" aria-pressed={id === selected} onClick={() => onSelect(id)}>
                {plant}
              </button>
            ) : (
              plant
            )}
          </li>
        );
      })}
    </ul>
  );
}

export interface GardenProps extends LookOptions {
  /** `G…` or `C…` testnet address. */
  account: string;
  /** Swaps stored earlier, with their oracle prices. See sprout-growth. */
  history?: readonly Swap[];
}

/** Every plant of an account. Read-only: it never signs or moves funds. */
export function Garden({ account, history, ...look }: GardenProps) {
  // The array may be a new one on every render, so depend on what is in it.
  const key = history?.map(({ id, referencePrice }) => `${id}:${referencePrice}`).join();
  const load = useCallback<SwapLoader>(
    async (id) => {
      const { swaps, latestLedger } = await getSwaps(id);
      const known = new Map([...swaps, ...(history ?? [])].map((swap) => [swap.id, swap]));
      return { swaps: [...known.values()], latestLedger };
    },
    [key],
  );
  const { status, positions } = useAccountGarden(account, load);
  const prices = usePrices();
  if (status === "loading") return <p role="status">Cargando el jardín…</p>;
  if (status === "error") {
    return <p role="alert">No pudimos leer esta cuenta en Stellar Testnet.</p>;
  }
  if (!positions.length) return <p>Este jardín está vacío.</p>;
  return <GardenView plants={toPlants(positions, prices)} {...look} />;
}
