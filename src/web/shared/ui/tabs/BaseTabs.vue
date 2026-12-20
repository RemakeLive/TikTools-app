<script setup lang="ts" generic="T extends string | number">
import { Tabs } from '@remakelive/ui/advanced';
import { type TabOption } from './tab-types.ts';

const props = defineProps<{
  tabs: readonly TabOption<T>[];
  /** Accessible name of the tab list, when the surrounding heading does not already name it. */
  label?: string;
  collapseUnselectedLabels?: boolean;
  /**
   * Render the tab list after the #bar slot content instead of before it —
   * for headers that merge navigation and controls into a single row with
   * the tabs closing the line.
   */
  listEnd?: boolean;
}>();

const model = defineModel<T>({ required: true });
</script>

<template>
  <Tabs v-bind="props" v-model="model">
    <template v-if="$slots.bar" #bar><slot name="bar" /></template>
    <template v-if="$slots.default" #default="{ value }"><slot :value="value" /></template>
  </Tabs>
</template>
