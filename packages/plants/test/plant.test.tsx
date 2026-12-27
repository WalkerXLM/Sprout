import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Plant, readPlant } from "../src/index.js";

afterEach(cleanup);

const NOW = 1_800_000_000;
const ENTRY = 10_000_000_000_000n; // 0.10
const AMOUNT = 5_000_000_000n; // 500 XLM
const at = (percent: number, age = 60) => ({
  price: (ENTRY * BigInt(100 + percent)) / 100n,
  timestamp: NOW - age,
});
const plant = (props: Partial<Parameters<typeof Plant>[0]> = {}) =>
  render(
    <Plant asset="XLM" amount={AMOUNT} entryPrice={ENTRY} price={at(0)} now={NOW} {...props} />,
  );

describe("<Plant/>", () => {
  it.each([
    [35, "Florece", "67,50 USDC", "+35,0 %"],
    [20, "Florece", "60,00 USDC", "+20,0 %"],
    [19, "Crece", "59,50 USDC", "+19,0 %"],
    [5, "Crece", "52,50 USDC", "+5,0 %"],
    [0, "Brote", "50,00 USDC", "0,0 %"],
    [-5, "Marchita", "47,50 USDC", "−5,0 %"],
    [-19, "Marchita", "40,50 USDC", "−19,0 %"],
    [-20, "Podrida", "40,00 USDC", "−20,0 %"],
  ])("at %i %% shows %s with its value and change", (change, label, value, percent) => {
    plant({ price: at(change) });
    expect(screen.getByRole("img", { name: `Margarita: ${label}` })).toBeTruthy();
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText(value)).toBeTruthy();
    expect(screen.getByText(percent)).toBeTruthy();
    expect(screen.queryByText("Dormida")).toBeNull();
  });

  it("never rounds a change up to the next threshold", () => {
    plant({ price: { price: ENTRY + (ENTRY * 499n) / 10_000n, timestamp: NOW } });
    expect(screen.getByText("Brote")).toBeTruthy();
    expect(screen.getByText("+4,9 %")).toBeTruthy();
  });

  it("is dormant without an entry price, but keeps the value", () => {
    plant({ entryPrice: null });
    expect(screen.getByText("Dormida")).toBeTruthy();
    expect(screen.getByText("50,00 USDC")).toBeTruthy();
    expect(screen.getByText("— %")).toBeTruthy();
    expect(screen.getByText(/precio al plantar/i)).toBeTruthy();
    expect(screen.queryByText("Brote")).toBeNull();
  });

  it.each([
    ["stale", at(30, 901)],
    ["missing", null],
  ])("is dormant with a %s price and shows no number as current", (_, price) => {
    plant({ price });
    expect(screen.getByText("Dormida")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Margarita: Dormida" })).toBeTruthy();
    expect(screen.getByText("— USDC")).toBeTruthy();
    expect(screen.getByText("— %")).toBeTruthy();
    expect(screen.queryByText("Florece")).toBeNull();
  });

  it("is awake at exactly 15 minutes", () => {
    plant({ price: at(0, 900) });
    expect(screen.getByText("Brote")).toBeTruthy();
  });

  it("accepts custom thresholds and labels", () => {
    plant({
      price: at(10),
      thresholds: { blooming: 10 },
      labels: { blooming: "Blooming", species: "Daisy" },
    });
    expect(screen.getByRole("img", { name: "Daisy: Blooming" })).toBeTruthy();
  });
});

describe("readPlant", () => {
  it("values the plant in USDC, not in dollars, when it knows the USDC price", () => {
    const usdc = { price: 200_000_000_000_000n, timestamp: NOW }; // 2.00
    const reading = readPlant({
      amount: AMOUNT, entryPrice: ENTRY, price: at(0), quotePrice: usdc, now: NOW,
    });
    expect(reading.value).toBe(250_000_000n);
  });

  it("has no value when the USDC price is missing, but still has a state", () => {
    const reading = readPlant({
      amount: AMOUNT, entryPrice: ENTRY, price: at(0), quotePrice: null, now: NOW,
    });
    expect(reading).toMatchObject({ value: null, state: "sprout", change: 0 });
  });
});
