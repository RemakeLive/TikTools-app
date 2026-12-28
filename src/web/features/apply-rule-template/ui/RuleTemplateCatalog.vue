<script setup lang="ts">
import TemplatePicker from '@/shared/ui/template-row/TemplatePicker.vue';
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
import { pluginIcon } from '@/shared/ui/icon/plugin-icon-registry.ts';
import IconZap from '@/shared/ui/icon/icons/IconZap.vue';
const props = defineProps<{ snapshot: BehaviorSnapshot; customTemplates: readonly RuleTemplate[]; customError?: string | null; restore?: RuleTemplate | null }>();
const emit = defineEmits<{ configure: [template: RuleTemplate] }>();
const query = defineModel<string>('query', { default: '' });
const { t } = useI18n();
const { triggerName } = useAutomationText();
const templates = computed(() => [...snapshotRuleTemplates(props.snapshot), ...props.customTemplates]);
const availableTypes = computed(() => availableActionTypeIds(props.snapshot.plugins, props.snapshot.actionTypes));
const knownTriggers = computed(() => [...V1_EVENT_INPUT_TYPES, ...(props.snapshot.eventTypes ?? []).map((entry) => entry.type)]);
const entries = computed(() =>
  templates.value
    .map(template => ({ template, trigger: triggerName(template.event.trigger, props.snapshot.eventTypes ?? []) }))
    .filter(({ template, trigger }) => matchesQuery(
      query.value, localizedText(template.title), localizedText(template.description), template.event.trigger, trigger,
    ))
    .map(({ template, trigger }) => {
      const requirements = missingRuleTemplateRequirements(template, availableTypes.value, knownTriggers.value);
      const missing = requirements.missingTypeIds.map(id => localizedText({
        i18key: 'automation.action.' + id + '.title',
        default: id === 'core.points' ? t('automations.builtinTemplates.paramPoints') : id,
      }));
      const problems = [
        ...(missing.length ? [t('automations.templates.requires', { name: missing.join(', ') })] : []),
        ...(requirements.unknownTrigger ? [t('automations.templates.unknownTrigger', { name: template.event.trigger })] : []),
      ];
      return { template, problems, trigger };
    })
    .sort((a, b) => Number(Boolean(a.problems.length)) - Number(Boolean(b.problems.length))),
);
</script>

<template>
  <TemplatePicker
    v-model:query="query"
    :search-label="t('automations.templates.search')"
    :empty-label="t('automations.templates.empty')"
    :empty="!entries.length"
  >
    <template #notice>
      <BaseAlert v-if="customError" inline :title="customError" />
    </template>
    <ul class="template-picker__list" :aria-label="t('automations.templates.lead')">
      <TemplateRow
        v-for="entry in entries"
        :key="(entry.template.custom ? 'custom-' : 'builtin-') + entry.template.id"
        :data-restore-focus="restore?.id === entry.template.id && restore.custom === entry.template.custom ? '' : undefined"
        button-class="rule-templates__card"
        :icon="pluginIcon(entry.template.icon)"
        :label="localizedText(entry.template.title)"
        :description="localizedText(entry.template.description)"
        :disabled="entry.problems.length > 0"
        @open="emit('configure', entry.template)"
      >
        <template v-if="entry.template.custom" #badge>
          <Badge>{{ t('automations.templates.imported') }}</Badge>
        </template>
        <span class="rule-templates__trigger"><IconZap :size="14" aria-hidden="true" />{{ entry.trigger }}</span>
        <span v-for="problem in entry.problems" :key="problem" class="rule-templates__problem">{{ problem }}</span>
      </TemplateRow>
    </ul>
  </TemplatePicker>
</template>
