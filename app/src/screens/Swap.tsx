import { type OraclePrice, TESTNET, isStale } from "sprout-growth";
import { type GardenPlant, PlantDrawing, formatAmount, formatPrice, readPlant } from "sprout-plants";
import { useEffect, useRef, useState } from "react";
import type { Balances } from "../App";
import { parseAmount, timeAgo } from "../format";
import { Link } from "../router";
import { Button, ErrorNote, FeeNotice, Row, TxLink } from "../ui";
import { type Quote, type Wallet, messageFor } from "../wallet";

const RISK_KEY = "sprout:risk";
const TOLERANCES = [50, 100, 300];
const QUOTE_LIFETIME = 60;
const REFRESH = 25_000;
const seconds = () => Math.floor(Date.now() / 1000);
const percent = (bps: number) => `${String(bps / 100).replace(".", ",")} %`;

interface SwapProps {
  /** Null when this garden cannot sign. */
  wallet: Wallet | null;
  walletStatus: "loading" | "ready" | "failed";
  demo: boolean;
  balances: Balances | null;
  /** Current oracle price of XLM. */
  price: OraclePrice | null;
  harvest?: boolean;
  plant?: GardenPlant;
  loading?: boolean;
  onDone: (hash: string, price: OraclePrice | null) => Promise<void>;
  onFailed: () => void;
}

