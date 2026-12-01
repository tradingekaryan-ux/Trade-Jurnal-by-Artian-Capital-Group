"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BarChart2,
  Calendar,
  CheckCircle2,
  DollarSign,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { cn, fmtNumber } from "@/lib/utils";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart as RechartsLineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Ci = { low: number; high: number };
type Dist = {
  mean: number;
  min: number;
  max: number;
  p05: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  p95: number;
};
type Histogram = { min: number; max: number; binWidth: number; counts: number[] };
type Step = {
  index: number;
  reached: number;
  passed: number;
  passProbability: number;
  passProbabilityCi: Ci;
  failureBreakdown: Record<string, number>;
};
type TracePath = {
  pathIndex: number;
  outcome: string;
  equity: number[];
  floor: number[];
  dailyFloor: (number | null)[];
  stepBoundaries?: number[];
};

/** Mirrors `SimResult` from @luxalgo/prop-firm-sim-core plus challenge metadata. */
export type PropSimResult = {
  schemaVersion: number;
  engineVersion: string;
  challenge: {
    firm: string;
    name: string;
    provenance: string;
    inferredFields: string[];
  };
  perAttempt: {
    attemptsObserved: number;
    passProbability: number;
    passProbabilityCi: Ci;
    failureBreakdown: Record<string, number>;
    avgDaysWhenPassed: number | null;
    avgDaysWhenFailed: number | null;
    stagnationDays: Dist;
    steps: Step[];
  };
  journey: {
    fundedProbability: number;
    fundedProbabilityCi: Ci;
    attemptCap: number;
    attempts: Dist;
    attemptsHistogram: Histogram | null;
    cost: Dist;
    costHistogram: Histogram | null;
    costGivenFunded: Dist | null;
    daysToFunded: Dist | null;
  };
  funded: {
    horizonTradingDays: number;
    payoutTotal: Dist;
    payoutTotalGivenFunded: Dist | null;
    blownProbability: number;
    avgPayoutEvents: number;
    payoutProbability: number;
    daysToFirstPayout: Dist | null;
  } | null;
  ev: {
    evTotal: number;
    evStandardError: number;
    pPositive: number;
    net: Dist;
    netHistogram: Histogram | null;
  };
  drawdown: { maxDrawdownPct: Dist; histogram: Histogram | null };
  trace?: { challenge: TracePath[]; funded: TracePath[] };
  assumptions: {
    flags: Array<{ id: string; detail: string; source: "dataset" | "engine" }>;
    disclaimer: string;
  };
  meta: { paths: number; seed: number | string };
};

const pct = (value: number | null | undefined, digits = 1) =>
  value == null ? "—" : `${fmtNumber(value * 100, digits)}%`;
const money = (value: number | null | undefined) =>
  value == null ? "—" : `$${fmtNumber(value, 2)}`;

/**
 * Recharts writes SVG presentation attributes (stroke/fill), and browsers do
 * not resolve `var(--x)` inside those attributes. Resolve the theme tokens to
 * concrete colors instead, and re-read them whenever the theme class flips.
 */
