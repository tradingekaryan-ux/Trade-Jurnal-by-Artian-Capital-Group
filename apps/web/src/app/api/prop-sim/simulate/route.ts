import { simulate } from "@luxalgo/prop-firm-sim-core";
import { bad, handler, ok, requireValue } from "@/server/api";
import { propSimChallenges } from "@/server/prop-sim";
import { buildSimOptions, buildTraderProfile } from "@/lib/prop-sim";

export const POST = handler(async (request: Request) => {
  const body = (await request.json()) as {
    key?: string;
    winRate?: number;
    avgWinR?: number;
    tradesPerDay?: number;
    risk?: number;
    paths?: number;
    seed?: number;
    tracePaths?: number;
  };
  requireValue(typeof body.key === "string", "Pilih firm dan challenge.");
  const challenges = await propSimChallenges();
  const challenge = challenges.find((item) => item.key === body.key);
  requireValue(Boolean(challenge), "Challenge tidak ditemukan atau tidak dapat disimulasikan.");

  const winRate = Number(body.winRate);
  const avgWinR = Number(body.avgWinR);
  const tradesPerDay = Number(body.tradesPerDay);
  const risk = Number(body.risk);
  const paths = Number(body.paths ?? 10_000);
  const seed = Number(body.seed ?? 42);
  const tracePaths = Number(body.tracePaths ?? 800);
  requireValue(winRate > 0 && winRate < 1, "Win rate harus antara 0 dan 1.");
  requireValue(avgWinR > 0 && avgWinR <= 20, "Avg win R tidak valid.");
  requireValue(tradesPerDay > 0 && tradesPerDay <= 50, "Trades per day tidak valid.");
  requireValue(risk > 0 && risk <= 10, "Risk per trade harus 0–10%.");
  requireValue(paths >= 100 && paths <= 20_000, "Paths harus 100–20.000.");
  requireValue(Number.isFinite(seed), "Seed tidak valid.");
  requireValue(
    Number.isInteger(tracePaths) && tracePaths >= 0 && tracePaths <= 1000,
    "Trace paths harus 0–1000.",
  );

  const result = simulate(
    challenge!.spec,
    buildTraderProfile({ winRate, avgWinR, tradesPerDay, risk }),
    buildSimOptions({ paths, seed, tracePaths }),
  );

  // Send the complete, deterministic engine result so the UI can render every
  // distribution and trace the engine computed instead of a lossy subset.
  return ok({
    ...result,
    challenge: {
      firm: challenge!.firm,
      name: challenge!.name,
      provenance: challenge!.provenance,
      inferredFields: challenge!.inferredFields,
    },
  });
});
