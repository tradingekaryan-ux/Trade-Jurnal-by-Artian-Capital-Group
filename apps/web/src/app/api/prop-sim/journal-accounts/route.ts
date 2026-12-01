import { handler, ok, bad } from "@/server/api";
import { db } from "@/db";
import { trades, accounts } from "@/db/schema";
import { isNotNull, count, eq } from "drizzle-orm";

/**
 * Mengembalikan daftar akun jurnal yang memiliki trade, dikelompokkan
 * menurut asset class (cfd, futures, crypto, stock).
 *
 * Crypto dan US Stock ditandai "not supported" untuk bootstrap
 * karena engine prop-firm saat ini hanya mendukung CFD/Futures.
 */
export const GET = handler(async () => {
  // Ambil semua akun yang memiliki trade dengan asset class
  const rows = db
    .select({
      accountId: trades.accountId,
      assetClass: trades.assetClass,
      tradeCount: count(),
    })
    .from(trades)
    .where(isNotNull(trades.assetClass))
    .groupBy(trades.accountId, trades.assetClass)
    .orderBy(trades.accountId, trades.assetClass)
    .all() as Array<{
      accountId: string;
      assetClass: string | null;
      tradeCount: number;
    }>;

  // Muat nama akun dari tabel accounts
  const accountRows = db.select().from(accounts).all() as Array<{
    id: string;
    name: string;
  }>;
  const accountMap = new Map(accountRows.map((a) => [a.id, a.name]));

  // Kelompokkan menurut asset class
  const byAssetClass: Record<string, Array<{ id: string; name: string; tradeCount: number }>> = {
    cfd: [],
    futures: [],
    crypto: [],
    stock: [],
  };

  for (const row of rows) {
    const ac = (row.assetClass ?? "").toLowerCase();
    const name = accountMap.get(row.accountId) ?? row.accountId;

    let key: keyof typeof byAssetClass;
    if (ac === "cfd") key = "cfd";
    else if (ac === "futures") key = "futures";
    else if (ac === "crypto") key = "crypto";
    else if (ac === "stock" || ac === "equity") key = "stock";
    else continue;

    const acctId = row.accountId!;
    const cnt = row.tradeCount!;
    const bucket = byAssetClass[key]!;
    // Hindari duplikasi akun dalam kelas aset yang sama
    const exists = bucket.find((a) => a.id === acctId);
    if (exists) {
      exists.tradeCount += cnt;
    } else {
      bucket.push({
        id: acctId,
        name,
        tradeCount: cnt,
      });
    }
  }

  // Tentukan kelas aset yang didukung untuk bootstrap
  const supported = ["cfd", "futures"];
  const notSupported = ["crypto", "stock"];

  return ok({
    byAssetClass,
    supported,
    notSupported,
  });
});
