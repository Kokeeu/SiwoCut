export interface MotionPoint {
  at: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
}

export const BASE_POSE: MotionPoint = { at: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 };
export const MAX_POSES = 12;

function bound(value: unknown, low: number, high: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
}

export function normalizeMotion(raw: unknown): MotionPoint[] {
  if (!Array.isArray(raw)) return [];
  const points = new Map<number, MotionPoint>();
  for (const point of raw.slice(0, MAX_POSES)) {
    if (!point || typeof point !== 'object' || !Number.isFinite(point.at)) continue;
    const at = bound(point.at, 0, 1, 0);
    points.set(at, {
      at, x: bound(point.x, -1080, 1080, 0), y: bound(point.y, -1920, 1920, 0),
      scale: bound(point.scale, 0.25, 4, 1), rotation: bound(point.rotation, -360, 360, 0),
      opacity: bound(point.opacity, 0, 1, 1),
    });
  }
  return [...points.values()].sort((a, b) => a.at - b.at);
}

export function poseAt(points: MotionPoint[], at: number): MotionPoint {
  const end = points.findIndex((p) => p.at >= at);
  if (end <= 0) return { ...(end === 0 ? points[0] : points[points.length - 1] ?? BASE_POSE), at };
  const a = points[end - 1];
  const b = points[end];
  const mix = (key: Exclude<keyof MotionPoint, 'at'>) => a[key] + (b[key] - a[key]) * (at - a.at) / (b.at - a.at);
  return { at, x: mix('x'), y: mix('y'), scale: mix('scale'), rotation: mix('rotation'), opacity: mix('opacity') };
}

export function sliceMotion(points: MotionPoint[] | undefined, from: number, to: number) {
  if (!points?.length || from >= to) return undefined;
  const range = points.filter((p) => p.at >= from && p.at <= to);
  if (points[0].at < from && range[0]?.at !== from) range.unshift(poseAt(points, from));
  if (points[points.length - 1].at > to && range[range.length - 1]?.at !== to) range.push(poseAt(points, to));
  return range.map((point) => ({ ...point, at: (point.at - from) / (to - from) }));
}

export function motionStyle(pose: MotionPoint, displayScale: number) {
  return {
    transform: `translate(${pose.x * displayScale}px,${pose.y * displayScale}px) rotate(${pose.rotation}deg) scale(${pose.scale})`,
    opacity: pose.opacity,
  };
}
