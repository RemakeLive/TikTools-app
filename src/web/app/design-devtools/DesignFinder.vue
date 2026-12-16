<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import IconSearch from '@/shared/ui/icon/icons/IconSearch.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconCode from '@/shared/ui/icon/icons/IconCode.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import { findComponents, type DesignTarget, type FinderRow } from './selection.ts';

const props = defineProps<{ selected?: DesignTarget }>();
const list = useTemplateRef('list');
const emit = defineEmits<{ choose: [target: DesignTarget]; hover: [target?: DesignTarget] }>();
const query = defineModel<string>({ required: true });
const { t } = useI18n();
const rows = shallowRef<FinderRow[]>([]);
const limit = ref(80);
const matches = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/);
  return rows.value.filter(({ target, caption }) => {
    const text = [target.file, caption].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
});
const groups = computed(() => {
  const sorted = [...matches.value].sort((a, b) => Number(b.screen) - Number(a.screen)).slice(0, limit.value);
  return ['screen', 'shell'].map((name, i) => ({ name, items: sorted.filter(row => row.screen === (i === 0)) }));
});

let frame = 0;
let observer: MutationObserver | undefined;
onMounted(() => {
  const app = document.getElementById('app');
  if (!app) return;
  function refresh() {
    frame = 0;
    if (app) rows.value = findComponents(app);
  }
  refresh();
  if (props.selected?.uid !== undefined) {
    const position = rows.value.findIndex(row => row.target.uid === props.selected?.uid);
    limit.value = Math.max(limit.value, position + 1);
    void nextTick(() => list.value?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' }));
  }
  observer = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(refresh);
  });
  observer.observe(app, { childList: true, subtree: true, characterData: true });
});
onUnmounted(() => {
  observer?.disconnect();
  cancelAnimationFrame(frame);
  emit('hover');
});

function move(event: KeyboardEvent, offset: number) {
  const buttons = Array.from(list.value?.querySelectorAll('button') ?? []);
  if (event.target instanceof HTMLButtonElement) buttons[buttons.indexOf(event.target) + offset]?.focus();
}

function chooseFirst() {
  const first = groups.value.find(group => group.items.length)?.items[0];
  if (first) emit('choose', first.target);
}
</script>

<template>
  <BaseTextField
    v-model="query"
    type="search"
    :aria-label="t('designDevtools.find')"
    :placeholder="t('designDevtools.find')"
    @keydown.enter.prevent="chooseFirst"
    @keydown.down.prevent="list?.querySelector('button')?.focus()"
  >
    <template #prefix><IconSearch /></template>
  </BaseTextField>
  <div ref="list" class="min-h-0 max-h-[45dvh] overflow-auto" @pointerleave="emit('hover')">
    <p v-if="!matches.length" role="status" class="text-[color:var(--color-text-muted)]">{{ t('designDevtools.empty') }}</p>
    <template v-for="group in groups" :key="group.name">
      <div
        v-if="group.items.length"
        class="flex items-center justify-between px-[var(--space-2)] py-[var(--space-3)] font-semibold text-[color:var(--color-text-muted)]"
      >
        {{ t(`designDevtools.${group.name}`) }}
        <span>{{ group.items.length }}</span>
      </div>
      <button
        v-for="{target, caption, depth} in group.items"
        :key="target.uid"
        type="button"
        class="flex h-[var(--control-height-md)] w-full cursor-pointer items-center gap-[var(--space-3)] rounded-[var(--radius-sm)]
          border-0 pr-[var(--space-3)] text-left text-inherit [font:inherit]"
        :class="target.uid === selected?.uid ? 'bg-[var(--color-bg-selected)]' : 'bg-transparent hover:bg-[var(--color-bg-hover)]'"
        :style="{ paddingLeft: (query ? 4 : 4 + Math.min(depth, 6) * 9) + 'px' }"
        :title="[target.file, caption].join(' ')"
        :aria-pressed="target.uid === selected?.uid"
        @keydown.up.prevent="move($event, -1)"
        @keydown.down.prevent="move($event, 1)"
        @pointerenter="emit('hover', target)"
        @focus="emit('hover', target)"
        @blur="emit('hover')"
        @click="emit('choose', target)"
      >
        <IconLayers v-if="target.fields.length" class="shrink-0 text-[color:var(--color-text-accent)]" :size="14" />
        <IconCode v-else class="shrink-0 text-[color:var(--color-text-subtle)]" :size="14" />
        <span class="truncate">{{ target.label }}</span>
        <span v-if="caption" class="ml-auto truncate text-[length:var(--font-size-sm)] opacity-80">{{ caption }}</span>
      </button>
    </template>
    <BaseButton v-if="limit < matches.length" block size="sm" @click="limit += 80">{{ t('designDevtools.more') }}</BaseButton>
  </div>
</template>
