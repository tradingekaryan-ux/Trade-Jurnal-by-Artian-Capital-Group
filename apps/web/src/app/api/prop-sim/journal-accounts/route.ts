import { handler, ok, bad } from "@/server/api";
import { db } from "@/db";
import { trades, accounts } from "@/db/schema";
import { count, inArray } from "drizzle-orm";

/**
 * Mengembalikan daftar akun jurnal yang memiliki trade, dikelompokkan
 * menurut asset class (cfd, futures, crypto, stock).
 *
 * Crypto dan US Stock ditandai "not supported" untuk bootstrap
 * karena engine prop-firm saat ini hanya mendukung CFD/Futures.
 *
 * Mapping: database instrument categories (forex, commodity, indice, crypto-spot,
 * crypto-perp, stock) plus legacy values (cfd, crypto, equity) to frontend
 * asset classes (cfd, futures, crypto, stock).
 */
export const GET = handler(async () => {
  // Mapping frontend asset class ke database asset_class
  // Database stores instrument categories (forex, commodity, indice, futures,
  // crypto-spot, crypto-perp, stock) plus legacy values (cfd, crypto, equity).
  const assetClassMap: Record<string, string[]> = {
    cfd: ["cfd", "forex", "commodity", "indice"],
    futures: ["futures"],
    crypto: ["crypto", "crypto-spot", "crypto-perp"],
    stock: ["stock", "equity"],
  };

  const byAssetClass: Record<string, Array<{ id: string; name: string; tradeCount: number }>> = {
    cfd: [],
    futures: [],
    crypto: [],
    stock: [],
  };

  // Query untuk setiap kelas aset frontend
  for (const [frontendClass, dbClasses] of Object.entries(assetClassMap)) {
    const rows = db
      .select({
        accountId: trades.accountId,
        tradeCount: count(),
      })
      .from(trades)
      .where(inArray(trades.assetClass, dbClasses))
      .groupBy(trades.accountId)
      .all() as Array<{
      accountId: string;
      tradeCount: number;
    }>;

    // Muat nama akun
    const accountIds = rows.map((r) => r.accountId);
    const accountRows = accountIds.length
      ? db.select().from(accounts).where(inArray(accounts.id, accountIds)).all()
      : [];
    const accountMap = new Map(accountRows.map((a) => [a.id, a.name]));

    for (const row of rows) {
      const name = accountMap.get(row.accountId) ?? row.accountId;
      const bucket = byAssetClass[frontendClass]!;
      const exists = bucket.find((a) => a.id === row.accountId);
      if (exists) {
        exists.tradeCount += row.tradeCount!;
      } else {
        bucket.push({
          id: row.accountId!,
          name,
          tradeCount: row.tradeCount!,
        });
      }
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
