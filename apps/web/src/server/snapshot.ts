import { tenantDb } from "@/db";
import { nowIso } from "./ids";
import { sql } from "./pg";
import { invalidateSyncCache } from "./legacy-sync";

/** Tables copied between the local SQLite cache and Supabase. */
const TABLES = [
  "accounts",
  "executions",
  "trades",
  "journal_days",
  "folders",
  "notes",
  "note_templates",
  "playbooks",
  "trade_rule_checks",
  "progress_rules",
  "progress_checks",
  "missed_trades",
  "settings",
  "import_sources",
  "import_source_aliases",
  "import_batches",
  "market_csv_datasets",
  "trade_excursions",
] as const;

type Snapshot = Record<string, Record<string, unknown>[]>;

function sqlite(userId: string) {
  return tenantDb(userId).$client as unknown as {
    prepare: (query: string) => {
      all: () => Record<string, unknown>[];
      run: (...values: unknown[]) => void;
    };
    exec: (query: string) => void;
  };
}

/** Dump all user data from the local cache into Supabase. */
async function snapshotUserOnce(userId: string): Promise<void> {
  const client = sqlite(userId);
  const payload: Snapshot = {};
  for (const table of TABLES) {
    try {
      payload[table] = client.prepare(`select * from ${table}`).all();
    } catch {
      payload[table] = [];
    }
  }
  await sql`insert into journal_snapshots (user_id, payload, updated_at)
    values (${userId}, ${sql.json(payload as never)}, ${nowIso()})
    on conflict (user_id) do update set payload = ${sql.json(payload as never)}, updated_at = ${nowIso()}`;
}

/**
 * User yang snapshot terakhirnya gagal — dicoba ulang pada request berikutnya
 * supaya window kehilangan data tertutup.
 */
const pendingSnapshots = new Set<string>();

export const hasPendingSnapshot = (userId: string): boolean => pendingSnapshots.has(userId);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Koneksi ditolak permanen — database tidak berjalan/terjangkau sama sekali.
 * Retry tidak akan membantu dalam hitungan detik, jadi langsung gagal tanpa
 * mencoba ulang (menjaga test environment dan cold-start tetap cepat).
 */
const isConnectionRefused = (error: unknown): boolean => {
  const direct = (error as { code?: string })?.code;
  if (direct === "ECONNREFUSED" || direct === "ENOTFOUND") return true;
  // postgres.js membungkus beberapa kegagalan dalam AggregateError.
  const inner = (error as { errors?: Array<{ code?: string }> })?.errors;
  return Boolean(inner?.some((item) => item.code === "ECONNREFUSED" || item.code === "ENOTFOUND"));
};

/**
 * Simpan snapshot user ke Supabase dengan retry otomatis (3 percobaan,
 * backoff 500ms/1000ms) untuk error transient (timeout, connection reset).
 * ECONNREFUSED/ENOTFOUND langsung gagal karena database tidak berjalan.
 * Jika semua percobaan gagal, user ditandai pending dan request berikutnya
 * akan mencoba menyimpan ulang.
 */
export async function snapshotUser(userId: string): Promise<void> {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await snapshotUserOnce(userId);
      pendingSnapshots.delete(userId);
      return;
    } catch (error) {
      if (isConnectionRefused(error) || attempt === maxAttempts) {
        pendingSnapshots.add(userId);
        throw error;
      }
      await sleep(500 * attempt);
    }
  }
}

/**
 * Coba simpan ulang snapshot yang sebelumnya gagal (best-effort).
 * Mengembalikan true jika snapshot pending berhasil disimpan.
 */
export async function flushPendingSnapshot(userId: string): Promise<boolean> {
  if (!pendingSnapshots.has(userId)) return false;
  try {
    await snapshotUser(userId);
    return true;
  } catch {
    return false;
  }
}

/** userId → updated_at terakhir yang berhasil di-restore. */
const restored = new Map<string, string>();

/** Forget a user after their account (and snapshot) is deleted. */
export const forgetRestored = (userId: string): void => {
  restored.delete(userId);
  pendingSnapshots.delete(userId);
};

/**
 * Restore the local cache from Supabase.
 *
 * Dijalankan ulang setiap kali `updated_at` snapshot berubah (misalnya ketika
 * instance Vercel lain menghapus trade). Seluruh tabel dikosongkan lalu diisi
 * ulang dari snapshot dalam satu transaksi — `insert or replace` saja tidak
 * menghapus baris yang sudah dihapus, sehingga trade lama "hidup kembali".
 */
export async function ensureRestored(userId: string): Promise<void> {
  const rows =
    await sql`select payload, updated_at from journal_snapshots where user_id = ${userId} limit 1`;
  const row = rows[0];
  const updatedAt = row?.updated_at ? String(row.updated_at) : null;
  if (!row?.payload) return;
  if (updatedAt && restored.get(userId) === updatedAt) return;

  const payload = row.payload as Snapshot;
  const client = sqlite(userId);
  client.exec("begin");
  try {
    for (const table of TABLES) {
      client.prepare(`delete from ${table}`).run();
      const records = payload[table];
      if (!Array.isArray(records) || records.length === 0) continue;
      const columns = Object.keys(records[0]!);
      if (columns.length === 0) continue;
      const quoted = columns.map((c) => `"${c}"`).join(",");
      const placeholders = columns.map(() => "?").join(",");
      const insert = client.prepare(
        `insert or replace into ${table} (${quoted}) values (${placeholders})`,
      );
      for (const record of records) {
        try {
          insert.run(...columns.map((c) => record[c] ?? null));
        } catch {
          // A row that no longer fits the current schema is ignored.
        }
      }
    }
    client.exec("commit");
    if (updatedAt) restored.set(userId, updatedAt);
    // SQLite baru saja diisi ulang dari snapshot → paksa mirror sync berikutnya.
    invalidateSyncCache(userId);
  } catch (error) {
    client.exec("rollback");
    throw error;
  }
}
