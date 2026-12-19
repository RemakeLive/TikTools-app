<script setup lang="ts">
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import { SchemaRenderer, type SchemaNode } from '@remakelive/ui/advanced';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { JsonObject } from '../../../../automation/types.ts';
import type { PluginUiNode } from '../../../../plugin-ui/index.ts';
import { fieldOptionsFor } from '@/entities/plugin/lib/plugin-options.ts';
import { canSaveForms, readBinding, runAction, saveFormDrafts, writeBinding } from '@/entities/plugin/lib/plugin-ui-runtime.ts';
import type { PluginUiContext } from '@/entities/plugin/model/plugin-ui-context.ts';
import type { PluginActionOutcome } from '@/entities/plugin/model/plugins-state.ts';
import PluginConnectionEditor from '@/features/configure-plugin-connection/ui/PluginConnectionEditor.vue';
import PluginActionStatus from './PluginActionStatus.vue';
import { PLUGIN_NODE_CLASSES } from './plugin-node-classes.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseGroupBox from '@/shared/ui/group-box/BaseGroupBox.vue';
import { jsonEqual } from '@/shared/ui/json/json-diff.ts';
import { portableHints, usePortableSchema } from '@/shared/ui/schema-form/lib/remake-schema.ts';
import { scalarDefaultSchema, withSchemaDefaults } from '@/shared/ui/schema-form/lib/schema-fields.ts';

defineOptions({ name: 'PluginUiNode' });

const props = defineProps<{
  node: PluginUiNode;
  context: PluginUiContext;
  nodeKey: string;
}>();

const { t } = useI18n();
const adapter = usePortableSchema();

type ActionFeedback = { busy: boolean; outcome?: PluginActionOutcome };
const actionFeedback = ref<Record<string, ActionFeedback>>({});

const title = computed(() => {
  const node = props.node;
  return node.title ? localizedText(node.title) : node.label ? localizedText(node.label) : '';
});
const custom = computed(() => props.context.customNodes[props.node.type]);
const children = computed(() => (props.node.type === 'stack' || props.node.type === 'card' ? props.node.children : []));
type ChildEntry = { node: PluginUiNode; index: number };
type ChildItem = { key: string; buttons: boolean; node: ChildEntry; entries: ChildEntry[] };
const childItems = computed<ChildItem[]>(() => {
  const items: ChildItem[] = [];
  let index = 0;
  while (index < children.value.length) {
    const child = children.value[index];
    if (!child) break;
    if (child.type !== 'button') {
      items.push({ key: `node-${index}`, buttons: false, node: { node: child, index }, entries: [{ node: child, index }] });
      index += 1;
      continue;
    }
    const first = { node: child, index };
    const entries: ChildEntry[] = [first];
    const start = index;
    index += 1;
    while (index < children.value.length) {
      const button = children.value[index];
      if (!button || button.type !== 'button') break;
      entries.push({ node: button, index });
      index += 1;
    }
    items.push({ key: `buttons-${start}-${index}`, buttons: true, node: first, entries });
  }
  return items;
});

function pluginNodeKey(value: unknown): string | undefined {
  if (value === null || typeof value !== 'object' || !('key' in value)) return undefined;
  const key = Reflect.get(value, 'key');
  return typeof key === 'string' && key !== '' ? key : undefined;
}

const formSchema = computed(() => {
  if (props.node.type !== 'form') return undefined;
  const schema = props.node.schema ?? props.context.settings.state?.schema;
  return schema && scalarDefaultSchema(schema);
});
const formHints = computed(() => portableHints(props.node.type === 'form' ? props.node.uiHints ?? props.context.settings.state?.uiHints : undefined));
const fieldOptions = computed(() => adapter.fieldOptions(fieldOptionsFor(formHints.value, props.context.options.values)));
const stored = computed(() => withSchemaDefaults(props.context.settings.state?.values ?? {}, formSchema.value, formHints.value));
const formValues = computed<JsonObject>({
  get: () => ({ ...stored.value, ...props.context.formDrafts.values.get(props.nodeKey) }),
  set(next) {
    // Multiple forms can edit disjoint fields in the same settings document.
    // Only retain changes, so a later form cannot overwrite a sibling's draft.
    const changed = Object.entries(next).filter(([key, value]) => !jsonEqual(stored.value[key], value));
    props.context.formDrafts.values.set(props.nodeKey, Object.fromEntries(changed));
  },
});
const formDisabled = computed(() => !props.context.settings.state || props.context.formDrafts.saving
  || props.context.settings.state.schema.readOnly === true || formSchema.value?.readOnly === true);

function setFormValidity(valid: boolean): void {
  const { invalid } = props.context.formDrafts;
  if (valid) invalid.delete(props.nodeKey);
  else invalid.add(props.nodeKey);
}

// Forget local state when a form disappears or this instance is rebound.
watch([() => props.context.formDrafts, () => props.nodeKey, () => Boolean(formSchema.value)], ([drafts, key, hasForm], _, onCleanup) => {
  if (!hasForm) return;
  onCleanup(() => {
    drafts.invalid.delete(key);
    drafts.values.delete(key);
  });
}, { immediate: true });

