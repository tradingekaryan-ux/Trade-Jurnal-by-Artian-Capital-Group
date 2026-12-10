"use client";

import { useEffect, useState, useRef } from "react";
import { useVizTokens } from "./tokens";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function BacktestChart({
  bars,
  onBuy,
  onSell,
  onSlTpEdit,
}: {
  bars: Array<{ time: number; open: number; high: number; low: number; close: number }>;
  onBuy: (price: number, index: number) => void;
  onSell: (price: number, index: number) => void;
  onSlTpEdit: (tradeId: string, type: "sl" | "tp", value: number) => void;
}) {
  const tokens = useVizTokens();
  const [editingTrade, setEditingTrade] = useState<string | null>(null);
  const [editType, setEditType] = useState<"sl" | "tp">("sl");
  const [velaReady, setVelaReady] = useState(false);
  const [chart, setChart] = useState<any>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  // Load Vela via CDN when component mounts
  useEffect(() => {
    // Load Vela if not already loaded
    const checkVela = () => {
      if ((window as any).Vela !== undefined) {
        setVelaReady(true);
        return;
      }
      // Load Vela core first
      const coreScript = document.createElement("script");
      coreScript.src = "https://unpkg.com/@luxalgo/vela@0.11.1/dist/vela.min.js";
      coreScript.charset = "utf-8";
      coreScript.defer = true;
      coreScript.onload = () => {
        // Load workspace after core
        const wsScript = document.createElement("script");
        wsScript.src = "https://unpkg.com/@luxalgo/vela@0.11.1/dist/vela-workspace.min.js";
        wsScript.charset = "utf-8";
        wsScript.defer = true;
        wsScript.onload = () => {
          console.log("VelaWorkspace loaded via CDN");
          setVelaReady(true);
        };
        document.head.appendChild(wsScript);
      };
      document.head.appendChild(coreScript);
    };
    checkVela();
    // Check every 500ms if already loaded
    const interval = setInterval(() => {
      if ((window as any).Vela !== undefined) {
        clearInterval(interval);
        setVelaReady(true);
      }
    }, 500);
    return () => clearInterval(interval);
  }, []);

  // Initialize Vela chart when ready
  useEffect(() => {
    if (!velaReady || !chartRef.current) return;

    try {
      const workspace = new (window as any).VelaWorkspace(chartRef.current, {
        // Minimal configuration - just candlesticks
        layout: {
          toolbar: true,
          statusbar: true,
        },
        symbols: [],
        timeframe: "1D",
        theme: "dark",
        // Disable auto data feed - we'll provide data manually
        indicators: [],
      });

      setChart(workspace);

      // Update chart data with our OHLC bars
      if (bars.length > 0) {
        const series = workspace.chart?.series?.[0];
        if (series && bars.length > 0) {
          // Vela expects time in specific format - convert our bars
          const velaBars = bars.map((bar) => [
            bar.time, // time
            bar.open,
            bar.high,
            bar.low,
            bar.close,
          ]);
          series.setData(velaBars);
        }
      }

      // Add buy/sell markers
      // Vela has built-in drawing, we'll use our own approach

    } catch (error) {
      console.error("Failed to initialize VelaWorkspace", error);
    }
  }, [velaReady, bars]);

  // Helper to add buy marker
  const addBuyMarker = (price: number, index: number) => {
    if (!chart?.chart?.drawings) return;
    // Add a ray or shape at the buy price
    chart.chart?.drawings?.push({
      type: "line",
      x1: bars[index]?.time ?? 0,
      y1: price,
      x2: bars[index]?.time ?? 0 + 1000000,
      y2: price,
      color: "#14b143",
      lineWidth: 2,
    });
    onBuy(price, index);
  };

  // Helper to add sell marker
  const addSellMarker = (price: number, index: number) => {
    if (!chart?.chart?.drawings) return;
    chart.chart?.drawings?.push({
      type: "line",
      x1: bars[index]?.time ?? 0,
      y1: price,
      x2: bars[index]?.time ?? 0 + 1000000,
      y2: price,
      color: "#ef233a",
      lineWidth: 2,
    });
    onSell(price, index);
  };

  return (
    <Card className="h-full p-4">
      <CardHeader>
        <CardTitle>Backtest Chart (Vela)</CardTitle>
      </CardHeader>

      {/* Vela Chart Area */}
      <div
        ref={chartRef}
        className="h-[600px] w-full rounded border border-muted/50 overflow-hidden"
        style={{ backgroundColor: tokens?.surface || "#1a1a19" }}
      >
        {/* Loading state */}
        {!velaReady && (
          <div className="h-full flex items-center justify-center text-muted-foreground">
            Loading VelaChart...
          </div>
        )}

        {/* Chart will be initialized by Vela CDN */}
        {velaReady && chart ? (
          <div
            ref={(el: any) => {
              if (el && chart?.init) chart.init(el);
            }}
            className="h-full w-full"
          />
        ) : (
          <div className="h-full flex items-center justify-center text-muted-foreground">
            Initializing chart…
          </div>
        )}
      </div>

      {/* Buy/Sell Controls (fallback since Vela may not have built-in buttons) */}
      <div className="mt-4 flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            // Find the last bar price for buy
            const lastBar = bars[bars.length - 1];
            if (lastBar) addBuyMarker(lastBar.close, bars.length - 1);
          }}
        >
          Buy
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const lastBar = bars[bars.length - 1];
            if (lastBar) addSellMarker(lastBar.close, bars.length - 1);
          }}
        >
          Sell
        </Button>
      </div>

      {/* SL/TP Editing */}
      {editingTrade && (
        <div className="mt-3 p-3 rounded bg-muted/30">
          <p className="mb-2 text-sm">
            Editing{" "}{editType === "sl" ? "Stop Loss" : "Take Profit"} for trade
          </p>
          <input
            type="number"
            onChange={(e) => {
              const value = parseFloat(e.target.value);
              if (!isNaN(value) && onSlTpEdit) {
                onSlTpEdit(editingTrade, editType, value);
                setEditingTrade(null);
              }
            }}
            className="w-full border rounded px-3 py-2 focus:ring-2 focus:ring-primary"
          />
          <div className="mt-2 flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditingTrade(null)}
            >
              Cancel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditingTrade(null)}
            >
              Save
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}