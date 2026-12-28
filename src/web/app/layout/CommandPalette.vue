<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { useHostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import type { NavigationItem } from '@/widgets/app-navigation/model/navigation-types.ts';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';

const props = defineProps<{ pages: readonly NavigationItem[] }>();
const emit = defineEmits<{ sidebar: []; guides: []; diagnostics: [] }>();
const { t, locale } = useI18n();
const router = useRouter();
const hosted = useHostedWorkspace();
const open = ref(false);
const search = useTemplateRef('search');
const query = ref('');
const index = ref(0);
const results = computed(() => {
  const term = query.value.trim().toLocaleLowerCase(locale.value);
  return [
    ...props.pages.map(page => ({ id: 'page-' + page.id, label: page.label, run: () => router.push(page.to) })),
    { id: 'sidebar', label: t('navigation.toggleSidebar'), run: () => emit('sidebar') },
    { id: 'guides', label: t('guides.catalog.button'), run: () => emit('guides') },
    ...(hosted ? [] : [{ id: 'diagnostics', label: t('diagnostics.title'), run: () => emit('diagnostics') }]),
  ].filter(item => item.label.toLocaleLowerCase(locale.value).includes(term));
});
watch(results, () => { index.value = 0; });
function show() {
  query.value = '';
  index.value = 0;
  open.value = true;
  void nextTick(() => search.value?.focus());
}
function shortcut(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k' ||
      event.defaultPrevented || event.isComposing || document.querySelector('[aria-modal="true"], dialog[open]')) return;
  event.preventDefault();
  if (!event.repeat) show();
}
async function choose(position: number) {
  const command = results.value[position];
  if (!command) return;
  open.value = false;
  await nextTick();
  await command.run();
}
function keydown(event: KeyboardEvent) {
  if (event.isComposing || !results.value.length) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    void choose(index.value);
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const count = results.value.length;
    index.value = (index.value + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
    document.getElementById('command-' + index.value)?.scrollIntoView({ block: 'nearest' });
  }
}
defineExpose({ show });
onMounted(() => window.addEventListener('keydown', shortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', shortcut));
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('settingsLayout.workspace.commands')" mobile-fullscreen>
    <BaseTextField
      ref="search" v-model="query" role="combobox" aria-expanded="true" aria-controls="command-list"
      :aria-activedescendant="results.length ? 'command-' + index : undefined"
      :aria-label="t('settingsLayout.workspace.palette')" :placeholder="t('settingsLayout.workspace.palette')"
      @keydown="keydown"
    />
    <div id="command-list" class="command-list" role="listbox" :aria-label="t('settingsLayout.workspace.commands')">
      <BaseButton
        v-for="(item, i) in results" :id="'command-' + i" :key="item.id" role="option"
        variant="ghost" tabindex="-1" :aria-selected="index === i" @click="choose(i)"
      >{{ item.label }}</BaseButton>
    </div>
    <p v-if="!results.length" role="status">{{ t('settingsLayout.workspace.empty') }}</p>
  </BaseDialog>
</template>
