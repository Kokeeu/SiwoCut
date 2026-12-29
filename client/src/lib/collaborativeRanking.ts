import { getTemplateTheme } from './templateThemes.ts';
import { getExportEncodingSummary } from './exportSettings.ts';

const EXPORT_W = 1080;
const EXPORT_H = 1920;

export const MAX_COLLABORATIVE_PARTICIPANTS = 6;
export const RANKING_PREVIEW_BOUNDS = { width: EXPORT_W, top: 1120, height: 640 } as const;

export interface CollaborativeRankingColors {
  cardBg: string;
  totalBg: string;
  totalBorder: string;
  totalGlow: string;
}

export interface CollaborativeParticipantLike {
  id: string;
  name?: string;
  image?: string | null;
  accent?: string | null;
}

export interface CollaborativeLayout {
  count: number;
  columns: number;
  gap: number;
  left: number;
  width: number;
  cardWidth: number;
  cardHeight: number;
  top: number;
  rowGap: number;
  totalHeight: number;
  totalY: number;
  avatarSize: number;
  avatarOffsetY: number;
  nameSize: number;
  scoreSize: number;
}

export interface CollaborativeCardRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CollaborativeOverlayMeta {
  themeId?: string | null;
  collaborativeRanking?: {
    enabled?: boolean;
    participants?: CollaborativeParticipantLike[];
  } | null;
}

export interface CollaborativeOverlayClip {
  collaborativeRating?: {
    enabled?: boolean;
    scores?: Record<string, unknown>;
    total?: unknown;
  } | null;
}

const DEFAULT_RANKING_COLORS: CollaborativeRankingColors = {
  cardBg: 'rgba(5, 10, 28, 0.90)',
  totalBg: 'rgba(10, 8, 30, 0.96)',
  totalBorder: '#22d3ee',
  totalGlow: 'rgba(22, 136, 255, 0.52)',
};

export function getCollaborativeThemeColors(themeId?: string | null): CollaborativeRankingColors {
  const theme = getTemplateTheme(themeId);
  return theme?.ranking ? { ...DEFAULT_RANKING_COLORS, ...theme.ranking } : DEFAULT_RANKING_COLORS;
}

export function clampRating(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(10, Math.max(0, number));
}

export function formatRating(value: unknown): string {
  return clampRating(value).toFixed(1);
}

export function getCollaborativeTotal(
  participants: CollaborativeParticipantLike[] = [],
  scores: Record<string, unknown> = {},
): number {
  return participants
    .slice(0, MAX_COLLABORATIVE_PARTICIPANTS)
    .reduce((total, participant) => total + clampRating(scores?.[participant.id]), 0);
}

export function clampCollaborativeTotal(value: unknown, participantCount: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  const maximum = Math.max(0, Math.min(MAX_COLLABORATIVE_PARTICIPANTS, participantCount || 0)) * 10;
  return Math.min(maximum, Math.max(0, number));
}

export function formatCollaborativeTotal(
  participants: CollaborativeParticipantLike[],
  scores?: Record<string, unknown>,
  manualTotal?: unknown,
): string {
  const total = manualTotal === undefined || manualTotal === null || manualTotal === ''
    ? getCollaborativeTotal(participants, scores)
    : clampCollaborativeTotal(manualTotal, participants.length);
  return total.toFixed(1);
}

