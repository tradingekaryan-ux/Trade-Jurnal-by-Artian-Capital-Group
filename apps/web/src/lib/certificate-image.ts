/**
 * Certificate of Rank — 1920×1080, matching the PnL Card & PDF reference style:
 *   - Left panel (fully filled, modern hierarchy):
 *       ARTIAN Capital Group logo
 *       "Certificate of Rank" title
 *       Solid lime #7CE810 rank bar "Rank #X/Y" (black text) + Edge Score hero number
 *       "JURNAL DI PERINGKAT" — the one journal (mode) whose Edge Score qualified
 *         this user for the ranking
 *       6 component stats as a 2×3 grid (Win%, Profit Factor, Avg Win/Loss,
 *         Drawdown, Recovery, Consistency — 0–100)
 *       Footer: download date + rank volatility note (no owner name, no signature)
 *   - Right section:
 *       Default candlestick chart OR custom image/video background
 *       Top-right dark translucent glass card with circular avatar + @username + journal + rank
 *       Bottom-right crisp QR code tile
 */
import type { EdgeScoreComponents } from "@luxalgo/journal-core";
import {
  SANS_FONT,
  SHARE_SITE_URL,
  BRAND_COLOR,
  BRAND_INK,
  drawArtianWordmark,
  loadBrandIcon,
  drawBlackLeftGradient,
  drawDefaultChartBackground,
  drawQrTile,
  drawUserBadge,
  loadArtianFonts,
  loadAvatarImage,
  roundRect,
  downloadBlob,
} from "./share-image";

export { downloadBlob };

export const CERT_WIDTH = 1920;
export const CERT_HEIGHT = 1080;

export interface CertificateOptions {
  traderName: string;
  username?: string;
  journalName?: string;
  /** Jurnal (mode) dengan Edge Score terbaik — yang masuk ranking. */
  rankedJournal?: string | null;
  avatarUrl?: string | null;
  rank?: string;
  rankNum?: number;
  edgeScore?: string;
  edgeComponents?: EdgeScoreComponents | null;
  netPnl?: number;
  period?: string;
  downloadDate?: string;
  winRate?: number | null;
  profitFactor?: number | null;
  closedTrades?: number;
  background?: HTMLImageElement | HTMLVideoElement | null;
  transparentBackground?: boolean;
  overlayOpacity?: number;
  siteUrl?: string;
}

const coverMedia = (
  ctx: CanvasRenderingContext2D,
  media: HTMLImageElement | HTMLVideoElement,
  W: number,
  H: number,
): void => {
  const sw = media instanceof HTMLVideoElement ? media.videoWidth : (media.naturalWidth ?? 0);
  const sh = media instanceof HTMLVideoElement ? media.videoHeight : (media.naturalHeight ?? 0);
  if (!sw || !sh) return;
  const sc = Math.max(W / sw, H / sh);
  ctx.drawImage(media, (W - sw * sc) / 2, (H - sh * sc) / 2, sw * sc, sh * sc);
};

