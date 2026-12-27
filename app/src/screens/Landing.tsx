import { DEFAULT_LABELS, type DrawingState, PlantDrawing } from "sprout-plants";
import { type ReactNode, useRef, useState } from "react";
import { Logo } from "../Logo";
import { Link } from "../router";
import { Button, External } from "../ui";

const REPO = "https://github.com/WalkerXLM/Sprout";
const SECTIONS = [
  ["#como", "Cómo funciona"],
  ["#estados", "Estados"],
  ["#stellar", "Stellar y código"],
  ["#preguntas", "Preguntas"],
] as const;

const STEPS: [DrawingState, string, string][] = [
  ["seed", "Crea tu jardín con passkey", "Entras con tu huella o tu cara. Sin frase semilla ni extensiones. Sprout nunca guarda tus fondos."],
  ["sprout", "Planta una semilla", "Eliges el monto y Soroswap cotiza. Firmas una vez y queda guardado el precio de ese momento."],
  ["blooming", "Mírala crecer o cosecha", "La planta sigue el precio de Reflector. Cuando quieras, cosechas y vuelves a USDC."],
];

const STATES: { state: DrawingState; name: string; range: string; change: string; tone?: "gain" | "loss" }[] = [
  { state: "seed", name: "Semilla", range: "Compra confirmándose", change: "—" },
  { state: "sprout", name: DEFAULT_LABELS.sprout, range: "Entre −5 % y +5 %", change: "+0,9 %" },
  { state: "growing", name: DEFAULT_LABELS.growing, range: "+5 % o más", change: "+8,6 %", tone: "gain" },
  { state: "blooming", name: DEFAULT_LABELS.blooming, range: "+20 % o más", change: "+24,1 %", tone: "gain" },
  { state: "wilting", name: DEFAULT_LABELS.wilting, range: "−5 % o menos", change: "−11,3 %", tone: "loss" },
  { state: "rotten", name: DEFAULT_LABELS.rotten, range: "−20 % o menos", change: "−27,0 %", tone: "loss" },
];

const FACTS = [
  ["5 s", "Cada ledger de Stellar cierra en unos 5 segundos."],
  ["$0", "Comisión de red: va patrocinada en testnet mientras haya cupo."],
  ["1 %", "Tolerancia de precio por defecto en Soroswap, hasta 3 %."],
  ["15′", "Si el precio de Reflector es más viejo, la planta duerme."],
];

const QUESTIONS = [
  ["¿Es dinero real?", "No. Sprout funciona solo en Stellar Testnet: los activos de prueba no tienen valor. Tampoco es asesoría de inversión."],
  ["¿Sprout guarda mis fondos o mis llaves?", "No. Tu passkey controla una cuenta en Stellar y firma cada operación. Sprout no puede mover tus fondos ni recuperar tu cuenta."],
  ["¿Necesito una extensión o una frase semilla?", "No. Basta la huella, la cara o el PIN de tu dispositivo. Pero si pierdes tu passkey y no está sincronizada, pierdes el acceso."],
  ["¿Qué pasa si una planta se pudre?", "Que el precio cayó 20 % o más desde que plantaste. Sigue siendo tuya: puedes cosecharla o dejarla."],
  ["¿Por qué una planta aparece dormida?", "Porque falta un precio de Reflector de los últimos 15 minutos, o el del momento en que plantaste. Preferimos no adivinar."],
];

const CODE = `import { Garden } from "sprout-plants";
import "sprout-plants/styles.css";

<Garden account="G… o C…" />
// Florece, crece, brota, se marchita
// o se pudre: +20 / +5 / −5 / −20 %`;