function useChartTheme() {
  const [theme, setTheme] = useState({
    primary: "#a855f7",
    destructive: "#fb7185",
    muted: "#9a93b0",
    grid: "#282139",
  });
  useEffect(() => {
    const read = () => {
      const style = getComputedStyle(document.documentElement);
      const token = (name: string, fallback: string) =>
        style.getPropertyValue(name).trim() || fallback;
      setTheme({
        primary: token("--primary", "#a855f7"),
        destructive: token("--destructive", "#fb7185"),
        muted: token("--muted-foreground", "#9a93b0"),
        grid: token("--border", "#282139"),
      });
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return theme;
}

type TooltipRow = {
  name?: string | number;
  value?: unknown;
  color?: string;
  stroke?: string;
};

/** Theme-aware replacement for the default white Recharts tooltip. */
function ChartTooltip({
  active,
  payload,
  label,
  maxItems = 8,
  formatValue,
  labelFormatter,
}: {
  active?: boolean;
  payload?: TooltipRow[];
  label?: string | number;
  maxItems?: number;
  formatValue?: (value: unknown) => string;
  labelFormatter?: (label: string | number) => string;
}) {
  if (!active || !payload?.length) return null;
  const rows = payload.slice(0, maxItems);
  const hidden = payload.length - rows.length;
  const display = (value: unknown) => {
    if (formatValue) return formatValue(value);
    if (Array.isArray(value)) return value.map((v) => fmtNumber(Number(v), 0)).join(" – ");
    return typeof value === "number" ? value.toLocaleString() : String(value ?? "");
  };
  return (
    <div className="pointer-events-none min-w-[9rem] rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-xl">
      {label !== undefined && (
        <p className="mb-1 font-medium">{labelFormatter ? labelFormatter(label) : label}</p>
      )}
      <div className="space-y-0.5">
        {rows.map((row, index) => (
          <div key={`${row.name ?? "series"}-${index}`} className="flex items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: row.color ?? row.stroke ?? "currentColor" }}
            />
            <span className="text-muted-foreground">{row.name}</span>
            <span className="ml-auto font-mono font-medium">{display(row.value)}</span>
          </div>
        ))}
        {hidden > 0 && <p className="text-muted-foreground">+{hidden} jalur lainnya</p>}
      </div>
    </div>
  );
}

function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}) {
  return (
    <Card>
      <CardContent className="pt-4">
        <div className="flex items-start gap-3">
          <div className={cn("rounded-lg p-2", color)}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{title}</p>
            <p className="truncate text-xl font-bold">{value}</p>
            {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function HistogramChart({
  histogram,
  label,
}: {
  histogram: Histogram | null | undefined;
  label: string;
}) {
  const theme = useChartTheme();
  if (!histogram || !histogram.counts.length) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Histogram {label} tidak tersedia.
      </p>
    );
  }
  const chartData = histogram.counts.map((count, i) => ({
    range: `${(histogram.min + i * histogram.binWidth).toFixed(2)} – ${(
      histogram.min +
      (i + 1) * histogram.binWidth
    ).toFixed(2)}`,
    count,
  }));
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <ResponsiveContainer width="100%" height={250}>
        <BarChart data={chartData} layout="vertical">
          <CartesianGrid stroke={theme.grid} strokeDasharray="3 3" opacity={0.4} />
          <XAxis type="number" dataKey="count" tick={{ fill: theme.muted, fontSize: 10 }} />
          <YAxis
            dataKey="range"
            type="category"
            width={110}
            tick={{ fill: theme.muted, fontSize: 10 }}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: theme.primary, fillOpacity: 0.12 }} />
          <Bar dataKey="count" name="Frekuensi" fill={theme.primary} radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function DistributionCard({
  title,
  dist,
  histogram,
  label,
  kind = "number",
}: {
  title: string;
  dist: Dist | null | undefined;
  histogram?: Histogram | null;
  label: string;
  kind?: "number" | "money" | "percent";
}) {
  if (!dist) return null;
  const format = (value: number) =>
    kind === "money"
      ? money(value)
      : kind === "percent"
        ? `${fmtNumber(value, 2)}%`
        : fmtNumber(value, 2);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-3 gap-2 text-xs sm:grid-cols-6">
          {(
            [
              ["mean", dist.mean],
              ["p05", dist.p05],
              ["p25", dist.p25],
              ["p50", dist.p50],
              ["p75", dist.p75],
              ["p95", dist.p95],
            ] as const
          ).map(([key, value]) => (
            <div key={key}>
              <p className="text-muted-foreground">{key}</p>
              <p className="font-mono font-medium">{format(value)}</p>
            </div>
          ))}
        </div>
        {histogram !== undefined && <HistogramChart histogram={histogram} label={label} />}
      </CardContent>
    </Card>
  );
}

