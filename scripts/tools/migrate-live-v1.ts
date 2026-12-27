/** Offline migration for owner-exported, unsigned automation definitions. */
import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, open, readFile, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { V1_LIVE_INPUTS } from '../../src/automation/contracts/migrations/v1/catalog.generated.ts';
import { EVENT_CATALOG_VERSION } from '../../src/automation/contracts/events.ts';

const nativePlatform = 'org.remakelive.tiktok';
const guard = { path: 'event.platform', operator: 'eq', value: nativePlatform };
const destinations = new Map<string, string>();
for (const entry of V1_LIVE_INPUTS) {
  if (entry.v1) destinations.set(entry.legacyId, entry.id);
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

const authorityKey = /approval|authority|signature|persistedRevision/i;
const ambiguous = /tiktok\.|\b(?:event\.(?:type|platform)|match\b)/;
const payloadPath = /^(?:event\.)?(?:user|data)(?:\.[A-Za-z0-9_]+)+$/;

// Check each string separately. Adjacent parameter substitutions can assemble
// a new expression even if neither parameter contains a complete reference.
function unsafeReads(value: unknown, mode: 'definition' | 'template' | 'parameter', depth = 0): boolean {
  if (depth > 64) return true;
  if (typeof value === 'string') {
    if (ambiguous.test(value)) return true;
    if (mode === 'parameter') return /[{}]/.test(value);
    const rest = value.replace(/\{\{([^{}]*)\}\}/g, (span, expression: string) => {
      const path = expression.trim();
      const parameter = mode === 'template' && /^params\.[A-Za-z0-9_]+$/.test(path);
      return parameter || payloadPath.test(path) ? '' : span;
    });
    return /[{}]/.test(rest);
  }
  if (Array.isArray(value)) return value.some(item => unsafeReads(item, mode, depth + 1));
  return isRow(value) && Object.entries(value).some(([key, item]) =>
    unsafeReads(key, mode) || unsafeReads(item, mode, depth + 1));
}

function staticNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) {
    return NaN;
  }
  return Number(value);
}

// Match the native owner preview. Unknown actions may inspect event metadata
// even if no reference appears in their serialized configuration.
function knownAction(action: Row): boolean {
  const config = action.config;
  if (!isRow(config) || Object.keys(action).some(key => authorityKey.test(key))) return false;
  const fields = Object.keys(config).length;
  switch (action.typeId) {
    case 'core.log':
      return fields === 1 && typeof config.message === 'string';
    case 'core.delay': {
      const ms = staticNumber(config.ms);
      return fields === 1 && ms >= 0 && ms <= 60_000;
    }
    case 'core.points':
    case 'core.points.subtract': {
      const amount = staticNumber(action.typeId === 'core.points' ? config.delta : config.amount);
      return fields === 2 && typeof config.uniqueId === 'string' && config.uniqueId.trim() !== ''
        && Number.isFinite(amount) && amount !== 0;
    }
    default:
      return false;
  }
}

function scope(record: Row, trigger: string, mode: 'definition' | 'template' = 'definition'): Row | undefined {
  const filters = record.filters === undefined ? [] : record.filters;
  const groups = record.anyOf === undefined ? [] : record.anyOf;
  if (!safeFilters(filters) || !Array.isArray(groups) || groups.length > 4
    || !groups.every(group => safeFilters(group) && group.length > 0)) return;
  if ('condition' in record || 'conditions' in record
    || (record.matchMode !== undefined && record.matchMode !== 'and' && record.matchMode !== 'or')) return;
  // Use only exact predicates. A values list takes precedence over value,
  // and as can publish a capture that depends on the original spelling.
  function rewrite(rows: Row[]) {
    const changed: Row[] = [];
    let guarded = false;
    for (const row of rows) {
      const exact = Object.keys(row).length === 3 && row.operator === 'eq';
      if (exact && row.path === guard.path && row.value === guard.value && !guarded) {
        guarded = true;
        changed.push(row);
      } else if (exact && row.path === 'event.type' && row.value === record.trigger) {
        changed.push({ ...row, value: trigger });
      } else if (typeof row.path === 'string' && payloadPath.test(row.path) && !unsafeReads(row, mode)) {
        changed.push(row);
      } else return;
    }
    return { changed, guarded };
  }
  const main = rewrite(filters);
  if (!main || (main.guarded && record.matchMode === 'or')) return;
  const branches: Row[][] = [];
  let guardedBranches = 0;
  for (const group of groups) {
    const branch = rewrite(group);
    if (!branch) return;
    if (branch.guarded) guardedBranches++;
    branches.push(branch.changed);
  }
  if (guardedBranches) {
    if (main.guarded || guardedBranches !== branches.length) return;
  } else if (!main.guarded) {
    // A standalone OR alternative would let an unrelated provider match.
    if (!branches.length) {
      if (record.matchMode !== 'or' && main.changed.length < 12) main.changed.push(guard);
      else branches.push([guard]);
    } else {
      if (branches.some(group => group.length >= 12)) return;
      for (const group of branches) group.push(guard);
    }
  }
  const result: Row = { ...record, trigger };
  if (main.changed.length) result.filters = main.changed;
  if (branches.length) result.anyOf = branches;
  return result;
}

