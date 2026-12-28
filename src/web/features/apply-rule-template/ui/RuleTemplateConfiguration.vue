<script setup lang="ts">
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import { computed, onBeforeUnmount, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { JsonObject } from '@automation/types.ts';
import type { ActionOptionItem, GiftCatalogEntry } from '@shared/messages.ts';
import { SOLE_PARAMS_PATTERN } from '@/entities/rule-template/lib/template-spans.ts';
import type { RuleTemplate } from '@/entities/rule-template/lib/rule-templates.ts';
import { fieldOptionsFor, optionContext, optionContextSignature } from '@/entities/plugin/lib/plugin-options.ts';
import { normalizeOptionsFrom, optionFields } from '@automation/plugins/declarative.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import BaseFormGrid from '@/shared/ui/form/BaseFormGrid.vue';
import BaseFormRow from '@/shared/ui/form/BaseFormRow.vue';
import BaseGroupBox from '@/shared/ui/group-box/BaseGroupBox.vue';
import BaseSchemaForm from '@/shared/ui/schema-form/BaseSchemaForm.vue';
import type { SchemaDraftErrors } from '@/shared/ui/schema-form/lib/use-schema-draft.ts';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
const props = withDefaults(
  defineProps<{
    selected: RuleTemplate;
    fieldId: string;
    error: string;
    gifts?: readonly GiftCatalogEntry[];
    actionOptions?: Readonly<Record<string, readonly ActionOptionItem[]>>;
    loadOptions?: (source: string, context?: JsonObject) => void;
  }>(),
  { gifts: () => [], actionOptions: () => ({}), loadOptions: undefined },
);
const eventName = defineModel<string>('eventName', { required: true });
const actionNames = defineModel<string[]>('actionNames', { required: true });
const params = defineModel<JsonObject>('params', { required: true });
const emit = defineEmits<{ draftErrors: [errors: SchemaDraftErrors] }>();
const { t } = useI18n();

// Only offer gifts for whole parameters compared to a gift name. A parameter
// embedded in a message or bound to a plugin source keeps its original editor.
const giftFields = computed(() => {
  const keys = new Set<string>();
  const { event, params } = props.selected;
  const properties = params?.properties;
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return keys;
  for (const filter of event.filters) {
    if (filter.path !== 'event.data.giftName' || filter.operator !== 'eq' || typeof filter.value !== 'string') continue;
    const key = SOLE_PARAMS_PATTERN.exec(filter.value)?.[1];
    if (!key || !Object.hasOwn(properties, key)) continue;
    const property = properties[key];
    if (!property || typeof property !== 'object' || Array.isArray(property)) continue;
    if (property.type === 'string' && !property.enum && !normalizeOptionsFrom(property.optionsFrom)) keys.add(key);
  }
  return keys;
});

/** Template params may point at a plugin option source (`optionsFrom` on the
 * property schema) so they render the same live selects as the action
 * editor instead of asking the user to retype plugin-managed values. */
const paramUiHints = computed<JsonObject>(() => {
  const properties = props.selected.params?.properties;
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return {};
  const fields: JsonObject = {};
  for (const [key, property] of Object.entries(properties)) {
    if (!property || typeof property !== 'object' || Array.isArray(property)) continue;
    const source = normalizeOptionsFrom(property.optionsFrom);
    if (source) fields[key] = { optionsFrom: source };
    else if (giftFields.value.has(key)) {
      fields[key] = {
        placeholder: t('automations.pickers.giftSearch'),
        picker: 'gift',
      };
    }
  }
  return { fields };
});
const paramFieldOptions = computed(() => {
  const options = fieldOptionsFor(paramUiHints.value, props.actionOptions);
  for (const key of giftFields.value) {
    options[key] = props.gifts.map(gift => ({
      value: gift.name,
      label: gift.name,
      meta: { iconUrl: gift.iconUrl, diamondCount: gift.diamondCount },
    }));
  }
  return options;
});
const paramSources = computed(() => [...new Set(optionFields(paramUiHints.value).map((field) => field.source))]);
// Params double as the option context: `optionSources.*.params` templates
// like `{{ config.provider }}` resolve against them, so sibling param edits
// refetch dependent selects (debounced; the host cache dedupes repeats).
const paramContext = computed(() => optionContext(params.value));
const paramContextSig = computed(() => optionContextSignature(paramContext.value));
let optionsTimer: ReturnType<typeof setTimeout> | undefined;
watch([paramSources, paramContextSig], () => {
  if (optionsTimer) clearTimeout(optionsTimer);
  optionsTimer = setTimeout(() => {
    for (const source of paramSources.value) props.loadOptions?.(source, paramContext.value);
  }, 300);
}, { immediate: true });
onBeforeUnmount(() => {
  if (optionsTimer) clearTimeout(optionsTimer);
});
</script>

<template>
  <p class="rule-templates__lead">
    {{ localizedText(selected.description) }}
  </p>
  <BaseFormGrid>
    <BaseFormRow
      :for="`${fieldId}-event`"
      :label="t('automations.templates.eventName')"
    >
      <BaseTextField
        :id="`${fieldId}-event`"
        autofocus
        v-model="eventName"
      />
    </BaseFormRow>
    <BaseFormRow
      v-for="(action, index) in selected.actions"
      :key="`${action.typeId}-${index}`"
      :for="`${fieldId}-action-${index}`"
      :label="selected.actions.length > 1 ? t('automations.templates.actionNameOf', { name: action.typeId }) : t('automations.templates.actionName')"
    >
      <BaseTextField
        :id="`${fieldId}-action-${index}`"
        :model-value="actionNames[index]"
        @update:model-value="actionNames = actionNames.map((name, i) => i === index ? $event : name)"
      />
    </BaseFormRow>
  </BaseFormGrid>
  <BaseGroupBox
    v-if="selected.params"
    class="rule-templates__params"
    :title="t('automations.templates.options')"
  >
    <BaseSchemaForm
      v-model="params"
      :schema="selected.params"
      :ui-hints="paramUiHints"
      :field-options="paramFieldOptions"
      @draft-errors="emit('draftErrors', $event)"
    />
  </BaseGroupBox>
  <BaseAlert
    v-if="error"
    class="rule-templates__error"
    inline
    :title="error"
  />
  <p class="rule-templates__muted">
    {{ t('automations.templates.reviewHint') }}
  </p>
</template>
