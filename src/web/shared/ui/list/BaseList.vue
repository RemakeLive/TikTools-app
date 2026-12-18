<script setup lang="ts" generic="T, K extends string | number">
import { List } from '@remakelive/ui';

const props = defineProps<{
  items: readonly T[];
  itemKey: (item: T) => K;
  reorderable?: boolean;
}>();

const emit = defineEmits<{ activate: [item: T]; reorder: [sourceIndex: number, targetIndex: number] }>();
const selected = defineModel<K | null>('selected', { default: null });
</script>

<template>
  <List
    v-model:selected="selected"
    :items="props.items"
    :item-key="props.itemKey"
    :reorderable="props.reorderable"
    @activate="emit('activate', $event)"
    @reorder="(source, target) => emit('reorder', source, target)"
  >
    <template #default="{ item, selected: active }">
      <slot :item="item" :selected="active" />
    </template>
    <template v-if="$slots.empty" #empty>
      <slot name="empty" />
    </template>
  </List>
</template>
