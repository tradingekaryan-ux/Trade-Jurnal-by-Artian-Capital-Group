"use client";

import { useEffect, useState } from "react";

// Vela CDN - loaded dynamically, no npm install needed
// This approach avoids package.json workspace:* issues
const Vela = {
  coreUrl: "https://unpkg.com/@luxalgo/vela@0.11.1/dist/vela.min.js",
  workspaceUrl: "https://unpkg.com/@luxalgo/vela@0.11.1/dist/vela-workspace.min.js",
  loaded: false,
  onReadyCallbacks: [] as Function[],
  init: function (onReady: Function) {
    if (this.loaded && onReady) return onReady();
    if (!this.loaded && onReady) this.onReadyCallbacks.push(onReady);
    if (this.loaded) return;
    this.loaded = true;
    const head = document.head;
    const coreScript = document.createElement("script");
    coreScript.src = this.coreUrl;
    coreScript.charset = "utf-8";
    coreScript.defer = true;
    coreScript.onload = () => {
      const wsScript = document.createElement("script");
      wsScript.src = this.workspaceUrl;
      wsScript.charset = "utf-8";
      wsScript.defer = true;
      wsScript.onload = () => {
        console.log("Vela CDN loaded successfully");
        this.onReadyCallbacks.forEach((cb) => cb());
        this.onReadyCallbacks = [];
      };
      head.appendChild(wsScript);
    };
    head.appendChild(coreScript);
  },
  ready: function (onReady: Function) {
    if (this.loaded) {
      onReady();
    } else {
      this.init(onReady);
    }
  },
};

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useVizTokens } from "@/components/charts/tokens";
import { runBacktest, BacktestOptions, BacktestState, generateResults } from "@/lib/backtest-engine";
import { BacktestChart } from "@/components/charts/backtest-chart";

