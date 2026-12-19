import { reactive } from 'vue';
import type { JsonObject } from '../../../../automation/types.ts';
import { parseBinding, settingsPathSegments, type PluginUiAction, type PluginUiNode } from '../../../../plugin-ui/index.ts';
import { readSettingsPath, toSettingValues, writeSettingsPath } from '../../../../shared/settings-values.ts';
import type { PluginUiContext } from '../model/plugin-ui-context.ts';
import type { PluginActionOutcome } from '../model/plugins-state.ts';

export type BindingValue = string | number | boolean;

export function readBinding(context: PluginUiContext, bind: string): BindingValue | undefined {
  const parsed = parseBinding(bind);
  if (!parsed) return undefined;
  if (parsed.scope === 'local') return context.local.get(parsed.path);
  if (parsed.scope === 'source') {
    for (const [source, selected] of Object.entries(context.options.selected)) {
      if (source.split(':').pop() === parsed.path) return selected;
    }
    return undefined;
  }
  const value = readSettingsPath(context.settings.state?.values, settingsPathSegments(parsed));
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : undefined;
}

export function writeBinding(context: PluginUiContext, bind: string, value: BindingValue): void {
  const parsed = parseBinding(bind);
  if (!parsed || parsed.scope === 'source') return;
  if (parsed.scope === 'local') {
    context.local.set(parsed.path, value);
    return;
  }
  if (!canSaveForms(context)) return;
  const next = writeSettingsPath(context.settings.state?.values ?? {}, settingsPathSegments(parsed), value);
  context.settings.save(toSettingValues(next));
}

export function createPluginFormDrafts(): PluginUiContext['formDrafts'] {
  return reactive({ values: new Map<string, JsonObject>(), invalid: new Set<string>(), saving: false });
}

export function canSaveForms(context: PluginUiContext, key?: string): boolean {
  const { state } = context.settings;
  const { invalid, saving } = context.formDrafts;
  if (!state || state.schema.readOnly === true || saving) return false;
  return key === undefined ? invalid.size === 0 : !invalid.has(key);
}

/** A page action saves every form together. A form's own button only commits its edits. */
export async function saveFormDrafts(context: PluginUiContext, key?: string): Promise<void> {
  if (!canSaveForms(context, key)) return;
  const drafts = context.formDrafts;
  const keys = key === undefined ? [...drafts.values.keys()].sort() : [key];
  const submitted = new Map(keys.map(name => [name, drafts.values.get(name)]));
  let merged: JsonObject = { ...context.settings.state?.values };
  for (const patch of submitted.values()) merged = { ...merged, ...patch };
  drafts.saving = true;
  try {
    const success = await context.settings.save(toSettingValues(merged));
    if (success) {
      // Keep any edits made after the request began.
      for (const [name, patch] of submitted) {
        if (drafts.values.get(name) === patch) drafts.values.delete(name);
      }
    }
  } finally {
    drafts.saving = false;
  }
}

export function runAction(context: PluginUiContext, action: PluginUiAction): void | Promise<void | PluginActionOutcome> {
  switch (action.type) {
    case 'save-settings':
      return saveFormDrafts(context);
    case 'plugin-action':
      return context.actions.execute(action.actionType, toSettingValues(action.config ?? {}));
    case 'refresh-source':
      context.options.get(action.source, true);
      return;
    case 'test-connection':
      context.connection.test();
      return;
    case 'open-media-picker': {
      const target = action.target ? parseBinding(action.target) : undefined;
      if (!context.media.pick || !target || target.scope !== 'settings' || !canSaveForms(context)) return;
      context.media.pick({ title: context.pluginName }, (selection, error) => {
        if (error || selection?.type !== 'file' || !canSaveForms(context)) return;
        const next = writeSettingsPath(context.settings.state?.values ?? {}, settingsPathSegments(target), selection.file.path);
        context.settings.save(toSettingValues(next));
      });
    }
  }
}

export function formNodes(node: PluginUiNode): PluginUiNode[] {
  if (node.type === 'stack' || node.type === 'card') return node.children.flatMap(formNodes);
  return node.type === 'form' ? [node] : [];
}

export function childNodes(node: PluginUiNode): PluginUiNode[] {
  return node.type === 'stack' || node.type === 'card' ? node.children : [node];
}
