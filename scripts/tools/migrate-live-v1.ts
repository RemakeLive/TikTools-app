/** Offline migration for owner-exported, unsigned automation definitions. */
import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, open, readFile, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { EVENT_CATALOG, EVENT_CATALOG_VERSION } from '../../src/automation/contracts/events.ts';

const nativePlatform = 'org.remakelive.tiktok';
const guard = { path: 'event.platform', operator: 'eq', value: nativePlatform };
const destinations = new Map<string, string>();
for (const entry of EVENT_CATALOG) {
  if (entry.v1 && entry.legacyId && entry.id.startsWith('live.')) destinations.set(entry.legacyId, entry.id);
}

type Row = Record<string, unknown>;
const isRow = (input: unknown): input is Row => !!input && typeof input === 'object' && !Array.isArray(input);

function records(value: unknown): Row[] {
  if (!Array.isArray(value) || !value.every(isRow)) throw Error('Expected an array of definitions');
  const seen = new Set<string>();
  for (const row of value) {
    if (typeof row.id !== 'string' || !row.id || seen.has(row.id)) throw Error('Missing or duplicate record ID');
    seen.add(row.id);
  }
  return value;
}

function safeFilters(value: unknown): value is (Row & { path: string })[] {
  return Array.isArray(value) && value.length <= 12 && value.every(item =>
    isRow(item) && typeof item.path === 'string' && item.path.trim() && item.path.length <= 200);
}

function scope(record: Row, trigger: string): Row | undefined {
  const filters = record.filters === undefined ? [] : record.filters;
  const groups = record.anyOf === undefined ? [] : record.anyOf;
  if (!safeFilters(filters) || !Array.isArray(groups) || groups.length > 4
    || !groups.every(group => safeFilters(group) && group.length > 0)) return;
  const paths = [...filters, ...groups.flat()].map(filter => filter.path.trim().replace(/[{}\s]/g, ''));
  if (paths.some(path => /^(event\.)?(type|platform)$/.test(path))) return;
  // Keep capture indices intact. A guard in an OR list would grant an
  // unrelated provider access whenever any of the original filters matched.
  // Root captures take precedence over group captures at the same index.
  // Preserve the existing positions by adding the guard after group filters.
  if (!groups.length && record.matchMode !== 'or' && filters.length < 12) {
    return { ...record, trigger, filters: [...filters, guard] };
  }
  if (!groups.length) return { ...record, trigger, anyOf: [[guard]] };
  if (groups.some(group => group.length >= 12)) return;
  return { ...record, trigger, anyOf: groups.map(group => [...group, guard]) };
}

export function migrateDefinitions(input: unknown) {
  if (!isRow(input) || Object.keys(input).some(key => key !== 'events' && key !== 'actions')) {
    throw Error('Expected unsigned definitions containing only events and actions');
  }
  const actions = records(input.actions);
  const events = records(input.events);
  const review: { family: string; id: unknown; reason: string }[] = [];
  const changed: unknown[] = [];
  const ambiguous = /tiktok\.|\b(?:event\.type|match\b)/;
  const actionIds = new Set(actions.map(action => action.id));
  const sensitive = new Set<unknown>();
  for (const action of actions) {
    if (ambiguous.test(JSON.stringify(action.config ?? {}))) {
      review.push({ family: 'action', id: action.id, reason: 'review-template-or-source-reference' });
      sensitive.add(action.id);
    }
  }
  const output = events.map(record => {
    const original = record.trigger;
    if (typeof original !== 'string' || !original.startsWith('tiktok.')) return record;
    const trigger = destinations.get(original);
    const ids = record.actionIds === undefined ? [] : record.actionIds;
    const needsReview = !Array.isArray(ids) || ids.some(id => !actionIds.has(id) || sensitive.has(id))
      || ambiguous.test(JSON.stringify([record.filters, record.anyOf]))
      || Object.keys(record).some(key => /approval|authority|signature|persistedRevision/i.test(key));
    const converted = trigger && !needsReview ? scope(record, trigger) : undefined;
    if (!converted) {
      review.push({ family: 'event', id: record.id, reason: trigger ? 'review-scope-or-actions' : 'inactive-trigger' });
      return record;
    }
    changed.push(record.id);
    return converted;
  });
  return {
    definitions: { actions, events: output },
    report: { migration: 1, catalogVersion: EVENT_CATALOG_VERSION, changed, review },
  };
}

const checksum = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

async function publish(path: string, data: string | Buffer) {
  const staging = join(dirname(path), randomUUID() + '.tmp');
  const handle = await open(staging, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await link(staging, path);
  } finally {
    await unlink(staging);
  }
}

export async function migrateFile(path: string, folder: string) {
  const original = await readFile(path);
  const result = migrateDefinitions(JSON.parse(original.toString('utf8')));
  const report = { ...result.report, originalSha256: checksum(original) };
  await mkdir(folder, { mode: 0o700 });
  await publish(join(folder, 'original.json'), original);
  await publish(join(folder, 'definitions.json'), JSON.stringify(result.definitions, null, 2) + '\n');
  // Only complete runs have a report. An interrupted directory is never reused.
  await publish(join(folder, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}

export async function restoreFile(folder: string, destination: string) {
  const report: unknown = JSON.parse(await readFile(join(folder, 'report.json'), 'utf8'));
  const original = await readFile(join(folder, 'original.json'));
  if (!isRow(report) || report.migration !== 1 || report.originalSha256 !== checksum(original)) {
    throw Error('Incomplete or damaged migration backup');
  }
  await publish(destination, original);
}

if (import.meta.main) {
  const [, , path, folder, confirm] = process.argv;
  if (!path) throw Error('Expected a definitions file');
  if (!folder) {
    console.log(JSON.stringify(migrateDefinitions(JSON.parse(await readFile(path, 'utf8'))).report, null, 2));
  } else if (folder === '--restore' && confirm && process.argv.length === 5) {
    await restoreFile(path, confirm);
  } else if (confirm === '--confirm' && process.argv.length === 5) {
    console.log(JSON.stringify(await migrateFile(path, folder)));
  } else throw Error('Expected INPUT NEW_DIRECTORY --confirm or DIRECTORY --restore NEW_FILE');
}
