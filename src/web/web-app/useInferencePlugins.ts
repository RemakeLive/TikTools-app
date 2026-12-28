import { computed, ref, shallowRef, type Ref } from 'vue';
import type { Manifest } from '@tiktools/browser-inference/models';
import type { CloudRecord, WebBackendClient } from './api/backend-client.ts';
import { WebBackendError } from './api/backend-client.ts';
import type { HostedAutomation } from './hosted-automation.ts';
import type { WebAppCopy } from './copy.ts';
import { inferenceEngine } from './inference-engine.ts';
import { engineFor, providers, selection, selectionId, type Extensions } from './inference-plugins.ts';

interface PluginHost {
  client: Pick<WebBackendClient, 'putDocument'>;
  owner(): HostedAutomation | undefined;
  installed: Set<string>;
  records: Ref<CloudRecord[]>;
  refresh(): Promise<unknown>;
  copy: Readonly<Ref<WebAppCopy>>;
}

export function useInferencePlugins(host: PluginHost) {
  const busy = ref(false);
  const error = ref('');
  const active = shallowRef<Manifest>();
  const engines = { speech: inferenceEngine('speech'), moderation: inferenceEngine('moderation') };
  const extensions: Extensions = {
    enabled: id => host.installed.has(id),
    play: (text, lang, signal) => engines.speech.state.ready ? engines.speech.play(text, lang, signal) : undefined,
    classify: text => engines.moderation.state.ready ? engines.moderation.classify(text) : undefined,
  };
  const record = (plugin: Manifest) => host.records.value.find(row => row.id === selectionId(plugin));
  function restore() {
    for (const plugin of providers) {
      const row = record(plugin);
      try {
        if (row && selection(plugin, row)) host.installed.add(plugin.id);
      } catch {
        error.value = host.copy.value.cloud.invalid;
      }
    }
  }
  function open(id: string) {
    active.value = providers.find(plugin => plugin.id === id && host.installed.has(id));
  }

  async function change(id: string, enabled: boolean) {
    const plugin = providers.find(item => item.id === id);
    const owner = host.owner();
    if (!plugin || !owner || busy.value || enabled === host.installed.has(id)) return;
    if (!enabled && owner.rules.actions.some(action => action.typeId === plugin.webAction && action.enabled)) {
      error.value = host.copy.value.inference.used;
      return;
    }
    busy.value = true;
    error.value = '';
    try {
      const row = record(plugin);
      if (row) selection(plugin, row);
      const name = selectionId(plugin);
      const saved = await host.client.putDocument(name, row?.revision ?? 0, {
        schema: 'plugin-selection/v1', plugin_id: id, version: plugin.version, enabled,
      });
      if (owner !== host.owner()) return;
      if (selection(plugin, saved) !== enabled || saved.revision <= (row?.revision ?? 0)) throw Error('Invalid confirmation');
      host.records.value = [...host.records.value.filter(item => item.id !== name), saved];
      if (enabled) host.installed.add(id);
      else {
        host.installed.delete(id);
        owner.cancelPending();
        engines[engineFor(plugin)].unload();
      }
      open(id);
      await host.refresh();
    } catch (issue) {
      if (owner === host.owner()) error.value = issue instanceof WebBackendError && issue.status === 409
        ? host.copy.value.cloud.conflict : host.copy.value.cloud.failed;
    } finally {
      if (owner === host.owner()) busy.value = false;
    }
  }

  function reset() {
    for (const engine of Object.values(engines)) engine.unload();
    busy.value = false;
    active.value = undefined;
    error.value = '';
  }
  return {
    active, extensions, engines, busy, error, open, restore, change, reset,
    neuralSpeech: computed(() => engines.speech.state.ready),
  };
}
