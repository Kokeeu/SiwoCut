import { useMemo, useRef, useState } from 'react';
import { BASE_POSE, MAX_POSES, motionStyle, normalizeMotion, poseAt, type MotionPoint } from '../lib/motion.ts';
import type { ProjectClip } from '../lib/projectDocument.ts';
import { clipOutputDuration } from '../lib/transitions.ts';
import RangeSlider from './RangeSlider.tsx';

const action = 'min-h-10 px-3 rounded-lg bg-editor-hover text-xs focus-ring disabled:opacity-40';
const parameters = [
  ['x', 'Horizontal', -1080, 1080, 1, 'px'],
  ['y', 'Vertical', -1920, 1920, 1, 'px'],
  ['scale', 'Zoom', 0.25, 4, 0.01, '×'],
  ['rotation', 'Giro', -360, 360, 1, '°'],
  ['opacity', 'Opacidad', 0, 1, 0.01, ''],
] as const;

interface Props {
  clip: ProjectClip;
  url?: string | null;
  offset: number;
  onApply: (points: MotionPoint[]) => void;
}

export default function MotionEditor({ clip, url, offset, onApply }: Props) {
  const seconds = clipOutputDuration(clip);
  const length = seconds * (clip.speed || 1);
  const [points, setPoints] = useState(() => normalizeMotion(clip.motion));
  const [at, setAt] = useState(() => Math.round(offset / length * 1000) / 1000);
  const pose = useMemo(() => poseAt(points, at), [points, at]);
  const current = points.findIndex((p) => p.at === at);
  const full = current < 0 && points.length >= MAX_POSES;
  const video = useRef<HTMLVideoElement>(null);
  const seek = (t: number) => {
    setAt(t);
    if (video.current) video.current.currentTime = (clip.sourceStart ?? 0) + Math.max(0, Math.min(length - 0.03, length * t));
  };
  const change = (patch: Partial<MotionPoint>) => {
    if (!full) setPoints(normalizeMotion([...points.filter((p) => p.at !== at), { ...pose, ...patch }]));
  };
  const zoom = (from: number, to: number) => {
    setPoints([{ ...BASE_POSE, scale: from }, { ...BASE_POSE, at: 1, scale: to }]);
    seek(0);
  };
  return (
    <div className="space-y-3 text-sm">
      <div className="flex gap-3 items-center">
        <div className="w-[108px] h-[192px] shrink-0 overflow-hidden bg-black rounded-lg">
          <video ref={video} muted playsInline preload="metadata" src={url ?? undefined}
            onLoadedMetadata={() => seek(at)} className="w-full h-full object-contain" style={motionStyle(pose, 0.1)} />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs text-ink-muted">Referencia del video original. El movimiento se aplica al video y al fondo. Las capas superiores quedan fijas.</p>
          <div className="grid grid-cols-2 gap-1">
            <button type="button" className={action} onClick={() => zoom(1, 1.4)}>Acercar</button>
            <button type="button" className={action} onClick={() => zoom(1.4, 1)}>Alejar</button>
          </div>
          <button type="button" className={action + ' w-full'} onClick={() => setPoints([])}>Quitar movimiento</button>
        </div>
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono text-signal">{(seconds * at).toFixed(2)} / {seconds.toFixed(2)} s</span>
        {current < 0
          ? <button type="button" disabled={full} className={action} onClick={() => change({})}>+ Fotograma clave</button>
          : <button type="button" className={action} onClick={() => setPoints(points.filter((p) => p.at !== at))}>Quitar punto</button>}
      </div>
      <RangeSlider aria-label="Posición en el clip" className="w-full" min={0} max={1} step={0.001} value={at} onChange={(e) => seek(Number(e.target.value))} />
      <div className="flex gap-1 overflow-x-auto scrollbar-thin">
        {points.map((p, i) => <button type="button" className={action + ' shrink-0 aria-pressed:text-signal'} key={p.at}
          aria-pressed={current === i} onClick={() => seek(p.at)}>◆ {(p.at * seconds).toFixed(2)} s</button>)}
      </div>
      <p className="text-xs text-ink-muted">{full ? 'Máximo de 12 puntos. Elige uno para modificarlo.' : 'Ajustar un valor añade un punto. Crea dos o más para animar el clip.'}</p>
      {parameters.map(([key, label, min, max, step, unit]) => (
        <label className="flex items-center gap-2 text-xs min-h-8" key={key}>
          <span className="w-16">{label}</span>
          <RangeSlider disabled={full} min={min} max={max} step={step} value={pose[key]} className="min-w-0 flex-1"
            onChange={(e) => change({ [key]: Number(e.target.value) })} />
          <span className="font-mono text-right w-16">{Number(pose[key].toFixed(2))}{unit}</span>
        </label>
      ))}
      <button type="button" className="project-action primary-action w-full" onClick={() => onApply(points)}>Aplicar movimiento</button>
    </div>
  );
}
