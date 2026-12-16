import { describe, expect, test } from 'bun:test';
import { readEventCatalog, v1EventProfiles } from '../../../../scripts/lib/contracts/catalog.ts';

const entry = { id: 'live.example', dataInterface: 'Payload', scope: 'user', legacyId: 'old.example', v1: false };

function profiles(...events: unknown[]) {
  return v1EventProfiles(readEventCatalog({
    $defs: { Payload: {}, Legacy: {} },
    'x-event-catalog': { version: 1, events },
  }));
}

describe('automation event catalog generator', () => {
  test('keeps a future event out of V1 and preserves a separate legacy contract', () => {
    expect(profiles({ ...entry, legacyDataInterface: 'Legacy' })).toEqual([
      { id: entry.legacyId, canonicalId: entry.id, dataInterface: 'Legacy', scope: 'user', legacy: true },
    ]);
  });

  test('rejects collisions even when the canonical event is inactive', () => {
    expect(() => profiles(entry, entry)).toThrow('Duplicate canonical');
    expect(() => profiles(entry, { ...entry, id: 'live.second' })).toThrow('Duplicate event ID');
    expect(() => profiles(entry, { ...entry, id: entry.legacyId, legacyId: null })).toThrow('shadows canonical');
  });

  test('rejects missing or unbound data contracts', () => {
    expect(() => profiles({ ...entry, dataInterface: 'Unknown' })).toThrow('Missing JSON Schema');
    expect(() => profiles({ ...entry, legacyDataInterface: 'Unknown' })).toThrow('Missing JSON Schema');
    expect(() => profiles({ ...entry, legacyDataInterface: 'Legacy', legacyId: null })).toThrow('Missing JSON Schema');
  });
});
