<script setup lang="ts">
import { computed, shallowRef, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { applyConditionTemplate, validConditionTemplateAnswers, type ConditionTemplate } from '@automation/behavior/condition-templates.ts';
import type { ConditionMatchMode, EventFilter } from '@automation/behavior/types.ts';
import { matchesQuery } from '@/entities/automation/lib/automation-records.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import BaseFormGrid from '@/shared/ui/form/BaseFormGrid.vue';
import BaseFormRow from '@/shared/ui/form/BaseFormRow.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import BaseSearchSelect from '@/shared/ui/search-select/BaseSearchSelect.vue';
import type { SearchOption } from '@/shared/ui/search-select/search-option.ts';
import IconSearch from '@/shared/ui/icon/icons/IconSearch.vue';

const props = defineProps<{
  trigger: string;
  eventId: string;
  templates: readonly ConditionTemplate[];
  gifts: readonly SearchOption[];
  viewers: readonly SearchOption[];
}>();

const emit = defineEmits<{ apply: [patch: { filters: EventFilter[]; anyOf: undefined; matchMode: ConditionMatchMode }] }>();
const open = defineModel<boolean>('open', { default: false });
const { t } = useI18n();
const id = useId();
const query = ref('');
const selected = shallowRef<ConditionTemplate | null>(null);
const answers = ref<Record<string, string>>({});
const params = computed(() => selected.value?.params ?? []);
const entries = computed(() => props.templates.filter(template =>
  matchesQuery(query.value, localizedText(template.title), template.description ? localizedText(template.description) : '')));
const valid = computed(() => selected.value !== null && validConditionTemplateAnswers(selected.value, answers.value));

function resetSelection(): void { selected.value = null; answers.value = {}; }
watch(open, () => { query.value = ''; resetSelection(); });
watch([() => props.trigger, () => props.eventId], () => { open.value = false; resetSelection(); }, { flush: 'sync' });
function select(template: ConditionTemplate): void {
  selected.value = template;
  answers.value = Object.fromEntries((template.params ?? []).map(param => [param.key, param.default]));
}
function apply(): void {
  const template = selected.value;
  if (!template || !valid.value || !props.templates.some(entry => entry.id === template.id)) return;
  emit('apply', { filters: applyConditionTemplate(template, answers.value), anyOf: undefined, matchMode: template.matchMode ?? 'and' });
  open.value = false;
}
</script>

<template>
  <BaseDialog
    v-model:open="open"
    :title="selected ? t('automations.conditions.configure', { title: localizedText(selected.title) }) : t('automations.conditions.templatesTitle')"
    :width="540"
  >
    <p class="condition-template__lead">{{ t('automations.conditions.templatesLead') }}</p>
    <template v-if="!selected">
      <BaseTextField
        v-model="query"
        type="search"
        :placeholder="t('automations.templates.search')"
        :aria-label="t('automations.templates.search')"
      ><template #prefix><IconSearch /></template></BaseTextField>
      <BaseEmptyState v-if="!entries.length" inline role="none" :title="t('automations.conditions.templatesEmpty')" />
      <div class="condition-template__grid">
        <BaseButton v-for="template in entries" :key="template.id" variant="ghost" class="condition-template__card"
          :aria-label="localizedText(template.title)" @click="select(template)">
          <span class="condition-template__title">{{ localizedText(template.title) }}</span>
          <span v-if="template.description" class="condition-template__description">{{ localizedText(template.description) }}</span>
        </BaseButton>
      </div>
    </template>
    <template v-else>
      <p v-if="selected.description">{{ localizedText(selected.description) }}</p>
      <BaseFormGrid>
        <BaseFormRow v-for="param in params" :key="param.key" :for="`${id}-${param.key}`" :label="localizedText(param.label)"
          :hint="param.hint ? localizedText(param.hint) : undefined" required>
          <BaseSearchSelect v-if="param.kind === 'gift' || param.kind === 'user'"
            :id="`${id}-${param.key}`" v-model="answers[param.key]" :options="param.kind === 'gift' ? gifts : viewers" allow-custom />
          <BaseTextField v-else :id="`${id}-${param.key}`" v-model="answers[param.key]"
            :inputmode="param.kind === 'number' ? (param.step === 1 ? 'numeric' : 'decimal') : undefined" :placeholder="param.default" />
        </BaseFormRow>
      </BaseFormGrid>
      <p v-if="!valid" role="status">{{ t('automations.conditionPresets.invalid') }}</p>
    </template>
    <template #footer>
      <BaseButton v-if="selected" @click="resetSelection">{{ t('automations.templates.back') }}</BaseButton>
      <BaseButton v-if="selected" variant="primary" :disabled="!valid" @click="apply">{{ t('automations.conditions.apply') }}</BaseButton>
      <BaseButton @click="open = false">{{ t('common.cancel') }}</BaseButton>
    </template>
  </BaseDialog>
</template>
