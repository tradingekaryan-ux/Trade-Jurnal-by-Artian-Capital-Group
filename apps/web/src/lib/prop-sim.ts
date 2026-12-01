import type { SimOptionsInput, TraderProfileInput } from "@luxalgo/prop-firm-sim-core";

/**
 * Build the trader profile passed to the engine.
 *
 * IMPORTANT: the engine's `risk.value` is expressed in **percent units** —
 * `riskAmount()` divides it by 100 internally. Passing a fraction (e.g. 0.01
 * for 1%) makes every attempt stall until the 365-day safety cap and produces
 * a 0% pass rate. Keep `value` in the same unit the UI shows the user.
 */
export function buildTraderProfile(params: {
  winRate: number;
  avgWinR: number;
  tradesPerDay: number;
  /** Percent per trade, e.g. 1 means 1%. */
  risk: number;
  avgLossR?: number;
}): TraderProfileInput {
  return {
    kind: "parametric",
    winRate: params.winRate,
    avgWinR: params.avgWinR,
    avgLossR: params.avgLossR ?? 1,
    tradesPerDay: params.tradesPerDay,
    tradesPerDayModel: "fixed",
    risk: { mode: "percent-of-balance", value: params.risk },
  };
}

/** Build engine options with the same defaults used by the hosted simulator. */
export function buildSimOptions(params: {
  paths: number;
  seed: number;
  /** Number of traced paths for fan charts / trace views. */
  tracePaths?: number;
}): SimOptionsInput {
  return {
    paths: params.paths,
    seed: params.seed,
    attemptCap: 25,
    simulateFunded: true,
    fundedHorizonDays: 90,
    includeHistograms: true,
    tracePaths: params.tracePaths ?? 800,
  };
}