const Leaf = ({ className }: { className: string }) => (
  <svg viewBox="0 0 120 150" className={`leaf ${className}`} aria-hidden>
    <path d="M60 4C104 30 122 78 98 116 86 136 70 140 60 148 50 140 34 136 22 116-2 78 16 30 60 4Z" fill="#7f9440" />
    <path d="M60 4C16 30-2 78 22 116 34 136 50 140 60 148Z" fill="#94a84d" />
    <path d="M60 10V146M60 48 88 32M60 48 32 32M60 78 98 60M60 78 22 60M60 108 94 94M60 108 26 94" fill="none" stroke="#5f7230" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const Title = ({ number, tag, children, aside }: { number: string; tag: string; children: ReactNode; aside?: string }) => (
  <div className="block__head">
    <p className="block__tag">
      <span>{number}</span> {tag}
    </p>
    <h2 className="display">{children}</h2>
    {aside && <p className="block__aside">{aside}</p>}
  </div>
);

interface LandingProps {
  hasGarden: boolean;
  onDemo: () => void;
  band: ReactNode;
}

export function Landing({ hasGarden, onDemo, band }: LandingProps) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const [picked, setPicked] = useState(3);
  const stage = STATES[picked]!;
  const app = hasGarden ? "/jardin" : "/entrar";
  const start = (
    <Link to={app} className="button button--primary">
      {hasGarden ? "Ir a mi jardín" : "Planta tu primera semilla"}
    </Link>
  );
  const links = SECTIONS.map(([href, label]) => (
    <a key={href} href={href} onClick={() => setOpen(false)}>
      {label}
    </a>
  ));

  return (
    <div className="landing">
      <header
        className="header"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !open) return;
          setOpen(false);
          toggle.current?.focus();
        }}
      >
        <div className="header__bar">
          <Link to="/" aria-label="Sprout, inicio" className="header__logo">
            <Logo full className="only-wide" />
            <Logo className="only-narrow" />
          </Link>
          <nav aria-label="Secciones" className="landing__nav only-wide">
            {links}
          </nav>
          <span className="header__network">Stellar Testnet</span>
          <Link to={app} className="button button--ink">
            Abrir app
          </Link>
          <button
            ref={toggle}
            type="button"
            className="header__menu only-narrow"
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
            {links}
          </div>
        )}
      </header>

      <main id="main">
        <section className="cover">
          <Leaf className="leaf--a" />
          <Leaf className="leaf--b" />
          <Leaf className="leaf--c" />
          <Leaf className="leaf--d" />
          <Leaf className="leaf--e" />
          <Leaf className="leaf--f" />
          <div className="cover__text">
            <p>N.º 01 · Almanaque de Stellar Testnet</p>
            <h1>
              Planta <br />
              tu plata
            </h1>
            <p className="cover__lead">
              Cada compra es una semilla que crece o se marchita con el precio. El valor real siempre va al lado.
              Entras con passkey, sin frase semilla.
            </p>
            <div className="actions">
              {start}
              <a href="#como" className="button button--link">
                Cómo funciona <span aria-hidden>→</span>
              </a>
            </div>
          </div>
          <div className="cover__art">
            <PlantDrawing state="blooming" />
          </div>
        </section>
        {band}

        <section id="como" className="block block--ink">
          <Title number="01" tag="Cómo funciona" aside="Tu llave vive en tu dispositivo. Sprout solo dibuja lo que pasa con el precio.">
            Tres gestos, cero frases semilla
          </Title>
          <ol className="gestures">
            {STEPS.map(([state, title, text], i) => (
              <li key={title}>
                <span className="display" aria-hidden>
                  0{i + 1}
                </span>
                <PlantDrawing state={state} />
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="estados" className="block">
          <Title number="02" tag="Estados" aside="Toca un estado para verlo en la planta. Los umbrales son fijos y públicos; los porcentajes, ejemplos.">
            El dibujo no miente
          </Title>
          <div className="states">
            <div className="stage" aria-live="polite">
              <p className="stage__top">
                <span>Ejemplo</span>
                <span>{stage.name}</span>
              </p>
              <p className="display" data-testid="stage-change">
                {stage.change}
              </p>
              <PlantDrawing state={stage.state} label={`Margarita: ${stage.name}`} />
            </div>
            <div className="states__list">
              {STATES.map(({ state, name, range, change, tone }, i) => (
                <button key={state} type="button" aria-pressed={i === picked} onClick={() => setPicked(i)}>
                  <span className={`dot split__${state}`} aria-hidden />
                  <span>
                    <b>{name}</b>
                    <small>{range}</small>
                  </span>
                  <span className={tone && `sprout-${tone}`}>{change}</span>
                </button>
              ))}
              <p className="hint">
                <b>Dormida.</b> Si el precio de Reflector tiene más de 15 minutos, la planta se duerme. Nunca adivinamos.
              </p>
            </div>
          </div>
        </section>

        <section className="block block--ink facts" aria-label="Sprout en números">
          {FACTS.map(([number, text]) => (
            <div key={number}>
              <p className="display">{number}</p>
              <p>{text}</p>
            </div>
          ))}
        </section>

        <section id="stellar" className="block">
          <Title number="03" tag="Stellar y código" aside="Dos paquetes con licencia MIT para que cualquiera dibuje su propio jardín.">
            Abierto y en Stellar
          </Title>
          <div className="open">
            <div className="open__art">
              <p>De una compra, una planta</p>
              <div>
                <PlantDrawing state="seed" />
                <PlantDrawing state="growing" />
                <PlantDrawing state="blooming" />
              </div>
            </div>
            <div className="open__side">
              <dl>
                {[
                  ["Compra", "Soroswap"],
                  ["Precio", "Reflector · SEP-40"],
                  ["Cuenta", "Passkey"],
                  ["Comisión de red", "Patrocinada con Stellar Channels"],
                ].map(([label, value]) => (
                  <div key={label} className="row">
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="snippet">
                <p>
                  <span>jardin.tsx</span>
                  <span>Pronto en npm</span>
                </p>
                <pre tabIndex={0} aria-label="Ejemplo de código">
                  <code>{CODE}</code>
                </pre>
              </div>
              <div className="actions">
                <a className="button button--ink" href={REPO} target="_blank" rel="noreferrer">
                  Ver en GitHub
                </a>
                <External href={`${REPO}#readme`}>Leer la documentación</External>
              </div>
            </div>
          </div>
        </section>

        <section id="preguntas" className="block block--ink questions">
          <Title number="04" tag="Preguntas">
            Antes de plantar
          </Title>
          <div>
            {QUESTIONS.map(([question, answer], i) => (
              <details key={question} open={i === 0}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="block closing">
          <div>
            <h2 className="display">Siembra hoy</h2>
            <p>USDC de testnet, una huella y cero promesas. Solo el precio, dibujado con honestidad.</p>
            <div className="actions">
              <Link to={app} className="button button--primary">
                {hasGarden ? "Abrir mi jardín" : "Crear mi jardín"}
              </Link>
              <Button look="link" onClick={onDemo}>
                Ver jardín de ejemplo <span aria-hidden>→</span>
              </Button>
            </div>
          </div>
          <div className="closing__art">
            <PlantDrawing state="sprout" />
            <PlantDrawing state="seed" />
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="footer__top">
          <p>Un jardín cripto honesto, sobre Stellar.</p>
          <nav aria-label="Pie de página">
            {links}
            <a href={REPO} target="_blank" rel="noreferrer">
              GitHub
            </a>
          </nav>
        </div>
        <Logo full />
        <p>Solo Stellar Testnet · Sin valor real · No es asesoría de inversión · Licencia MIT</p>
      </footer>
    </div>
  );
}
