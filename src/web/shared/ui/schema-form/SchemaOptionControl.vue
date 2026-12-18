<script setup lang="ts">
import { SchemaOptionControl } from '@remakelive/ui/advanced';
import { computed } from 'vue';
import { usePortableSchema } from './lib/remake-schema.ts';
import { type JsonValue } from '../../../../automation/types.ts';
import { type SchemaFieldControlProps } from './lib/schema-control-props.ts';

const props = defineProps<Pick<SchemaFieldControlProps, 'field' | 'value' | 'controlId' | 'invalid' | 'disabled' | 'icon'>>();

const emit = defineEmits<{ update: [value: JsonValue] }>();

const { field: convert } = usePortableSchema();
const field = computed(() => convert(props.field));
const PortableSchemaOptionControl = SchemaOptionControl;
</script>

<template>
  <PortableSchemaOptionControl v-bind="props" :field="field" @update="emit('update', $event)" />
</template>
