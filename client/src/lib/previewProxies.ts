import type { ProjectMediaFile } from '../hooks/useProjectState.ts';
import type { ProjectClip } from './projectDocument.ts';
import type { PreviewQuality } from './workspaceLayout.ts';

export interface PreviewSource {
  key: string;
  mediaId: string;
  name: string;
}

export function previewSources(files: ProjectMediaFile[], clips: ProjectClip[], quality: PreviewQuality): PreviewSource[] {
  if (quality === 100) return [];
  const used = new Set<string>();
  for (const clip of clips) {
    if (clip.fileId) used.add(clip.fileId);
    if (clip.pip?.enabled && clip.pip.fileId) used.add(clip.pip.fileId);
  }
  const sources = new Map<string, PreviewSource>();
  for (const { id, mediaId, name, url, mediaType, _pending } of files) {
    if (!used.has(id) || !mediaId || !url || _pending || mediaType === 'audio') continue;
    sources.set(mediaId, { key: `${quality}:${mediaId}`, mediaId, name });
  }
  return Array.from(sources.values());
}

export function formatCacheSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KiB', 'MiB', 'GiB'];
  const unit = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** unit).toLocaleString('es', { maximumFractionDigits: 1 })} ${units[unit]}`;
}
