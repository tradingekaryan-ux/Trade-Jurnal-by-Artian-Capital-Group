"use strict";
import type { ReactNode } from "react";

/**
 * Trade record from backtest
 */
export interface BacktestTrade {
  id: string;
  entryTime: number;
  exitTime?: number;
  entryPrice: number;
  exitPrice?: number;
  direction: "long" | "short";
  size: number; // lots / qty / units
  symbol: string;
  sl: number; // stop loss price
  tp: number; // take profit price
  pnl: number; // profit/loss
  status: "open" | "closed" | "hit_sl" | "hit_tp";
  reason?: "sl" | "tp" | "manual" | "signal";
}

/**
 * Backtest engine state
 */
export interface BacktestState {
  initialEquity: number;
  currentEquity: number;
  trades: BacktestTrade[];
  openTrades: BacktestTrade[];
  completedTrades: BacktestTrade[];
  startTime: number;
  endTime: number;
  resolved: boolean;
}

/**
 * Engine options
 */
export interface BacktestOptions {
  /** Initial equity in USD */
  initialEquity: number;
  /** Leverage (max 200) */
  leverage: number;
  /** SL percentage or points */
  sl: number;
  /** TP percentage or points */
  tp: number;
  /** Position size */
  size: number;
}

/**
 * Run a backtest on market data
 * @param bars OHLCV data array sorted by time
 * @param options Backtest configuration
 * @returns Backtest state with all trades
 */
export function runBacktest(
  bars: Array<{ time: number; open: number; high: number; low: number; close: number }>,
  options: BacktestOptions
): BacktestState {
  const { initialEquity, leverage, sl, tp, size } = options;

  const state: BacktestState = {
    initialEquity,
    currentEquity: initialEquity,
    trades: [],
    openTrades: [],
    completedTrades: [],
    startTime: (bars[0]?.time ?? Date.now()) as number,
    endTime: (bars[bars.length - 1]?.time ?? Date.now()) as number,
    resolved: false,
  };

  // Early return if not enough data
  if (bars.length < 2) {
    state.resolved = true;
    return state;
  }

  // Process each bar for trade execution
  for (let i = 1; i < bars.length; i++) {
    const bar = bars[i]!;
    const prevBar = bars[i - 1];

    // Check for open trades - could enter new trades here
    // For now, we'll process existing open trades

    // Process open trades for SL/TP hits
    for (const trade of state.openTrades) {
      if (trade.direction === "long") {
        // Long: SL hit if low <= sl, TP hit if high >= tp
        if (bar.low <= trade.sl) {
          trade.exitPrice = trade.sl;
          trade.exitTime = bar.time;
          trade.pnl = (trade.sl - trade.entryPrice) * trade.size;
          trade.status = "hit_sl";
          moveTrade(trade, state);
        } else if (bar.high >= trade.tp) {
          trade.exitPrice = trade.tp;
          trade.exitTime = bar.time;
          trade.pnl = (trade.tp - trade.entryPrice) * trade.size;
          trade.status = "hit_tp";
          moveTrade(trade, state);
        }
      } else {
        // Short: SL hit if high >= sl, TP hit if low <= tp
        if (bar.high >= trade.sl) {
          trade.exitPrice = trade.sl;
          trade.exitTime = bar.time;
          trade.pnl = (trade.entryPrice - trade.sl) * trade.size;
          trade.status = "hit_sl";
          moveTrade(trade, state);
        } else if (bar.low >= trade.tp) {
          trade.exitPrice = trade.tp;
          trade.exitTime = bar.time;
          trade.pnl = (trade.entryPrice - trade.tp) * trade.size;
          trade.status = "hit_tp";
          moveTrade(trade, state);
        }
      }
    }

    // Check for new trade entries (simplified - could use signal logic)
    // For demo: enter a trade on every bar (not recommended for real backtesting)
    if (Math.random() > 0.95 && state.openTrades.length < 3) {
      const direction: "long" | "short" = Math.random() > 0.5 ? "long" : "short";
      const entryPrice = bar.close;
      const entryTime = bar.time;

      const newTrade: BacktestTrade = {
        id: `trade-${Date.now()}-${i}`,
        entryTime,
        entryPrice,
        direction,
        size,
        symbol: "EURUSD",
        sl,
        tp,
        pnl: 0,
        status: "open" as const,
        reason: "signal" as const,
      };

      state.openTrades.push(newTrade);
      state.trades.push(newTrade);
    }
  }

  // Close any remaining open trades at the last price
  for (const trade of state.openTrades) {
    if (trade.status !== "closed") {
      trade.exitPrice = (bars[bars.length - 1]?.close ?? 0) as number;
      trade.exitTime = (bars[bars.length - 1]?.time ?? 0) as number;
      if (trade.direction === "long") {
        trade.pnl = (trade.exitPrice - trade.entryPrice) * trade.size;
      } else {
        trade.pnl = (trade.entryPrice - trade.exitPrice) * trade.size;
      }
      trade.status = "closed";
      moveTrade(trade, state);
    }
  }

  // Calculate final stats
  state.completedTrades = state.trades.filter((t) => t.status !== "open") as BacktestTrade[];
  state.currentEquity = initialEquity + state.completedTrades.reduce(
    (sum, t) => sum + t.pnl,
    0
  ) as number;
  state.resolved = true;

  return state;
}

