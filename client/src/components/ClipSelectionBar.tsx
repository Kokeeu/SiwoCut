import { useState } from 'react';
import type { ClipSelection } from '../hooks/useClipSelection.ts';
import { ATTRIBUTE_NAMES, MAX_VIDEO_CLIPS, type ClipAttribute, type SelectionSettings } from '../lib/clipSelection.ts';
import { SPEED_LABELS, SPEED_OPTIONS } from '../lib/speed.ts';
import ConfirmDialog from './ConfirmDialog.tsx';
import ProjectDialog from './ProjectDialog.tsx';
import RangeSlider from './RangeSlider.tsx';

interface Props {
  selection: ClipSelection;
}

const action = 'min-h-11 md:min-h-8 px-3 md:px-2 rounded-md font-medium hover:bg-editor-hover focus-ring disabled:opacity-40 disabled:cursor-not-allowed';

export function ClipSelectionBar({ selection: s }: Props) {
  const chooseAll = s.count < s.total;
  return (
    <nav aria-label="Editar clips seleccionados" className="flex items-center shrink-0 h-16 md:h-12 px-2 gap-2 border-y border-editor-border bg-editor-panel text-xs text-ink whitespace-nowrap">
      <button type="button" className={`${action} text-signal bg-accent/10`} onClick={s.finish} title="Salir de la selección (Esc)">
        Listo <span className="font-mono" aria-live="polite">{s.count}/{s.total}</span>
      </button>
      <div className="flex items-center gap-1 overflow-x-auto scrollbar-thin">
        <button type="button" className={action} onClick={chooseAll ? s.selectAll : s.clear}>{chooseAll ? 'Todos' : 'Ninguno'}</button>
        <button type="button" className={action} disabled={!s.count} onClick={s.openSettings} title="Velocidad y audio de los clips seleccionados">Ajustes</button>
        <button type="button" className={action} disabled={s.count !== 1} onClick={s.copy} title="Copia los ajustes de un solo clip (Ctrl+Alt+C)">Copiar atributos</button>
        <button type="button" className={`${action} text-signal`} disabled={!s.clipboard || !s.count} onClick={s.requestPaste}
          title={s.clipboard ? `Pegar desde ${s.clipboard.name} (Ctrl+Alt+V)` : 'Primero copia los atributos de un clip'}>Pegar atributos</button>
        <span className="vdivider shrink-0" />
        <button type="button" className={`${action} min-w-11 md:min-w-8 text-lg`} disabled={!s.canMoveLeft} onClick={() => s.move(-1)}
          aria-label="Mover selección a la izquierda" title="Mover a la izquierda (Alt+←)">←</button>
        <button type="button" className={`${action} min-w-11 md:min-w-8 text-lg`} disabled={!s.canMoveRight} onClick={() => s.move(1)}
          aria-label="Mover selección a la derecha" title="Mover a la derecha (Alt+→)">→</button>
        <button type="button" className={action} disabled={!s.canDuplicate} onClick={s.duplicate}
          title={s.count + s.total > MAX_VIDEO_CLIPS ? `Máximo de ${MAX_VIDEO_CLIPS} clips` : 'Duplicar selección (Ctrl+D)'}>Duplicar</button>
        <button type="button" className={action} disabled={!s.count} onClick={s.mute}>{s.allMuted ? 'Activar audio' : 'Silenciar'}</button>
        <button type="button" className={`${action} text-flare-soft`} disabled={!s.canDelete} onClick={s.requestDelete}
          title={s.count === s.total ? 'Debes conservar al menos un clip' : 'Eliminar selección (Supr)'}>Eliminar</button>
      </div>
    </nav>
  );
}

const attributes = Object.keys(ATTRIBUTE_NAMES) as ClipAttribute[];

