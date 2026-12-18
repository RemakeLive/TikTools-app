<script setup lang="ts" generic="T extends object, K extends string | number">
import { Table } from '@remakelive/ui/advanced';
import { type TableColumn, type TableSort } from './table-types.ts';

const props = withDefaults(
  defineProps<{
    columns: readonly TableColumn[];
    rows: readonly T[];
    rowKey: (row: T) => K;
    selectable?: boolean;
  }>(),
  { selectable: false },
);

const emit = defineEmits<{ activate: [row: T] }>();

const selected = defineModel<K | null>('selected', { default: null });

const sort = defineModel<TableSort | null>('sort', { default: null });
</script>

<template>
  <Table v-bind="props" v-model:selected="selected" v-model:sort="sort" @activate="emit('activate', $event)">
    <template
      v-for="column in props.columns.filter(column => $slots[`cell-${column.key}`])"
      #[`cell-${column.key}`]="{ row, value }"
    >
      <slot :name="`cell-${column.key}`" :row="row" :value="value" />
    </template>
    <template v-if="$slots.empty" #empty><slot name="empty" /></template>
  </Table>
</template>
