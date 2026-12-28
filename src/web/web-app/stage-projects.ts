import { computed, ref, type Ref } from 'vue';
import { parseSettings, restoreStageDocument, stageDocument, type AlertSettings } from '@tiktools/stage-alerts';
import { defaultAlerts } from '@demo/alerts/settings.ts';
import type { Locale } from '@/shared/i18n/supported-locales.ts';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { defaultTrigger, type Trigger } from './stage-live.ts';
import { WebBackendError, type CloudRecord, type WebBackendClient } from './api/backend-client.ts';

import { captionProject, firstCaption, firstProject, webProject } from './stage-target.ts';
import { captionDocument, readCaption } from './caption-document.ts';
export { firstProject } from './stage-target.ts';
type Draft = { settings: AlertSettings; trigger: Trigger };

function projectId(id: string) {
  return webProject.test(id) || captionProject.test(id);
}

export function nextStageId(records: readonly CloudRecord[], caption = false): string {
  const base = caption ? firstCaption : firstProject;
  let name = base;
  for (let suffix = 2; records.some(record => record.id === name); suffix++) name = base + '-' + suffix;
  return name;
}

// Before portable settings, the web relay created this empty placeholder.
// Never adopt a different document just because its cloud key happens to match.
function placeholder({ id, document }: CloudRecord): boolean {
  const stage = document.stage;
  if (id !== firstProject || !isPlainRecord(stage) || stage.version !== 1
    || stage.width !== 640 || stage.height !== 180 || !Array.isArray(stage.scenes)
    || stage.scenes.length !== 1) return false;
  const scene = stage.scenes[0];
  if (!isPlainRecord(scene) || scene.id !== 'live' || !Array.isArray(scene.layers) || scene.layers.length !== 1) return false;
  const layer = scene.layers[0];
  return isPlainRecord(layer) && layer.id === 'message' && layer.component === 'label'
    && layer.text === '' && layer.asset_sha256 === undefined;
}

export function openStageRecord(record: CloudRecord, locale: Locale): Draft | undefined {
  const { document, id } = record;
  if (!projectId(id) || document.local_id !== id || document.schema !== 'overlay/v1') return;
  if (placeholder(record)) return { settings: { ...defaultAlerts(locale), document: id }, trigger: 'gift' };
  try {
    const settings = captionProject.test(id) ? readCaption(document, id) : restoreStageDocument(document, id);
    if (!settings) return;
    return { settings, trigger: defaultTrigger(document.stage) };
  } catch {
    // The native host owns local artwork. Never replace an unreadable scene.
    return;
  }
}

export function projectDocument({ settings, trigger }: Draft) {
  const document = captionProject.test(settings.document) ? captionDocument(settings) : stageDocument(settings);
  // The first scene is the default scene for an unscoped browser source.
  document.stage.scenes.sort((a, b) => Number(b.id === trigger) - Number(a.id === trigger));
  return document;
}

export function useStageProjects(
  client: WebBackendClient, records: Ref<CloudRecord[]>, locale: Ref<Locale>,
  settings: Ref<AlertSettings>, trigger: Ref<Trigger>,
) {
  const drafts = new Map<string, Draft & { conflict: boolean }>();
  const id = computed(() => settings.value.document);
  const projects = computed(() => records.value.filter(record => projectId(record.id))
    .map(record => ({ id: record.id, revision: record.revision, available: Boolean(openStageRecord(record, locale.value)) })));
  const valid = computed(() => Boolean(parseSettings(settings.value)));
  const needsSave = computed(() => {
    if (!captionProject.test(id.value)) return false;
    const current = records.value.find(record => record.id === id.value);
    const saved = current && readCaption(current.document, id.value)?.[trigger.value];
    const draft = settings.value[trigger.value];
    return !saved || saved.accent !== draft.accent || saved.seconds !== draft.seconds;
  });
  const conflict = ref(false);

  function update(record: CloudRecord) {
    records.value = [...records.value.filter(entry => entry.id !== record.id), record]
      .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  }

  function activate(record: CloudRecord, discard = false) {
    const draft = discard ? undefined : drafts.get(record.id);
    const target = draft ?? openStageRecord(record, locale.value);
    if (!target) throw Error('Incompatible overlay');
    if (projectId(id.value) && id.value !== record.id) {
      drafts.set(id.value, { settings: settings.value, trigger: trigger.value, conflict: conflict.value });
    }
    drafts.delete(record.id);
    settings.value = target.settings;
    trigger.value = target.trigger;
    conflict.value = draft?.conflict ?? false;
  }

  async function create(caption = false, retry = true): Promise<CloudRecord> {
    const name = nextStageId(records.value, caption);
    const document = projectDocument({ settings: { ...defaultAlerts(locale.value), document: name }, trigger: 'gift' });
    try {
      const record = await client.putDocument(name, 0, document);
      update(record);
      return record;
    } catch (error) {
      if (!(error instanceof WebBackendError && error.status === 409)) throw error;
      // Discover competing creations without advancing the base revision of
      // an existing draft. Only a confirmed collision permits one fresh PUT.
      const existing = new Set(records.value.map(record => record.id));
      for (const record of await client.listDocuments()) {
        if (projectId(record.id) && !existing.has(record.id)) update(record);
      }
      if (!retry || !records.value.some(record => record.id === name)) throw error;
      return create(caption, false);
    }
  }

  async function save() {
    const current = records.value.find(record => record.id === id.value);
    if (!current || !openStageRecord(current, locale.value)) throw Error('Incompatible overlay');
    const document = projectDocument({ settings: settings.value, trigger: trigger.value });
    const record = await client.putDocument(current.id, current.revision, document);
    update(record);
    activate(record, true);
  }

  async function reload() {
    const record = await client.getDocument(id.value);
    activate(record, true);
    update(record);
  }

  return { id, projects, valid, needsSave, conflict, activate, create, save, reload, clear() {
    drafts.clear();
    conflict.value = false;
  } };
}
