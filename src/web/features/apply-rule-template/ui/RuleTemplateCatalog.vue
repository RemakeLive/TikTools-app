<script setup lang="ts">
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import { Badge } from '@remakelive/ui';
import TemplateRow from '@/shared/ui/template-row/TemplateRow.vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { V1_EVENT_INPUT_TYPES } from '@automation/contracts/events.ts';
import type { BehaviorSnapshot } from '@automation/behavior/types.ts';
import { availableActionTypeIds, matchesQuery } from '@/entities/automation/lib/automation-records.ts';
import { useAutomationText } from '@/entities/automation/model/use-automation-text.ts';
import { missingRuleTemplateRequirements, snapshotRuleTemplates, type RuleTemplate } from '@/entities/rule-template/lib/rule-templates.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { pluginIcon } from '@/shared/ui/icon/plugin-icon-registry.ts';
import IconSearch from '@/shared/ui/icon/icons/IconSearch.vue';
const props = defineProps<{ snapshot: BehaviorSnapshot; customTemplates: readonly RuleTemplate[]; customError?: string | null }>();
const emit = defineEmits<{ configure: [template: RuleTemplate] }>();
const query = defineModel<string>('query', { default: '' });
const { t } = useI18n();
const { triggerName } = useAutomationText();
const templates = computed(() => [...snapshotRuleTemplates(props.snapshot), ...props.customTemplates]);
const availableTypes = computed(() => availableActionTypeIds(props.snapshot.plugins, props.snapshot.actionTypes));
const knownTriggers = computed(() => [...V1_EVENT_INPUT_TYPES, ...(props.snapshot.eventTypes ?? []).map((entry) => entry.type)]);
const entries = computed(() =>
  templates.value
    .filter((template) =>
      matchesQuery(query.value, localizedText(template.title), localizedText(template.description), template.event.trigger),
    )
    .map((template) => {
      const requirements = missingRuleTemplateRequirements(template, availableTypes.value, knownTriggers.value);
      const missing = requirements.missingTypeIds.map(id => localizedText({
        i18key: 'automation.action.' + id + '.title',
        default: id === 'core.points' ? t('automations.builtinTemplates.paramPoints') : id,
      }));
      const problems = [
        ...(missing.length ? [t('automations.templates.requires', { name: missing.join(', ') })] : []),
        ...(requirements.unknownTrigger ? [t('automations.templates.unknownTrigger', { name: template.event.trigger })] : []),
      ];
      return { template, problems, trigger: triggerName(template.event.trigger, props.snapshot.eventTypes ?? []) };
    })
    .sort((a, b) => Number(Boolean(a.problems.length)) - Number(Boolean(b.problems.length))),
);
</script>

<template>
  <div class="rule-templates__toolbar">
    <BaseTextField
      v-model="query"
      class="rule-templates__search"
      type="search"
      :placeholder="t('automations.templates.search')"
      :aria-label="t('automations.templates.search')"
    >
      <template #prefix>
        <IconSearch />
      </template>
    </BaseTextField>
  </div>
  <BaseAlert
    v-if="customError"
    class="rule-templates__error"
    inline
    :title="customError"
  />
  <BaseEmptyState
    v-if="!entries.length"
    class="rule-templates__muted"
    inline
    role="none"
    :title="t('automations.templates.empty')"
  />
  <ul class="rule-templates__grid" :aria-label="t('automations.templates.lead')">
    <TemplateRow
      v-for="entry in entries"
      :key="`${entry.template.custom ? 'custom' : 'builtin'}-${entry.template.id}`"
      button-class="rule-templates__card"
      :icon="pluginIcon(entry.template.icon)"
      :label="localizedText(entry.template.title)"
      :description="localizedText(entry.template.description)"
      :disabled="entry.problems.length > 0"
      @open="emit('configure', entry.template)"
    >
      <template #badge>
        <Badge class="rule-templates__badge">{{ entry.trigger }}</Badge>
        <Badge v-if="entry.template.custom">{{ t('automations.templates.imported') }}</Badge>
      </template>
      <span v-for="problem in entry.problems" :key="problem" class="rule-templates__problem">{{ problem }}</span>
    </TemplateRow>
  </ul>
</template>
