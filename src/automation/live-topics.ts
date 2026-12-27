import { EVENT_CATALOG } from './contracts/events.ts';
import type { AutomationEvent } from './types.ts';

export const TIKTOK_PROVIDER_ID = 'org.remakelive.tiktok';

const topics = new Map<string, typeof EVENT_CATALOG[number]>();
for (const entry of EVENT_CATALOG) {
  if (!entry.v1 || !entry.legacyId) continue;
  topics.set(entry.id, entry);
  topics.set(entry.legacyId, entry);
}

export function liveTopic(trigger: string) {
  return topics.get(trigger);
}

/** Historical LIVE inputs predate provider stamps. Never overwrite a conflicting stamp. */
export function canonicalPreviewInput(input: AutomationEvent): AutomationEvent | undefined {
  const topic = liveTopic(input.type);
  if (!topic || topic.id === input.type) return input;
  if (input.platform != null && input.platform !== TIKTOK_PROVIDER_ID) return;
  return { ...input, type: topic.id, platform: TIKTOK_PROVIDER_ID };
}
