import type { DisplayEvent } from '@/types.ts';

/** A complete DisplayEvent with chat defaults; override only what a test exercises. */
export function displayEvent(overrides: Partial<DisplayEvent> = {}): DisplayEvent {
  return {
    id: 1,
    receivedAt: 1_700_000_000_000,
    kind: 'chat',
    author: 'luna',
    text: 'hola',
    ...overrides,
  };
}
