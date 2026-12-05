#!/usr/bin/env postgres
/**
 * Backup rutin data Supabase ke file JSON lokal.
 *
 * Penggunaan:
 *   node scripts/backup-supabase.mjs
 *
 * Output: backups/backup-<YYYYMMDD-HHmmss>/<tabel>.json + manifest.json
 *
 * Disarankan dijalankan berkala (mis. cron harian/mingguan) dan hasilnya
 * disinkronkan ke penyimpanan eksternal (cloud drive, S3, dll).
 * Membutuhkan DATABASE_URL di .env.local atau environment.
 */
import postgres from "postgres";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, "..");

// Baca DATABASE_URL dari .env.local (tanpa dependency dotenv).
function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = join(repoRoot, "apps/web/.env.local");
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, "utf8").split("\n")) {
      const match = line.match(/^\s*DATABASE_URL\s*=\s*["']?([^"'\n]+)["']?\s*$/);
      if (match) return match[1].trim();
    }
  }
  return null;
}

const url = loadDatabaseUrl();
if (!url || url.includes("invalid")) {
  console.error("DATABASE_URL tidak ditemukan. Set di .env.local atau environment.");
  process.exit(1);
}

const sql = postgres(url, { max: 1, idle_timeout: 5, prepare: false });

const stamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 17);
const outDir = join(repoRoot, "backups", `backup-${stamp}`);
mkdirSync(outDir, { recursive: true });

console.log(`Backup Supabase → ${outDir}\n`);

// Discover semua tabel di schema public secara dinamis.
const tables = await sql`
  select table_name from information_schema.tables
  where table_schema = 'public' and table_type = 'BASE TABLE'
  order by table_name
`;

const manifest = {
  createdAt: new Date().toISOString(),
  database: url.replace(/\/\/[^@]*@/, "//***@"),
  tables: [],
  totalRows: 0,
  totalBytes: 0,
  errors: [],
};

for (const { table_name: table } of tables) {
  const safeTable = String(table);
  try {
    // Nama tabel berasal dari information_schema (bukan input user) — aman
    // di-interpolasi langsung. Double-quote menjaga nama dengan huruf kapital.
    const rows = await sql.unsafe(`select * from "${safeTable}"`);
    const data = JSON.stringify(rows, null, 2);
    const bytes = Buffer.byteLength(data);
    writeFileSync(join(outDir, `${safeTable}.json`), data);
    manifest.tables.push({ name: safeTable, rows: rows.length, bytes });
    manifest.totalRows += rows.length;
    manifest.totalBytes += bytes;
    console.log(
      `  ✓ ${safeTable.padEnd(28)} ${String(rows.length).padStart(6)} rows  ${(bytes / 1024).toFixed(1)} KB`,
    );
  } catch (error) {
    manifest.errors.push({ table: safeTable, error: String(error) });
    console.error(`  ✗ ${safeTable}: ${error instanceof Error ? error.message : error}`);
  }
}

manifest.summary = `${manifest.tables.length} tabel, ${manifest.totalRows} baris, ${(manifest.totalBytes / 1024 / 1024).toFixed(2)} MB`;
writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));

console.log(`\nSelesai: ${manifest.summary}`);
if (manifest.errors.length > 0) {
  console.log(`Peringatan: ${manifest.errors.length} tabel gagal (lihat manifest.json).`);
  process.exitCode = 1;
}
await sql.end();
