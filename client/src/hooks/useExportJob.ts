import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { backend } from '../lib/backend/index.ts';
import type useProjectState from './useProjectState.ts';
import type { TauriExportPayload, Unsubscribe } from '../lib/backend/adapter.ts';
import { exportJobReducer, INITIAL_EXPORT_STATE, type ExportJobState } from '../lib/exportJobState.ts';

export interface ExportJobConfigLike {
  resolution: number | string;
}

export type ExportPayloadFactory = () =>
  | TauriExportPayload
  | Promise<TauriExportPayload>;

export interface ExportTask {
  label: string;
  prepare: () => Promise<{ payload: TauriExportPayload; release?: () => void }>;
}

export interface ExportJobController extends ExportJobState {
  startBatch: (tasks: ExportTask[]) => Promise<void>;
  batchLabel: string;
  loadBatchProject: ExportJobOptions['loadBatchProject'];
  start: (prepareFormData: ExportPayloadFactory) => Promise<void>;
  cancel: () => Promise<void>;
  fail: (error: unknown) => void;
  clearError: () => void;
}

function getErrorMessage(error: unknown, fallback = 'Error desconocido'): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return String(error ?? fallback);
}

function isAbortError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'name' in error && (error as { name?: unknown }).name === 'AbortError');
}

export interface ExportJobOptions {
  loadBatchProject?: ReturnType<typeof useProjectState>['loadBatchProject'];
  onSaved?: (savedPath: string) => void;
}

export default function useExportJob(
  exportConfig: ExportJobConfigLike,
  options?: ExportJobOptions,
): ExportJobController {
  const [state, dispatch] = useReducer(exportJobReducer, INITIAL_EXPORT_STATE);
  const [batchLabel, setBatchLabel] = useState('');
  const active = useRef<AbortController | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout>>();
  const onSaved = useRef(options?.onSaved);
  onSaved.current = options?.onSaved;

  useEffect(() => () => {
    active.current?.abort();
    clearTimeout(resetTimer.current);
  }, []);

  const fail = useCallback((error: unknown) => {
    dispatch({ type: 'fail', error: getErrorMessage(error) });
  }, []);

  const startBatch = useCallback(async (tasks: ExportTask[]) => {
    if (active.current || !tasks.length) return;
    clearTimeout(resetTimer.current);
    for (const [index, task] of tasks.entries()) {
      const controller = new AbortController();
      const { signal } = controller;
      active.current = controller;
      const label = tasks.length > 1 ? `${index + 1}/${tasks.length} · ${task.label}` : task.label;
      setBatchLabel(label);
      dispatch({ type: 'start' });
      let unsubscribe: Unsubscribe | undefined;
      let release: (() => void) | undefined;
      const progress = (value: number) => {
        if (!signal.aborted && Number.isFinite(value)) dispatch({ type: 'progress', progress: value });
      };
      try {
        let jobId: string;
        let kind: NonNullable<TauriExportPayload['delivery']>['kind'] | undefined;
        {
          const result = await task.prepare();
          release = result.release;
          if (signal.aborted) return;
          kind = result.payload.delivery?.kind;
          jobId = await backend.export.createJob(result.payload, signal, progress);
        }
        if (signal.aborted) return;
        dispatch({ type: 'processing', progress: 0 });
        const nativeSave = backend.capabilities.platform === 'android';
        const ready = new Promise<void>((resolve, reject) => {
          signal.addEventListener('abort', () => resolve(), { once: true });
          unsubscribe = backend.export.subscribe(jobId, (update) => {
            if (signal.aborted) return;
            if (update.progress !== undefined) progress(update.progress);
            if (update.status === 'ready') {
              dispatch({ type: 'downloading' });
              resolve();
            } else if (!nativeSave && (update.status === 'error' || update.status === 'cancelled')) {
              reject(new Error(update.error || 'La exportación se interrumpió.'));
            }
          }, (error) => { if (!nativeSave) reject(error); });
          if (nativeSave) resolve();
        });
        // MediaStore completa el guardado aunque la WebView se suspenda.
        await ready;
        if (signal.aborted) return;
        const ext = kind === 'gif' ? 'gif' : kind === 'cover' ? 'png' : 'mp4';
        const prefix = task.label.replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ _-]/g, '').trim().slice(0, 55);
        const fileName = `${prefix || 'siwocut'}-${exportConfig.resolution}p-${Date.now()}.${ext}`;
        const saved = await backend.export.saveExport(jobId, fileName);
        if (signal.aborted) return;
        if (saved === null) {
          dispatch({ type: 'reset' });
          return;
        }
        onSaved.current?.(saved);
      } catch (error) {
        if (signal.aborted) return;
        if (isAbortError(error)) dispatch({ type: 'reset' });
        else fail([label, getErrorMessage(error)].filter(Boolean).join(' · '));
        return;
      } finally {
        unsubscribe?.();
        release?.();
        if (active.current === controller) active.current = null;
      }
    }
    dispatch({ type: 'complete' });
    resetTimer.current = setTimeout(() => dispatch({ type: 'reset' }), 2500);
  }, [exportConfig.resolution, fail]);

  const start = useCallback((prepare: ExportPayloadFactory) =>
    startBatch([{ label: '', prepare: async () => ({ payload: await prepare() }) }]), [startBatch]);

  const cancel = useCallback(async () => {
    active.current?.abort();
    active.current = null;
    dispatch({ type: 'reset' });
  }, []);

  const clearError = useCallback(() => dispatch({ type: 'reset' }), []);

  return { ...state, start, startBatch, batchLabel, loadBatchProject: options?.loadBatchProject, cancel, fail, clearError };
}