/** Quote for the amount on screen. Read again before it expires, and dropped if it does. */
function useQuote(
  wallet: Wallet | null,
  [from, to]: readonly [string, string],
  amount: bigint | null,
  slippage: number,
  paused: boolean,
) {
  const key = `${from}:${amount}:${slippage}`;
  const [state, setState] = useState<{ key: string; quote: Quote | null; error: string } | null>(null);
  useEffect(() => {
    if (!wallet || !amount || paused) return;
    let active = true;
    const read = async () => {
      try {
        const quote = await wallet.quote(from, to, amount, slippage);
        if (active) setState({ key, quote, error: "" });
      } catch (cause) {
        if (!active) return;
        setState((last) =>
          last?.key === key && last.quote && seconds() - last.quote.quotedAt < QUOTE_LIFETIME
            ? last
            : { key, quote: null, error: messageFor(cause) },
        );
      }
    };
    const first = setTimeout(read, 300);
    const timer = setInterval(read, REFRESH);
    return () => {
      active = false;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [wallet, key, paused]);
  // A quote for another amount or tolerance must never be signed.
  return state?.key === key ? state : { quote: null, error: "" };
}

export function Swap(props: SwapProps) {
  const [accepted, setAccepted] = useState(() => localStorage.getItem(RISK_KEY) === "1");
  // Harvesting all of a plant removes it from the garden, but not from this screen.
  const last = useRef(props.plant);
  if (props.plant) last.current = props.plant;
  const plant = last.current;
  if (props.harvest && !plant) {
    return (
      <section className="page">
        <h1>Cosecha</h1>
        <p role="status">
          {props.loading ? "Leyendo tus plantas en testnet…" : "No encontramos esa planta en este jardín."}
        </p>
        <Link to="/jardin" className="button button--link">
          Volver al jardín
        </Link>
      </section>
    );
  }
  if (!props.harvest && !accepted) {
    return (
      <RiskNotice
        onAccept={() => {
          localStorage.setItem(RISK_KEY, "1");
          setAccepted(true);
        }}
      />
    );
  }
  return <SwapForm {...props} plant={plant} />;
}

function RiskNotice({ onAccept }: { onAccept: () => void }) {
  return (
    <section className="page page--narrow">
      <h1>Antes de plantar</h1>
      <ul className="points">
        <li>
          <b>Puedes perder.</b> El precio de XLM sube y baja. Una planta marchita o podrida es una pérdida de
          verdad, no un adorno.
        </li>
        <li>
          <b>Esto es una prueba.</b> Todo ocurre en Stellar Testnet, con activos que no tienen valor real.
        </li>
        <li>
          <b>Tú tienes la llave.</b> Tu passkey firma cada operación. Si la pierdes, Sprout no puede recuperar tu
          jardín.
        </li>
        <li>
          <b>No es un consejo.</b> Sprout no da asesoría de inversión ni te dice cuándo plantar o cosechar.
        </li>
      </ul>
      <div className="actions">
        <Button onClick={onAccept}>Entiendo, continuar</Button>
        <Link to="/jardin" className="button button--link">
          Volver
        </Link>
      </div>
    </section>
  );
}

function SwapForm({ wallet, walletStatus, demo, balances, price, harvest = false, plant, onDone, onFailed }: SwapProps) {
  const [text, setText] = useState("");
  const [slippage, setSlippage] = useState(100);
  const [phase, setPhase] = useState<"form" | "signing" | "saving">("form");
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ hash: string; sponsored: boolean; quote: Quote } | null>(null);

  const [sold, bought] = harvest ? (["XLM", "USDC"] as const) : (["USDC", "XLM"] as const);
  const route = harvest ? ([TESTNET.xlm, TESTNET.usdc] as const) : ([TESTNET.usdc, TESTNET.xlm] as const);
  const balance = balances && (harvest ? balances.xlm : balances.usdc);
  // Someone else's plant, or an example, can be looked at but not harvested.
  const available = wallet ? balance : harvest && demo ? plant!.amount : null;
  const amount = parseAmount(text);
  const { quote, error: quoteError } = useQuote(wallet, route, amount, slippage, phase !== "form" || !!done);

  let problem = "";
  if (text && amount === null) problem = "Escribe un monto con números, como 10 o 10,50.";
  else if (amount === 0n) problem = "El monto debe ser mayor que cero.";
  else if (amount && available !== null && amount > available) problem = "El monto es mayor que tu saldo.";

  const sign = async () => {
    if (!wallet || !quote) return;
    setPhase("signing");
    setError("");
    const priceNow = price;
    let result: Awaited<ReturnType<Wallet["swap"]>>;
    try {
      result = await wallet.swap(quote);
    } catch (cause) {
      setError(messageFor(cause));
      setPhase("form");
      onFailed();
      return;
    }
    setDone({ ...result, quote });
    setPhase("saving");
    await onDone(result.hash, priceNow);
    setPhase("form");
  };

  if (done) {
    return (
      <section className="page page--narrow done">
        <PlantDrawing state="seed" />
        <div role="status">
          <h1>{harvest ? "Cosechaste" : "Semilla plantada"}</h1>
          <p className="lead">
            {harvest ? "Vendiste" : "Pagaste"} {formatAmount(done.quote.amountIn)} {sold} y recibiste al menos{" "}
            {formatAmount(done.quote.minimum)} {bought}, en testnet.
          </p>
        </div>
        <div className="actions">
          <Link to="/jardin" className="button button--primary">
            Ver mi jardín
          </Link>
          <TxLink hash={done.hash} />
        </div>
        <FeeNotice sponsored={done.sponsored} />
        <p className="hint">
          {phase === "saving"
            ? "Guardando la operación en este navegador…"
            : "El historial de tu jardín se guarda solo en este navegador."}
        </p>
      </section>
    );
  }

  const step = phase === "signing" ? 2 : quote ? 1 : 0;
  const swapPrice = quote && (harvest ? [quote.amountOut, quote.amountIn] : [quote.amountIn, quote.amountOut]);
  const setShare = (part: bigint) => {
    if (available === null) return;
    const units = ((available * part) / 100n).toString().padStart(8, "0");
    setText(`${units.slice(0, -7)},${units.slice(-7)}`.replace(/,?0+$/, "") || "0");
  };

  return (
    <section className="swap">
      <div className="swap__preview">
        <p className="hint">Vista previa</p>
        <p className="swap__headline">{harvest ? "Tu Margarita, hoy" : "Tu Margarita empieza así"}</p>
        <p className="hint">
          {harvest
            ? "Puedes cosechar una parte y dejar el resto creciendo o marchitándose."
            : "Crecerá o se marchitará según el precio de XLM frente al del día en que plantas."}
        </p>
        {harvest ? (
          <PlantDrawing state={readPlant(plant!).state ?? "sprout"} dormant={!readPlant(plant!).state} />
        ) : (
          <PlantDrawing state="seed" />
        )}
        <div className="swap__scale">
          <span className="sprout-loss">−20 % Podrida</span>
          <span className="sprout-gain">+20 % Florece</span>
        </div>
      </div>
      <div className="swap__form">
        <ol className="steps">
          {["Elegir", "Revisar", "Firmar"].map((name, i) => (
            <li key={name} aria-current={i === step ? "step" : undefined} data-done={i < step || undefined}>
              {name}
            </li>
          ))}
        </ol>
        <h1>{harvest ? "Cosecha tu planta" : "Planta una semilla"}</h1>
        <p className="swap__asset">XLM · Margarita</p>
        <label htmlFor="amount">Monto que {harvest ? "cosechas" : "plantas"}</label>
        <div className="amount">
          <input
            id="amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={text}
            readOnly={phase === "signing"}
            onChange={(event) => setText(event.target.value)}
            aria-invalid={Boolean(problem)}
            aria-describedby="amount-hint"
          />
          <span>{sold}</span>
        </div>
        <p id="amount-hint" className={problem ? "field-error" : "hint"}>
          {problem || `Disponible: ${available === null ? "—" : formatAmount(available)} ${sold} de testnet`}
        </p>
        <div className="chips">
          {harvest
            ? [25n, 50n, 100n].map((part) => (
                <button key={part} type="button" onClick={() => setShare(part)}>
                  {part === 100n ? "Todo" : `${part} %`}
                </button>
              ))
            : ["10", "25", "50"].map((value) => (
                <button key={value} type="button" aria-pressed={text === value} onClick={() => setText(value)}>
                  {value} USDC
                </button>
              ))}
        </div>
        <dl className="rows">
          <Row label="Recibes aprox.">{quote ? `${formatAmount(quote.amountOut)} ${bought}` : "—"}</Row>
          <Row label="Recibes como mínimo">{quote ? `${formatAmount(quote.minimum)} ${bought}` : "—"}</Row>
          <Row label="Precio de la cotización">
            {swapPrice ? `${formatPrice((swapPrice[0]! * 10n ** 14n) / swapPrice[1]!)} USDC` : "—"}
          </Row>
          <Row label="Precio de Reflector">
            {price && !isStale(price.timestamp)
              ? `${formatPrice(price.price)} USD · ${timeAgo(price.timestamp)}`
              : "Sin precio reciente"}
          </Row>
          <Row label="Ruta">Soroswap</Row>
          <Row label="Comisión de red">Patrocinada, si hay cupo</Row>
        </dl>
        <fieldset className="tolerance">
          <legend>Tolerancia de precio</legend>
          {TOLERANCES.map((bps) => (
            <label key={bps}>
              <input
                type="radio"
                name="tolerance"
                checked={bps === slippage}
                disabled={phase === "signing"}
                onChange={() => setSlippage(bps)}
              />
              {percent(bps)}
            </label>
          ))}
        </fieldset>
        <p className="hint">
          Si la cotización se mueve más de {percent(slippage)}, la operación falla y tu saldo no cambia. En testnet, el
          precio de Soroswap puede estar lejos del de Reflector.
        </p>
        {(error || quoteError) && <ErrorNote>{error || quoteError}</ErrorNote>}
        <div className="actions">
          <Button
            onClick={sign}
            disabled={!wallet || !quote || !!problem || available === null || phase !== "form"}
            aria-describedby="sign-hint"
          >
            Firmar con passkey
          </Button>
          <Link to="/jardin" className="button button--link">
            Cancelar
          </Link>
        </div>
        <p id="sign-hint" className="hint" role="status">
          {!wallet && walletStatus === "loading" && "Cargando la billetera…"}
          {!wallet && walletStatus !== "loading" && (
            <>
              Solo puedes plantar y cosechar en tu propio jardín. <Link to="/entrar">Crear mi jardín</Link>
            </>
          )}
          {phase === "signing" && "Confirma en tu dispositivo. Después esperamos a que testnet la acepte…"}
          {wallet && phase === "form" && !quote && !!amount && !problem && !quoteError && "Pidiendo una cotización…"}
        </p>
        <p className="hint">Stellar Testnet: los activos no tienen valor real. Sprout no da asesoría de inversión.</p>
      </div>
    </section>
  );
}
