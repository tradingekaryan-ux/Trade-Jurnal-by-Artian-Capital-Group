import { bad, handler, ok, requireValue } from "@/server/api";
import { currentUser } from "@/server/auth";
import { newId, nowIso } from "@/server/ids";
import { sql } from "@/server/pg";
import { uploadImage, MAX_IMAGE_BYTES } from "@/lib/imgdb";
import { canEditPromo, isUserRole } from "@/lib/roles";

const PRICE_TYPES: readonly string[] = ["free", "fixed", "hidden", "negotiable"];
const DELIVERY_TYPES: readonly string[] = ["contact", "url"];
const KINDS: readonly string[] = ["product", "service"];

const validUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const validEmail = (value: string) => {
  try {
    const email = new URL(`mailto:${value}`);
    return email.hostname.includes(".");
  } catch {
    return false;
  }
};

const imageFilePresent = (form: FormData, index: number) => {
  const file = form.get(`image${index}`);
  return file instanceof File && file.size > 0;
};

export const GET = handler(async (request: Request) => {
  // Pastikan tabel ada di PostgreSQL (bootstrap SQLite tidak menjangkau Supabase PG).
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

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind");
  const priceType = searchParams.get("priceType");
  const deliveryType = searchParams.get("deliveryType");
  const userId = searchParams.get("userId");
  const mine = searchParams.get("mine") === "1";

  const conditions: string[] = [];
  const paramValues: unknown[] = [];

  if (kind && KINDS.includes(kind)) {
    conditions.push(`m.kind = $${paramValues.length + 1}`);
    paramValues.push(kind);
  }
  if (priceType && PRICE_TYPES.includes(priceType)) {
    conditions.push(`m.price_type = $${paramValues.length + 1}`);
    paramValues.push(priceType);
  }
  if (deliveryType && DELIVERY_TYPES.includes(deliveryType)) {
    conditions.push(`m.delivery_type = $${paramValues.length + 1}`);
    paramValues.push(deliveryType);
  }
  if (userId) {
    conditions.push(`m.user_id = $${paramValues.length + 1}`);
    paramValues.push(userId);
  }
  if (mine) {
    const user = await currentUser();
    requireValue(Boolean(user), "Unauthorized.");
    conditions.push(`m.user_id = $${paramValues.length + 1}`);
    paramValues.push(user!.id);
  }

  const whereSql = conditions.length > 0 ? `where ${conditions.join(" AND ")}` : "";

  const rows = await sql.unsafe(
    `select m.id, m.user_id, u.username as author, u.role as author_role, m.kind, m.title, m.description,
           m.category, m.price_type, m.price_amount, m.delivery_type, m.contact_email, m.product_url,
           m.url_enabled, m.cover_image_url, m.cover_image_name, m.image_2_url, m.image_2_name,
           m.image_3_url, m.image_3_name, m.image_4_url, m.image_4_name, m.image_5_url, m.image_5_name,
           m.created_at, m.updated_at
    from marketplace_products m join users u on m.user_id = u.id
    ${whereSql}
    order by m.created_at desc`,
    paramValues as any[],
  );
  return ok({
    products: rows.map((row: Record<string, unknown>) => ({
      id: row.id as string,
      userId: row.user_id as string,
      author: (row.author as string) ?? "",
      authorRole: (row.author_role as string) ?? "member",
      kind: row.kind as string,
      title: row.title as string,
      description: row.description as string,
      category: row.category as string,
      priceType: row.price_type as string,
      priceAmount: Number(row.price_amount),
      deliveryType: row.delivery_type as string,
      contactEmail: (row.contact_email as string) ?? null,
      productUrl: (row.product_url as string) ?? null,
      urlEnabled: Boolean(row.url_enabled),
      coverImageUrl: (row.cover_image_url as string) ?? null,
      coverImageName: (row.cover_image_name as string) ?? null,
      images: [
        { url: row.image_2_url as string, name: row.image_2_name as string },
        { url: row.image_3_url as string, name: row.image_3_name as string },
        { url: row.image_4_url as string, name: row.image_4_name as string },
        { url: row.image_5_url as string, name: row.image_5_name as string },
      ].filter((img: { url: string }) => Boolean(img.url)),
      createdAt: row.created_at as string,
      hasImage: Boolean(row.cover_image_url),
    })),
  });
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
  requireValue(Boolean(user), "Unauthorized.");

  const form = await request.formData();
  const title = String(form.get("title") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  const category = String(form.get("category") ?? "indicator").trim();
  const kind = KINDS.includes(String(form.get("kind"))) ? String(form.get("kind")) : "product";
  const priceType = PRICE_TYPES.includes(String(form.get("priceType")))
    ? String(form.get("priceType"))
    : "free";
  const priceAmount = Number(form.get("priceAmount") ?? 0);
  const deliveryType = DELIVERY_TYPES.includes(String(form.get("deliveryType")))
    ? String(form.get("deliveryType"))
    : "contact";
  const contactEmail = String(form.get("contactEmail") ?? "").trim();
  const productUrl = String(form.get("productUrl") ?? "").trim();
  const urlEnabled = form.get("urlEnabled") === "true";

  requireValue(title.length >= 2 && title.length <= 160, "Judul harus 2–160 karakter.");
  requireValue(description.length <= 4000, "Deskripsi maksimal 4000 karakter.");
  requireValue(category.length >= 1 && category.length <= 80, "Kategori harus 1–80 karakter.");

  if (priceType === "fixed") {
    requireValue(priceAmount > 0, "Harga fixed harus lebih dari 0.");
  } else {
    requireValue(priceAmount >= 0, "Harga tidak valid.");
  }

  if (deliveryType === "url") {
    requireValue(!productUrl || validUrl(productUrl), "URL produk harus http:// atau https://.");
    requireValue(!urlEnabled || productUrl.length > 0, "Isi URL produk sebelum mengaktifkannya.");
  } else {
    requireValue(!contactEmail || validEmail(contactEmail), "Email kontak tidak valid.");
  }

  // Cover image (image1) wajib.
  const coverFile = form.get("image1");
  requireValue(
    coverFile instanceof File && coverFile.size > 0,
    "Gambar cover wajib diunggah (minimal 1 gambar).",
  );
  requireValue(coverFile.size <= MAX_IMAGE_BYTES, "Gambar cover maksimal 16 MB.");

  const uploadedImages: Array<{ url: string; name: string } | null> = [];
  for (let i = 1; i <= 5; i++) {
    const file = form.get(`image${i}`);
    if (!(file instanceof File) || file.size === 0) {
      uploadedImages.push(null);
      continue;
    }
    requireValue(file.size <= MAX_IMAGE_BYTES, `Gambar ${i} maksimal 16 MB.`);
    const uploaded = await uploadImage(Buffer.from(await file.arrayBuffer()), file.name);
    uploadedImages.push({ url: uploaded.url, name: file.name.slice(0, 200) });
  }

  const id = newId();
  const timestamp = nowIso();
  const [cover, img2, img3, img4, img5] = uploadedImages;

  await sql`insert into marketplace_products
    (id, user_id, kind, title, description, category, price_type, price_amount,
     delivery_type, contact_email, product_url, url_enabled,
     cover_image_url, cover_image_name,
     image_2_url, image_2_name, image_3_url, image_3_name,
     image_4_url, image_4_name, image_5_url, image_5_name,
     created_at, updated_at)
    values (${id}, ${user!.id}, ${kind}, ${title}, ${description}, ${category},
      ${priceType}, ${priceAmount}, ${deliveryType},
      ${contactEmail || null}, ${productUrl || null}, ${urlEnabled},
      ${cover?.url ?? null}, ${cover?.name ?? null},
      ${img2?.url ?? null}, ${img2?.name ?? null},
      ${img3?.url ?? null}, ${img3?.name ?? null},
      ${img4?.url ?? null}, ${img4?.name ?? null},
      ${img5?.url ?? null}, ${img5?.name ?? null},
      ${timestamp}, ${timestamp})`;

  return ok({ id }, { status: 201 });
});

export const PATCH = handler(async (request: Request) => {
  const user = await currentUser();
  requireValue(Boolean(user), "Unauthorized.");
  const body = (await request.json()) as {
    id?: string;
    title?: string;
    description?: string;
    category?: string;
    kind?: string;
    priceType?: string;
    priceAmount?: number;
    deliveryType?: string;
    contactEmail?: string;
    productUrl?: string;
    urlEnabled?: boolean;
  };
  requireValue(typeof body.id === "string", "Produk id diperlukan.");
  const rows =
    await sql`select id, user_id from marketplace_products where id = ${body.id!} limit 1`;
  requireValue(rows.length > 0, "Produk tidak ditemukan.");
  const role = isUserRole(user!.role) ? user!.role : "member";
  requireValue(
    canEditPromo(role, rows[0]!.user_id, user!.id),
    "Anda hanya bisa mengelola produk sendiri.",
  );

  const updates: string[] = [];
  const values: unknown[] = [];

  const add = (col: string, val: unknown) => {
    updates.push(`${col} = $${values.length + 1}`);
    values.push(val);
  };

  if (body.title !== undefined) {
    requireValue(body.title.trim().length >= 2 && body.title.length <= 160, "Judul tidak valid.");
    add("title", body.title.trim());
  }
  if (body.description !== undefined) add("description", body.description.slice(0, 4000));
  if (body.category !== undefined) add("category", body.category.trim().slice(0, 80));
  if (body.kind !== undefined) add("kind", KINDS.includes(body.kind) ? body.kind : "product");
  if (body.priceType !== undefined)
    add("price_type", PRICE_TYPES.includes(body.priceType) ? body.priceType : "free");
  if (body.priceAmount !== undefined) add("price_amount", Number(body.priceAmount));
  if (body.deliveryType !== undefined)
    add(
      "delivery_type",
      DELIVERY_TYPES.includes(body.deliveryType) ? body.deliveryType : "contact",
    );
  if (body.contactEmail !== undefined)
    add("contact_email", body.contactEmail.trim().slice(0, 200) || null);
  if (body.productUrl !== undefined)
    add("product_url", body.productUrl.trim().slice(0, 500) || null);
  if (body.urlEnabled !== undefined) add("url_enabled", body.urlEnabled ? 1 : 0);

  if (updates.length > 0) {
    const setClause = updates.join(", ");
    const allParams = [...values, body.id!];
    await sql.unsafe(
      `update marketplace_products set ${setClause}, updated_at = $${allParams.length} where id = $${allParams.length}`,
      allParams as any[],
    );
  }

  return ok({ updated: true });
});

export const DELETE = handler(async (request: Request) => {
  const user = await currentUser();
  requireValue(Boolean(user), "Unauthorized.");
  const id = new URL(request.url).searchParams.get("id");
  requireValue(Boolean(id), "Produk id diperlukan.");
  const rows = await sql`select user_id from marketplace_products where id = ${id!} limit 1`;
  requireValue(rows.length > 0, "Produk tidak ditemukan.");
  const role = isUserRole(user!.role) ? user!.role : "member";
  requireValue(
    canEditPromo(role, rows[0]!.user_id, user!.id),
    "Anda hanya bisa menghapus produk sendiri.",
  );
  const removedVotes = count(await sql`delete from marketplace_votes where product_id = ${id!}`);
  const removed = count(await sql`delete from marketplace_products where id = ${id!}`);
  return ok({ deleted: true, votesDeleted: removedVotes, productsDeleted: removed });
});

const count = (result: { count?: number | string }[]): number =>
  Number((result as { count?: number | string }).count ?? result[0]?.count ?? 0);
