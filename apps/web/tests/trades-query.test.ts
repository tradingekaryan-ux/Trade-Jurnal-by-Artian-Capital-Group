import { afterAll, beforeEach, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";

const originalDir = process.env.JOURNAL_DATA_DIR;
const scratch = mkdtempSync(join(tmpdir(), "journal-trades-query-"));
process.env.JOURNAL_DATA_DIR = scratch;
const { db, accounts, executions, trades, settings, journalDays } = await import("../src/db");
const { insertExecutions } = await import("../src/server/executions");
const { setSetting } = await import("../src/server/settings");
const { queryTrades } = await import("../src/server/trades-query");

afterAll(() => {
  db.$client.close();
  if (originalDir === undefined) delete process.env.JOURNAL_DATA_DIR;
  else process.env.JOURNAL_DATA_DIR = originalDir;
  rmSync(scratch, { recursive: true, force: true });
});

const fills = (symbol: string, exit: number, date = "2026-09-15") => [
  {
    symbol,
    side: "buy" as const,
    quantity: 1,
    price: 100,
    fee: 0,
    executedAt: date + "T09:00:00Z",
  },
  {
    symbol,
    side: "sell" as const,
    quantity: 1,
    price: exit,
    fee: 0,
    executedAt: date + "T10:00:00Z",
  },
];

/** Rows the frontend class expands to inside queryTrades. */
const stored: Record<string, string> = {
  FOREX: "forex",
  COMMODITY: "commodity",
  SPOT: "crypto-spot",
  EQUITY: "equity",
  FUT: "futures",
};

beforeEach(() => {
  db.delete(trades).run();
  db.delete(executions).run();
  db.delete(accounts).run();
  db.delete(settings).run();
  db.delete(journalDays).run();
  db.insert(accounts)
    .values([{ id: "a", name: "Account A", kind: "manual" as const, createdAt: "2026-01-01" }])
    .run();
  for (const symbol of Object.keys(stored)) insertExecutions("a", fills(symbol, 110), "manual");
  // insertExecutions rebuilds trade rows, so annotate only after every insert.
  for (const [symbol, assetClass] of Object.entries(stored))
    db.update(trades).set({ assetClass }).where(eq(trades.symbol, symbol)).run();
  setSetting("timeZone", "UTC");
});

const symbols = (assetClass: string) =>
  queryTrades({ assetClass })
    .trades.map((trade) => trade.symbol)
    .sort();

it("keeps every related row the frontend asset class expands to", () => {
  expect(symbols("cfd")).toEqual(["COMMODITY", "FOREX"]);
  expect(symbols("crypto")).toEqual(["SPOT"]);
  expect(symbols("stock")).toEqual(["EQUITY"]);
  expect(symbols("futures")).toEqual(["FUT"]);
});

it("still excludes unrelated classes and ignores them when unset", () => {
  expect(symbols("forex")).toEqual(["FOREX"]);
  expect(symbols("option")).toEqual([]);
  expect(queryTrades({}).trades).toHaveLength(Object.keys(stored).length);
});
