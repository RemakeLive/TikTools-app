import { V1_LIVE_INPUTS } from './contracts/migrations/v1/catalog.generated.ts';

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

/** Reserved V1 input. It can be opened for review but never dispatched. */
export function isLegacyLiveTrigger(trigger: string): boolean {
  const id = trigger.trim();
  return topics.get(id)?.legacyId === id;
}