export function migrateDefinitions(input: unknown) {
  if (!isRow(input) || Object.keys(input).some(key => key !== 'events' && key !== 'actions')) {
    throw Error('Expected unsigned definitions containing only events and actions');
  }
  const actions = records(input.actions);
  const events = records(input.events);
  const review: { family: string; id: unknown; reason: string }[] = [];
  const changed: unknown[] = [];
  const actionIds = new Set(actions.map(action => action.id));
  const sensitive = new Set<unknown>();
  for (const action of actions) {
    if (!knownAction(action) || unsafeReads(action.config, 'definition')) {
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
      || Object.keys(record).some(key => authorityKey.test(key));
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

// Older v1 template importers drop anyOf. Only rely on it for isolation
// when the owner has selected a group-aware importer.
type MigrationOptions = { templateGroups?: boolean };

export function migrateDocument(input: unknown, { templateGroups }: MigrationOptions = {}) {
  if (!isRow(input) || !('templateVersion' in input || 'profileVersion' in input)) {
    return migrateDefinitions(input);
  }
  const report: ReturnType<typeof migrateDefinitions>['report'] = {
    migration: 1, catalogVersion: EVENT_CATALOG_VERSION, changed: [], review: [],
  };
  const sensitive = /"[^"]*(?:approval|authority|signature|persistedRevision)[^"]*"\s*:/i;
  if (sensitive.test(JSON.stringify(input))) throw Error('Expected an unsigned export');
  function convert(template: unknown, index?: number, params: Row = {}) {
    if (!isRow(template) || template.templateVersion !== 1 || typeof template.id !== 'string'
      || !isRow(template.event) || !Array.isArray(template.actions) || !template.actions.every(isRow)) {
      throw Error('Expected a v1 rule template');
    }
    const event = template.event;
    if (typeof event.trigger !== 'string' || !event.trigger.startsWith('tiktok.')) return template;
    const id = index === undefined ? template.id : index + '/' + template.id;
    const trigger = destinations.get(event.trigger);
    // Unsafe substitutions only disqualify templates that use parameters.
    const allowParameters = !unsafeReads([params, template.params], 'parameter');
    const mode = allowParameters ? 'template' : 'definition';
    const converted = trigger && !('actionIds' in event)
      && (event.matchMode === undefined || event.matchMode === 'and' || (templateGroups && event.matchMode === 'or'))
      && template.actions.every(knownAction)
      && !unsafeReads(template.actions, mode)
      ? scope(event, trigger, mode) : undefined;
    if (!converted || (!templateGroups && 'anyOf' in converted)) {
      report.review.push({ family: 'template', id, reason: trigger ? 'review-scope-or-actions' : 'inactive-trigger' });
      return template;
    }
    report.changed.push(id);
    return { ...template, event: converted };
  }
  if (!('profileVersion' in input)) return { definitions: convert(input), report };
  if (input.profileVersion !== 1 || 'templateVersion' in input || !Array.isArray(input.templates)) {
    throw Error('Expected a v1 profile');
  }
  function parameters(value: unknown): Row {
    if (value === undefined) return {};
    if (!isRow(value)) throw Error('Expected a parameter object');
    return value;
  }
  const shared = parameters(input.params);
  const templates = input.templates.map((entry, index) => {
    if (!isRow(entry)) throw Error('Expected a profile template entry');
    const params = { ...shared, ...parameters(entry.params) };
    return { ...entry, template: convert(entry.template, index, params) };
  });
  return { definitions: { ...input, templates }, report };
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

export async function migrateFile(path: string, folder: string, options: MigrationOptions = {}) {
  const original = await readFile(path);
  const result = migrateDocument(JSON.parse(original.toString('utf8')), options);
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
  const args = process.argv.slice(2);
  const templateGroups = args[0] === '--template-groups';
  if (templateGroups) args.shift();
  const [path, folder, confirm] = args;
  if (!path) throw Error('Expected a definitions file');
  if (args.length === 1) {
    const input = JSON.parse(await readFile(path, 'utf8'));
    console.log(JSON.stringify(migrateDocument(input, { templateGroups }).report, null, 2));
  } else if (!templateGroups && folder === '--restore' && confirm && args.length === 3) {
    await restoreFile(path, confirm);
  } else if (folder && folder !== '--restore' && confirm === '--confirm' && args.length === 3) {
    console.log(JSON.stringify(await migrateFile(path, folder, { templateGroups })));
  } else throw Error('Expected [--template-groups] INPUT [NEW_DIRECTORY --confirm] or DIRECTORY --restore NEW_FILE');
}
