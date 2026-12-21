<script setup lang="ts">
import { Panel } from '@remakelive/ui/advanced';
import { designEnabled, useDesignProps } from '@/shared/composables/design-props.ts';
import { useSlots } from 'vue';

const props = defineProps<{
  title: string;
  subtitle?: string;
  flush?: boolean;
  headerLayout?: 'auto' | 'inline' | 'stacked';
}>();

const slots = useSlots();
const visual = designEnabled
  ? useDesignProps(
    props,
    { title: 'text', subtitle: 'text', headerLayout: ['auto', 'inline', 'stacked'], flush: 'switch' },
    name => name !== 'subtitle' || !slots.subtitle,
  )
  : props;
</script>

<template>
  <Panel :title="visual.title" :subtitle="visual.subtitle" :header-layout="visual.headerLayout" :flush="visual.flush">
    <template v-if="$slots.leading" #leading><slot name="leading" /></template>
    <template v-if="$slots.status" #status><slot name="status" /></template>
    <template v-if="$slots.subtitle" #subtitle><slot name="subtitle" /></template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    <template v-if="$slots.default" #default><slot /></template>
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </Panel>
</template>
