import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type useProjectState from './useProjectState.ts';
import useToast from './useToast.ts';
import { copyAttributes, MAX_VIDEO_CLIPS, type ClipAttribute, type CopiedAttributes, type SelectionSettings } from '../lib/clipSelection.ts';

interface Clipboard {
  name: string;
  attributes: CopiedAttributes;
}

export default function useClipSelection(
  project: ReturnType<typeof useProjectState>,
  pause: () => void,
  disabled: boolean,
  playing: boolean,
  textLocked: boolean,
) {
  const {
    projectInfo, clips, activeClipId, activeClip, fileById,
    selectedTextId, selectedImageId, selectedAudioClipId,
    setSelectedTextId, setSelectedImageId, setSelectedAudioClipId,
    handleDeleteSelection, handleDuplicateSelection, handleMoveSelection, handleSelectionSettings, handlePasteAttributes,
  } = project;
  const toast = useToast();
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [clipboard, setClipboard] = useState<Clipboard | null>(null);
  const [dialog, setDialog] = useState<'delete' | 'paste' | 'settings' | null>(null);
  const anchor = useRef<string | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);
  const finish = useCallback(() => {
    anchor.current = null;
    setSelection(null);
    setDialog(null);
  }, []);

  useEffect(() => {
    finish();
    setClipboard(null);
  }, [projectInfo.projectId, finish]);

  useEffect(() => {
    if (playing || disabled || selectedTextId || selectedImageId || selectedAudioClipId || !clips.length) finish();
  }, [playing, disabled, selectedTextId, selectedImageId, selectedAudioClipId, clips.length, finish]);

  const selected = useMemo(() => selection && !disabled
    ? new Set(clips.filter((clip) => selection.has(clip.id)).map((clip) => clip.id)) : null,
  [selection, clips, disabled]);
  const targets = useMemo(() => selected ?? new Set(activeClipId ? [activeClipId] : []), [selected, activeClipId]);
  const count = targets.size;
  const source = selected ? (count === 1 ? clips.find((clip) => selected.has(clip.id)) : null) : activeClip;
  const allMuted = useMemo(() => count > 0 && clips.every((clip) => !targets.has(clip.id) || clip.audio?.mute),
    [clips, targets, count]);
  const hasTextTarget = useMemo(() => clips.some((clip) => targets.has(clip.id) && clip.texts?.length),
    [clips, targets]);
  const canDuplicate = count > 0 && count + clips.length <= MAX_VIDEO_CLIPS;
  const canDelete = count > 0 && count < clips.length;
  const begin = useCallback(() => {
    if (disabled || !clips.length) return;
    pause();
    setSelectedTextId(null);
    setSelectedImageId(null);
    setSelectedAudioClipId(null);
    anchor.current = activeClipId;
    setSelection(new Set(activeClipId ? [activeClipId] : []));
  }, [disabled, clips.length, pause, activeClipId, setSelectedTextId, setSelectedImageId, setSelectedAudioClipId]);

  const toggle = useCallback((id: string, range: boolean) => {
    if (disabled) return;
    if (!selected) begin();
    const next = new Set(selected ?? (activeClipId && id !== activeClipId ? [activeClipId] : []));
    const start = clips.findIndex((clip) => clip.id === anchor.current);
    const end = clips.findIndex((clip) => clip.id === id);
    if (range && start >= 0 && end >= 0) {
      for (let i = Math.min(start, end); i <= Math.max(start, end); i++) next.add(clips[i].id);
    } else {
      if (next.has(id)) next.delete(id);
      else next.add(id);
      anchor.current = id;
    }
    setSelection(next);
  }, [disabled, selected, begin, activeClipId, clips]);

  const selectAll = useCallback(() => {
    if (disabled) return;
    if (!selected) begin();
    setSelection(new Set(clips.map((clip) => clip.id)));
  }, [clips, disabled, selected, begin]);
  const clear = useCallback(() => {
    setSelection(new Set());
    anchor.current = null;
  }, []);

  const duplicate = useCallback(() => {
    if (disabled || !count) return;
    if (!canDuplicate) {
      toast.info(`El proyecto admite hasta ${MAX_VIDEO_CLIPS} clips.`);
      return;
    }
    const ids = handleDuplicateSelection(targets);
    if (ids.length) {
      anchor.current = ids[0];
      setSelection(new Set(ids));
    }
  }, [disabled, count, canDuplicate, toast, handleDuplicateSelection, targets]);

  const requestDelete = useCallback(() => {
    if (disabled || !count) return;
    if (!canDelete) {
      toast.info('Conserva al menos un clip en la línea de tiempo.');
      return;
    }
    setDialog('delete');
  }, [disabled, count, canDelete, toast]);

  const remove = useCallback(() => {
    if (!disabled && canDelete) handleDeleteSelection(targets);
    finish();
  }, [disabled, canDelete, handleDeleteSelection, targets, finish]);

  const move = useCallback((step: -1 | 1) => {
    if (!disabled && count) handleMoveSelection(targets, step);
  }, [disabled, count, handleMoveSelection, targets]);
  const openSettings = useCallback(() => setDialog('settings'), []);
  const applySettings = useCallback((settings: SelectionSettings) => {
    if (!disabled && count) handleSelectionSettings(targets, settings);
    closeDialog();
  }, [disabled, count, handleSelectionSettings, targets, closeDialog]);
  const mute = useCallback(() => applySettings({ mute: !allMuted }), [applySettings, allMuted]);

  const copy = useCallback(() => {
    if (disabled) return;
    if (!source) {
      toast.info('Selecciona un solo clip para copiar sus atributos.');
      return;
    }
    const file = source.fileId && fileById[source.fileId];
    const name = `Clip ${clips.indexOf(source) + 1}${file ? ' · ' + file.name : ''}`;
    setClipboard({ name, attributes: copyAttributes(source) });
    if (selected) clear();
    toast.success('Atributos copiados. Selecciona los clips de destino.');
  }, [disabled, source, fileById, clips, selected, clear, toast]);

  const requestPaste = useCallback(() => {
    if (disabled || !clipboard) return;
    if (!count) {
      toast.info('Selecciona los clips donde quieres pegar los atributos.');
      return;
    }
    pause();
    setDialog('paste');
  }, [disabled, clipboard, count, pause, toast]);
  const paste = useCallback((fields: ClipAttribute[]) => {
    const keys = fields.filter((key) => key !== 'texts' || (!textLocked && hasTextTarget));
    if (disabled || !clipboard || !count || !keys.length) return;
    handlePasteAttributes(targets, clipboard.attributes, keys);
    toast.success(count === 1 ? 'Atributos pegados en un clip.' : `Atributos pegados en ${count} clips.`);
    closeDialog();
  }, [disabled, clipboard, count, handlePasteAttributes, targets, textLocked, hasTextTarget, toast, closeDialog]);

  const handleShortcut = useCallback((event: KeyboardEvent) => {
    if (disabled || !clips.length || selectedTextId || selectedImageId || selectedAudioClipId) return false;
    const ctrl = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (ctrl && event.altKey && event.code === 'KeyC') copy();
    else if (ctrl && event.altKey && event.code === 'KeyV') {
      if (!clipboard) toast.info('Primero copia los atributos de un clip.');
      else requestPaste();
    } else if (ctrl && key === 'a') selectAll();
    else if (!selected) return false;
    else if (key === 'escape') finish();
    else if (ctrl && key === 'd') duplicate();
    else if (key === 'delete' || key === 'backspace') requestDelete();
    else if (event.altKey && key === 'arrowleft') move(-1);
    else if (event.altKey && key === 'arrowright') move(1);
    else if (!ctrl && key === 'm') mute();
    else if (!ctrl && ['i', 'o', 's'].includes(key)) toast.info('Sal de la selección para recortar o dividir un clip.');
    else return false;
    return true;
  }, [disabled, clips.length, selectedTextId, selectedImageId, selectedAudioClipId, selected, copy, clipboard,
    toast, requestPaste, selectAll, finish, duplicate, requestDelete, move, mute]);

  return {
    selected, count, begin, finish, toggle, selectAll, clear, duplicate, requestDelete, remove, handleShortcut,
    canDelete, canDuplicate, move, mute, allMuted, copy, clipboard, requestPaste, paste,
    dialog, closeDialog, openSettings, applySettings, textLocked, hasTextTarget, total: clips.length, disabled,
    canMoveLeft: Boolean(selected && clips.some((clip, i) => i > 0 && selected.has(clip.id) && !selected.has(clips[i - 1].id))),
    canMoveRight: Boolean(selected && clips.some((clip, i) => i + 1 < clips.length && selected.has(clip.id) && !selected.has(clips[i + 1].id))),
  };
}

export type ClipSelection = ReturnType<typeof useClipSelection>;
