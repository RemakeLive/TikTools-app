import { parseSettings } from './settings.ts';

const maxBytes = 64 * 1024;

/** Only the active editor's private port may supply a draft. Derive all download
 * metadata from the validated document, never from a caller-supplied URL or name. */
export function stageExport(request: unknown) {
  if (!request || typeof request !== 'object' || Object.keys(request).length !== 3
    || !('method' in request) || request.method !== 'export'
    || !('id' in request) || typeof request.id !== 'number' || !Number.isSafeInteger(request.id) || request.id < 1
    || !('scene' in request) || typeof request.scene !== 'string' || request.scene.length > maxBytes
    || new TextEncoder().encode(request.scene).length > maxBytes) return;
  try {
    const scene = parseSettings(JSON.parse(request.scene));
    if (scene) return { filename: scene.document + '.json', json: JSON.stringify(scene) };
  } catch { /* An invalid draft never becomes a download. */ }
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
