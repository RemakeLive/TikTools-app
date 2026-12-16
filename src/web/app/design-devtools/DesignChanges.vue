<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DesignField, DesignValue } from '@/shared/lib/design-props.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconClose from '@/shared/ui/icon/icons/IconClose.vue';
import IconCopy from '@/shared/ui/icon/icons/IconCopy.vue';
import type { DesignTarget } from './selection.ts';

const props = defineProps<{ target: DesignTarget; draft?: Map<DesignField | string, DesignValue> }>();
defineEmits<{ remove: [key: DesignField | string] }>();
const { t } = useI18n();
const status = ref<'copied' | 'copyFailed'>();
const changes = computed(() => [...(props.draft ?? [])].flatMap<{ key: DesignField | string; text: string }>(([key, value]) => {
  if (typeof key === 'string') return [{ key, text: `${key}: ${value};` }];
  if (!props.target.fields.includes(key)) return [];
  const name = key.name.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
  const escaped = String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  return [{ key, text: `${typeof value === 'boolean' ? ':' : ''}${name}="${escaped}"` }];
}));
const css = computed(() => changes.value.filter(change => typeof change.key === 'string').map(change => change.text).join('\n'));
const utilities = computed(() => {
  const classes = [];
  for (const [key, value] of props.draft ?? []) {
    if (typeof key !== 'string') continue;
    // Only export values that round-trip through the utility compiler's arbitrary property syntax.
    if (typeof value !== 'string' || !/^[a-z0-9#%.,() -]+$/i.test(value)) return '';
    classes.push(`[${key}:${value.replaceAll(' ', '_')}]`);
  }
  return classes.join(' ');
});
watch(changes, () => { status.value = undefined; });

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    status.value = 'copied';
  } catch {
    status.value = 'copyFailed';
  }
}
</script>

<template>
  <div v-if="changes.length" class="grid min-w-0 gap-[var(--space-2)] rounded-[var(--radius-md)] bg-[var(--color-bg-app)] p-[var(--space-3)]">
    <span v-if="status" role="status">{{ t(`designDevtools.${status}`) }}</span>
    <div v-for="{ key, text } in changes" :key="typeof key === 'string' ? key : key.name" class="flex min-w-0 items-center gap-[var(--space-2)]">
      <code class="min-w-0 grow [overflow-wrap:anywhere]">{{ text }}</code>
      <BaseIconButton size="sm" :label="t('designDevtools.copy') + ' ' + text" @click="copy(text)"><IconCopy /></BaseIconButton>
      <BaseIconButton size="sm" :label="t('designDevtools.remove') + ' ' + text" @click="$emit('remove', key)"><IconClose /></BaseIconButton>
    </div>
    <div v-if="css" class="flex flex-wrap gap-[var(--space-2)]">
      <BaseButton size="sm" @click="copy(css)">{{ t('designDevtools.copy') }} CSS</BaseButton>
      <BaseButton v-if="utilities" size="sm" :title="utilities" @click="copy(utilities)">{{ t('designDevtools.copyClasses') }}</BaseButton>
    </div>
  </div>
  <p v-else class="m-0 text-center text-[color:var(--color-text-muted)]">{{ t('designDevtools.noChanges') }}</p>
</template>
