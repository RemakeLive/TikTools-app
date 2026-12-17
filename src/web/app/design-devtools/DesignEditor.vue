<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DesignField, DesignValue } from '@/shared/lib/design-props.ts';
import BaseTabs from '@/shared/ui/tabs/BaseTabs.vue';
import IconDistributeX from '@/shared/ui/icon/icons/IconDistributeX.vue';
import IconGrid from '@/shared/ui/icon/icons/IconGrid.vue';
import IconImage from '@/shared/ui/icon/icons/IconImage.vue';
import IconPencil from '@/shared/ui/icon/icons/IconPencil.vue';
import IconResize from '@/shared/ui/icon/icons/IconResize.vue';
import IconSliders from '@/shared/ui/icon/icons/IconSliders.vue';
import DesignChanges from './DesignChanges.vue';
import DesignPropsEditor from './DesignPropsEditor.vue';
import DesignStyles from './DesignStyles.vue';
import { propertyGroups, type PropertyGroup } from './design-properties.ts';
import type { DesignTarget } from './selection.ts';

const props = defineProps<{ target: DesignTarget; draft?: Map<DesignField | string, DesignValue> }>();
defineEmits<{ edit: [key: DesignField | string, value?: DesignValue] }>();
const { t } = useI18n();
type Section = PropertyGroup | 'props' | 'changes';
const section = ref<Section>(props.target.fields.length ? 'props' : 'size');
const icons = { size: IconResize, spacing: IconDistributeX, layout: IconGrid, appearance: IconImage };
const tabs = computed(() => [
  { value: 'props' as const, label: t('designDevtools.props'), icon: IconSliders, disabled: !props.target.fields.length },
  ...propertyGroups.map(value => ({ value, label: t(`designDevtools.groups.${value}`), icon: icons[value] })),
  { value: 'changes' as const, label: t('designDevtools.changes'), icon: IconPencil },
]);

watch(() => props.target, target => {
  if (!target.fields.length && section.value === 'props') section.value = 'size';
});
</script>

<template>
  <BaseTabs
    v-model="section"
    :tabs="tabs"
    :label="t('designDevtools.inspector')"
    class="min-w-0 flex-1 [&_[role=tablist]]:grid [&_[role=tablist]]:grid-cols-3
      [&_[role=tab]]:justify-center [&_[role=tab]]:px-[var(--space-2)] [&_[role=tab]]:text-[length:var(--font-size-sm)]
      [&_[role=tab]_span]:truncate [&_[role=tab]_svg]:shrink-0"
  >
    <div :key="section" class="h-full min-w-0 overflow-auto pt-[var(--space-5)]">
      <DesignPropsEditor
        v-if="section === 'props'"
        :fields="target.fields"
        :draft="draft"
        @edit="(key, value) => $emit('edit', key, value)"
      />
      <DesignChanges v-else-if="section === 'changes'" :target="target" :draft="draft" @remove="$emit('edit', $event)" />
      <DesignStyles v-else :group="section" :element="target.element" :draft="draft" @edit="(key, value) => $emit('edit', key, value)" />
    </div>
  </BaseTabs>
</template>
