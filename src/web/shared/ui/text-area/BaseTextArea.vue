<script setup lang="ts">
import { TextArea } from '@remakelive/ui';
import { useTemplateRef } from 'vue';

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    rows?: number;
    placeholder?: string;
    maxLength?: number;
    monospace?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    invalid?: boolean;
  }>(),
  { rows: 4, placeholder: undefined, maxLength: undefined },
);

const model = defineModel<string>({ default: '' });
const area = useTemplateRef('area');

defineExpose({
  focus: () => area.value?.focus(),
  select: () => area.value?.select(),
  selection: () => area.value?.selection() ?? null,
  setSelection: (start: number, end: number = start) => area.value?.setSelection(start, end),
});
</script>

<template>
  <TextArea ref="area" v-bind="{ ...$attrs, ...props }" v-model="model" />
</template>