const selectOptions = computed(() => {
  const node = props.node;
  if (node.type !== 'select') return [];
  const fromSource = node.optionsFrom ? (props.context.options.values[node.optionsFrom] ?? []) : [];
  if (fromSource.length) return fromSource.map((option) => ({ value: option.value, label: option.label || option.value }));
  return (node.options ?? []).map((option) => ({ value: option.value, label: localizedText(option.label) || option.value }));
});
const listOptions = computed(() => (props.node.type === 'list' ? (props.context.options.values[props.node.optionsFrom] ?? []) : []));
const listError = computed(() => (props.node.type === 'list' ? props.context.options.errors[props.node.optionsFrom] : undefined));
// The renderer binds literal names. Keep dotted plugin paths inside the
// host resolver so source bindings cannot accidentally become writable.
const controlValues = computed<JsonObject>({
  get: () => ({ value: 'bind' in props.node ? readBinding(props.context, props.node.bind) : undefined }),
  set({ value }) {
    if (!('bind' in props.node)) return;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      writeBinding(props.context, props.node.bind, value);
    }
  },
});
const control = computed<SchemaNode | undefined>(() => {
  const node = props.node;
  if (node.type === 'separator') return { type: 'separator' };
  if (!('bind' in node)) return undefined;
  const label = (node.label && localizedText(node.label)) || title.value || node.bind;
  const settings = node.bind.startsWith('settings.');
  const disabled = node.bind.startsWith('source.') || (settings && !canSaveForms(props.context));
  const base = { label, bind: 'value', disabled };
  if (node.type === 'select') return { ...base, type: node.type, options: selectOptions.value };
  if (node.type === 'range') return { ...base, type: node.type, min: node.min ?? 0, max: node.max ?? 1, step: node.step ?? 0.01 };
  return { ...base, type: node.type };
});

function actionKey(node: PluginUiNode): string {
  if (node.type !== 'button') return '';
  return node.action.type === 'plugin-action' ? node.action.actionType : node.action.type;
}

function feedbackFor(node: PluginUiNode): ActionFeedback | undefined {
  return actionFeedback.value[actionKey(node)];
}

function isActionDisabled(node: PluginUiNode): boolean {
  if (node.type !== 'button') return false;
  if (feedbackFor(node)?.busy) return true;
  if ((node.action.type === 'save-settings' || node.action.type === 'open-media-picker') && !canSaveForms(props.context)) return true;
  if (!node.disabledWhen) return false;
  const value = readBinding(props.context, node.disabledWhen.bind);
  return typeof value === 'string' && node.disabledWhen.values.includes(value);
}

async function pressNode(node: PluginUiNode): Promise<void> {
  if (node.type !== 'button' || isActionDisabled(node)) return;
  const key = actionKey(node);
  actionFeedback.value = { ...actionFeedback.value, [key]: { busy: true } };
  try {
    const outcome = await runAction(props.context, node.action);
    actionFeedback.value = { ...actionFeedback.value, [key]: { busy: false, outcome: outcome ?? undefined } };
  } catch {
    actionFeedback.value = { ...actionFeedback.value, [key]: { busy: false } };
  }
}

function feedbackText(node: PluginUiNode): string {
  const feedback = feedbackFor(node);
  if (!feedback) return '';
  if (feedback.busy) return t('plugins.page.working');
  return feedback.outcome?.error ?? feedback.outcome?.summary ?? '';
}

function statusToneClass(tone: string | undefined): string {
  if (tone === 'ok') return PLUGIN_NODE_CLASSES.statusOk;
  if (tone === 'error') return PLUGIN_NODE_CLASSES.statusError;
  return '';
}

function actionSchema(node: PluginUiNode): SchemaNode {
  if (node.type !== 'button') return { type: 'separator' };
  const action = actionKey(node);
  const label = (node.title && localizedText(node.title)) || (node.label && localizedText(node.label)) || action;
  return { type: 'button', label, action, variant: node.variant, disabled: isActionDisabled(node) };
}
</script>

