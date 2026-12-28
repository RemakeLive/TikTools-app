<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue';
import { useMediaQuery } from '@/shared/composables/media-query.ts';
import BaseEmptyState from '../empty-state/BaseEmptyState.vue';
import IconSearch from '../icon/icons/IconSearch.vue';
import BaseTextField from '../text-field/BaseTextField.vue';

defineProps<{ searchLabel: string; emptyLabel: string; empty: boolean }>();
const query = defineModel<string>('query', { required: true });
const search = useTemplateRef('search');
const results = useTemplateRef<HTMLDivElement>('results');
const keyboard = useMediaQuery('(pointer: fine)');

onMounted(() => {
  results.value?.querySelector<HTMLButtonElement>('[data-restore-focus] button:not([disabled])')?.focus();
});

function navigate(event: KeyboardEvent): void {
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const rows = Array.from(results.value?.querySelectorAll<HTMLButtonElement>('.template-row:not([disabled])') ?? []);
  if (!rows.length) return;
  const index = rows.findIndex(row => row === event.target);
  if (index < 0 && !(event.target instanceof HTMLInputElement)) return;
  event.preventDefault();
  if (index === 0 && event.key === 'ArrowUp') search.value?.focus();
  else if (event.key === 'ArrowUp') rows.at(index < 0 ? -1 : index - 1)?.focus();
  else rows[index + 1]?.focus();
}
</script>

<template>
  <div class="template-picker" @keydown="navigate">
    <BaseTextField
      ref="search"
      v-model="query"
      type="search"
      class="template-picker__search"
      :autofocus="keyboard"
      :placeholder="searchLabel"
      :aria-label="searchLabel"
    >
      <template #prefix><IconSearch /></template>
    </BaseTextField>
    <slot name="notice" />
    <div ref="results" class="template-picker__results">
      <BaseEmptyState v-if="empty" inline role="status" :title="emptyLabel" />
      <slot v-else />
    </div>
  </div>
</template>
