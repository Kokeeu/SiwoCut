import type { ProjectAction } from './projectDocument.ts';

const labels: Record<string, string> = {
  motion: 'Animar video', freeze: 'Congelar fotograma', reverse: 'Invertir video',
  extract: 'Separar audio', voice: 'Grabar narración', effect: 'Aplicar efecto de audio',
  silence: 'Quitar silencios',
  'add-first-clip': 'Añadir primer clip', 'add-clip': 'Añadir clip', 'delete-clip': 'Eliminar clip',
  'duplicate-clip': 'Duplicar clip', reorder: 'Reordenar clips', split: 'Dividir clip',
  'delete-selection': 'Eliminar selección', 'duplicate-selection': 'Duplicar selección',
  'move-selection': 'Mover selección', 'mute-selection': 'Silenciar selección',
  'settings-selection': 'Cambiar ajustes de la selección',
  'unmute-selection': 'Activar sonido de la selección', 'paste-attributes': 'Pegar atributos',
  trim: 'Ajustar corte', transform: 'Cambiar encuadre', crop: 'Recortar bordes',
  'crop-batch': 'Recortar varios clips', speed: 'Cambiar velocidad', audio: 'Ajustar audio',
  'audio-normalize-all': 'Igualar volumen', color: 'Ajustar color', 'color-all': 'Aplicar color a todos',
  'audio-clip-add': 'Añadir audio', 'audio-clip-update': 'Editar pista de audio',
  'audio-clip-trim': 'Recortar audio', 'audio-clip-move': 'Mover audio', 'audio-clip-delete': 'Eliminar audio',
  'add-image': 'Añadir imagen', 'update-image': 'Editar imagen', 'delete-image': 'Eliminar imagen',
  'duplicate-image': 'Duplicar imagen', 'reorder-images': 'Reordenar imágenes',
  'copy-image-all': 'Copiar imagen a todos', pip: 'Editar video superpuesto',
  'collaborative-rating': 'Editar puntuación', 'add-text': 'Añadir texto',
  'duplicate-text': 'Duplicar texto', 'reorder-text-layer': 'Reordenar textos',
  'apply-text-style': 'Aplicar estilo de texto', 'copy-text-all': 'Copiar texto a todos',
  'sync-text-content': 'Sincronizar textos', 'batch-text-update': 'Editar varios textos',
  'autofill-texts': 'Completar textos', 'auto-stack-texts': 'Distribuir textos',
  'rank-order': 'Cambiar orden de puestos', 'clip-phase': 'Cambiar fase de plantilla',
  'apply-template-clip': 'Aplicar plantilla al clip', 'text-update': 'Editar texto',
  'add-texts-batch': 'Añadir varios textos', 'delete-text': 'Eliminar texto',
  transition: 'Ajustar transición', 'transitions-all': 'Aplicar transición a todos',
  'apply-template': 'Aplicar plantilla', 'apply-theme': 'Aplicar tema', ranking: 'Editar datos del Top',
  'top-title': 'Editar título del Top', 'top-default-artist': 'Cambiar artista predeterminado',
  'prepare-top': 'Preparar clips del Top', meta: 'Editar lienzo',
  'canvas-background': 'Editar fondo', 'canvas-blur': 'Ajustar desenfoque',
  'canvas-scrimTop': 'Ajustar sombra superior', 'canvas-scrimBottom': 'Ajustar sombra inferior',
  'canvas-frameBorder': 'Cambiar marco', 'canvas-frameBorderColor': 'Cambiar color del marco',
  'canvas-progressBar': 'Cambiar barra de progreso', 'canvas-progressBarColor': 'Cambiar color de la barra',
};

export function historyLabel(tag: string | null): string {
  if (!tag) return 'Estado inicial';
  return labels[tag] ?? (tag.startsWith('top-') ? labels.ranking : labels.meta);
}

const continuous = new Set(['trim', 'transform', 'crop', 'audio', 'color', 'pip', 'transition',
  'text-update', 'update-image', 'audio-clip-update', 'audio-clip-trim', 'audio-clip-move', 'collaborative-rating']);

export function historyBatchKey(tag: string, action: ProjectAction | null): string | null {
  if (tag.startsWith('top-') || tag.startsWith('canvas-')) return tag;
  if (!continuous.has(tag) || !action) return null;
  const fields = action.patch && typeof action.patch === 'object' ? Object.keys(action.patch).sort().join(',') : '';
  return [tag, action.clipId, action.textId, action.imageId, action.index, fields].join(':');
}
