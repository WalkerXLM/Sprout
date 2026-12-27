import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as growth from "sprout-growth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import type { Wallet } from "../src/wallet";

vi.mock("sprout-growth", async (original) => ({
  ...(await original<typeof growth>()),
  getSwaps: vi.fn(),
  getPositions: vi.fn(),
  getPrice: vi.fn(),
  getPriceAt: vi.fn(),
}));

const { usdc, xlm } = growth.TESTNET;
const ACCOUNT = `C${"A".repeat(55)}`;
const OTHER = "GBK5E6Z7NANKXYQ5GNXLPSZ5CVKOT42RWFJ6Z2J4RNE6IPFDYAW54EUR";
type Created = Awaited<ReturnType<Wallet["create"]>>;
const user = userEvent.setup();

const position: growth.Position = {
  asset: xlm,
  amount: 130_0000000n,
  cost: 50_0000000n,
  paidPrice: 38_000_000_000_000n,
  entryPrice: 10_000_000_000_000n,
  incomplete: false,
};
const planting: growth.Swap = {
  id: "1",
  txHash: "hash-swap",
  timestamp: Math.floor(Date.now() / 1000),
  path: [usdc, xlm],
  amounts: [50_0000000n, 130_0000000n],
};

function fakeWallet(account: string | null, over: Partial<Wallet> = {}): Wallet {
  return {
    account,
    restore: vi.fn(async () => account),
    create: vi.fn(async () => ({ account: ACCOUNT, hash: "hash-create", sponsored: true })),
    fund: vi.fn(async () => ({ hash: "hash-fund" })),
    balance: vi.fn(async (token: string) => (token === usdc ? 50_0000000n : 130_0000000n)),
    quote: vi.fn(async (from: string, to: string, amountIn: bigint, slippageBps = 100) => ({
      from,
      to,
      amountIn,
      amountOut: 26_0000000n,
      minimum: (26_0000000n * BigInt(10_000 - slippageBps)) / 10_000n,
      slippageBps,
      quotedAt: Math.floor(Date.now() / 1000),
    })),
    swap: vi.fn(async () => ({ hash: "hash-swap", sponsored: true })),
    ...over,
  };
}

function open(path: string, wallet: Wallet | Promise<never> = fakeWallet(null)) {
  history.replaceState(null, "", path);
  const load = async () => wallet as Wallet;
  render(<App loadWallet={load} />);
  return wallet as Wallet;
}
const unavailable = (element: HTMLElement) => element.getAttribute("aria-disabled") === "true";
const txLink = (hash: string) =>
  screen
    .getAllByRole("link")
    .find((a) => a.getAttribute("href") === `https://stellar.expert/explorer/testnet/tx/${hash}`);

beforeEach(() => {
  localStorage.clear();
  const timestamp = Math.floor(Date.now() / 1000);
  vi.mocked(growth.getSwaps).mockResolvedValue({ swaps: [planting], latestLedger: 7 });
  vi.mocked(growth.getPositions).mockResolvedValue([position]);
  vi.mocked(growth.getPrice).mockImplementation(async (symbol) => ({
    price: symbol === "USDC" ? 10n ** 14n : 11_000_000_000_000n,
    timestamp,
  }));
  vi.mocked(growth.getPriceAt).mockResolvedValue({ price: 11_000_000_000_000n, timestamp });
});
afterEach(cleanup);