export function getCollaborativeLayout(count: number): CollaborativeLayout {
  const safeCount = Math.max(1, Math.min(MAX_COLLABORATIVE_PARTICIPANTS, count || 1));
  const compact = safeCount > 4;
  const columns = compact ? 3 : safeCount;
  const rows = Math.ceil(safeCount / columns);
  const gap = compact ? 18 : 22;
  const width = safeCount === 2 ? 780 : 972;
  const left = (EXPORT_W - width) / 2;
  const cardWidth = (width - gap * (columns - 1)) / columns;
  const avatarSize = compact ? 92 : safeCount === 4 ? 138 : safeCount === 3 ? 158 : 176;
  const nameSize = compact ? 28 : safeCount === 4 ? 30 : 38;
  const scoreSize = compact ? 46 : safeCount === 4 ? 64 : 78;
  const avatarOffsetY = nameSize + (compact ? 14 : 22);
  const cardHeight = avatarOffsetY + avatarSize + (compact ? 6 : 12) + scoreSize;
  const top = 1180;
  const rowGap = compact ? 24 : 0;
  const totalHeight = compact ? 92 : 98;
  const totalY = top + rows * cardHeight + (rows - 1) * rowGap + 24;
  return {
    count: safeCount,
    columns,
    gap,
    left,
    width,
    cardWidth,
    cardHeight,
    top,
    rowGap,
    totalHeight,
    totalY,
    avatarSize,
    avatarOffsetY,
    nameSize,
    scoreSize,
  };
}

export function getCollaborativeCardRect(index: number, layout: CollaborativeLayout): CollaborativeCardRect {
  const column = index % layout.columns;
  const row = Math.floor(index / layout.columns);
  const rowCount = Math.min(layout.columns, layout.count - row * layout.columns);
  const offset = (layout.columns - rowCount) / 2;
  return {
    x: layout.left + (offset + column) * (layout.cardWidth + layout.gap),
    y: layout.top + row * (layout.cardHeight + layout.rowGap),
    width: layout.cardWidth,
    height: layout.cardHeight,
  };
}

