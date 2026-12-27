import { describe, expect, test } from 'bun:test';
import { eventCatalogSource, migrationCatalogSource, readEventCatalog, v1EventProfiles } from '@repo/scripts/lib/contracts/catalog.ts';

const entry = { id: 'live.example', dataInterface: 'Payload', scope: 'user', v1: false };
const input = { id: entry.id, legacyId: 'old.example' };

function catalog(events: unknown[], historical: unknown) {
  return readEventCatalog({
    $defs: { Payload: {}, Legacy: {} },
    'x-event-catalog': { version: 1, events },
  }, historical);
}

describe('automation event catalog generator', () => {
  test('keeps a future event out of V1 and preserves a separate historical contract', () => {
    const source = catalog([entry], [{ ...input, legacyDataInterface: 'Legacy' }]);
    const profiles = v1EventProfiles(source);
    expect(profiles).toEqual([
      { id: input.legacyId, canonicalId: entry.id, dataInterface: 'Legacy', scope: 'user', legacy: true },
    ]);
    expect(eventCatalogSource(source, profiles)).not.toContain(input.legacyId);
    expect(migrationCatalogSource(source)).toContain(input.legacyId);
  });

  test('rejects collisions even when the canonical event is inactive', () => {
    const second = { ...entry, id: 'live.second' };
    expect(() => catalog([entry, entry], [])).toThrow('Duplicate canonical');
    expect(() => catalog([entry], [input, input])).toThrow('Duplicate V1 migration target');
    const duplicate = catalog([entry, second], [input, { ...input, id: second.id }]);
    expect(() => v1EventProfiles(duplicate)).toThrow('Duplicate event ID');
    expect(() => catalog([entry, { ...entry, id: input.legacyId }], [input])).toThrow('shadows canonical');
  });

  test('rejects missing or unbound data contracts', () => {
    expect(() => catalog([{ ...entry, dataInterface: 'Unknown' }], [])).toThrow('Missing JSON Schema');
    expect(() => catalog([entry], [{ ...input, legacyDataInterface: 'Unknown' }])).toThrow('Missing JSON Schema');
    expect(() => catalog([entry], [{ ...input, legacyId: null }])).toThrow('Invalid V1 migration');
    expect(() => catalog([entry], [{ ...input, id: 'unknown' }])).toThrow('Unknown V1 migration target');
    expect(() => catalog([entry], undefined)).toThrow('Missing V1 event migrations');
    expect(() => catalog([{ ...entry, ...input }], [])).toThrow('Invalid Rust automation');
  });
});
