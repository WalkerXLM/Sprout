import { type OraclePrice, TESTNET, getSwaps } from "sprout-growth";
import { type AccountGarden, toPlants, useAccountGarden, usePrices } from "sprout-plants";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { demoPlants, demoSwaps } from "./demo";
import { recordSwap, syncHistory } from "./history";
import { navigate, usePath } from "./router";
import { Fund } from "./screens/Fund";
import { Garden, PlantPage } from "./screens/Garden";
import { History } from "./screens/History";
import { Onboarding } from "./screens/Onboarding";
import { Swap } from "./screens/Swap";
import { Button, Header, PriceBand } from "./ui";
import type { Created, Wallet } from "./wallet";

/** Whose garden is on screen. Only "own" can sign. */
export type Source = { kind: "own" | "view"; account: string } | { kind: "demo" };

export interface Balances {
  usdc: bigint;
  xlm: bigint;
}

const VIEW_KEY = "sprout:view";
const TITLES: Record<string, string> = {
  jardin: "Tu jardín",
  historial: "Historial",
  plantar: "Planta una semilla",
  cosechar: "Cosecha",
  fondear: "USDC de prueba",
  planta: "Tu planta",
};

export function App({ loadWallet }: { loadWallet: () => Promise<Wallet> }) {
  const [, page = "", param = ""] = usePath().split("/");
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [walletStatus, setWalletStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [own, setOwn] = useState<string | null>(null);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  // Null shows the user's own garden, if there is one.
  const [visiting, setVisiting] = useState<Source | null>(() => {
    const account = localStorage.getItem(VIEW_KEY);
    return account ? { kind: "view", account } : null;
  });

  useEffect(() => {
    let active = true;
    loadWallet()
      .then(async (loaded) => {
        const account = await loaded.restore().catch(() => null);
        if (!active) return;
        setWallet(loaded);
        setOwn(account);
        setWalletStatus("ready");
      })
      .catch(() => active && setWalletStatus("failed"));
    return () => {
      active = false;
    };
  }, [loadWallet]);

  const refreshBalances = useCallback(async () => {
    if (!wallet || !own) return;
    const [usdc, xlm] = await Promise.all([
      wallet.balance(TESTNET.usdc),
      wallet.balance(TESTNET.xlm),
    ]);
    setBalances({ usdc, xlm });
  }, [wallet, own]);
  useEffect(() => {
    refreshBalances().catch(() => {});
  }, [refreshBalances]);

  const source: Source | null = visiting ?? (own ? { kind: "own", account: own } : null);
  const account = source && source.kind !== "demo" ? source.account : null;
  const live = useAccountGarden(account, source?.kind === "own" ? syncHistory : getSwaps);
  const prices = usePrices();
  const demo = source?.kind === "demo";
  const garden: AccountGarden = useMemo(
    () => (demo ? { ...live, status: "ready", swaps: demoSwaps() } : live),
    [demo, live.status, live.swaps, live.positions, live.reload],
  );
  const plants = demo ? demoPlants() : toPlants(garden.positions, prices);

  const visit = (next: Source | null) => {
    if (next?.kind === "view") localStorage.setItem(VIEW_KEY, next.account);
    else localStorage.removeItem(VIEW_KEY);
    setVisiting(next);
    navigate("/jardin");
  };

  // Someone who already has a garden lands in it.
  const landed = useRef(false);
  useEffect(() => {
    if (landed.current || walletStatus === "loading") return;
    landed.current = true;
    if (source && page === "") navigate("/jardin");
  });

  const main = useRef<HTMLElement>(null);
  const firstPage = useRef(true);
  useEffect(() => {
    document.title = `${TITLES[page] ?? "Tu jardín en Stellar"} · Sprout (testnet)`;
    if (firstPage.current) {
      firstPage.current = false;
      return;
    }
    scrollTo?.(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [page, param]);

  const afterSwap = async (hash: string, price: OraclePrice | null) => {
    if (!own) return;
    refreshBalances().catch(() => {});
    await recordSwap(own, hash, price);
    live.reload();
  };

  const swapProps = {
    wallet: source?.kind === "own" ? wallet : null,
    walletStatus,
    demo,
    balances,
    price: prices.xlm,
    onDone: afterSwap,
    onFailed: () => refreshBalances().catch(() => {}),
  };
  const waiting = !source && walletStatus === "loading" && page !== "";
  const plant = plants.find(({ id }) => id === param);

  let screen;
  if (waiting) {
    screen = (
      <section className="page">
        <h1>Tu jardín</h1>
        <p role="status">Buscando tu jardín en este navegador…</p>
      </section>
    );
  } else if (page === "plantar") {
    screen = <Swap key="plantar" {...swapProps} />;
  } else if (page === "cosechar" && source) {
    screen = <Swap key={`cosechar/${param}`} {...swapProps} harvest plant={plant} loading={garden.status === "loading"} />;
  } else if (page === "fondear" && own && wallet) {
    screen = (
      <Fund wallet={wallet} created={created} balance={balances?.usdc ?? null} onFunded={refreshBalances} />
    );
  } else if (page === "historial" && source) {
    screen = <History garden={garden} demo={demo} />;
  } else if (page === "planta" && source) {
    screen = <PlantPage source={source} garden={garden} plant={plant} />;
  } else if (page === "jardin" && source) {
    screen = (
      <Garden source={source} garden={garden} plants={plants} prices={prices} balance={source.kind === "own" ? balances?.usdc : undefined} />
    );
  } else {
    screen = (
      <Onboarding
        own={own}
        wallet={wallet}
        walletStatus={walletStatus}
        onCreated={(result) => {
          localStorage.removeItem(VIEW_KEY);
          setVisiting(null);
          setBalances(null);
          setOwn(result.account);
          setCreated(result);
          navigate("/fondear");
        }}
        onVisit={visit}
      />
    );
  }

  return (
    <>
      <a className="skip" href="#main">
        Saltar al contenido
      </a>
      <Header
        source={source}
        own={own}
        onLeave={() => {
          localStorage.removeItem(VIEW_KEY);
          setVisiting(null);
          navigate("/");
        }}
      />
      <PriceBand xlm={prices.xlm} />
      {source && source.kind !== "own" && (
        <div className="notice">
          <span>
            {demo
              ? "Demostración: estos datos son inventados."
              : "Solo lectura: miras un jardín por su dirección."}
          </span>
          <Button
            look="link"
            onClick={() => {
              localStorage.removeItem(VIEW_KEY);
              setVisiting(null);
              navigate(own ? "/jardin" : "/");
            }}
          >
            Salir
          </Button>
        </div>
      )}
      <main id="main" ref={main} tabIndex={-1}>
        {screen}
      </main>
    </>
  );
}
