import { computed, toRaw } from 'vue';
import { portableRecords } from '@/shared/api/host-message.ts';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { ControlCallError } from '@/shared/api/control-contracts.ts';
import type { Locale } from '@/shared/i18n/supported-locales.ts';
import { parseRecord, WebBackendError, type CloudRecord } from './api/backend-client.ts';
import type { HostedAutomation } from './hosted-automation.ts';
import { providers } from './inference-plugins.ts';
import { readRules, rulesId, rulesSchema, needsStage } from './hosted-rules.ts';
import { nextStageId, openStageRecord, projectDocument } from './stage-projects.ts';
import { desktopStageSettings } from './stage-document.ts';
import { captionProject, firstProject } from './stage-target.ts';
import { isWebThemePreference } from './theme.ts';

const fileLimit = 64 * 1024;
type TransferKind = 'preferences' | 'automations' | 'overlay';
type DocumentId = Pick<CloudRecord, 'id' | 'revision'>;
export type DocumentRow = DocumentId & {
  kind?: TransferKind | 'plugin';
  plugin?: { name: string; enabled: boolean; version: string };
  bytes?: number;
};
type Failure = 'invalid' | 'conflict' | 'failed' | 'requiresStage';
export interface DocumentReview {
  target: DocumentId;
  kind: TransferKind;
  preview: string;
  apply(): Promise<Failure | 'saved'>;
}

interface Host {
  records(): readonly CloudRecord[];
  owner(): HostedAutomation | undefined;
  locale(): Locale;
  write(target: CloudRecord): Promise<void>;
  rulesChanged(): void;
}

function invalid(): never {
  throw Error('Unsupported portable document');
}

function validateFields(value: unknown, keys: string[]) {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !keys.includes(key))) invalid();
}

// Project each supported schema through its own reader/writer. Neither the account
// object nor the browser-source URL belongs to a portable document.
function portable(record: CloudRecord, locale: Locale) {
  const { document, id } = record;
  if (id === 'preferences' && document.schema === 'preferences/v1') {
    validateFields(document, ['schema', 'theme', 'reduced_motion']);
    if (!isWebThemePreference(document.theme) || typeof document.reduced_motion !== 'boolean') invalid();
    return { kind: 'preferences', document } as const;
  }
  if (id === rulesId) {
    validateFields(document, ['schema', 'workspace']);
    validateFields(document.workspace, ['actions', 'events', 'profiles', 'rates', 'variables', 'stage']);
    const workspace = readRules(record);
    if (!workspace.events.every(portableRecords.event) || !workspace.actions.every(portableRecords.action)) invalid();
    return { kind: 'automations', document: { schema: rulesSchema, workspace } } as const;
  }
  const overlay = openStageRecord(record, locale);
  if (!overlay) return invalid();
  return { kind: 'overlay', document: projectDocument(overlay), overlay } as const;
}

function serialize(record: CloudRecord, locale: Locale) {
  const { id, revision } = record;
  const { kind, document } = portable(record, locale);
  const text = JSON.stringify({ id, revision, document }, null, 2);
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > fileLimit) invalid();
  return { kind, text, bytes };
}

function describe(record: CloudRecord, locale: Locale): DocumentRow {
  const { id, revision, document } = record;
  if (document.schema === 'plugin-selection/v1' && typeof document.plugin_id === 'string'
      && typeof document.enabled === 'boolean' && typeof document.version === 'string') {
    const name = providers.find(plugin => plugin.id === document.plugin_id)?.name ?? document.plugin_id;
    return { id, revision, kind: 'plugin', plugin: { name, enabled: document.enabled, version: document.version } };
  }
  try {
    const { kind, bytes } = serialize(record, locale);
    return { id, revision, kind, bytes };
  } catch {
    return { id, revision };
  }
}

function readFile(text: string) {
  if (new TextEncoder().encode(text).length > fileLimit) invalid();
  const input: unknown = JSON.parse(text);
  const desktop = desktopStageSettings(input);
  if (desktop) {
    const settings = { ...desktop, document: firstProject };
    return { id: firstProject, revision: 0, document: projectDocument({ settings, trigger: 'gift' }) };
  }
  validateFields(input, ['id', 'revision', 'document']);
  return parseRecord(input);
}

export function createDocumentFiles(host: Host) {
  const find = (id: string) => host.records().find(entry => entry.id === id);
  const rows = computed(() => host.records().map(record => describe(toRaw(record), host.locale())));

  function download(row: DocumentId) {
    const record = find(row.id);
    if (!host.owner() || !record || record.revision !== row.revision) invalid();
    return serialize(toRaw(record), host.locale()).text;
  }

  // The destination and expected revision come from this account at review
  // time. A file from another account has no authority to select either one.
  function prepare(text: string): DocumentReview | Failure {
    const owner = host.owner();
    if (!owner) return 'failed';
    const record = readFile(text);
    const file = portable(record, host.locale());
    const id = file.kind === 'overlay' ? nextStageId(host.records(), captionProject.test(record.id)) : record.id;
    const current = find(id);
    if (current && portable(toRaw(current), host.locale()).kind !== file.kind) return 'invalid';
    const revision = current?.revision ?? 0;
    if (file.kind === 'automations') {
      const rules = file.document.workspace;
      if (!owner.rules.stage && rules.actions.some(needsStage)) return 'requiresStage';
      rules.stage = owner.rules.stage;
      rules.events = rules.events.map(event => ({ ...event, enabled: false }));
    }
    const document = file.kind === 'overlay'
      ? projectDocument({ ...file.overlay, settings: { ...file.overlay.settings, document: id } })
      : file.document;

    let used = false;
    return {
      target: { id, revision }, kind: file.kind, preview: JSON.stringify(document, null, 2),
      async apply() {
        if (used || owner !== host.owner() || revision !== (find(id)?.revision ?? 0)) return 'conflict';
        used = true;
        try {
          if (file.kind === 'automations') {
            await owner.restore(file.document.workspace, revision);
            if (host.owner() === owner) host.rulesChanged();
          } else {
            await host.write({ id, revision, document });
          }
          return owner === host.owner() ? 'saved' : 'failed';
        } catch (error) {
          if ((error instanceof WebBackendError && error.status === 409) ||
              (error instanceof ControlCallError && error.code === 'revision_conflict')) return 'conflict';
          return 'failed';
        }
      },
    };
  }
  function review(text: string) {
    try { return prepare(text); } catch { return 'invalid' as const; }
  }
  return { rows, fileLimit, download, review };
}

export type DocumentFiles = ReturnType<typeof createDocumentFiles>;
