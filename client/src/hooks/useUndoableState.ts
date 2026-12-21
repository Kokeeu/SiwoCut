import { useCallback, useMemo, useState } from 'react';

const BATCH_WINDOW_MS = 500;
const MAX_HISTORY = 80;

export type StateUpdater<T> = T | ((prev: T) => T);

export interface HistoryEntry {
  tag: string | null;
  time: number;
}

interface Snapshot<T> extends HistoryEntry {
  state: T;
}

interface UndoableStore<T> {
  entries: Snapshot<T>[];
  index: number;
  batchKey: string | null;
}

export interface UndoableControls<T> {
  undo: () => void;
  redo: () => void;
  goTo: (index: number) => void;
  reset: (next: StateUpdater<T>) => void;
  exclude: (predicate: (value: T) => boolean) => void;
  history: HistoryEntry[];
  index: number;
  canUndo: boolean;
  canRedo: boolean;
}

function resolve<T>(updater: StateUpdater<T>, current: T): T {
  return typeof updater === 'function' ? (updater as (prev: T) => T)(current) : updater;
}

function initial<T>(state: T): UndoableStore<T> {
  return { entries: [{ state, tag: null, time: 0 }], index: 0, batchKey: null };
}

function seek<T>(store: UndoableStore<T>, index: number): UndoableStore<T> {
  if (index === store.index || !Number.isInteger(index) || !store.entries[index]) return store;
  return { ...store, index, batchKey: null };
}

export default function useUndoableState<T>(
  initialValue: T,
): [T, (updater: StateUpdater<T>, tag: string, batchKey?: string | null) => void, UndoableControls<T>] {
  const [store, setStore] = useState(() => initial(initialValue));

  const set = useCallback((updater: StateUpdater<T>, tag: string, batchKey: string | null = null) => {
    const time = Date.now();
    setStore((previous) => {
      const current = previous.entries[previous.index];
      const state = resolve(updater, current.state);
      if (Object.is(state, current.state)) return previous;
      const merge = batchKey && previous.batchKey === batchKey && time - current.time < BATCH_WINDOW_MS;
      const entries = previous.entries.slice(0, previous.index + (merge ? 0 : 1));
      entries.push({ state, tag, time });
      if (entries.length > MAX_HISTORY + 1) entries.shift();
      return { entries, index: entries.length - 1, batchKey };
    });
  }, []);

  const undo = useCallback(() => setStore((s) => seek(s, s.index - 1)), []);
  const redo = useCallback(() => setStore((s) => seek(s, s.index + 1)), []);
  const goTo = useCallback((index: number) => setStore((s) => seek(s, index)), []);
  const reset = useCallback((next: StateUpdater<T>) => {
    setStore((s) => initial(resolve(next, s.entries[s.index].state)));
  }, []);

  // Un medio retirado del registro nativo no se puede restaurar desde el documento.
  const exclude = useCallback((predicate: (value: T) => boolean) => {
    setStore((s) => {
      let first = s.index;
      let last = s.index;
      while (first > 0 && !predicate(s.entries[first - 1].state)) first--;
      while (last + 1 < s.entries.length && !predicate(s.entries[last + 1].state)) last++;
      if (first === 0 && last === s.entries.length - 1) return s;
      return { entries: s.entries.slice(first, last + 1), index: s.index - first, batchKey: null };
    });
  }, []);

  const history = useMemo(() => store.entries.map(({ tag, time }) => ({ tag, time })), [store.entries]);
  const controls = useMemo(() => ({
    undo, redo, goTo, reset, exclude, history, index: store.index,
    canUndo: store.index > 0, canRedo: store.index < history.length - 1,
  }), [undo, redo, goTo, reset, exclude, history, store.index]);

  return [store.entries[store.index].state, set, controls];
}
