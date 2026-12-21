import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ProxyStatus } from '../hooks/usePreviewProxies.ts';
import { backend, type CacheGroup, type CacheUsage } from '../lib/backend/index.ts';
import { formatCacheSize } from '../lib/previewProxies.ts';
import { PREVIEW_QUALITIES, type PreviewQuality } from '../lib/workspaceLayout.ts';

interface PreviewSettingsProps {
  quality: PreviewQuality;
  onChange: (value: PreviewQuality) => void;
  onOpen: () => void;
  status: ProxyStatus;
  onStop: () => void;
  onResume: () => void;
  mobile: boolean;
}

const groups = ([
  { id: 'proxies', label: 'Copias de vista previa', used: 'proxyBytes', limit: 'proxyLimit' },
  { id: 'media', label: 'Miniaturas y ondas', used: 'mediaBytes', limit: 'mediaLimit' },
  { id: 'clips', label: 'Clips de exportación', used: 'clipBytes', limit: 'clipLimit' },
] as const).filter(({ id }) => id !== 'clips' || backend.capabilities.platform === 'desktop');

const action = 'min-h-11 rounded-md px-2 text-xs font-semibold text-signal hover:bg-editor-hover focus-ring disabled:opacity-40';

const CacheManager = memo(function CacheManager({ ready, preparing, onChange }: {
  ready: number;
  preparing: boolean;
  onChange: PreviewSettingsProps['onChange'];
}) {
  const [usage, setUsage] = useState<CacheUsage | null>(null);
  const [confirm, setConfirm] = useState<CacheGroup | null>(null);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (clearing) return;
    let active = true;
    void backend.media.managePreviewCache().then((result) => {
      if (active) setUsage(result);
    }).catch(() => {
      if (active) setError('No se pudo consultar el espacio ocupado.');
    });
    return () => { active = false; };
  }, [ready, clearing, refresh]);

  const clear = async (group: CacheGroup) => {
    setClearing(true);
    setConfirm(null);
    setError('');
    if (group === 'proxies') onChange(100);
    try {
      setUsage(await backend.media.managePreviewCache(group));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo liberar el espacio.');
    } finally {
      setClearing(false);
    }
  };

  return (
    <section className="border-t border-editor-border pt-3" aria-label="Caché local">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Caché local</h3>
        {usage && <span className="font-mono text-xs text-ink-muted">
          {formatCacheSize(groups.reduce((sum, { used }) => sum + usage[used], 0))}
        </span>}
      </div>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">Estos archivos se pueden volver a generar. Tus proyectos y videos originales se conservan.</p>
      {error && <div role="alert" className="text-xs text-flare-soft">{error}
        <button className={action} type="button" onClick={() => { setError(''); setRefresh((v) => v + 1); }}>Actualizar</button>
      </div>}
      {!usage && !error && <p className="py-3 text-xs text-ink-muted">Calculando espacio…</p>}
      {usage && groups.map(({ id, label, used, limit }) => (
        <div key={id} className="mt-2">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs">
                <span>{label}</span>
                <span className="font-mono text-[10px] text-ink-muted">{formatCacheSize(usage[used])} / {formatCacheSize(usage[limit])}</span>
              </div>
              <progress className="mt-1 block h-1 w-full accent-accent" aria-label={label} value={usage[used]} max={usage[limit]} />
            </div>
            <button type="button" className={action} disabled={clearing || preparing || usage[used] === 0}
              aria-label={`Vaciar caché de ${label.toLowerCase()}`} onClick={() => setConfirm(id)}>Vaciar</button>
          </div>
          {confirm === id && (
            <div className="rounded-lg bg-editor-surface p-2 text-xs">
              <p>¿Borrar la caché de {label.toLowerCase()} de todos los proyectos?
                {id === 'proxies' && ' La vista previa volverá al 100 %.'}</p>
              <div className="flex justify-end gap-2">
                <button type="button" className={action} onClick={() => setConfirm(null)}>Cancelar</button>
                <button type="button" className={`${action} !text-flare-soft`} disabled={clearing || preparing}
                  onClick={() => void clear(id)}>Borrar archivos</button>
              </div>
            </div>
          )}
        </div>
      ))}
      {preparing && <p className="mt-2 text-xs text-ink-subtle">Detén la preparación para vaciar la caché.</p>}
      {clearing && <p role="status" className="text-xs text-ink-muted">Liberando espacio…</p>}
    </section>
  );
});