/** 800-path style fan chart with p05–p95 and p25–p75 bands + median loss floor. */
function EquityFanChart({ trace }: { trace: PropSimResult["trace"] }) {
  const theme = useChartTheme();
  const paths = (trace?.challenge ?? []).filter((path) => path.equity.length > 0);
  if (!paths.length) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Belum ada trace. Jalankan ulang simulasi untuk menghasilkan fan chart.
      </p>
    );
  }
  const maxLen = Math.max(...paths.map((path) => path.equity.length));
  const points = Array.from({ length: maxLen }, (_, day) => {
    const equities = paths
      .map((path) => path.equity[day])
      .filter((value): value is number => typeof value === "number")
      .sort((a, b) => a - b);
    const floors = paths
      .map((path) => path.floor[day])
      .filter((value): value is number => typeof value === "number")
      .sort((a, b) => a - b);
    const at = (values: number[], q: number) =>
      values.length ? values[Math.min(values.length - 1, Math.floor(values.length * q))] : 0;
    return {
      day,
      band95: [at(equities, 0.05), at(equities, 0.95)] as [number, number],
      band50: [at(equities, 0.25), at(equities, 0.75)] as [number, number],
      median: at(equities, 0.5),
      floor: at(floors, 0.5),
    };
  });

  return (
    <ResponsiveContainer width="100%" height={380}>
      <AreaChart data={points}>
        <CartesianGrid stroke={theme.grid} strokeDasharray="3 3" opacity={0.45} />
        <XAxis dataKey="day" tick={{ fill: theme.muted, fontSize: 10 }} />
        <YAxis
          tickFormatter={(value) => fmtNumber(value, 0)}
          tick={{ fill: theme.muted, fontSize: 10 }}
          width={70}
        />
        <Tooltip
          content={<ChartTooltip labelFormatter={(day) => `Day ${day}`} />}
          cursor={{ stroke: theme.muted, strokeDasharray: "3 3" }}
        />
        <Legend wrapperStyle={{ color: theme.muted, fontSize: 11 }} />
        <Area
          type="monotone"
          dataKey="band95"
          name="p05–p95"
          stroke={theme.primary}
          strokeOpacity={0.45}
          fill={theme.primary}
          fillOpacity={0.18}
          isAnimationActive={false}
        />
        <Area
          type="monotone"
          dataKey="band50"
          name="p25–p75"
          stroke={theme.primary}
          strokeOpacity={0.8}
          fill={theme.primary}
          fillOpacity={0.38}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="median"
          name="Median equity"
          stroke={theme.primary}
          strokeWidth={2.5}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="floor"
          name="Median max-loss floor"
          stroke={theme.destructive}
          strokeWidth={2}
          strokeDasharray="5 4"
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function TraceChart({ paths, label }: { paths: TracePath[]; label: string }) {
  const theme = useChartTheme();
  const shown = paths.filter((path) => path.equity.length > 0).slice(0, 60);
  if (!shown.length) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Tidak ada trace {label} pada simulasi ini.
      </p>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={400}>
      <RechartsLineChart>
        <CartesianGrid stroke={theme.grid} strokeDasharray="3 3" opacity={0.45} />
        <XAxis
          dataKey="day"
          tick={{ fill: theme.muted, fontSize: 10 }}
          type="number"
          domain={["dataMin", "dataMax"]}
        />
        <YAxis
          tickFormatter={(value) => fmtNumber(value, 0)}
          tick={{ fill: theme.muted, fontSize: 10 }}
          width={70}
        />
        <Tooltip
          content={<ChartTooltip maxItems={6} labelFormatter={(day) => `Day ${day}`} />}
          cursor={{ stroke: theme.muted, strokeDasharray: "3 3" }}
        />
        {shown.map((path, i) => (
          <Line
            key={path.pathIndex}
            data={path.equity.map((value, day) => ({ day, value }))}
            type="monotone"
            dataKey="value"
            name={`Path ${path.pathIndex}`}
            stroke={`hsl(${(i * 360) / shown.length}, 75%, 60%)`}
            strokeWidth={1.6}
            strokeOpacity={0.85}
            dot={false}
            isAnimationActive={false}
          />
        ))}
      </RechartsLineChart>
    </ResponsiveContainer>
  );
}

