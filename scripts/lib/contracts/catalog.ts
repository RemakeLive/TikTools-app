/** Read the automation event catalog exported by the Rust schema generator. */

import { isRecord, type JsonRecord } from './schema.ts';

export type EventScope = 'chat' | 'user' | 'processing';

interface CatalogEvent {
  id: string;
  dataInterface: string;
  scope: EventScope;
  legacyId?: string | null;
  legacyDataInterface?: string | null;
  v1: boolean;
}

interface EventCatalog {
  version: 1;
  events: CatalogEvent[];
}

export interface V1EventProfile {
  id: string;
  canonicalId: string;
  dataInterface: string;
  scope: EventScope;
  legacy: boolean;
}

function isScope(value: unknown): value is EventScope {
  return value === 'chat' || value === 'user' || value === 'processing';
}

function isOptionalName(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || (typeof value === 'string' && value !== '');
}

export function readEventCatalog(schema: JsonRecord, historical: unknown): EventCatalog {
  const catalog = schema['x-event-catalog'];
  if (!isRecord(catalog) || catalog.version !== 1 || !Array.isArray(catalog.events) || catalog.events.length === 0) {
    throw new Error('Missing or unsupported Rust automation event catalog');
  }
  const defs = isRecord(schema.$defs) ? schema.$defs : {};
  if (!Array.isArray(historical)) throw new Error('Missing V1 event migrations');
  const inputs = new Map<string, { legacyId: string; legacyDataInterface?: string | null }>();
  for (const row of historical) {
    if (!isRecord(row) || typeof row.id !== 'string' || !row.id
      || typeof row.legacyId !== 'string' || !row.legacyId || !isOptionalName(row.legacyDataInterface)) {
      throw new Error('Invalid V1 migration binding');
    }
    if (inputs.has(row.id)) throw new Error('Duplicate V1 migration target ' + row.id);
    inputs.set(row.id, { legacyId: row.legacyId, legacyDataInterface: row.legacyDataInterface });
  }
  const canonicalIds = new Set<string>();
  const events = catalog.events.map((value: unknown): CatalogEvent => {
    if (!isRecord(value)) throw new Error('Invalid Rust automation event catalog entry');
    const { id, dataInterface, scope, v1 } = value;
    if (typeof id !== 'string' || !id || typeof dataInterface !== 'string' || !dataInterface || !isScope(scope)
      || typeof v1 !== 'boolean' || 'legacyId' in value || 'legacyDataInterface' in value) {
      throw new Error(`Invalid Rust automation event catalog entry ${String(id)}`);
    }
    const { legacyId, legacyDataInterface } = inputs.get(id) ?? {};
    if (!isRecord(defs[dataInterface]) || (legacyDataInterface && (!legacyId || !isRecord(defs[legacyDataInterface])))) {
      throw new Error(`Missing JSON Schema definition for automation event ${id}`);
    }
    if (canonicalIds.has(id)) throw new Error(`Duplicate canonical automation event ${id}`);
    canonicalIds.add(id);
    return {
      id,
      dataInterface,
      scope,
      ...(legacyId === undefined ? {} : { legacyId }),
      ...(legacyDataInterface === undefined ? {} : { legacyDataInterface }),
      v1,
    };
  });
  for (const id of inputs.keys()) {
    if (!canonicalIds.has(id)) throw new Error('Unknown V1 migration target ' + id);
  }
  for (const { legacyId } of events) {
    if (legacyId && canonicalIds.has(legacyId)) {
      throw new Error(`Legacy automation ID shadows canonical event ${legacyId}`);
    }
  }
  return { version: 1, events };
}

/** Preserve the V1 compatibility order and keep future canonical IDs inactive. */
export function v1EventProfiles(catalog: EventCatalog): V1EventProfile[] {
  const legacy: V1EventProfile[] = [];
  const active: V1EventProfile[] = [];
  for (const event of catalog.events) {
    const { id, dataInterface, scope, legacyId, legacyDataInterface, v1 } = event;
    if (legacyId) {
      legacy.push({
        id: legacyId,
        canonicalId: id,
        dataInterface: legacyDataInterface ?? dataInterface,
        scope,
        legacy: true,
      });
    }
    if (v1) active.push({ id, canonicalId: id, dataInterface, scope, legacy: false });
  }
  const profiles = [...legacy, ...active];
  if (new Set(profiles.map(({ id }) => id)).size !== profiles.length) {
    throw new Error('Duplicate event ID in the V1 automation catalog');
  }
  return profiles;
}

export function eventCatalogSource(catalog: EventCatalog, profiles: readonly V1EventProfile[]): string {
  const events = catalog.events.map(({ id, dataInterface, scope, v1 }) => ({ id, dataInterface, scope, v1 }));
  const published = profiles.filter(profile => !profile.legacy);
  const ids = published.map(({ id }) => id);
  const contracts = Object.fromEntries(published.map(({ id, dataInterface }) => [id, dataInterface]));
  return [
    '// THIS FILE IS GENERATED. Run bun scripts/task.ts contracts.',
    '',
    `export const EVENT_CATALOG_VERSION = ${catalog.version} as const;`,
    `export const EVENT_CATALOG = ${JSON.stringify(events, null, 2)} as const;`,
    '',
    '/** V1 event types published by the host automation boundary. */',
    `export const BUILTIN_EVENT_TYPES = ${JSON.stringify(ids, null, 2)} as const;`,
    '',
    '/** Data contract selected for each V1 built-in event envelope. */',
    `export const BUILTIN_EVENT_CONTRACTS: Record<(typeof BUILTIN_EVENT_TYPES)[number], string> = ${JSON.stringify(contracts, null, 2)};`,
    '',
  ].join('\n');
}

export function migrationCatalogSource(catalog: EventCatalog): string {
  const inputs = catalog.events.flatMap(({ id, legacyId, legacyDataInterface, dataInterface, v1 }) =>
    legacyId ? [{ id, legacyId, dataInterface: legacyDataInterface ?? dataInterface, v1 }] : []);
  return [
    '// THIS FILE IS GENERATED. Run bun scripts/task.ts contracts.',
    '',
    '/** Historical LIVE inputs only. Never register these as new triggers. */',
    'export const V1_LIVE_INPUTS = ' + JSON.stringify(inputs, null, 2) + ' as const;',
    '',
  ].join('\n');
}
