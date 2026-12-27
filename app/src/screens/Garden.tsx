import type { OraclePrice, PlantState } from "sprout-growth";
import { isStale } from "sprout-growth";
import {
  type AccountGarden,
  DEFAULT_LABELS,
  type GardenPlant,
  GardenView,
  PlantDrawing,
  type Prices,
  StateTag,
  changeTone,
  formatAmount,
  formatChange,
  formatPrice,
  readPlant,
} from "sprout-plants";
import { useState } from "react";
import type { Source } from "../App";
import { accountUrl, timeAgo } from "../format";
import { Link, navigate } from "../router";
import { Button, ErrorNote, External, Row } from "../ui";
import { Movements } from "./History";

export const LoadError = ({ reload }: { reload: () => void }) => (
  <ErrorNote
    action={
      <Button look="link" onClick={reload}>
        Reintentar
      </Button>
    }
  >
    No pudimos leer esta cuenta en Stellar Testnet. Revisa la dirección y tu conexión.
  </ErrorNote>
);

const sum = (values: (bigint | null)[]) =>
  values.reduce<bigint | null>((a, b) => (a === null || b === null ? null : a + b), 0n);

const usdc = (value: bigint | null) => (value === null ? "—" : formatAmount(value));

interface GardenProps {
  source: Source;
  garden: AccountGarden;
  plants: GardenPlant[];
  prices: Prices;
  /** USDC balance. Only known for the user's own garden. */
  balance?: bigint;
}

export function Garden({ source, garden, plants, prices, balance }: GardenProps) {
  const [picked, setPicked] = useState("");
  const { status, swaps, reload } = garden;
  const plant = plants.find(({ id }) => id === picked) ?? plants[0];
  const demo = source.kind === "demo";
  const ready = status === "ready";
  const total = ready ? sum(plants.map((item) => readPlant(item).value)) : null;
  const paid = sum(plants.map(({ cost }) => cost));
  const oracle: OraclePrice | null = demo ? (plants[0]?.price ?? null) : prices.xlm;
  const stale = isStale(oracle?.timestamp);

  return (
    <section className="page">
      <div className="hero">
        <h1>{source.kind === "own" ? "Tu jardín" : "Jardín"}</h1>
        <div className="hero__total">
          <p className="hint">Vale hoy</p>
          <p className="hero__value">
            {usdc(total)} <small>USDC</small>
          </p>
          <p className="hint">
            {ready && (plants.length ? `Pagaste ${usdc(paid)} USDC de testnet` : "Todavía no hay semillas")}
            {oracle && !stale && ` · Reflector, ${timeAgo(oracle.timestamp)}`}
          </p>
          {balance !== undefined && <p>Para plantar: {usdc(balance)} USDC</p>}
        </div>
      </div>

      {status === "error" && <LoadError reload={reload} />}
      {ready && plants.length > 0 && stale && (
        <div className="note" role="status">
          <span>
            <b>El precio de Reflector está atrasado.</b> Las plantas quedan dormidas hasta que llegue uno
            nuevo. Plantar y cosechar usan la cotización de Soroswap, no este precio.
          </span>
        </div>
      )}
      {status === "loading" && (
        <div role="status" className="skeleton">
          <PlantDrawing state="seed" dormant />
          Leyendo tus plantas en testnet…
        </div>
      )}
      {ready && !plants.length && (
        <div className="empty">
          <PlantDrawing state="sprout" />
          <h2>{source.kind === "own" ? "Tu jardín está vacío" : "Este jardín está vacío"}</h2>
          <p>
            {source.kind === "own"
              ? "Planta tu primera semilla en Stellar Testnet. El precio de Reflector dibuja cómo crece o se marchita."
              : "No vemos siembras de esta cuenta en los últimos 7 días, que es lo que recuerda testnet."}
          </p>
          {source.kind === "own" && balance === 0n && (
            <Link to="/fondear" className="button button--primary">
              Recibir USDC de prueba
            </Link>
          )}
        </div>
      )}

      {ready && plant && (
        <>
          <div className="garden">
            <div className="garden__main">
              <div className="card shelf">
                <div className="card__head">
                  <h2>{source.kind === "own" ? "Tu repisa" : "Repisa"}</h2>
                  <p className="hint">Toca una planta para verla</p>
                </div>
                <GardenView
                  plants={plants}
                  selected={plant.id}
                  onSelect={(id) => {
                    setPicked(id);
                    // Narrow screens have no room for the panel.
                    if (window.matchMedia?.("(max-width: 899px)").matches) navigate(`/planta/${id}`);
                  }}
                />
              </div>
              <ByState plants={plants} />
            </div>
            <div className="garden__side">
              <PlantDetail source={source} plant={plant} />
            </div>
          </div>
          {source.kind !== "view" && (
            <Link to="/plantar" className="button button--primary only-narrow">
              Plantar semilla
            </Link>
          )}
        </>
      )}
      {ready && swaps.length > 0 && (
        <div className="notebook">
          <div className="card__head">
            <h2 className="display">Cuaderno de campo</h2>
            <Link to="/historial" className="button button--link">
              Ver todo <span aria-hidden>→</span>
            </Link>
          </div>
          <Movements swaps={swaps.slice(0, 5)} />
        </div>
      )}
    </section>
  );
}

