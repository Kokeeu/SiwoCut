import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  drawCollaborativeRanking,
  formatCollaborativeTotal,
  formatRating,
  loadRankingAvatars,
  MAX_COLLABORATIVE_PARTICIPANTS,
  RANKING_PREVIEW_BOUNDS,
  type CollaborativeParticipantLike,
} from '../lib/collaborativeRanking.ts';
import type { CollaborativeRatingState } from '../lib/collaborativeProject.ts';

export interface CollaborativeRatingOverlayProps {
  participants?: CollaborativeParticipantLike[];
  rating?: CollaborativeRatingState | null;
  scale?: number;
  themeId?: string | null;
}

export default function CollaborativeRatingOverlay({ participants = [], rating, scale = 1, themeId }: CollaborativeRatingOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const visible = useMemo(() => participants.slice(0, MAX_COLLABORATIVE_PARTICIPANTS), [participants]);
  const avatars = useMemo(() => new Map<string, Promise<HTMLImageElement | null>>(), [visible]);
  const { top, width, height } = RANKING_PREVIEW_BOUNDS;

  useLayoutEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !rating?.enabled || !visible.length) return;
    let cancelled = false;
    const images = loadRankingAvatars(visible, avatars);
    const draw = () => {
      void images.then((loaded) => {
        if (cancelled) return;
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        ctx.translate(0, -top);
        drawCollaborativeRanking(ctx, visible, rating, loaded, themeId);
        ctx.restore();
      });
    };
    draw();
    document.fonts?.addEventListener('loadingdone', draw);
    return () => {
      cancelled = true;
      document.fonts?.removeEventListener('loadingdone', draw);
    };
  }, [visible, avatars, rating, themeId, top, width, height]);

  if (!rating?.enabled || !visible.length) return null;
  const scores = visible.map((participant, index) => (
    `${participant.name?.trim() || `Participante ${index + 1}`} ${formatRating(rating.scores?.[participant.id])}`
  ));
  const total = formatCollaborativeTotal(visible, rating.scores, rating.total);
  return (
    <canvas
      ref={canvasRef}
      className="absolute left-0 pointer-events-none"
      role="img"
      aria-label={`${scores.join(', ')}. Total ${total}`}
      width={width}
      height={height}
      style={{ top: top * scale, width: width * scale, height: height * scale, zIndex: 18 }}
    />
  );
}