function FailureBreakdown({ breakdown }: { breakdown: Record<string, number> }) {
  const entries = Object.entries(breakdown ?? {})
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  if (!entries.length) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map(([reason, count]) => (
        <span
          key={reason}
          className="rounded-full border border-input bg-background px-2 py-0.5 text-xs"
        >
          {reason}: {count.toLocaleString()}
        </span>
      ))}
    </div>
  );
}

export function PropSimResults({ result }: { result: PropSimResult }) {
  const { perAttempt, journey, funded, ev, drawdown } = result;

  return (
    <Tabs defaultValue="ringkasan" className="w-full">
      <TabsList className="grid w-full grid-cols-5">
        <TabsTrigger value="ringkasan">Ringkasan</TabsTrigger>
        <TabsTrigger value="step">Per Step</TabsTrigger>
        <TabsTrigger value="distribusi">Distribusi</TabsTrigger>
        <TabsTrigger value="grafik">Grafik Monte Carlo</TabsTrigger>
        <TabsTrigger value="trace">Trace</TabsTrigger>
      </TabsList>

      <TabsContent value="ringkasan" className="mt-4 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            title="Pass probability / attempt"
            value={pct(perAttempt.passProbability)}
            subtitle={`CI ${pct(perAttempt.passProbabilityCi?.low)} – ${pct(perAttempt.passProbabilityCi?.high)}`}
            icon={CheckCircle2}
            color="text-green-500"
          />
          <MetricCard
            title="Funded within attempts"
            value={pct(journey.fundedProbability)}
            subtitle={`CI ${pct(journey.fundedProbabilityCi?.low)} – ${pct(journey.fundedProbabilityCi?.high)} · cap ${journey.attemptCap}`}
            icon={DollarSign}
            color="text-blue-500"
          />
          <MetricCard
            title="EV total (net of fees)"
            value={money(ev.evTotal)}
            subtitle={`± ${fmtNumber(ev.evStandardError * 1.96, 0)} · P(EV>0) ${pct(ev.pPositive)}`}
            icon={TrendingUp}
            color="text-purple-500"
          />
          <MetricCard
            title="Payout | funded"
            value={pct(funded?.payoutProbability)}
            subtitle={`${fmtNumber(funded?.avgPayoutEvents ?? 0, 1)} payout events rata-rata`}
            icon={BarChart2}
            color="text-cyan-500"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            title="Max drawdown"
            value={`${fmtNumber(drawdown.maxDrawdownPct.p50, 1)}%`}
            subtitle={`p95 ${fmtNumber(drawdown.maxDrawdownPct.p95, 1)}%`}
            icon={TrendingDown}
            color="text-red-500"
          />
          <MetricCard
            title="Stagnasi (hari)"
            value={fmtNumber(perAttempt.stagnationDays.p50, 0)}
            subtitle={`p90 ${fmtNumber(perAttempt.stagnationDays.p90, 0)} hari`}
            icon={Calendar}
            color="text-indigo-500"
          />
          <MetricCard
            title="Biaya rata-rata"
            value={money(journey.cost.mean)}
            subtitle={`p50 ${money(journey.cost.p50)} · p95 ${money(journey.cost.p95)}`}
            icon={DollarSign}
            color="text-orange-500"
          />
          <MetricCard
            title="Funded blown"
            value={pct(funded?.blownProbability)}
            subtitle={`dalam ${funded?.horizonTradingDays ?? 0} hari trading`}
            icon={AlertTriangle}
            color="text-red-500"
          />
        </div>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Failure breakdown (semua attempt)</CardTitle>
          </CardHeader>
          <CardContent>
            <FailureBreakdown breakdown={perAttempt.failureBreakdown} />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="step" className="mt-4">
        <Card>
          <CardHeader>
            <CardTitle>Per-step analysis</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="p-2">Step</th>
                  <th className="p-2 text-right">Reached</th>
                  <th className="p-2 text-right">Passed</th>
                  <th className="p-2 text-right">Pass %</th>
                  <th className="p-2 text-right">CI 95%</th>
                  <th className="p-2">Failure</th>
                </tr>
              </thead>
              <tbody>
                {perAttempt.steps.map((step) => (
                  <tr key={step.index} className="border-t">
                    <td className="p-2">{step.index + 1}</td>
                    <td className="p-2 text-right">{step.reached.toLocaleString()}</td>
                    <td className="p-2 text-right">{step.passed.toLocaleString()}</td>
                    <td className="p-2 text-right font-mono">{pct(step.passProbability, 2)}</td>
                    <td className="p-2 text-right font-mono text-muted-foreground">
                      {pct(step.passProbabilityCi?.low, 2)} – {pct(step.passProbabilityCi?.high, 2)}
                    </td>
                    <td className="p-2">
                      <FailureBreakdown breakdown={step.failureBreakdown} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="distribusi" className="mt-4 space-y-3">
        <DistributionCard
          title="Biaya per attempt"
          dist={journey.cost}
          histogram={journey.costHistogram}
          label="Cost (USD)"
          kind="money"
        />
        <DistributionCard
          title="Attempts hingga funded"
          dist={journey.attempts}
          histogram={journey.attemptsHistogram}
          label="Attempts"
        />
        <DistributionCard
          title="Hari hingga funded"
          dist={journey.daysToFunded}
          label="Trading days"
        />
        <DistributionCard
          title="Stagnasi"
          dist={perAttempt.stagnationDays}
          label="Hari tanpa equity high baru"
        />
        <DistributionCard
          title="Total payout"
          dist={funded?.payoutTotal}
          label="Payout (USD)"
          kind="money"
        />
        <DistributionCard
          title="Hari hingga payout pertama"
          dist={funded?.daysToFirstPayout}
          label="Trading days"
        />
        <DistributionCard
          title="Max drawdown saat evaluasi"
          dist={drawdown.maxDrawdownPct}
          histogram={drawdown.histogram}
          label="Max drawdown %"
          kind="percent"
        />
        <DistributionCard
          title="EV net"
          dist={ev.net}
          histogram={ev.netHistogram}
          label="Net (USD)"
          kind="money"
        />
      </TabsContent>

      <TabsContent value="grafik" className="mt-4 space-y-3">
        <Card>
          <CardHeader>
            <CardTitle>
              Equity fan chart — {result.trace?.challenge.length ?? 0} traced paths
            </CardTitle>
          </CardHeader>
          <CardContent>
            <EquityFanChart trace={result.trace} />
          </CardContent>
        </Card>
        <div className="grid gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Histogram biaya</CardTitle>
            </CardHeader>
            <CardContent>
              <HistogramChart histogram={journey.costHistogram} label="Cost (USD)" />
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Histogram drawdown</CardTitle>
            </CardHeader>
            <CardContent>
              <HistogramChart histogram={drawdown.histogram} label="Max drawdown %" />
            </CardContent>
          </Card>
        </div>
      </TabsContent>

      <TabsContent value="trace" className="mt-4 space-y-3">
        <p className="text-xs text-muted-foreground">
          Menampilkan hingga 60 jalur pertama dari {result.meta.paths.toLocaleString()} paths yang
          disimulasikan. Seed {String(result.meta.seed)}.
        </p>
        <Tabs defaultValue="challenge" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="challenge">Challenge paths</TabsTrigger>
            <TabsTrigger value="funded">Funded paths</TabsTrigger>
          </TabsList>
          <TabsContent value="challenge" className="mt-3">
            <Card>
              <CardContent className="pt-4">
                <TraceChart paths={result.trace?.challenge ?? []} label="challenge" />
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="funded" className="mt-3">
            <Card>
              <CardContent className="pt-4">
                <TraceChart paths={result.trace?.funded ?? []} label="funded" />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </TabsContent>
    </Tabs>
  );
}

export function PropSimAssumptions({ result }: { result: PropSimResult }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Asumsi & batas simulasi</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          {result.assumptions.flags.map((flag) => (
            <li key={flag.id}>
              <strong>{flag.id}</strong> <span className="opacity-70">({flag.source})</span>:{" "}
              {flag.detail}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
