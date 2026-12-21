import { useEffect, useState } from 'react';
import { backend } from '../lib/backend/index.ts';
import type { ProjectSummary, TauriExportPayload } from '../lib/backend/adapter.ts';
import type { ProjectClip } from '../lib/projectDocument.ts';
import { getPlaybackClock } from '../lib/playbackClock.ts';
import { getTotalDuration, globalTimeFromClipOffset, type TransitionSpec } from '../lib/transitions.ts';

const names = {
  full: 'Video completo · MP4', fragment: 'Fragmento · MP4', cover: 'Portada · PNG',
  gif: 'Animación · GIF', batch: 'Lote de proyectos · MP4',
};

export interface ExportChoice {
  delivery?: TauriExportPayload['delivery'];
  projects?: ProjectSummary[];
  title?: string;
  titleY?: number;
}

interface Props {
  clips: ProjectClip[];
  transitions: TransitionSpec[];
  fps: number;
  onExport: (choice: ExportChoice) => void;
}

const field = 'w-full mt-1 mb-2 min-h-10 rounded-lg bg-editor-surface border border-editor-border px-2 text-sm text-ink focus-ring';

export default function ExportOptions({ clips, transitions, fps, onExport }: Props) {
  const [mode, setMode] = useState<keyof typeof names>('full');
  const total = getTotalDuration(clips, transitions);
  const head = () => {
    const clock = getPlaybackClock();
    return clock.clipId ? globalTimeFromClipOffset(clips, transitions, clock.clipId, clock.offset) : 0;
  };
  const [from, setFrom] = useState('0');
  const [to, setTo] = useState(String(Number(total.toFixed(3))));
  const [title, setTitle] = useState('');
  const [titleY, setTitleY] = useState(280);
  const [library, setLibrary] = useState<ProjectSummary[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');
  const cover = mode === 'cover';
  const range = mode === 'fragment' || mode === 'gif' || cover;
  const start = Number(from);
  const end = Math.min(total, Number(to));
  const projects = library.filter((item) => selected.includes(item.id));
  const invalid = range && (!from || !(start >= 0 && start < total)
    || (!cover && (!to || Number(to) > total + 0.001 || !(end - start >= 0.09999) || (mode === 'gif' && end - start > 12.0001))));
  useEffect(() => {
    if (mode !== 'batch') return;
    let live = true;
    setError('Cargando la biblioteca…');
    backend.project.listProjects().then((items) => {
      if (!live) return;
      const available = items.filter((item) => item.kind === 'library' && item.clipCount > 0 && item.fileExists);
      setLibrary(available);
      setError(available.length ? '' : 'Guarda los proyectos en la biblioteca para exportarlos juntos.');
    }).catch(() => { if (live) setError('No se pudo abrir la biblioteca.'); });
    return () => { live = false; };
  }, [mode]);

  const submit = () => {
    if (mode === 'batch') { onExport({ projects }); return; }
    if (mode === 'full') { onExport({}); return; }
    const time = cover ? Math.floor(start * fps) / fps : start;
    onExport({ delivery: { kind: mode, start: time, end: cover ? total : end }, title: cover ? title.trim() : undefined, titleY });
  };
  return (
    <section className="space-y-2 text-xs text-ink-muted border-t border-editor-border pt-3">
      <label className="block">Salida
        <select className={field} value={mode} onChange={(e) => {
          const next = e.target.value as keyof typeof names;
          setMode(next);
          setFrom(next === 'cover' ? String(Math.floor(head() * 1000) / 1000) : '0');
          setTo(String(Number((next === 'gif' ? Math.min(total, 5) : total).toFixed(3))));
        }}>{Object.entries(names).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      </label>
      {range && <>
        <div className="flex gap-2">
          <label className="flex-1 min-w-0">{cover ? 'Fotograma en (s)' : 'Inicio (s)'}
            <input type="number" className={field} step="0.01" min={0} max={total} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          {!cover && <label className="flex-1 min-w-0">Fin (s)
            <input type="number" className={field} step="0.01" min={0} max={total} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>}
        </div>
        <div className="flex justify-between items-center">
          <button type="button" className="text-signal min-h-8 focus-ring" onClick={() => setFrom(String(Math.floor(head() * 1000) / 1000))}>Usar cabezal</button>
          <span className="font-mono">Total {total.toFixed(3)} s</span>
        </div>
        {cover && <>
          <label className="block">Título adicional
            <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Opcional" maxLength={100} />
          </label>
          {title && <label className="block">Posición
            <select className={field} value={titleY} onChange={(e) => setTitleY(Number(e.target.value))}>
              <option value={280}>Arriba</option><option value={960}>Centro</option><option value={1600}>Abajo</option>
            </select>
          </label>}
        </>}
        {mode === 'gif' && <p>GIF en bucle de hasta 12 s, a 360 × 640 y 12 fps, sin audio.</p>}
        <p>{mode === 'fragment' ? 'Si hay una pista de audio independiente, se procesa el montaje completo antes de extraer el intervalo.' : 'Se procesan los clips que aparecen en este intervalo, incluidas sus capas y transiciones.'}</p>
        {invalid && <p role="alert" className="text-flare-soft">{cover ? 'Elige un instante anterior al final.' : 'Revisa los tiempos. El intervalo mínimo es 0,1 s.'}</p>}
      </>}
      {mode === 'batch' && <>
        <p>Se exportará cada versión guardada en la biblioteca con los ajustes actuales, una tras otra. Si cancelas o hay un error se detiene el lote.</p>
        {error && <p role="status">{error}</p>}
        <div className="max-h-44 overflow-y-auto scrollbar-thin">
          {library.map((item) => <label key={item.id} className="flex items-center gap-2 min-h-10 text-ink">
            <input type="checkbox" className="accent-signal" checked={selected.includes(item.id)}
              onChange={() => setSelected((ids) => ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id])} />
            <span className="truncate">{item.name}</span>
            <span className="ml-auto font-mono">{item.durationSec.toFixed(1)}s</span>
          </label>)}
        </div>
      </>}
      <button type="button" onClick={submit} disabled={invalid || (mode === 'batch' && (!projects.length || Boolean(error)))}
        className="w-full min-h-12 py-2 rounded-lg primary-action text-sm disabled:opacity-40 focus-ring">
        {mode === 'batch' ? `Exportar lote (${projects.length})` : 'Iniciar exportación'}
      </button>
    </section>
  );
}