export default memo(function PreviewSettings({
  quality, onChange, onOpen, status, onStop, onResume, mobile,
}: PreviewSettingsProps) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { ready, total, errors, preparing, percent, stopped, pendingSwitch } = status;
  const incomplete = errors.length > 0 || stopped;
  const detail = preparing ? `Preparando copia al ${percent} %` : incomplete ? 'Hay originales en uso' : '';
  const description = [`Vista previa al ${quality} % y caché local`, detail].filter(Boolean).join(' · ');
  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, [open]);

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={description} title={description}
        className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-glass-border px-2 font-mono text-[11px] font-semibold focus-ring ${mobile
          ? 'absolute left-1 bottom-1 z-[55] h-11 bg-black/75'
          : 'h-8 bg-editor-surface hover:bg-editor-hover'} ${incomplete ? 'text-flare-soft' : quality < 100 ? 'text-signal' : 'text-ink-muted'}`}
        onClick={() => { onOpen(); setOpen(true); }}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <rect x="1" y="2" width="14" height="10" rx="2" /><path d="M5 14h6M8 12v2" />
        </svg>
        {quality}%{preparing ? '…' : incomplete ? '!' : null}
      </button>
      {open && createPortal(
        <dialog ref={dialog} aria-label="Vista previa y caché" data-modal-open="true"
          onCancel={(event) => { event.preventDefault(); setOpen(false); }}
          onKeyDown={(event) => event.stopPropagation()}
          onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}
          className="m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl border border-editor-border bg-editor-panel p-0 text-ink shadow-panel-lg backdrop:bg-black/70">
          <div className="space-y-4 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Vista previa y caché</h2>
              <button type="button" className={action} onClick={() => setOpen(false)}>Listo</button>
            </div>
            <fieldset>
              <legend className="text-sm font-semibold">Resolución de vista previa</legend>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {PREVIEW_QUALITIES.map((value) => (
                  <button key={value} type="button" aria-pressed={quality === value} onClick={() => onChange(value)}
                    className={`h-11 rounded-lg border font-mono text-sm font-semibold focus-ring ${quality === value
                      ? 'border-signal bg-accent-bg text-signal' : 'border-editor-border bg-editor-surface hover:bg-editor-hover'}`}>
                    {value} %
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                Al 100 % ves los originales. Al bajar la resolución, SiwoCut prepara copias locales de los videos de la línea de tiempo. La preferencia se guarda en este dispositivo. La exportación siempre usa los originales.
              </p>
            </fieldset>
            {quality < 100 && (
              <section className="rounded-lg bg-editor-surface px-3 py-2 text-xs">
                <div className="flex min-h-11 items-center justify-between gap-2">
                  <span role="status">{ready} de {total} copias listas</span>
                  {preparing ? <button type="button" className={action} onClick={onStop}>Detener</button>
                    : incomplete && <button type="button" className={action} onClick={onResume}>{stopped ? 'Continuar' : 'Reintentar'}</button>}
                </div>
                {preparing && <>
                  <div className="flex justify-between gap-2 text-ink-muted">
                    <span className="truncate">{preparing}</span><span className="font-mono">{percent}%</span>
                  </div>
                  <progress aria-label="Preparando copia" className="mt-2 h-1.5 w-full accent-accent" value={percent} max={100} />
                </>}
                {pendingSwitch && <p>Las copias nuevas se usarán al pausar.</p>}
                {errors.length > 0 && <p role="alert" className="break-words py-1 text-flare-soft">Se usa el original en {errors.length} de {total} videos. {errors[0]}</p>}
              </section>
            )}
            <CacheManager ready={ready} preparing={Boolean(preparing)} onChange={onChange} />
          </div>
        </dialog>, document.body,
      )}
    </>
  );
});
