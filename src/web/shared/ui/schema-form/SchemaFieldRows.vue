<script setup lang="ts">
import { SchemaFieldRows } from '@remakelive/ui/advanced';
import { computed, type Component } from 'vue';
import { usePortableSchema } from './lib/remake-schema.ts';
import { type JsonObject, type JsonValue } from '../../../../automation/types.ts';
import { type OpenMediaPicker } from '../../../../shared/messages.ts';
import { type SchemaFieldDescriptor } from './lib/schema-fields.ts';
import { type SchemaSuggestion } from './lib/schema-suggestion.ts';

const props = defineProps<{
  fields: readonly SchemaFieldDescriptor[];
  values: JsonObject;
  formId: string;
  fieldErrors: Readonly<Record<string, string>>;
  suggestionsFor?: (key: string) => readonly SchemaSuggestion[];
  openMediaPicker?: OpenMediaPicker;
  disabled?: boolean;
  switches?: boolean;
  compact?: boolean;
  fieldIcons?: Readonly<Record<string, Component>>;
}>();

const emit = defineEmits<{
  update: [field: SchemaFieldDescriptor, value: JsonValue];
  draftError: [key: string, message: string];
}>();

const { field: convert } = usePortableSchema();
const fields = computed(() => props.fields.map(convert));
function onUpdate(field: { key: string }, value: JsonValue): void {
  const original = props.fields.find(item => item.key === field.key);
  if (original) emit('update', original, value);
}
const PortableSchemaFieldRows = SchemaFieldRows;
</script>

<template>
  <PortableSchemaFieldRows
    v-bind="props"
    :fields="fields"
    @update="onUpdate"
    @draft-error="(key, message) => emit('draftError', key, message)"
  />
</template>
