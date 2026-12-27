import { PlantDrawing, formatAmount } from "sprout-plants";
import { useState } from "react";
import { Link } from "../router";
import { Button, ErrorNote, FeeNotice, TxLink, UNAVAILABLE } from "../ui";
import { type Created, type Wallet, messageFor } from "../wallet";

interface FundProps {
  wallet: Wallet;
  /** The transaction that created the account, right after signing up. */
  created: Created | null;
  balance: bigint | null;
  onFunded: () => Promise<void>;
}

export function Fund({ wallet, created, balance, onFunded }: FundProps) {
  const [busy, setBusy] = useState(false);
  const [hash, setHash] = useState("");
  const [error, setError] = useState("");
  const fund = async () => {
    setBusy(true);
    setError("");
    setHash("");
    try {
      setHash((await wallet.fund()).hash);
      await onFunded().catch(() => {});
    } catch (cause) {
      setError(messageFor(cause));
    }
    setBusy(false);
  };
  return (
    <section className="onboarding">
      <div className="onboarding__art">
        <PlantDrawing state="seed" />
      </div>
      <div className="onboarding__text">
        <h1>Riega con USDC de prueba</h1>
        {created && (
          <div className="note" role="status">
            <span>Tu jardín ya existe en Stellar Testnet.</span>
            <TxLink hash={created.hash} />
          </div>
        )}
        {created && <FeeNotice sponsored={created.sponsored} />}
        <p className="lead">Para plantar necesitas USDC. Te enviamos 50 de testnet, que no tienen valor real.</p>
        <p>Saldo: {balance === null ? "—" : formatAmount(balance)} USDC</p>
        <p className="hint">
          Una cuenta de prueba, creada en este navegador y financiada por Friendbot, compra esos USDC.
          También paga las comisiones de red cuando no hay patrocinio. Nunca guarda tus activos.
        </p>
        {error && <ErrorNote>{error}</ErrorNote>}
        {hash && (
          <div className="note" role="status">
            <span>Recibiste 50 USDC de prueba.</span>
            <TxLink hash={hash} />
          </div>
        )}
        <div className="actions">
          {hash ? (
            <Link to="/plantar" className="button button--primary">
              Plantar una semilla
            </Link>
          ) : (
            <Button onClick={fund} disabled={busy}>
              Recibir 50 USDC de prueba
            </Button>
          )}
          <Link to="/jardin" className="button button--link">
            Ir a mi jardín <span aria-hidden>→</span>
          </Link>
        </div>
        {busy && (
          <p role="status" className="hint">
            Enviando… toma unos 20 segundos.
          </p>
        )}
        <div className="backup">
          <h2>Respaldo</h2>
          <p>Si pierdes este dispositivo y tu passkey no está sincronizada, pierdes el acceso al jardín.</p>
          <Button look="ink" disabled aria-describedby="backup-hint">
            Añadir una segunda passkey
          </Button>
          <p id="backup-hint" className="hint">
            {UNAVAILABLE} Tampoco puedes fondear todavía desde otra billetera, como Freighter o LOBSTR.
          </p>
        </div>
      </div>
    </section>
  );
}