function loadImage(src?: string | null): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const safeRadius = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + safeRadius, y);
  ctx.arcTo(x + width, y, x + width, y + height, safeRadius);
  ctx.arcTo(x + width, y + height, x, y + height, safeRadius);
  ctx.arcTo(x, y + height, x, y, safeRadius);
  ctx.arcTo(x, y, x + width, y, safeRadius);
  ctx.closePath();
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  initialSize: number,
  minSize: number,
): number {
  let size = initialSize;
  while (size > minSize) {
    ctx.font = `800 ${size}px Inter, Arial, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

export async function resizeParticipantImage(file: Blob | null | undefined, size = 320): Promise<string | null> {
  if (!file) return null;
  const source = await new Promise<string | null>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
  const image = await loadImage(source);
  if (!image) throw new Error('La imagen no es válida.');
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export async function renderCollaborativeOverlays(
  meta: CollaborativeOverlayMeta | null | undefined,
  clips: CollaborativeOverlayClip[],
  exportConfig?: Parameters<typeof getExportEncodingSummary>[0],
): Promise<Array<Blob | null>> {
  const overlays: Array<Blob | null> = [];
  const avatars = new Map<string, Promise<HTMLImageElement | null>>();
  for (const clip of clips) {
    overlays.push(await renderCollaborativeOverlay(meta, clip, exportConfig, avatars));
  }
  return overlays;
}

export async function renderCollaborativeOverlay(
  meta: CollaborativeOverlayMeta | null | undefined,
  clip: CollaborativeOverlayClip | null | undefined,
  exportConfig?: Parameters<typeof getExportEncodingSummary>[0],
  avatars = new Map<string, Promise<HTMLImageElement | null>>(),
): Promise<Blob | null> {
  const ranking = meta?.collaborativeRanking;
  const rating = clip?.collaborativeRating;
  if (!ranking?.enabled || !rating?.enabled) return null;
  const participants = (ranking.participants || []).slice(0, MAX_COLLABORATIVE_PARTICIPANTS);
  if (participants.length === 0) return null;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts if readiness rejects.
    }
  }

  const summary = getExportEncodingSummary(exportConfig);
  const scale = Math.max(0.5, Math.min(4, (summary.width || EXPORT_W) / EXPORT_W));
  const images = await loadRankingAvatars(participants, avatars);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(EXPORT_W * scale);
  canvas.height = Math.round(EXPORT_H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  drawCollaborativeRanking(ctx, participants, rating, images, meta?.themeId);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

export function loadRankingAvatars(
  participants: CollaborativeParticipantLike[],
  avatars: Map<string, Promise<HTMLImageElement | null>>,
) {
  return Promise.all(participants.map(({ image }) => {
    if (!image) return null;
    const cached = avatars.get(image);
    if (cached) return cached;
    const loading = loadImage(image);
    avatars.set(image, loading);
    return loading;
  }));
}

export function drawCollaborativeRanking(
  ctx: CanvasRenderingContext2D,
  participants: CollaborativeParticipantLike[],
  rating: NonNullable<CollaborativeOverlayClip['collaborativeRating']>,
  images: Array<HTMLImageElement | null>,
  themeId?: string | null,
): void {
  const layout = getCollaborativeLayout(participants.length);
  const themeColors = getCollaborativeThemeColors(themeId);
  // Canvas mide las sombras en píxeles físicos, fuera de la transformación del lienzo.
  const scale = ctx.getTransform().a;
  const ring = participants.length > 4 ? 4 : 6;

  participants.forEach((participant, index) => {
    const rect = getCollaborativeCardRect(index, layout);
    const centerX = rect.x + rect.width / 2;
    const radius = layout.avatarSize / 2;
    const centerY = rect.y + layout.avatarOffsetY + radius;
    const name = participant.name?.trim().toUpperCase() || `PARTICIPANTE ${index + 1}`;
    const score = formatRating(rating.scores?.[participant.id]);
    const nameWidth = rect.width - 12;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowOffsetY = 3 * scale;
    ctx.shadowBlur = 9 * scale;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineJoin = 'round';

    const nameSize = fitText(ctx, name, nameWidth, layout.nameSize, 20);
    ctx.font = `800 ${nameSize}px Inter, Arial, sans-serif`;
    ctx.lineWidth = nameSize * 0.1;
    const nameY = rect.y + layout.nameSize / 2;
    ctx.strokeText(name, centerX, nameY, nameWidth);
    ctx.fillText(name, centerX, nameY, nameWidth);

    ctx.font = `800 ${layout.scoreSize}px Inter, Arial, sans-serif`;
    ctx.lineWidth = layout.scoreSize * 0.075;
    const scoreY = rect.y + rect.height - layout.scoreSize / 2;
    ctx.strokeText(score, centerX, scoreY);
    ctx.fillText(score, centerX, scoreY);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 16 * scale;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.fillStyle = participant.accent || '#1688ff';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius - ring, 0, Math.PI * 2);
    ctx.clip();
    const avatarImage = images[index];
    if (avatarImage) {
      const { naturalWidth, naturalHeight } = avatarImage;
      const side = Math.min(naturalWidth, naturalHeight);
      const size = layout.avatarSize - ring * 2;
      ctx.drawImage(
        avatarImage, (naturalWidth - side) / 2, (naturalHeight - side) / 2, side, side,
        centerX - size / 2, centerY - size / 2, size, size,
      );
    } else {
      ctx.fillStyle = '#111827';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(layout.avatarSize * 0.42)}px Inter, Arial, sans-serif`;
      ctx.fillText(Array.from(participant.name?.trim() || '?')[0].toUpperCase(), centerX, centerY);
    }
    ctx.restore();
  });

  const totalText = `TOTAL ${formatCollaborativeTotal(participants, rating.scores, rating.total)}`;
  const totalWidth = Math.max(390, Math.min(610, 210 + totalText.length * 25));
  const totalX = (EXPORT_W - totalWidth) / 2;
  const { totalHeight, totalY } = layout;
  const totalRadius = totalHeight / 2;
  ctx.save();
  ctx.shadowColor = themeColors.totalGlow;
  ctx.shadowBlur = 28 * scale;
  ctx.fillStyle = themeColors.totalBg;
  roundedRect(ctx, totalX, totalY, totalWidth, totalHeight, totalRadius);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = themeColors.totalBorder;
  ctx.lineWidth = 5;
  roundedRect(ctx, totalX + 2.5, totalY + 2.5, totalWidth - 5, totalHeight - 5, totalRadius - 2.5);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 46px Inter, Arial, sans-serif';
  ctx.fillText(totalText, EXPORT_W / 2, totalY + totalHeight / 2 + 2);
  ctx.restore();
}
