import { ControlCallError, type RequestMetadata, type ResourceVersion } from '@/shared/api/control-client.ts';
import type { LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import { variableText } from '@/entities/runtime-global/lib/runtime-variable.ts';
import { browserRecords } from './api/browser-records.ts';
import { WebBackendError, type WebBackendClient, type CloudRecord } from './api/backend-client.ts';
import { activeRules, checkOwnership, hasDestination, hostedSnapshot, type HostedExtensions, needsStage, publicVariables, readRules, rulesId, rulesSchema, supportedAction, supportedEvent, type HostedRules } from './hosted-rules.ts';
import { changeProfiles, type ProfileChange } from './profile-changes.ts';
import { createRuleRunner, type PublishAlert } from './rule-runner.ts';
import { canRun } from './inference-plugins.ts';

interface Account {
  extensions?: HostedExtensions;
  backend: Pick<WebBackendClient, 'putDocument'>;
  record?: CloudRecord;
  saved(record: CloudRecord): void;
  notify(topic: string, data: unknown): void;
  publish: PublishAlert;
  message(issue: 'conflict' | 'failed' | 'size' | 'invalid'): string;
}

const methods = ['globals.typed.list', 'globals.typed.replace', 'globals.list', 'automation.runs', 'automation.snapshot',
  'automation.get', 'automation.delete', 'automation.update', 'automation.create', 'automation.enable', 'automation.disable',
  'automation.test', 'automation.fire'];
type Kind = 'action' | 'event';

export type HostedAutomation = ReturnType<typeof createHostedAutomation>;

export function createHostedAutomation(account: Account) {
  const cache = browserRecords();
  let revision = account.record?.revision ?? 0;
  let data: HostedRules;
  let unreadable = false;
  try {
    data = readRules(account.record);
  } catch {
    // An unsupported document must not lock the account out of LIVE or
    // let a later points edit replace the cloud document with defaults.
    unreadable = true;
    data = readRules();
  }
  let variableRevision = revision;
  let closed = false;
  let tail = Promise.resolve();
  const versions = new Map<string, number>();
  let active = activeRules(data);
  const runner = createRuleRunner(() => active, account.publish, run => account.notify('automation.run.completed', { run }), account.extensions);
  if (!unreadable) void cache.replace(revision, data);

  function current() {
    if (closed) throw new ControlCallError('cancelled', 'Session ended.');
    if (unreadable) throw new ControlCallError('protocol', account.message('invalid'));
  }
  function resource(scope: Kind, id: string): ResourceVersion {
    const key = scope + ':' + id;
    return { kind: 'automation', scope, id, revision: String(versions.get(key) ?? account.record?.revision ?? 0) };
  }
  function bump(kind: Kind, id: string) {
    versions.set(kind + ':' + id, Number(resource(kind, id).revision) + 1);
    return resource(kind, id);
  }
  function conflict(): never {
    throw new ControlCallError('revision_conflict', account.message('conflict'));
  }
  // Serialize writes to the account's one atomic rule graph. A lost acknowledgement
  // never advances the base revision or retries the write against a newer document.
  function commit<T>(change: (draft: HostedRules) => () => T): Promise<T> {
    const write = tail.then(async () => {
      current();
      const draft = structuredClone(data);
      const done = change(draft);
      if (draft.events.length > 32 || draft.actions.length > 32) throw new ControlCallError('too_large', account.message('size'));
      checkOwnership(draft);
      const document = { schema: rulesSchema, workspace: draft };
      if (new TextEncoder().encode(JSON.stringify(draft)).length > 7950) throw new ControlCallError('too_large', account.message('size'));
      let confirmed: CloudRecord;
      try {
        confirmed = await account.backend.putDocument(rulesId, revision, document);
      } catch (error) {
        if (error instanceof WebBackendError && error.status === 409) conflict();
        throw new ControlCallError('unavailable', account.message('failed'));
      }
      current();
      // New documents start above the account's deletion floor.
      if (!Number.isSafeInteger(confirmed.revision) || confirmed.revision < 1 ||
          (revision !== 0 && confirmed.revision !== revision + 1)) conflict();
      const next = readRules(confirmed);
      if (data.profiles.activeId !== next.profiles.activeId) runner.resetEffects();
      else if (JSON.stringify(data.actions) !== JSON.stringify(next.actions) ||
        JSON.stringify(data.events) !== JSON.stringify(next.events)) runner.stopSpeech();
      data = next;
      active = activeRules(data);
      revision = confirmed.revision;
      account.saved(confirmed);
      const response = done();
      await cache.replace(revision, data);
      current();
      return response;
    });
    tail = write.then(() => undefined, () => undefined);
    return write;
  }

  function variables() {
    return { result: { revision: variableRevision.toString(16).padStart(64, '0'), variables: data.variables } };
  }

  async function request(method: string, params: Record<string, unknown>, meta?: RequestMetadata) {
    current();
    if (method === 'rpc.discover') return { result: { methods: methods.map(name => ({ name })) } };
    // Individual revisions use the record gateway, without the desktop SQLite journal.
    if (method === 'system.info') return { result: { features: { persistence: false } } };
    if (!methods.includes(method)) throw new ControlCallError('capability_unavailable', 'This command requires the desktop application.');
    if (method === 'automation.runs') return { result: { runs: runner.runs } };
    if (method === 'automation.test' || method === 'automation.fire') return { result: await runner.test(params, method === 'automation.fire') };
    if (method === 'globals.typed.list') return variables();
    if (method === 'globals.list') {
      return { result: { globals: Object.fromEntries(Object.entries(data.variables).map(([k,v]) => [k, variableText(v)])) } };
    }
    if (method === 'globals.typed.replace') return commit(draft => {
      if (params.expectedRevision !== variables().result.revision) conflict();
      draft.variables = publicVariables(params.variables);
      return () => { variableRevision = revision; return variables(); };
    });
    if (method === 'automation.snapshot' || method === 'automation.get') {
      const base = revision;
      const local = await cache.read(base);
      current();
      // The authenticated copy wins over a missing, stale or modified browser row.
      const rows = local && base === revision && JSON.stringify(local) === JSON.stringify(data) ? local : data;
      if (method === 'automation.snapshot') return {
        result: hostedSnapshot(rows, account.extensions),
        meta: { resourceVersions: [...rows.actions.map(a => resource('action', a.id)), ...rows.events.map(e => resource('event', e.id))] },
      };
      const { id, kind } = params;
      if (typeof id !== 'string' || (kind !== 'action' && kind !== 'event')) throw new ControlCallError('invalid_params', 'Invalid record.');
      const meta = { resourceVersions: [resource(kind, id)] };
      const result = (kind === 'action' ? rows.actions : rows.events).find(item => item.id === id);
      if (!result) throw new ControlCallError('automation_not_found', 'Record not found.', meta);
      return { result, meta };
    }
    const owner = data.profiles.activeId;
    return commit(draft => {
      if (owner !== draft.profiles.activeId) conflict();
      const { kind, record } = params;
      if (kind !== 'action' && kind !== 'event') throw new ControlCallError('invalid_params', 'Invalid automation kind.');
      const rows: (LiveEvent | LiveAction)[] = kind === 'action' ? draft.actions : draft.events;
      const id = params.id ?? (supportedAction(record) || supportedEvent(record) ? record.id : undefined);
      if (typeof id !== 'string' || !id) throw new ControlCallError('invalid_params', 'Invalid record ID.');
      const index = rows.findIndex(row => row.id === id);
      const create = method === 'automation.create';
      if (create !== (index < 0)) conflict();
      const membership = kind === 'action' ? 'actionIds' : 'eventIds';
      const pack = draft.profiles.packs.find(p => p.id === owner);
      if (!create && (draft.profiles.packs.find(p => p[membership].includes(id))?.id ?? 'default') !== owner) conflict();
      if (!create && resource(kind, id).revision !== meta?.expectedRevision) conflict();
      function checkPlugins(row: LiveEvent | LiveAction) {
        const actions = 'typeId' in row ? [row] : draft.actions.filter(item => item.enabled && row.actionIds.includes(item.id));
        if (actions.some(item => !canRun(item.typeId, account.extensions) || !hasDestination(item, draft.stage, account.extensions))) {
          throw new ControlCallError('capability_unavailable', account.message('invalid'));
        }
      }
      const affected: string[] = [];
      if (method === 'automation.delete') {
        rows.splice(index, 1);
        if (pack) pack[membership] = pack[membership].filter(member => member !== id);
        if (kind === 'action') for (const event of draft.events) {
          if (!event.actionIds.includes(id)) continue;
          event.actionIds = event.actionIds.filter(action => action !== id);
          affected.push(event.id);
        }
      } else if (method === 'automation.enable' || method === 'automation.disable') {
        const row = rows[index];
        if (!row) conflict();
        if (method === 'automation.enable') checkPlugins(row);
        row.enabled = method === 'automation.enable';
      } else {
        const item = kind === 'action' ? supportedAction(record) && record : supportedEvent(record) && record;
        if (!item || item.id !== id || ('typeId' in item && needsStage(item) && !draft.stage)) {
          throw new ControlCallError('invalid_params', 'Unsupported automation.');
        }
        if (kind === 'action' || item.enabled) checkPlugins(item);
        if (create) {
          rows.push(item);
          pack?.[membership].push(id);
        }
        else rows[index] = item;
      }
      return () => ({
        result: method === 'automation.delete' ? { deleted: true } : rows.find(row => row.id === id),
        meta: { resourceVersions: [bump(kind, id), ...affected.map(key => bump('event', key))] },
      });
    });
  }
  return {
    cancelPending: runner.stopSpeech,
    request, observe: runner.observe, disconnect: runner.disconnect,
    get rules() { return data; },
    // Share the normal write queue, including writes that began during file review.
    // An import never grants a plugin installation or enables an incoming event.
    restore: (incoming: HostedRules, expectedRevision: number) => commit(draft => {
      if (expectedRevision !== revision) conflict();
      if (!draft.stage && incoming.actions.some(needsStage)) {
        throw new ControlCallError('invalid_params', account.message('invalid'));
      }
      const actions = new Set([...draft.actions, ...incoming.actions].map(row => row.id));
      const events = new Set([...draft.events, ...incoming.events].map(row => row.id));
      draft.actions = incoming.actions;
      draft.events = incoming.events.map(row => ({ ...row, enabled: false }));
      draft.variables = incoming.variables;
      draft.profiles = incoming.profiles;
      draft.rates = incoming.rates;
      return () => {
        runner.resetEffects();
        variableRevision = revision;
        for (const id of actions) bump('action', id);
        for (const id of events) bump('event', id);
      };
    }),
    changeProfile: (change: ProfileChange) => commit(draft => {
      changeProfiles(draft, change);
      // Preserve tombstone revisions when deleting an entire pack.
      const removed = data.profiles.packs.find(p => !draft.profiles.packs.some(row => row.id === p.id));
      return () => {
        for (const id of removed?.eventIds ?? []) bump('event', id);
        for (const id of removed?.actionIds ?? []) bump('action', id);
      };
    }),
    saveRates: (rates: Record<string, number>) => commit(draft => {
      draft.rates = rates;
      return () => undefined;
    }),
    installStage: () => commit(draft => {
      draft.stage = true;
      return () => undefined;
    }),
    close() { closed = true; runner.disconnect(); cache.close(); },
  };
}
