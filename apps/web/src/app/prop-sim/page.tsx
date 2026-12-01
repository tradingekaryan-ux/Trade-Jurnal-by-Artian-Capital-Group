"use client";

import { useEffect, useMemo, useState } from "react";
import { FilterBar } from "@/components/filter-bar";
import {
  PropSimAssumptions,
  PropSimResults,
  type PropSimResult,
} from "@/components/prop-sim-results";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/ui/option-select";
import { Switch } from "@/components/ui/switch";
import { postJson } from "@/lib/use-api";
import { cn, fmtNumber } from "@/lib/utils";
import type { PropAccount } from "@/lib/prop-firms";

interface Challenge {
  key: string;
  firm: string;
  name: string;
  productType: string;
  provenance: string;
  inferredFields: string[];
  accountSize: number;
  fee: number | null;
  steps: number;
}
interface Firm {
  id: string;
  name: string;
  challenges: Challenge[];
}
interface JournalMetric {
  winRate: number | null; // 0..1
  avgWin: number | null;
  avgLoss: number | null;
  totalTrades: number;
  tradingDays: number;
}
interface BootstrapJournalMetric {
  count: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number; // 0..1
  avgR: number;
  rSeries: number[];
}
interface JournalAccount {
  id: string;
  name: string;
  tradeCount: number;
}
interface JournalAccountsResponse {
  byAssetClass: Record<string, JournalAccount[]>;
  supported: string[];
  notSupported: string[];
}

const STATUS_STYLE: Record<string, string> = {
  active: "bg-blue-500/15 text-blue-500",
  passed: "bg-green-500/15 text-green-500",
  breached: "bg-red-500/15 text-red-500",
  closed: "bg-muted text-muted-foreground",
};

type DataSource = "manual" | "journal-aggregate" | "journal-bootstrap";

type AssetClass = "cfd" | "futures" | "crypto" | "stock" | null;

const ASSET_CLASS_LABELS: Record<string, string> = {
  cfd: "CFD",
  futures: "Futures",
  crypto: "Crypto",
  stock: "US Stock",
};

