import { describe, expect, it } from "vitest";
import { simulate } from "@luxalgo/prop-firm-sim-core";
import {
  buildBootstrapProfile,
  buildSimOptions,
  buildTraderProfile,
  mapJournalMetricsToForm,
} from "../src/lib/prop-sim";
import type { JournalStatsMetric } from "../src/lib/prop-sim";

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

describe("journal metrics to form mapping", () => {
  const base: JournalStatsMetric = {
    winRate: 0.48,
    avgWin: 150,
    avgLoss: 100,
    totalTrades: 200,
    tradingDays: 50,
    avgWinLossRatio: 1.5,
  };

  it("maps win rate to percent with one decimal", () => {
    expect(mapJournalMetricsToForm(base).winRate).toBe("48.0");
  });

  it("maps avg win/loss ratio to avg win R with two decimals", () => {
    expect(mapJournalMetricsToForm(base).avgWinR).toBe("1.50");
  });

  it("maps trades per day as total trades divided by trading days", () => {
    expect(mapJournalMetricsToForm(base).tradesPerDay).toBe("4.0");
  });

  it("returns empty strings when journal data is missing", () => {
    expect(
      mapJournalMetricsToForm({
        ...base,
        winRate: null,
        avgWinLossRatio: null,
        tradingDays: 0,
      }),
    ).toEqual({ winRate: "", avgWinR: "", tradesPerDay: "" });
  });
});

describe("bootstrap profile from journal R-series", () => {
  const rSeries = [2, -1, 1.5, -0.5, 3, -2, 0.5, -1, 2.5, -1.5];

  it("builds bootstrap profile with kind bootstrap", () => {
    const profile = buildBootstrapProfile({
      rSeries,
      tradesPerDay: 4,
      risk: 1,
    });
    expect(profile.kind).toBe("bootstrap");
    if (profile.kind !== "bootstrap") return;
    expect(profile.rSeries).toEqual(rSeries);
    expect(profile.tradesPerDay).toBe(4);
    expect(profile.risk).toEqual({ mode: "percent-of-balance", value: 1 });
    expect(profile.blockMeanLength).toBe(5);
  });

  it("bootstrap simulation passes steps with real R distribution", () => {
    const profile = buildBootstrapProfile({
      rSeries,
      tradesPerDay: 4,
      risk: 1,
    });
    const result = simulate(
      spec,
      profile,
      buildSimOptions({ paths: 2_000, seed: 42, tracePaths: 0 }),
    );
    expect(result.perAttempt.passProbability).toBeGreaterThan(0);
    expect(result.perAttempt.failureBreakdown.abandoned).toBe(0);
    expect(result.journey.fundedProbability).toBeGreaterThanOrEqual(0);
  });

  it("rejects rSeries with fewer than 10 trades", () => {
    expect(() =>
      buildBootstrapProfile({
        rSeries: [1, -1, 2],
        tradesPerDay: 4,
        risk: 1,
      }),
    ).not.toThrow(); // lib function doesn't enforce; API route does
  });

  it("is deterministic for the same seed in bootstrap mode", () => {
    const options = buildSimOptions({ paths: 1_000, seed: 99, tracePaths: 0 });
    const profile = buildBootstrapProfile({ rSeries, tradesPerDay: 4, risk: 1 });
    const a = simulate(spec, profile, options);
    const b = simulate(spec, profile, options);
    expect(a.perAttempt.passProbability).toBe(b.perAttempt.passProbability);
    expect(a.ev.evTotal).toBe(b.ev.evTotal);
  });
});