export const renderCertificatePng = async (opt: CertificateOptions): Promise<Blob> => {
  const [, avatarImg, brandIcon] = await Promise.all([
    loadArtianFonts(),
    loadAvatarImage(opt.avatarUrl),
    loadBrandIcon(),
  ]);

  const W = CERT_WIDTH,
    H = CERT_HEIGHT;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  const pad = 68;
  const lime = BRAND_COLOR;
  // Left content column: fills the panel but stops clear of the top-right
  // user card (x ≥ 1432) and the bottom-right QR tile (x ≥ 1622).
  const leftW = 1072;
  const col2X = pad + 540;

  // ── 1. Background ─────────────────────────────────────────────────────────
  if (!opt.transparentBackground) {
    if (opt.background) {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, W, H);
      coverMedia(ctx, opt.background, W, H);
    } else {
      drawDefaultChartBackground(ctx, W, H, lime);
    }
  }
  if (opt.transparentBackground) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W * 0.72, H);
    ctx.clip();
    drawBlackLeftGradient(ctx, W, H, opt.overlayOpacity ?? 0);
    ctx.restore();
  } else {
    drawBlackLeftGradient(ctx, W, H, opt.overlayOpacity ?? 0);
  }
  // Extra solid-left scrim so the full left column stays readable even over a
  // bright custom background at low overlay opacity.
  const panel = ctx.createLinearGradient(0, 0, W * 0.62, 0);
  panel.addColorStop(0, "rgba(0,0,0,0.62)");
  panel.addColorStop(0.72, "rgba(0,0,0,0.5)");
  panel.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = panel;
  ctx.fillRect(0, 0, W * 0.62, H);

  // ── 3. Title + rank bar + Edge Score hero ─────────────────────────────────
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 56px ${SANS_FONT}`;
  ctx.fillText("Certificate of Rank", pad, 228, leftW);

  const barY = 256,
    barH = 100;
  // Hanya teks rank, tanpa background rounded. Rata kiri dengan logo, selalu hijau lime.
  const rankText = opt.rank ?? "Rank #1";
  ctx.fillStyle = lime;
  ctx.font = `800 88px ${SANS_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const rankStartX = pad;
  ctx.fillText(rankText, rankStartX, barY + barH / 2 + 2);
  const rankW = ctx.measureText(rankText).width;

  const edgeX = rankStartX + rankW + 48;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = lime;
  ctx.font = `600 26px ${SANS_FONT}`;
  ctx.fillText("EDGE SCORE", edgeX, 294);
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 72px ${SANS_FONT}`;
  ctx.fillText(opt.edgeScore ?? "—", edgeX, 354);

  // ── 4. The journal (mode) whose Edge Score entered this ranking ───────────
  const rankedJournal = (opt.rankedJournal ?? opt.journalName ?? "").trim();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = `500 24px ${SANS_FONT}`;
  ctx.fillText("JURNAL DI PERINGKAT", pad, 424, leftW);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 46px ${SANS_FONT}`;
  ctx.fillText(rankedJournal || "—", pad, 478, leftW);

  // ── 5. Divider + Edge Score 2×3 component grid ────────────────────────────
  const comp = opt.edgeComponents;
  const fmtScore = (v?: number) => (v !== undefined ? `${Math.round(v)} / 100` : "—");
  const rows: Array<{ label: string; value: string }> = [
    { label: "Win%", value: fmtScore(comp?.winRate) },
    { label: "Profit Factor", value: fmtScore(comp?.profitFactor) },
    { label: "Avg Win/Loss", value: fmtScore(comp?.avgWinLoss) },
    { label: "Drawdown", value: fmtScore(comp?.drawdown) },
    { label: "Recovery", value: fmtScore(comp?.recovery) },
    { label: "Consistency", value: fmtScore(comp?.consistency) },
  ];

  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, 514);
  ctx.lineTo(pad + leftW, 514);
  ctx.stroke();

  const gridTop = 572;
  const rowGap = 150;
  rows.forEach((row, i) => {
    const x = i % 2 === 0 ? pad : col2X;
    const ry = gridTop + Math.floor(i / 2) * rowGap;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = `400 26px ${SANS_FONT}`;
    ctx.fillText(`${row.label}:`, x, ry, 500);
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 44px ${SANS_FONT}`;
    ctx.fillText(row.value, x, ry + 54, 500);
  });

  // ── 6. Footer: download date + note (replaces owner name & signature) ─────
  const note = "Peringkat dapat berubah setiap kali ada trade baru.";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `400 24px ${SANS_FONT}`;
  ctx.fillText(opt.downloadDate ? `${opt.downloadDate} · ${note}` : note, pad, H - 68, leftW);

  // ── 7. Top-Right User Glass Card ──────────────────────────────────────────
  const ucW = 420,
    ucH = 148;
  const ucX = W - pad - ucW,
    ucY = 42;
  ctx.fillStyle = "rgba(12, 15, 20, 0.72)";
  roundRect(ctx, ucX, ucY, ucW, ucH, 24);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, ucX, ucY, ucW, ucH, 24);
  ctx.stroke();

  drawUserBadge(
    ctx,
    ucX + 22,
    ucY + 20,
    108,
    opt.username ?? `@${opt.traderName}`,
    opt.journalName ?? "Nama Jurnal",
    opt.rank ?? "Rank #1",
    lime,
    avatarImg,
  );

  // ── 8. ARTIAN Capital Group logo (top-left, di atas semua layer) ──────────
  drawArtianWordmark(ctx, pad, 52, 88, brandIcon);

  // ── 9. Bottom-Right Crisp QR Code ─────────────────────────────────────────
  const qrSize = 230;
  drawQrTile(ctx, SHARE_SITE_URL, W - pad - qrSize, H - pad - qrSize, qrSize);

  return new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("Gagal membuat PNG."))), "image/png"),
  );
};
