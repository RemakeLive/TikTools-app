import { V1_LIVE_INPUTS } from './migrations/v1/catalog.generated.ts';
import { BUILTIN_EVENT_TYPES } from './generated/event-catalog.generated.ts';

/** Canonical metadata and the V1 built-in automation API. */
export {
  BUILTIN_EVENT_CONTRACTS,
  BUILTIN_EVENT_TYPES,
  EVENT_CATALOG,
  EVENT_CATALOG_VERSION,
} from './generated/event-catalog.generated.ts';

export type BuiltinEventType = typeof BUILTIN_EVENT_TYPES[number];

/** Stored rules and replays can use an older name. Never offer these as new triggers. */
export const V1_EVENT_INPUT_TYPES = [
  ...BUILTIN_EVENT_TYPES,
  ...V1_LIVE_INPUTS.map(entry => entry.legacyId),
] as const;
export type AutomationEventType = typeof V1_EVENT_INPUT_TYPES[number];

const reserved = new Set<string>(V1_EVENT_INPUT_TYPES);
export function isBuiltinEventInput(name: string): name is AutomationEventType {
  return reserved.has(name);
}
