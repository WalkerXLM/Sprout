import { type Swap, TESTNET } from "sprout-growth";
import { type AccountGarden, formatAmount, formatPrice } from "sprout-plants";
import { useState } from "react";
import { formatDay } from "../format";
import { TxLink } from "../ui";
import { LoadError } from "./Garden";

const { usdc, xlm } = TESTNET;

/** What a swap means in the garden. Swaps of other tokens keep their plain name. */
function describe({ path, amounts }: Swap) {
  const [sold, bought] = [path[0], path.at(-1)];
  const [paid = 0n, received = 0n] = [amounts[0], amounts.at(-1)];
  if (sold === usdc && bought === xlm) return { gesture: "Plantar", dollars: paid, units: received };
  if (sold === xlm && bought === usdc) return { gesture: "Cosechar", dollars: received, units: paid };
  return { gesture: "Intercambio", dollars: null, units: null };
}

export function Movements({ swaps }: { swaps: readonly Swap[] }) {
  return (
    <table className="movements">
      <thead>
        <tr>
          <th scope="col">Fecha</th>
          <th scope="col">Gesto</th>
          <th scope="col">Activo</th>
          <th scope="col">Monto</th>
          <th scope="col">Precio del intercambio</th>
          <th scope="col">Transacción</th>
        </tr>
      </thead>
      <tbody>
        {swaps.map((swap) => {
          const { gesture, dollars, units } = describe(swap);
          return (
            <tr key={swap.id}>
              <td>{formatDay(swap.timestamp)}</td>
              <td>{gesture}</td>
              <td>{units === null ? "Otro activo" : `${formatAmount(units)} XLM`}</td>
              <td>{dollars === null ? "—" : `${formatAmount(dollars)} USDC`}</td>
              <td>{dollars === null || !units ? "—" : `${formatPrice((dollars * 10n ** 14n) / units)} USDC`}</td>
              <td>{swap.txHash ? <TxLink hash={swap.txHash} /> : "Ejemplo"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const FILTERS = { Todas: "", Plantaciones: "Plantar", Cosechas: "Cosechar" } as const;

export function History({ garden, demo }: { garden: AccountGarden; demo: boolean }) {
  const [filter, setFilter] = useState<keyof typeof FILTERS>("Todas");
  const { status, swaps, reload } = garden;
  const shown = swaps.filter((swap) => !FILTERS[filter] || describe(swap).gesture === FILTERS[filter]);
  return (
    <section className="page">
      <div className="hero">
        <h1>Historial</h1>
        {status === "ready" && (
          <div className="hero__total">
            <p className="hero__value">{swaps.length}</p>
            <p className="hint">{swaps.length === 1 ? "movimiento" : "movimientos"} en testnet</p>
          </div>
        )}
      </div>
      {status === "loading" && <p role="status">Leyendo tus movimientos en testnet…</p>}
      {status === "error" && <LoadError reload={reload} />}
      {status === "ready" && (
        <>
          <div className="tabs" role="group" aria-label="Filtrar movimientos">
            {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((name) => (
              <button key={name} type="button" aria-pressed={name === filter} onClick={() => setFilter(name)}>
                {name}
              </button>
            ))}
          </div>
          {shown.length ? <Movements swaps={shown} /> : <p>No hay movimientos que mostrar.</p>}
          {!demo && (
            <p className="hint">
              Testnet solo recuerda unos 7 días. Lo que haces en tu propio jardín queda guardado en este
              navegador, y no aparece en otros dispositivos.
            </p>
          )}
        </>
      )}
    </section>
  );
}
