<script setup lang="ts">
import { computed, nextTick, shallowRef, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { applyConditionTemplate, validConditionTemplateAnswers, type ConditionTemplate } from '@automation/behavior/condition-templates.ts';
import { CHAT_COMMAND_PREFIXES } from '@automation/behavior/chat-command.ts';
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
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import type { SearchOption } from '@/shared/ui/search-select/search-option.ts';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconCode from '@/shared/ui/icon/icons/IconCode.vue';
import IconChevronLeft from '@/shared/ui/icon/icons/IconChevronLeft.vue';
import IconGift from '@/shared/ui/icon/icons/IconGift.vue';
import IconHash from '@/shared/ui/icon/icons/IconHash.vue';
import IconShield from '@/shared/ui/icon/icons/IconShield.vue';
import IconUser from '@/shared/ui/icon/icons/IconUser.vue';
import TemplatePicker from '@/shared/ui/template-row/TemplatePicker.vue';
import TemplateRow from '@/shared/ui/template-row/TemplateRow.vue';

import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import { conditionSuggestions } from '../model/use-condition-rows.ts';

const props = defineProps<{
  samples?: readonly unknown[];
  trigger: string;
  eventId: string;
  catalogs: readonly { trigger: string; title: string; templates: readonly ConditionTemplate[] }[];
  gifts: readonly SearchOption[];
  viewers: readonly SearchOption[];
  replacesConditions: boolean;
}>();

const emit = defineEmits<{ apply: [patch: { filters: EventFilter[]; anyOf: undefined; matchMode: ConditionMatchMode }, trigger: string] }>();
const open = defineModel<boolean>('open', { default: false });
const { t } = useI18n();
const id = useId();
const hosted = useHostedWorkspace();
const query = ref('');
const browsing = ref(props.trigger);
const grouped = computed(() => props.catalogs.length > 1);
const categoryLabels = computed<Record<string, string>>(() => ({
  'live.chat': t('feed.filters.chat'),
  'live.gift': t('feed.filters.gift'),
  'live.room_notice': t('automations.conditions.kickRewards'),
  'live.subscription': t('automations.conditions.subscriptions'),
  'live.like': t('feed.filters.like'),
  'live.share': t('automations.conditions.shares'),
  'live.follow': t('feed.filters.follow'),
  'live.join': t('feed.filters.join'),
}));
const selected = shallowRef<ConditionTemplate | null>(null);
const restore = ref('');
const answers = ref<Record<string, string>>({});
const params = computed(() => selected.value?.params ?? []);
const icons = { text: IconChat, digits: IconHash, gift: IconGift, number: IconHash, user: IconUser, command: IconCode, prefix: IconHash };
const suggestions = computed(() => {
  const path = selected.value?.rows[0]?.path;
  if (!path || !['specificReward', 'minimumRewardCost', 'kickGiftAmount'].includes(selected.value?.id ?? '')) return [];
  const trigger = active.value?.trigger ?? props.trigger;
  const samples = trigger === props.trigger ? props.samples : hosted?.conditionSamples.get(trigger);
  return conditionSuggestions(path, samples ?? [], trigger).map(value => ({ value, label: value }));
});
const prefixes = CHAT_COMMAND_PREFIXES.map(value => ({ value, label: value }));
const hasPrefix = (template: ConditionTemplate) => template.rows.some(row => row.path === 'event.data.prefix');
function templateIcon(template: ConditionTemplate) {
  const kind = template.params?.[0]?.kind;
  return kind ? icons[kind] : hasPrefix(template) ? IconCode : IconShield;
}
const matches = computed(() => props.catalogs.map(group => {
  const label = categoryLabels.value[group.trigger] ?? group.title;
  const templates = group.templates.filter(template => matchesQuery(
    query.value, localizedText(template.title), localizedText(template.description),
    ...(grouped.value ? [group.title, label] : []),
    ...(hasPrefix(template) ? CHAT_COMMAND_PREFIXES : []),
    ...(template.params ?? []).map(param => localizedText(param.label)),
  ));
  return { ...group, label, templates };
}));
const active = computed(() => matches.value.find(group => group.trigger === browsing.value && group.templates.length)
  ?? matches.value.find(group => group.templates.length));
const entries = computed(() => active.value?.templates ?? []);
const valid = computed(() => selected.value !== null && validConditionTemplateAnswers(selected.value, answers.value));

function resetSelection(): void {
  selected.value = null;
  answers.value = {};
}
watch(open, () => { browsing.value = props.trigger; query.value = ''; restore.value = ''; resetSelection(); });
watch([() => props.trigger, () => props.eventId], () => { open.value = false; resetSelection(); }, { flush: 'sync' });
function select(template: ConditionTemplate): void {
  selected.value = template;
  restore.value = template.id;
  answers.value = Object.fromEntries((template.params ?? []).map(param => [param.key, param.default]));
  const next = template.params?.[0]?.key ?? 'apply';
  void nextTick(() => {
    const control = document.getElementById(`${id}-${next}`);
    (control?.querySelector<HTMLElement>('[aria-checked="true"]') ?? control)?.focus();
  });
}
function apply(): void {
  const template = selected.value;
  const group = active.value;
  if (!template || !valid.value || !group?.templates.some(entry => entry.id === template.id)) return;
  emit('apply', { filters: applyConditionTemplate(template, answers.value), anyOf: undefined, matchMode: template.matchMode ?? 'and' }, group.trigger);
  open.value = false;
}
</script>

<template>
  <BaseDialog
    v-model:open="open"
    :title="selected ? t('automations.conditions.configure', { title: localizedText(selected.title) }) : t('automations.conditions.templatesTitle')"
    :width="grouped && !selected ? 734 : 540"
    mobile-fullscreen
    class="condition-template"
  >
    <TemplatePicker
      v-if="!selected"
      v-model:query="query"
      :class="{ 'condition-template__catalog': grouped }"
      :search-label="t('automations.templates.search')"
      :empty-label="t('automations.conditions.templatesEmpty')"
      :empty="!entries.length"
    >
      <template v-if="grouped" #notice>
        <div class="condition-template__events" role="group" :aria-label="t('feed.filterLabel')">
          <BaseButton
            v-for="group in matches"
            :key="group.trigger"
            variant="ghost"
            size="sm"
            :disabled="!group.templates.length"
            :pressed="active?.trigger === group.trigger"
            :aria-label="group.label"
            :title="group.title"
            @click="browsing = group.trigger"
          >
            <span>{{ group.label }}</span>
            <span class="condition-template__count">{{ group.templates.length }}</span>
          </BaseButton>
        </div>
      </template>
      <ul class="template-picker__list" :key="active?.trigger" :aria-label="t('automations.conditions.templatesTitle')">
        <TemplateRow
          v-for="template in entries"
          :key="template.id"
          :data-restore-focus="restore === template.id ? '' : undefined"
          button-class="condition-template__card"
          :icon="templateIcon(template)"
          :label="localizedText(template.title)"
          :description="localizedText(template.description)"
          @open="select(template)"
        />
      </ul>
    </TemplatePicker>
    <div v-else class="condition-template__form">
      <BaseAlert
        v-if="grouped && active && active.trigger !== trigger"
        inline compact
        :title="t('automations.conditions.switchTrigger', { event: active.title })"
      />
      <p v-if="selected.description" class="condition-template__lead">{{ localizedText(selected.description) }}</p>
      <BaseFormGrid>
        <BaseFormRow v-for="param in params" :key="param.key" :for="`${id}-${param.key}`" :label="localizedText(param.label)"
          :group="param.kind === 'prefix'" :stacked="param.kind === 'prefix'"
          :hint="param.hint ? localizedText(param.hint) : undefined" required>
          <BaseSearchSelect v-if="suggestions.length"
            :id="`${id}-${param.key}`" v-model="answers[param.key]" :options="suggestions" allow-custom />
          <BaseSearchSelect v-else-if="param.kind === 'gift' || param.kind === 'user'"
            :id="`${id}-${param.key}`" v-model="answers[param.key]" :options="param.kind === 'gift' ? gifts : viewers" allow-custom />
          <BaseSegmented v-else-if="param.kind === 'prefix'" :id="`${id}-${param.key}`" :options="prefixes"
            :aria-label="localizedText(param.label)" :model-value="answers[param.key] ?? param.default"
            @update:model-value="answers[param.key] = $event" />
          <BaseTextField v-else :id="`${id}-${param.key}`" v-model="answers[param.key]"
            :invalid="(param.kind === 'command' || param.kind === 'digits') && !valid"
            :inputmode="param.kind === 'digits' ? 'numeric' : param.kind === 'number' ? (param.step === 1 ? 'numeric' : 'decimal') : undefined" :placeholder="param.default" />
        </BaseFormRow>
      </BaseFormGrid>
      <p v-if="!valid" role="status" class="condition-template__lead">
        {{ params[0]?.kind === 'command' ? t('automations.conditionPresets.invalidCommand') : t('automations.conditionPresets.invalid') }}
      </p>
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
