import { describe, expect, it } from "vitest";
import { simulate } from "@luxalgo/prop-firm-sim-core";
import { buildSimOptions, buildTraderProfile } from "../src/lib/prop-sim";

/** A minimal inline ruleset so tests never depend on the live directory. */
const spec = {
  challengeId: "test-2step",
  name: "Test 100K 2-step",
  productType: "cfd" as const,
  currency: "USD",
  accountSize: 100_000,
  fees: { price: 500, billing: "one-time" as const, resetFee: null, activationFee: 0 },
  steps: [
    { profitTargetPct: 10, minTradingDays: 1, maxDays: null },
    { profitTargetPct: 5, minTradingDays: 1, maxDays: null },
  ],
  maxLoss: { pct: 10, mode: "static-initial" as const },
  dailyLoss: {
    pct: 5,
    basis: "prior-day-balance" as const,
    limitBasis: "initial-balance" as const,
    includesOpenPnl: true,
    evaluation: "intraday" as const,
  },
  funded: { profitSplitPct: 80, payoutFrequency: "biweekly" as const },
};

const profile = { winRate: 0.48, avgWinR: 1.6, tradesPerDay: 4, risk: 1 };

describe("prop-sim parameter contract", () => {
  it("passes risk to the engine in percent units, not as a fraction", () => {
    const built = buildTraderProfile(profile);
    expect(built.kind).toBe("parametric");
    if (built.kind !== "parametric") return;
    expect(built.risk).toEqual({ mode: "percent-of-balance", value: 1 });
  });

  it("uses the hosted simulator defaults for engine options", () => {
    expect(buildSimOptions({ paths: 10_000, seed: 42 })).toMatchObject({
      paths: 10_000,
      seed: 42,
      attemptCap: 25,
      simulateFunded: true,
      fundedHorizonDays: 90,
      includeHistograms: true,
      tracePaths: 800,
    });
  });

  it("a 1% risk profile actually passes steps (regression for the 0% bug)", () => {
    const result = simulate(
      spec,
      buildTraderProfile(profile),
      buildSimOptions({ paths: 2_000, seed: 42, tracePaths: 0 }),
    );
    expect(result.perAttempt.passProbability).toBeGreaterThan(0.5);
    expect(result.perAttempt.failureBreakdown.abandoned).toBe(0);
    expect(result.drawdown.histogram?.counts.length).toBeGreaterThan(0);
  });

  it("is deterministic for the same seed", () => {
    const options = buildSimOptions({ paths: 1_000, seed: 7, tracePaths: 0 });
    const a = simulate(spec, buildTraderProfile(profile), options);
    const b = simulate(spec, buildTraderProfile(profile), options);
    expect(a.perAttempt.passProbability).toBe(b.perAttempt.passProbability);
    expect(a.journey.cost.mean).toBe(b.journey.cost.mean);
    expect(a.ev.evTotal).toBe(b.ev.evTotal);
  });
});
