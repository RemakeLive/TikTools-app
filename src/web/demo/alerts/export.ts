import { parseSettings } from './settings.ts';

const maxBytes = 64 * 1024;

/** Only the active editor's private port may supply a draft. Derive all download
 * metadata from the validated document, never from a caller-supplied URL or name. */
export function stageExport(input: unknown) {
  const scene = parseSettings(input);
  if (!scene) return;
  const json = JSON.stringify(scene);
  if (new TextEncoder().encode(json).length > maxBytes) return;
  return { filename: scene.document + '.json', json };
}

export function downloadStage(request: unknown) {
  if (!navigator.userActivation?.isActive) return false;
  const file = stageExport(request);
  if (!file) return false;
  const link = document.createElement('a');
  link.download = file.filename;
  link.href = URL.createObjectURL(new Blob([file.json], { type: 'application/json' }));
  try { link.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(link.href), 1000); }
  return true;
}
