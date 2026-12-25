import { safeParse } from 'valibot';
import { builtinConditionTemplates } from '@automation/behavior/builtin-condition-templates.ts';
import type { BehaviorSnapshot } from '@automation/behavior/types.ts';
import { fetchCatalogPage } from '@/entities/catalog/api/catalog-api.ts';
import { useCloudLibrary } from '@/entities/cloud-library/model/use-cloud-library.ts';
import { parseRuleProfile } from '@/entities/rule-template/lib/rule-profiles.ts';
import { snapshotRuleTemplates } from '@/entities/rule-template/lib/rule-templates.ts';
import { useCapabilityStore } from '@/entities/runtime/model/capabilities-store.ts';
import { useControlClient } from '@/shared/api/use-control-client.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import {
  ActionSummarySchema, ConditionSummarySchema, MAX_ENTRIES, ManagerError, PluginSummarySchema, ProfileSummarySchema,
  type List, type ManagerAdapter,
} from '@remakelive/manager/contract/v1';

// Leave time for v1 validation and message delivery before the frame's 7s deadline.
const READ_BUDGET_MS = 6_000;
const MAX_PARALLEL_PROFILE_READS = 4;

function rows<Input, Output>(values: readonly Input[], parse: (value: Input) => Output | undefined): Output[] {
  const result: Output[] = [];
  for (const value of values) {
    const row = parse(value);
    if (row !== undefined) result.push(row);
    if (result.length === MAX_ENTRIES) break;
  }
  return result;
}

export function managerActions(snapshot: BehaviorSnapshot): Extract<List, { domain: 'actions' }> {
  const entries = rows(snapshotRuleTemplates(snapshot), (template) => {
    const parsed = safeParse(ActionSummarySchema, {
      id: template.id,
      title: localizedText(template.title),
      summary: localizedText(template.description),
      templateVersion: template.templateVersion,
      actionTypes: template.actions.map(action => action.typeId),
      trigger: template.event.trigger,
    });
    return parsed.success ? parsed.output : undefined;
  });
  return { domain: 'actions', entries };
}

export function managerConditions(): Extract<List, { domain: 'conditions' }> {
  const entries = rows(builtinConditionTemplates(), (template) => {
    const parsed = safeParse(ConditionSummarySchema, {
      id: template.id,
      title: localizedText(template.title),
      summary: localizedText(template.description),
      triggers: template.triggers,
    });
    return parsed.success ? parsed.output : undefined;
  });
  return { domain: 'conditions', entries };
}

export function managerProfile(id: string, document: unknown) {
  const parsed = parseRuleProfile(document);
  if (!parsed.ok) return undefined;
  const { profile } = parsed;
  const summary = safeParse(ProfileSummarySchema, {
    id, title: profile.name, summary: profile.description,
    profileVersion: profile.profileVersion, templateCount: profile.templates.length,
  });
  return summary.success ? summary.output : undefined;
}

async function listProfiles(library: ReturnType<typeof useCloudLibrary>, signal: AbortSignal): Promise<List> {
  const page = await library.list({ scope: 'public', kind: 'profile', query: '', after: null }, { signal });
  const profiles = page.items.filter(item => item.kind === 'profile');
  const summaries: ReturnType<typeof managerProfile>[] = [];
  let next = 0;
  async function worker() {
    while (!signal.aborted && next < profiles.length) {
      const index = next++;
      const item = profiles[index];
      if (!item) return;
      const document = await library.read('public', item, { signal }).catch(() => undefined);
      if (document && !signal.aborted) summaries[index] = managerProfile(document.meta.id, document.document);
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL_PROFILE_READS, profiles.length) }, worker));
  const entries = rows(summaries, row => row);
  if (page.items.length > 0 && entries.length === 0) throw new ManagerError('failed');
  return { domain: 'profiles', entries };
}

export function useManagerAdapter(snapshot: () => BehaviorSnapshot, openSignal: () => AbortSignal | undefined): ManagerAdapter {
  const client = useControlClient();
  const library = useCloudLibrary();
  const capabilities = useCapabilityStore();

  return {
    async capabilities() {
      return {
        actions: true,
        conditions: true,
        profiles: capabilities.supports('cloudLibrary.list') === true && capabilities.supports('cloudLibrary.read') === true,
        plugins: capabilities.supports('catalog.items') === true,
      };
    },
    async list(domain) {
      if (domain === 'actions') return managerActions(snapshot());
      if (domain === 'conditions') return managerConditions();
      const deadline = new AbortController();
      const timer = setTimeout(() => deadline.abort(), READ_BUDGET_MS);
      const session = openSignal();
      const signal = session ? AbortSignal.any([session, deadline.signal]) : deadline.signal;
      try {
        if (domain === 'profiles') return await listProfiles(library, signal);
        const page = await fetchCatalogPage(client, { text: '', kinds: ['plugin'] }, null, { signal });
        const entries = rows(page.items, (item) => {
          if (item.kind !== 'plugin' || !item.published || item.yanked) return undefined;
          const parsed = safeParse(PluginSummarySchema, {
            id: item.id, title: item.title, summary: item.summary, publisher: item.publisher,
            version: item.version, source: 'published',
          });
          return parsed.success ? parsed.output : undefined;
        });
        return { domain, entries };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
