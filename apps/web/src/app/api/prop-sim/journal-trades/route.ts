import { readFilters, tradeR } from "@luxalgo/journal-core";
import { handler, ok, bad } from "@/server/api";
import { queryTrades } from "@/server/trades-query";

/**
 * Mengembalikan daftar R-multiple per trade dari jurnal, untuk digunakan
 * sebagai `rSeries` dalam bootstrap profil engine prop-firm-sim.
 *
 * Hanya trade yang tertutup (win/loss/breakeven) dan memiliki stop-loss
 * anotasi yang dikembalikan, karena trade tanpa stop-loss tidak dapat
 * dihitung R-multiple-nya.
 */
export const GET = handler(async (request: Request) => {
  const url = new URL(request.url);
  const { trades } = queryTrades(readFilters(url.searchParams));

  const rSeries = trades
    .map((trade) => tradeR(trade))
    .filter((r): r is number => r !== null && r !== undefined && Number.isFinite(r));

  if (rSeries.length === 0) {
    return bad(
      "Tidak ditemukan trade dengan data risiko (stop-loss) yang cukup untuk bootstrap. Pastikan trade jurnal Anda diannotasi stop-loss.",
      400,
    );
  }

  const wins = rSeries.filter((r) => r > 0).length;
  const losses = rSeries.filter((r) => r < 0).length;
  const breakevens = rSeries.filter((r) => r === 0).length;

  return ok({
    count: rSeries.length,
    wins,
    losses,
    breakevens,
    winRate: wins / rSeries.length,
    avgR: rSeries.reduce((sum, r) => sum + r, 0) / rSeries.length,
    rSeries,
  });
});
