<script setup lang="ts">
import { computed, nextTick, shallowRef, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { applyConditionTemplate, validConditionTemplateAnswers, type ConditionTemplate } from '@automation/behavior/condition-templates.ts';
import type { ConditionMatchMode, EventFilter } from '@automation/behavior/types.ts';
import { matchesQuery } from '@/entities/automation/lib/automation-records.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseFormGrid from '@/shared/ui/form/BaseFormGrid.vue';
import BaseFormRow from '@/shared/ui/form/BaseFormRow.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import BaseSearchSelect from '@/shared/ui/search-select/BaseSearchSelect.vue';
import type { SearchOption } from '@/shared/ui/search-select/search-option.ts';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconChevronLeft from '@/shared/ui/icon/icons/IconChevronLeft.vue';
import IconGift from '@/shared/ui/icon/icons/IconGift.vue';
import IconHash from '@/shared/ui/icon/icons/IconHash.vue';
import IconShield from '@/shared/ui/icon/icons/IconShield.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import TemplatePicker from '@/shared/ui/template-row/TemplatePicker.vue';
import TemplateRow from '@/shared/ui/template-row/TemplateRow.vue';

const props = defineProps<{
  trigger: string;
  eventId: string;
  templates: readonly ConditionTemplate[];
  gifts: readonly SearchOption[];
  viewers: readonly SearchOption[];
  replacesConditions: boolean;
}>();

const emit = defineEmits<{ apply: [patch: { filters: EventFilter[]; anyOf: undefined; matchMode: ConditionMatchMode }] }>();
const open = defineModel<boolean>('open', { default: false });
const { t } = useI18n();
const id = useId();
const query = ref('');
const selected = shallowRef<ConditionTemplate | null>(null);
const restore = ref('');
const answers = ref<Record<string, string>>({});
const params = computed(() => selected.value?.params ?? []);
const icons = { text: IconChat, gift: IconGift, number: IconHash, user: IconUser };
const entries = computed(() => props.templates.filter(template => matchesQuery(
  query.value, localizedText(template.title), localizedText(template.description),
  ...(template.params ?? []).map(param => localizedText(param.label)),
)));
const valid = computed(() => selected.value !== null && validConditionTemplateAnswers(selected.value, answers.value));

function resetSelection(): void {
  selected.value = null;
  answers.value = {};
}
watch(open, () => { query.value = ''; restore.value = ''; resetSelection(); });
watch([() => props.trigger, () => props.eventId], () => { open.value = false; resetSelection(); }, { flush: 'sync' });
function select(template: ConditionTemplate): void {
  selected.value = template;
  restore.value = template.id;
  answers.value = Object.fromEntries((template.params ?? []).map(param => [param.key, param.default]));
  const next = template.params?.[0]?.key ?? 'apply';
  void nextTick(() => document.getElementById(`${id}-${next}`)?.focus());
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
    mobile-fullscreen
    class="condition-template"
  >
    <TemplatePicker
      v-if="!selected"
      v-model:query="query"
      :search-label="t('automations.templates.search')"
      :empty-label="t('automations.conditions.templatesEmpty')"
      :empty="!entries.length"
    >
      <ul class="template-picker__list" :aria-label="t('automations.conditions.templatesTitle')">
        <TemplateRow
          v-for="template in entries"
          :key="template.id"
          :data-restore-focus="restore === template.id ? '' : undefined"
          button-class="condition-template__card"
          :icon="template.params?.[0] ? icons[template.params[0].kind] : IconShield"
          :label="localizedText(template.title)"
          :description="localizedText(template.description)"
          @open="select(template)"
        />
      </ul>
    </TemplatePicker>
    <div v-else class="condition-template__form">
      <p v-if="selected.description" class="condition-template__lead">{{ localizedText(selected.description) }}</p>
      <BaseFormGrid>
        <BaseFormRow v-for="param in params" :key="param.key" :for="`${id}-${param.key}`" :label="localizedText(param.label)"
          :hint="param.hint ? localizedText(param.hint) : undefined" required>
          <BaseSearchSelect v-if="param.kind === 'gift' || param.kind === 'user'"
            :id="`${id}-${param.key}`" v-model="answers[param.key]" :options="param.kind === 'gift' ? gifts : viewers" allow-custom />
          <BaseTextField v-else :id="`${id}-${param.key}`" v-model="answers[param.key]"
            :inputmode="param.kind === 'number' ? (param.step === 1 ? 'numeric' : 'decimal') : undefined" :placeholder="param.default" />
        </BaseFormRow>
      </BaseFormGrid>
      <p v-if="!valid" role="status" class="condition-template__lead">{{ t('automations.conditionPresets.invalid') }}</p>
      <BaseAlert v-if="replacesConditions" tone="warning" inline compact :title="t('automations.conditions.templatesLead')" />
    </div>
    <template v-if="selected" #footer-start>
      <BaseButton variant="ghost" @click="resetSelection">
        <template #icon><IconChevronLeft /></template>
        {{ t('common.back') }}
      </BaseButton>
    </template>
    <template #footer>
      <BaseButton @click="open = false">{{ t('common.cancel') }}</BaseButton>
      <BaseButton v-if="selected" :id="`${id}-apply`" variant="primary" :disabled="!valid" @click="apply">
        {{ t('automations.conditions.apply') }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>
