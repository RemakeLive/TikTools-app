import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { kinds, parseSettings, restoreStageDocument, type AlertSettings } from '@tiktools/stage-alerts';
import { readCaption } from './caption-document.ts';
import { captionProject } from './stage-target.ts';

// A desktop export contains settings directly. Only the plugin's validated
// fields are portable. Referenced artwork requires the local asset store.
export function desktopStageSettings(input: unknown) {
  if (!isPlainRecord(input) || input.version !== 2 || typeof input.document !== 'string'
    || captionProject.test(input.document)) return;
  const settings = parseSettings(input);
  if (settings && kinds.every(kind => !settings[kind].image)) return settings;
}

// The document family selects the codec, never the plugin or transport.
export function readStageSettings(document: unknown, id: string): AlertSettings | undefined {
  if (captionProject.test(id)) return readCaption(document, id);
  try {
    return restoreStageDocument(document, id);
  } catch {
    return;
  }
}