/**
 * Move a trade from openTrades to completedTrades
 */
function moveTrade(
  trade: BacktestTrade,
  state: BacktestState
): void {
  const fromIndex = state.openTrades.indexOf(trade);
  if (fromIndex > -1) {
    state.openTrades.splice(fromIndex, 1);
  }
  // Already in trades array from when it was created
}

/**
 * Calculate position size based on risk percentage
 */
export function calculateSizeFromRisk(
  initialEquity: number,
  riskPercent: number,
  slDistance: number,
  leverage: number
): number {
  // Risk amount in USD
  const riskAmount = initialEquity * (riskPercent / 100);
  // Position size based on SL distance and leverage
  // Position size = Risk / (SL distance * point value)
  // For simplicity, assuming 1 point = 1 unit and leverage adjusts margin
  const positionSize = riskAmount / slDistance;
  return Math.min(positionSize, initialEquity * leverage / 100) as number;
}

/**
 * Format number with commas
 */
export function formatNumber(num: number): string {
  return num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Format currency
 */
export function formatCurrency(amount: number): string {
  return `$${formatNumber(amount)}`;
}

/**
 * Backtest results summary
 */
export interface BacktestResults {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  netPnL: number;
  grossProfit: number;
  grossLoss: number;
  averageTrade: number;
  profitFactor: number;
  expectancy: number;
  maxDrawdown: number;
  SharpeRatio?: number;
}

/**
 * Generate results summary from trades
 */
export function generateResults(trades: BacktestTrade[]): BacktestResults {
  const totalTrades = trades.length;
  const winningTrades = trades.filter((t) => t.pnl > 0).length;
  const losingTrades = trades.filter((t) => t.pnl < 0).length;
  const winRate = totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0;

  const netPnL = trades.reduce((sum, t) => sum + t.pnl, 0) as number;
  const grossProfit = trades
    .filter((t) => t.pnl > 0)
    .reduce((sum, t) => sum + t.pnl, 0) as number;
  const grossLoss = Math.abs(
    trades.filter((t) => t.pnl < 0).reduce((sum, t) => sum + t.pnl, 0)
  ) as number;

  const averageTrade =
    totalTrades > 0 ? netPnL / totalTrades : 0;

  // Profit factor = gross profit / gross loss
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : totalTrades > 0 ? ("inf" as number) : 0;

  // Expectancy = (win rate * avg win) - (loss rate * avg loss)
  const avgWin =
    winningTrades > 0
      ? trades.filter((t) => t.pnl > 0).reduce((sum, t) => sum + t.pnl, 0) /
        winningTrades
      : 0;
  const avgLoss =
    losingTrades > 0
      ? Math.abs(
          trades.filter((t) => t.pnl < 0).reduce((sum, t) => sum + t.pnl, 0) /
            losingTrades
        )
      : 0;

  const expectancy = (winRate / 100) * avgWin - ((100 - winRate) / 100) * avgLoss;

  // Max drawdown calculation
  let maxDrawdown = 0 as number;
  let runningPeak = 0 as number;
  let currentEquity = 0 as number;

  // Sort trades by exit time
  const sortedTrades = [...trades].sort(
    (a, b) => (a.exitTime ?? a.entryTime) - (b.exitTime ?? b.entryTime)
  ) as BacktestTrade[];

  for (const trade of sortedTrades) {
    currentEquity += trade.pnl;
    if (currentEquity > runningPeak) {
      runningPeak = currentEquity;
    }
    const drawdown = runningPeak - currentEquity;
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown;
    }
  }

  return {
    totalTrades,
    winningTrades,
    losingTrades,
    winRate,
    netPnL,
    grossProfit,
    grossLoss,
    averageTrade,
    profitFactor: isFinite(profitFactor) ? profitFactor : 0,
    expectancy,
    maxDrawdown,
  };
}