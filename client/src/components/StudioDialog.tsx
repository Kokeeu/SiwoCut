import { useCallback, useEffect, useRef, useState } from 'react';
import type useProjectState from '../hooks/useProjectState.ts';
import { backend } from '../lib/backend/index.ts';
import type { AudioEffect, MediaEdit, MediaFileMeta } from '../lib/backend/adapter.ts';
import { getPlaybackClock } from '../lib/playbackClock.ts';
import { getClipStarts, globalTimeFromClipOffset } from '../lib/transitions.ts';
import type { TimelinePrefs } from '../lib/timelineTools.ts';
import { MAX_AUDIO_TRACK_CLIPS } from '../lib/audioTracks.ts';
import { MAX_VIDEO_CLIPS } from '../lib/clipSelection.ts';
import { MAX_MEDIA_FILES } from '../lib/mediaImport.ts';
import { audibleParts } from '../lib/clipEdits.ts';
import { startVoice, type FinishVoice } from '../lib/voice.ts';
import ProjectDialog from './ProjectDialog.tsx';
import MotionEditor from './MotionEditor.tsx';

type Project = ReturnType<typeof useProjectState>;
interface Props { project: Project; prefs: TimelinePrefs; onClose: () => void }

const tabs = { motion: 'Movimiento', video: 'Video', audio: 'Audio' };
const effects = { clean: 'Original', presence: 'Claridad de voz', bass: 'Graves', radio: 'Radio', echo: 'Eco', robot: 'Robot' };
const input = 'w-full min-h-11 mt-1 rounded-lg border border-editor-border bg-editor-surface px-3 focus-ring';
const button = 'project-action w-full bg-editor-hover disabled:opacity-40';
const primary = 'project-action w-full primary-action disabled:opacity-40';
const note = 'text-xs text-ink-muted leading-relaxed';

