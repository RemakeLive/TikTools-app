<script setup lang="ts">
import { SchemaTextControl } from '@remakelive/ui/advanced';
import { computed, type Ref } from 'vue';
import { usePortableSchema } from './lib/remake-schema.ts';
import { type JsonValue } from '../../../../automation/types.ts';
import { type MenuAction, type MenuEntry } from '@/shared/ui/menu/menu-types.ts';
import { type SchemaFieldControlProps } from './lib/schema-control-props.ts';

const props = defineProps<Pick<SchemaFieldControlProps, 'field' | 'controlId' | 'invalid' | 'disabled' | 'icon'> & {
  text: string;
  variableItems: MenuEntry[];
  showVariables: boolean;
  variablesOpen: boolean;
  anchor: Ref<HTMLElement | null>;
}>();

const emit = defineEmits<{
  update: [value: JsonValue];
  draftError: [message: string];
  variablesOpen: [value: boolean];
  variable: [action: MenuAction];
}>();

const { field: convert } = usePortableSchema();
const field = computed(() => convert(props.field));
const PortableSchemaTextControl = SchemaTextControl;
</script>

<template>
  <PortableSchemaTextControl
    v-bind="props"
    :field="field"
    @update="emit('update', $event)"
    @draft-error="emit('draftError', $event)"
    @variables-open="emit('variablesOpen', $event)"
    @variable="emit('variable', $event)"
  />
</template>
