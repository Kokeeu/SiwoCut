import { backend } from './backend/index.ts';
import type { MediaFileMeta } from './backend/adapter.ts';

export type FinishVoice = (save: boolean) => Promise<MediaFileMeta | null>;

export async function startVoice(): Promise<FinishVoice> {
  if (backend.capabilities.platform === 'android') {
    await backend.media.voiceRecording('start');
    return (save) => backend.media.voiceRecording(save ? 'save' : 'discard');
  }
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('La grabadora no está disponible en esta vista. Puedes importar audio desde Medios.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const release = () => stream.getTracks().forEach((track) => track.stop());
  try {
    const recorder = new MediaRecorder(stream);
    const pieces: Blob[] = [];
    recorder.ondataavailable = (event) => { if (event.data.size) pieces.push(event.data); };
    const finished = new Promise<void>((resolve) => { recorder.onstop = () => { release(); resolve(); }; });
    recorder.onerror = release;
    recorder.start();
    return async (save) => {
      if (recorder.state !== 'inactive') recorder.stop();
      release();
      await finished;
      if (!save) return null;
      const buffer = await new Blob(pieces, { type: recorder.mimeType }).arrayBuffer();
      const decoder = new OfflineAudioContext(1, 1, 24000);
      const decoded = await decoder.decodeAudioData(buffer);
      const mono = decoded.getChannelData(0).subarray(0, 60 * 24000);
      const pcm = new DataView(new ArrayBuffer(mono.length * 2));
      for (let i = 0; i < mono.length; i++) pcm.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, mono[i])) * 32767), true);
      return backend.media.voiceRecording('save', new Uint8Array(pcm.buffer));
    };
  } catch (error) {
    release();
    throw error;
  }
}
