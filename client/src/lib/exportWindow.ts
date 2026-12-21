import type { TauriExportPayload } from './backend/adapter.ts';
import type { AudioTrackClip } from './audioTracks.ts';
import type { ProjectClip } from './projectDocument.ts';
import { clipOutputDuration, getPlaybackTiming, type TransitionSpec } from './transitions.ts';

export function exportWindow(
  clips: ProjectClip[], transitions: TransitionSpec[], audioTrack: AudioTrackClip[],
  delivery: TauriExportPayload['delivery'], fps: number,
) {
  // Las envolventes y los bucles de una pista independiente se calculan en tiempo global.
  if (!delivery || (delivery.kind === 'fragment' && audioTrack.length)) return { clips, transitions, audioTrack, delivery };
  const { starts, transDurs } = getPlaybackTiming(clips, transitions);
  const cover = delivery.kind === 'cover';
  const end = cover ? delivery.start + 1 / fps : delivery.end;
  const first = clips.findIndex((clip, i) => starts[i] + clipOutputDuration(clip) > delivery.start);
  if (first < 0) throw new Error('El intervalo queda fuera del proyecto.');
  let last = first;
  while (last + 1 < clips.length && starts[last + 1] < end) last++;
  const offset = starts[first];
  const relative = delivery.start - offset;
  return {
    clips: clips.slice(first, last + 1),
    transitions: transitions.slice(first, last).map((seam, i) => ({ ...seam, durationSec: transDurs[first + i] })),
    audioTrack: [],
    delivery: {
      ...delivery,
      start: cover ? Math.floor(relative * fps + 1e-8) / fps : relative,
      end: Math.min(end, starts[last] + clipOutputDuration(clips[last])) - offset,
    },
  };
}
