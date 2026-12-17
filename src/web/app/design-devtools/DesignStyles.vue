<script setup lang="ts">
import { computed, shallowRef, watch, watchEffect } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DesignField, DesignValue } from '@/shared/lib/design-props.ts';
import { designProperties, type PropertyGroup } from './design-properties.ts';
import DesignValueEditor from './DesignValueEditor.vue';

const props = defineProps<{
  group: PropertyGroup;
  element: HTMLElement;
  draft?: Map<DesignField | string, DesignValue>;
}>();
const emit = defineEmits<{ edit: [property: string, value?: string] }>();
const { t } = useI18n();
const entries = computed(() => Object.entries(designProperties).filter(([, definition]) => definition.group === props.group));
const measured = shallowRef<Record<string, string>>({});
function measure() {
  const style = getComputedStyle(props.element);
  measured.value = Object.fromEntries(entries.value.map(([key]) => [key, style.getPropertyValue(key)]));
}

watchEffect(onCleanup => {
  const observer = new ResizeObserver(measure);
  observer.observe(props.element);
  onCleanup(() => observer.disconnect());
});
watch([entries, () => props.element, () => props.draft], measure, { immediate: true, flush: 'post' });
</script>

<template>
  <div class="grid min-w-0 gap-[var(--space-3)]">
    <DesignValueEditor
      v-for="[key, editor] in entries"
      :key="key"
      :property="key"
      :changed="!!draft?.has(key)"
      :label="t(`designDevtools.properties.${key}`)"
      :model-value="String(draft?.get(key) ?? measured[key] ?? '')"
      :editor="editor"
      :measured="measured[key]"
      @update:model-value="emit('edit', key, $event || undefined)"
    />
  </div>
</template>
