import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { backend, type PreviewProxy } from '../lib/backend/index.ts';
import { previewSources } from '../lib/previewProxies.ts';
import type { ProjectClip } from '../lib/projectDocument.ts';
import type { PreviewQuality } from '../lib/workspaceLayout.ts';
import type { ProjectMediaFile } from './useProjectState.ts';

type Result = { proxy: PreviewProxy } | { error: string };
const release = (proxy: PreviewProxy) => {
  void backend.media.releaseNativeMedia(proxy.previewId).catch(() => {});
};

export default function usePreviewProxies(
  files: ProjectMediaFile[],
  clips: ProjectClip[],
  quality: PreviewQuality,
  isPlaying: boolean,
  exporting: boolean,
) {
  const sources = useMemo(() => previewSources(files, clips, quality), [files, clips, quality]);
  const [results, setResults] = useState<Map<string, Result>>(() => new Map());
  const [stopped, setStopped] = useState(false);
  const [percent, setPercent] = useState(0);
  const held = useRef(new Map<string, PreviewProxy>());
  const next = useMemo(() => stopped || exporting ? undefined : sources.find(({ key }) => !results.has(key)),
    [stopped, exporting, sources, results]);
  const key = next?.key;
  const mediaId = next?.mediaId;

  useEffect(() => {
    const proxies = held.current;
    return () => {
      proxies.forEach(release);
      proxies.clear();
    };
  }, []);

  useEffect(() => {
    const keys = new Set(sources.map((source) => source.key));
    for (const [id, proxy] of held.current) {
      if (!keys.has(id)) {
        release(proxy);
        held.current.delete(id);
      }
    }
    setResults((previous) => {
      if (previous.size === 0 || Array.from(previous.keys()).every((id) => keys.has(id))) return previous;
      return new Map(Array.from(previous).filter(([id]) => keys.has(id)));
    });
  }, [sources]);

  useEffect(() => {
    setStopped(false);
  }, [quality]);

  useEffect(() => {
    if (quality === 100 || !key || !mediaId) return;
    const controller = new AbortController();
    const { signal } = controller;
    setPercent(0);
    void backend.media.preparePreviewProxy(mediaId, quality, signal, (value) => {
      if (!signal.aborted) setPercent(value);
    }).then((proxy) => {
      if (signal.aborted) {
        release(proxy);
        return;
      }
      held.current.set(key, proxy);
      setResults((previous) => new Map(previous).set(key, { proxy }));
    }).catch((error: unknown) => {
      if (signal.aborted) return;
      const message = error instanceof Error ? error.message : 'No se pudo crear la copia.';
      setResults((previous) => new Map(previous).set(key, { error: message }));
    });
    return () => controller.abort();
  }, [key, mediaId, quality]);

  // Sustituir el src durante la reproducción reinicia el decodificador y corta el audio.
  const [applied, setApplied] = useState(results);
  useLayoutEffect(() => {
    if (!isPlaying) setApplied(results);
  }, [isPlaying, results]);

  const previewFiles = useMemo(() => {
    if (quality === 100 || applied.size === 0) return files;
    return files.map((file) => {
      if (!file.mediaId || !file.url) return file;
      const id = `${quality}:${file.mediaId}`;
      const result = applied.get(id);
      if (!result || !('proxy' in result) || results.get(id) !== result) return file;
      return { ...file, url: result.proxy.url };
    });
  }, [files, quality, applied, results]);

  const onPlaybackError = useCallback((url: string) => {
    for (const [id, proxy] of held.current) {
      if (proxy.url !== url) continue;
      held.current.delete(id);
      release(proxy);
      setResults((previous) => new Map(previous).set(id, {
        error: 'La copia no se puede reproducir. Borra las copias para volver a generarlas.',
      }));
      break;
    }
  }, []);

  const stop = useCallback(() => setStopped(true), []);
  const resume = useCallback(() => {
    setResults((previous) => new Map(Array.from(previous).filter(([, result]) => 'proxy' in result)));
    setStopped(false);
  }, []);

  const status = useMemo(() => {
    let ready = 0;
    const errors: string[] = [];
    for (const source of sources) {
      const result = results.get(source.key);
      if (result && 'proxy' in result) ready++;
      if (result && 'error' in result) errors.push(`${source.name} · ${result.error}`);
    }
    return {
      total: sources.length, ready, errors, stopped, percent, preparing: next && (next.name || 'Video'),
      pendingSwitch: isPlaying && applied !== results && ready > 0,
    };
  }, [sources, results, stopped, percent, next, isPlaying, applied]);

  return { previewFiles, status, onPlaybackError, stop, resume };
}

export type ProxyStatus = ReturnType<typeof usePreviewProxies>['status'];
