import { manifests, type Manifest } from '@tiktools/browser-inference/models';
import type { Speech, Verdict } from '@tiktools/browser-inference';
import type { CloudRecord } from './api/backend-client.ts';

export type Engine = keyof typeof manifests;
export const providers = Object.values(manifests);
export const selectionId = (plugin: Manifest) => 'web-plugin-' + plugin.id;
export const providerFor = (action: string) => providers.find(plugin => plugin.webAction === action);
export const engineFor = (plugin: Manifest): Engine => plugin.id === manifests.speech.id ? 'speech' : 'moderation';

export interface Extensions {
  enabled(pluginId: string): boolean;
  play?(text: string, lang: string, signal: AbortSignal): Promise<void> | undefined;
  classify?(text: string): Promise<Verdict> | undefined;
}

export function canRun(action: string, extensions?: Extensions): boolean {
  const plugin = providerFor(action);
  return !plugin || !!extensions?.enabled(plugin.id);
}

// A preference selects a bundled adapter. It never grants a URL or code execution.
export function selection(plugin: Manifest, record: CloudRecord): boolean {
  const row = record.document;
  if (record.id !== selectionId(plugin) || row.schema !== 'plugin-selection/v1' ||
    row.plugin_id !== plugin.id || typeof row.enabled !== 'boolean' || typeof row.version !== 'string') {
    throw new Error('Invalid plugin preference');
  }
  return row.enabled && row.version === plugin.version;
}

export type WorkerRequest = { cancel: true } | { engine: Engine; files?: File[] } | { text: string; lang: string };
export type WorkerResult = { synthesis: number } | { progress: number } | 'ready' | 'skipped' | 'error' | Speech | Verdict;
