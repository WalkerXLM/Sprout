import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as growth from "sprout-growth";
import { Garden, GardenView } from "../src/index.js";

vi.mock("sprout-growth", async (original) => ({
  ...(await original<typeof growth>()),
  getSwaps: vi.fn(),
  getPositions: vi.fn(),
  getPrice: vi.fn(),
}));

const ENTRY = 10_000_000_000_000n;
const position = {
  asset: growth.TESTNET.xlm as string,
  amount: 5_000_000_000n,
  cost: 1_925_000_000n,
  paidPrice: 38_500_000_000_000n,
  entryPrice: ENTRY as bigint | null,
  incomplete: false,
};

beforeEach(() => {
  const timestamp = Math.floor(Date.now() / 1000);
  vi.mocked(growth.getSwaps).mockResolvedValue({ swaps: [], latestLedger: 7 });
  vi.mocked(growth.getPositions).mockResolvedValue([position]);
  vi.mocked(growth.getPrice).mockImplementation(async (symbol) => ({
    price: symbol === "USDC" ? 100_000_000_000_000n : (ENTRY * 122n) / 100n,
    timestamp,
  }));
});
afterEach(cleanup);

it("renders an account's positions", async () => {
  render(<Garden account="G" />);
  expect(screen.getByRole("status").textContent).toMatch(/cargando/i);
  expect(await screen.findByText("Florece")).toBeTruthy();
  expect(screen.getByText("61,00 USDC")).toBeTruthy();
  expect(screen.getByText("+22,0 %")).toBeTruthy();
});

it("passes the stored history on, so its prices are used", async () => {
  const swap = { id: "1", txHash: "a", timestamp: 1, path: [], amounts: [], referencePrice: 5n };
  render(<Garden account="G" history={[swap]} />);
  await screen.findByText("Florece");
  expect(vi.mocked(growth.getPositions).mock.lastCall?.[1]?.history).toContain(swap);
});

it("shows Dormida when the entry price is unknown", async () => {
  vi.mocked(growth.getPositions).mockResolvedValue([{ ...position, entryPrice: null }]);
  render(<Garden account="G" />);
  expect(await screen.findByText("Dormida")).toBeTruthy();
});

it("shows Dormida, not an error, when only the oracle fails", async () => {
  vi.mocked(growth.getPrice).mockRejectedValue(new Error("down"));
  render(<Garden account="G" />);
  expect(await screen.findByText("Dormida")).toBeTruthy();
});

it("keeps an asset it does not know dormant", async () => {
  const asset = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
  vi.mocked(growth.getPositions).mockResolvedValue([{ ...position, asset }]);
  render(<Garden account="G" />);
  expect(await screen.findByText("CBIE…DAMA")).toBeTruthy();
  expect(screen.getByText("Dormida")).toBeTruthy();
});

it("says so when the account has no plants", async () => {
  vi.mocked(growth.getPositions).mockResolvedValue([]);
  render(<Garden account="G" />);
  expect(await screen.findByText(/vacío/i)).toBeTruthy();
});

it("says so when testnet cannot be read", async () => {
  vi.mocked(growth.getSwaps).mockRejectedValue(new Error("down"));
  render(<Garden account="G" />);
  expect((await screen.findByRole("alert")).textContent).toMatch(/testnet/i);
});

it("does not show an earlier account's plants", async () => {
  const { rerender } = render(<Garden account="G1" />);
  await screen.findByText("Florece");
  vi.mocked(growth.getPositions).mockResolvedValue([]);
  rerender(<Garden account="G2" />);
  expect(screen.queryByText("Florece")).toBeNull();
  expect(await screen.findByText(/vacío/i)).toBeTruthy();
});

it("lets the user pick a plant with a button", () => {
  const onSelect = vi.fn();
  render(
    <GardenView
      plants={[{ ...position, id: "a", symbol: "XLM", price: null, quotePrice: null }]}
      selected="a"
      onSelect={onSelect}
    />,
  );
  const button = screen.getByRole("button", { name: /XLM/ });
  expect(button.getAttribute("aria-pressed")).toBe("true");
  button.click();
  expect(onSelect).toHaveBeenCalledWith("a");
});
