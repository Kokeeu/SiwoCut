import { DEFAULT_AUDIO, DEFAULT_TRANSFORM, DEFAULT_TRANSITION } from './projectDefaults.ts';
import type { ProjectClip, ProjectDocument, ProjectText } from './projectDocument.ts';
import { normalizeCrop } from './crop.ts';
import { normalizeClipColor } from './colorAdjustments.ts';
import { SPEED_OPTIONS, type SpeedValue } from './speed.ts';

export const MAX_VIDEO_CLIPS = 120;

const TEXT_STYLE_KEYS = [
  'x', 'y', 'size', 'font', 'fontWeight', 'color', 'align', 'animation', 'outAnimation',
  'bgEnabled', 'bgColor', 'bgPadding', 'bgPaddingX', 'bgPaddingY', 'bgRadius', 'bgOpacity',
  'bgBorderWidth', 'bgBorderColor', 'bgAccentBar', 'bgAccentColor',
  'badgeStyle', 'badgeSubtitlePosition',
  'strokeEnabled', 'strokeColor', 'strokeWidth',
  'shadowEnabled', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY',
  'gradientEnabled', 'gradientColor',
  'rotation', 'uppercase', 'letterSpacing', 'lineHeight', 'maxWidth', 'autoFit',
  'karaokeColor', 'karaokeBgEnabled', 'karaokeBgColor',
] as const;

export const ATTRIBUTE_NAMES = {
  transform: 'Encuadre y escala',
  motion: 'Fotogramas clave de movimiento',
  crop: 'Recorte de bordes',
  color: 'Color y viñeta',
  audio: 'Volumen, silencio, fundidos y normalización',
  speed: 'Velocidad',
  texts: 'Diseño y animación de textos por orden de capa',
} as const;
export type ClipAttribute = keyof typeof ATTRIBUTE_NAMES;

export interface SelectionSettings {
  speed?: SpeedValue;
  volume?: number;
  mute?: boolean;
  normalize?: boolean;
}

export function applySelectionSettings(clip: ProjectClip, settings: SelectionSettings): ProjectClip {
  const { speed, volume, mute, normalize } = settings;
  const audio = { ...DEFAULT_AUDIO, ...clip.audio };
  if (typeof volume === 'number' && Number.isFinite(volume)) audio.volume = Math.max(0, Math.min(2, volume));
  if (typeof mute === 'boolean') audio.mute = mute;
  if (typeof normalize === 'boolean') audio.normalize = normalize;
  const audioChanged = audio.volume !== (clip.audio?.volume ?? 1) || audio.mute !== Boolean(clip.audio?.mute)
    || Boolean(audio.normalize) !== Boolean(clip.audio?.normalize);
  const speedChanged = speed !== undefined && SPEED_OPTIONS.includes(speed) && speed !== (clip.speed ?? 1);
  if (!audioChanged && !speedChanged) return clip;
  return { ...clip, ...(audioChanged ? { audio } : {}), ...(speedChanged ? { speed } : {}) };
}

export function textStyle(source: ProjectText) {
  return Object.fromEntries(TEXT_STYLE_KEYS.filter((key) => source[key] !== undefined).map((key) => {
    const value = source[key];
    return [key, value && typeof value === 'object' ? { ...value } : value];
  }));
}

export function copyAttributes(clip: ProjectClip) {
  return {
    transform: { ...(clip.transform ?? DEFAULT_TRANSFORM) },
    motion: clip.motion?.map((point) => ({ ...point })),
    crop: normalizeCrop(clip.crop),
    color: normalizeClipColor(clip.color),
    audio: { ...DEFAULT_AUDIO, ...clip.audio },
    speed: SPEED_OPTIONS.find((rate) => rate === clip.speed) ?? 1,
    texts: (clip.texts ?? []).map(textStyle),
  };
}

export type CopiedAttributes = ReturnType<typeof copyAttributes>;

export function pasteAttributes(clip: ProjectClip, source: CopiedAttributes, keys: ClipAttribute[]): ProjectClip {
  const next = { ...clip };
  if (keys.includes('transform')) next.transform = { ...source.transform };
  if (keys.includes('motion')) next.motion = source.motion?.map((point) => ({ ...point }));
  if (keys.includes('crop')) next.crop = normalizeCrop(source.crop);
  if (keys.includes('color')) next.color = { ...source.color };
  if (keys.includes('audio')) next.audio = { ...source.audio };
  if (keys.includes('speed')) next.speed = source.speed;
  if (keys.includes('texts') && clip.texts) {
    next.texts = clip.texts.map((text, index) => {
      const style = source.texts[index];
      if (!style) return text;
      const updated = { ...text };
      for (const key of TEXT_STYLE_KEYS) delete updated[key];
      return { ...updated, ...style };
    });
  }
  return next;
}

export function moveSelection(clips: ProjectClip[], selected: ReadonlySet<string>, step: -1 | 1): ProjectClip[] {
  const moved = clips.slice();
  for (let i = step < 0 ? 1 : clips.length - 2; i >= 0 && i < clips.length; i -= step) {
    const neighbor = moved[i + step];
    if (neighbor && selected.has(moved[i].id) && !selected.has(neighbor.id)) {
      [moved[i], moved[i + step]] = [neighbor, moved[i]];
    }
  }
  return moved.every((clip, index) => clip === clips[index]) ? clips : moved;
}

export function sequenceClips(document: ProjectDocument, clips: ProjectClip[], copiedFrom = new Map<string, string>()): ProjectDocument {
  const oldIndex = new Map(document.clips.map((clip, index) => [clip.id, index]));
  const transitions = clips.slice(1).map((right, index) => {
    const left = clips[index];
    const sourceLeft = copiedFrom.get(left.id);
    const sourceRight = copiedFrom.get(right.id);
    const before = oldIndex.get(sourceLeft ?? left.id);
    const after = oldIndex.get(sourceRight ?? right.id);
    if (Boolean(sourceLeft) === Boolean(sourceRight) && before !== undefined && after === before + 1) {
      return { ...(document.transitions[before] ?? DEFAULT_TRANSITION) };
    }
    return { ...DEFAULT_TRANSITION };
  });
  return { ...document, clips, transitions };
}