export default function PropSimPage() {
  const [firms, setFirms] = useState<Firm[]>([]);
  const [firmId, setFirmId] = useState("");
  const [key, setKey] = useState("");
  const [winRate, setWinRate] = useState("48");
  const [avgWinR, setAvgWinR] = useState("1.6");
  const [tradesPerDay, setTradesPerDay] = useState("4");
  const [risk, setRisk] = useState("1");
  const [paths, setPaths] = useState("10000");
  const [seed, setSeed] = useState("42");
  const [tracePaths, setTracePaths] = useState("800");
  const [busy, setBusy] = useState(false);
  const [journalBusy, setJournalBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<PropSimResult | null>(null);
  const [accounts, setAccounts] = useState<PropAccount[]>([]);
  const [dataSource, setDataSource] = useState<DataSource>("manual");
  const [journalLoaded, setJournalLoaded] = useState(false);

  // Journal account selection by asset class
  const [journalAccounts, setJournalAccounts] = useState<JournalAccountsResponse | null>(
    null,
  );
  const [assetClass, setAssetClass] = useState<AssetClass>(null);
  const [selectedJournalAccountId, setSelectedJournalAccountId] = useState("");

  // Bootstrap (per-trade R series) state
  const [bootstrapLoaded, setBootstrapLoaded] = useState(false);
  const [bootstrapStats, setBootstrapStats] = useState<{
    count: number;
    winRate: number; // 0..1
    avgR: number;
  } | null>(null);

  useEffect(() => {
    fetch("/api/prop-sim/firms")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((body: { firms: Firm[] }) => {
        setFirms(body.firms);
        const first = body.firms[0];
        if (first) {
          setFirmId(first.id);
          setKey(first.challenges[0]?.key ?? "");
        }
      })
      .catch(() => setError("Gagal memuat daftar prop firm."));

    fetch("/api/prop-firms")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((body: { accounts?: PropAccount[] }) => setAccounts(body.accounts ?? []))
      .catch(() => undefined);

    fetch("/api/prop-sim/journal-accounts")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((body: JournalAccountsResponse) => setJournalAccounts(body))
      .catch(() => setJournalAccounts(null));
  }, []);

  const challenges = firms.find((firm) => firm.id === firmId)?.challenges ?? [];
  const selectedChallenge = challenges.find((challenge) => challenge.key === key);
  const selectedFirmName = firms.find((firm) => firm.id === firmId)?.name ?? "";

  const firmAccounts = useMemo(() => {
    const query = selectedFirmName.trim().toLowerCase();
    if (!query) return [];
    return accounts.filter(
      (account) =>
        !account.archived &&
        (account.firm.trim().toLowerCase() === query ||
          account.firm.trim().toLowerCase().includes(query) ||
          query.includes(account.firm.trim().toLowerCase())),
    );
  }, [accounts, selectedFirmName]);

  const accountsForAssetClass = useMemo(() => {
    if (!assetClass || !journalAccounts) return [];
    return journalAccounts.byAssetClass[assetClass] ?? [];
  }, [assetClass, journalAccounts]);

  const assetClassSupported = useMemo(() => {
    if (!assetClass || !journalAccounts) return false;
    return journalAccounts.supported.includes(assetClass);
  }, [assetClass, journalAccounts]);

  const loadJournalAggregate = async () => {
    setJournalBusy(true);
    setError("");
    try {
      const response = await fetch("/api/stats");
      if (!response.ok) throw new Error("Gagal memuat statistik jurnal.");
      const body = (await response.json()) as {
        metrics?: JournalMetric & { avgWinLossRatio: number | null };
      };
      const m = body.metrics;
      if (!m) throw new Error("Statistik jurnal tidak tersedia.");

      const winRatePct = m.winRate != null ? (m.winRate * 100).toFixed(1) : "";
      const avgWinRValue = m.avgWinLossRatio != null ? m.avgWinLossRatio.toFixed(2) : "";
      const tradesPerDayValue = m.tradingDays > 0 ? (m.totalTrades / m.tradingDays).toFixed(1) : "";

      setWinRate(winRatePct);
      setAvgWinR(avgWinRValue);
      setTradesPerDay(tradesPerDayValue);
      setJournalLoaded(true);
      setError(
        winRatePct === "" || avgWinRValue === "" || tradesPerDayValue === ""
          ? "Beberapa data jurnal tidak tersedia dan dikosongkan. Isi manual jika diperlukan."
          : "",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memuat dari jurnal.");
    } finally {
      setJournalBusy(false);
    }
  };

  const loadJournalBootstrap = async () => {
    if (!assetClass || !selectedJournalAccountId) {
      setError("Pilih kelas aset dan jurnal terlebih dahulu.");
      return;
    }
    if (!assetClassSupported) {
      setError(`Kelas aset ${ASSET_CLASS_LABELS[assetClass]} tidak didukung untuk bootstrap.`);
      return;
    }

    setJournalBusy(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("assetClass", assetClass);
      params.set("accounts", selectedJournalAccountId);

      const response = await fetch(`/api/prop-sim/journal-trades?${params}`);
      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? "Gagal memuat trade dari jurnal.");
      }
      const body = (await response.json()) as BootstrapJournalMetric;
      setBootstrapStats({
        count: body.count,
        winRate: body.winRate,
        avgR: body.avgR,
      });
      setBootstrapLoaded(true);
      setJournalLoaded(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memuat trade dari jurnal.");
    } finally {
      setJournalBusy(false);
    }
  };

  const run = async () => {
    setBusy(true);
    setElapsed(0);
    setError("");
    setResult(null);
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    try {
      const body: Record<string, unknown> = {
        key,
        tradesPerDay: Number(tradesPerDay),
        risk: Number(risk),
        paths: Number(paths),
        seed: Number(seed),
        tracePaths: Number(tracePaths),
      };

      if (dataSource === "journal-bootstrap") {
        if (!bootstrapLoaded) {
          throw new Error("Muat trade dari jurnal terlebih dahulu.");
        }
        const params = new URLSearchParams();
        params.set("assetClass", assetClass ?? "");
        params.set("accounts", selectedJournalAccountId);
        const rResp = await fetch(`/api/prop-sim/journal-trades?${params}`);
        if (!rResp.ok) {
          const err = (await rResp.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error ?? "Gagal memuat trade dari jurnal.");
        }
        const rBody = (await rResp.json()) as BootstrapJournalMetric;
        body.rSeries = rBody.rSeries;
      } else {
        body.winRate = Number(winRate) / 100;
        body.avgWinR = Number(avgWinR);
      }

      const res = await postJson<PropSimResult>("/api/prop-sim/simulate", body);
      setResult(res);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Simulasi gagal.");
    } finally {
      window.clearInterval(timer);
      setBusy(false);
    }
  };

  const handleDataSourceChange = (checked: boolean) => {
    if (checked && dataSource !== "journal-bootstrap") {
      setDataSource("journal-bootstrap");
    } else if (!checked && dataSource === "journal-bootstrap") {
      setDataSource("manual");
      setBootstrapLoaded(false);
      setBootstrapStats(null);
    }
  };

  return (
    <div>
      <FilterBar title="Strategy lab" />
      <div className="mx-auto max-w-6xl space-y-4 p-4">
        <p className="text-sm text-muted-foreground">
          Uji strategi Anda terhadap aturan prop firm memakai Monte Carlo deterministik dari
          `@luxalgo/prop-firm-sim-core`. Data aturan diambil langsung dari direktori publik LuxAlgo;
          seluruh distribusi, histogram, dan trace ditampilkan. Ini simulasi, bukan prediksi atau
          nasihat investasi.
        </p>

        <Card>
          <CardHeader>
            <CardTitle>Parameter strategi & challenge</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label>Sumber statistik strategi</Label>

              {/* Asset class selection (only for journal-bootstrap) */}
              <div className="space-y-1">
                <Label>Kelas aset jurnal</Label>
                <div className="grid gap-1 sm:grid-cols-2">
                  {["cfd", "futures", "crypto", "stock"].map((ac) => {
                    const supported = journalAccounts?.supported.includes(ac) ?? false;
                    const isSelected = assetClass === ac;
                    const notSupported = journalAccounts?.notSupported.includes(ac) ?? false;
                    const accountsCount =
                      journalAccounts?.byAssetClass[ac]?.length ?? 0;
                    return (
                      <button
                        key={ac}
                        onClick={() => {
                          setAssetClass(ac as AssetClass);
                          setSelectedJournalAccountId("");
                          setBootstrapLoaded(false);
                          setBootstrapStats(null);
                        }}
                        className={cn(
                          "flex flex-col items-center gap-1 px-3 py-2 rounded-lg border text-sm transition-colors",
                          isSelected
                            ? "bg-primary/10 border-primary text-primary"
                            : notSupported
                              ? "border-destructive/30 text-destructive bg-destructive/5"
                              : "border-input bg-input hover:border-muted-foreground",
                        )}
                      >
                        <span className="font-medium">
                          {ASSET_CLASS_LABELS[ac]}
                        </span>
                        <span className="text-[10px]">
                          {isSelected && accountsCount > 0
                            ? `${accountsCount} jurnal`
                            : notSupported
                              ? "Tidak didukung"
                            : accountsCount > 0
                                ? `${accountsCount} jurnal`
                                : "Kosong"}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {assetClass && journalAccounts?.notSupported.includes(assetClass) && (
                  <p className="text-xs text-destructive">
                    {ASSET_CLASS_LABELS[assetClass]} tidak didukung untuk bootstrap distribusi
                    per trade. Hanya CFD dan Futures yang tersedia.
                  </p>
                )}
              </div>

              {/* Account selection (only for CFD/Futures with selected asset class) */}
              {assetClass && assetClassSupported && (
                <div className="space-y-1">
                  <Label>Pilih jurnal</Label>
                  {accountsForAssetClass.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Tidak ada jurnal {ASSET_CLASS_LABELS[assetClass]} dengan trade.
                    </p>
                  ) : (
                    <OptionSelect
                      id="sim-journal-account"
                      value={selectedJournalAccountId}
                      onValueChange={(value) => {
                        setSelectedJournalAccountId(value);
                        setBootstrapLoaded(false);
                        setBootstrapStats(null);
                      }}
                    >
                      {accountsForAssetClass.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.tradeCount} trade)
                        </option>
                      ))}
                    </OptionSelect>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2">
                <Switch
                  checked={dataSource === "journal-bootstrap"}
                  onCheckedChange={handleDataSourceChange}
                  disabled={!assetClassSupported || !assetClass}
                />
                <span className="text-sm font-medium">
                  Bootstrap dari trade jurnal (distribusi per trade)
                </span>
                {!assetClassSupported && (
                  <span className="text-xs text-muted-foreground">
                    Pilih CFD atau Futures terlebih dahulu
                  </span>
                )}
              </div>

              {dataSource === "journal-bootstrap" && assetClassSupported && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={loadJournalBootstrap}
                    disabled={
                      journalBusy ||
                      !bootstrapLoaded &&
                        !selectedJournalAccountId
                    }
                    className="text-xs"
                  >
                    {journalBusy ? "Memuat…" : "Muat dari jurnal"}
                  </Button>
                  {bootstrapLoaded && bootstrapStats && (
                    <span className="text-xs text-muted-foreground">
                      {bootstrapStats.count.toLocaleString()} trade · win rate{" "}
                      {(bootstrapStats.winRate * 100).toFixed(1)}% · avg R{" "}
                      {fmtNumber(bootstrapStats.avgR, 2)}
                    </span>
                  )}
                </div>
              )}
              {dataSource === "journal-aggregate" && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={loadJournalAggregate}
                    disabled={journalBusy}
                    className="text-xs"
                  >
                    {journalBusy ? "Memuat…" : "Muat ulang dari jurnal"}
                  </Button>
                  {journalLoaded && (
                    <span className="text-xs text-muted-foreground">
                      Nilai diisi dari jurnal Anda — masih bisa diedit manual.
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="sim-firm">Prop firm</Label>
                <OptionSelect
                  id="sim-firm"
                  value={firmId}
                  onValueChange={(value) => {
                    setFirmId(value);
                    setKey(firms.find((firm) => firm.id === value)?.challenges[0]?.key ?? "");
                  }}
                >
                  {firms.map((firm) => (
                    <option key={firm.id} value={firm.id}>
                      {firm.name}
                    </option>
                  ))}
                </OptionSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor="sim-challenge">Challenge</Label>
                <OptionSelect id="sim-challenge" value={key} onValueChange={setKey}>
                  {challenges.map((challenge) => (
                    <option key={challenge.key} value={challenge.key}>
                      {challenge.name}
                    </option>
                  ))}
                </OptionSelect>
              </div>
              {dataSource !== "journal-bootstrap" && (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="sim-win">Win rate (%)</Label>
                    <Input
                      id="sim-win"
                      inputMode="decimal"
                      value={winRate}
                      onChange={(e) => setWinRate(e.target.value)}
                      disabled={dataSource === "journal-aggregate" && journalLoaded}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="sim-avg">Avg win (R)</Label>
                    <Input
                      id="sim-avg"
                      inputMode="decimal"
                      value={avgWinR}
                      onChange={(e) => setAvgWinR(e.target.value)}
                      disabled={dataSource === "journal-aggregate" && journalLoaded}
                    />
                  </div>
                </>
              )}
              <div className="space-y-1">
                <Label htmlFor="sim-tpd">Trade / hari</Label>
                <Input
                  id="sim-tpd"
                  inputMode="decimal"
                  value={tradesPerDay}
                  onChange={(e) => setTradesPerDay(e.target.value)}
                  disabled={dataSource === "journal-aggregate" && journalLoaded}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sim-risk">Risk / trade (%)</Label>
                <Input
                  id="sim-risk"
                  inputMode="decimal"
                  value={risk}
                  onChange={(e) => setRisk(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sim-paths">Paths</Label>
                <Input
                  id="sim-paths"
                  inputMode="numeric"
                  value={paths}
                  onChange={(e) => setPaths(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sim-seed">Seed</Label>
                <Input
                  id="sim-seed"
                  inputMode="numeric"
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sim-trace">Trace paths (0–1000)</Label>
                <Input
                  id="sim-trace"
                  inputMode="numeric"
                  value={tracePaths}
                  onChange={(e) => setTracePaths(e.target.value)}
                />
              </div>
            </div>
            {selectedChallenge && (
              <p className="text-xs text-muted-foreground">
                {selectedChallenge.steps} step · akun ${fmtNumber(selectedChallenge.accountSize, 0)}{" "}
                · fee ${fmtNumber(selectedChallenge.fee ?? 0, 2)} · provenance:{" "}
                {selectedChallenge.provenance}
                {selectedChallenge.inferredFields.length > 0 &&
                  ` · inferred: ${selectedChallenge.inferredFields.join(", ")}`}
              </p>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            {busy && (
              <div className="space-y-2" role="status" aria-live="polite">
                <div className="sim-progress" />
                <p className="text-xs text-muted-foreground">
                  Menjalankan {Number(paths).toLocaleString()} paths · {elapsed} detik · mohon
                  tunggu, simulasi berjalan di server.
                </p>
              </div>
            )}
            <Button onClick={run} disabled={busy || !key || firms.length === 0}>
              {busy ? "Menjalankan…" : "Jalankan simulasi"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              Daftar akun — {selectedFirmName || "pilih firm"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {firmAccounts.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Belum ada akun tracker untuk firm ini. Tambahkan di halaman Prop Firms Tracker.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {firmAccounts.map((account) => (
                  <div key={account.id} className="rounded-lg border p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{account.name}</span>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase",
                          STATUS_STYLE[account.status] ?? "bg-muted text-muted-foreground",
                        )}
                      >
                        {account.status}
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {account.program.replace(/_/g, " ")} ·{" "}
                      {account.sizeMinor != null
                        ? `$${fmtNumber(account.sizeMinor / 100, 0)}`
                        : "ukuran tak ditentukan"}
                    </p>
                    <p className="text-muted-foreground">Dibuka {account.openedOn}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {result && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {result.challenge.firm} · {result.challenge.name} · seed {String(result.meta.seed)} ·{" "}
              {result.meta.paths.toLocaleString()} paths · engine {result.engineVersion ?? "—"}
            </p>
            <PropSimResults result={result} />
            <PropSimAssumptions result={result} />
          </div>
        )}
      </div>
    </div>
  );
}