function SelectionSettingsDialog({ selection: s }: Props) {
  const [speed, setSpeed] = useState<SelectionSettings['speed']>();
  const [volume, setVolume] = useState<number>();
  const [normalize, setNormalize] = useState<boolean>();
  const changed = speed !== undefined || volume !== undefined || normalize !== undefined;
  const field = 'block w-full mt-2 h-11 rounded-md bg-editor-surface border border-editor-border px-3 focus-ring';
  return (
    <ProjectDialog title="Ajustes de la selección" onClose={s.closeDialog}>
      <div className="space-y-5 text-sm">
        <label className="block">Velocidad
          <select className={field} value={speed ?? ''} onChange={(e) => setSpeed(SPEED_OPTIONS.find((rate) => rate === Number(e.target.value)))}>
            <option value="">Conservar la de cada clip</option>
            {SPEED_OPTIONS.map((rate) => <option key={rate} value={rate}>{SPEED_LABELS[rate]}</option>)}
          </select>
          {speed !== undefined && <span className="block mt-2 text-xs text-ink-muted">Cambiar la velocidad modifica la duración del montaje.</span>}
        </label>
        <div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="size-4 accent-signal focus-ring" checked={volume !== undefined}
              onChange={(e) => setVolume(e.target.checked ? 100 : undefined)} />
            Fijar volumen
            {volume !== undefined && <span className="ml-auto text-signal font-mono">{volume}%</span>}
          </label>
          {volume !== undefined && (
            <RangeSlider aria-label="Volumen de la selección" aria-valuetext={`${volume}%`} className="w-full mt-3"
              value={volume} min={0} max={200} onChange={(e) => setVolume(Number(e.target.value))} />
          )}
        </div>
        <label className="block">Normalización del audio
          <select className={field} value={normalize === undefined ? '' : String(normalize)}
            onChange={(e) => setNormalize(e.target.value ? e.target.value === 'true' : undefined)}>
            <option value="">Conservar la de cada clip</option>
            <option value="true">Activar</option>
            <option value="false">Desactivar</option>
          </select>
        </label>
        <p className="text-xs text-ink-muted">Se mantienen los fundidos y el silencio de cada clip. La pista de audio independiente queda intacta.</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="project-action hover:bg-editor-hover" onClick={s.closeDialog}>Cancelar</button>
          <button type="button" className="project-action primary-action disabled:opacity-40" disabled={!changed || !s.count}
            onClick={() => s.applySettings({ speed, normalize, volume: volume === undefined ? undefined : volume / 100 })}>
            {s.count === 1 ? 'Aplicar a 1 clip' : `Aplicar a ${s.count} clips`}
          </button>
        </div>
      </div>
    </ProjectDialog>
  );
}

function PasteAttributesDialog({ selection: s }: Props) {
  const [fields, setFields] = useState<ClipAttribute[]>(['transform', 'crop', 'color']);
  if (!s.clipboard) return null;
  const textReason = s.textLocked ? 'pista bloqueada' : !s.clipboard.attributes.texts.length
    ? 'origen sin textos' : !s.hasTextTarget ? 'destino sin textos' : '';
  return (
    <ProjectDialog title="Pegar atributos" onClose={s.closeDialog}>
      <p className="mb-3 text-sm text-ink-muted break-words">Elige los ajustes de <strong className="text-ink">{s.clipboard.name}</strong> que quieres aplicar.</p>
      <div className="space-y-1.5">
        {attributes.map((key) => {
          const disabled = key === 'texts' && Boolean(textReason);
          const checked = !disabled && fields.includes(key);
          return (
            <label key={key} className={`flex items-center gap-3 rounded-lg border p-3 text-sm ${checked ? 'border-signal bg-accent/10' : 'border-editor-border bg-editor-surface'} ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
              <input className="size-4 accent-accent focus-ring" type="checkbox" checked={checked} disabled={disabled}
                onChange={() => setFields((previous) => checked ? previous.filter((item) => item !== key) : [...previous, key])} />
              <span>{ATTRIBUTE_NAMES[key]}{disabled && ` (${textReason})`}</span>
            </label>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-ink-muted">Se conservan los archivos, los puntos de corte y el contenido de los textos. Cambiar la velocidad modifica la duración.</p>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="min-h-11 px-4 rounded-lg text-sm hover:bg-editor-hover focus-ring" onClick={s.closeDialog}>Cancelar</button>
        <button type="button" className="min-h-11 px-4 rounded-lg text-sm primary-action focus-ring disabled:opacity-40"
          onClick={() => s.paste(fields)} disabled={!fields.length || !s.count}>
          {s.count === 1 ? 'Pegar en 1 clip' : `Pegar en ${s.count} clips`}
        </button>
      </div>
    </ProjectDialog>
  );
}

export function ClipSelectionDialogs({ selection: s }: Props) {
  if (s.dialog === 'settings') return <SelectionSettingsDialog selection={s} />;
  if (s.dialog === 'paste') return <PasteAttributesDialog selection={s} />;
  if (s.dialog !== 'delete') return null;
  return (
    <ConfirmDialog open title="Eliminar selección" confirmLabel="Eliminar" onConfirm={s.remove} onCancel={s.closeDialog}
      message={s.count === 1 ? '¿Eliminar el clip seleccionado y sus capas?' : `¿Eliminar los ${s.count} clips seleccionados y sus capas?`} />
  );
}
