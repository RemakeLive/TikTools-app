import { V1_LIVE_INPUTS } from './contracts/migrations/v1/catalog.generated.ts';
import type { AutomationEvent } from './types.ts';

export const TIKTOK_PROVIDER_ID = 'org.remakelive.tiktok';

const topics = new Map<string, typeof V1_LIVE_INPUTS[number]>();
for (const entry of V1_LIVE_INPUTS) {
  if (!entry.v1) continue;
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
