import { handler, ok, requireValue } from "@/server/api";
import { currentUser } from "@/server/auth";
import { newId, nowIso } from "@/server/ids";
import { sql } from "@/server/pg";

export const GET = handler(async (request: Request) => {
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
      delivery_type text not null default 'contact',
      contact_email text,
      product_url text,
      url_enabled integer not null default 0,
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
  const ids = (new URL(request.url).searchParams.get("ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const user = await currentUser();
  return ok({ votes: await marketVoteSummary(ids, user?.id ?? null) });
});

export const POST = handler(async (request: Request) => {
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
      delivery_type text not null default 'contact',
      contact_email text,
      product_url text,
      url_enabled integer not null default 0,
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
  const user = await currentUser();
  requireValue(Boolean(user), "Silakan login untuk memberi bintang.");
  const body = (await request.json()) as { productId?: string; value?: number };
  requireValue(typeof body.productId === "string", "Produk id diperlukan.");
  requireValue(
    typeof body.value === "number" && body.value >= 1 && body.value <= 5,
    "Nilai bintang harus 1–5.",
  );
  const product =
    await sql`select id from marketplace_products where id = ${body.productId!} limit 1`;
  requireValue(product.length > 0, "Produk tidak ditemukan.");

  const id = newId();
  const timestamp = nowIso();
  await sql`insert into marketplace_votes (id, product_id, user_id, value, created_at, updated_at)
    values (${id}, ${body.productId!}, ${user!.id}, ${body.value}, ${timestamp}, ${timestamp})
    on conflict (product_id, user_id) do update set value = ${body.value}, updated_at = ${timestamp}`;
  const summary = (await marketVoteSummary([body.productId!], user!.id))[body.productId!]!;
  return ok(summary);
});

export interface MarketVoteSummary {
  average: number;
  count: number;
  mine: number | null;
}

async function marketVoteSummary(
  productIds: string[],
  userId: string | null,
): Promise<Record<string, MarketVoteSummary>> {
  if (productIds.length === 0) return {};
  const rows = await sql`
    select product_id, user_id, value from marketplace_votes where product_id = ANY(${productIds}::text[])
  `;
  const result: Record<string, MarketVoteSummary> = {};
  for (const id of productIds) result[id] = { average: 0, count: 0, mine: null };
  for (const row of rows) {
    const summary = result[row.product_id as string];
    if (!summary) continue;
    summary.count += 1;
    summary.average += Number(row.value);
    if (userId && row.user_id === userId)
      summary.mine = Number(row.value) as MarketVoteSummary["mine"];
  }
  for (const id of productIds) {
    const summary = result[id];
    if (summary && summary.count > 0)
      summary.average = Math.round((summary.average / summary.count) * 10) / 10;
  }
  return result;
}
