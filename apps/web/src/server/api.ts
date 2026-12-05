import { NextResponse } from "next/server";
import { runAsUser } from "@/db";
import { currentUser } from "./auth";

function requestIsMutation(value: unknown): boolean {
  return value instanceof Request && !["GET", "HEAD", "OPTIONS"].includes(value.method);
}

export class RequestError extends Error {}
export function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RequestError(message);
}

export const ok = (data: unknown, init?: ResponseInit) => {
  const headers = new Headers(init?.headers);
  if (!headers.has("Cache-Control")) headers.set("Cache-Control", "private, no-store");
  return NextResponse.json(data, { ...init, headers });
};

export const bad = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status });

/**
 * Route wrapper: verifies the session, pins the tenant database for the whole
 * handler, and returns uniform JSON errors. Passing `public` skips auth but
 * still applies tenant context when a valid session is present.
 *
 * `skipSync` melewati snapshot-restore & journal-mirror sync. Gunakan untuk
 * route yang tidak membaca/menulis data jurnal (marketplace, promos, quotes,
 * ranking, auth, site config) supaya response jauh lebih cepat.
 */
export const handler =
  <A extends unknown[]>(
    fn: (...args: A) => Promise<Response> | Response,
    options: { public?: boolean; skipSync?: boolean } = {},
  ) =>
  async (...args: A): Promise<Response> => {
    try {
      if (process.env.NODE_ENV === "production" && process.env.AUTH_DISABLED === "1")
        return bad("AUTH_DISABLED tidak diizinkan di produksi.", 503);
      const authDisabled = process.env.AUTH_DISABLED === "1";
      const user = await currentUser();
      // Legacy password-gate assertions still apply in tests that set JOURNAL_PASSWORD.
      const legacyGate = authDisabled && Boolean(process.env.JOURNAL_PASSWORD);
      if (!options.public && !user && (!authDisabled || legacyGate))
        return bad("Unauthorized", 401);
      const work = () => fn(...args);
      const userId = user?.id ?? (authDisabled ? "test-user" : null);
      if (!userId) return work();
      if (!options.skipSync) {
        await runAsUser(userId, async () => {
          const { ensureRestored, flushPendingSnapshot, hasPendingSnapshot } =
            await import("./snapshot");
          const { syncJournalsToLegacy } = await import("./legacy-sync");
          // Coba simpan ulang snapshot yang gagal sebelumnya agar tidak ada
          // window kehilangan data saat snapshot terakhir gagal.
          if (hasPendingSnapshot(userId)) {
            try {
              const flushed = await flushPendingSnapshot(userId);
              if (flushed) console.info("[snapshot] pending snapshot recovered:", userId);
            } catch (error) {
              console.error("[snapshot] pending flush failed:", error);
            }
          }
          try {
            await ensureRestored(userId);
          } catch (error) {
            console.error("[snapshot] restore failed:", error);
          }
          // Supabase cfd_trades adalah source of truth: selalu rebuild mirror
          // setelah restore agar trade baru/hapus tidak kalah oleh snapshot lama.
          try {
            await syncJournalsToLegacy(userId);
          } catch (error) {
            console.error("[journal] mirror sync failed:", error);
          }
        });
      }
      const result = await runAsUser(userId, work);
      if (requestIsMutation(args[0]) && !options.skipSync) {
        await runAsUser(userId, async () => {
          const { snapshotUser } = await import("./snapshot");
          await snapshotUser(userId);
        }).catch((error) => console.error("[snapshot] save failed:", error));
      }
      return result;
    } catch (error) {
      console.error("[api]", error);
      const message = error instanceof Error ? error.message : "Internal error";
      return NextResponse.json(
        { error: message },
        { status: error instanceof RequestError ? 400 : 500 },
      );
    }
  };
