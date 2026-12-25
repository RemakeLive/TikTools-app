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

export function useManagerAdapter(snapshot: () => BehaviorSnapshot): ManagerAdapter {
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
      if (domain === 'plugins') {
        const page = await fetchCatalogPage(client, { text: '', kinds: ['plugin'] }, null);
        const entries = rows(page.items, (item) => {
          if (item.kind !== 'plugin' || !item.published || item.yanked) return undefined;
          const parsed = safeParse(PluginSummarySchema, {
            id: item.id, title: item.title, summary: item.summary, publisher: item.publisher,
            version: item.version, source: 'published',
          });
          return parsed.success ? parsed.output : undefined;
        });
        return { domain, entries };
      }
      const page = await library.list({ scope: 'public', kind: 'profile', query: '', after: null });
      const entries: Extract<List, { domain: 'profiles' }>['entries'] = [];
      // The public wire parser bounds a page. Read every listed profile with
      // limited concurrency and match the exact revision before projecting it.
      const profiles = page.items.filter(item => item.kind === 'profile');
      const concurrency = 4;
      for (let offset = 0; offset < profiles.length; offset += concurrency) {
        const batch = profiles.slice(offset, offset + concurrency);
        const documents = await Promise.all(batch.map(item => library.read('public', item).catch(() => undefined)));
        for (const document of documents) {
          if (!document) continue;
          const row = managerProfile(document.meta.id, document.document);
          if (row) entries.push(row);
        }
      }
      if (page.items.length > 0 && entries.length === 0) throw new ManagerError('failed');
      return { domain, entries };
    },
  };
}
