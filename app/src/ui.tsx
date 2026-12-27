import { isStale } from "sprout-growth";
import { type Prices, formatPrice } from "sprout-plants";
import { type ButtonHTMLAttributes, type ReactNode, useEffect, useRef, useState } from "react";
import { shortAccount, timeAgo, txUrl } from "./format";
import { Logo } from "./Logo";
import { Link, usePath } from "./router";
import type { Source } from "./App";

export const UNAVAILABLE = "Aún no disponible en esta versión.";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: "primary" | "ink" | "link" | "danger";
}

/** `disabled` keeps the button focusable, so the reason next to it can be found. */
export const Button = ({ look = "primary", disabled, onClick, ...props }: ButtonProps) => (
  <button
    type="button"
    {...props}
    className={`button button--${look}`}
    aria-disabled={disabled || undefined}
    onClick={disabled ? undefined : onClick}
  />
);

export const External = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="button button--link" href={href} target="_blank" rel="noreferrer">
    {children} <span aria-hidden>→</span>
  </a>
);

export const TxLink = ({ hash, children = "Ver en stellar.expert" }: { hash: string; children?: ReactNode }) => (
  <External href={txUrl(hash)}>{children}</External>
);

/** Only when the sponsor did not pay. */
export const FeeNotice = ({ sponsored }: { sponsored: boolean }) =>
  sponsored ? null : (
    <p className="hint">
      El patrocinio de comisiones no estaba disponible; la pagó una cuenta de prueba.
    </p>
  );

export const ErrorNote = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div role="alert" className="note note--error">
    <span>{children}</span>
    {action}
  </div>
);

export const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="row">
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);

const NAV = [
  ["/jardin", "Jardín"],
  ["/historial", "Historial"],
] as const;

export function Header({
  source,
  own,
  onLeave,
}: {
  source: Source | null;
  own: string | null;
  onLeave: () => void;
}) {
  const path = usePath();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => setOpen(false), [path]);
  return (
    <header
      className="header"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        setOpen(false);
        toggle.current?.focus();
      }}
    >
      <div className="header__bar">
        <Link to={source ? "/jardin" : "/"} aria-label="Sprout, inicio" className="header__logo">
          <Logo full className="only-wide" />
          <Logo className="only-narrow" />
        </Link>
        {source && (
          <nav aria-label="Principal" className="header__nav">
            {NAV.map(([to, label]) => (
              <Link key={to} to={to} aria-current={path === to ? "page" : undefined}>
                {label}
              </Link>
            ))}
          </nav>
        )}
        <span className="header__network">Stellar Testnet</span>
        {source && source.kind !== "demo" && (
          <span className="header__account only-wide">{shortAccount(source.account)}</span>
        )}
        {source && (
          <Link to="/plantar" className="button button--primary only-wide">
            Plantar semilla
          </Link>
        )}
        <button
          ref={toggle}
          type="button"
          className="header__menu"
          aria-expanded={open}
          aria-controls="menu"
          aria-label={open ? "Cerrar menú" : "Abrir menú"}
          onClick={() => setOpen(!open)}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} />
          </svg>
        </button>
      </div>
      {open && (
        <div id="menu" className="menu">
          <p>Menú</p>
          {own && source?.kind === "own" && <Link to="/fondear">USDC de prueba y respaldo</Link>}
          {source && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onLeave();
              }}
            >
              {source.kind === "own" ? "Ver otro jardín o la demostración" : "Salir de este jardín"}
            </button>
          )}
          {!source && <Link to="/">Inicio</Link>}
          <a href="https://github.com/WalkerXLM/Sprout" target="_blank" rel="noreferrer">
            Código en GitHub
          </a>
        </div>
      )}
    </header>
  );
}

export function PriceBand({ xlm }: Pick<Prices, "xlm">) {
  const fresh = xlm && !isStale(xlm.timestamp);
  return (
    <div className="band">
      <span>
        XLM{" "}
        {fresh ? (
          <>
            <b>{formatPrice(xlm.price)} USD</b> · Reflector, {timeAgo(xlm.timestamp)}
          </>
        ) : (
          "sin precio reciente de Reflector"
        )}
      </span>
      <span aria-hidden>✿</span>
      <span>Red de prueba: los activos no tienen valor real</span>
      <span aria-hidden className="only-wide">✿</span>
      <span className="only-wide">Sprout no da asesoría de inversión</span>
    </div>
  );
}
