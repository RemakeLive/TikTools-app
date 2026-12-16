<script setup lang="ts">
import { computed, ref, shallowRef, watchEffect } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DesignField, DesignValue } from '@/shared/lib/design-props.ts';
import BaseDisclosure from '@/shared/ui/disclosure/BaseDisclosure.vue';
import { designProperties, propertyGroups, type PropertyGroup } from './design-properties.ts';
import DesignValueEditor from './DesignValueEditor.vue';

const props = defineProps<{ element: HTMLElement; draft?: Map<DesignField | string, DesignValue> }>();
const emit = defineEmits<{ edit: [property: string, value?: string] }>();
const { t } = useI18n();
const expanded = ref<PropertyGroup | undefined>('size');
const groups = computed(() => propertyGroups.map(name => {
  const entries = Object.entries(designProperties).filter(([, definition]) => definition.group === name);
  return { name, entries, count: entries.filter(([key]) => props.draft?.has(key)).length };
}));
const measured = shallowRef<Record<string, string>>({});
watchEffect(onCleanup => {
  const element = props.element;
  const entries = groups.value.find(group => group.name === expanded.value)?.entries;
  if (!entries) return;
  function measure() {
    const style = getComputedStyle(element);
    measured.value = Object.fromEntries((entries ?? []).map(([key]) => [key, style.getPropertyValue(key)]));
  }
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(element);
  onCleanup(() => observer.disconnect());
}, { flush: 'post' });
</script>

<template>
  <BaseDisclosure
    v-for="{name, entries, count} in groups"
    :key="name"
    :title="t(`designDevtools.groups.${name}`)"
    :count="count || undefined"
    :open="expanded === name"
    @update:open="expanded = $event ? name : undefined"
  >
    <div v-if="expanded === name" class="grid min-w-0 gap-[var(--space-3)]">
      <DesignValueEditor
        v-for="[key, editor] in entries"
        :key="key"
        :property="key"
        :changed="!!draft?.has(key)"
        :label="t(`designDevtools.properties.${key}`)"
        :model-value="String(draft?.get(key) ?? measured[key] ?? '')"
        :editor="editor"
        @update:model-value="emit('edit', key, $event || undefined)"
      />
    </div>
  </BaseDisclosure>
</template>
