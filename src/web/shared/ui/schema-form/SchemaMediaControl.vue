<script setup lang="ts">
import { SchemaMediaControl } from '@remakelive/ui/advanced';
import { computed } from 'vue';
import { usePortableSchema } from './lib/remake-schema.ts';
import { type SchemaFieldControlProps } from './lib/schema-control-props.ts';

const props = defineProps<
  Pick<SchemaFieldControlProps, 'field' | 'value' | 'controlId' | 'invalid' | 'disabled'>
  & { pickerError: string; canPick: boolean }
>();

const emit = defineEmits<{ updatePath: [path: string]; pick: [] }>();

const { field: convert } = usePortableSchema();
const field = computed(() => convert(props.field));
const PortableSchemaMediaControl = SchemaMediaControl;
</script>

<template>
  <PortableSchemaMediaControl v-bind="props" :field="field" @update-path="emit('updatePath', $event)" @pick="emit('pick')" />
</template>
