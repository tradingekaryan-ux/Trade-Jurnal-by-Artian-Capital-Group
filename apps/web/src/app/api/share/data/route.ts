import { handler, ok, requireValue } from "@/server/api";
import { currentUser } from "@/server/auth";
import { sql } from "@/server/pg";
import { getRanking } from "@/server/ranking";
import { getGlobalSetting } from "@/server/settings";

const DEFAULT_DISCORD = process.env.NEXT_PUBLIC_DISCORD_URL?.trim() || "https://discord.com/";

/** Data needed by the offline PNG share tools (all scoped to the signed-in user). */
export const GET = handler(async () => {
  const user = await currentUser();
  requireValue(Boolean(user), "Unauthorized.");
  const [trades, posts, profile, savedDiscord] = await Promise.all([
    sql`select id, symbol, mode, account_id, side, lot, entry, exit_price, pnl, pips, r_multiple,
      status, opened_at, closed_at from cfd_trades
      where owner_id = ${user!.id} order by opened_at desc limit 2000`,
    sql`select id, kind, title, description, promo_code, url, created_at from promos
      where user_id = ${user!.id} order by created_at desc limit 100`,
    sql`select journal_name, display_name, avatar_url from profiles where user_id = ${user!.id} limit 1`,
    getGlobalSetting("discordUrl").catch(() => null),
  ]);
  const ranking = await getRanking();
  const entry = ranking.find((item) => item.userId === user!.id);
  return ok({
    journalName: profile[0]?.journal_name || `Jurnal ${user!.username}`,
    displayName: profile[0]?.display_name || user!.username,
    username: user!.username,
    avatarUrl: profile[0]?.avatar_url ?? null,
    discordUrl: savedDiscord || DEFAULT_DISCORD,
    rank: entry?.rank ?? null,
    totalParticipants: ranking.length,
    trades: trades.map((row) => ({
      id: row.id,
      symbol: row.symbol,
      mode: row.mode,
      accountId: row.account_id,
      side: row.side,
      lot: row.lot,
      entry: row.entry,
      exitPrice: row.exit_price,
      pnl: row.pnl,
      pips: row.pips,
      rMultiple: row.r_multiple,
      status: row.status,
      openedAt: row.opened_at,
      closedAt: row.closed_at,
    })),
    posts: posts.map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      description: row.description,
      promoCode: row.promo_code,
      url: row.url,
      createdAt: row.created_at,
    })),
  });
});