it.each(["/", "/entrar", "/jardin", "/historial", "/plantar", "/cosechar/x", "/fondear", "/nada"])(
  "labels %s as Stellar Testnet",
  async (path) => {
    open(path);
    await act(async () => {});
    expect(within(screen.getByRole("banner")).getByText("Stellar Testnet")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  },
);

describe("onboarding", () => {
  it("creates the garden and shows success only once the network confirms", async () => {
    let confirm!: (value: Created) => void;
    const create = vi.fn(() => new Promise<Created>((r) => (confirm = r)));
    open("/entrar", fakeWallet(null, { create }));
    await user.click(await screen.findByRole("button", { name: /crear mi jardín con passkey/i }));
    expect(create).toHaveBeenCalledOnce();
    expect(screen.queryByText(/tu jardín ya existe/i)).toBeNull();
    await act(async () => confirm({ account: ACCOUNT, hash: "hash-create", sponsored: false }));
    expect(await screen.findByText(/tu jardín ya existe/i)).toBeTruthy();
    expect(txLink("hash-create")).toBeTruthy();
    expect(screen.getByText(/la pagó una cuenta de prueba/i)).toBeTruthy();
    expect(location.pathname).toBe("/fondear");
  });

  it("explains a cancelled passkey and stays put", async () => {
    const create = vi.fn(async () => {
      throw new DOMException("no", "NotAllowedError");
    });
    open("/entrar", fakeWallet(null, { create }));
    await user.click(await screen.findByRole("button", { name: /crear mi jardín/i }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/cancelaste/i);
    expect(location.pathname).toBe("/entrar");
  });

  it("disables creation when the wallet cannot load", async () => {
    history.replaceState(null, "", "/entrar");
    render(<App loadWallet={() => Promise.reject(new Error("chunk"))} />);
    await screen.findByText(/no pudimos cargar la billetera/i);
    expect(unavailable(screen.getByRole("button", { name: /crear mi jardín/i }))).toBe(true);
  });

  it("goes to the garden of a returning user", async () => {
    open("/entrar", fakeWallet(ACCOUNT));
    await waitFor(() => expect(location.pathname).toBe("/jardin"));
  });

  it("funds with test money, honestly, and keeps the second passkey unavailable", async () => {
    const wallet = open("/fondear", fakeWallet(ACCOUNT));
    const button = await screen.findByRole("button", { name: /recibir 50 usdc/i });
    expect(screen.getByText(/friendbot/i).textContent).toMatch(/comisiones/i);
    expect(screen.getAllByText(/no tienen valor/i).length).toBeGreaterThan(0);
    expect(unavailable(screen.getByRole("button", { name: /segunda passkey/i }))).toBe(true);
    await user.click(button);
    expect(wallet.fund).toHaveBeenCalledOnce();
    await waitFor(() => expect(txLink("hash-fund")).toBeTruthy());
  });
});

describe("read-only garden", () => {
  const enter = async (address: string) => {
    open("/entrar");
    await user.click(await screen.findByText(/ver un jardín con su dirección/i));
    await user.type(screen.getByLabelText(/dirección/i), address);
    await user.click(screen.getByRole("button", { name: /ver jardín/i }));
  };

  it("opens any testnet address", async () => {
    await enter(OTHER);
    await waitFor(() => expect(location.pathname).toBe("/jardin"));
    expect((await screen.findAllByText("Crece")).length).toBeGreaterThan(0);
    expect(screen.getByText(/solo lectura/i)).toBeTruthy();
    expect(location.href).not.toContain(OTHER);
    expect(growth.getPositions).toHaveBeenCalledWith(OTHER, expect.anything());
  });

  it("refuses an address that is not one", async () => {
    await enter("hola");
    expect(screen.getByRole("alert").textContent).toMatch(/empieza con G o C/i);
  });

  it("warns about a secret key and clears it", async () => {
    await enter(`S${"A".repeat(55)}`);
    expect(screen.getByRole("alert").textContent).toMatch(/clave secreta/i);
    expect((screen.getByLabelText(/dirección/i) as HTMLInputElement).value).toBe("");
  });

  it("cannot plant in someone else's garden", async () => {
    localStorage.setItem("sprout:risk", "1");
    await enter(OTHER);
    await user.click(await screen.findByRole("link", { name: /plantar semilla/i }));
    expect(unavailable(screen.getByRole("button", { name: /firmar con passkey/i }))).toBe(true);
    expect(screen.getByText(/solo puedes plantar y cosechar en tu propio jardín/i)).toBeTruthy();
  });
});

describe("demo", () => {
  it("shows every state under a clear label", async () => {
    open("/entrar");
    await user.click(await screen.findByRole("button", { name: /ver demostración/i }));
    expect(screen.getByText(/demostración: estos datos son inventados/i)).toBeTruthy();
    for (const label of ["Florece", "Crece", "Brote", "Marchita", "Podrida", "Dormida"]) {
      expect(screen.getByRole("img", { name: `Margarita: ${label}` })).toBeTruthy();
    }
    expect(screen.queryAllByRole("link", { name: /stellar\.expert/i })).toEqual([]);
  });
});

describe("garden", () => {
  it("separates what was paid from the oracle entry price", async () => {
    open("/jardin", fakeWallet(ACCOUNT));
    const detail = await screen.findByRole("region", { name: "XLM" });
    expect(within(detail).getByText("Precio al plantar (Reflector)").parentElement?.textContent).toContain("0,1000 USD");
    expect(within(detail).getByText("Pagaste").parentElement?.textContent).toContain("50,00 USDC");
  });

  it("offers funding to an empty garden", async () => {
    vi.mocked(growth.getPositions).mockResolvedValue([]);
    open("/jardin", fakeWallet(ACCOUNT, { balance: vi.fn(async () => 0n) }));
    expect(await screen.findByText(/tu jardín está vacío/i)).toBeTruthy();
    expect(await screen.findByRole("link", { name: /usdc de prueba/i })).toBeTruthy();
  });

  it("lets the user retry when testnet fails", async () => {
    vi.mocked(growth.getSwaps).mockRejectedValue(new Error("down"));
    open("/jardin", fakeWallet(ACCOUNT));
    const alert = await screen.findByRole("alert");
    vi.mocked(growth.getSwaps).mockResolvedValue({ swaps: [planting], latestLedger: 7 });
    await user.click(within(alert).getByRole("button", { name: /reintentar/i }));
    expect((await screen.findAllByText("Crece")).length).toBeGreaterThan(0);
  });

  it("lists movements with their transaction", async () => {
    open("/historial", fakeWallet(ACCOUNT));
    expect(await screen.findByRole("cell", { name: "Plantar" })).toBeTruthy();
    expect(txLink("hash-swap")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cosechas" }));
    expect(screen.queryByRole("cell", { name: "Plantar" })).toBeNull();
  });
});

describe("planting", () => {
  const start = async (wallet: Wallet) => {
    localStorage.setItem("sprout:risk", "1");
    open("/plantar", wallet);
    return screen.findByLabelText(/monto/i);
  };
  const sign = () => screen.getByRole("button", { name: /firmar con passkey/i });
  const type = async (input: HTMLElement, text: string) => {
    await user.clear(input);
    await user.type(input, text);
  };

  it("shows the risk notice before the first planting", async () => {
    open("/plantar", fakeWallet(ACCOUNT));
    expect(await screen.findByRole("heading", { name: /antes de plantar/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /firmar/i })).toBeNull();
    await user.click(screen.getByRole("button", { name: /entiendo/i }));
    expect(await screen.findByRole("button", { name: /firmar con passkey/i })).toBeTruthy();
    expect(localStorage.getItem("sprout:risk")).toBe("1");
  });

  it("shows balance, quote and minimum, signs that quote and stores the history", async () => {
    const wallet = fakeWallet(ACCOUNT);
    await type(await start(wallet), "10");
    expect(await screen.findByText("26,00 XLM")).toBeTruthy();
    expect(screen.getByText("25,74 XLM")).toBeTruthy();
    expect(screen.getByText(/disponible: 50,00 usdc/i)).toBeTruthy();
    await user.click(sign());
    expect(wallet.swap).toHaveBeenCalledWith(
      expect.objectContaining({ from: usdc, to: xlm, amountIn: 10_0000000n, slippageBps: 100 }),
    );
    expect(await screen.findByRole("heading", { name: /semilla plantada/i })).toBeTruthy();
    expect(txLink("hash-swap")).toBeTruthy();
    expect(localStorage.getItem(`sprout:history:${ACCOUNT}`)).toContain('"11000000000000n"');
  });

  it.each([true, false])("says who paid the fee when sponsored is %s", async (sponsored) => {
    const swap = vi.fn(async () => ({ hash: "hash-swap", sponsored }));
    await type(await start(fakeWallet(ACCOUNT, { swap })), "10");
    await screen.findByText("26,00 XLM");
    await user.click(sign());
    await screen.findByRole("heading", { name: /semilla plantada/i });
    expect(Boolean(screen.queryByText(/la pagó una cuenta de prueba/i))).toBe(!sponsored);
  });

  it("quotes again with another tolerance", async () => {
    const wallet = fakeWallet(ACCOUNT);
    await type(await start(wallet), "10");
    await screen.findByText("25,74 XLM");
    await user.click(screen.getByRole("radio", { name: "3 %" }));
    expect(await screen.findByText("25,22 XLM")).toBeTruthy();
  });

  it.each([
    ["60", /mayor que tu saldo/i],
    ["0", /mayor que cero/i],
    ["hola", /escribe un monto/i],
  ])("does not let the user sign %s", async (amount, message) => {
    const wallet = fakeWallet(ACCOUNT);
    await type(await start(wallet), amount);
    expect(await screen.findByText(message)).toBeTruthy();
    expect(unavailable(sign())).toBe(true);
    await user.click(sign());
    expect(wallet.swap).not.toHaveBeenCalled();
  });

  it("says that nothing changed when the price moved", async () => {
    const swap = vi.fn(async () => {
      throw Object.assign(new Error("moved"), { code: "price-moved" });
    });
    await type(await start(fakeWallet(ACCOUNT, { swap })), "10");
    await screen.findByText("26,00 XLM");
    await user.click(sign());
    expect((await screen.findByRole("alert")).textContent).toMatch(/tu saldo no cambió/i);
    expect(screen.queryByText(/semilla plantada/i)).toBeNull();
  });

  it("never signs an old quote after the amount changes", async () => {
    const wallet = fakeWallet(ACCOUNT);
    const input = await start(wallet);
    await type(input, "10");
    await screen.findByText("26,00 XLM");
    await user.type(input, "0,5");
    expect(unavailable(sign())).toBe(true);
  });
});

it("harvests part of a plant", async () => {
  const wallet = open(`/cosechar/${xlm}`, fakeWallet(ACCOUNT));
  await user.click(await screen.findByRole("button", { name: "50 %" }));
  await screen.findByText("26,00 USDC");
  await user.click(screen.getByRole("button", { name: /firmar con passkey/i }));
  expect(wallet.swap).toHaveBeenCalledWith(
    expect.objectContaining({ from: xlm, to: usdc, amountIn: 65_0000000n }),
  );
  expect(await screen.findByRole("heading", { name: /cosechaste/i })).toBeTruthy();
});

describe("while the network is read again after a swap", () => {
  it("does not call the garden empty right after the first planting", async () => {
    localStorage.setItem("sprout:risk", "1");
    vi.mocked(growth.getPositions).mockResolvedValueOnce([]);
    open("/plantar", fakeWallet(ACCOUNT));
    await user.type(await screen.findByLabelText(/monto que plantas/i), "10");
    const sign = screen.getByRole("button", { name: /firmar con passkey/i });
    await waitFor(() => expect(unavailable(sign) || (sign as HTMLButtonElement).disabled).toBe(false));
    vi.mocked(growth.getPositions).mockImplementation(() => new Promise(() => {}));
    await user.click(sign);
    await user.click(await screen.findByRole("link", { name: /ver mi jardín/i }));
    await waitFor(() => expect(screen.getByText(/leyendo tus plantas/i)).toBeTruthy());
    expect(screen.queryByText(/está vacío/i)).toBeNull();
  });

  it("keeps the success screen after harvesting a whole plant", async () => {
    open(`/cosechar/${xlm}`, fakeWallet(ACCOUNT));
    await user.click(await screen.findByRole("button", { name: "Todo" }));
    const sign = screen.getByRole("button", { name: /firmar con passkey/i });
    await waitFor(() => expect(unavailable(sign) || (sign as HTMLButtonElement).disabled).toBe(false));
    vi.mocked(growth.getPositions).mockResolvedValue([]);
    const reads = vi.mocked(growth.getPositions).mock.calls.length;
    await user.click(sign);
    await waitFor(() =>
      expect(vi.mocked(growth.getPositions).mock.calls.length).toBeGreaterThan(reads),
    );
    await act(async () => {});
    expect(screen.getByRole("heading", { name: "Cosechaste" })).toBeTruthy();
  });
});

describe("landing", () => {
  it("leads a newcomer to sign up", async () => {
    open("/");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/planta\s*tu plata/i);
    await user.click(screen.getByRole("link", { name: /planta tu primera semilla/i }));
    expect(location.pathname).toBe("/entrar");
    expect(await screen.findByRole("button", { name: /crear mi jardín con passkey/i })).toBeTruthy();
  });

  it("stays open for a returning user and leads to their garden", async () => {
    open("/", fakeWallet(ACCOUNT));
    const enter = await screen.findByRole("link", { name: /ir a mi jardín/i });
    expect(location.pathname).toBe("/");
    await user.click(enter);
    expect(location.pathname).toBe("/jardin");
  });

  it("draws the state that is picked, with its number", async () => {
    open("/");
    await user.click(screen.getByRole("button", { name: /podrida/i }));
    expect(screen.getByRole("img", { name: "Margarita: Podrida" })).toBeTruthy();
    expect(screen.getByTestId("stage-change").textContent).toBe("−27,0 %");
  });

  it("opens the demo garden", async () => {
    open("/");
    await user.click(screen.getByRole("button", { name: /ver jardín de ejemplo/i }));
    expect(screen.getByText(/demostración: estos datos son inventados/i)).toBeTruthy();
  });
});
