import type { BUILTIN_EVENT_TYPES } from './generated/event-catalog.generated.ts';

/** Canonical metadata and the V1 built-in automation API. */
export {
  BUILTIN_EVENT_CONTRACTS,
  BUILTIN_EVENT_TYPES,
  EVENT_CATALOG,
  EVENT_CATALOG_VERSION,
} from './generated/event-catalog.generated.ts';

export type AutomationEventType = typeof BUILTIN_EVENT_TYPES[number];