export default function StudioDialog({ project, prefs, onClose }: Props) {
  const { activeClip: clip, activeFile: file, audioTrack, clips, transitions, fileById, selectedAudioClipId } = project;
  const [tab, setTab] = useState<keyof typeof tabs>('motion');
  const [freeze, setFreeze] = useState('2');
  const [threshold, setThreshold] = useState(-35);
  const [minimum, setMinimum] = useState(0.5);
  const [peaks, setPeaks] = useState<number[]>();
  const [effect, setEffect] = useState<AudioEffect>('clean');
  const [sourceId, setSourceId] = useState(selectedAudioClipId || '');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorder = useRef<FinishVoice | null>(null);
  const task = useRef<AbortController | null>(null);
  const busy = progress !== null;
  const videoLocked = prefs.locked.includes('video');
  const audioLocked = prefs.locked.includes('audio');
  const clock = getPlaybackClock();
  const start = clip?.sourceStart ?? 0;
  const end = clip?.sourceEnd ?? start;
  const offset = clip && clock.clipId === clip.id ? Math.min(clock.offset, Math.max(0, end - start - 0.01)) : 0;
  const head = clip ? globalTimeFromClipOffset(clips, transitions, clip.id, offset) : 0;
  const audio = audioTrack.find((item) => item.id === sourceId);
  const source = audio ? fileById[audio.fileId] : file;
  const audioFull = audioTrack.length >= MAX_AUDIO_TRACK_CLIPS;
  const poolFull = project.files.length >= MAX_MEDIA_FILES + MAX_AUDIO_TRACK_CLIPS;
  const videosFull = poolFull || project.files.filter((f) => f.mediaType !== 'audio').length >= MAX_MEDIA_FILES;
  const clear = useCallback(() => {
    task.current?.abort();
    task.current = null;
    const finish = recorder.current;
    recorder.current = null;
    if (finish) void finish(false).catch(() => {});
  }, []);
  useEffect(() => clear, [clear]);

  const run = useCallback(async (work: (signal: AbortSignal) => Promise<void>) => {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    setProgress(0);
    setError('');
    try {
      await work(controller.signal);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'No se pudo completar la edición.');
    } finally {
      if (task.current === controller) {
        task.current = null;
        setProgress(null);
      }
    }
  }, []);

  const accept = useCallback((media: MediaFileMeta, signal: AbortSignal, kind: Parameters<Project['applyGenerated']>[1], position: number, replaceId?: string) => {
    if (signal.aborted) {
      if (media.mediaId) void backend.media.releaseNativeMedia(media.mediaId);
      return;
    }
    project.applyGenerated(media, kind, position, replaceId);
    onClose();
  }, [project.applyGenerated, onClose]);

  const stop = useCallback((save: boolean) => {
    const finish = recorder.current;
    if (!finish) return;
    recorder.current = null;
    setRecording(false);
    void run(async (signal) => {
      const media = await finish(save);
      if (save && media) accept(media, signal, 'voice', head);
    });
  }, [run, accept, head]);

  const stopRef = useRef(stop);
  stopRef.current = stop;
  useEffect(() => {
    if (!recording) return;
    const begun = Date.now();
    const timer = window.setInterval(() => {
      const seconds = (Date.now() - begun) / 1000;
      setElapsed(Math.floor(seconds));
      if (seconds >= 60) stopRef.current(true);
    }, 250);
    return () => window.clearInterval(timer);
  }, [recording]);

  if (!clip) return null;
  const labels = [project.clips.indexOf(clip) + 1, file?.name].join(' · ');
  const edit = (editSpec: MediaEdit) => run(async (signal) => {
    const sound = editSpec.kind === 'audio';
    const id = sound ? source?.mediaId : file?.mediaId;
    if (!id) throw new Error('Vuelve a vincular el archivo.');
    const media = await backend.media.createEdit(id, editSpec, signal, setProgress);
    const clipStart = getClipStarts(clips, transitions)[clips.indexOf(clip)];
    if (sound) accept(media, signal, audio ? 'effect' : 'extract', audio?.timelineStart ?? clipStart, audio?.id);
    else accept(media, signal, editSpec.kind, offset);
  });
  const duration = end - start;
  const tooMany = clips.length + Number(offset >= 0.05) + Number(duration - offset >= 0.05) > MAX_VIDEO_CLIPS;
  let parts: ReturnType<typeof audibleParts> = [];
  let analysis = '';
  if (peaks && file) {
    try {
      parts = audibleParts(peaks, file.duration, clip, threshold, minimum);
      const saved = (duration - parts.reduce((n, p) => n + p.end - p.start, 0)) / (clip.speed || 1);
      analysis = saved > 0.01 ? `Se quitarán ${saved.toFixed(2)} s. Quedarán ${parts.length} tramos.` : 'No se detectaron silencios con estos valores.';
      if (saved <= 0.01) parts = [];
      if (clips.length + parts.length - 1 > MAX_VIDEO_CLIPS) {
        analysis = 'El resultado supera los 120 clips. Aumenta la pausa mínima.';
        parts = [];
      }
    } catch (err) { analysis = err instanceof Error ? err.message : 'No se pudo analizar.'; }
  }
  const noSound = file?.hasAudio === false || !file?.mediaId;
  return (
    <ProjectDialog title="Estudio" onClose={onClose} busy={busy || recording}>
      <p className="truncate text-xs text-ink-muted">Clip {labels} · {head.toFixed(2)} s</p>
      <div className="grid grid-cols-3 gap-1 my-4 bg-editor-surface p-1 rounded-lg">
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map((key) => (
          <button key={key} type="button" aria-pressed={key === tab} disabled={busy || recording}
            className="min-h-10 text-xs font-medium rounded-md focus-ring aria-pressed:bg-accent/15 aria-pressed:text-signal"
            onClick={() => { setTab(key); setError(''); }}>{tabs[key]}</button>
        ))}
      </div>
      {busy ? <div role="status" className="space-y-4 py-4">
        <p className="text-sm">Procesando en el dispositivo… {progress ? progress + '%' : ''}</p>
        <progress className="w-full accent-accent" max={100} value={progress || undefined} />
        <button type="button" className={button} onClick={() => { clear(); onClose(); }}>Cancelar</button>
      </div> : videoLocked && tab !== 'audio' ? <p className={note}>Desbloquea la pista de video en Pistas y ritmo.</p>
      : tab === 'motion' ? <MotionEditor clip={clip} url={file?.url} offset={offset} onApply={(points) => { project.handleMotion(points); onClose(); }} />
      : tab === 'video' ? <div className="space-y-4 text-sm">
        <p className={note}>Se crea un MP4 local a 30 fps en Medios. Conserva el archivo original. La reversa invierte la imagen y el sonido del video base, manteniendo las capas en su orden.</p>
        <label className="block">Congelar en el cabezal durante (s)
          <input type="number" value={freeze} min="0.1" max="30" step="0.1" className={input} onChange={(e) => setFreeze(e.target.value)} />
        </label>
        <button type="button" className={primary} disabled={!file?.mediaId || tooMany || videosFull || !(Number(freeze) >= 0.1 && Number(freeze) <= 30)}
          onClick={() => void edit({ kind: 'freeze', at: start + offset, seconds: Number(freeze) })}>Insertar fotograma congelado</button>
        <button type="button" className={button} disabled={duration > 60 || !file?.mediaId || videosFull}
          onClick={() => void edit({ kind: 'reverse', start, end })}>Invertir clip</button>
        {duration > 60 && <p className={note}>Para invertir, recorta la fuente a 60 segundos o menos.</p>}
        {(tooMany || videosFull) && <p className={note}>No hay espacio para añadir más clips o videos.</p>}
        <div className="border-t border-editor-border pt-4 space-y-3">
          <h3 className="font-semibold">Quitar silencios del video</h3>
          <p className={note}>Analiza el sonido de la fuente. Al quitar pausas, las pistas independientes conservan sus posiciones globales.</p>
          <div className="grid grid-cols-2 gap-3">
            <label>Umbral<select className={input} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))}>
              {[-50,-45,-40,-35,-30,-25,-20].map((n) => <option key={n} value={n}>{n} dB</option>)}
            </select></label>
            <label>Pausa mínima<select className={input} value={minimum} onChange={(e) => setMinimum(Number(e.target.value))}>
              {[0.25,0.5,0.75,1,1.5,2].map((n) => <option key={n} value={n}>{n} s</option>)}
            </select></label>
          </div>
          {!peaks ? <button type="button" className={button} disabled={noSound} onClick={() => void run(async (signal) => {
            if (!file?.mediaId) return;
            const result = await backend.media.extractNativeWaveform(file.mediaId, Math.min(60000, Math.ceil(file.duration * 40)));
            if (!result?.length) throw new Error('No fue posible analizar el audio.');
            if (!signal.aborted) setPeaks(result);
          })}>Detectar silencios</button> : <>
            <p role="status" className={note}>{analysis}</p>
            <button type="button" className={button} disabled={!parts.length} onClick={() => { project.removeSilences(parts); onClose(); }}>Quitar pausas</button>
          </>}
        </div>
      </div> : audioLocked ? <p className={note}>Desbloquea la pista de audio en Pistas y ritmo.</p> :
      <div className="space-y-4 text-sm">
        {recording ? <>
          <p className="font-mono text-flare-soft" role="status">● Grabando · {elapsed} / 60 s</p>
          <button type="button" className={primary} onClick={() => stop(true)}>Detener e insertar</button>
          <button type="button" className={button} onClick={() => stop(false)}>Descartar</button>
        </> : <>
          <label className="block">Origen del audio
            <select value={sourceId} className={input} onChange={(e) => setSourceId(e.target.value)}>
              <option value="">Video del clip activo</option>
              {audioTrack.map((item, index) => <option key={item.id} value={item.id}>Audio {index + 1} · {fileById[item.fileId]?.name}</option>)}
            </select>
          </label>
          <label className="block">Efecto
            <select value={effect} className={input} onChange={(e) => setEffect(e.target.value as AudioEffect)}>
              {Object.entries(effects).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <p className={note}>{audio ? 'Se reemplaza el tramo por la copia procesada. El archivo original queda en Medios.' :
            'Se extrae el tramo a la velocidad del clip. El audio de ese video queda silenciado para que no suene dos veces.'}</p>
          <button type="button" className={primary} disabled={poolFull || !source?.mediaId || source.hasAudio === false || (!audio && (audioFull || videoLocked)) || (audio && effect === 'clean')}
            onClick={() => void edit({ kind: 'audio', start: audio?.sourceStart ?? start, end: audio?.sourceEnd ?? end, speed: audio ? 1 : clip.speed || 1, effect })}>
            {audio ? 'Aplicar efecto' : 'Extraer a la pista de audio'}
          </button>
          {!audio && (noSound || videoLocked) && <p className={note}>La extracción requiere un video vinculado con sonido y su pista desbloqueada.</p>}
          <hr className="border-editor-border" />
          <p className={note}>La narración se coloca en el cabezal actual. El micrófono se solicita al pulsar Grabar y se detiene a los 60 segundos.</p>
          <button type="button" className={button} disabled={audioFull || poolFull} onClick={() => void run(async (signal) => {
            const finish = await startVoice();
            if (signal.aborted) { await finish(false); return; }
            recorder.current = finish;
            setElapsed(0);
            setRecording(true);
          })}>Grabar voz</button>
          {(audioFull || poolFull) && <p className={note}>El proyecto alcanzó el límite de medios o de clips de audio.</p>}
        </>}
      </div>}
      {error && <p role="alert" className="text-sm text-flare-soft mt-4">{error}</p>}
    </ProjectDialog>
  );
}