export default function BacktestPage() {
  const tokens = useVizTokens();
  const [step, setStep] = useState<"configure" | "running" | "results">("configure");
  const [state, setState] = useState<BacktestState | null>(null);
  const [results, setResults] = useState<{
    totalTrades: number;
    winRate: number;
    netPnL: number;
    expectancy: number;
    profitFactor: number;
    maxDrawdown: number;
  } | null>(null);

  const [bars, setBars] = useState<Array<{ time: number; open: number; high: number; low: number; close: number }>>([]);
  const [symbol, setSymbol] = useState<string>("EURUSD");
  const [resolution, setResolution] = useState<"1d" | "1h" | "15m">("1d");

  const [equity, setEquity] = useState(10000);
  const [leverage, setLeverage] = useState(100);
  const [sl, setSl] = useState(0.02);
  const [tp, setTp] = useState(0.05);
  const [size, setSize] = useState(1);

  // Chart callbacks
  const handleBuy = (price: number, index: number) => {
    console.log(`Buy at ${price}, index ${index}`);
  };

  const handleSell = (price: number, index: number) => {
    console.log(`Sell at ${price}, index ${index}`);
  };

  const handleSlTpEdit = (tradeId: string, type: "sl" | "tp", value: number) => {
    console.log(`Editing ${type} for ${tradeId} to ${value}`);
  };

  const startBacktest = () => {
    if (bars.length < 10) {
      alert("Not enough data for backtest. Please import more bars.");
      return;
    }

    const options: BacktestOptions = {
      initialEquity: equity,
      leverage: leverage,
      sl: sl,
      tp: tp,
      size,
    };

    const newState = runBacktest(bars, options);
    setState(newState);
    setResults(generateResults(newState.trades));
    setStep("results");
  };

  const handleTradeSelect = (trade: any) => {
    // Navigate chart to this trade
    console.log("Navigating to trade:", trade);
  };

  const handleSave = () => {
    // Save backtest data
    console.log("Saving backtest data", state);
    alert("Backtest data saved!");
    setStep("configure");
    setState(null);
    setResults(null);
  };

  const handleDelete = () => {
    // Delete backtest data
    setState(null);
    setResults(null);
    setStep("configure");
    alert("Backtest data deleted");
  };

  return (
    <div className="min-h-screen p-6">
      <h1 className="mb-6 text-2xl font-bold">Backtest</h1>

      {step === "configure" && (
        <Card className="p-6 max-w-2xl mx-auto">
          <h2 className="mb-4 text-xl font-semibold">Backtest Configuration</h2>

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">Symbol</label>
              <input
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full border rounded px-3 py-2 focus:ring-2 focus:ring-primary"
                placeholder="EURUSD, AAPL, etc."
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Resolution</label>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as any)}
                className="w-full border rounded px-3 py-2 focus:ring-2 focus:ring-primary"
              >
                <option value="1d">Daily (1D)</option>
                <option value="1h">Hourly (1H)</option>
                <option value="15m">15 Minutes</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">Initial Equity</label>
              <input
                type="number"
                value={equity}
                onChange={(e) => setEquity(parseFloat(e.target.value) || 0)}
                className="w-full border rounded px-3 py-2 focus:ring-2 focus:ring-primary"
                placeholder="10000"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Leverage</label>
              <select
                value={leverage}
                onChange={(e) => setLeverage(parseInt(e.target.value) || 100)}
                className="w-full border rounded px-3 py-2 focus:ring-2 focus:ring-primary"
              >
                <option value="1">1x</option>
                <option value="50">50x</option>
                <option value="100">100x</option>
                <option value="200">200x (max)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">SL (% or points)</label>
              <input
                type="number"
                value={sl}
                onChange={(e) => setSl(parseFloat(e.target.value) || 0)}
                className="w-full border rounded px-3 py-2 focus:ring-2 focus:ring-primary"
                placeholder="0.02"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">TP (% or points)</label>
              <input
                type="number"
                value={tp}
                onChange={(e) => setTp(parseFloat(e.target.value) || 0)}
                className="w-full border rounded px-3 py-2 focus:ring-2 focus:ring-primary"
                placeholder="0.05"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">Position Size</label>
              <input
                type="number"
                value={size}
                onChange={(e) => setSize(parseFloat(e.target.value) || 1)}
                className="w-full border rounded px-3 py-2 focus:ring-2 focus:ring-primary"
                placeholder="1.0"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Asset Type</label>
              <select
                className="w-full border rounded px-3 py-2 focus:ring-2 focus:ring-primary"
              >
                <option value="cfd">CFD</option>
                <option value="futures">Futures</option>
                <option value="crypto-spot">Crypto Spot</option>
                <option value="crypto-perp">Crypto Perpetual</option>
                <option value="stock">US Stock</option>
              </select>
            </div>
          </div>

          <div className="mt-6">
            <Button
              onClick={() => {
                if (bars.length === 0) {
                  setBars(generateSampleData());
                }
                setStep("running");
              }}
              variant="outline"
            >
              Start Backtest
</Button>
            <Button
              onClick={() => setStep("configure")}
              variant="outline"
            >
              Back
            </Button>
          </div>
        </Card>
      )}

      {step === "running" && (
        <Card className="p-6 max-w-2xl mx-auto h-full">
          <h2 className="mb-4 text-xl font-semibold">Backtest Running</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Processing {bars.length} bars of {symbol} data...
          </p>

          <BacktestChart
            bars={bars}
            onBuy={handleBuy}
            onSell={handleSell}
            onSlTpEdit={handleSlTpEdit}
          />

          <div className="mt-6">
            <Button
              onClick={() => setStep("results")}
              variant="outline"
            >
              Stop Backtest
</Button>
            <Button
              onClick={() => setStep("configure")}
              variant="outline"
            >
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {step === "results" && (
        <Card className="p-6 max-w-2xl mx-auto h-full">
          <h2 className="mb-4 text-xl font-semibold">Backtest Results</h2>

          {results?.totalTrades !== undefined && results?.winRate !== undefined && (
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div>
                <p className="font-medium">Total Trades</p>
                <p className="text-2xl font-bold">{results?.totalTrades}</p>
              </div>
              <div>
                <p className="font-medium">Win Rate</p>
                <p className="text-2xl font-bold">{results?.winRate?.toFixed(1) ?? "-"}%</p>
              </div>
            </div>
          )}

          {results && (
            <div>
              <p className="font-medium">Net P&L</p>
              <p className="text-2xl font-bold profit">
                ${results?.netPnL?.toFixed(2) ?? "-"}
              </p>
            </div>
          )}

          {state && state.trades.length > 0 && (
            <div className="mt-6 h-64 overflow-y-auto">
              <p className="font-medium mb-2">Trade List</p>
              <div className="space-y-2">
                {state.trades
                  .slice(0, 10)
                  .map((trade) => (
                    <div
                      key={trade.id}
                      className="p-3 rounded border border-muted/30 hover:bg-muted/20 cursor-pointer"
                      onClick={() => handleTradeSelect(trade)}
                    >
                      <div className="font-small text-muted-foreground">
                        {trade.direction} • {trade.status} • P&L: ${trade.pnl.toFixed(2)}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {state && state.trades.length > 0 && (
            <div className="mt-6">
              <p className="font-medium">Edge Analysis</p>
              <p className="mt-2 text-sm text-muted-foreground">
                expectancy: {results?.expectancy?.toFixed(2) ?? "-"}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                profit factor: {results?.profitFactor?.toFixed(2) ?? "-"}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                max drawdown: ${results?.maxDrawdown?.toFixed(2) ?? "-"}
              </p>
            </div>
          )}

          <div className="mt-6">
            <Button
              onClick={() => setStep("running")}
              variant="outline"
            >
              Re-run Backtest
            </Button>
            <Button
              onClick={() => setStep("configure")}
              variant="outline"
            >
              New Backtest
            </Button>
            <Button
              onClick={() => handleSave()}
              variant="outline"
              className="ml-2"
            >
              Save
            </Button>
            <Button
              onClick={() => handleDelete()}
              variant="destructive"
            >
              Delete
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function formatPnL(pnl: number): string {
  return `$${pnl.toFixed(2)}`;
}

function generateSampleData(): Array<{ time: number; open: number; high: number; low: number; close: number }> {
  const bars = [];
  const basePrice = 1.1000;
  let price = basePrice;

  for (let i = 0; i < 100; i++) {
    const time = Date.now() - (100 - i) * 86400000;
    const change = (Math.random() - 0.5) * 0.002;
    price = Math.max(0.8, Math.min(1.3, price + change));

    const high = price + Math.random() * 0.001;
    const low = price - Math.random() * 0.001;
    const open = price + (Math.random() - 0.5) * 0.0005;
    const close = price + (Math.random() - 0.5) * 0.0005;

    bars.push({
      time,
      open: parseFloat(open.toFixed(5)),
      high: parseFloat(high.toFixed(5)),
      low: parseFloat(low.toFixed(5)),
      close: parseFloat(close.toFixed(5)),
    });
  }

  return bars;
}