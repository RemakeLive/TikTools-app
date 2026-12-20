<script setup lang="ts">
import { SearchSelect } from '@remakelive/ui/advanced';
import { type SearchOption } from './search-option.ts';

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    options: readonly SearchOption[];
    placeholder?: string;
    allowCustom?: boolean;
    disabled?: boolean;
    invalid?: boolean;
  }>(),
  { placeholder: undefined, allowCustom: false },
);

const model = defineModel<string>({ default: '' });

const emit = defineEmits<{ search: [query: string] }>();
</script>

<template>
  <SearchSelect v-bind="{ ...$attrs, ...props }" v-model="model" @search="emit('search', $event)">
    <template v-if="$slots.prefix" #prefix><slot name="prefix" /></template>
  </SearchSelect>
</template>
