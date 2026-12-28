<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ActionTypeDefinition, PluginStatus } from '@automation/behavior/types.ts';
import { matchesQuery } from '@/entities/automation/lib/automation-records.ts';
import { actionTypeIcon } from '@/entities/automation/lib/action-type-icon.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import IconPuzzle from '@/shared/ui/icon/icons/IconPuzzle.vue';
import TemplatePicker from '@/shared/ui/template-row/TemplatePicker.vue';
import TemplateRow from '@/shared/ui/template-row/TemplateRow.vue';

const props = defineProps<{
  plugins: readonly PluginStatus[];
  actionTypes: readonly ActionTypeDefinition[];
  initialQuery?: string;
}>();

const emit = defineEmits<{ pick: [type: ActionTypeDefinition]; openPlugins: [] }>();
const open = defineModel<boolean>('open', { default: false });

const { t } = useI18n();
const query = ref(props.initialQuery ?? '');

const groups = computed(() => {
  const sources = [
    { id: 'builtin', title: t('automations.picker.builtin'), note: '', builtin: true },
    ...props.plugins
      .filter(plugin => plugin.installed && plugin.enabled)
      .map(({ descriptor }) => ({
        id: descriptor.id,
        title: localizedText(descriptor.name),
        note: localizedText(descriptor.dependency),
        builtin: false,
      })),
  ];
  return sources.map(group => ({
    ...group,
    types: props.actionTypes.filter(type => {
      const belongs = type.source.kind === 'plugin'
        ? !group.builtin && type.source.pluginId === group.id
        : group.builtin;
      return belongs && matchesQuery(
        query.value, type.id, type.tag ?? '', type.category ?? '', localizedText(type.title),
        localizedText(type.description), group.id, group.title,
      );
    }),
  })).filter(group => group.types.length > 0);
});

watch([open, () => props.initialQuery], ([value]) => {
  if (value) query.value = props.initialQuery ?? '';
});

function pick(type: ActionTypeDefinition): void {
  open.value = false;
  emit('pick', type);
}

function browsePlugins(): void {
  open.value = false;
  emit('openPlugins');
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('automations.picker.title')" :width="600" mobile-fullscreen>
    <TemplatePicker
      v-model:query="query"
      :search-label="t('automations.picker.search')"
      :empty-label="t('automations.picker.empty')"
      :empty="!groups.length"
    >
      <div class="type-picker__groups">
        <section
          v-for="group in groups"
          :key="group.builtin ? 'builtin' : 'plugin-' + group.id"
          class="type-picker__group"
        >
          <h3 class="type-picker__heading">
            {{ group.title }}
            <span v-if="group.note" class="type-picker__note">{{ group.note }}</span>
          </h3>
          <ul class="template-picker__list" :aria-label="group.title">
            <TemplateRow
              v-for="type in group.types"
              :key="type.id"
              button-class="type-picker__card"
              :icon="actionTypeIcon(type.id, type.icon, type.tag)"
              :label="localizedText(type.title)"
              :description="localizedText(type.description)"
              @open="pick(type)"
            />
          </ul>
        </section>
      </div>
    </TemplatePicker>
    <template #footer>
      <BaseButton @click="browsePlugins">
        <template #icon><IconPuzzle /></template>
        {{ t('automations.picker.browsePlugins') }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>
