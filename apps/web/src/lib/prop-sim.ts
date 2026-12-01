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

/** Metrik yang diambil dari /api/stats (computeOverview di journal-core). */
export interface JournalStatsMetric {
  winRate: number | null; // 0..1
  avgWin: number | null;
  avgLoss: number | null;
  totalTrades: number;
  tradingDays: number;
  avgWinLossRatio: number | null;
}

/** Peta metrik jurnal ke nilai form prop-sim. Tidak mengubah input — hanya menampilkan. */
export function mapJournalMetricsToForm(m: JournalStatsMetric) {
  const winRate = m.winRate != null ? (m.winRate * 100).toFixed(1) : "";
  const avgWinR = m.avgWinLossRatio != null ? m.avgWinLossRatio.toFixed(2) : "";
  const tradesPerDay = m.tradingDays > 0 ? (m.totalTrades / m.tradingDays).toFixed(1) : "";
  return { winRate, avgWinR, tradesPerDay };
}

/** Hasil analisis R-multiple dari jurnal, untuk bootstrap profil distribusi per trade. */
export interface BootstrapRSeries {
  count: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number; // 0..1
  avgR: number;
  /** R-multiple per trade, siap digunakan sebagai `rSeries` engine bootstrap. */
  rSeries: number[];
}

/** Peta hasil journal-trades endpoint ke BootstrapProfile engine. */
export function buildBootstrapProfile(params: {
  rSeries: BootstrapRSeries["rSeries"];
  tradesPerDay: number;
  /** Percent per trade, e.g. 1 means 1%. */
  risk: number;
  /** Jumlah trade historis yang di-resample per blok bootstrap (default 5). */
  blockMeanLength?: number;
}): TraderProfileInput {
  return {
    kind: "bootstrap",
    tradesPerDay: params.tradesPerDay,
    tradesPerDayModel: "fixed",
    risk: { mode: "percent-of-balance", value: params.risk },
    rSeries: params.rSeries,
    blockMeanLength: params.blockMeanLength ?? 5,
  };
}
