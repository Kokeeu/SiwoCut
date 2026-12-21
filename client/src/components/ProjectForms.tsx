import { useState } from 'react';
import { backend } from '../lib/backend/index.ts';
import ProjectDialog, { ProjectCover } from './ProjectDialog.tsx';
import VideoUploader, { type VideoUploaderProps } from './VideoUploader.tsx';
import YouTubeImporter from './YouTubeImporter.tsx';

interface NewProjectProps {
  name: string;
  onNameChange: (name: string) => void;
  onFilesAdded: VideoUploaderProps['onFilesAdded'];
  onClose: () => void;
}

export function NewProjectDialog({ name, onNameChange, onFilesAdded, onClose }: NewProjectProps) {
  return (
    <ProjectDialog title="Nuevo proyecto" onClose={onClose}>
      <label className="block text-sm font-medium">
        Nombre del proyecto <span className="text-ink-muted font-normal">(opcional)</span>
        <input type="text" value={name} maxLength={120} onChange={(event) => onNameChange(event.target.value)}
          placeholder="Usar el nombre del primer video" className="project-name-field" />
      </label>
      <div className="my-5 flex items-center justify-between gap-2">
        <span className="text-sm text-ink-muted">Formato del lienzo</span>
        <span className="inline-flex items-center gap-2 font-mono text-sm text-signal">
          <span aria-hidden="true" className="w-3 h-5 border border-current rounded-sm" /> Vertical 9:16
        </span>
      </div>
      <VideoUploader onFilesAdded={onFilesAdded} />
      {backend.capabilities.youtubeEnabled && (
        <div className="mt-3"><YouTubeImporter onFilesAdded={onFilesAdded} currentFileCount={0} /></div>
      )}
    </ProjectDialog>
  );
}

interface SaveProjectProps {
  name: string;
  path: string | null;
  cover: string | null;
  duration: number;
  clipCount: number;
  saving: boolean;
  initialSaveAs: boolean;
  onSave: (name: string, saveAs: boolean) => Promise<boolean>;
  onSaveCopy: (name: string) => Promise<boolean>;
  onClose: () => void;
}

export function SaveProjectDialog({ name, path, cover, duration, clipCount, saving, initialSaveAs, onSave, onSaveCopy, onClose }: SaveProjectProps) {
  const [draft, setDraft] = useState(name);
  const [copyName, setCopyName] = useState(() => name.slice(0, 112) + ' (copia)');
  const [destination, setDestination] = useState<'current' | 'file' | 'copy'>(initialSaveAs ? 'file' : 'current');
  const copy = destination === 'copy';
  const saveAs = destination === 'file';
  const value = copy ? copyName : draft;
  const isAndroid = backend.capabilities.platform === 'android';
  const currentPath = isAndroid ? null : path;

  return (
    <ProjectDialog title="Guardar proyecto" busy={saving} onClose={onClose}>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (saving || !value.trim()) return;
        const result = copy ? onSaveCopy(value.trim()) : onSave(value.trim(), saveAs);
        void result.then((saved) => { if (saved) onClose(); });
      }}>
        <div className="flex items-center gap-4 mb-5">
          <div className="w-[36%] max-w-40 aspect-video rounded-lg overflow-hidden shrink-0">
            <ProjectCover src={cover} duration={duration} />
          </div>
          <div className="min-w-0">
            <p className="font-mono text-signal text-xs">[9:16] · {clipCount} {clipCount === 1 ? 'clip' : 'clips'}</p>
            <p className="mt-1.5 text-sm text-ink-muted">Podrás seguir editando desde este punto.</p>
          </div>
        </div>
        <label className="block text-sm font-medium">
          {copy ? 'Nombre de la copia' : 'Nombre del proyecto'}
          <input type="text" required maxLength={120} disabled={saving} className="project-name-field" value={value} onChange={(event) => (copy ? setCopyName : setDraft)(event.target.value)} />
        </label>
        <fieldset disabled={saving} className="mt-5 min-w-0">
          <legend className="text-sm font-medium mb-2">Dónde guardar</legend>
          {([
            { id: 'current', title: currentPath ? 'Actualizar el archivo actual' : 'Biblioteca de SiwoCut', detail: currentPath || 'Disponible en Recientes en este dispositivo.' },
            { id: 'file', title: currentPath ? 'Guardar como otro archivo' : 'Archivo .siwocut', detail: 'Elige la ubicación para guardar el proyecto editable.' },
            { id: 'copy', title: 'Duplicar en la biblioteca', detail: 'Incluye los cambios sin guardar. Seguirás editando el original.' },
          ] as const).map((option) => (
            <label key={option.id} className={`flex items-center gap-3 rounded-lg border p-3 mb-2 cursor-pointer transition-colors ${destination === option.id ? 'bg-accent/10 border-signal' : 'bg-editor-surface border-editor-border hover:border-glass-border-strong'}`}>
              <input type="radio" name="save-destination" checked={destination === option.id} onChange={() => setDestination(option.id)} className="accent-signal w-5 h-5 shrink-0 focus-ring" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{option.title}</span>
                <span className="block text-xs text-ink-muted mt-1 break-words">{option.detail}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="text-xs leading-relaxed text-ink-muted mt-3">El proyecto usa los videos originales. Consérvalos en su ubicación para volver a editar.</p>
        <div className="flex gap-3 mt-6">
          <button type="button" disabled={saving} onClick={onClose} className="project-action border border-editor-border hover:bg-editor-hover">Cancelar</button>
          <button type="submit" disabled={saving || !value.trim()} className="project-action flex-1 primary-action disabled:opacity-40">
            {saving ? 'Guardando…' : copy ? 'Crear copia' : saveAs ? 'Elegir ubicación' : 'Guardar proyecto'}
          </button>
        </div>
      </form>
    </ProjectDialog>
  );
}