const ORDER: (PlantState | "dormant")[] = ["blooming", "growing", "sprout", "wilting", "rotten"];

/** How the garden's value splits between states. Dormant plants have no state to count. */
function ByState({ plants }: { plants: GardenPlant[] }) {
  const readings = plants.map((plant) => readPlant(plant));
  const parts = ORDER.map((state) => ({
    state,
    value: readings.reduce((n, r) => (r.state === state && r.value ? n + r.value : n), 0n),
  })).filter(({ value }) => value > 0n);
  if (parts.length < 2) return null;
  const dormant = readings.filter(({ state }) => !state).length;
  return (
    <div className="card">
      <div className="card__head">
        <h2>Por estado</h2>
        {dormant > 0 && <p className="hint">Sin contar {dormant === 1 ? "1 dormida" : `${dormant} dormidas`}</p>}
      </div>
      <div className="split" aria-hidden>
        {parts.map(({ state, value }) => (
          <span key={state} className={`split__${state}`} style={{ flexGrow: Number(value) }} />
        ))}
      </div>
      <ul className="legend">
        {parts.map(({ state, value }) => (
          <li key={state} className={`split__${state}`}>
            {DEFAULT_LABELS[state]} <b>{formatAmount(value)}</b> USDC
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlantDetail({ source, plant, heading: Heading = "h2" }: { source: Source; plant: GardenPlant; heading?: "h1" | "h2" }) {
  const { state, change, value, dormant } = readPlant(plant);
  const name = `${DEFAULT_LABELS.species}: ${DEFAULT_LABELS[state ?? "dormant"]}`;
  // An unknown token may use other decimals, so its numbers would be wrong.
  const known = plant.symbol === "XLM";
  return (
    <section className="card detail" aria-labelledby={`plant-${plant.id}`}>
      <div className="detail__art">
        <PlantDrawing
          state={state ?? "sprout"}
          dormant={!state}
          // The shelf beside this panel already names the drawing.
          label={Heading === "h1" ? name : undefined}
        />
      </div>
      <div className="detail__title">
        <Heading id={`plant-${plant.id}`}>{plant.symbol}</Heading>
        <StateTag state={state} />
      </div>
      <p className="hint">
        {DEFAULT_LABELS.species}
        {dormant === "price" && " · dormida porque no hay un precio reciente de Reflector"}
        {dormant === "entry" && " · dormida porque no conocemos el precio del día en que se plantó"}
      </p>
      <p className="detail__value">
        {usdc(value)} <small>USDC</small>{" "}
        <span className={`sprout-${changeTone(change)}`}>
          {change === null ? "— %" : formatChange(change)}
        </span>
      </p>
      {known && (
        <dl className="rows">
          <Row label="Cantidad">{formatAmount(plant.amount)} XLM</Row>
          <Row label="Precio al plantar (Reflector)">
            {plant.entryPrice === null ? "—" : `${formatPrice(plant.entryPrice)} USD`}
          </Row>
          <Row label="Precio actual (Reflector)">
            {dormant === "price" || !plant.price ? "—" : `${formatPrice(plant.price.price)} USD`}
          </Row>
          <Row label="Pagaste">{formatAmount(plant.cost)} USDC</Row>
          <Row label="Precio pagado por XLM">{formatPrice(plant.paidPrice)} USDC</Row>
        </dl>
      )}
      <p className="hint">
        El % compara precios de Reflector. Lo que pagaste sale del intercambio en Soroswap, y en testnet
        ese precio puede estar lejos del mercado.
      </p>
      {plant.incomplete && (
        <p className="hint">Falta parte del historial de esta planta: lo pagado puede no ser exacto.</p>
      )}
      <div className="actions">
        {known && source.kind !== "view" && (
          <Link to={`/cosechar/${plant.id}`} className="button button--ink">
            Cosechar
          </Link>
        )}
        {source.kind !== "demo" && <External href={accountUrl(source.account)}>Ver en stellar.expert</External>}
      </div>
    </section>
  );
}

export function PlantPage({ source, garden, plant }: { source: Source; garden: AccountGarden; plant?: GardenPlant }) {
  return (
    <section className="page page--narrow">
      <Link to="/jardin" className="button button--link">
        <span aria-hidden>←</span> Volver al jardín
      </Link>
      {plant ? (
        <PlantDetail source={source} plant={plant} heading="h1" />
      ) : (
        <>
          <h1>Tu planta</h1>
          {garden.status === "loading" && <p role="status">Leyendo tus plantas en testnet…</p>}
          {garden.status === "error" && <LoadError reload={garden.reload} />}
          {garden.status === "ready" && <p>No encontramos esa planta en este jardín.</p>}
        </>
      )}
    </section>
  );
}
