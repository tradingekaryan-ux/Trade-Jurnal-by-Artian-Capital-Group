import { handler, ok } from "@/server/api";
import { sql, pgEnabled } from "@/server/pg";

/**
 * Health check publik untuk monitoring eksternal (UptimeRobot, cron, dll).
 * Memeriksa koneksi Supabase (PostgreSQL) dan imgdb.io (penyimpanan gambar).
 * Tidak mengekspos data apa pun — hanya status dan latency.
 */
export const GET = handler(
  async () => {
    const checks: Record<string, { ok: boolean; latencyMs?: number; detail?: string }> = {};

    // ── Supabase PostgreSQL ─────────────────────────────────────────────
    if (!pgEnabled()) {
      checks.supabase = { ok: false, detail: "DATABASE_URL tidak dikonfigurasi" };
    } else {
      try {
        const start = Date.now();
        await sql`select 1`;
        checks.supabase = { ok: true, latencyMs: Date.now() - start };
      } catch (error) {
        checks.supabase = {
          ok: false,
          detail: error instanceof Error ? error.message : "koneksi gagal",
        };
      }
    }

    // ── imgdb.io (penyimpanan gambar) ────────────────────────────────────
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const start = Date.now();
      const response = await fetch("https://imgdb.io", {
        method: "HEAD",
        signal: controller.signal,
      });
      clearTimeout(timeout);
      // 2xx/3xx/4xx = host hidup; hanya 5xx/tidak terjangkau = tidak sehat.
      checks.imgdb = {
        ok: response.status < 500,
        latencyMs: Date.now() - start,
        detail: response.status < 500 ? undefined : `HTTP ${response.status}`,
      };
    } catch {
      checks.imgdb = { ok: false, detail: "tidak terjangkau" };
    }

    const allOk = Object.values(checks).every((check) => check.ok);
    return ok({ status: allOk ? "healthy" : "degraded", checks }, { status: allOk ? 200 : 503 });
  },
  { public: true, skipSync: true },
);
