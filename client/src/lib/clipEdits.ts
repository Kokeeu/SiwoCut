import type { ProjectClip } from './projectDocument.ts';
import { poseAt, sliceMotion } from './motion.ts';

export interface Interval { start: number; end: number }

const duration = (clip: ProjectClip) => (clip.sourceEnd ?? 0) - (clip.sourceStart ?? 0);

export function audibleParts(peaks: number[], fileDuration: number, clip: ProjectClip, db: number, minimum: number): Interval[] {
  const step = fileDuration / peaks.length;
  if (!Number.isFinite(step) || step <= 0 || step > minimum * (clip.speed || 1) / 2) throw new Error('La forma de onda no tiene suficiente detalle. Aumenta la pausa mínima.');
  const threshold = 10 ** (db / 20);
  const start = clip.sourceStart ?? 0;
  const end = clip.sourceEnd ?? start;
  const speed = clip.speed || 1;
  const parts: Interval[] = [];
  let cursor = start;
  let quiet = -1;
  const flush = (until: number) => {
    if (quiet >= 0 && until - quiet >= minimum * speed) {
      const cut = quiet === start ? quiet : quiet + 0.05 * speed;
      if (cut - cursor >= 0.05) parts.push({ start: cursor - start, end: cut - start });
      cursor = until === end ? end : until - 0.05 * speed;
    }
    quiet = -1;
  };
  for (let i = Math.floor(start / step); i < peaks.length && i * step < end; i++) {
    if (Math.abs(peaks[i]) < threshold) {
      if (quiet < 0) quiet = Math.max(start, i * step);
    } else flush(i * step);
  }
  flush(end);
  if (end - cursor >= 0.05) parts.push({ start: cursor - start, end: end - start });
  if (!parts.length) throw new Error('El tramo completo queda por debajo del umbral. Prueba un valor más bajo.');
  return parts;
}

export function slicePart(clip: ProjectClip, start: number, end: number): ProjectClip {
  const length = duration(clip);
  return {
    ...clip, sourceStart: (clip.sourceStart ?? 0) + start, sourceEnd: (clip.sourceStart ?? 0) + end,
    motion: sliceMotion(clip.motion, start / length, end / length),
    texts: clip.texts?.flatMap((text) => {
      const a = Math.max(start, text.startOffset ?? 0);
      const b = Math.min(end, text.endOffset ?? length);
      return b <= a ? [] : [{ ...text, startOffset: a - start, endOffset: b - start }];
    }),
    imageLayers: clip.imageLayers?.flatMap((layer) => {
      const a = Math.max(start, layer.startOffset ?? 0);
      const b = Math.min(end, layer.endOffset ?? length);
      return b <= a ? [] : [{ ...layer, startOffset: a - start, endOffset: b - start }];
    }),
  };
}

export function frozenClip(clip: ProjectClip, at: number, fileId: string, seconds: number): ProjectClip {
  const active = (layer: { startOffset?: number; endOffset?: number | null }) =>
    (layer.startOffset ?? 0) <= at && (layer.endOffset ?? duration(clip)) > at;
  return {
    ...clip, fileId, sourceStart: 0, sourceEnd: seconds, speed: 1, pip: undefined, audio: undefined,
    introEnd: (clip.introEnd ?? 0) > (clip.sourceStart ?? 0) + at ? seconds : undefined,
    motion: clip.motion?.length ? [{ ...poseAt(clip.motion, at / duration(clip)), at: 0 }] : undefined,
    texts: clip.texts?.filter(active).map((t) => ({ ...t, startOffset: 0, endOffset: seconds, animation: null, outAnimation: null })),
    imageLayers: clip.imageLayers?.filter(active).map((layer) => ({ ...layer, startOffset: 0, endOffset: seconds, animation: null, outAnimation: null })),
  };
}
