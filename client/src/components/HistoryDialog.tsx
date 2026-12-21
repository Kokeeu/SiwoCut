import { useLayoutEffect, useRef } from 'react';
import type { HistoryEntry } from '../hooks/useUndoableState.ts';
import { historyLabel } from '../lib/editHistory.ts';
import ProjectDialog from './ProjectDialog.tsx';

interface Props {
  history: HistoryEntry[];
  index: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}

export default function HistoryDialog({ history, index, onSelect, onClose }: Props) {
  const current = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  return (
    <ProjectDialog title="Historial de edición" onClose={onClose}>
      <p className="mb-4 text-sm text-ink-muted">Elige un estado de esta sesión. Podrás volver a los pasos posteriores hasta que hagas otra edición.</p>
      <ol className="max-h-[50dvh] overflow-y-auto scrollbar-thin space-y-1 p-1" aria-label="Estados del documento">
        {history.map(({ tag, time }, step) => (
          <li key={step}>
            <button type="button" ref={step === index ? current : undefined} aria-current={step === index ? 'step' : undefined}
              onClick={() => onSelect(step)}
              className={`flex w-full items-center gap-3 rounded-lg border px-3 min-h-12 text-left text-sm focus-ring ${step === index
                ? 'bg-accent-bg border-signal text-signal' : 'border-transparent hover:bg-editor-hover'}`}>
              <span className="font-mono text-xs text-ink-muted">{String(step).padStart(2, '0')}</span>
              <span className="flex-1">{historyLabel(tag)}</span>
              {step === index ? <span className="text-xs font-semibold">Actual</span>
                : step > index ? <span className="text-xs text-ink-muted">Rehacer</span> : null}
              {time > 0 && <span className="font-mono text-[11px] text-ink-muted">{new Date(time).toLocaleTimeString('es', { hour12: false })}</span>}
            </button>
          </li>
        ))}
      </ol>
    </ProjectDialog>
  );
}