<template>
  <div
    v-if="node.type === 'stack'"
    class="ui-plugin-node-stack"
    :data-plugin-node="node.key"
  >
    <template
      v-for="item in childItems"
      :key="item.key"
    >
      <div
        v-if="item.buttons"
        class="ui-plugin-node-actions"
      >
        <template
          v-for="entry in item.entries"
          :key="entry.index"
        >
          <SchemaRenderer
            :model-value="{}"
            :schema="actionSchema(entry.node)"
            :data-plugin-node="entry.node.key"
            @action="pressNode(entry.node)"
          />
          <BaseAlert
            v-if="feedbackText(entry.node)"
            class="ui-plugin-node-action-feedback"
            :class="{ 'ui-plugin-node-action-feedback-error': feedbackFor(entry.node)?.outcome?.ok === false }"
            inline
            tone="info"
            :title="feedbackText(entry.node)"
          />
        </template>
      </div>
      <PluginUiNode
        v-else
        :node="item.node.node"
        :context="context"
        :node-key="`${nodeKey}/${item.node.index}`"
      />
    </template>
  </div>
  <BaseGroupBox
    v-else-if="node.type === 'card'"
    :title="title"
    :data-plugin-node="node.key"
  >
    <!-- A card is a titled stack: draw its children through the stack branch instead of repeating it. -->
    <PluginUiNode
      :node="{ type: 'stack', children: node.children }"
      :context="context"
      :node-key="`${nodeKey}/body`"
    />
  </BaseGroupBox>
  <section
    v-else-if="node.type === 'text'"
    :class="PLUGIN_NODE_CLASSES.text"
    :data-plugin-node="node.key"
  >
    <h3
      v-if="title"
      class="ui-plugin-node-heading"
    >
      {{ title }}
    </h3>
    <p :class="PLUGIN_NODE_CLASSES.copy">{{ localizedText(node.text) }}</p>
  </section>
  <p
    v-else-if="node.type === 'status'"
    :class="[PLUGIN_NODE_CLASSES.status, statusToneClass(node.tone)]"
    role="status"
    :data-plugin-node="node.key"
  >
    {{ localizedText(node.text) }}
  </p>
  <SchemaRenderer
    v-else-if="control"
    v-model="controlValues"
    :schema="control"
    :data-plugin-node="node.key"
  />
  <section
    v-else-if="node.type === 'form'"
    class="ui-plugin-node-form"
    :data-plugin-node="node.key"
  >
    <h3
      v-if="title"
      class="ui-plugin-node-heading"
    >
      {{ title }}
    </h3>
    <template v-if="formSchema">
      <SchemaRenderer
        v-model="formValues"
        :schema="{ type: 'form', schema: formSchema, uiHints: formHints }"
        :options="fieldOptions"
        :disabled="formDisabled"
        :open-media-picker="context.media.pick"
        @validity-change="setFormValidity"
      />
      <div class="ui-plugin-node-actions">
        <BaseButton
          variant="primary"
          size="sm"
          :disabled="formDisabled || !canSaveForms(context, nodeKey)"
          @click="saveFormDrafts(context, nodeKey)"
        >
          {{ t('plugins.page.save') }}
        </BaseButton>
      </div>
    </template>
  </section>
  <PluginConnectionEditor
    v-else-if="node.type === 'connection'"
    :plugin-id="context.pluginId"
    :plugin-name="context.pluginName"
    :settings="context.settings.state"
    :connection="context.connection.state"
    :action-options="context.options.values"
    :open-media-picker="context.media.pick"
    :supports-token-import="context.provisioning.supportsImport"
    :supports-token-discovery="context.provisioning.supportsDiscovery"
    :supports-provisioning="context.provisioning.supported"
    :provision-state="context.provisioning.state"
    @load-settings="context.settings.get()"
    @load-options="context.options.get($event)"
    @save="(_id, values) => context.settings.save(values)"
    @test="context.connection.test()"
    @import-token="(_id, options) => context.provisioning.importToken(options)"
    :data-plugin-node="node.key"
    @provision="(_id, username, password) => context.provisioning.provision(username, password)"
  />
  <PluginActionStatus
    v-else-if="node.type === 'action-status'"
    :node="node"
    :context="context"
    :data-plugin-node="node.key"
  />
  <section
    v-else-if="node.type === 'list'"
    class="ui-plugin-node-list"
    :data-plugin-node="node.key"
  >
    <h3
      v-if="title"
      class="ui-plugin-node-heading"
    >
      {{ title }}
    </h3>
    <p
      v-if="listError"
      :class="[PLUGIN_NODE_CLASSES.status, PLUGIN_NODE_CLASSES.statusError]"
      role="status"
    >
      {{ listError }}
    </p>
    <SchemaRenderer
      v-if="listOptions.length || !listError"
      :model-value="{}"
      :schema="{ type: 'list', options: listOptions }"
    />
    <div class="ui-plugin-node-actions">
      <BaseButton
        size="sm"
        @click="context.options.get(node.optionsFrom, true)"
      >
        {{ t('plugins.page.refresh') }}
      </BaseButton>
    </div>
  </section>
  <div
    v-else-if="node.type === 'button'"
    class="ui-plugin-node-actions"
    :data-plugin-node="node.key"
  >
    <SchemaRenderer
      :model-value="{}"
      :schema="actionSchema(node)"
      @action="pressNode(node)"
    />
    <BaseAlert
      v-if="feedbackText(node)"
      class="ui-plugin-node-action-feedback"
      :class="{ 'ui-plugin-node-action-feedback-error': feedbackFor(node)?.outcome?.ok === false }"
      inline
      tone="info"
      :title="feedbackText(node)"
    />
  </div>
  <component
    :is="custom"
    v-else-if="custom"
    :node="node"
    :context="context"
    :node-key="nodeKey"
    :data-plugin-node="pluginNodeKey(node)"
  />
  <p
    v-else
    class="ui-plugin-node-muted"
    :data-plugin-node="pluginNodeKey(node)"
  >
    {{ t('plugins.page.unsupported') }}
  </p>
</template>
