import { sql } from "./pg";

/**
 * Cache global untuk pembuatan tabel marketplace di PostgreSQL/Supabase.
 * Promise ini hanya dieksekusi SEKALI per instance server — request
 * berikutnya langsung resolve tanpa menjalankan DDL lagi.
 */
let tablesPromise: Promise<void> | null = null;

const ensureTablesOnce = async (): Promise<void> => {
  await sql.unsafe(
    `create table if not exists marketplace_products (
      id text primary key,
      user_id text not null references users(id) on delete cascade,
      kind text not null default 'product',
      title text not null,
      description text not null default '',
      category text not null default 'indicator',
      price_type text not null default 'free',
      price_amount real not null default 0,
      contact_enabled integer not null default 0,
      url_enabled integer not null default 0,
      contact_whatsapp text,
      product_url text,
      cover_image_url text,
      cover_image_name text,
      image_2_url text,
      image_2_name text,
      image_3_url text,
      image_3_name text,
      image_4_url text,
      image_4_name text,
      image_5_url text,
      image_5_name text,
      created_at text not null,
      updated_at text not null
    )`,
    [],
  );
  // Tambah kolom baru jika tabel sudah ada dengan skema lama (delivery_type).
  await sql.unsafe(
    `alter table marketplace_products add column if not exists contact_enabled integer not null default 0`,
    [],
  );
  await sql.unsafe(
    `alter table marketplace_products add column if not exists url_enabled integer not null default 0`,
    [],
  );
  await sql.unsafe(
    `alter table marketplace_products add column if not exists contact_whatsapp text`,
    [],
  );
  await sql.unsafe(
    `create table if not exists marketplace_votes (
      id text primary key,
      product_id text not null references marketplace_products(id) on delete cascade,
      user_id text not null references users(id) on delete cascade,
      value integer not null check (value >= 1 and value <= 5),
      created_at text not null,
      updated_at text not null
    )`,
    [],
  );
  await sql.unsafe(
    `create unique index if not exists marketplace_vote_unique on marketplace_votes (product_id, user_id)`,
    [],
  );
  await sql.unsafe(
    `create index if not exists marketplace_products_user on marketplace_products (user_id)`,
    [],
  );
  await sql.unsafe(
    `create index if not exists marketplace_products_created on marketplace_products (created_at)`,
    [],
  );
  await sql.unsafe(
    `create index if not exists marketplace_products_kind on marketplace_products (kind)`,
    [],
  );
  await sql.unsafe(
    `create index if not exists marketplace_votes_product on marketplace_votes (product_id)`,
    [],
  );
};

/**
 * Pastikan tabel marketplace ada di PostgreSQL. Dijalankan sekali per
 * instance server (cached promise) — request berikutnya tidak menjalankan
 * DDL lagi sehingga response API jauh lebih cepat.
 */
export const ensureMarketplaceTables = (): Promise<void> => {
  if (!tablesPromise) {
    tablesPromise = ensureTablesOnce().catch((error) => {
      // Reset agar retry berikutnya bisa mencoba lagi.
      tablesPromise = null;
      throw error;
    });
  }
  return tablesPromise;
};
