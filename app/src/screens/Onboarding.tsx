import { PlantDrawing } from "sprout-plants";
import { type FormEvent, useState } from "react";
import type { Source } from "../App";
import { Button, ErrorNote } from "../ui";
import { type Created, type Wallet, messageFor } from "../wallet";

interface OnboardingProps {
  own: string | null;
  wallet: Wallet | null;
  walletStatus: "loading" | "ready" | "failed";
  onCreated: (result: Created) => void;
  onVisit: (source: Source | null) => void;
}

export function Onboarding({ own, wallet, walletStatus, onCreated, onVisit }: OnboardingProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // The passkey prompt must follow the click directly, so nothing is awaited before it.
  const create = async () => {
    if (!wallet) return;
    setBusy(true);
    setError("");
    try {
      onCreated(await wallet.create("Mi jardín"));
    } catch (cause) {
      setError(messageFor(cause));
      setBusy(false);
    }
  };

  return (
    <section className="onboarding">
      <div className="onboarding__art">
        <PlantDrawing state="seed" />
      </div>
      <div className="onboarding__text">
        <h1>Planta tu primera semilla</h1>
        <p className="lead">Entras con tu huella o tu cara. Sin frases secretas que anotar.</p>
        <ul className="points">
          <li>Tu llave es una passkey guardada en este dispositivo.</li>
          <li>Sprout nunca guarda tus fondos ni cobra comisión.</li>
          <li>Es Stellar Testnet: dinero de prueba, sin valor real.</li>
        </ul>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="actions">
          {own ? (
            <Button onClick={() => onVisit(null)}>Ir a mi jardín</Button>
          ) : (
            <Button onClick={create} disabled={busy || !wallet}>
              Crear mi jardín con passkey
            </Button>
          )}
          <Button look="link" onClick={() => onVisit({ kind: "demo" })}>
            Ver demostración <span aria-hidden>→</span>
          </Button>
        </div>
        {!own && (
          <p role="status" className="hint">
            {busy && "Confirma en tu dispositivo. Después creamos tu cuenta en testnet: toma unos segundos."}
            {!busy && walletStatus === "loading" && "Cargando la billetera…"}
            {walletStatus === "failed" &&
              "No pudimos cargar la billetera. Recarga la página para crear tu jardín."}
          </p>
        )}
        <VisitForm onVisit={(account) => onVisit({ kind: "view", account })} />
      </div>
    </section>
  );
}

function VisitForm({ onVisit }: { onVisit: (account: string) => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const account = value.trim().toUpperCase();
    if (/^S[A-Z2-7]{55}$/.test(account)) {
      setValue("");
      setError("Eso parece una clave secreta. No la pegues en ningún sitio: aquí va la dirección pública.");
    } else if (/^[GC][A-Z2-7]{55}$/.test(account)) onVisit(account);
    else setError("Una dirección tiene 56 caracteres y empieza con G o C.");
  };
  return (
    <details className="visit">
      <summary>Ver un jardín con su dirección</summary>
      <form onSubmit={submit} noValidate>
        <label htmlFor="address">Dirección de Stellar Testnet (G… o C…)</label>
        <div className="visit__field">
          <input
            id="address"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "address-error" : undefined}
          />
          <button className="button button--ink">Ver jardín</button>
        </div>
        {error && (
          <p id="address-error" role="alert" className="field-error">
            {error}
          </p>
        )}
        <p className="hint">Solo lectura: nadie puede mover fondos desde aquí.</p>
      </form>
    </details>
  );
}
