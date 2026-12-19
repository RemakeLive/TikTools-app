<script setup lang="ts">
import { SchemaFieldControl } from '@remakelive/ui/advanced';
import { computed } from 'vue';
import { usePortableSchema } from './lib/remake-schema.ts';
import { type JsonValue } from '../../../../automation/types.ts';
import { type SchemaFieldControlProps } from './lib/schema-control-props.ts';

const props = defineProps<SchemaFieldControlProps>();

const emit = defineEmits<{ update: [value: JsonValue]; draftError: [message: string] }>();

const { field: convert } = usePortableSchema();
const field = computed(() => convert(props.field));
const PortableSchemaFieldControl = SchemaFieldControl;
</script>

<template>
  <PortableSchemaFieldControl
    v-bind="props"
    :field="field"
    @update="emit('update', $event)"
    @draft-error="emit('draftError', $event)"
  />
</template>
