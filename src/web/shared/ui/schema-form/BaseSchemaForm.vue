<script setup lang="ts">
import { SchemaForm } from '@remakelive/ui/advanced';
import { computed, type Component } from 'vue';
import { portableHints, usePortableSchema } from './lib/remake-schema.ts';
import { type JsonObject } from '../../../../automation/types.ts';
import { type OpenMediaPicker } from '../../../../shared/messages.ts';
import { type SchemaOption } from './lib/schema-fields.ts';
import { type SchemaSuggestion } from './lib/schema-suggestion.ts';
import type { SchemaDraftErrors } from './lib/use-schema-draft.ts';

const props = withDefaults(
  defineProps<{
    schema: JsonObject;
    uiHints?: JsonObject;
    fieldOptions?: Readonly<Record<string, readonly SchemaOption[]>>;
    fieldErrors?: Readonly<Record<string, string>>;
    suggestionsFor?: (key: string) => readonly SchemaSuggestion[];
    openMediaPicker?: OpenMediaPicker;
    disabled?: boolean;
    switches?: boolean;
    /** Dense layout: no visible labels, one control per row, optional leading icons. */
    compact?: boolean;
    fieldIcons?: Readonly<Record<string, Component>>;
  }>(),
  { uiHints: undefined, fieldOptions: () => ({}), fieldErrors: () => ({}), suggestionsFor: undefined, openMediaPicker: undefined, fieldIcons: () => ({}) },
);

const model = defineModel<JsonObject>({ required: true });
const emit = defineEmits<{ draftErrors: [errors: SchemaDraftErrors] }>();

const schemaAdapter = usePortableSchema();
const hints = computed(() => portableHints(props.uiHints));
const options = computed(() => schemaAdapter.fieldOptions(props.fieldOptions));
</script>

<template>
  <SchemaForm
    v-bind="props"
    v-model="model"
    :ui-hints="hints"
    :field-options="options"
    @draft-errors="emit('draftErrors', $event)"
  />
</template>
