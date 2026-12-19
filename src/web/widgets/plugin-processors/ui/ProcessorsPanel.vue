<script setup lang="ts">
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import { Badge } from '@remakelive/ui';
import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginStatus } from '../../../../automation/behavior/types.ts';
import { processorStatusTone } from '@/entities/processor/lib/processors.ts';
import { useProcessorsStore } from '@/entities/processor/model/processors-store.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import IconChevronRight from '@/shared/ui/icon/icons/IconChevronRight.vue';
import IconFlow from '@/shared/ui/icon/icons/IconFlow.vue';
import { filterProcessors, processorKey } from '../lib/processor-rows.ts';

const props = defineProps<{
  plugins: readonly PluginStatus[];
  query: string;
}>();

const emit = defineEmits<{ open: [key: string] }>();

const { t } = useI18n();
const store = useProcessorsStore();
const { processors, error } = storeToRefs(store);

const rows = computed(() =>
  filterProcessors(processors.value, props.query).map((entry) => ({
    key: processorKey(entry),
    id: entry.processorId,
    plugin: pluginName(entry.pluginId),
    status: entry.status,
    tone: processorStatusTone(entry.status),
  })),
);

function pluginName(pluginId: string): string {
  const plugin = props.plugins.find((entry) => entry.descriptor.id === pluginId);
  return plugin ? localizedText(plugin.descriptor.name) : pluginId;
}

onMounted(() => void store.refresh());
</script>

<template>
  <div class="processors">
    <BaseAlert
      v-if="error"
      class="processors__error"
      inline
      :title="error"
    />
    <ul
      v-if="rows.length"
      class="processors__list"
      :aria-label="t('plugins.views.processors')"
    >
      <li
        v-for="row in rows"
        :key="row.key"
        class="processors__row"
      >
        <BaseButton
          variant="ghost"
          class="processors__open"
          @click="emit('open', row.key)"
        >
          <span class="processors__name">{{ row.id }}</span>
          <span class="processors__sub">{{ row.plugin }}</span>
        </BaseButton>
        <!-- Only a processor that is not ready needs a status; a healthy one says nothing. -->
        <Badge
          v-if="row.tone !== 'ok'"
          class="processors__status"
          :class="`processors__status--${row.tone}`"
        >{{ t(`plugins.processors.status.${row.status}`) }}</Badge>
        <IconChevronRight class="processors__chevron" />
      </li>
    </ul>
    <BaseEmptyState
      v-else-if="query.trim()"
      :title="t('plugins.processors.noMatches', { query: query.trim() })"
    />
    <BaseEmptyState
      v-else
      :title="t('plugins.processors.empty')"
      :description="t('plugins.processors.emptyHint')"
    >
      <template #icon>
        <IconFlow :size="28" />
      </template>
    </BaseEmptyState>
  </div>
</template>
